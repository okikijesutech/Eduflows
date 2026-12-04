import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getMigrationConnection } from "./client";
import { withTenant } from "./rls";
import {
  auditLogs,
  classArms,
  feePayments,
  feeStructures,
  guardianLinks,
  studentInvoices,
  students,
  studentVirtualAccounts,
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
      action:
        input.channel === "paystack"
          ? "fee.paystack_settled"
          : input.channel === "monnify"
            ? "fee.monnify_settled"
            : "fee.manual_payment",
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

export async function getStudentVirtualAccount(tenantId: string, studentId: string) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(studentVirtualAccounts)
      .where(
        and(
          eq(studentVirtualAccounts.tenantId, tenantId),
          eq(studentVirtualAccounts.studentId, studentId),
        ),
      )
      .limit(1);
    return row ?? null;
  });
}

export async function upsertStudentVirtualAccount(
  tenantId: string,
  input: {
    studentId: string;
    accountReference: string;
    accountNumber: string;
    bankName: string;
    accountName: string;
  },
) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .insert(studentVirtualAccounts)
      .values({
        tenantId,
        studentId: input.studentId,
        accountReference: input.accountReference,
        accountNumber: input.accountNumber,
        bankName: input.bankName,
        accountName: input.accountName,
      })
      .onConflictDoUpdate({
        target: [studentVirtualAccounts.tenantId, studentVirtualAccounts.studentId],
        set: {
          accountReference: input.accountReference,
          accountNumber: input.accountNumber,
          bankName: input.bankName,
          accountName: input.accountName,
        },
      })
      .returning();

    return row;
  });
}

export async function settleMonnifyTransferByAccountRef(input: {
  accountReference: string;
  amountKobo: number;
  transactionReference: string;
}) {
  const { db } = getMigrationConnection();
  const [va] = await db
    .select({
      tenantId: studentVirtualAccounts.tenantId,
      studentId: studentVirtualAccounts.studentId,
    })
    .from(studentVirtualAccounts)
    .where(eq(studentVirtualAccounts.accountReference, input.accountReference))
    .limit(1);

  if (!va) {
    throw new Error("Unknown Monnify account reference.");
  }

  const invoiceId = await withTenant(va.tenantId, async (tx) => {
    const [inv] = await tx
      .select({ id: studentInvoices.id })
      .from(studentInvoices)
      .where(
        and(eq(studentInvoices.tenantId, va.tenantId), eq(studentInvoices.studentId, va.studentId)),
      )
      .orderBy(desc(studentInvoices.createdAt))
      .limit(1);

    return inv?.id ?? null;
  });

  if (!invoiceId) {
    throw new Error("No invoice found for student virtual account.");
  }

  return recordPaymentIdempotent(va.tenantId, {
    invoiceId,
    amountKobo: input.amountKobo,
    channel: "monnify",
    providerRef: input.transactionReference,
  });
}

export async function getParentInvoicesAndAccounts(tenantId: string, guardianUserId: string) {
  return withTenant(tenantId, async (tx) => {
    const linked = await tx
      .select({
        studentId: students.id,
        admissionNo: students.admissionNo,
        firstName: students.firstName,
        lastName: students.lastName,
      })
      .from(guardianLinks)
      .innerJoin(students, eq(guardianLinks.studentId, students.id))
      .where(
        and(eq(guardianLinks.tenantId, tenantId), eq(guardianLinks.guardianUserId, guardianUserId)),
      );

    if (linked.length === 0) return [];

    const studentIds = linked.map((s) => s.studentId);
    const invoices = await tx
      .select()
      .from(studentInvoices)
      .where(
        and(eq(studentInvoices.tenantId, tenantId), inArray(studentInvoices.studentId, studentIds)),
      );

    const accounts = await tx
      .select()
      .from(studentVirtualAccounts)
      .where(
        and(
          eq(studentVirtualAccounts.tenantId, tenantId),
          inArray(studentVirtualAccounts.studentId, studentIds),
        ),
      );

    const accountByStudent = new Map(accounts.map((a) => [a.studentId, a]));

    return linked.map((s) => {
      const studentInvs = invoices.filter((inv) => inv.studentId === s.studentId);
      const va = accountByStudent.get(s.studentId) ?? null;
      return {
        studentId: s.studentId,
        admissionNo: s.admissionNo,
        fullName: `${s.firstName} ${s.lastName}`,
        virtualAccount: va,
        invoices: studentInvs,
      };
    });
  });
}

export async function getInvoiceForCheckout(tenantId: string, invoiceId: string) {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select({
        id: studentInvoices.id,
        studentId: studentInvoices.studentId,
        totalKobo: studentInvoices.totalKobo,
        paidKobo: studentInvoices.paidKobo,
        status: studentInvoices.status,
      })
      .from(studentInvoices)
      .where(and(eq(studentInvoices.tenantId, tenantId), eq(studentInvoices.id, invoiceId)))
      .limit(1);

    return row ?? null;
  });
}
