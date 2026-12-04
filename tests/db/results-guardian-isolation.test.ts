import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  getStudentReportCard,
  publishTermResults,
  recordSubjectScoresBatch,
} from "@/server/db/results";
import {
  bulkUpsertStudentsAndGuardians,
  createAcademicSession,
  createClassWithArm,
  createSubject,
  createTerm,
  listLinkedStudentsForUser,
} from "@/server/db/roster";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import {
  cleanupSmokeRecords,
  findStudentIdByAdmissionNo,
  seedTestUserWithMemberships,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase E results guardian-link scoping", () => {
  let schoolA: SeededSchool;
  let adminUserId: string;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolA = seeded.schoolA;
    adminUserId = seeded.demoAdminUserId;
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("scopes ReportCardPicker and getStudentReportCard to linked children only", async () => {
    const suffix = Date.now().toString().slice(-5);
    const parentAPhone = `+23480711${suffix}`;
    const parentBPhone = `+23480722${suffix}`;

    const parentAId = await seedTestUserWithMemberships(parentAPhone, [
      { tenantId: schoolA.id, role: "parent" },
    ]);
    await seedTestUserWithMemberships(parentBPhone, [{ tenantId: schoolA.id, role: "parent" }]);

    const session = (await createAcademicSession(schoolA.id, {
      name: `2031/${2032}`,
      isActive: true,
    }))!;
    const term = (await createTerm(schoolA.id, { sessionId: session.id, name: "First Term" }))!;
    const arm = await createClassWithArm(schoolA.id, {
      className: "JSS 2",
      armName: `G-${suffix}`,
    });
    const subject = (await createSubject(schoolA.id, {
      name: `Civic-${suffix}`,
      code: `CIV-${suffix}`,
    }))!;

    await bulkUpsertStudentsAndGuardians(schoolA.id, [
      {
        admissionNo: `RESG-A-${suffix}`,
        firstName: "ChildA",
        lastName: "Ade",
        gender: "F",
        className: "JSS 2",
        armName: `G-${suffix}`,
        guardianName: "Parent A",
        guardianPhone: parentAPhone,
        relationship: "mother",
      },
      {
        admissionNo: `RESG-B-${suffix}`,
        firstName: "ChildB",
        lastName: "Okafor",
        gender: "M",
        className: "JSS 2",
        armName: `G-${suffix}`,
        guardianName: "Parent B",
        guardianPhone: parentBPhone,
        relationship: "father",
      },
    ]);

    const childAId = (await findStudentIdByAdmissionNo(schoolA.id, `RESG-A-${suffix}`))!;
    const childBId = (await findStudentIdByAdmissionNo(schoolA.id, `RESG-B-${suffix}`))!;

    await recordSubjectScoresBatch(schoolA.id, {
      termId: term.id,
      classArmId: arm.arm!.id,
      subjectId: subject.id,
      enteredByUserId: adminUserId,
      clientMutationId: `resg-${suffix}`,
      entries: [
        { studentId: childAId, caScore: 35, examScore: 55 },
        { studentId: childBId, caScore: 20, examScore: 30 },
      ],
    });
    await publishTermResults(schoolA.id, {
      termId: term.id,
      classArmId: arm.arm!.id,
      publishedByUserId: adminUserId,
    });

    const linkedForA = await listLinkedStudentsForUser(schoolA.id, parentAId);
    expect(linkedForA.map((s) => s.id)).toEqual([childAId]);

    const allowedIds = linkedForA.map((s) => s.id);
    const ownReport = await getStudentReportCard(schoolA.id, {
      termId: term.id,
      studentId: childAId,
      enforcePublished: true,
      allowedStudentIds: allowedIds,
    });
    expect(ownReport).not.toBeNull();

    const siblingAttempt = await getStudentReportCard(schoolA.id, {
      termId: term.id,
      studentId: childBId,
      enforcePublished: true,
      allowedStudentIds: allowedIds,
    });
    expect(siblingAttempt).toBeNull();
  });
});
