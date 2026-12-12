import type { PrismaClient } from "@prisma/client";
import { prisma } from "@/lib/db";
import { seedDatabase } from "../../prisma/seed.mjs";

let inflightSeed: Promise<void> | null = null;
let hasSeededDefaultDb = false;

/**
 * Ensures the database has baseline site settings, categories, admin account,
 * demo users/courses, and on-disk sample PDFs. Safe to call concurrently and idempotently.
 */
export async function ensureSeededDatabase(options?: {
  db?: PrismaClient;
  force?: boolean;
}): Promise<void> {
  const customDb = options?.db;
  const force = Boolean(options?.force);

  if (customDb) {
    await seedDatabase(customDb);
    return;
  }

  if (hasSeededDefaultDb && !force) {
    return;
  }

  if (!inflightSeed) {
    inflightSeed = seedDatabase(prisma)
      .then(() => {
        hasSeededDefaultDb = true;
      })
      .finally(() => {
        inflightSeed = null;
      });
  }

  await inflightSeed;
}
