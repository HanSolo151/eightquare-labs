CREATE TABLE "CriticalMoveEval" (
    "gameId" TEXT NOT NULL,
    "ply" INTEGER NOT NULL,
    "cpBefore" DOUBLE PRECISION,
    "cpAfter" DOUBLE PRECISION,
    "mateBefore" INTEGER,
    "mateAfter" INTEGER,
    "depth" INTEGER NOT NULL,
    "bestMoveUci" TEXT,
    "source" TEXT NOT NULL,
    "evaluatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CriticalMoveEval_pkey" PRIMARY KEY ("gameId", "ply")
);
ALTER TABLE "CriticalMoveEval" ADD CONSTRAINT "CriticalMoveEval_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;
