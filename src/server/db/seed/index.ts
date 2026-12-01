import { fakerEN_NG as faker } from "@faker-js/faker";
import { closeDbConnections, getMigrationConnection } from "../client";
import { tenants } from "../schema";
import { assertNotProduction } from "./guard";

const SEED_VALUE = 42;

export interface SeededSchool {
  id: string;
  slug: string;
  name: string;
}

/**
 * Deterministically creates two fake Nigerian schools for RLS isolation tests.
 * Uses the privileged migration connection and refuses to run in production.
 */
export async function createTwoFakeSchools(): Promise<{
  schoolA: SeededSchool;
  schoolB: SeededSchool;
}> {
  assertNotProduction();
  faker.seed(SEED_VALUE);

  const { db } = getMigrationConnection();
  const suffix = faker.string.alphanumeric(6).toLowerCase();

  const schoolAData = {
    slug: `lagos-academy-${suffix}`,
    name: `${faker.person.lastName()} Royal Academy, Lagos`,
  };
  const schoolBData = {
    slug: `abuja-college-${suffix}`,
    name: `${faker.person.lastName()} Heritage College, Abuja`,
  };

  const [schoolA] = await db
    .insert(tenants)
    .values(schoolAData)
    .onConflictDoUpdate({
      target: tenants.slug,
      set: { name: schoolAData.name },
    })
    .returning({ id: tenants.id, slug: tenants.slug, name: tenants.name });

  const [schoolB] = await db
    .insert(tenants)
    .values(schoolBData)
    .onConflictDoUpdate({
      target: tenants.slug,
      set: { name: schoolBData.name },
    })
    .returning({ id: tenants.id, slug: tenants.slug, name: tenants.name });

  if (!schoolA || !schoolB) {
    throw new Error("Failed to seed two fake schools.");
  }

  return { schoolA, schoolB };
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("src/server/db/seed/index.ts");

if (isDirectExecution) {
  createTwoFakeSchools()
    .then(async ({ schoolA, schoolB }) => {
      console.log("Seeded schools:", schoolA.slug, schoolB.slug);
      await closeDbConnections();
    })
    .catch(async (error) => {
      console.error("Seed failed:", error);
      await closeDbConnections();
      process.exit(1);
    });
}
