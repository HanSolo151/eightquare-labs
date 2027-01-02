import "server-only";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyDiagnosisToken } from "@/lib/diagnosis/token";

export const DIAGNOSIS_COOKIE = "eightsquare-diagnosis";

/** Save a verified anonymous insight to the newly authenticated account. */
export async function attachPendingDiagnosis(userId: string): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(DIAGNOSIS_COOKIE)?.value;
  if (!token) return false;
  const claim = verifyDiagnosisToken(token);
  if (!claim) {
    cookieStore.delete(DIAGNOSIS_COOKIE);
    return false;
  }
  try {
    const insight = {
      type: claim.insight.type,
      headline: claim.insight.headline,
      detail: claim.insight.detail,
      sampleSize: claim.insight.sampleSize,
      confidence: claim.insight.confidence,
    };
    await prisma.claimedDiagnosis.upsert({
      where: { userId },
      create: {
        userId,
        lichessUsername: claim.username,
        insight,
        analyzedAt: new Date(claim.analyzedAt),
      },
      update: {
        lichessUsername: claim.username,
        insight,
        analyzedAt: new Date(claim.analyzedAt),
        claimedAt: new Date(),
      },
    });
    cookieStore.delete(DIAGNOSIS_COOKIE);
    return true;
  } catch (error) {
    // Keep the signed cookie so a transient database failure can be retried
    // when the user returns to the claim page.
    console.error("Could not attach anonymous diagnosis to account:", error);
    return false;
  }
}
