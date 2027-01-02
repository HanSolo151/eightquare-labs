import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());
const secret = process.env.CRON_SECRET;
const target = process.env.WEEKLY_DIGEST_CRON_URL;
if (!secret || !target) throw new Error("Set CRON_SECRET and WEEKLY_DIGEST_CRON_URL to the protected weekly-digest route before sending.");
const response = await fetch(target, { headers: { authorization: `Bearer ${secret}` } });
const body = await response.text();
if (!response.ok) throw new Error(`Weekly digest job returned ${response.status}: ${body}`);
console.log(body);
