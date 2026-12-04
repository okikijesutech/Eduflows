import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { bulkUpsertStudentsAndGuardians, isStudentLinkedToUser } from "@/server/db/roster";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import {
  cleanupSmokeRecords,
  findStudentIdByAdmissionNo,
  seedTestUserWithMemberships,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase E virtual account & checkout guardian isolation", () => {
  let schoolA: SeededSchool;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolA = seeded.schoolA;
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("allows linked parent access and rejects unlinked student ownership checks", async () => {
    const suffix = Date.now().toString().slice(-5);
    const parentAPhone = `+23480811${suffix}`;
    const parentBPhone = `+23480822${suffix}`;

    const parentAId = await seedTestUserWithMemberships(parentAPhone, [
      { tenantId: schoolA.id, role: "parent" },
    ]);
    await seedTestUserWithMemberships(parentBPhone, [{ tenantId: schoolA.id, role: "parent" }]);

    await bulkUpsertStudentsAndGuardians(schoolA.id, [
      {
        admissionNo: `VAG-A-${suffix}`,
        firstName: "Ada",
        lastName: "Eze",
        gender: "F",
        className: "",
        armName: "",
        guardianName: "Parent A",
        guardianPhone: parentAPhone,
        relationship: "mother",
      },
      {
        admissionNo: `VAG-B-${suffix}`,
        firstName: "Bola",
        lastName: "Sule",
        gender: "M",
        className: "",
        armName: "",
        guardianName: "Parent B",
        guardianPhone: parentBPhone,
        relationship: "father",
      },
    ]);

    const childAId = (await findStudentIdByAdmissionNo(schoolA.id, `VAG-A-${suffix}`))!;
    const childBId = (await findStudentIdByAdmissionNo(schoolA.id, `VAG-B-${suffix}`))!;

    expect(await isStudentLinkedToUser(schoolA.id, parentAId, childAId)).toBe(true);
    expect(await isStudentLinkedToUser(schoolA.id, parentAId, childBId)).toBe(false);
  });
});
