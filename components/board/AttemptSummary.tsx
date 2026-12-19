"use client";

import type { FlaggedMove } from "@/types";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";

interface AttemptSummaryProps {
  flag: FlaggedMove;
  replaySan: string | null;      // the user's first move in the replay, null if game ended before they moved (shouldn't happen, but guarded)
  replayTimeSec: number | null;  // wall-clock seconds from board-interactive to that first move
  outcome: string;               // replayResult string from GamePanel, e.g. "Checkmate — you win"
  onRetry: () => void;
  onExit: () => void;
}

export default function AttemptSummary({
  flag,
  replaySan,
  replayTimeSec,
  outcome,
  onRetry,
  onExit,
}: AttemptSummaryProps) {
  return (
    <Card variant="muted" className="mt-2">
      <h4 className="mb-2 font-medium">Attempt summary</h4>

      <div className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-1 text-xs">
        <span className="text-neutral-500">Original move:</span>
        <span>{flag.moveNumber}. {flag.san} — {flag.timeSpentSec.toFixed(1)}s</span>

        <span className="text-neutral-500">Your replay move:</span>
        <span>
          {replaySan ?? "—"}
          {replayTimeSec !== null ? ` — ${replayTimeSec.toFixed(1)}s` : ""}
        </span>

        <span className="text-neutral-500">Outcome:</span>
        <span>{outcome}</span>
      </div>

      <div className="mt-3 flex gap-2">
        <Button onClick={onRetry} variant="primary">Retry</Button>
        <Button onClick={onExit}>Exit replay</Button>
      </div>
    </Card>
  );
}
