import { connection, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { fetchGames, LichessFetchError } from "@/lib/lichess/fetchGames";
import { isDemoMode } from "@/lib/demo/mode";

const NEW_GAME_CHECK_LIMIT = 100;

export async function GET() {
  await connection();
  const session = await auth();
  const userId = getSessionUserId(session);
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // The sample account does not exist on Lichess.
  if (isDemoMode) return NextResponse.json({ userId, newGamesCount: 0, capped: false, lastGameTimestamp: null });

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        username: true,
        lastGameCreatedAt: true,
        lichessId: true,
        chessAccounts: { where: { provider: "lichess" }, select: { username: true }, take: 1 },
      },
    });
    if (!user) return NextResponse.json({ error: "user not found" }, { status: 404 });

    // Only users with a Lichess identity can have new Lichess games — email /
    // Chess.com-only users would otherwise hit the Lichess API with a
    // placeholder username and 404.
    const hasLichess = Boolean(user.lichessId) || user.chessAccounts.length > 0;
    if (!hasLichess) {
      return NextResponse.json({
        userId,
        newGamesCount: 0,
        capped: false,
        lastGameTimestamp: null,
      });
    }

    // The Lichess username lives on the ChessAccount once bound — user.username
    // may be a Google/email display name that Lichess doesn't know.
    const lichessUsername = user.chessAccounts[0]?.username ?? user.username;
    const games = await fetchGames({
      username: lichessUsername,
      max: NEW_GAME_CHECK_LIMIT,
      since: user.lastGameCreatedAt?.getTime(),
    });
    const lastGameTimestamp = user.lastGameCreatedAt?.getTime() ?? null;
    const newGamesCount = games.filter((game) =>
      typeof game.createdAt === "number" &&
      Number.isFinite(game.createdAt) &&
      (lastGameTimestamp === null || game.createdAt > lastGameTimestamp),
    ).length;

    return NextResponse.json({
      userId,
      newGamesCount,
      capped: newGamesCount === NEW_GAME_CHECK_LIMIT,
      lastGameTimestamp,
    });
  } catch (error) {
    console.error("New Lichess games check failed:", error);
    if (error instanceof LichessFetchError && error.isCloudflareChallenge) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    return NextResponse.json({ error: "new games check unavailable" }, { status: 502 });
  }
}
