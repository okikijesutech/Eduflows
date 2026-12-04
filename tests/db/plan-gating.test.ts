import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PlanLimitError } from "@/server/billing/entitlements";
import { markClassAttendanceBatch } from "@/server/db/daily-ops";
import {
  bulkUpsertStudentsAndGuardians,
  createClassWithArm,
  type StudentImportRow,
} from "@/server/db/roster";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import { cleanupSmokeRecords, findStudentIdByAdmissionNo } from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase D plan quota & SMS outbox gating", () => {
  let schoolB: SeededSchool;
  let adminUserId: string;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolB = seeded.schoolB; // free tier (150 student limit, smsAlerts: false)
    adminUserId = seeded.demoAdminUserId;
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("blocks bulk import exceeding 150 students on free tier and suppresses absent SMS outbox alerts", async () => {
    const overQuotaRows: StudentImportRow[] = Array.from({ length: 151 }, (_, i) => ({
      admissionNo: `FREE-${String(i + 1).padStart(4, "0")}`,
      firstName: `Student${i + 1}`,
      lastName: "Okoro",
      gender: "M",
      className: "",
      armName: "",
      guardianName: `Parent ${i + 1}`,
      guardianPhone: `+234806${String(1000000 + i)}`,
      relationship: "guardian",
    }));

    await expect(bulkUpsertStudentsAndGuardians(schoolB.id, overQuotaRows)).rejects.toThrow(
      PlanLimitError,
    );

    const arm = await createClassWithArm(schoolB.id, { className: "JSS 1", armName: "Free" });
    const imported = await bulkUpsertStudentsAndGuardians(schoolB.id, [
      {
        admissionNo: "FREE-0001",
        firstName: "Tunde",
        lastName: "Balogun",
        gender: "M",
        className: "JSS 1",
        armName: "Free",
        guardianName: "Mrs. Balogun",
        guardianPhone: "+2348069990001",
        relationship: "guardian",
      },
    ]);
    expect(imported.upsertedStudents).toBe(1);

    const studentId = await findStudentIdByAdmissionNo(schoolB.id, "FREE-0001");
    expect(studentId).not.toBeNull();

    const attendance = await markClassAttendanceBatch(schoolB.id, {
      classArmId: arm.arm!.id,
      attendanceDate: "2026-12-04",
      markedByUserId: adminUserId,
      clientMutationId: `free-sms-gate-${Date.now()}`,
      notifyParents: true,
      entries: [{ studentId: studentId!, status: "absent" }],
    });
    expect(attendance.savedCount).toBe(1);
    expect(attendance.queuedAlerts).toBe(0);
  });
});
