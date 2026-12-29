import { prisma } from "../lib/prisma";
async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  const r = await prisma.vanityEvaluationJob.updateMany({
    where: { userId: user!.id, status: "queued" },
    data: { createdAt: new Date("2020-01-01") },
  });
  console.log("reprioritized:", r.count);
}
main().finally(() => prisma.$disconnect());
