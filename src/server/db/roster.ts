import { and, count, eq, inArray, sql } from "drizzle-orm";
import { PlanLimitError, resolveTenantEntitlements } from "@/server/billing/entitlements";
import { ensureTenantMembership, ensureTenantMembershipsBatch } from "./memberships";
import { withTenant, type TenantTx } from "./rls";
import {
  academicSessions,
  classArms,
  classes,
  guardianLinks,
  staffProfiles,
  students,
  subjects,
  tenants,
  terms,
  type GuardianRelationship,
  type StudentGender,
  type TermName,
} from "./schema";

/**
 * Checks whether adding `incomingAdmissionNos` would exceed the tenant's plan student quota.
 */
export async function assertStudentQuotaForTx(
  tx: TenantTx,
  tenantId: string,
  incomingAdmissionNos: string[],
): Promise<void> {
  const [tenantRow] = await tx
    .select({
      tier: tenants.tier,
      trialEndsAt: tenants.trialEndsAt,
      graceEndsAt: tenants.graceEndsAt,
      studentQuotaOverride: tenants.studentQuotaOverride,
      enabledModules: tenants.enabledModules,
    })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .limit(1);

  if (!tenantRow) return;
  const { maxStudents } = resolveTenantEntitlements(tenantRow);
  if (maxStudents === null) return;

  const [countRow] = await tx
    .select({ total: count() })
    .from(students)
    .where(eq(students.tenantId, tenantId));
  const currentTotal = Number(countRow?.total ?? 0);

  const uniqueIncoming = Array.from(new Set(incomingAdmissionNos.filter(Boolean)));
  let existingOverlap = 0;
  for (let i = 0; i < uniqueIncoming.length; i += 500) {
    const slice = uniqueIncoming.slice(i, i + 500);
    const existingRows = await tx
      .select({ admissionNo: students.admissionNo })
      .from(students)
      .where(and(eq(students.tenantId, tenantId), inArray(students.admissionNo, slice)));
    existingOverlap += existingRows.length;
  }

  const netNew = Math.max(0, uniqueIncoming.length - existingOverlap);
  if (currentTotal + netNew > maxStudents) {
    throw new PlanLimitError(
      `Student limit (${maxStudents}) reached for your current plan. Upgrade to Pro to add more students.`,
    );
  }
}

export interface StudentImportRow {
  admissionNo: string;
  firstName: string;
  lastName: string;
  gender: StudentGender | null;
  className: string | null;
  armName: string | null;
  guardianName: string;
  guardianPhone: string;
  relationship: GuardianRelationship;
}

const BATCH_SIZE = 300;

export async function createAcademicSession(
  tenantId: string,
  input: { name: string; isActive?: boolean },
) {
  return withTenant(tenantId, async (tx) => {
    if (input.isActive) {
      await tx
        .update(academicSessions)
        .set({ isActive: false })
        .where(eq(academicSessions.tenantId, tenantId));
    }

    const [row] = await tx
      .insert(academicSessions)
      .values({ tenantId, name: input.name, isActive: Boolean(input.isActive) })
      .returning();
    return row;
  });
}

export async function createTerm(
  tenantId: string,
  input: { sessionId: string; name: TermName; isActive?: boolean },
) {
  return withTenant(tenantId, async (tx) => {
    if (input.isActive) {
      await tx.update(terms).set({ isActive: false }).where(eq(terms.tenantId, tenantId));
    }

    const [row] = await tx
      .insert(terms)
      .values({
        tenantId,
        sessionId: input.sessionId,
        name: input.name,
        isActive: Boolean(input.isActive),
      })
      .returning();
    return row;
  });
}

export async function createClassWithArm(
  tenantId: string,
  input: { className: string; armName: string; sortOrder?: number },
) {
  return withTenant(tenantId, async (tx) => {
    let [cls] = await tx
      .select()
      .from(classes)
      .where(and(eq(classes.tenantId, tenantId), eq(classes.name, input.className)))
      .limit(1);

    if (!cls) {
      [cls] = await tx
        .insert(classes)
        .values({ tenantId, name: input.className, sortOrder: input.sortOrder ?? 0 })
        .returning();
    }

    if (!cls) {
      throw new Error("Failed to create class.");
    }

    const [arm] = await tx
      .insert(classArms)
      .values({ tenantId, classId: cls.id, name: input.armName })
      .onConflictDoNothing()
      .returning();

    return { class: cls, arm: arm ?? null };
  });
}

export async function createSubject(tenantId: string, input: { code: string; name: string }) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .insert(subjects)
      .values({ tenantId, code: input.code, name: input.name })
      .onConflictDoUpdate({
        target: [subjects.tenantId, subjects.code],
        set: { name: input.name },
      })
      .returning();
    return row;
  });
}

export async function createStaffProfile(
  tenantId: string,
  input: { staffNo: string; fullName: string; phoneNumber: string; roleTitle?: string },
) {
  return withTenant(tenantId, async (tx) => {
    const userId = await ensureTenantMembership(tx, {
      tenantId,
      phoneNumber: input.phoneNumber,
      fullName: input.fullName,
      role: "teacher",
    });

    const [row] = await tx
      .insert(staffProfiles)
      .values({
        tenantId,
        userId,
        staffNo: input.staffNo,
        fullName: input.fullName,
        phoneNumber: input.phoneNumber,
        roleTitle: input.roleTitle ?? "Teacher",
      })
      .onConflictDoUpdate({
        target: [staffProfiles.tenantId, staffProfiles.staffNo],
        set: { fullName: input.fullName, phoneNumber: input.phoneNumber, userId },
      })
      .returning();
    return row;
  });
}

export async function getRosterSummary(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    const [studentCount] = await tx.select({ value: count() }).from(students);
    const [guardianCount] = await tx.select({ value: count() }).from(guardianLinks);
    const [staffCount] = await tx.select({ value: count() }).from(staffProfiles);
    const [classCount] = await tx.select({ value: count() }).from(classes);

    return {
      students: Number(studentCount?.value ?? 0),
      guardians: Number(guardianCount?.value ?? 0),
      staff: Number(staffCount?.value ?? 0),
      classes: Number(classCount?.value ?? 0),
    };
  });
}

export async function listRosterOptions(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    const [sessionRows, termRows, armRows, subjectRows, studentRows, classRows] = await Promise.all(
      [
        tx.select().from(academicSessions),
        tx.select().from(terms),
        tx
          .select({
            id: classArms.id,
            name: classArms.name,
            classId: classes.id,
            className: classes.name,
          })
          .from(classArms)
          .innerJoin(classes, eq(classArms.classId, classes.id)),
        tx.select().from(subjects),
        tx
          .select({
            id: students.id,
            admissionNo: students.admissionNo,
            firstName: students.firstName,
            lastName: students.lastName,
            classArmId: students.classArmId,
          })
          .from(students)
          .where(eq(students.status, "active"))
          .limit(300),
        tx.select().from(classes),
      ],
    );

    return {
      sessions: sessionRows,
      terms: termRows,
      classArms: armRows,
      classes: classRows,
      subjects: subjectRows,
      students: studentRows,
    };
  });
}

/**
 * Batched, idempotent upsert for ~1,500+ students and their primary guardian links
 * inside a single RLS-scoped transaction.
 */
export async function bulkUpsertStudentsAndGuardians(
  tenantId: string,
  rows: StudentImportRow[],
): Promise<{ upsertedStudents: number; upsertedGuardians: number }> {
  if (rows.length === 0) {
    return { upsertedStudents: 0, upsertedGuardians: 0 };
  }

  return withTenant(tenantId, async (tx) => {
    await assertStudentQuotaForTx(
      tx,
      tenantId,
      rows.map((r) => r.admissionNo),
    );

    // Preload existing class arms for quick lookup
    const existingArms = await tx
      .select({
        armId: classArms.id,
        armName: classArms.name,
        className: classes.name,
      })
      .from(classArms)
      .innerJoin(classes, eq(classArms.classId, classes.id));

    const armLookup = new Map<string, string>();
    for (const item of existingArms) {
      armLookup.set(`${item.className.toLowerCase()}::${item.armName.toLowerCase()}`, item.armId);
    }

    let upsertedStudents = 0;
    let upsertedGuardians = 0;

    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      const batch = rows.slice(i, i + BATCH_SIZE);

      const studentValues = batch.map((r) => {
        const armKey =
          r.className && r.armName
            ? `${r.className.toLowerCase()}::${r.armName.toLowerCase()}`
            : null;
        return {
          tenantId,
          admissionNo: r.admissionNo,
          firstName: r.firstName,
          lastName: r.lastName,
          gender: r.gender,
          classArmId: armKey ? (armLookup.get(armKey) ?? null) : null,
        };
      });

      const insertedStudents = await tx
        .insert(students)
        .values(studentValues)
        .onConflictDoUpdate({
          target: [students.tenantId, students.admissionNo],
          set: {
            firstName: sql`excluded.first_name`,
            lastName: sql`excluded.last_name`,
            gender: sql`excluded.gender`,
            classArmId: sql`excluded.class_arm_id`,
          },
        })
        .returning({ id: students.id, admissionNo: students.admissionNo });

      upsertedStudents += insertedStudents.length;

      const studentIdByAdm = new Map(insertedStudents.map((s) => [s.admissionNo, s.id]));
      const guardianUserByPhone = await ensureTenantMembershipsBatch(
        tx,
        tenantId,
        batch.map((r) => ({
          phoneNumber: r.guardianPhone,
          fullName: r.guardianName,
          role: "parent" as const,
        })),
      );

      const guardianValues = batch
        .map((r) => {
          const studentId = studentIdByAdm.get(r.admissionNo);
          if (!studentId) return null;
          return {
            tenantId,
            studentId,
            guardianUserId: guardianUserByPhone.get(r.guardianPhone) ?? null,
            guardianName: r.guardianName,
            guardianPhone: r.guardianPhone,
            relationship: r.relationship,
            isPrimary: true,
          };
        })
        .filter((v): v is NonNullable<typeof v> => v !== null);

      if (guardianValues.length > 0) {
        const insertedGuardians = await tx
          .insert(guardianLinks)
          .values(guardianValues)
          .onConflictDoUpdate({
            target: [guardianLinks.tenantId, guardianLinks.studentId, guardianLinks.guardianPhone],
            set: {
              guardianName: sql`excluded.guardian_name`,
              relationship: sql`excluded.relationship`,
            },
          })
          .returning({ id: guardianLinks.id });

        upsertedGuardians += insertedGuardians.length;
      }
    }

    return { upsertedStudents, upsertedGuardians };
  });
}

export interface LinkedStudentSummary {
  id: string;
  firstName: string;
  lastName: string;
  admissionNo: string;
}

/**
 * Returns only students linked to the given guardian/user inside the tenant.
 */
export async function listLinkedStudentsForUser(
  tenantId: string,
  userId: string,
): Promise<LinkedStudentSummary[]> {
  return withTenant(tenantId, async (tx) => {
    return tx
      .select({
        id: students.id,
        firstName: students.firstName,
        lastName: students.lastName,
        admissionNo: students.admissionNo,
      })
      .from(guardianLinks)
      .innerJoin(students, eq(guardianLinks.studentId, students.id))
      .where(and(eq(guardianLinks.tenantId, tenantId), eq(guardianLinks.guardianUserId, userId)));
  });
}

export async function isStudentLinkedToUser(
  tenantId: string,
  userId: string,
  studentId: string,
): Promise<boolean> {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select({ id: guardianLinks.id })
      .from(guardianLinks)
      .where(
        and(
          eq(guardianLinks.tenantId, tenantId),
          eq(guardianLinks.guardianUserId, userId),
          eq(guardianLinks.studentId, studentId),
        ),
      )
      .limit(1);
    return Boolean(row);
  });
}
