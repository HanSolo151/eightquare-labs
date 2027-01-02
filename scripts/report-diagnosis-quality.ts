import { loadEnvConfig } from "@next/env";
import { prisma } from "../lib/prisma";

loadEnvConfig(process.cwd());
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function properties(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

async function main() {
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const [events, claims] = await Promise.all([
    prisma.analyticsEvent.findMany({
      where: { createdAt: { gte: since }, event: { in: ["anonymous_diagnosis.run", "auth.claimed", "mistake.named.category", "mistake.named.freetext"] } },
      select: { event: true, userId: true, properties: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.claimedDiagnosis.findMany({ where: { claimedAt: { gte: since } }, select: { userId: true, lichessUsername: true, claimedAt: true } }),
  ]);
  const diagnoses = events.filter((event) => event.event === "anonymous_diagnosis.run");
  const claimEvents = events.filter((event) => event.event === "auth.claimed" && properties(event.properties).tokenPresent === true && event.userId !== null);
  const namingEvents = events.filter((event) => ["mistake.named.category", "mistake.named.freetext"].includes(event.event) && event.userId !== null);
  const usernames = new Set(diagnoses.flatMap((event) => typeof properties(event.properties).username === "string" ? [String(properties(event.properties).username).toLowerCase()] : []));
  const claimedUsernames = new Set<string>();
  const namedUsers = new Set<string>();

  for (const diagnosis of diagnoses) {
    const name = properties(diagnosis.properties).username;
    if (typeof name !== "string") continue;
    const normalized = name.toLowerCase();
    const deadline = new Date(diagnosis.createdAt.getTime() + WINDOW_MS);
    const matchedClaims = claims.filter((claim) => claim.lichessUsername.toLowerCase() === normalized && claim.claimedAt >= diagnosis.createdAt && claim.claimedAt <= deadline);
    const completedClaim = matchedClaims.find((claim) => claimEvents.some((event) => event.userId === claim.userId && event.createdAt >= diagnosis.createdAt && event.createdAt <= deadline));
    if (!completedClaim) continue;
    claimedUsernames.add(normalized);
    const named = namingEvents.some((event) => event.userId === completedClaim.userId && event.createdAt >= diagnosis.createdAt && event.createdAt <= deadline);
    if (named) namedUsers.add(completedClaim.userId);
  }

  console.log(`${usernames.size} diagnoses, ${claimedUsernames.size} claimed, ${namedUsers.size} distinct users named a mistake (last 30 days).`);
  if (namedUsers.size >= 3) {
    console.log("READY TO LAUNCH: the concierge metric threshold has been reached.");
    console.log("ANONYMOUS_DIAGNOSIS_ENABLED=1");
  } else {
    console.log(`HOLD: need 3+ distinct named mistakes (${3 - namedUsers.size} more).`);
    console.log("Do not change the public environment flag from this report.");
  }
}

main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : "Diagnosis quality report failed."); process.exitCode = 1; }).finally(() => prisma.$disconnect());
