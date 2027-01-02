import { createHmac, timingSafeEqual } from "node:crypto";
import type { DiagnosisInsight } from "@/lib/diagnosis/cheapSignals";

const TOKEN_VERSION = 2;
const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface DiagnosisClaim {
  version: 2;
  username: string;
  insight: DiagnosisInsight;
  gameCount: number;
  signalTypes: DiagnosisInsight["type"][];
  analyzedAt: number;
  expiresAt: number;
}

function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (!value || value.length < 32) throw new Error("AUTH_SECRET must contain at least 32 characters to sign diagnosis claims.");
  return value;
}

function signature(encodedPayload: string): string {
  return createHmac("sha256", secret()).update(encodedPayload).digest("base64url");
}

function isInsight(value: unknown): value is DiagnosisInsight {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const insight = value as Record<string, unknown>;
  return typeof insight.type === "string"
    && typeof insight.headline === "string" && insight.headline.length <= 240
    && typeof insight.detail === "string" && insight.detail.length <= 600
    && Number.isSafeInteger(insight.sampleSize) && (insight.sampleSize as number) >= 0
    && (insight.confidence === "high" || insight.confidence === "insufficient");
}

export function mintDiagnosisToken(input: {
  username: string;
  insight: DiagnosisInsight;
  gameCount: number;
  signalTypes: DiagnosisInsight["type"][];
  now?: number;
}): string {
  const now = input.now ?? Date.now();
  const claim: DiagnosisClaim = {
    version: TOKEN_VERSION,
    username: input.username,
    insight: input.insight,
    gameCount: input.gameCount,
    signalTypes: input.signalTypes,
    analyzedAt: now,
    expiresAt: now + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(claim), "utf8").toString("base64url");
  return `${encoded}.${signature(encoded)}`;
}

export function verifyDiagnosisToken(token: string | undefined, now = Date.now()): DiagnosisClaim | null {
  if (!token || token.length > 4096) return null;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const suppliedSignature = token.slice(dot + 1);
  try {
    const expectedSignature = signature(encoded);
    if (suppliedSignature.length !== expectedSignature.length) return null;
    if (!timingSafeEqual(Buffer.from(suppliedSignature), Buffer.from(expectedSignature))) return null;
    const parsed: unknown = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
    const claim = parsed as Record<string, unknown>;
    if (claim.version !== TOKEN_VERSION || typeof claim.username !== "string" || !/^[\w-]{2,30}$/.test(claim.username)) return null;
    if (!isInsight(claim.insight)) return null;
    const insightTypes = new Set<DiagnosisInsight["type"]>([
      "opening_performance", "time_scramble", "clock_burn", "loss_length",
      "rating_trajectory", "resignation_rate", "first_move_latency",
    ]);
    if (!Number.isSafeInteger(claim.gameCount) || (claim.gameCount as number) < 1 || (claim.gameCount as number) > 50) return null;
    if (!Array.isArray(claim.signalTypes) || claim.signalTypes.length > insightTypes.size ||
        !claim.signalTypes.every((type) => typeof type === "string" && insightTypes.has(type as DiagnosisInsight["type"]))) return null;
    if (!Number.isSafeInteger(claim.analyzedAt) || !Number.isSafeInteger(claim.expiresAt)) return null;
    if ((claim.expiresAt as number) <= now || (claim.analyzedAt as number) > now + 60_000) return null;
    return claim as unknown as DiagnosisClaim;
  } catch {
    return null;
  }
}
