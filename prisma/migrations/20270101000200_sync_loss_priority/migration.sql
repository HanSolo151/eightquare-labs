ALTER TABLE "User" ADD COLUMN "lastActiveAt" TIMESTAMP(3);
ALTER TABLE "Game" ADD COLUMN "lossTaggedAt" TIMESTAMP(3);
ALTER TABLE "VanityEvaluationJob" ADD COLUMN "priority" INTEGER NOT NULL DEFAULT 0;

UPDATE "Game" SET "lossTaggedAt" = COALESCE("lichessCreatedAt", "createdAt") WHERE "result" = 'loss';
UPDATE "VanityEvaluationJob" AS job
SET "priority" = 100
FROM "Game" AS game
WHERE game."id" = job."gameId" AND game."result" = 'loss';

CREATE INDEX "VanityEvaluationJob_status_priority_availableAt_idx"
ON "VanityEvaluationJob"("status", "priority", "availableAt");
