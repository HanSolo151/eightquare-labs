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

  return (
    <Card variant="muted" className="mb-2">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <strong>{flag.moveNumber}. {flag.san} · {FLAG_TYPE_LABEL[flag.flagType]}</strong>
        <Pill variant={flag.severity === "high" ? "negative" : flag.severity === "medium" ? "primary" : "info"}>{SEVERITY_LABEL[flag.severity]}</Pill>
      </div>

      {opponentLabel && <div style={{ fontSize: 12, opacity: 0.8 }}>{opponentLabel}</div>}
      <div style={{ fontSize: 13, margin: "6px 0" }}>{formatSentence(flag)}</div>
      <div style={{ fontSize: 12, opacity: 0.8 }}>
        {flag.cpLoss === null ? "Engine line: forced mate" : `Engine evaluation changed by ${(flag.cpLoss / 100).toFixed(1)} pawns`}
        {(flag.evalConfidence === "degraded" || flag.evalConfidence === "degraded_mate_only") && <> · lower-depth estimate; review with caution</>}
        {flag.timeSpentSec > 0 && <> · played in {flag.timeSpentSec.toFixed(1)}s</>}
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <Button type="button" onClick={onJump}>Jump to move</Button>
        <Button type="button" onClick={onDismiss}>Hide this note</Button>
        {onReplay && (
          <Button type="button" onClick={onReplay}>Replay from here</Button>
        )}
        {opponentUsername && (
          <Button type="button" onClick={() => setExpanded((v) => !v)}>
            {expanded ? "Hide opponent profile" : "Show opponent profile"}
          </Button>
        )}
        {onLoadPivot && (
          <Button
            type="button"
            onClick={() => {
              setPivotExpanded((v) => !v);
              if (!pivotMove) onLoadPivot();
            }}
          >
            {pivotExpanded ? "Hide pivot analysis" : "Show pivot analysis"}
          </Button>
        )}
      </div>

      {expanded && opponentUsername && (
        <OpponentPanel opponentUsername={opponentUsername} userId={authenticatedUserId} />
      )}

      {pivotExpanded && (
        <div style={{ fontSize: 12, opacity: 0.85, marginTop: 6, paddingTop: 6, borderTop: "1px solid #333" }}>
          {pivotMove === undefined || pivotMove === null ? (
            <div>{pivotLoading ? "Loading pivot analysis…" : "Pivot analysis unavailable for this flag."}</div>
          ) : (
            <>
              <div>
                Pivot: {pivotMove.san} (move {Math.floor(pivotMove.ply / 2) + 1})
              </div>
              <div>{pivotRankLabel(pivotMove)}</div>
              {pivotMove.wasInTopN && !pivotMove.wasTopEngineChoice && (
                <div>Eval gap to engine&apos;s best: {(pivotMove.evalShiftCp / 100).toFixed(2)} pawns</div>
              )}
              <div>
                Position complexity {pivotMove.complexityDelta >= 0 ? "increased" : "decreased"} by{" "}
                {Math.abs(pivotMove.complexityDelta)}{" "}
                {Math.abs(pivotMove.complexityDelta) === 1 ? "reply" : "replies"} after this move
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
