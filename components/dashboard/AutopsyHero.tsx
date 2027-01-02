"use client";

import { useEffect, useRef } from "react";
import type { Key } from "chessground/types";
import type { GhostMoment } from "@/lib/ghost/getGhostMoment";
import ChessgroundBoard from "@/components/board/ChessgroundBoard";
import Card from "@/components/ui/Card";
import Eyebrow from "@/components/ui/Eyebrow";
import Button from "@/components/ui/Button";
import PngDownloadButton from "@/components/share/PngDownloadButton";
import { trackClient } from "@/lib/analytics/client";

export interface AutopsyHeroData {
  flagId: string;
  severity: "high" | "medium" | "low";
  explanation: string;
  gameId: string;
  ply: number;
  san: string;
  moveNumber: number;
  cpLoss: number | null;
  moment: GhostMoment;
}

export default function AutopsyHero({ data }: { data: AutopsyHeroData | null }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const viewed = useRef(false);

  useEffect(() => {
    if (!data || viewed.current) return;
    viewed.current = true;
    void trackClient("autopsy.viewed", { flagId: data.flagId, severity: data.severity, gameId: data.gameId });
  }, [data]);

  if (!data) return null;
  const ghostHref = `/dashboard/games/${encodeURIComponent(data.gameId)}/ghost?ply=${data.ply}`;
  const from = data.moment.playedUci.slice(0, 2) as Key;
  const to = data.moment.playedUci.slice(2, 4) as Key;

  return <Card variant="default" className="border-l-[3px] border-l-flag p-4 sm:p-6">
    <div ref={cardRef} className="autopsy-share-card rounded-xl bg-sheet p-1">
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(220px,0.72fr)] md:items-center">
      <div>
        <Eyebrow tone="negative">Post-game autopsy · {data.severity} severity</Eyebrow>
        <h2 className="mt-2 text-xl font-semibold tracking-tight text-ink">Move {data.moveNumber}: {data.san}</h2>
        <p className="mt-2 text-sm leading-6 text-ink-2">{data.explanation}</p>
        <p className="mt-2 text-xs text-ink-3">
          vs {data.moment.opponentUsername}
          {data.cpLoss !== null && <> · <span className="notation font-medium text-flag">−{(data.cpLoss / 100).toFixed(1)} pawns</span></>}
        </p>
      </div>
      <div className="mx-auto w-full max-w-[280px]" aria-label={`Position before ${data.san}`}>
        <ChessgroundBoard
          fen={data.moment.fenBefore}
          orientation={data.moment.playerColor}
          maxSize={280}
          ghostArrows={[{ from, to, tint: "#c84b43", label: `Played ${data.san}` }]}
        />
      </div>
    </div>
    </div>
    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
      <Button href={ghostHref} variant="primary" onClick={() => {
        void trackClient("ghost.opened", { gameId: data.gameId, ply: data.ply });
      }}>Open Ghost Replay</Button>
      <PngDownloadButton targetRef={cardRef} artifactType="autopsy" filename={`eightsquare-autopsy-${data.gameId}-${data.ply}.png`} />
    </div>
  </Card>;
}
