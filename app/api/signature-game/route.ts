import { connection, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { getSignatureGame } from "@/lib/signature/getSignatureGame";

export async function GET() {
  await connection();
  const userId = getSessionUserId(await auth());
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  try {
    const game = await getSignatureGame(userId);
    return NextResponse.json({ game });
  } catch (error) {
    console.error("Signature game failed:", error);
    return NextResponse.json({ error: "signature game unavailable" }, { status: 500 });
  }
}
