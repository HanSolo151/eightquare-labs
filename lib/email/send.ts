import "server-only";
import { Resend } from "resend";
let client: Resend | null = null;
export async function sendEmail(to: string, subject: string, html: string, text: string) {
  const key = process.env.RESEND_API_KEY; const from = process.env.RESEND_FROM;
  if (!key || !from) throw new Error("RESEND_API_KEY and RESEND_FROM are required");
  client ??= new Resend(key);
  const result = await client.emails.send({ from, to, subject, html, text }, { idempotencyKey: `eightsquare-weekly-${to}-${new Date().toISOString().slice(0, 10)}` });
  if (result.error) throw new Error(result.error.message);
}
