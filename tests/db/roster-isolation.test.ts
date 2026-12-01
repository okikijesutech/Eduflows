import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  bulkUpsertStudentsAndGuardians,
  createAcademicSession,
  createClassWithArm,
  getRosterSummary,
  type StudentImportRow,
} from "@/server/db/roster";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import { cleanupSmokeRecords, listStudentsWithoutTenantContext } from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase 2 roster RLS isolation & 1,500-student bulk upsert", () => {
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

  it("imports 1,500 students + guardian links for School A while isolating School B", async () => {
    await createAcademicSession(schoolA.id, { name: "2026/2027", isActive: true });
    await createClassWithArm(schoolA.id, { className: "JSS 1", armName: "A" });

    const rows: StudentImportRow[] = Array.from({ length: 1500 }, (_, i) => ({
      admissionNo: `LA-${String(i + 1).padStart(4, "0")}`,
      firstName: `Student${i + 1}`,
      lastName: "Adeyemi",
      gender: i % 2 === 0 ? "M" : "F",
      className: "JSS 1",
      armName: "A",
      guardianName: `Guardian ${i + 1}`,
      guardianPhone: `+234803${String(1000000 + i)}`,
      relationship: "guardian",
    }));

    const result = await bulkUpsertStudentsAndGuardians(schoolA.id, rows);
    expect(result.upsertedStudents).toBe(1500);
    expect(result.upsertedGuardians).toBe(1500);

    // Un-scoped query returns 0 rows due to RLS
    const unscoped = await listStudentsWithoutTenantContext();
    expect(unscoped).toHaveLength(0);

    // School B sees 0 students/guardians/classes
    const summaryB = await getRosterSummary(schoolB.id);
    expect(summaryB.students).toBe(0);
    expect(summaryB.guardians).toBe(0);
    expect(summaryB.classes).toBe(0);
  }, 30_000);
});
