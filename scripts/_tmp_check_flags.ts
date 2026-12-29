import { prisma } from "../lib/prisma";
async function main() {
  const user = await prisma.user.findFirst({ where: { username: "MY NAME" } });
  const flags = await prisma.flaggedMove.findMany({
    where: { game: { userId: user!.id } },
    include: { game: { select: { opponentUsername: true, result: true } } },
    orderBy: [{ gameId: "asc" }, { ply: "asc" }],
  });
  const byGame = new Map<string, typeof flags>();
  for (const f of flags) {
    const list = byGame.get(f.gameId) ?? [];
    list.push(f); byGame.set(f.gameId, list);
  }
  for (const [gid, list] of byGame) {
    const g = list[0].game;
    console.log(`${g.opponentUsername} ${g.result} | ${list.map(f => `${f.flagType}@${f.ply} cp=${f.cpLoss}`).join(", ")}`);
  }
  console.log("total", flags.length);
}
main().finally(() => prisma.$disconnect());
