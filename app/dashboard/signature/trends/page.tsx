import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getDashboardData } from "@/lib/dashboard/getDashboardData";
import {
  getAmbientPaceAggregate,
  getBlunderHourStats,
  getComebackIndex,
  getMostExpensiveMove,
  getSelfCpLossTrend,
} from "@/lib/dashboard/getSignatureSignals";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import MostExpensiveMove from "@/components/dashboard/MostExpensiveMove";
import ComebackIndex from "@/components/dashboard/ComebackIndex";
import BlunderHour from "@/components/dashboard/BlunderHour";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Pill from "@/components/ui/Pill";
import Card from "@/components/ui/Card";

const PHASES = ["opening", "middlegame", "endgame"] as const;

export default function PracticeFormPage({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  return <Suspense fallback={<DashboardPageFallback />}><FormPageContent searchParams={searchParams} /></Suspense>;
}

async function FormPageContent({ searchParams }: { searchParams: Promise<{ source?: string | string[] }> }) {
  const [query, userId] = await Promise.all([searchParams, auth().then((s) => getSessionUserId(s))]);
  if (!userId) return <p className="text-sm text-mute">Sign in to see your form.</p>;
  const source = await resolveSourceFilter(query.source);

  const [data, cpLossTrend, mostExpensiveMove, comebackIndex, blunderHour, ambientPace] = await Promise.all([
    getDashboardData(userId, source),
    getSelfCpLossTrend(userId, source),
    getMostExpensiveMove(userId, source),
    getComebackIndex(userId, source),
    getBlunderHourStats(userId, source),
    getAmbientPaceAggregate(userId, new Date(), source),
  ]);
  if (!data) return <p className="text-sm text-mute">Your account record is not available yet. Try refreshing after signing in.</p>;

  const profile = data.playerProfile;
  const maxSeconds = Math.max(...PHASES.map((phase) => profile?.avgMoveTimeSecByPhase[phase] ?? 0), 1);

  return <div className="space-y-7 pb-12">
    <PageHeader eyebrow="Progress / game trends" title="How your games are changing" description="Follow your decision patterns and game pace over time. Each trend is a clue to explore, with more games making the picture clearer." />

    <Card as="section" className="grid gap-6 p-5 xl:grid-cols-[1.15fr_0.85fr]">
      <section>
        <p className="text-[10px] uppercase tracking-[0.2em] text-mute">Engine review over time</p>
        <h2 className="mt-2 text-lg font-medium">Evaluation changes in recent games</h2>
        <p className="mt-1 text-xs leading-5 text-mute">Compares recent engine-marked positions with earlier ones. It needs three from each period; small changes appear steady.</p>
        {cpLossTrend ? <div className="mt-4 flex flex-wrap items-center gap-3">
          <Pill variant={cpLossTrend.trend === "improving" ? "positive" : cpLossTrend.trend === "worsening" ? "negative" : "neutral"}>{cpLossTrend.trend === "improving" ? "↓ Smaller changes" : cpLossTrend.trend === "worsening" ? "↑ Larger changes" : "→ Steady"}</Pill>
          <p className="text-xs text-mute">Previous {cpLossTrend.previousAvgCp} cp ({cpLossTrend.previousCount} moves) → recent {cpLossTrend.recentAvgCp} cp ({cpLossTrend.recentCount} moves)</p>
        </div> : <p className="mt-4 text-xs text-mute">At least three recent and three preceding flagged player moves are needed to show a trend.</p>}
      </section>

      <section className="xl:border-l xl:border-line xl:pl-6">
        <p className="text-[10px] uppercase tracking-[0.2em] text-mute">Tempo profile</p>
        <h2 className="mt-2 text-lg font-medium">Your pace by phase</h2>
        <p className="mt-1 text-xs leading-5 text-mute">Average time per move, in games that had a clock.</p>
        <div className="mt-6 space-y-4">
          {PHASES.map((phase) => {
            const seconds = profile?.avgMoveTimeSecByPhase[phase] ?? null;
            return <div key={phase}>
              <div className="mb-2 flex justify-between text-xs">
                <span className="capitalize text-ink/70">{phase}</span>
                <span className="tabular-nums text-mute">{seconds === null ? "No sample" : `${seconds.toFixed(1)} sec / move`}</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-panel"><div className="h-full rounded-full bg-gradient-to-r from-pos to-info" style={{ width: `${seconds === null ? 0 : Math.max(4, seconds / maxSeconds * 100)}%` }} /></div>
            </div>;
          })}
        </div>
        <p className="mt-4 text-xs text-mute">Profile coverage: {profile?.gamesAnalyzed ?? 0} games. Think-time only — says nothing about move quality.</p>
      </section>
    </Card>

    <div className="grid gap-6 border-b border-line pb-6 xl:grid-cols-2">
      <ComebackIndex data={comebackIndex} />
      <BlunderHour data={blunderHour} />
    </div>
    <MostExpensiveMove move={mostExpensiveMove} />
    {ambientPace && <Card>
      <p className="text-[10px] uppercase tracking-[0.2em] text-mute">Evaluation runs · this month (UTC)</p>
      <h2 className="mt-2 text-lg font-medium">Positions with a few interesting turns</h2>
      <p className="mt-1 text-xs leading-5 text-mute">Flagged moves grouped by opening and phase across your evaluated games. Clock data isn&apos;t used to guess tilt.</p>
      <p className="mt-4 text-sm text-ink">Seen in <strong className="font-semibold text-pos">{ambientPace.gameCount} games</strong>, most often in {ambientPace.openingName} during the {ambientPace.phase}.</p>
    </Card>}
  </div>;
}
