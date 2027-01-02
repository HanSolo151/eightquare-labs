-- CreateTable
CREATE TABLE "ClaimedDiagnosis" (
    "userId" TEXT NOT NULL,
    "lichessUsername" TEXT NOT NULL,
    "insight" JSONB NOT NULL,
    "analyzedAt" TIMESTAMP(3) NOT NULL,
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClaimedDiagnosis_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "ClaimedDiagnosis" ADD CONSTRAINT "ClaimedDiagnosis_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
