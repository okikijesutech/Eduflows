import { and, desc, eq, sql } from "drizzle-orm";
import { formatAdmissionNumber } from "@/server/admissions/admission-no";
import { ensureTenantMembership } from "./memberships";
import { withTenant } from "./rls";
import { assertStudentQuotaForTx } from "./roster";
import {
  admissionApplications,
  auditLogs,
  guardianLinks,
  schoolBranding,
  students,
  type ApplicationStatus,
  type GuardianRelationship,
  type StudentGender,
} from "./schema";

export async function configureAdmissionNumberFormat(
  tenantId: string,
  input: { prefix: string; format: string },
) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .insert(schoolBranding)
      .values({
        tenantId,
        admissionNoPrefix: input.prefix,
        admissionNoFormat: input.format,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: schoolBranding.tenantId,
        set: {
          admissionNoPrefix: input.prefix,
          admissionNoFormat: input.format,
          updatedAt: new Date(),
        },
      })
      .returning();

    return row;
  });
}

export async function submitApplication(
  tenantId: string,
  input: {
    firstName: string;
    lastName: string;
    gender?: StudentGender | null;
    targetClassName: string;
    guardianName: string;
    guardianPhone: string;
    relationship: GuardianRelationship;
  },
) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .insert(admissionApplications)
      .values({
        tenantId,
        firstName: input.firstName,
        lastName: input.lastName,
        gender: input.gender ?? null,
        targetClassName: input.targetClassName,
        guardianName: input.guardianName,
        guardianPhone: input.guardianPhone,
        relationship: input.relationship,
        status: "pending",
      })
      .returning();

    return row;
  });
}

export async function listApplications(tenantId: string, status?: ApplicationStatus) {
  return withTenant(tenantId, async (tx) => {
    const condition = status
      ? and(eq(admissionApplications.tenantId, tenantId), eq(admissionApplications.status, status))
      : eq(admissionApplications.tenantId, tenantId);

    return tx
      .select()
      .from(admissionApplications)
      .where(condition)
      .orderBy(desc(admissionApplications.createdAt))
      .limit(100);
  });
}

export async function updateApplicationStatus(
  tenantId: string,
  input: {
    applicationId: string;
    status: Exclude<ApplicationStatus, "enrolled">;
    reviewerUserId: string;
  },
) {
  return withTenant(tenantId, async (tx) => {
    const [updated] = await tx
      .update(admissionApplications)
      .set({
        status: input.status,
        reviewedBy: input.reviewerUserId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(admissionApplications.tenantId, tenantId),
          eq(admissionApplications.id, input.applicationId),
        ),
      )
      .returning();

    return updated ?? null;
  });
}

/**
 * Atomically converts an admitted applicant into a Student + GuardianLink
 * using the school's configurable admission number format and sequence.
 */
export async function convertApplicantToStudent(
  tenantId: string,
  input: {
    applicationId: string;
    classArmId?: string | null;
    actorUserId: string;
  },
): Promise<{ studentId: string; admissionNo: string }> {
  return withTenant(tenantId, async (tx) => {
    const [app] = await tx
      .select()
      .from(admissionApplications)
      .where(
        and(
          eq(admissionApplications.tenantId, tenantId),
          eq(admissionApplications.id, input.applicationId),
        ),
      )
      .limit(1);

    if (!app) {
      throw new Error("Application not found.");
    }
    if (app.convertedStudentId || app.status === "enrolled") {
      throw new Error("Application has already been enrolled.");
    }
    if (app.status !== "admitted") {
      throw new Error("Only admitted applications can be enrolled.");
    }

    // Ensure school_branding exists and atomically claim next sequence number
    await tx
      .insert(schoolBranding)
      .values({ tenantId })
      .onConflictDoNothing({ target: schoolBranding.tenantId });

    const [seqRow] = await tx
      .update(schoolBranding)
      .set({
        admissionNextSeq: sql`${schoolBranding.admissionNextSeq} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(schoolBranding.tenantId, tenantId))
      .returning({
        claimedSeq: sql<number>`${schoolBranding.admissionNextSeq} - 1`,
        prefix: schoolBranding.admissionNoPrefix,
        format: schoolBranding.admissionNoFormat,
      });

    if (!seqRow) {
      throw new Error("Failed to allocate admission sequence.");
    }

    const admissionNo = formatAdmissionNumber({
      format: seqRow.format,
      prefix: seqRow.prefix,
      seq: Number(seqRow.claimedSeq),
      className: app.targetClassName,
    });

    await assertStudentQuotaForTx(tx, tenantId, [admissionNo]);

    const [student] = await tx
      .insert(students)
      .values({
        tenantId,
        admissionNo,
        firstName: app.firstName,
        lastName: app.lastName,
        gender: app.gender,
        classArmId: input.classArmId ?? null,
        status: "active",
      })
      .returning({ id: students.id, admissionNo: students.admissionNo });

    if (!student) {
      throw new Error("Failed to create student record.");
    }

    const guardianUserId = await ensureTenantMembership(tx, {
      tenantId,
      phoneNumber: app.guardianPhone,
      fullName: app.guardianName,
      role: "parent",
    });

    await tx.insert(guardianLinks).values({
      tenantId,
      studentId: student.id,
      guardianUserId,
      guardianName: app.guardianName,
      guardianPhone: app.guardianPhone,
      relationship: app.relationship,
      isPrimary: true,
    });

    await tx
      .update(admissionApplications)
      .set({
        status: "enrolled",
        convertedStudentId: student.id,
        reviewedBy: input.actorUserId,
        updatedAt: new Date(),
      })
      .where(
        and(eq(admissionApplications.tenantId, tenantId), eq(admissionApplications.id, app.id)),
      );

    await tx.insert(auditLogs).values({
      tenantId,
      actorUserId: input.actorUserId,
      action: "admissions.enrolled",
      targetType: "student",
      targetId: student.id,
      metadata: { applicationId: app.id, admissionNo },
    });

    return { studentId: student.id, admissionNo: student.admissionNo };
  });
}
