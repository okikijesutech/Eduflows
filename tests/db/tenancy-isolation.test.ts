import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { consumeRateLimit } from "@/server/auth/rate-limit";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import { findActiveMembership, findActiveTenantBySlug } from "@/server/db/tenancy";
import {
  cleanupSmokeRecords,
  listMembershipsWithoutTenantContext,
  seedTestUserWithMemberships,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase 1 multi-school membership isolation", () => {
  let schoolA: SeededSchool;
  let schoolB: SeededSchool;
  let multiSchoolUserId: string;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolA = seeded.schoolA;
    schoolB = seeded.schoolB;

    multiSchoolUserId = await seedTestUserWithMemberships("+2348099998888", [
      { tenantId: schoolA.id, role: "teacher" },
    ]);
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("resolves active tenants by slug", async () => {
    const found = await findActiveTenantBySlug(schoolA.slug);
    expect(found?.id).toBe(schoolA.id);
    expect(await findActiveTenantBySlug("non-existent-school")).toBeNull();
  });

  it("blocks reading memberships without tenant context", async () => {
    const rows = await listMembershipsWithoutTenantContext();
    expect(rows).toHaveLength(0);
  });

  it("isolates memberships across schools for the same user", async () => {
    const memA = await findActiveMembership(schoolA.id, multiSchoolUserId);
    const memB = await findActiveMembership(schoolB.id, multiSchoolUserId);

    expect(memA?.role).toBe("teacher");
    expect(memB).toBeNull();
  });

  it("increments Postgres rate_limits bucket cleanly", async () => {
    const key = `test-otp-${crypto.randomUUID()}`;
    const r1 = await consumeRateLimit(key, 2, 60_000);
    const r2 = await consumeRateLimit(key, 2, 60_000);
    const r3 = await consumeRateLimit(key, 2, 60_000);

    expect(r1.allowed).toBe(true);
    expect(r2.allowed).toBe(true);
    expect(r3.allowed).toBe(false);
  });
});
