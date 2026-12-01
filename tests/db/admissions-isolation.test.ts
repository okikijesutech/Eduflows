import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  configureAdmissionNumberFormat,
  convertApplicantToStudent,
  listApplications,
  submitApplication,
  updateApplicationStatus,
} from "@/server/db/admissions";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import {
  cleanupSmokeRecords,
  findStudentIdByAdmissionNo,
  listApplicationsWithoutTenantContext,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)(
  "Phase 6 admissions enrollment, auto admission_no, and RLS isolation",
  () => {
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

    it("auto-generates admission_no from school format, converts once, and isolates School B", async () => {
      await configureAdmissionNumberFormat(schoolA.id, {
        prefix: "LRA",
        format: "{PREFIX}-{YY}-{CLASS}-{SEQ:3}",
      });

      const app = await submitApplication(schoolA.id, {
        firstName: "Zainab",
        lastName: "Yusuf",
        gender: "F",
        targetClassName: "JSS 1",
        guardianName: "Hajiya Yusuf",
        guardianPhone: "+2348039991111",
        relationship: "mother",
      });
      if (!app) throw new Error("Expected application");

      // Pending application cannot be enrolled yet
      await expect(
        convertApplicantToStudent(schoolA.id, {
          applicationId: app.id,
          actorUserId: demoAdminUserId,
        }),
      ).rejects.toThrow();

      await updateApplicationStatus(schoolA.id, {
        applicationId: app.id,
        status: "admitted",
        reviewerUserId: demoAdminUserId,
      });

      const enrolled = await convertApplicantToStudent(schoolA.id, {
        applicationId: app.id,
        actorUserId: demoAdminUserId,
      });

      const yy = String(new Date().getFullYear()).slice(-2);
      expect(enrolled.admissionNo).toBe(`LRA-${yy}-JSS1-001`);
      expect(await findStudentIdByAdmissionNo(schoolA.id, enrolled.admissionNo)).toBe(
        enrolled.studentId,
      );

      // Double conversion is blocked
      await expect(
        convertApplicantToStudent(schoolA.id, {
          applicationId: app.id,
          actorUserId: demoAdminUserId,
        }),
      ).rejects.toThrow();

      // School B and unscoped queries see 0 applications
      expect(await listApplications(schoolB.id)).toHaveLength(0);
      expect(await listApplicationsWithoutTenantContext()).toHaveLength(0);
    });
  },
);
