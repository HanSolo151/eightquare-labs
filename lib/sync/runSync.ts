import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { fetchGames, LichessFetchError } from "@/lib/lichess/fetchGames";
import { parseGames } from "@/lib/lichess/parseGame";
import { fetchChessComGames } from "@/lib/chesscom/fetchGames";
import type { ParsedGame } from "@/types";
import type { ChessAccount, User } from "@prisma/client";
import { track } from "@/lib/analytics/track";

export type SyncResult =
  | {
      ok: true;
      synced: number;
      totalGames: number;
      lastSyncedAt: Date;
      lastGameCreatedAt: Date | null;
      historyBackfillComplete: boolean;
      skipped: boolean;
    }
  | { ok: false; error: string; status?: number };

// Passive page loads are throttled so repeated dashboard visits don't
// repeatedly call the chess platforms. Explicit sync requests can bypass.
const MIN_SYNC_INTERVAL_MS = 60 * 1000;
const SYNC_PAGE_SIZE = 200;
const HISTORY_BACKFILL_BATCH_SIZE = 100;

type UserWithAccounts = User & { chessAccounts: ChessAccount[] };

async function fetchGamePages(opts: {
  username: string;
  maxGames: number | null;
  since?: number;
  until?: number;
}) {
  const games: Awaited<ReturnType<typeof fetchGames>> = [];
  let until = opts.until;
  while (opts.maxGames === null || games.length < opts.maxGames) {
    const remaining = opts.maxGames === null ? SYNC_PAGE_SIZE : opts.maxGames - games.length;
    const pageSize = Math.min(SYNC_PAGE_SIZE, remaining);
    if (pageSize <= 0) break;
    const page = await fetchGames({ username: opts.username, max: pageSize, since: opts.since, until, evals: true });
    games.push(...page);
    if (page.length < pageSize) break;

    const timestamps = page.map((game) => game.createdAt).filter((value): value is number => Number.isFinite(value));
    if (timestamps.length !== page.length) throw new Error("Cannot safely paginate Lichess games without a createdAt timestamp on every game");
    const oldestTimestamp = Math.min(...timestamps);
    if ((opts.since !== undefined && oldestTimestamp <= opts.since) || (until !== undefined && oldestTimestamp >= until)) break;
    until = oldestTimestamp - 1;
  }
  return games;
}

async function persistParsedGames(
  userId: string,
  games: ParsedGame[],
  rawLichessGames?: Awaited<ReturnType<typeof fetchGames>>,
): Promise<number> {
  if (games.length === 0) return 0;
  return prisma.$transaction(async (tx) => {
    const inserted = await tx.game.createMany({
      data: games.map((game) => ({
        // ParsedGame.id is already provider-namespaced for Chess.com
        // (`chesscom:<id>`); Lichess ids are stored raw.
        lichessGameId: game.id,
        source: game.id.startsWith("chesscom:") ? "chesscom" : "lichess",
        userId,
        playerColor: game.playerColor,
        opponentUsername: game.opponentUsername,
        opponentRating: game.opponentRating,
        playerRating: game.playerRating,
        userRatingAtTime: game.playerRating,
        moves: game.moves,
        clocks: game.clocks ?? undefined,
        clockInitialSec: game.clockInitialSec ?? null,
        clockIncrementSec: game.clockIncrementSec ?? null,
        openingName: game.openingName,
        openingEco: game.openingEco,
        result: game.result,
        lossTaggedAt: game.result === "loss" ? new Date() : null,
        rated: game.rated,
        speed: game.speed,
        lichessCreatedAt: game.createdAt ? new Date(game.createdAt) : null,
      })),
      skipDuplicates: true,
    });

    // Every stored game gets an evaluation job — flags and weakness signals
    // matter for losses and draws, not just rated wins.
    const gameIds = games.map((game) => game.id);
    if (gameIds.length > 0) {
      const storedGames = await tx.game.findMany({
        where: { userId, lichessGameId: { in: gameIds } },
        select: { id: true, result: true, lichessGameId: true },
      });
      if (storedGames.length > 0) {
        await tx.vanityEvaluationJob.createMany({
          data: storedGames.map((game) => ({ userId, gameId: game.id, priority: game.result === "loss" ? 100 : 0 })),
          skipDuplicates: true,
        });
        if (rawLichessGames) {
          const rawById = new Map(rawLichessGames.map((raw) => [raw.id, raw]));
          for (const stored of storedGames) {
            const raw = rawById.get(stored.lichessGameId);
            if (!raw || !Array.isArray(raw.analysis)) continue;
            const existingEval = await tx.gameEval.findUnique({ where: { gameId: stored.id }, select: { gameId: true } });
            if (existingEval) {
              await tx.gameEval.update({ where: { gameId: stored.id }, data: { exportAnalysis: raw.analysis as Prisma.InputJsonValue } });
            } else {
              await tx.gameEval.create({ data: {
                gameId: stored.id,
                points: [] as unknown as Prisma.InputJsonValue,
                exportAnalysis: raw.analysis as Prisma.InputJsonValue,
                engineVersion: "lichess-export-positions-v1",
                source: "lichess_export",
              } });
            }
          }
        }
      }
    }
    return inserted.count;
  });
}

interface LichessSyncState {
  since: number | undefined;
  backfillComplete: boolean;
  persist: (state: { watermark: Date | null; backfillComplete: boolean }) => Promise<unknown>;
}

async function syncLichessGames(
  user: UserWithAccounts,
  account: ChessAccount | null,
  opts: { skipIncremental?: boolean }
): Promise<{ inserted: number; fetched: number; backfillComplete: boolean; newestTimestamp: number }> {
  const username = account?.username ?? user.username;
  const state: LichessSyncState = account
    ? {
        since: account.syncWatermark?.getTime(),
        backfillComplete: account.backfillComplete,
        persist: ({ watermark, backfillComplete }) =>
          prisma.chessAccount.update({
            where: { id: account.id },
            data: { syncWatermark: watermark, backfillComplete },
          }),
      }
    : {
        since: user.lastGameCreatedAt?.getTime(),
        backfillComplete: user.historyBackfillComplete,
        persist: ({ watermark, backfillComplete }) =>
          prisma.user.update({
            where: { id: user.id },
            data: {
              lastGameCreatedAt: watermark,
              historyBackfillComplete: backfillComplete,
            },
          }),
      };

  const raw: Awaited<ReturnType<typeof fetchGames>> = [];
  const existingGameCount = await prisma.game.count({
    where: { userId: user.id, source: "lichess" },
  });
  let backfillComplete = state.backfillComplete;

  // Catch up on new games first. Historical imports are limited to one
  // 100-game batch per request so the UI can show progress between batches.
  if (state.since !== undefined && !opts.skipIncremental) {
    raw.push(...await fetchGamePages({ username, maxGames: null, since: state.since }));
  }

  if (!backfillComplete) {
    const oldestStoredGame = existingGameCount > 0
      ? await prisma.game.findFirst({
          where: { userId: user.id, source: "lichess", lichessCreatedAt: { not: null } },
          orderBy: { lichessCreatedAt: "asc" },
          select: { lichessCreatedAt: true },
        })
      : null;
    const until = oldestStoredGame?.lichessCreatedAt?.getTime();
    const history = await fetchGamePages({
      username,
      maxGames: HISTORY_BACKFILL_BATCH_SIZE,
      until: until === undefined ? undefined : until - 1,
    });
    raw.push(...history);
    backfillComplete = history.length < HISTORY_BACKFILL_BATCH_SIZE;
  }
  const games = parseGames(raw, username);
  const inserted = await persistParsedGames(user.id, games, raw);

  const newestTimestamp = games.reduce(
    (newest, game) => (game.createdAt && game.createdAt > newest ? game.createdAt : newest),
    state.since ?? 0
  );
  await state.persist({
    watermark: newestTimestamp ? new Date(newestTimestamp) : null,
    backfillComplete,
  });

  return { inserted, fetched: raw.length, backfillComplete, newestTimestamp };
}

interface ChessSyncState {
  cursor: string | null;
  backfillComplete: boolean;
  lastSyncedAt: Date | null;
  persist: (state: { cursor: string | null; backfillComplete: boolean; lastSyncedAt: Date }) => Promise<unknown>;
}

async function syncChessComGames(
  user: UserWithAccounts,
  account: ChessAccount | null
): Promise<{ inserted: number; fetched: number; backfillComplete: boolean }> {
  const username = account?.platformId ?? user.chessComUsername;
  if (!username) return { inserted: 0, fetched: 0, backfillComplete: true };

  const state: ChessSyncState = account
    ? {
        cursor: account.backfillCursor,
        backfillComplete: account.backfillComplete,
        lastSyncedAt: account.syncWatermark,
        persist: ({ cursor, backfillComplete, lastSyncedAt }) =>
          prisma.chessAccount.update({
            where: { id: account.id },
            data: { backfillCursor: cursor, backfillComplete, syncWatermark: lastSyncedAt },
          }),
      }
    : {
        cursor: user.chessComBackfillCursor,
        backfillComplete: user.chessComBackfillComplete,
        lastSyncedAt: user.chessComLastSyncedAt,
        persist: ({ cursor, backfillComplete, lastSyncedAt }) =>
          prisma.user.update({
            where: { id: user.id },
            data: {
              chessComBackfillCursor: cursor,
              chessComBackfillComplete: backfillComplete,
              chessComLastSyncedAt: lastSyncedAt,
            },
          }),
      };

  if (state.backfillComplete) {
    // Nothing historical left; still pick up the newest archive page cheaply.
    const batch = await fetchChessComGames(username, HISTORY_BACKFILL_BATCH_SIZE);
    const inserted = await persistParsedGames(user.id, batch.games);
    await state.persist({ cursor: null, backfillComplete: true, lastSyncedAt: new Date() });
    return { inserted, fetched: batch.games.length, backfillComplete: true };
  }

  const chessBatch = await fetchChessComGames(username, HISTORY_BACKFILL_BATCH_SIZE, state.cursor ?? undefined);
  const inserted = await persistParsedGames(user.id, chessBatch.games);
  const backfillComplete = chessBatch.nextCursor === null;
  await state.persist({
    cursor: chessBatch.nextCursor,
    backfillComplete,
    lastSyncedAt: new Date(),
  });
  return { inserted, fetched: chessBatch.games.length, backfillComplete };
}

/**
 * Incremental game sync for one user. Verified ChessAccount rows are the
 * source of truth; legacy User fields remain as a fallback for accounts
 * created before binding existed.
 */
export async function runSync(
  userId: string,
  opts: { force?: boolean; skipIncremental?: boolean } = {}
): Promise<SyncResult> {
  const startedAt = Date.now();
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { chessAccounts: { where: { isVerified: true } } },
    }) as UserWithAccounts | null;
    if (!user) return { ok: false, error: "user not found" };

    if (!opts.force && user.lastSyncedAt && (user.historyProviders === "lichess" || user.chessComBackfillComplete)) {
      const msSinceLastSync = Date.now() - user.lastSyncedAt.getTime();
      if (msSinceLastSync < MIN_SYNC_INTERVAL_MS) {
        const totalGames = await prisma.game.count({ where: { userId: user.id } });
        await track("sync.completed", { gamesFetched: 0, lossesTagged: 0, durationMs: Date.now() - startedAt }, user.id);
        return {
          ok: true,
          synced: 0,
          totalGames,
          lastSyncedAt: user.lastSyncedAt,
          lastGameCreatedAt: user.lastGameCreatedAt,
          historyBackfillComplete: user.historyBackfillComplete && (user.historyProviders === "lichess" || user.chessComBackfillComplete),
          skipped: true,
        };
      }
    }

    const lichessAccount = user.chessAccounts.find((a) => a.provider === "lichess");
    const chessAccount = user.chessAccounts.find((a) => a.provider === "chesscom");
    // Legacy rows keep syncing off User fields when no ChessAccount exists.
    const lichessTarget = lichessAccount ?? (user.lichessId ? null : undefined);
    const chessTarget = chessAccount ?? (user.chessComUsername ? null : undefined);

    let synced = 0;
    let gamesFetched = 0;
    let lichessBackfillComplete = user.historyBackfillComplete;
    let chessBackfillComplete = user.chessComBackfillComplete;
    let newestLichessTimestamp = user.lastGameCreatedAt?.getTime() ?? 0;

    // Verified ChessAccount bindings are authoritative — a bound account
    // always syncs. historyProviders only gates the legacy User-field path.
    const hasBoundAccounts = user.chessAccounts.length > 0;
    const doLichess = lichessTarget !== undefined && (hasBoundAccounts ? lichessAccount !== undefined : user.historyProviders !== "chesscom");
    const doChess = chessTarget !== undefined && (hasBoundAccounts ? chessAccount !== undefined : user.historyProviders !== "lichess");

    if (doLichess) {
      const result = await syncLichessGames(user, lichessAccount ?? null, { skipIncremental: opts.skipIncremental });
      synced += result.inserted;
      gamesFetched += result.fetched;
      lichessBackfillComplete = result.backfillComplete;
      newestLichessTimestamp = Math.max(newestLichessTimestamp, result.newestTimestamp);
    }

    if (doChess) {
      const result = await syncChessComGames(user, chessAccount ?? null);
      synced += result.inserted;
      gamesFetched += result.fetched;
      chessBackfillComplete = result.backfillComplete;
    }

    const lastSyncedAt = new Date();
    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        lastSyncedAt,
        lastGameCreatedAt: newestLichessTimestamp ? new Date(newestLichessTimestamp) : undefined,
        historyBackfillComplete: lichessBackfillComplete,
      },
      select: { lastGameCreatedAt: true },
    });
    const totalGames = await prisma.game.count({ where: { userId: user.id } });
    const lossesTagged = await prisma.game.count({
      where: { userId: user.id, lossTaggedAt: { gte: new Date(startedAt) } },
    });

    if (synced === 0 && !lichessBackfillComplete) {
      // Avoid retrying the same unparseable/duplicate page forever.
      lichessBackfillComplete = true;
      await prisma.user.update({ where: { id: user.id }, data: { historyBackfillComplete: true } });
    }

    // Completion must reflect the sources that actually ran — bound
    // ChessAccount rows sync regardless of the legacy historyProviders
    // preference, so a chess.com backfill on a "lichess"-pref user would
    // otherwise report complete after one batch and stall for weeks.
    const completedSources: boolean[] = [];
    if (doLichess) completedSources.push(lichessBackfillComplete);
    if (doChess) completedSources.push(chessBackfillComplete);
    const allSourcesComplete = completedSources.every(Boolean);

    await track("sync.completed", { gamesFetched, lossesTagged, durationMs: Date.now() - startedAt }, user.id);

    return {
      ok: true,
      synced,
      totalGames,
      lastSyncedAt,
      lastGameCreatedAt: updatedUser.lastGameCreatedAt,
      historyBackfillComplete: allSourcesComplete,
      skipped: false,
    };
  } catch (err) {
    console.error("Game sync failed:", err);
    if (err instanceof LichessFetchError && err.isCloudflareChallenge) {
      return { ok: false, error: err.message, status: 502 };
    }
    if (err instanceof LichessFetchError) {
      return { ok: false, error: err.message, status: err.status };
    }
    return { ok: false, error: "sync failed" };
  }
}
