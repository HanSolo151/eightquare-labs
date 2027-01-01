import { prisma } from "../lib/prisma";
async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  const r = await prisma.vanityEvaluationJob.updateMany({
    where: { userId: user!.id, status: "queued" },
    data: { createdAt: new Date("2020-01-01"), availableAt: new Date("2020-01-01") },
  });
  console.log("reprioritized:", r.count);
  // verify next claim order
  const next = await prisma.$queryRaw<{id:string}[]>`SELECT "id" FROM "VanityEvaluationJob" WHERE "status"='queued' AND "availableAt" <= now() ORDER BY "availableAt" ASC, "createdAt" ASC LIMIT 3`;
  const jobs = await prisma.vanityEvaluationJob.findMany({ where: { id: { in: next.map(j=>j.id) } }, select: { userId: true, gameId: true } });
  console.log("next 3 belong to user?", jobs.map(j=>j.userId===user!.id));
}
main().finally(() => prisma.$disconnect());
