import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createAnnouncement,
  listAnnouncements,
  markClassAttendanceBatch,
} from "@/server/db/daily-ops";
import { bulkUpsertStudentsAndGuardians, createClassWithArm } from "@/server/db/roster";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import {
  cleanupSmokeRecords,
  findStudentIdByAdmissionNo,
  listAttendanceWithoutTenantContext,
  listOutboxWithoutTenantContext,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase 3 daily ops RLS isolation & outbox idempotency", () => {
  let schoolA: SeededSchool;
  let schoolB: SeededSchool;
  let demoAdminUserId: string;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolA = seeded.schoolA;
    schoolB = seeded.schoolB;
    demoAdminUserId = seeded.demoAdminUserId;
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("writes attendance + outbox idempotently and isolates School B", async () => {
    const { arm } = await createClassWithArm(schoolA.id, { className: "JSS 2", armName: "A" });
    if (!arm) throw new Error("Expected class arm to be created");

    await bulkUpsertStudentsAndGuardians(schoolA.id, [
      {
        admissionNo: "OPS-001",
        firstName: "Tunde",
        lastName: "Balogun",
        gender: "M",
        className: "JSS 2",
        armName: "A",
        guardianName: "Mrs Balogun",
        guardianPhone: "+2348035551111",
        relationship: "mother",
      },
    ]);

    const studentId = await findStudentIdByAdmissionNo(schoolA.id, "OPS-001");
    if (!studentId) throw new Error("Expected student OPS-001 to exist");

    // First submission: saves attendance and queues 1 absence alert
    const first = await markClassAttendanceBatch(schoolA.id, {
      classArmId: arm.id,
      attendanceDate: "2026-12-01",
      markedByUserId: demoAdminUserId,
      clientMutationId: "offline-batch-001",
      notifyParents: true,
      entries: [{ studentId, status: "absent" }],
    });
    expect(first.savedCount).toBe(1);
    expect(first.queuedAlerts).toBe(1);

    // Offline retry with same date: updates attendance idempotently, 0 duplicate alerts
    const retry = await markClassAttendanceBatch(schoolA.id, {
      classArmId: arm.id,
      attendanceDate: "2026-12-01",
      markedByUserId: demoAdminUserId,
      clientMutationId: "offline-batch-001",
      notifyParents: true,
      entries: [{ studentId, status: "absent" }],
    });
    expect(retry.savedCount).toBe(1);
    expect(retry.queuedAlerts).toBe(0);

    await createAnnouncement(schoolA.id, {
      title: "PTA Meeting",
      body: "Friday at 10am",
      audience: "parents",
      publishedByUserId: demoAdminUserId,
    });

    expect(await listAnnouncements(schoolA.id)).toHaveLength(1);
    expect(await listAnnouncements(schoolB.id)).toHaveLength(0);

    // Un-scoped reads return 0 rows due to forced RLS
    expect(await listAttendanceWithoutTenantContext()).toHaveLength(0);
    expect(await listOutboxWithoutTenantContext()).toHaveLength(0);
  });
});
