import { PrismaClient } from "@prisma/client";
import { createDemoPrisma } from "@/lib/demo/memoryDb";
import { isDemoMode } from "@/lib/demo/mode";

// Standard Next.js dev-mode singleton: without this, hot reload spawns a
// new PrismaClient (and new connection pool) on every file change. Demo mode
// needs it in production too, so every route shares one set of sample data.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? (isDemoMode ? createDemoPrisma() : new PrismaClient());

if (process.env.NODE_ENV !== "production" || isDemoMode) {
  globalForPrisma.prisma = prisma;
}
