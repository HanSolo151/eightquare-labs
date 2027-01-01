import { prisma } from "../lib/prisma";
async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  const uid = user!.id;
  const evals = await prisma.gameEval.count({ where: { game: { userId: uid } } });
  const flags = await prisma.flaggedMove.count({ where: { game: { userId: uid } } });
  const jobs = await prisma.vanityEvaluationJob.groupBy({ by: ["status"], where: { userId: uid }, _count: true });
  console.log("user evals:", evals, "| flags:", flags, "| jobs:", JSON.stringify(jobs));
  const sample = await prisma.flaggedMove.findMany({ where: { game: { userId: uid } }, take: 8, select: { flagType: true, ply: true, san: true, ratio: true, timeRatio: true, findability: true } });
  for (const f of sample) console.log(f.flagType, "ply", f.ply, f.san, "| ratio", f.ratio, "| timeRatio", f.timeRatio, "| find", JSON.stringify(f.findability));
}
main().finally(() => prisma.$disconnect());
