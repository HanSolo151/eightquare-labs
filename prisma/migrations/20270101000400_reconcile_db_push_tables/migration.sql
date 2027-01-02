-- Reconciles objects that were applied via `prisma db push` and never captured
-- in migration history: EmailLoginToken, StyleSnapshot, GameContinuation,
-- SparAttempt. Databases that already have these tables (e.g. the production
-- database) should mark this migration as applied instead of running it.

-- CreateTable
CREATE TABLE "EmailLoginToken" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailLoginToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StyleSnapshot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "takenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "vectors" JSONB NOT NULL DEFAULT '{}',
    "squareBias" JSONB NOT NULL DEFAULT '{}',
    "gameCount" INTEGER NOT NULL DEFAULT 0,
    "flagCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "StyleSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GameContinuation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "ply" INTEGER NOT NULL,
    "startingFen" TEXT NOT NULL,
    "userRating" INTEGER,
    "lines" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GameContinuation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SparAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "ply" INTEGER NOT NULL,
    "outcome" TEXT NOT NULL,
    "plies" INTEGER NOT NULL DEFAULT 0,
    "usedAssist" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SparAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EmailLoginToken_tokenHash_key" ON "EmailLoginToken"("tokenHash");

-- CreateIndex
CREATE INDEX "EmailLoginToken_email_idx" ON "EmailLoginToken"("email");

-- CreateIndex
CREATE INDEX "StyleSnapshot_userId_takenAt_idx" ON "StyleSnapshot"("userId", "takenAt");

-- CreateIndex
CREATE INDEX "GameContinuation_userId_idx" ON "GameContinuation"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GameContinuation_userId_gameId_ply_key" ON "GameContinuation"("userId", "gameId", "ply");

-- CreateIndex
CREATE INDEX "SparAttempt_userId_idx" ON "SparAttempt"("userId");

-- CreateIndex
CREATE INDEX "SparAttempt_gameId_idx" ON "SparAttempt"("gameId");

-- AddForeignKey
ALTER TABLE "StyleSnapshot" ADD CONSTRAINT "StyleSnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameContinuation" ADD CONSTRAINT "GameContinuation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameContinuation" ADD CONSTRAINT "GameContinuation_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SparAttempt" ADD CONSTRAINT "SparAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SparAttempt" ADD CONSTRAINT "SparAttempt_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "Game"("id") ON DELETE CASCADE ON UPDATE CASCADE;
