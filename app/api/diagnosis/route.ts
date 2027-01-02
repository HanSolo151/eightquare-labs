import { NextRequest, NextResponse } from "next/server";
import { LichessFetchError } from "@/lib/lichess/fetchGames";
import { recomputeDiagnosis } from "@/lib/diagnosis/recompute";
import { mintDiagnosisToken } from "@/lib/diagnosis/token";

const USERNAME_PATTERN = /^[A-Za-z0-9_-]{2,30}$/;
const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 12;
const rateWindows = new Map<string, { startedAt: number; count: number }>();

function takeRateLimit(request: NextRequest): boolean {
  const address = request.headers.get("x-real-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? "unknown";
  const now = Date.now();
  for (const [key, bucket] of rateWindows) if (now - bucket.startedAt > RATE_WINDOW_MS) rateWindows.delete(key);
  if (rateWindows.size > 10_000) {
    for (const [key] of [...rateWindows.entries()].sort((a, b) => a[1].startedAt - b[1].startedAt).slice(0, 1_000)) rateWindows.delete(key);
  }
  const bucket = rateWindows.get(address);
  if (!bucket || now - bucket.startedAt > RATE_WINDOW_MS) {
    rateWindows.set(address, { startedAt: now, count: 1 });
    return true;
  }
  if (bucket.count >= RATE_LIMIT) return false;
  bucket.count++;
  return true;
}

export async function POST(request: NextRequest) {
  if (process.env.ANONYMOUS_DIAGNOSIS_ENABLED !== "1") {
    return NextResponse.json({ error: "diagnosis is not available" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (!takeRateLimit(request)) {
    return NextResponse.json({ error: "Please wait a minute before trying another username." }, { status: 429, headers: { "Cache-Control": "no-store" } });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 2_048) {
    return NextResponse.json({ error: "Request is too large." }, { status: 413, headers: { "Cache-Control": "no-store" } });
  }
  const raw = await request.text().catch(() => "");
  if (raw.length > 2_048) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  const body = (() => { try { return JSON.parse(raw) as Record<string, unknown>; } catch { return null; } })();
  const username = typeof body?.username === "string" ? body.username.trim() : "";
  if (!USERNAME_PATTERN.test(username)) {
    return NextResponse.json({ error: "Enter a valid Lichess username (2–30 letters, numbers, _ or -)." }, { status: 400, headers: { "Cache-Control": "no-store" } });
  }

  try {
    // Fetch and compute on the server so the durable claim is always based on
    // the current public Lichess archive, never client-asserted insight text.
    const diagnosis = await recomputeDiagnosis(username);
    if (diagnosis.gameCount === 0) {
      return NextResponse.json({ error: "I couldn't find recent public games for that Lichess username." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    const { insight, signalTypes, gameCount } = diagnosis;
    if (!insight) return NextResponse.json({ error: "There isn't enough game data to make a useful diagnosis yet." }, { status: 422, headers: { "Cache-Control": "no-store" } });
    const claimToken = mintDiagnosisToken({ username, insight, gameCount, signalTypes });
    const response = NextResponse.json({ insight, gameCount, signalTypes }, { headers: { "Cache-Control": "no-store" } });
    response.cookies.set("eightsquare-diagnosis", claimToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 30 * 24 * 60 * 60,
    });
    return response;
  } catch (error) {
    if (error instanceof LichessFetchError && error.isNotFound) {
      return NextResponse.json({ error: "I couldn't find that Lichess account." }, { status: 404, headers: { "Cache-Control": "no-store" } });
    }
    console.error("Anonymous diagnosis failed:", error);
    return NextResponse.json({ error: "I couldn't load those games right now. Please try again shortly." }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
