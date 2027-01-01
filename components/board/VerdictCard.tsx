"use client";

import { useState } from "react";
import type { FlaggedMove, PivotMoveAttribution } from "@/types";
import { OpponentPanel } from "./opponentPanel";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Pill from "@/components/ui/Pill";

function pivotRankLabel(pivot: PivotMoveAttribution): string {
  if (pivot.wasTopEngineChoice) return "Engine's top choice";
  if (pivot.wasInTopN) return "Within engine's top 3";
  // multiPV only searched the top 3 lines, so a miss outside that window has
  // no recorded rank — reporting a specific "how far outside" number here
  // would be invented, not measured.
  return "Outside engine's top 3 (exact rank not evaluated)";
}

const SEVERITY_LABEL: Record<FlaggedMove["severity"], string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

function formatSentence(flag: FlaggedMove): string {
  return flag.explanation;
}

const FLAG_TYPE_LABEL: Record<FlaggedMove["flagType"], string> = {
  decision_error: "A stronger move was available",
  evaluation_cascade: "The position shifted over several moves",
  collapse: "A fast sequence changed the position",
  pattern_repeat: "A pattern to revisit",
  tilt_cascade: "The position shifted over several moves",
  time_paradox: "A long think before the position shifted",
};

export default function VerdictCard({
  flag,
  opponentLabel,
  opponentUsername,
  authenticatedUserId,
  onJump,
  onDismiss,
  onReplay, // NEW, Step 10 — optional so this stays backward compatible if a caller doesn't pass it
  pivotMove, // NEW, Step 3 — caller-resolved (list lookup or flag.pivotMove during replay); null until loaded
  pivotLoading,
  onLoadPivot, // NEW, Step 3 — optional; omit to hide the pivot section entirely
}: {
  flag: FlaggedMove;
  opponentLabel?: string;
  opponentUsername?: string;
  authenticatedUserId: string | null;
  onJump: () => void;
  onDismiss: () => void;
  onReplay?: () => void;
  pivotMove?: PivotMoveAttribution | null;
  pivotLoading?: boolean;
  onLoadPivot?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [pivotExpanded, setPivotExpanded] = useState(false);

  const stripe =
    flag.severity === "high"
      ? "border-l-flag"
      : flag.severity === "medium"
        ? "border-l-warn"
        : "border-l-steel";

  return (
    <Card variant="default" className={`mb-3 border-l-[3px] p-3.5 ${stripe}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-snug text-ink">
            <span className="notation">{flag.moveNumber}. {flag.san}</span>
            <span className="ml-1.5 font-normal text-ink-2">· {FLAG_TYPE_LABEL[flag.flagType]}</span>
          </p>
          {opponentLabel && <p className="mt-0.5 text-[11px] text-ink-3">{opponentLabel}</p>}
        </div>
        <Pill variant={flag.severity === "high" ? "negative" : flag.severity === "medium" ? "primary" : "info"} className="shrink-0">
          {SEVERITY_LABEL[flag.severity]}
        </Pill>
      </div>

      <p className="mt-2 text-xs leading-5 text-ink-2">{formatSentence(flag)}</p>
      <p className="mt-2 text-[11px] text-ink-3">
        {flag.cpLoss === null
          ? "Engine line: forced mate"
          : <><span className="notation font-semibold text-flag">−{(flag.cpLoss / 100).toFixed(1)}</span> pawns</>}
        {(flag.evalConfidence === "degraded" || flag.evalConfidence === "degraded_mate_only") && <> · lower-depth estimate</>}
        {flag.timeSpentSec > 0 && <> · <span className="notation">{flag.timeSpentSec.toFixed(1)}s</span> think</>}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-line pt-2.5">
        {onReplay && (
          <Button type="button" variant="primary" size="sm" onClick={onReplay}>Replay</Button>
        )}
        <Button type="button" variant="secondary" size="sm" onClick={onJump}>Jump</Button>
        {opponentUsername && (
          <Button type="button" variant="ghost" size="sm" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Hide opponent" : "Opponent"}
          </Button>
        )}
        {onLoadPivot && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setPivotExpanded((v) => !v);
              if (!pivotMove) onLoadPivot();
            }}
          >
            {pivotExpanded ? "Hide pivot" : "Pivot"}
          </Button>
        )}
        <Button type="button" variant="ghost" size="sm" className="ml-auto text-ink-3" onClick={onDismiss}>Hide</Button>
      </div>

      {expanded && opponentUsername && (
        <div className="mt-3 border-t border-line pt-3">
          <OpponentPanel opponentUsername={opponentUsername} userId={authenticatedUserId} />
        </div>
      )}

      {pivotExpanded && (
        <div className="mt-3 space-y-1 rounded-lg border border-line bg-well/60 px-3 py-2.5 text-xs text-ink-2">
          {pivotMove === undefined || pivotMove === null ? (
            <p className="text-ink-3">{pivotLoading ? "Loading pivot analysis…" : "Pivot analysis unavailable for this flag."}</p>
          ) : (
            <>
              <p className="font-medium text-ink">
                Pivot: <span className="notation">{pivotMove.san}</span> (move {Math.floor(pivotMove.ply / 2) + 1})
              </p>
              <p>{pivotRankLabel(pivotMove)}</p>
              {pivotMove.wasInTopN && !pivotMove.wasTopEngineChoice && (
                <p>Eval gap to engine&apos;s best: <span className="notation font-semibold">{(pivotMove.evalShiftCp / 100).toFixed(2)}</span> pawns</p>
              )}
              <p>
                Position complexity {pivotMove.complexityDelta >= 0 ? "increased" : "decreased"} by{" "}
                <span className="notation font-semibold">{Math.abs(pivotMove.complexityDelta)}</span>{" "}
                {Math.abs(pivotMove.complexityDelta) === 1 ? "reply" : "replies"} after this move
              </p>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
