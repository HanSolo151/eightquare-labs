ALTER TABLE "User" ALTER COLUMN "lichessId" DROP NOT NULL;
ALTER TABLE "User" ADD COLUMN "chessComUsername" TEXT;
ALTER TABLE "User" ADD COLUMN "historyProviders" TEXT NOT NULL DEFAULT 'lichess';
ALTER TABLE "User" ADD COLUMN "chessComLastSyncedAt" TIMESTAMP(3);
ALTER TABLE "User" ADD COLUMN "chessComBackfillComplete" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "User" ADD COLUMN "chessComBackfillCursor" TEXT;
ALTER TABLE "Game" ADD COLUMN "source" TEXT NOT NULL DEFAULT 'lichess';
