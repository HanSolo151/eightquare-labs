import Link from "next/link";
import type { PersonalRecords as PersonalRecordsData } from "@/lib/dashboard/getSignatureSignals";
import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(iso));
}

export default function PersonalRecords({ records }: { records: PersonalRecordsData }) {
  const { biggestComeback, longestWin, bestWinVsHigherRated, mostAccurateGame, fastestMate } = records;
  if (!biggestComeback && !longestWin && !bestWinVsHigherRated && !mostAccurateGame && !fastestMate) return null;

  return (
    <Card className="space-y-1 p-5">
      <Eyebrow>Personal records</Eyebrow>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {biggestComeback && (
          <Link
            href={`/dashboard/games/${biggestComeback.gameId}?ply=${biggestComeback.ply}`}
            className="block rounded-2xl transition hover:border-pos/30 hover:bg-panel"
          >
            <Card as="article" className="h-full">
            <p className="text-xs text-mute">Biggest recorded comeback</p>
            <p className="mt-1 text-sm text-ink">
              {biggestComeback.forcedMateAgainstPlayerIn !== null
                ? `Won after facing forced mate in ${biggestComeback.forcedMateAgainstPlayerIn}`
                : `Won after an engine evaluation put you about ${(Math.abs(biggestComeback.worstCpForPlayer ?? 0) / 100).toFixed(1)} pawns behind`}
              {` vs ${biggestComeback.opponentUsername}`}
            </p>
            {formatDate(biggestComeback.playedAt) && (
              <p className="mt-1 text-[11px] text-mute">{formatDate(biggestComeback.playedAt)}</p>
            )}
            </Card>
          </Link>
        )}
        {longestWin && (
          <Link
            href={`/dashboard/games/${longestWin.gameId}`}
            className="block rounded-2xl transition hover:border-pos/30 hover:bg-panel"
          >
            <Card as="article" className="h-full">
            <p className="text-xs text-mute">Longest win</p>
            <p className="mt-1 text-sm text-ink">
              {Math.ceil(longestWin.plyCount / 2)} moves vs {longestWin.opponentUsername}
            </p>
            {formatDate(longestWin.playedAt) && (
              <p className="mt-1 text-[11px] text-mute">{formatDate(longestWin.playedAt)}</p>
            )}
            </Card>
          </Link>
        )}
        {bestWinVsHigherRated && (
          <Link
            href={`/dashboard/games/${bestWinVsHigherRated.gameId}`}
            className="block rounded-2xl transition hover:border-pos/30 hover:bg-panel"
          >
            <Card as="article" className="h-full">
            <p className="text-xs text-mute">Best win vs. higher rated</p>
            <p className="mt-1 text-sm text-ink">
              Beat {bestWinVsHigherRated.opponentUsername} ({bestWinVsHigherRated.opponentRating})
              <span className="ml-1 text-pos">+{bestWinVsHigherRated.ratingGap} rating gap</span>
            </p>
            {formatDate(bestWinVsHigherRated.playedAt) && (
              <p className="mt-1 text-[11px] text-mute">{formatDate(bestWinVsHigherRated.playedAt)}</p>
            )}
            </Card>
          </Link>
        )}
        {mostAccurateGame && (
          <Link
            href={`/dashboard/games/${mostAccurateGame.gameId}`}
            className="block rounded-2xl transition hover:border-pos/30 hover:bg-panel"
          >
            <Card as="article" className="h-full">
            <p className="text-xs text-mute">Most accurate game</p>
            <p className="mt-1 text-sm text-ink">
              {mostAccurateGame.accuracyPct}% of your moves matched the engine&apos;s first choice vs {mostAccurateGame.opponentUsername}
            </p>
            {formatDate(mostAccurateGame.playedAt) && (
              <p className="mt-1 text-[11px] text-mute">{formatDate(mostAccurateGame.playedAt)}</p>
            )}
            </Card>
          </Link>
        )}
        {fastestMate && (
          <Link
            href={`/dashboard/games/${fastestMate.gameId}?ply=${fastestMate.ply}`}
            className="block rounded-2xl transition hover:border-pos/30 hover:bg-panel"
          >
            <Card as="article" className="h-full">
            <p className="text-xs text-mute">Fastest mate</p>
            <p className="mt-1 text-sm text-ink">
              Mate in {fastestMate.mateIn} vs {fastestMate.opponentUsername}
            </p>
            {formatDate(fastestMate.playedAt) && (
              <p className="mt-1 text-[11px] text-mute">{formatDate(fastestMate.playedAt)}</p>
            )}
            </Card>
          </Link>
        )}
      </div>
      {biggestComeback && (
        <p className="mt-3 text-[10px] leading-5 text-mute">
          Comeback estimate uses saved Stockfish evaluations at depth 10 or higher; it is an engine estimate, not a measured material count.
        </p>
      )}
    </Card>
  );
}
