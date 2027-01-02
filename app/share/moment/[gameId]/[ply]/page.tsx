import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import type { Key } from "chessground/types";
import { getMomentShareData } from "@/lib/moments/momentShare";
import { verifyMomentToken } from "@/lib/moments/shareToken";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import ShareButtons from "@/components/share/ShareButtons";
import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";

export const instant = false;

export async function generateMetadata({ params, searchParams }: { params: Promise<{ gameId: string; ply: string }>; searchParams: Promise<{ t?: string }> }): Promise<Metadata> {
  const [{ gameId, ply }, { t }] = await Promise.all([params, searchParams]);
  if (!verifyMomentToken(t, gameId, Number(ply))) return { title: "A chess moment" };
  const data = await getMomentShareData(gameId, Number(ply)).catch(() => null);
  if (!data) return { title: "A chess moment" };
  const title = `Move ${data.moveNumber} ${data.san} — a moment from EightSquare`;
  const description = data.playedLike
    ? `A flagged moment vs ${data.opponent}. Played like ${data.playedLike.name} in the ${data.playedLike.phase}.`
    : `A flagged moment vs ${data.opponent} from an EightSquare archive.`;
  const image = `/api/share/moment/${encodeURIComponent(gameId)}/${encodeURIComponent(ply)}/image?t=${encodeURIComponent(t!)}`;
  return {
    title,
    description,
    openGraph: { type: "website", title, description, images: [{ url: image, width: 1200, height: 630, alt: `Chess move ${data.moveNumber} ${data.san}` }] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
}

export default async function ShareMomentPage({ params, searchParams }: { params: Promise<{ gameId: string; ply: string }>; searchParams: Promise<{ t?: string }> }) {
  await connection();
  const [{ gameId, ply }, { t }] = await Promise.all([params, searchParams]);
  const plyNumber = Number(ply);
  if (!Number.isInteger(plyNumber) || plyNumber < 0 || !verifyMomentToken(t, gameId, plyNumber)) notFound();
  const data = await getMomentShareData(gameId, plyNumber);
  if (!data) notFound();

  const headerList = await headers();
  const host = headerList.get("host") ?? "eightsquare.app";
  const proto = headerList.get("x-forwarded-proto") ?? "https";
  const shareUrl = `${proto}://${host}${data.sharePath}`;
  const shareText = data.playedLike
    ? `Move ${data.moveNumber} ${data.san} vs ${data.opponent} — played like ${data.playedLike.name} in the ${data.playedLike.phase}. Found in my EightSquare archive.`
    : `Move ${data.moveNumber} ${data.san} vs ${data.opponent} — my most expensive kind of moment. Found in my EightSquare archive.`;

  const evalSwing = data.cpLoss !== null ? `−${(data.cpLoss / 100).toFixed(1)} eval` : "eval swing unrecorded";

  return (
    <main className="min-h-screen bg-paper px-4 py-10 text-ink">
      <div className="mx-auto max-w-3xl space-y-6">
        <header className="text-center">
          <Eyebrow>EightSquare · a moment from the archive</Eyebrow>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
            {data.moveNumber}.{data.moverColor === "white" ? "" : "…"} {data.san}
          </h1>
          <p className="mt-2 text-sm text-mute">
            vs {data.opponent} · {formatDate(data.date)}
            {data.openingName ? ` · ${data.openingName}` : ""}
          </p>
        </header>

        <Card className="grid gap-6 p-5 sm:grid-cols-[minmax(0,280px)_1fr] sm:items-center">
          <div className="board-fit mx-auto w-full max-w-[280px]">
            <div className="board-box">
              <ChessgroundBoard
                fen={data.fen}
                orientation={data.playerColor}
                lastMove={data.lastMove ? ([data.lastMove[0], data.lastMove[1]] as [Key, Key]) : undefined}
              />
            </div>
          </div>
          <div className="space-y-4">
            <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-mute">Decision</dt><dd className="mt-1 font-medium capitalize">{data.flagType.replace(/_/g, " ")}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-mute">Eval swing</dt><dd className="mt-1 font-medium tabular-nums">{evalSwing}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-mute">Phase</dt><dd className="mt-1 font-medium capitalize">{data.gamePhase}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-mute">Result</dt><dd className="mt-1 font-medium">{data.result}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-mute">Severity</dt><dd className="mt-1 font-medium capitalize">{data.severity}</dd></div>
            </dl>
            {data.playedLike ? (
              <p className="rounded-xl border border-line bg-panel/60 px-4 py-3 text-sm leading-6 text-ink-2">
                In {data.playedLike.phase} positions your style vector sits closest to{" "}
                <span className="font-medium text-ink">{data.playedLike.name}</span> — a similarity
                match on how you play, not a verdict on the move. See it on{" "}
                <Link href="/dashboard/signature/style-match" className="text-gold-ink underline-offset-2 hover:underline">Style Match</Link>.
              </p>
            ) : (
              <p className="rounded-xl border border-line bg-panel/60 px-4 py-3 text-sm leading-6 text-ink-2">
                Every archive has a few of these. EightSquare surfaces them so you can replay the
                position instead of guessing what went wrong.
              </p>
            )}
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <div>
            <h2 className="text-sm font-medium">Share this moment</h2>
            <p className="mt-1 text-xs text-mute">The link opens this exact position — board, move, and context — for anyone.</p>
          </div>
          <ShareButtons url={shareUrl} text={shareText} />
          <p className="text-[11px] text-faint">Instagram has no share intent — use Copy link and paste it in your story or bio.</p>
        </Card>

        <footer className="text-center text-xs text-mute">
          Want your own mirror? <Link href="/login" className="text-gold-ink underline-offset-2 hover:underline">Connect your archive on EightSquare →</Link>
        </footer>
      </div>
    </main>
  );
}
