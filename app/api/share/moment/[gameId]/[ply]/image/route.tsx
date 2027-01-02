import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { getMomentShareData } from "@/lib/moments/momentShare";
import { verifyMomentToken } from "@/lib/moments/shareToken";

function fallback(status: number) {
  return new Response("", { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; ply: string }> },
) {
  const { gameId, ply: rawPly } = await params;
  const ply = Number(rawPly);
  const token = request.nextUrl.searchParams.get("t") ?? undefined;
  if (!Number.isSafeInteger(ply) || ply < 0 || !verifyMomentToken(token, gameId, ply)) return fallback(404);
  const data = await getMomentShareData(gameId, ply).catch(() => null);
  if (!data) return fallback(404);

  const verdict = data.cpLoss === null ? "A moment worth replaying" : `${(data.cpLoss / 100).toFixed(1)} pawn swing`;
  const move = `${data.moveNumber}.${data.moverColor === "white" ? "" : "…"}${data.san}`;
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#11120f", color: "#f4f0e7", padding: 58, fontFamily: "Arial" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, color: "#d1ad63", fontSize: 22, letterSpacing: 5, textTransform: "uppercase" }}>
        <span style={{ width: 16, height: 16, background: "#d1ad63", borderRadius: 4 }} />
        EIGHTSQUARE LABS
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ color: "#aaa99f", fontSize: 22, textTransform: "uppercase", letterSpacing: 3 }}>A moment from the archive</div>
        <div style={{ fontSize: 86, lineHeight: 1.05, fontWeight: 700 }}>{move}</div>
        <div style={{ fontSize: 34, color: "#d1ad63" }}>{verdict}</div>
        <div style={{ fontSize: 26, color: "#c3c0b8", textTransform: "capitalize" }}>{data.flagType.replace(/_/g, " ")} · {data.gamePhase}</div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", color: "#88877e", fontSize: 20 }}>
        <span>Replay the position. Learn the pattern.</span>
        <span>eightsquare.app</span>
      </div>
    </div>,
    { width: 1200, height: 630, headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } },
  );
}
