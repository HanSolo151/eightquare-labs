import { connection, NextRequest, NextResponse } from "next/server";
import { fetchGames } from "@/lib/lichess/fetchGames";
import { parseGames } from "@/lib/lichess/parseGame";
import { extractAllMoveFeatures, buildPlayerProfile } from "@/lib/features/extractFeatures";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { FlaggedMove } from "@/types";
import { fetchChessComGames } from "@/lib/chesscom/fetchGames";

// Step 5 (games consistency fix): this route stays a live Lichess fetch —
// it's also the landing-page tool for logged-out visitors and for viewing
// an opponent's games, so it can't become "read the signed-in user's Game
// table" the way /api/dashboard and /api/patterns did. What it was missing
// is any connection to what Step 3 already persisted: `flagged` was always
// returned empty, so even a fully synced-and-evaluated game got its whole
// Stockfish/flag pipeline re-run client-side on every load.
//
// Fix: when the requester is signed in and viewing their own username (same
// sameUser() trim/lowercase rule GamePanel already uses before pushing an
// eval), overlay the persisted FlaggedMove rows and which games already
// have a GameEval, instead of changing the fetch source itself.

function hasConfirmedLowTierDepth(points: unknown, ply: number): boolean {
  if (!Array.isArray(points)) return false;
  const point: unknown = points[ply];
  if (typeof point !== "object" || point === null || Array.isArray(point)) return false;
  const depth = "depth" in point ? point.depth : undefined;
  return typeof depth === "number" && Number.isFinite(depth) && depth >= 16;
}

export async function GET(req: NextRequest) {
  await connection();
  const username = req.nextUrl.searchParams.get("username");
  const provider = req.nextUrl.searchParams.get("provider") === "chesscom" ? "chesscom" : "lichess";
  const chessUsername = req.nextUrl.searchParams.get("chessUsername");
  const providers = req.nextUrl.searchParams.get("providers") === "both" ? "both" : provider;
  if ((!username && providers !== "chesscom") || (providers === "both" && (!username || !chessUsername))) return NextResponse.json({ error: "username required for selected provider(s)" }, { status: 400 });

  try {
    const lichessUsername = username ?? "";
    // Fetch a wider recent sample so analysis has more than a few games to learn from.
    const games = providers === "both"
      ? (await Promise.all([
          fetchGames({ username: lichessUsername, max: 50, rated: true, perfType: "rapid" }).then((raw) => parseGames(raw, lichessUsername)),
          chessUsername ? fetchChessComGames(chessUsername, 50).then((result) => result.games) : Promise.resolve([]),
        ])).flat().sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
      : provider === "chesscom"
      ? (await fetchChessComGames(username || chessUsername || "", 50)).games
      : parseGames(await fetchGames({ username: lichessUsername, max: 50, rated: true, perfType: "rapid" }), lichessUsername);
    const allFeatures = extractAllMoveFeatures(games);
    const profile = buildPlayerProfile(username || chessUsername || "", games, allFeatures);

    let flagged: FlaggedMove[] = [];
    let evaluatedGameIds: string[] = [];
    const warnings: string[] = [];

    try {
      const session = await auth();
      const sessionUserId = (session?.user as { id?: string } | undefined)?.id;

      if (sessionUserId && games.length > 0) {
        const gameIds = games.map((g) => g.id);

        const [ownedGames, flagRows] = await Promise.all([
          prisma.game.findMany({
            where: { lichessGameId: { in: gameIds }, userId: sessionUserId },
            select: { lichessGameId: true, moves: true, eval: { select: { gameId: true, points: true } } },
          }),
          prisma.flaggedMove.findMany({
            where: { game: { lichessGameId: { in: gameIds }, userId: sessionUserId } },
            include: { game: { select: { lichessGameId: true, eval: { select: { points: true } } } } },
          }),
        ]);

        const ownedIds = new Set(ownedGames.map((g) => g.lichessGameId));
        evaluatedGameIds = ownedGames
          .filter((g) => g.eval && Array.isArray(g.eval.points) && Array.isArray(g.moves) && g.eval.points.length === g.moves.length)
          .map((g) => g.lichessGameId);

        // Games Lichess returns live but that haven't gone through /api/sync
        // yet can't accept an eval push (eval/push 404s on an unknown game —
        // see Step 3's report). Surface that instead of letting a save fail
        // silently later.
        const unsyncedCount = games.length - ownedIds.size;
        if (unsyncedCount > 0) {
          warnings.push(
            `${unsyncedCount} of ${games.length} games aren't synced to your account yet — ` +
              `run Sync from the dashboard so their analysis can be saved.`
          );
        }

        flagged = flagRows
          .filter((f) => f.cpLoss === null || f.cpLoss < 100 || f.cpLoss >= 150 ||
            hasConfirmedLowTierDepth(f.game.eval?.points, f.ply))
          .map((f) => ({
          gameId: f.game.lichessGameId,
          ply: f.ply,
          moveNumber: f.moveNumber,
          san: f.san,
          color: f.color as FlaggedMove["color"],
          flagType: f.flagType as FlaggedMove["flagType"],
          timeSpentSec: f.timeSpentSec,
          phaseAvgSec: f.phaseAvgSec,
          timeRatio: f.timeRatio,
          ratio: f.ratio,
          clockRemainingSec: f.clockRemainingSec,
          gamePhase: f.gamePhase as FlaggedMove["gamePhase"],
          cpLoss: f.cpLoss,
          mateBefore: f.mateBefore,
          mateAfter: f.mateAfter,
          causality: f.causality as unknown as FlaggedMove["causality"],
          matchedWeaknessId: f.matchedWeaknessId,
          styleDeviationScore: f.styleDeviationScore,
          absoluteAnomalyScore: f.absoluteAnomalyScore,
          severity: f.severity as FlaggedMove["severity"],
          severityBreakdown: f.severityBreakdown as unknown as FlaggedMove["severityBreakdown"],
          pivotMove: f.pivotMove as unknown as FlaggedMove["pivotMove"],
          cascadeMeta: f.cascadeMeta as unknown as FlaggedMove["cascadeMeta"],
          evalConfidence: f.evalConfidence as FlaggedMove["evalConfidence"],
          explanation: f.explanation,
          }));
      }
    } catch (overlayErr) {
      console.error("Session/DB overlay failed for /api/games (serving live data without it):", overlayErr);
      flagged = [];
      evaluatedGameIds = [];
      warnings.length = 0;
    }

    // Stockfish evaluation and move flagging for anything not already
    // persisted still runs incrementally in the browser after this response
    // loads; expensive engine work stays off the API either way.
    return NextResponse.json({ games, profile, flagged, evaluatedGameIds, warnings });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "fetch/parse failed" }, { status: 500 });
  }
}
