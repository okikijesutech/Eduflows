import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import {
  checkAppRoleNoBypassRls,
  cleanupSmokeRecords,
  deleteSmokeRecordAsTenant,
  insertSmokeRecordAsTenant,
  insertSmokeRecordWithoutTenantContext,
  listSmokeRecordsAsTenant,
  listSmokeRecordsWithoutTenantContext,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Postgres RLS tenant isolation", () => {
  let schoolA: SeededSchool;
  let schoolB: SeededSchool;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolA = seeded.schoolA;
    schoolB = seeded.schoolB;
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("ensures app_user cannot bypass RLS", async () => {
    const isRestricted = await checkAppRoleNoBypassRls();
    expect(isRestricted).toBe(true);
  });

  it("blocks reads and writes when no tenant context is set", async () => {
    await insertSmokeRecordAsTenant(schoolA.id, "school-a-secret");

    const rows = await listSmokeRecordsWithoutTenantContext();
    expect(rows).toHaveLength(0);

    await expect(
      insertSmokeRecordWithoutTenantContext(schoolA.id, "unauthorized"),
    ).rejects.toThrow();
  });

  it("isolates School A from School B rows", async () => {
    const recA = await insertSmokeRecordAsTenant(schoolA.id, "record-a");
    const recB = await insertSmokeRecordAsTenant(schoolB.id, "record-b");

    const schoolARows = await listSmokeRecordsAsTenant(schoolA.id);
    const schoolBRows = await listSmokeRecordsAsTenant(schoolB.id);

    expect(schoolARows.some((r) => r.id === recA.id)).toBe(true);
    expect(schoolARows.some((r) => r.id === recB.id)).toBe(false);

    expect(schoolBRows.some((r) => r.id === recB.id)).toBe(true);
    expect(schoolBRows.some((r) => r.id === recA.id)).toBe(false);

    // School A cannot delete School B's record
    const deletedCount = await deleteSmokeRecordAsTenant(schoolA.id, recB.id);
    expect(deletedCount).toBe(0);
  });
});
