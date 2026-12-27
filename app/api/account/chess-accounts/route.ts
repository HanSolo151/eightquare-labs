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
// Does not delete synced games; it only removes the linked identity.
export async function DELETE(req: NextRequest) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const provider = req.nextUrl.searchParams.get("provider");
  if (provider !== "lichess" && provider !== "chesscom") {
    return NextResponse.json({ error: "invalid provider" }, { status: 400 });
  }
  await prisma.chessAccount.deleteMany({ where: { userId, provider } });
  return NextResponse.json({ ok: true });
}
