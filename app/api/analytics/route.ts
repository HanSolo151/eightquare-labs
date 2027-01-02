import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { track, type AnalyticsEventProperties } from "@/lib/analytics/track";
import { verifyDiagnosisToken } from "@/lib/diagnosis/token";

type ClientEvent = "anonymous_diagnosis.run" | "mistake.named" | "mistake.named.category" | "mistake.named.freetext" | "mistake.skipped"
  | "autopsy.viewed" | "ghost.opened" | "whatchanged.viewed" | "share.png_downloaded" | "spar.started" | "daily_puzzle.started";
const CLIENT_EVENTS = new Set<ClientEvent>([
  "anonymous_diagnosis.run", "mistake.named", "mistake.named.category", "mistake.named.freetext", "mistake.skipped",
  "autopsy.viewed", "ghost.opened", "whatchanged.viewed", "share.png_downloaded", "spar.started", "daily_puzzle.started",
]);
const CONTEXTS = new Set(["autopsy", "spar"]);
const SIGNAL_TYPES = new Set([
  "opening_performance", "time_scramble", "clock_burn", "loss_length",
  "rating_trajectory", "resignation_rate", "first_move_latency",
]);
const CATEGORIES = new Set(["opening", "tactics", "time_scramble", "endgame_conversion", "calculation"]);
const CHANGE_STATES = new Set(["claim", "inverse", "insufficient", "cold_start"]);
const ARTIFACT_TYPES = new Set(["moment", "signature", "style_match", "antysignature", "autopsy"]);
const ANONYMOUS_LIMIT = 30;
const ANONYMOUS_WINDOW_MS = 60_000;
const anonymousWindows = new Map<string, { startedAt: number; count: number }>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function allowAnonymousEvent(request: NextRequest): boolean {
  const address = request.headers.get("x-real-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? "unknown";
  const now = Date.now();
  for (const [key, value] of anonymousWindows) if (now - value.startedAt >= ANONYMOUS_WINDOW_MS) anonymousWindows.delete(key);
  if (anonymousWindows.size > 10_000) {
    for (const [key] of [...anonymousWindows.entries()].sort((a, b) => a[1].startedAt - b[1].startedAt).slice(0, 1_000)) anonymousWindows.delete(key);
  }
  const current = anonymousWindows.get(address);
  if (!current || now - current.startedAt >= ANONYMOUS_WINDOW_MS) {
    anonymousWindows.set(address, { startedAt: now, count: 1 });
    return true;
  }
  if (current.count >= ANONYMOUS_LIMIT) return false;
  current.count++;
  return true;
}

function validProperties(event: ClientEvent, properties: Record<string, unknown>): boolean {
  if (event === "anonymous_diagnosis.run") {
    return typeof properties.username === "string" && /^[A-Za-z0-9_-]{2,30}$/.test(properties.username)
      && Number.isSafeInteger(properties.gameCount) && (properties.gameCount as number) >= 1 && (properties.gameCount as number) <= 50
      && Array.isArray(properties.signalTypes) && properties.signalTypes.length <= 7
      && properties.signalTypes.every((type) => typeof type === "string" && SIGNAL_TYPES.has(type));
  }
  if (event === "autopsy.viewed") return typeof properties.flagId === "string" && properties.flagId.length <= 100
    && typeof properties.gameId === "string" && properties.gameId.length <= 100
    && typeof properties.severity === "string" && ["high", "medium", "low"].includes(properties.severity);
  if (event === "ghost.opened") return typeof properties.gameId === "string" && properties.gameId.length <= 100
    && Number.isSafeInteger(properties.ply) && (properties.ply as number) >= 0 && (properties.ply as number) < 600;
  if (event === "whatchanged.viewed") return typeof properties.state === "string" && CHANGE_STATES.has(properties.state);
  if (event === "share.png_downloaded") return typeof properties.artifactType === "string" && ARTIFACT_TYPES.has(properties.artifactType);
  if (event === "spar.started") return typeof properties.positionId === "string" && properties.positionId.length >= 3 && properties.positionId.length <= 140
    && (properties.sourceFlagId === undefined || (typeof properties.sourceFlagId === "string" && properties.sourceFlagId.length <= 100));
  if (event === "daily_puzzle.started") return typeof properties.gameId === "string" && properties.gameId.length <= 100
    && Number.isSafeInteger(properties.ply) && (properties.ply as number) >= 0 && (properties.ply as number) < 600;
  if (!CONTEXTS.has(String(properties.context))) return false;
  if (event === "mistake.named.category") return typeof properties.category === "string" && CATEGORIES.has(properties.category);
  if (event === "mistake.skipped") return true;
  return typeof properties.freeText === "string" && properties.freeText.trim().length >= 2 && properties.freeText.trim().length <= 500;
}

export async function POST(request: NextRequest) {
  const length = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(length) && length > 4_096) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  const raw = await request.text().catch(() => "");
  if (raw.length > 4_096) return NextResponse.json({ error: "payload too large" }, { status: 413 });
  const body = (() => { try { return JSON.parse(raw) as Record<string, unknown>; } catch { return null; } })();
  if (!body || typeof body.event !== "string" || !CLIENT_EVENTS.has(body.event as ClientEvent) || !isRecord(body.properties)) {
    return NextResponse.json({ error: "unsupported analytics event" }, { status: 400 });
  }

  const event = body.event as ClientEvent;
  let properties = body.properties;
  if (!validProperties(event, properties)) return NextResponse.json({ error: "invalid event properties" }, { status: 400 });
  let userId: string | undefined;
  if (event === "anonymous_diagnosis.run") {
    if (!allowAnonymousEvent(request)) return NextResponse.json({ error: "too many events" }, { status: 429 });
    const claim = verifyDiagnosisToken(request.cookies.get("eightsquare-diagnosis")?.value);
    if (!claim) return NextResponse.json({ error: "verified diagnosis required" }, { status: 401 });
    const values = properties;
    if (values.username !== claim.username || values.gameCount !== claim.gameCount ||
        JSON.stringify(values.signalTypes) !== JSON.stringify(claim.signalTypes)) {
      return NextResponse.json({ error: "event does not match verified diagnosis" }, { status: 400 });
    }
    properties = { username: claim.username, gameCount: claim.gameCount, signalTypes: claim.signalTypes };
  } else {
    userId = getSessionUserId(await auth());
    if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const saved = await track(event as keyof AnalyticsEventProperties, properties as never, userId);
  if (!saved) return NextResponse.json({ error: "could not record event" }, { status: 503 });
  return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
