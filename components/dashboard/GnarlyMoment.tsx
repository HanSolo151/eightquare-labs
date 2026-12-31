"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import type { MomentShareData } from "@/lib/moments/momentShare";
import ShareButtons from "@/components/share/ShareButtons";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";

export default function GnarlyMoment() {
  const [busy, setBusy] = useState(false);
  const [moment, setMoment] = useState<MomentShareData | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function reveal() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/moments/random", { cache: "no-store" });
      if (response.status === 404) {
        setError("No flagged moments in your archive yet — evaluate more games first.");
        return;
      }
      if (!response.ok) throw new Error("Could not load a moment.");
      setMoment(await response.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load a moment.");
    } finally {
      setBusy(false);
    }
  }

  const shareUrl = moment ? `${window.location.origin}${moment.sharePath}` : "";
  const shareText = moment?.playedLike
    ? `Move ${moment.moveNumber} ${moment.san} vs ${moment.opponent} — played like ${moment.playedLike.name} in the ${moment.playedLike.phase}. Found in my EightSquare archive.`
    : moment
      ? `Move ${moment.moveNumber} ${moment.san} vs ${moment.opponent} — a moment from my EightSquare archive.`
      : "";

  return (
    <>
      <Button type="button" variant="secondary" onClick={() => void reveal()} disabled={busy}>
        {busy ? "Digging…" : "Surprise me with a moment"}
      </Button>
      {error && !moment && <p className="mt-2 text-xs text-mute">{error}</p>}
      {moment && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[1200] overflow-y-auto bg-scrim/80 p-4 backdrop-blur-sm sm:p-8"
          role="presentation"
          onMouseDown={(event) => { if (event.target === event.currentTarget) setMoment(null); }}
        >
          <Card as="section" variant="muted" className="mx-auto my-6 max-w-lg bg-card p-5 text-ink sm:p-6">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-mute">A moment from your archive</p>
                <h2 className="mt-1 text-xl font-semibold">
                  {moment.moveNumber}.{moment.moverColor === "white" ? "" : "…"} {moment.san}
                </h2>
                <p className="mt-1 text-xs text-mute">
                  vs {moment.opponent} · {moment.result} · {moment.gamePhase}
                  {moment.openingName ? ` · ${moment.openingName}` : ""}
                </p>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setMoment(null)}>Close</Button>
            </div>
            <dl className="grid grid-cols-3 gap-3 text-sm">
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-mute">Eval swing</dt><dd className="mt-1 font-medium tabular-nums">{moment.cpLoss !== null ? `−${(moment.cpLoss / 100).toFixed(1)}` : "—"}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-mute">Decision</dt><dd className="mt-1 font-medium capitalize">{moment.flagType.replace(/_/g, " ")}</dd></div>
              <div><dt className="text-[10px] uppercase tracking-[0.18em] text-mute">Severity</dt><dd className="mt-1 font-medium capitalize">{moment.severity}</dd></div>
            </dl>
            {moment.playedLike && (
              <p className="mt-4 rounded-xl border border-line bg-panel/60 px-4 py-3 text-sm leading-6 text-ink-2">
                In {moment.playedLike.phase} positions your style sits closest to{" "}
                <span className="font-medium text-ink">{moment.playedLike.name}</span>.
              </p>
            )}
            <div className="mt-5 space-y-3">
              <ShareButtons url={shareUrl} text={shareText} />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="button" variant="primary" size="sm" href={`/dashboard/games/${moment.gameId}`}>Replay the game →</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => void reveal()} disabled={busy}>Another one</Button>
              </div>
            </div>
          </Card>
        </div>,
        document.body,
      )}
    </>
  );
}
