import "server-only";
import { auth } from "@/lib/auth";
import { getSessionUserId } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

export type ProFeature = "full_archive" | "unlimited_spar" | "spaced_queue" | "what_changed_longitudinal" | "weekly_digest" | "auto_sync";

export class ProRequiredError extends Error {
  constructor(public readonly feature: ProFeature) {
    super(`A Pro plan is required for ${feature}.`);
    this.name = "ProRequiredError";
  }
}

export function hasProAccess(plan: string | null | undefined, _feature: ProFeature): boolean {
  return _feature === "auto_sync" || plan === "pro";
}

export async function requirePro(feature: ProFeature): Promise<void> {
  const userId = getSessionUserId(await auth());
  if (!userId) throw new ProRequiredError(feature);
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { plan: true } });
  if (!hasProAccess(user?.plan, feature)) throw new ProRequiredError(feature);
}
