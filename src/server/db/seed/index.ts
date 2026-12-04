import { fakerEN_NG as faker } from "@faker-js/faker";
import { eq } from "drizzle-orm";
import { closeDbConnections, getMigrationConnection } from "../client";
import { seedJss1PilotSchemes } from "../ai-lessons";
import { bulkUpsertStudentsAndGuardians, createStaffProfile } from "../roster";
import { memberships, tenants, user } from "../schema";
import { assertNotProduction } from "./guard";

const SEED_VALUE = 42;
export const DEMO_ADMIN_PHONE = "+2348030000001";
export const DEMO_TEACHER_PHONE = "+2348030000002";
export const DEMO_PARENT_PHONE = "+2348030000003";

export interface SeededSchool {
  id: string;
  slug: string;
  name: string;
}

/**
 * Deterministically creates two fake Nigerian schools and a demo admin user
 * for local testing and RLS isolation tests. Refuses to run in production.
 */
export async function createTwoFakeSchools(): Promise<{
  schoolA: SeededSchool;
  schoolB: SeededSchool;
  demoAdminUserId: string;
}> {
  assertNotProduction();
  faker.seed(SEED_VALUE);

  const { db } = getMigrationConnection();
  const suffix = faker.string.alphanumeric(6).toLowerCase();

  const schoolAData = {
    slug: `lagos-academy-${suffix}`,
    name: `${faker.person.lastName()} Royal Academy, Lagos`,
    tier: "pro" as const,
    studentQuotaOverride: 2000,
  };
  const schoolBData = {
    slug: `abuja-college-${suffix}`,
    name: `${faker.person.lastName()} Heritage College, Abuja`,
    tier: "free" as const,
  };

  const [schoolA] = await db
    .insert(tenants)
    .values(schoolAData)
    .onConflictDoUpdate({
      target: tenants.slug,
      set: {
        name: schoolAData.name,
        tier: schoolAData.tier,
        studentQuotaOverride: schoolAData.studentQuotaOverride,
      },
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

  const [existingAdmin] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.phoneNumber, DEMO_ADMIN_PHONE))
    .limit(1);

  const demoAdminUserId = existingAdmin?.id ?? "seed-demo-admin-001";
  if (!existingAdmin) {
    await db.insert(user).values({
      id: demoAdminUserId,
      name: "Demo School Admin",
      phoneNumber: DEMO_ADMIN_PHONE,
      phoneNumberVerified: true,
    });
  }

  await db
    .insert(memberships)
    .values([
      { tenantId: schoolA.id, userId: demoAdminUserId, role: "admin", status: "active" },
      { tenantId: schoolB.id, userId: demoAdminUserId, role: "admin", status: "active" },
    ])
    .onConflictDoNothing();

  await seedJss1PilotSchemes();

  return { schoolA, schoolB, demoAdminUserId };
}

async function seedDemoRoles(tenantId: string): Promise<void> {
  await createStaffProfile(tenantId, {
    staffNo: "SEED-STF-001",
    fullName: "Demo Teacher",
    phoneNumber: DEMO_TEACHER_PHONE,
    roleTitle: "Class Teacher",
  });

  await bulkUpsertStudentsAndGuardians(tenantId, [
    {
      admissionNo: "SEED-STU-001",
      firstName: "Amina",
      lastName: "Bello",
      gender: "F",
      className: "",
      armName: "",
      guardianName: "Demo Parent",
      guardianPhone: DEMO_PARENT_PHONE,
      relationship: "guardian",
    },
  ]);
}

const isDirectExecution =
  typeof process !== "undefined" &&
  process.argv[1]?.replace(/\\/g, "/").endsWith("src/server/db/seed/index.ts");

if (isDirectExecution) {
  createTwoFakeSchools()
    .then(async ({ schoolA, schoolB }) => {
      await seedDemoRoles(schoolA.id);
      console.log("Seeded schools:", schoolA.slug, schoolB.slug);
      console.log("Demo admin phone:", DEMO_ADMIN_PHONE);
      console.log("Demo teacher phone:", DEMO_TEACHER_PHONE);
      console.log("Demo parent phone:", DEMO_PARENT_PHONE);
      await closeDbConnections();
    })
    .catch(async (error) => {
      console.error("Seed failed:", error);
      await closeDbConnections();
      process.exit(1);
    });
}
