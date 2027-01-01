import { prisma } from "../lib/prisma";
async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  const uid = user!.id;
  const evals = await prisma.gameEval.count({ where: { game: { userId: uid } } });
  const flags = await prisma.flaggedMove.findMany({
    where: { game: { userId: uid } },
    select: { flagType: true, ply: true, san: true, severity: true, ratio: true, timeRatio: true, timeSpentSec: true, phaseAvgSec: true, cpLoss: true, findability: true, game: { select: { opponentUsername: true, result: true, moves: true } } },
    orderBy: { ply: "asc" }, take: 20,
  });
  console.log("user evals:", evals, "| flags:", flags.length);
  for (const f of flags) {
    const mv = (f.game.moves as string[])[f.ply];
    console.log(`${f.game.opponentUsername} ${f.game.result} | ${f.flagType} ply${f.ply} ${f.san} (actual:${mv}) | sev ${f.severity} cp ${f.cpLoss} | t=${f.timeSpentSec?.toFixed(1)}s ratio ${f.timeRatio?.toFixed(2)} avg ${f.phaseAvgSec?.toFixed(0)} | find ${JSON.stringify(f.findability)}`);
  }
}
main().finally(() => prisma.$disconnect());
