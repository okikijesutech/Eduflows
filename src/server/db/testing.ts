import { and, eq, sql } from "drizzle-orm";
import { closeDbConnections, getAppDb, getMigrationConnection } from "./client";
import { withTenant } from "./rls";
import {
  admissionApplications,
  attendanceRecords,
  auditLogs,
  lessonNoteEditSignals,
  lessonNotes,
  memberships,
  outboxEvents,
  rlsSmokeRecords,
  studentInvoices,
  students,
  studentVirtualAccounts,
  subjectScores,
  user,
  type MembershipRole,
} from "./schema";

export async function checkAppRoleNoBypassRls(): Promise<boolean> {
  const { sql: migSql } = getMigrationConnection();
  const rows = await migSql<{ rolbypassrls: boolean }[]>`
    SELECT rolbypassrls FROM pg_roles WHERE rolname = 'app_user'
  `;
  return rows[0]?.rolbypassrls === false;
}

export async function insertSmokeRecordAsTenant(
  tenantId: string,
  label: string,
): Promise<{ id: string; tenantId: string; label: string }> {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx.insert(rlsSmokeRecords).values({ tenantId, label }).returning({
      id: rlsSmokeRecords.id,
      tenantId: rlsSmokeRecords.tenantId,
      label: rlsSmokeRecords.label,
    });
    if (!row) {
      throw new Error("Failed to insert smoke record.");
    }
    return row;
  });
}

export async function listSmokeRecordsAsTenant(
  tenantId: string,
): Promise<{ id: string; tenantId: string; label: string }[]> {
  return withTenant(tenantId, async (tx) => {
    return tx
      .select({
        id: rlsSmokeRecords.id,
        tenantId: rlsSmokeRecords.tenantId,
        label: rlsSmokeRecords.label,
      })
      .from(rlsSmokeRecords);
  });
}

export async function deleteSmokeRecordAsTenant(
  tenantId: string,
  recordId: string,
): Promise<number> {
  return withTenant(tenantId, async (tx) => {
    const deleted = await tx
      .delete(rlsSmokeRecords)
      .where(eq(rlsSmokeRecords.id, recordId))
      .returning({ id: rlsSmokeRecords.id });
    return deleted.length;
  });
}

export async function listSmokeRecordsWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: rlsSmokeRecords.id }).from(rlsSmokeRecords);
}

export async function insertSmokeRecordWithoutTenantContext(
  tenantId: string,
  label: string,
): Promise<void> {
  const appDb = getAppDb();
  await appDb.execute(
    sql`INSERT INTO rls_smoke_records (tenant_id, label) VALUES (${tenantId}::uuid, ${label})`,
  );
}

export async function seedTestUserWithMemberships(
  phone: string,
  assignments: { tenantId: string; role: MembershipRole }[],
): Promise<string> {
  const { db } = getMigrationConnection();
  const userId = `test-user-${crypto.randomUUID()}`;
  await db.insert(user).values({
    id: userId,
    name: "Test User",
    phoneNumber: phone,
    phoneNumberVerified: true,
  });

  if (assignments.length > 0) {
    await db.insert(memberships).values(
      assignments.map((a) => ({
        tenantId: a.tenantId,
        userId,
        role: a.role,
        status: "active" as const,
      })),
    );
  }
  return userId;
}

export async function listMembershipsWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: memberships.id }).from(memberships);
}

export async function listStudentsWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: students.id }).from(students);
}

export async function listAttendanceWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: attendanceRecords.id }).from(attendanceRecords);
}

export async function listOutboxWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: outboxEvents.id }).from(outboxEvents);
}

export async function listSubjectScoresWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: subjectScores.id }).from(subjectScores);
}

export async function listInvoicesWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: studentInvoices.id }).from(studentInvoices);
}

export async function findInvoiceIdForStudent(
  tenantId: string,
  studentId: string,
): Promise<string | null> {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select({ id: studentInvoices.id })
      .from(studentInvoices)
      .where(and(eq(studentInvoices.tenantId, tenantId), eq(studentInvoices.studentId, studentId)))
      .limit(1);
    return row?.id ?? null;
  });
}

export async function countAuditLogsForTenant(tenantId: string): Promise<number> {
  return withTenant(tenantId, async (tx) => {
    const rows = await tx.select({ id: auditLogs.id }).from(auditLogs);
    return rows.length;
  });
}

export async function listApplicationsWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: admissionApplications.id }).from(admissionApplications);
}

export async function listLessonNotesWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: lessonNotes.id }).from(lessonNotes);
}

export async function countEditSignalsForTenant(tenantId: string): Promise<number> {
  return withTenant(tenantId, async (tx) => {
    const rows = await tx.select({ id: lessonNoteEditSignals.id }).from(lessonNoteEditSignals);
    return rows.length;
  });
}

export async function listVirtualAccountsWithoutTenantContext(): Promise<unknown[]> {
  const appDb = getAppDb();
  return appDb.select({ id: studentVirtualAccounts.id }).from(studentVirtualAccounts);
}

export async function findStudentIdByAdmissionNo(
  tenantId: string,
  admissionNo: string,
): Promise<string | null> {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select({ id: students.id })
      .from(students)
      .where(and(eq(students.tenantId, tenantId), eq(students.admissionNo, admissionNo)))
      .limit(1);
    return row?.id ?? null;
  });
}

export async function cleanupSmokeRecords(): Promise<void> {
  const { db } = getMigrationConnection();
  await db.delete(rlsSmokeRecords);
  await closeDbConnections();
}
