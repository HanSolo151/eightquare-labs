import { createHmac } from "node:crypto";

const USER_AGENT = "EightSquareLabs/1.0";

/**
 * Deterministic anti-impersonation code for Chess.com profile verification.
 * The user pastes it into their Chess.com Location or First Name field; the
 * verify step re-fetches the public profile page and looks for the code.
 */
export function chessComChallengeCode(userId: string, username: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for Chess.com verification");
  const digest = createHmac("sha256", secret)
    .update(`${userId}:${username.toLowerCase()}`)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
  return `8SQ-${digest}`;
}

/** Fetches the public Chess.com member page HTML. Returns null on failure. */
export async function fetchChessComProfilePage(username: string): Promise<string | null> {
  try {
    const response = await fetch(`https://www.chess.com/member/${encodeURIComponent(username)}`, {
      cache: "no-store",
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      redirect: "follow",
    });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

/** True when the profile page exposes the challenge code (location/name/etc). */
export function profilePageContainsCode(html: string, code: string): boolean {
  return html.includes(code);
}
