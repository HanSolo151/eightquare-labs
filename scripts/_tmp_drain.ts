import { processNextVanityEvaluation } from "../lib/matching/vanityEvaluationQueue";
import { prisma } from "../lib/prisma";
async function main() {
  for (let i = 0; i < 6; i++) {
    const r = await processNextVanityEvaluation();
    console.log(`job ${i}:`, JSON.stringify(r));
    if (!r.claimed) break;
  }
  const evals = await prisma.gameEval.count();
  const flags = await prisma.flaggedMove.count();
  console.log("total evals:", evals, "| total flags:", flags);
}
main().finally(() => prisma.$disconnect());
