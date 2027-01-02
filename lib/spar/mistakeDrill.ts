import type { GhostMoment } from "@/lib/ghost/getGhostMoment";

export interface MistakeDrill {
  gameId: string;
  ply: number;
  positionFen: string;
  playedMoveSan: string;
  playedMoveUci: string;
  engineBetterMoveUci: string | null;
  confidencePrompt: "Were you sure?";
  evalSource: string | null;
}

/** Project a stored flag and stored Phase 3 result into a practice prompt. */
export function projectMistakeDrill(moment: GhostMoment): MistakeDrill {
  return {
    gameId: moment.gameId,
    ply: moment.ply,
    positionFen: moment.fenBefore,
    playedMoveSan: moment.playedSan,
    playedMoveUci: moment.playedUci,
    engineBetterMoveUci: moment.engineBetterMoveUci,
    confidencePrompt: "Were you sure?",
    evalSource: moment.engineEvalSource,
  };
}
