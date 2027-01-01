import { prisma } from "../lib/prisma";
async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  const flags = await prisma.flaggedMove.findMany({
    where: { game: { userId: user!.id } },
    include: { game: { select: { opponentUsername: true, result: true, playerColor: true, moves: true, lichessGameId: true, eval: { select: { points: true } } } } },
  });
  for (const f of flags) {
    const pts = (f.game.eval?.points ?? []) as Array<{ ply: number; evalCp?: number | null; mate?: number | null; evalForPlayer?: number }>;
    const around = pts.filter(p => Math.abs(p.ply - f.ply) <= 8);
    console.log(`\n=== ${f.game.opponentUsername} ${f.game.result} ${f.game.playerColor} ${f.game.lichessGameId} ===`);
    console.log(`flag: ${f.flagType} ply${f.ply} ${f.san} cpLoss=${f.cpLoss} sev=${f.severity}`);
    console.log("  evals:", around.map(p => `p${p.ply}:${p.evalCp !== undefined && p.evalCp !== null ? p.evalCp : "M"+(p.mate ?? "?")}`).join(" "));
  }
}
main().finally(() => prisma.$disconnect());
