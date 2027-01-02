import Link from "next/link";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { attachPendingDiagnosis, DIAGNOSIS_COOKIE } from "@/lib/diagnosis/claim";
import { verifyDiagnosisToken } from "@/lib/diagnosis/token";
import LinkClaimedLichess from "@/components/diagnosis/LinkClaimedLichess";
import type { DiagnosisInsight } from "@/lib/diagnosis/cheapSignals";

export const instant = false;

export default async function ClaimedDiagnosisPage() {
  const userId = getSessionUserId(await auth());
  if (!userId) redirect("/login?claim=diagnosis");

  let diagnosis: { username: string; insight: DiagnosisInsight; analyzedAt: Date } | null = null;
  try {
    const saved = await prisma.claimedDiagnosis.findUnique({ where: { userId } });
    if (saved && typeof saved.insight === "object" && saved.insight !== null) {
      diagnosis = {
        username: saved.lichessUsername,
        insight: saved.insight as unknown as DiagnosisInsight,
        analyzedAt: saved.analyzedAt,
      };
    }
  } catch (error) {
    console.error("Claimed diagnosis lookup failed:", error);
  }

  if (!diagnosis) {
    const token = (await cookies()).get(DIAGNOSIS_COOKIE)?.value;
    const claim = verifyDiagnosisToken(token);
    if (claim) {
      await attachPendingDiagnosis(userId);
      diagnosis = { username: claim.username, insight: claim.insight, analyzedAt: new Date(claim.analyzedAt) };
    }
  }

  if (!diagnosis) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-5 px-5 text-center text-ink">
        <h1 className="text-2xl font-semibold">That diagnosis link is no longer available.</h1>
        <p className="text-sm leading-6 text-mute">Run a new public-history diagnosis to get a fresh insight for your account.</p>
        <Link href="/" className="rounded-full bg-ink px-6 py-3 text-sm font-medium text-paper">Start again</Link>
      </main>
    );
  }

  return (
    <main className="relative isolate flex min-h-screen flex-col items-center justify-center overflow-hidden bg-paper px-5 py-12 text-ink">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-math-grid opacity-80" />
      <section className="w-full max-w-xl rounded-3xl border border-line bg-card p-6 shadow-sm sm:p-9">
        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">Your Lichess history · {diagnosis.username}</p>
        <h1 className="mt-3 text-2xl font-semibold leading-snug">{diagnosis.insight.headline}</h1>
        <p className="mt-3 text-sm leading-6 text-mute">{diagnosis.insight.detail}</p>
        {diagnosis.insight.confidence === "insufficient" && <p className="mt-4 text-xs text-mute">Early read · {diagnosis.insight.sampleSize} games in this signal’s sample.</p>}
        <div className="mt-7 rounded-2xl border border-line bg-panel/50 p-4">
          <p className="text-sm font-medium">Connect this Lichess account to see the position and start working on it.</p>
          <p className="mt-1 text-xs leading-5 text-mute">You’ll authorize EightSquare to sync games from Lichess. The account username to connect is @{diagnosis.username}.</p>
          <div className="mt-4"><LinkClaimedLichess username={diagnosis.username} /></div>
        </div>
        <Link href="/dashboard/home" className="mt-6 inline-block text-xs text-mute underline underline-offset-4">Continue to EightSquare</Link>
      </section>
    </main>
  );
}
