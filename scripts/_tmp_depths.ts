import { prisma } from "../lib/prisma";
async function main() {
  const user = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  const flags = await prisma.flaggedMove.findMany({
    where: { game: { userId: user!.id } },
    include: { game: { select: { opponentUsername: true, eval: { select: { points: true, engineVersion: true } } } } },
  });
  for (const f of flags.slice(0, 25)) {
    const pts = (f.game.eval?.points ?? []) as Array<{ply:number;depth:number;cpBefore:number|null;cpAfter:number|null}>;
    const p = pts.find(x=>x.ply===f.ply);
    const d16 = pts.filter(x=>x.depth>=16).length;
    console.log(`${f.game.opponentUsername} ply${f.ply} ${f.san} cpLoss=${f.cpLoss} | depth@flag=${p?.depth} d16points=${d16}/${pts.length} engine=${f.game.eval?.engineVersion}`);
  }
}
main().finally(() => prisma.$disconnect());
