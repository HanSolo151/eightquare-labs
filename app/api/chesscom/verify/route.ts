import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  chessComChallengeCode,
  fetchChessComProfilePage,
  profilePageContainsCode,
} from "@/lib/chesscom/verifyCode";

function normalizeUsername(raw: string | null): string | null {
  const username = raw?.trim().toLowerCase();
  if (!username || username.length > 25 || !/^[a-z0-9_-]+$/.test(username)) return null;
  return username;
}

// GET /api/chesscom/verify?username=… — step 1 of the binding flow.
// Returns the deterministic challenge code the user must publish on their
// Chess.com profile (Location or First Name field).
export async function GET(req: NextRequest) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const username = normalizeUsername(req.nextUrl.searchParams.get("username"));
  if (!username) return NextResponse.json({ error: "invalid username" }, { status: 400 });

  const existing = await prisma.chessAccount.findUnique({
    where: { provider_platformId: { provider: "chesscom", platformId: username } },
    select: { userId: true, isVerified: true },
  });
  if (existing && existing.userId !== userId) {
    return NextResponse.json({ error: "This Chess.com account is already linked to another user" }, { status: 409 });
  }
  if (existing?.isVerified) {
    return NextResponse.json({ bound: true, username });
  }

  const html = await fetchChessComProfilePage(username);
  if (html === null) {
    return NextResponse.json({ error: "Chess.com profile not found" }, { status: 404 });
  }

  return NextResponse.json({
    bound: false,
    username,
    code: chessComChallengeCode(userId, username),
    instructions:
      "Paste this code into your Chess.com profile's Location or First Name field, save your profile, then click Verify.",
  });
}

// POST /api/chesscom/verify { username } — step 2: re-fetch the profile and
// confirm the challenge code is published before binding the account.
export async function POST(req: NextRequest) {
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const body = (await req.json().catch(() => ({}))) as { username?: unknown };
  const username = normalizeUsername(typeof body.username === "string" ? body.username : null);
  if (!username) return NextResponse.json({ error: "invalid username" }, { status: 400 });

  const existing = await prisma.chessAccount.findUnique({
    where: { provider_platformId: { provider: "chesscom", platformId: username } },
    select: { userId: true },
  });
  if (existing && existing.userId !== userId) {
    return NextResponse.json({ error: "This Chess.com account is already linked to another user" }, { status: 409 });
  }

  const html = await fetchChessComProfilePage(username);
  if (html === null) {
    return NextResponse.json({ error: "Chess.com profile not found" }, { status: 404 });
  }

  const code = chessComChallengeCode(userId, username);
  if (!profilePageContainsCode(html, code)) {
    return NextResponse.json(
      { error: "Verification code not found on your Chess.com profile yet. Add it to your Location or First Name field and try again." },
      { status: 422 }
    );
  }

  const account = await prisma.chessAccount.upsert({
    where: { provider_platformId: { provider: "chesscom", platformId: username } },
    update: { userId, username, isVerified: true },
    create: { userId, provider: "chesscom", platformId: username, username, isVerified: true },
  });

  return NextResponse.json({
    bound: true,
    account: { provider: account.provider, platformId: account.platformId, username: account.username, isVerified: account.isVerified },
  });
}
