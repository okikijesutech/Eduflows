import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { resolveTenantEntitlements } from "@/server/billing/entitlements";
import { getMigrationConnection } from "./client";
import { withTenant } from "./rls";
import {
  announcements,
  attendanceRecords,
  guardianLinks,
  outboxEvents,
  students,
  tenants,
  type AnnouncementAudience,
  type AttendanceStatus,
} from "./schema";

export interface AttendanceEntryInput {
  studentId: string;
  status: AttendanceStatus;
}

export async function markClassAttendanceBatch(
  tenantId: string,
  input: {
    classArmId: string;
    termId?: string | null;
    attendanceDate: string; // YYYY-MM-DD
    markedByUserId: string;
    clientMutationId: string;
    notifyParents?: boolean;
    entries: AttendanceEntryInput[];
  },
): Promise<{ savedCount: number; queuedAlerts: number }> {
  if (input.entries.length === 0) {
    return { savedCount: 0, queuedAlerts: 0 };
  }

  return withTenant(tenantId, async (tx) => {
    const values = input.entries.map((entry) => ({
      tenantId,
      termId: input.termId ?? null,
      classArmId: input.classArmId,
      studentId: entry.studentId,
      attendanceDate: input.attendanceDate,
      status: entry.status,
      markedBy: input.markedByUserId,
      clientMutationId: input.clientMutationId,
      updatedAt: new Date(),
    }));

    const saved = await tx
      .insert(attendanceRecords)
      .values(values)
      .onConflictDoUpdate({
        target: [
          attendanceRecords.tenantId,
          attendanceRecords.studentId,
          attendanceRecords.attendanceDate,
        ],
        set: {
          status: sql`excluded.status`,
          markedBy: sql`excluded.marked_by`,
          clientMutationId: sql`excluded.client_mutation_id`,
          updatedAt: sql`excluded.updated_at`,
        },
      })
      .returning({ id: attendanceRecords.id });

    let queuedAlerts = 0;
    const shouldNotify = input.notifyParents !== false;
    const absentIds = input.entries.filter((e) => e.status === "absent").map((e) => e.studentId);

    let smsAlertsAllowed = false;
    if (shouldNotify && absentIds.length > 0) {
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
      smsAlertsAllowed = tenantRow ? resolveTenantEntitlements(tenantRow).smsAlerts : false;
    }

    if (shouldNotify && smsAlertsAllowed && absentIds.length > 0) {
      const guardians = await tx
        .select({
          studentId: students.id,
          firstName: students.firstName,
          lastName: students.lastName,
          guardianPhone: guardianLinks.guardianPhone,
          guardianName: guardianLinks.guardianName,
        })
        .from(students)
        .innerJoin(
          guardianLinks,
          and(eq(guardianLinks.studentId, students.id), eq(guardianLinks.isPrimary, true)),
        )
        .where(inArray(students.id, absentIds));

      if (guardians.length > 0) {
        const outboxValues = guardians.map((g) => ({
          tenantId,
          eventType: "attendance.absent_alert" as const,
          idempotencyKey: `absent:${g.studentId}:${input.attendanceDate}`,
          payload: {
            studentId: g.studentId,
            studentName: `${g.firstName} ${g.lastName}`,
            guardianName: g.guardianName,
            guardianPhone: g.guardianPhone,
            attendanceDate: input.attendanceDate,
          },
          status: "pending" as const,
        }));

        const insertedOutbox = await tx
          .insert(outboxEvents)
          .values(outboxValues)
          .onConflictDoNothing({
            target: [outboxEvents.tenantId, outboxEvents.idempotencyKey],
          })
          .returning({ id: outboxEvents.id });

        queuedAlerts = insertedOutbox.length;
      }
    }

    return { savedCount: saved.length, queuedAlerts };
  });
}

export async function createAnnouncement(
  tenantId: string,
  input: {
    title: string;
    body: string;
    audience: AnnouncementAudience;
    publishedByUserId: string;
  },
) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .insert(announcements)
      .values({
        tenantId,
        title: input.title,
        body: input.body,
        audience: input.audience,
        publishedBy: input.publishedByUserId,
      })
      .returning();
    return row;
  });
}

export async function listAnnouncements(tenantId: string, limit = 25) {
  return withTenant(tenantId, async (tx) => {
    return tx.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(limit);
  });
}

export async function fetchPendingOutboxBatch(limit = 50) {
  const { db } = getMigrationConnection();
  return db
    .select()
    .from(outboxEvents)
    .where(eq(outboxEvents.status, "pending"))
    .orderBy(outboxEvents.createdAt)
    .limit(limit);
}

export async function markOutboxDispatched(tenantId: string, eventId: string): Promise<void> {
  const { db } = getMigrationConnection();
  await db
    .update(outboxEvents)
    .set({ status: "dispatched", processedAt: new Date() })
    .where(and(eq(outboxEvents.id, eventId), eq(outboxEvents.tenantId, tenantId)));
}

export async function markOutboxFailed(
  tenantId: string,
  eventId: string,
  errorMessage: string,
  maxAttempts = 5,
): Promise<void> {
  const { db } = getMigrationConnection();
  await db
    .update(outboxEvents)
    .set({
      attempts: sql`${outboxEvents.attempts} + 1`,
      lastError: errorMessage.slice(0, 500),
      status: sql`CASE WHEN ${outboxEvents.attempts} + 1 >= ${maxAttempts} THEN 'failed' ELSE 'pending' END`,
    })
    .where(and(eq(outboxEvents.id, eventId), eq(outboxEvents.tenantId, tenantId)));
}
