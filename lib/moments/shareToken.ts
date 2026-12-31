import { createHmac, timingSafeEqual } from "node:crypto";

const SECRET = process.env.AUTH_SECRET ?? "eightsquare-share-dev-secret";
const TTL_MS = 180 * 24 * 60 * 60 * 1000; // 180 days

function sign(body: string): string {
  return createHmac("sha256", SECRET).update(body).digest("base64url");
}

/** Mint a signed, expiring token for a shareable moment URL. */
export function mintMomentToken(gameId: string, ply: number): string {
  const body = `${gameId}:${ply}:${Date.now() + TTL_MS}`;
  const encoded = Buffer.from(body, "utf8").toString("base64url");
  return `${encoded}.${sign(body)}`;
}

/** Verify a token was minted by this app for exactly this game/ply and hasn't expired. */
export function verifyMomentToken(token: string | undefined, gameId: string, ply: number): boolean {
  if (!token) return false;
  const dot = token.lastIndexOf(".");
  if (dot <= 0) return false;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const body = Buffer.from(encoded, "base64url").toString("utf8");
  const expected = sign(body);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  const [g, p, exp] = body.split(":");
  return g === gameId && Number(p) === ply && Number(exp) > Date.now();
}
