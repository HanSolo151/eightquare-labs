import { createHmac, timingSafeEqual } from "node:crypto";
import type { WhatChanged } from "@/lib/dashboard/whatChanged";

export interface WeeklyDigestInput {
  username: string;
  whatChanged: WhatChanged;
  resolvedThisWeek: number;
  nextAction: { gameId: string; ply: number; san: string; severity: string } | null;
  unsubscribeUrl: string;
  appUrl: string;
}
export function buildWeeklyDigest(input: WeeklyDigestInput) {
  const leak = input.whatChanged.state === "claim" ? `Closed leak: ${input.whatChanged.label}.`
    : input.whatChanged.state === "inverse" ? `Next pattern to watch: ${input.whatChanged.replacementLabel ?? input.whatChanged.label}.`
      : `Watching ${input.whatChanged.recurringPatternCount} patterns while your baseline grows.`;
  const next = input.nextAction ? `Review ${input.nextAction.severity} position ${input.nextAction.san} in your game.` : "Review your latest flagged position.";
  const actionUrl = input.nextAction ? `${input.appUrl}/dashboard/games/${encodeURIComponent(input.nextAction.gameId)}/ghost?ply=${input.nextAction.ply}` : `${input.appUrl}/dashboard/games`;
  return { subject: "Your EightSquare weekly practice note", html: `<main><h1>Your week in chess</h1><p>Hi ${escapeHtml(input.username)},</p><p>${escapeHtml(leak)}</p><p>${input.resolvedThisWeek} flagged position${input.resolvedThisWeek === 1 ? "" : "s"} resolved this week.</p><p><a href="${escapeHtml(actionUrl)}">${escapeHtml(next)}</a></p><p><a href="${escapeHtml(input.unsubscribeUrl)}">Unsubscribe from weekly digests</a></p></main>`, text: `Your week in chess\n\n${leak}\n${input.resolvedThisWeek} flagged positions resolved this week.\n${next}\n${actionUrl}\n\nUnsubscribe: ${input.unsubscribeUrl}` };
}
function escapeHtml(value: string) { return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!); }
function secret() { const value = process.env.AUTH_SECRET; if (!value) throw new Error("AUTH_SECRET is required to sign digest links"); return value; }
export function createUnsubscribeToken(userId: string, issuedAt = Date.now()) { const payload = `${userId}.${issuedAt}`; const signature = createHmac("sha256", secret()).update(payload).digest("base64url"); return `${payload}.${signature}`; }
export function verifyUnsubscribeToken(token: string, now = Date.now()): string | null {
  const parts = token.split("."); if (parts.length !== 3) return null;
  const [userId, rawTime, signature] = parts; const issuedAt = Number(rawTime);
  if (!userId || !Number.isSafeInteger(issuedAt) || issuedAt > now || now - issuedAt > 365 * 24 * 60 * 60 * 1000) return null;
  const expected = createHmac("sha256", secret()).update(`${userId}.${rawTime}`).digest();
  let supplied: Buffer; try { supplied = Buffer.from(signature!, "base64url"); } catch { return null; }
  return supplied.length === expected.length && timingSafeEqual(supplied, expected) ? userId : null;
}
