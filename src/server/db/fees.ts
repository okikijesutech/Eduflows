import { and, eq, inArray, sql } from "drizzle-orm";
import { withTenant } from "./rls";
import {
  auditLogs,
  classArms,
  feePayments,
  feeStructures,
  studentInvoices,
  students,
  type PaymentChannel,
} from "./schema";

export async function createFeeStructure(
  tenantId: string,
  input: {
    termId: string;
    classId: string;
    title: string;
    amountKobo: number;
    actorUserId: string;
  },
) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .insert(feeStructures)
      .values({
        tenantId,
        termId: input.termId,
        classId: input.classId,
        title: input.title,
        amountKobo: input.amountKobo,
      })
      .returning();

    if (row) {
      await tx.insert(auditLogs).values({
        tenantId,
        actorUserId: input.actorUserId,
        action: "fee.structure_created",
        targetType: "fee_structure",
        targetId: row.id,
        metadata: { title: input.title, amountKobo: input.amountKobo },
      });
    }

    return row;
  });
}

export async function generateTermInvoicesForClass(
  tenantId: string,
  input: { termId: string; classId: string; actorUserId: string },
): Promise<{ generatedCount: number; totalKoboPerStudent: number }> {
  return withTenant(tenantId, async (tx) => {
    const fees = await tx
      .select({ amountKobo: feeStructures.amountKobo })
      .from(feeStructures)
      .where(
        and(
          eq(feeStructures.tenantId, tenantId),
          eq(feeStructures.termId, input.termId),
          eq(feeStructures.classId, input.classId),
        ),
      );

    const totalKobo = fees.reduce((sum, f) => sum + f.amountKobo, 0);
    if (totalKobo <= 0) {
      return { generatedCount: 0, totalKoboPerStudent: 0 };
    }

    const arms = await tx
      .select({ id: classArms.id })
      .from(classArms)
      .where(and(eq(classArms.tenantId, tenantId), eq(classArms.classId, input.classId)));

    const armIds = arms.map((a) => a.id);
    if (armIds.length === 0) {
      return { generatedCount: 0, totalKoboPerStudent: totalKobo };
    }

    const classStudents = await tx
      .select({ id: students.id })
      .from(students)
      .where(
        and(
          eq(students.tenantId, tenantId),
          eq(students.status, "active"),
          inArray(students.classArmId, armIds),
        ),
      );

    if (classStudents.length === 0) {
      return { generatedCount: 0, totalKoboPerStudent: totalKobo };
    }

    const inserted = await tx
      .insert(studentInvoices)
      .values(
        classStudents.map((s) => ({
          tenantId,
          termId: input.termId,
          studentId: s.id,
          totalKobo,
          paidKobo: 0,
          status: "unpaid" as const,
        })),
      )
      .onConflictDoNothing({
        target: [studentInvoices.tenantId, studentInvoices.termId, studentInvoices.studentId],
      })
      .returning({ id: studentInvoices.id });

    await tx.insert(auditLogs).values({
      tenantId,
      actorUserId: input.actorUserId,
      action: "fee.invoices_generated",
      targetType: "class",
      targetId: input.classId,
      metadata: { termId: input.termId, generatedCount: inserted.length, totalKobo },
    });

    return { generatedCount: inserted.length, totalKoboPerStudent: totalKobo };
  });
}

/**
 * Idempotently records a payment (Paystack webhook or manual bank/cash)
 * and credits the student's invoice only if `providerRef` has not been seen before.
 */
export async function recordPaymentIdempotent(
  tenantId: string,
  input: {
    invoiceId: string;
    amountKobo: number;
    channel: PaymentChannel;
    providerRef: string;
    recordedByUserId?: string | null;
  },
): Promise<{ applied: boolean; paidKobo: number; status: "unpaid" | "partial" | "paid" }> {
  if (input.amountKobo <= 0) {
    throw new Error("Payment amount must be positive.");
  }

  return withTenant(tenantId, async (tx) => {
    const inserted = await tx
      .insert(feePayments)
      .values({
        tenantId,
        invoiceId: input.invoiceId,
        amountKobo: input.amountKobo,
        channel: input.channel,
        providerRef: input.providerRef,
        recordedBy: input.recordedByUserId ?? null,
      })
      .onConflictDoNothing({
        target: [feePayments.tenantId, feePayments.providerRef],
      })
      .returning({ id: feePayments.id });

    if (inserted.length === 0) {
      const [existing] = await tx
        .select({ paidKobo: studentInvoices.paidKobo, status: studentInvoices.status })
        .from(studentInvoices)
        .where(and(eq(studentInvoices.tenantId, tenantId), eq(studentInvoices.id, input.invoiceId)))
        .limit(1);

      return {
        applied: false,
        paidKobo: existing?.paidKobo ?? 0,
        status: existing?.status ?? "unpaid",
      };
    }

    const [updated] = await tx
      .update(studentInvoices)
      .set({
        paidKobo: sql`${studentInvoices.paidKobo} + ${input.amountKobo}`,
        status: sql`CASE
          WHEN ${studentInvoices.paidKobo} + ${input.amountKobo} >= ${studentInvoices.totalKobo} THEN 'paid'
          WHEN ${studentInvoices.paidKobo} + ${input.amountKobo} > 0 THEN 'partial'
          ELSE 'unpaid'
        END`,
        updatedAt: new Date(),
      })
      .where(and(eq(studentInvoices.tenantId, tenantId), eq(studentInvoices.id, input.invoiceId)))
      .returning({ paidKobo: studentInvoices.paidKobo, status: studentInvoices.status });

    if (!updated) {
      throw new Error("Invoice not found for payment.");
    }

    await tx.insert(auditLogs).values({
      tenantId,
      actorUserId: input.recordedByUserId ?? null,
      action: input.channel === "paystack" ? "fee.paystack_settled" : "fee.manual_payment",
      targetType: "student_invoice",
      targetId: input.invoiceId,
      metadata: {
        amountKobo: input.amountKobo,
        channel: input.channel,
        providerRef: input.providerRef,
      },
    });

    return { applied: true, paidKobo: updated.paidKobo, status: updated.status };
  });
}

export async function getFeeSummary(tenantId: string) {
  return withTenant(tenantId, async (tx) => {
    const [totals] = await tx
      .select({
        expectedKobo: sql<number>`coalesce(sum(${studentInvoices.totalKobo}), 0)::int`,
        collectedKobo: sql<number>`coalesce(sum(${studentInvoices.paidKobo}), 0)::int`,
        invoiceCount: sql<number>`count(*)::int`,
      })
      .from(studentInvoices);

    const expectedKobo = Number(totals?.expectedKobo ?? 0);
    const collectedKobo = Number(totals?.collectedKobo ?? 0);

    return {
      invoiceCount: Number(totals?.invoiceCount ?? 0),
      expectedKobo,
      collectedKobo,
      arrearsKobo: Math.max(0, expectedKobo - collectedKobo),
    };
  });
}
