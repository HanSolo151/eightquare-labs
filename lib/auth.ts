import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { createHash } from "node:crypto";
import { DEMO_USER_ID, DEMO_USERNAME, isDemoMode } from "@/lib/demo/mode";
import { prisma } from "@/lib/prisma";
import { authConfig } from "@/lib/auth.config";
import { encryptOAuthToken } from "@/lib/auth/tokenEncryption";
import { getSessionUserId } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { attachPendingDiagnosis, DIAGNOSIS_COOKIE } from "@/lib/diagnosis/claim";
import { track } from "@/lib/analytics/track";

const USER_SELECT = { id: true, username: true, plan: true, email: true } as const;

// Full config — Node runtime only (API routes, server components).
// Extends the edge-safe authConfig with the DB-touching callbacks that
// middleware is NOT allowed to import.
export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  // The edge-safe authConfig can't hold these providers: authorize() touches
  // Prisma, which middleware bundles must never see. Demo mode swaps every
  // provider for the sample sign-in — the demo account exists only in memory.
  providers: isDemoMode
    ? [
        Credentials({
          id: "demo",
          name: "Demo",
          credentials: {},
          authorize: () => ({ id: DEMO_USER_ID, name: DEMO_USERNAME, email: null }),
        }),
      ]
    : [
        ...authConfig.providers,
        Credentials({
          id: "email",
          name: "Email",
          credentials: { token: { label: "Magic link token", type: "text" } },
          authorize: async (credentials) => {
            const token = typeof credentials?.token === "string" ? credentials.token : null;
            if (!token) return null;
            const tokenHash = createHash("sha256").update(token).digest("hex");
            const record = await prisma.emailLoginToken.findUnique({ where: { tokenHash } });
            if (!record || record.usedAt || record.expiresAt < new Date()) return null;
            await prisma.emailLoginToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
            const existing = await prisma.user.findUnique({
              where: { email: record.email },
              select: USER_SELECT,
            });
            const user = existing ?? await prisma.user.create({
              data: { email: record.email, username: record.email.split("@")[0] },
              select: USER_SELECT,
            });
            return { id: user.id, email: user.email, name: user.username };
          },
        }),
      ],
  session: { strategy: "jwt" },
  trustHost : true,
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider === "demo") return isDemoMode;

      if (account?.provider === "google" || account?.provider === "email") {
        // Google/Email is the primary durable identity: email-keyed User row.
        const email = user.email?.toLowerCase();
        if (!email) return false;
        const username = user.name ?? email.split("@")[0];
        const dbUser = await prisma.user.upsert({
          where: { email },
          // Don't clobber username on re-login: legacy Lichess users keep it
          // as their game-fetch identity until ChessAccount rows take over.
          update: {},
          create: { email, username },
          select: { id: true },
        });
        const tokenPresent = Boolean((await cookies()).get(DIAGNOSIS_COOKIE)?.value);
        await attachPendingDiagnosis(dbUser.id);
        await track("auth.claimed", {
          tokenPresent,
          provider: account.provider,
        }, dbUser.id);
        return true;
      }

      if (account?.provider === "lichess") {
        // Lichess OAuth either links a ChessAccount to the active session or,
        // when signed out, signs into/creates the lichessId-keyed User.
        const platformId = account.providerAccountId;
        if (!platformId) return false;

        const session = await auth();
        let ownerId = getSessionUserId(session);
        if (!ownerId) {
          // Standalone Lichess sign-up: the account is keyed by lichessId and
          // email stays null until the user binds one from the dashboard.
          const existing = await prisma.user.findUnique({
            where: { lichessId: platformId },
            select: { id: true },
          });
          if (existing) {
            ownerId = existing.id;
          } else {
            const created = await prisma.user.create({
              data: { lichessId: platformId, username: user.name ?? platformId, email: null },
              select: { id: true },
            });
            ownerId = created.id;
          }
        }
        if (!ownerId) return false;

        const claimed = await prisma.chessAccount.findUnique({
          where: { provider_platformId: { provider: "lichess", platformId } },
          select: { userId: true },
        });
        if (claimed && claimed.userId !== ownerId) return false;

        const username = user.name ?? platformId;
        const tokenData = {
          userId: ownerId,
          username,
          accessTokenEnc: encryptOAuthToken(account.access_token),
          refreshTokenEnc: encryptOAuthToken(account.refresh_token),
          isVerified: true,
        };
        await prisma.chessAccount.upsert({
          where: { provider_platformId: { provider: "lichess", platformId } },
          update: tokenData,
          create: { provider: "lichess", platformId, ...tokenData },
        });
        return true;
      }

      return false;
    },
    async jwt({ token, user, account }) {
      if (account?.provider === "demo") {
        token.userId = DEMO_USER_ID;
        token.username = DEMO_USERNAME;
        token.plan = "free";
        token.email = null;
      } else if (account?.provider === "google" || account?.provider === "email") {
        const email = (user?.email ?? token.email)?.toLowerCase();
        if (email) {
          const dbUser = await prisma.user.findUnique({
            where: { email },
            select: USER_SELECT,
          });
          if (dbUser) {
            token.userId = dbUser.id;
            token.username = dbUser.username;
            token.plan = dbUser.plan;
            token.email = dbUser.email;
          }
        }
      } else if (account?.provider === "lichess") {
        const platformId = account.providerAccountId as string | undefined;
        if (platformId) {
          const linked = await prisma.chessAccount.findUnique({
            where: { provider_platformId: { provider: "lichess", platformId } },
            select: { userId: true },
          });
          const dbUser = linked
            ? await prisma.user.findUnique({ where: { id: linked.userId }, select: USER_SELECT })
            : await prisma.user.findUnique({ where: { lichessId: platformId }, select: USER_SELECT });
          if (dbUser) {
            token.userId = dbUser.id;
            token.username = dbUser.username;
            token.plan = dbUser.plan;
            token.email = dbUser.email;
          }
        }
      } else if (!isDemoMode && typeof token.userId === "string") {
        // Plain session reads carry no account — re-validate the user row at
        // most once per window so a deleted/recreated account signs out
        // cleanly (returning null clears the session cookie) instead of
        // 404ing on every authed route forever.
        const lastChecked = (token.userIdCheckedAt as number | undefined) ?? 0;
        if (Date.now() - lastChecked >= 15 * 60 * 1000) {
          const stillExists = await prisma.user.findUnique({
            where: { id: token.userId },
            select: { id: true },
          });
          if (!stillExists) return null;
          token.userIdCheckedAt = Date.now();
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const extended = session.user as typeof session.user & {
          id?: string;
          plan?: string;
          username?: string;
          email?: string | null;
        };
        extended.id = token.userId as string;
        extended.plan = token.plan as string;
        extended.username = token.username as string;
        (extended as { email?: string | null }).email = token.email ?? null;
      }
      return session;
    },
  },
});
