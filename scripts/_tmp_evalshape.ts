import { prisma } from "../lib/prisma";
async function main() {
  const ev = await prisma.gameEval.findFirst({ orderBy: { evaluatedAt: "desc" } });
  const pts = ev?.points as unknown as Record<string, unknown>[];
  console.log(JSON.stringify(pts[30], null, 1));
}
main().finally(() => prisma.$disconnect());
