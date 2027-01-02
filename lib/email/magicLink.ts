import crypto from "node:crypto";
import { prisma } from "@/lib/prisma";

const TOKEN_TTL_MS = 15 * 60 * 1000;
const RESEND_API_KEY = process.env.RESEND_API_KEY;
const EMAIL_FROM = process.env.EMAIL_FROM ?? "EightSquare Labs <login@resend.dev>";
const APP_URL = (process.env.NEXTAUTH_URL ?? "http://localhost:3000").replace(/\/$/, "");

export function hashLoginToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function sendViaResend(email: string, link: string): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: EMAIL_FROM,
      to: [email],
      subject: "Your EightSquare Labs sign-in link",
      html: `
        <div style="font-family:system-ui,sans-serif;max-width:480px;margin:0 auto;color:#e5e5e5;background:#0b0b0d;padding:32px;border-radius:16px">
          <h1 style="font-size:20px;margin:0 0 12px">Sign in to EightSquare Labs</h1>
          <p style="font-size:14px;line-height:1.6;color:#a3a3a3;margin:0 0 24px">
            Click the button below to sign in. This link expires in 15 minutes and can only be used once.
          </p>
          <a href="${link}" style="display:inline-block;background:#fff;color:#0b0b0d;font-weight:600;font-size:14px;padding:12px 28px;border-radius:999px;text-decoration:none">Sign in</a>
          <p style="font-size:12px;line-height:1.6;color:#737373;margin:24px 0 0;word-break:break-all">${link}</p>
          <p style="font-size:12px;color:#525252;margin:12px 0 0">If you didn't request this, you can ignore this email.</p>
        </div>`,
    }),
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`Resend send failed (${response.status}): ${body.slice(0, 200)}`);
  }
}

/**
 * Creates a single-use login token for `email` and delivers the sign-in link.
 * Returns the link only when no email provider is configured (local dev).
 */
export async function createMagicLink(email: string, callbackUrl = "/dashboard/home"): Promise<{ devLink?: string }> {
  const token = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashLoginToken(token);

  // One live link per email at a time — requesting a new one kills the old.
  await prisma.emailLoginToken.updateMany({
    where: { email, usedAt: null },
    data: { usedAt: new Date() },
  });
  await prisma.emailLoginToken.create({
    data: { email, tokenHash, expiresAt: new Date(Date.now() + TOKEN_TTL_MS) },
  });

  const link = `${APP_URL}/login/verify?token=${encodeURIComponent(token)}&callbackUrl=${encodeURIComponent(callbackUrl)}`;
  if (RESEND_API_KEY) {
    await sendViaResend(email, link);
    return {};
  }
  console.log(`[magic-link] no RESEND_API_KEY — sign-in link for ${email}: ${link}`);
  return { devLink: link };
}
