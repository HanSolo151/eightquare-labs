import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { LeftRail } from "@/components/dashboard/LeftRail";
import PageTransition from "@/components/dashboard/PageTransition";
import DashboardControls from "@/components/dashboard/DashboardControls";
import BindEmailBanner from "@/components/dashboard/BindEmailBanner";
import AutoSyncOnBind from "@/components/dashboard/AutoSyncOnBind";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { BrandMark } from "@/components/Brand";
import ThemeToggle from "@/components/dashboard/ThemeToggle";

export default function DashboardLayout({ children }: LayoutProps<"/dashboard">) {
  return (
    <div className="bg-math-grid relative min-h-screen font-sans text-ink md:flex">
      <Suspense fallback={null}><LeftRail /></Suspense>
      <div className="min-w-0 flex-1">
        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 pb-24 sm:px-6 sm:py-8 md:pb-8 xl:max-w-[90rem] 2xl:max-w-[104rem]">
          <Suspense fallback={<DashboardLoading />}>
            <AuthenticatedDashboard>{children}</AuthenticatedDashboard>
          </Suspense>
        </div>
      </div>
    </div>
  );
}

async function AuthenticatedDashboard({ children }: { children: ReactNode }) {
  const session = await auth();
  if (!session?.user) redirect("/login");

  const userId = getSessionUserId(session);
  const [chessAccounts, userRow] = userId
    ? await Promise.all([
        prisma.chessAccount.findMany({
          where: { userId },
          select: { provider: true, platformId: true, username: true, isVerified: true, backfillComplete: true },
          orderBy: { createdAt: "asc" },
        }),
        prisma.user.findUnique({ where: { id: userId }, select: { historyBackfillComplete: true, lichessId: true } }),
      ])
    : [[], null];
  // Auto-sync fires for a fresh ?bound=... landing (handled client-side) and
  // for any verified account whose history import hasn't finished yet. The
  // no-account branch covers legacy lichessId users without a ChessAccount row.
  const autoSyncNeeded = chessAccounts.some(
    (account) => account.isVerified && !account.backfillComplete,
  ) || (chessAccounts.length === 0 && userRow?.lichessId != null && userRow?.historyBackfillComplete === false);

  return (
    <>
      <header>
        <div className="mb-6 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-line pb-3 text-xs">
          <Link href="/dashboard/home" aria-label="EightSquare home" className="flex shrink-0 items-center font-semibold tracking-wide text-ink hover:text-ink">
            <BrandMark className="h-10 w-[205px]" />
          </Link>
          <div className="flex min-w-0 items-center gap-3">
            <DashboardControls accounts={chessAccounts} />
            <p className="truncate text-mute">{session.user.name}</p>
            <ThemeToggle />
          </div>
        </div>
      </header>
      {!session.user.email && <div className="mb-6"><BindEmailBanner /></div>}
      <AutoSyncOnBind needed={autoSyncNeeded} />
      <main><PageTransition scope="section">{children}</PageTransition></main>
    </>
  );
}

function DashboardLoading() {
  return (
    <div aria-busy="true" className="space-y-8">
      <header className="space-y-5">
        <div className="h-4 w-40 animate-pulse rounded-full bg-panel" />
        <div className="h-11 animate-pulse rounded-xl border-b border-line" />
      </header>
      <main className="text-sm text-mute">Loading dashboard…</main>
    </div>
  );
}
