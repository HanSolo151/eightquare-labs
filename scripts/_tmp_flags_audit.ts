import { prisma } from "../lib/prisma";
async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  const uid = user!.id;
  const flags = await prisma.flaggedMove.findMany({
    where: { game: { userId: uid } },
    select: { id: true, flagType: true, ply: true, san: true, severity: true, timeRatio: true, ratio: true, findability: true, gameId: true },
    take: 40,
  });
  console.log("flag count:", flags.length);
  for (const f of flags.slice(0, 25)) {
    console.log(f.flagType, "| ply", f.ply, f.san, "| sev", f.severity, "| ratio", f.ratio, "| timeRatio", f.timeRatio, "| find:", JSON.stringify(f.findability));
  }
  const evals = await prisma.gameEval.count({ where: { game: { userId: uid } } });
  console.log("gameEvals:", evals);
}
main().finally(() => prisma.$disconnect());
