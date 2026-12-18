import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis;

/**
 * Shared PrismaClient singleton to prevent connection pool exhaustion during
 * Next.js hot reloads in development.
 */
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["warn", "error"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
