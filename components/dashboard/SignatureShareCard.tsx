"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import PngDownloadButton from "@/components/share/PngDownloadButton";

interface Props {
  username: string;
  games: number;
  evaluatedGames: number;
  patternCount: number;
  topOpenings: { name: string; eco: string; count: number }[];
  tempo: { phase: string; seconds: number | null }[];
}

export default function SignatureShareCard(props: Props) {
  const [open, setOpen] = useState(false);
  const shareRef = useRef<HTMLElement>(null);
  return <>
    <Button type="button" onClick={() => setOpen(true)}>Create a share card</Button>
    {open && typeof document !== "undefined" && createPortal(
      <div className="signature-share-overlay fixed inset-0 z-[1200] overflow-y-auto bg-black/85 p-4 sm:p-8" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
        <Card as="section" variant="muted" className="mx-auto my-4 max-w-2xl bg-card p-5 text-ink sm:p-8">
          <div className="mb-5 flex justify-end gap-2 signature-share-controls">
            <PngDownloadButton targetRef={shareRef} artifactType="signature" filename={`eightsquare-signature-${props.username}.png`} />
            <Button type="button" onClick={() => window.print()} variant="secondary">Print / save PDF</Button>
            <Button type="button" onClick={() => setOpen(false)}>Close</Button>
          </div>
          <article ref={shareRef} className="signature-share-card rounded-xl bg-card p-5 text-ink sm:p-7">
            <p className="text-[10px] uppercase tracking-[0.28em] text-mute">EightSquare · Chess snapshot</p>
            <h2 className="mt-3 text-3xl font-semibold">{props.username}&apos;s chess profile</h2>
            <p className="mt-2 text-sm text-mute">Built from {props.evaluatedGames} evaluated games in a {props.games}-game archive.</p>
            <div className="mt-7 grid gap-3 sm:grid-cols-2">
              <Card className="p-4"><p className="text-xs text-mute">Recurring patterns</p><p className="mt-2 text-3xl font-semibold">{props.patternCount}</p></Card>
              <Card className="p-4"><p className="text-xs text-mute">Most played opening</p><p className="mt-2 text-lg font-medium">{props.topOpenings[0]?.name ?? "Not enough data yet"}</p><p className="mt-1 text-xs text-mute">{props.topOpenings[0] ? `${props.topOpenings[0].eco} · ${props.topOpenings[0].count} games` : "Sync more games to build your repertoire"}</p></Card>
            </div>
            <Card className="mt-5 p-4">
              <p className="text-xs text-mute">Typical time per move</p>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {props.tempo.map((item) => <div key={item.phase}><p className="text-[10px] capitalize text-mute">{item.phase}</p><p className="mt-1 text-sm tabular-nums">{item.seconds === null ? "—" : `${item.seconds.toFixed(1)}s`}</p></div>)}
              </div>
            </Card>
            <p className="mt-6 border-t border-line pt-4 text-[10px] text-mute">A snapshot of your saved Signature data. It changes as more games are evaluated.</p>
          </article>
        </Card>
      </div>,
      document.body,
    )}
  </>;
}
