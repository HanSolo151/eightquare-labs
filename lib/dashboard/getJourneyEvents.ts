import { prisma } from "@/lib/prisma";
import { gameSourceWhere, type SourceFilter } from "@/lib/dashboard/sourceFilter";
import { openingDisplayName } from "@/lib/openings/classify";
import { MIN_PROFILE_SAMPLES } from "@/lib/bias/getBiasData";
import { getPersonalRecords, type PersonalRecords } from "@/lib/dashboard/getSignatureSignals";

/**
 * The prep timeline: dated, evidence-backed events derived from data the
 * platform already computes. No new tables — every event points at games,
 * profiles, or practice records that exist today. Events are approximations:
 * aggregates are dated at the latest relevant timestamp because the exact
 * crossing point wasn't recorded. materializing events during eval push is
 * the upgrade path if this earns a permanent surface.
 */

export type JourneyKind =
  | "archive"    // games imported / coverage milestones
  | "analysis"   // engine evaluation progress
  | "pattern"    // weaknesses, nemesis square, what changed
  | "record"     // personal records, comebacks
  | "practice"   // spar resolutions, daily puzzles
  | "milestone"  // openings, style checkpoints
  | "strength";  // anti-signature, positive mirrors

export interface JourneyEvent {
  id: string;
  /** ISO timestamp used for sorting and display. */
  date: string;
  kind: JourneyKind;
  title: string;
  detail: string;
  /** Internal game id for game links, or a dashboard path. */
  href: string | null;
}

const JOURNEY_EVENT_LIMIT = 40;
const OPENING_EVENT_LIMIT = 6;

function isMissingTable(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2021";
}

function gameHref(internalGameId: string): string {
  return `/dashboard/games/${encodeURIComponent(internalGameId)}`;
}

function recordEvents(records: PersonalRecords): JourneyEvent[] {
  const events: JourneyEvent[] = [];
  const push = (id: string, playedAt: string | null, title: string, detail: string) => {
    if (!playedAt) return;
    events.push({ id, date: playedAt, kind: "record", title, detail, href: null });
  };
  if (records.biggestComeback) {
    const worst = records.biggestComeback.worstCpForPlayer;
    const mate = records.biggestComeback.forcedMateAgainstPlayerIn;
    push(
      "record-comeback",
      records.biggestComeback.playedAt,
      "Biggest comeback",
      mate !== null
        ? `Escaped a forced mate in ${mate} against ${records.biggestComeback.opponentUsername}`
        : `Bottomed out at ${worst !== null ? `−${(Math.abs(worst) / 100).toFixed(1)}` : "a heavy deficit"} vs ${records.biggestComeback.opponentUsername} — and won`,
    );
    events[events.length - 1]!.href = gameHref(records.biggestComeback.gameId);
  }
  if (records.fastestMate) {
    push(
      "record-mate",
      records.fastestMate.playedAt,
      "Fastest mate",
      `Mate in ${records.fastestMate.mateIn} vs ${records.fastestMate.opponentUsername}`,
    );
    events[events.length - 1]!.href = gameHref(records.fastestMate.gameId);
  }
  if (records.mostAccurateGame) {
    push(
      "record-accuracy",
      records.mostAccurateGame.playedAt,
      "Most accurate game",
      `${records.mostAccurateGame.accuracyPct}% engine-best moves vs ${records.mostAccurateGame.opponentUsername}`,
    );
    events[events.length - 1]!.href = gameHref(records.mostAccurateGame.gameId);
  }
  if (records.longestWin) {
    push(
      "record-longest",
      records.longestWin.playedAt,
      "Longest win",
      `${records.longestWin.plyCount} moves vs ${records.longestWin.opponentUsername}`,
    );
    events[events.length - 1]!.href = gameHref(records.longestWin.gameId);
  }
  if (records.bestWinVsHigherRated) {
    push(
      "record-upset",
      records.bestWinVsHigherRated.playedAt,
      "Best upset",
      `Beat a ${records.bestWinVsHigherRated.ratingGap}-point higher-rated ${records.bestWinVsHigherRated.opponentUsername}`,
    );
    events[events.length - 1]!.href = gameHref(records.bestWinVsHigherRated.gameId);
  }
  return events;
}

interface OpeningFold {
  firstSeen: Map<string, { name: string; date: string; count: number }>;
}

export async function getJourneyEvents(
  userId: string,
  source: SourceFilter = "all",
  options: { includeRecords?: boolean } = {},
): Promise<JourneyEvent[]> {
  const includeRecords = options.includeRecords ?? false;
  const sourceWhere = gameSourceWhere(source);

  const [
    totalGames,
    evaluatedGames,
    firstGame,
    latestActivity,
    lastEval,
    biasProfile,
    openingGames,
    sparResolutions,
    solvedPuzzles,
    snapshots,
    records,
  ] = await Promise.all([
    prisma.game.count({ where: { userId, ...sourceWhere } }),
    prisma.game.count({ where: { userId, ...sourceWhere, eval: { isNot: null } } }),
    prisma.game.findFirst({
      where: { userId, ...sourceWhere },
      orderBy: { createdAt: "asc" },
      select: { createdAt: true },
    }),
    prisma.game.findFirst({
      where: { userId, ...sourceWhere },
      orderBy: [{ lichessCreatedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      select: { lichessCreatedAt: true, createdAt: true },
    }),
    prisma.gameEval.aggregate({ _max: { evaluatedAt: true } }).catch(() => null),
    prisma.biasProfile.findUnique({
      where: { userId },
      select: { squareBias: true, sampleSize: true, builtAt: true },
    }).catch((error: unknown) => {
      if (isMissingTable(error)) return null;
      throw error;
    }),
    prisma.game.findMany({
      where: { userId, ...sourceWhere, openingEco: { not: null } },
      orderBy: { lichessCreatedAt: { sort: "asc", nulls: "last" } },
      select: { openingEco: true, openingName: true, lichessCreatedAt: true, createdAt: true },
    }),
    prisma.resolvedSparPosition.aggregate({ _count: true, _max: { resolvedAt: true } }).catch(() => null),
    prisma.dailyPuzzleState.aggregate({ _count: true, _max: { solvedAt: true }, where: { userId, status: "solved" } }).catch(() => null),
    prisma.styleSnapshot.findMany({
      where: { userId },
      orderBy: { takenAt: "desc" },
      take: 1,
      select: { takenAt: true, gameCount: true, flagCount: true },
    }).catch((error: unknown) => {
      if (isMissingTable(error)) return [];
      throw error;
    }),
    includeRecords ? getPersonalRecords(userId, source) : Promise.resolve(null),
  ]);

  const events: JourneyEvent[] = [];
  const latestDate = (latestActivity?.lichessCreatedAt ?? latestActivity?.createdAt)?.toISOString() ?? null;

  // --- Archive -------------------------------------------------------------
  if (totalGames > 0 && firstGame) {
    events.push({
      id: "archive-import",
      date: firstGame.createdAt.toISOString(),
      kind: "archive",
      title: `Archive imported — ${totalGames} ${totalGames === 1 ? "game" : "games"}`,
      detail: "Your games became the raw material for everything below.",
      href: "/dashboard/games",
    });
  }
  if (evaluatedGames > 0 && lastEval?._max.evaluatedAt) {
    events.push({
      id: "analysis-complete",
      date: lastEval._max.evaluatedAt.toISOString(),
      kind: "analysis",
      title: `Engine review — ${evaluatedGames} of ${totalGames} games`,
      detail: evaluatedGames === totalGames
        ? "Every saved game has a full evaluation pass."
        : "More games are being analyzed in the background.",
      href: "/dashboard/games",
    });
  }

  // --- Patterns --------------------------------------------------------------
  if (biasProfile && biasProfile.sampleSize >= MIN_PROFILE_SAMPLES && biasProfile.squareBias && typeof biasProfile.squareBias === "object") {
    const entries = Object.entries(biasProfile.squareBias as Record<string, { flaggedCount?: number }>)
      .map(([square, stats]) => ({ square, flagged: typeof stats?.flaggedCount === "number" ? stats.flaggedCount : 0 }))
      .filter((entry) => /^[a-h][1-8]$/.test(entry.square))
      .sort((a, b) => b.flagged - a.flagged);
    const top = entries[0];
    if (top && top.flagged >= 3) {
      events.push({
        id: "nemesis-square",
        date: biasProfile.builtAt.toISOString(),
        kind: "pattern",
        title: `Nemesis square found: ${top.square}`,
        detail: `${top.flagged} flagged moves concentrated on one square.`,
        href: "/dashboard/signature/patterns",
      });
    }
  }

  // --- Openings ---------------------------------------------------------------
  const openingFold: OpeningFold = { firstSeen: new Map() };
  for (const game of openingGames) {
    if (!game.openingEco) continue;
    const existing = openingFold.firstSeen.get(game.openingEco);
    const date = (game.lichessCreatedAt ?? game.createdAt).toISOString();
    if (!existing) {
      openingFold.firstSeen.set(game.openingEco, {
        name: openingDisplayName(game.openingName, game.openingEco) ?? game.openingEco,
        date,
        count: 1,
      });
    } else {
      existing.count += 1;
    }
  }
  const distinctOpenings = openingFold.firstSeen.size;
  if (distinctOpenings > 0 && latestDate) {
    events.push({
      id: "opening-breadth",
      date: latestDate,
      kind: "milestone",
      title: `${distinctOpenings} ${distinctOpenings === 1 ? "opening" : "openings"} in your repertoire`,
      detail: "Distinct ECO codes across your archive.",
      href: "/dashboard/practice/openings",
    });
    const staples = [...openingFold.firstSeen.entries()]
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, OPENING_EVENT_LIMIT);
    for (const [eco, entry] of staples) {
      events.push({
        id: `opening-${eco}`,
        date: entry.date,
        kind: "milestone",
        title: `First ${entry.name}`,
        detail: `A staple — ${entry.count} games in this line.`,
        href: `/dashboard/practice/openings/${encodeURIComponent(eco)}`,
      });
    }
  }

  // --- Practice -----------------------------------------------------------------
  if (sparResolutions && sparResolutions._count > 0) {
    const at = sparResolutions._max.resolvedAt;
    events.push({
      id: "spar-resolved",
      date: (at ?? new Date()).toISOString(),
      kind: "practice",
      title: `${sparResolutions._count} ${sparResolutions._count === 1 ? "position" : "positions"} resolved in spar`,
      detail: "Flagged positions you went back and played out.",
      href: "/dashboard/practice",
    });
  }
  if (solvedPuzzles && solvedPuzzles._count > 0) {
    const at = solvedPuzzles._max.solvedAt;
    events.push({
      id: "puzzles-solved",
      date: (at ?? new Date()).toISOString(),
      kind: "practice",
      title: `${solvedPuzzles._count} daily ${solvedPuzzles._count === 1 ? "puzzle" : "puzzles"} solved`,
      detail: "Positions from your own games, replayed clean.",
      href: "/dashboard/practice/daily",
    });
  }

  // --- Records (expensive — opt-in) ----------------------------------------------
  if (records) {
    events.push(...recordEvents(records));
  }

  // --- Checkpoints ---------------------------------------------------------------
  const snapshot = snapshots[0];
  if (snapshot) {
    events.push({
      id: "style-checkpoint",
      date: snapshot.takenAt.toISOString(),
      kind: "milestone",
      title: "Style checkpoint",
      detail: `${snapshot.gameCount} games · ${snapshot.flagCount} flags in the snapshot window.`,
      href: "/dashboard/signature/trends",
    });
  }

  return events
    .filter((event) => Number.isFinite(Date.parse(event.date)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, JOURNEY_EVENT_LIMIT);
}
