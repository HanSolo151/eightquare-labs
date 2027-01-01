import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

// GET /api/account/chess-accounts — bound chess-platform identities for the
// signed-in user (drives the ConnectAccountsModal badges).
export async function GET() {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const accounts = await prisma.chessAccount.findMany({
    where: { userId },
    select: { provider: true, platformId: true, username: true, isVerified: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ accounts });
}

// DELETE /api/account/chess-accounts?provider=lichess|chesscom — unbind.
// Does not delete synced games; it only removes the linked identity and clears
// the matching legacy User sync field so sync actually stops.
export async function DELETE(req: NextRequest) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const provider = req.nextUrl.searchParams.get("provider");
  if (provider !== "lichess" && provider !== "chesscom") {
    return NextResponse.json({ error: "invalid provider" }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { email: true, lichessId: true },
  });
  if (!user) return NextResponse.json({ error: "user not found" }, { status: 404 });

  // Lichess OAuth is a login method for legacy lichessId-keyed users. Refuse
  // to strip their last way back in — they must bind an email first.
  if (provider === "lichess" && user.lichessId && !user.email) {
    return NextResponse.json(
      { error: "This is your only sign-in method. Bind an email address first, then you can unlink Lichess." },
      { status: 409 },
    );
  }

  await prisma.$transaction([
    prisma.chessAccount.deleteMany({ where: { userId, provider } }),
    prisma.user.update({
      where: { id: userId },
      data: provider === "lichess" ? { lichessId: null } : { chessComUsername: null },
    }),
  ]);
  return NextResponse.json({ ok: true });
}
