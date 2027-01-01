import { processNextVanityEvaluation } from "../lib/matching/vanityEvaluationQueue";
import { prisma } from "../lib/prisma";
async function main() {
  for (let i = 0; i < 20; i++) {
    const r = await processNextVanityEvaluation();
    if (!r.claimed) break;
    if (i % 5 === 0) console.log(`done ${i}`);
  }
  const u = await prisma.user.findFirst({ orderBy: { createdAt: "desc" } });
  console.log("user evals:", await prisma.gameEval.count({ where: { game: { userId: u!.id } } }), "| flags:", await prisma.flaggedMove.count({ where: { game: { userId: u!.id } } }));
}
main().finally(() => prisma.$disconnect());
