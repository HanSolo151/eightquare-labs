-- AlterTable
ALTER TABLE "ChessAccount" ADD COLUMN     "backfillComplete" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "backfillCursor" TEXT;
