import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  getStudentReportCard,
  publishTermResults,
  recordSubjectScoresBatch,
  upsertSchoolBranding,
} from "@/server/db/results";
import {
  bulkUpsertStudentsAndGuardians,
  createAcademicSession,
  createClassWithArm,
  createSubject,
  createTerm,
} from "@/server/db/roster";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import {
  cleanupSmokeRecords,
  findStudentIdByAdmissionNo,
  listSubjectScoresWithoutTenantContext,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase 4 results RLS, publication gating, and dynamic branding", () => {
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

  it("hides unpublished results from parents/students, isolates School B, and uses tenant branding", async () => {
    const session = await createAcademicSession(schoolA.id, { name: "2027/2028", isActive: true });
    if (!session) throw new Error("Expected session");
    const term = await createTerm(schoolA.id, {
      sessionId: session.id,
      name: "First Term",
      isActive: true,
    });
    if (!term) throw new Error("Expected term");
    const { arm } = await createClassWithArm(schoolA.id, { className: "SS 1", armName: "A" });
    if (!arm) throw new Error("Expected arm");
    const subject = await createSubject(schoolA.id, { code: "MTH101", name: "Mathematics" });
    if (!subject) throw new Error("Expected subject");

    await bulkUpsertStudentsAndGuardians(schoolA.id, [
      {
        admissionNo: "RES-001",
        firstName: "Ngozi",
        lastName: "Eze",
        gender: "F",
        className: "SS 1",
        armName: "A",
        guardianName: "Mr Eze",
        guardianPhone: "+2348037771111",
        relationship: "father",
      },
    ]);

    const studentId = await findStudentIdByAdmissionNo(schoolA.id, "RES-001");
    if (!studentId) throw new Error("Expected student RES-001");

    await upsertSchoolBranding(schoolA.id, {
      motto: "Excellence in Lagos",
      address: "12 Allen Avenue, Ikeja",
      gradingScale: "waec",
      caMaxScore: 40,
      examMaxScore: 60,
    });

    await recordSubjectScoresBatch(schoolA.id, {
      termId: term.id,
      classArmId: arm.id,
      subjectId: subject.id,
      enteredByUserId: demoAdminUserId,
      clientMutationId: "score-batch-001",
      entries: [{ studentId, caScore: 34, examScore: 48 }],
    });

    // Unpublished: parent/student view is blocked
    const hidden = await getStudentReportCard(schoolA.id, {
      termId: term.id,
      studentId,
      enforcePublished: true,
    });
    expect(hidden).toBeNull();

    // Publish results
    await publishTermResults(schoolA.id, {
      termId: term.id,
      classArmId: arm.id,
      publishedByUserId: demoAdminUserId,
    });

    const report = await getStudentReportCard(schoolA.id, {
      termId: term.id,
      studentId,
      enforcePublished: true,
    });
    expect(report?.school.name).toBe(schoolA.name);
    expect(report?.school.motto).toBe("Excellence in Lagos");
    expect(report?.scores[0]?.totalScore).toBe(82);
    expect(report?.scores[0]?.grade).toBe("A1");

    // Cross-tenant and unscoped reads return nothing
    expect(
      await getStudentReportCard(schoolB.id, {
        termId: term.id,
        studentId,
        enforcePublished: false,
      }),
    ).toBeNull();
    expect(await listSubjectScoresWithoutTenantContext()).toHaveLength(0);
  });
});
