import { Suspense } from "react";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getSignatureGame } from "@/lib/signature/getSignatureGame";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import SignatureGameRender from "@/components/dashboard/SignatureGameRender";

export default function SignatureGamePage() {
  return <Suspense fallback={<DashboardPageFallback />}><SignatureGameContent /></Suspense>;
}

async function SignatureGameContent() {
  const session = await auth();
  const userId = getSessionUserId(session);
  if (!userId) return <p className="text-sm text-mute">Sign in to watch your signature game.</p>;

  const game = await getSignatureGame(userId);
  if (!game) {
    return <div className="space-y-6">
      <PageHeader eyebrow="Progress" title="The signature game" description="A cinematic 3D replay of your most dramatic game — paced by your real thinking, flagged where the engine says it turned." />
      <Card variant="muted" className="p-8 text-center">
        <p className="text-sm text-ink-2">No evaluated games yet — once your archive is analyzed, your most dramatic game renders here.</p>
        <Link href="/dashboard/games" className="mt-3 inline-block text-sm font-medium text-baize hover:text-baize-hover">Go to games →</Link>
      </Card>
    </div>;
  }

  return <div className="space-y-6 pb-12">
    <PageHeader
      eyebrow="Progress"
      title="The signature game"
      description="Your most dramatic game, replayed in 3D — pieces move at the speed you actually thought, and the clock flag drops where the engine says it turned."
    />
    <SignatureGameRender game={game} />
  </div>;
}
