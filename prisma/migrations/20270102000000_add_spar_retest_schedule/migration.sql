ALTER TABLE "SparAttempt" ADD COLUMN "nextReviewAt" TIMESTAMP(3);

DROP INDEX "SparAttempt_userId_idx";
CREATE INDEX "SparAttempt_userId_createdAt_idx" ON "SparAttempt"("userId", "createdAt");
CREATE INDEX "SparAttempt_userId_nextReviewAt_idx" ON "SparAttempt"("userId", "nextReviewAt");
CREATE INDEX "SparAttempt_userId_gameId_ply_createdAt_idx" ON "SparAttempt"("userId", "gameId", "ply", "createdAt");
