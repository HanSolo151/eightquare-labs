import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getGamesData } from "@/lib/dashboard/getGamesData";
import { resolveSourceFilter } from "@/lib/dashboard/sourceFilter.server";
import DashboardPageFallback from "@/components/dashboard/DashboardPageFallback";
import PageHeader from "@/components/ui/PageHeader";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";
import Button from "@/components/ui/Button";
import TextLink from "@/components/ui/TextLink";
import { SyncPanel } from "@/components/dashboard/SyncPanel";
import HistoryPreferences from "@/components/dashboard/HistoryPreferences";

const severityFill: Record<string, string> = {
  high: "bg-neg",
  medium: "bg-gold",
  low: "bg-info",
};

function resultLabel(result: string) {
  if (result === "win") return "Win";
  if (result === "loss") return "Loss";
  return "Draw";
}

interface GamesPageProps {
  searchParams: Promise<{ page?: string | string[]; opening?: string | string[]; severity?: string | string[]; phase?: string | string[]; gameIds?: string | string[]; occurrences?: string | string[]; occurrenceCount?: string | string[]; source?: string | string[]; view?: string | string[] }>;
}

export default function GamesPage(props: GamesPageProps) {
  return <Suspense fallback={<DashboardPageFallback />}><GamesPageContent {...props} /></Suspense>;
}

async function GamesPageContent({ searchParams }: GamesPageProps) {
  const [{ page: rawPage, opening: rawOpening, severity: rawSeverity, phase: rawPhase, gameIds: rawGameIds, occurrences: rawOccurrences, occurrenceCount: rawOccurrenceCount, source: rawSource, view: rawView }, session] = await Promise.all([searchParams, auth()]);
  const userId = getSessionUserId(session);
  if (!userId) return <EmptyState title="Session unavailable" detail="Sign in again to view your saved games." />;

  const pageValue = Array.isArray(rawPage) ? rawPage[0] : rawPage;
  const requestedPage = pageValue && /^\d+$/.test(pageValue) ? Number.parseInt(pageValue, 10) : 1;
  const openingValue = Array.isArray(rawOpening) ? rawOpening[0] : rawOpening;
  const severityValue = Array.isArray(rawSeverity) ? rawSeverity[0] : rawSeverity;
  const phaseValue = Array.isArray(rawPhase) ? rawPhase[0] : rawPhase;
  const gameIdsValue = Array.isArray(rawGameIds) ? rawGameIds.join(",") : rawGameIds;
  const gameIds = gameIdsValue === undefined
    ? undefined
    : [...new Set(gameIdsValue.split(",").slice(0, 50).filter((id) => /^[A-Za-z0-9_-]{1,128}$/.test(id)))];
  const occurrenceValue = Array.isArray(rawOccurrences) ? rawOccurrences.join(",") : rawOccurrences;
  const occurrencePlysByGame = new Map<string, number[]>();
  for (const token of (occurrenceValue ?? "").split(",").slice(0, 50)) {
    const match = /^([A-Za-z0-9_-]{1,128}):(\d{1,6})$/.exec(token);
    if (!match || (gameIds && !gameIds.includes(match[1]))) continue;
    const ply = Number.parseInt(match[2], 10);
    if (!Number.isSafeInteger(ply)) continue;
    occurrencePlysByGame.set(match[1], [...(occurrencePlysByGame.get(match[1]) ?? []), ply]);
  }
  const occurrenceCountValue = Array.isArray(rawOccurrenceCount) ? rawOccurrenceCount[0] : rawOccurrenceCount;
  const linkedPatternOccurrences = [...occurrencePlysByGame.values()].reduce((sum, plys) => sum + plys.length, 0);
  const parsedOccurrenceCount = occurrenceCountValue && /^\d+$/.test(occurrenceCountValue)
    ? Number(occurrenceCountValue)
    : NaN;
  const totalPatternOccurrences = Number.isSafeInteger(parsedOccurrenceCount) && parsedOccurrenceCount >= linkedPatternOccurrences
    ? parsedOccurrenceCount
    : linkedPatternOccurrences;
  const openingEco = openingValue && /^[A-E]\d{2}$/i.test(openingValue) ? openingValue.toUpperCase() : undefined;
  const severity = severityValue === "low" || severityValue === "medium" || severityValue === "high" ? severityValue : undefined;
  const phase = phaseValue === "opening" || phaseValue === "middlegame" || phaseValue === "endgame" ? phaseValue : undefined;
  const source = await resolveSourceFilter(rawSource);
  const viewValue = Array.isArray(rawView) ? rawView[0] : rawView;
  // Flagged moments are the default view; ?view=all shows the full archive.
  // Pattern-drill links (gameIds) always show their target games regardless.
  const flaggedOnly = gameIds ? false : viewValue !== "all";
  const data = await getGamesData(userId, requestedPage, { openingEco, severity, phase, gameIds, flaggedOnly }, false, source);
  const first = data.totalGames === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const last = Math.min(data.page * data.pageSize, data.totalGames);

  return (
    <div className="space-y-7 pb-12">
      <PageHeader eyebrow="Your games" title="Game library" description={<>Your saved games, ready to replay or explore.{openingEco ? ` Opening ${openingEco}.` : ""}{phase ? ` ${phase} phase.` : ""}{severity ? ` ${severity} priority moments.` : ""}{gameIds ? ` ${linkedPatternOccurrences} positions from this pattern.` : ""}</>} aside={<p className="text-xs tabular-nums text-mute">{data.evaluatedGames.toLocaleString()} / {data.totalGames.toLocaleString()} analyzed</p>} />

      {data.archiveLimited && <Card className="flex flex-wrap items-center justify-between gap-3 border border-baize/30 p-4"><p className="text-sm text-ink-2">Free archive shows the last 7 days. Pro keeps your full game history.</p><Button href="/dashboard/upgrade" size="sm">Unlock full archive</Button></Card>}

      {!gameIds && <nav aria-label="Game view" className="flex items-center gap-1 text-xs">
        <Link href={gamesPageHref(1, openingEco, severity, phase, undefined, undefined, undefined, source)} className={`rounded-full px-3 py-1 ${flaggedOnly ? "bg-panel text-ink" : "text-mute hover:text-ink"}`}>Flagged</Link>
        <Link href={gamesPageHref(1, openingEco, severity, phase, undefined, undefined, undefined, source, "all")} className={`rounded-full px-3 py-1 ${flaggedOnly ? "text-mute hover:text-ink" : "bg-panel text-ink"}`}>All games</Link>
      </nav>}

      <details id="game-sync" className="group rounded-2xl border border-line bg-card">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-4 py-3 text-sm text-ink/70 marker:content-none hover:text-ink [&::-webkit-details-marker]:hidden">
          <span>Manage your game archive</span>
          <span aria-hidden="true" className="text-mute transition-transform group-open:rotate-180">⌄</span>
        </summary>
        <div className="space-y-3 border-t border-line p-3 sm:p-4">
          <SyncPanel initialTotalGames={data.totalGames} />
          <HistoryPreferences />
        </div>
      </details>

      <Card className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs text-mute">
        <span>Showing <span className="text-ink">{first}–{last}</span> of <span className="text-ink">{data.totalGames}</span> {flaggedOnly ? "games with flags" : "saved games"}</span>
        <span>Colored ticks mark flagged moves · open a game to review it</span>
      </Card>

      {data.games.length === 0 ? (
        flaggedOnly
          ? <EmptyState title="No flagged moments yet" detail="Flags appear as your games finish analysis. Check back shortly, or browse your full archive." actionHref={`/dashboard/games?view=all${source !== "all" ? `&source=${source}` : ""}`} actionLabel="View all games" />
          : <EmptyState title="Your library is ready for a first game" detail="Open Manage your game archive above to connect a chess account and bring your games here." />
      ) : (
        <div className="grid gap-3 2xl:grid-cols-2">
          {data.games.map((game) => {
            const flagByPly = new Map(game.flags.map((flag) => [flag.ply, flag]));
            return <Card as="article" key={game.id} variant="muted" className="sm:p-5">
              <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Pill variant={game.result === "win" ? "positive" : game.result === "loss" ? "negative" : "neutral"}>{resultLabel(game.result)}</Pill>
                    <h2 className="text-sm font-medium">vs {game.opponentUsername}{game.opponentRating ? <span className="ml-1 font-normal text-mute">({game.opponentRating})</span> : null}</h2>
                    <span className="text-xs capitalize text-mute">{game.playerColor} · {game.speed ?? "chess"}{game.rated ? " · rated" : " · casual"}</span>
                  </div>
                  <p className="mt-2 truncate text-xs text-ink/70">{game.openingName ?? "Opening not recorded"}{game.openingEco ? <span className="ml-2 text-mute">{game.openingEco}</span> : null}</p>
                  <p className="mt-1 text-[11px] text-mute">{game.createdAt ? new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" }).format(game.createdAt) : "Date unavailable"} · {Math.ceil(game.moveCount / 2)} moves · {game.playerRating ? `your rating ${game.playerRating}` : "your rating unavailable"}</p>
                  {occurrencePlysByGame.has(game.id) && <p className="mt-2 text-[11px] text-gold-ink/80">Pattern occurrences: {occurrencePlysByGame.get(game.id)!.map((ply) => `move ${Math.floor(ply / 2) + 1} ${ply % 2 === 0 ? "(White)" : "(Black)"}`).join(", ")}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2 self-start">
                  <Pill variant={game.evaluated ? "positive" : "neutral"}>{game.evaluated ? "evaluated" : "pending eval"}</Pill>
                  <Pill>{game.flags.length} flag{game.flags.length === 1 ? "" : "s"}</Pill>
                  {game.flags.length > 0 && <Button href={`/dashboard/games/${encodeURIComponent(game.id)}/ghost?ply=${game.flags[0]!.ply}`} variant="primary">Ghost →</Button>}
                  <Button href={`/dashboard/games/${encodeURIComponent(game.id)}${occurrencePlysByGame.has(game.id) ? `?ply=${occurrencePlysByGame.get(game.id)![0]}&spar=1` : ""}`}>{occurrencePlysByGame.has(game.id) ? "Drill position →" : "Review →"}</Button>
                </div>
              </div>

              <div className="mt-5">
                {game.moveCount > 0 ? <div className="flex h-3 gap-px overflow-hidden rounded-full" role="img" aria-label={`${game.moveCount} half-moves; ${game.flags.length} flagged positions`}>
                  {Array.from({ length: game.moveCount }, (_, ply) => {
                    const flag = flagByPly.get(ply);
                    const description = flag ? `Move ${Math.floor(ply / 2) + 1}, ${flag.san}, ${flag.severity} ${flag.flagType}, ${flag.cpLoss === null ? "forced-mate evaluation" : `${Math.round(flag.cpLoss)} centipawn loss`}` : `Move ${Math.floor(ply / 2) + 1}, no stored flag`;
                    return <span key={ply} title={description} aria-label={description} className={`min-w-0 flex-1 ${flag ? severityFill[flag.severity] ?? "bg-faint" : ply % 2 === 0 ? "bg-panel" : "bg-panel"}`} />;
                  })}
                </div> : <p className="text-xs text-mute">No move list saved.</p>}
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[10px] text-mute">
                  <span><i className="mr-1.5 inline-block size-2 rounded-full bg-neg" />high severity</span>
                  <span><i className="mr-1.5 inline-block size-2 rounded-full bg-gold" />medium</span>
                  <span><i className="mr-1.5 inline-block size-2 rounded-full bg-info" />low</span>
                  <span className="ml-auto">{game.flags.length ? `${game.flags.length} saved analysis flag${game.flags.length === 1 ? "" : "s"}` : "No saved flags"}</span>
                </div>
              </div>
            </Card>;
          })}
        </div>
      )}

      {gameIds && <p className="text-xs text-mute">Showing {linkedPatternOccurrences} of {totalPatternOccurrences} stored occurrences{totalPatternOccurrences > linkedPatternOccurrences ? " (link capped at 50)" : ""}.</p>}
      {data.totalPages > 1 && <nav aria-label="Game pages" className="flex items-center justify-between border-t border-line pt-4 text-sm">
        {data.page > 1 ? <Link href={gamesPageHref(data.page - 1, openingEco, severity, phase, gameIds, occurrenceValue, totalPatternOccurrences, source, flaggedOnly ? undefined : "all")} className="text-ink/70 hover:text-ink">← Newer</Link> : <span className="text-faint">← Newer</span>}
        <span className="text-xs tabular-nums text-mute">Page {data.page} / {data.totalPages}</span>
        {data.page < data.totalPages ? <Link href={gamesPageHref(data.page + 1, openingEco, severity, phase, gameIds, occurrenceValue, totalPatternOccurrences, source, flaggedOnly ? undefined : "all")} className="text-ink/70 hover:text-ink">Older →</Link> : <span className="text-faint">Older →</span>}
      </nav>}
    </div>
  );
}

function gamesPageHref(page: number, openingEco?: string, severity?: string, phase?: string, gameIds?: string[], occurrences?: string, occurrenceCount?: number, source: "all" | "lichess" | "chesscom" = "all", view?: string) {
  const params = new URLSearchParams({ page: String(page) });
  if (openingEco) params.set("opening", openingEco);
  if (severity) params.set("severity", severity);
  if (phase) params.set("phase", phase);
  if (gameIds) params.set("gameIds", gameIds.join(","));
  if (occurrences) params.set("occurrences", occurrences);
  if (occurrenceCount !== undefined) params.set("occurrenceCount", String(occurrenceCount));
  if (source !== "all") params.set("source", source);
  if (view) params.set("view", view);
  return `/dashboard/games?${params.toString()}`;
}

function EmptyState({ title, detail, actionHref, actionLabel }: { title: string; detail: string; actionHref?: string; actionLabel?: string }) {
  return <Card variant="dashed" className="px-6 py-12 text-center"><p className="text-lg font-medium text-ink">{title}</p><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-mute">{detail}</p>{actionHref && actionLabel && <p className="mt-4"><TextLink href={actionHref} size="sm">{actionLabel} →</TextLink></p>}</Card>;
}
