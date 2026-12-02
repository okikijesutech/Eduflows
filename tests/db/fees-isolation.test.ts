import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createFeeStructure,
  generateTermInvoicesForClass,
  getFeeSummary,
  getStudentVirtualAccount,
  recordPaymentIdempotent,
  settleMonnifyTransferByAccountRef,
  upsertStudentVirtualAccount,
} from "@/server/db/fees";
import {
  bulkUpsertStudentsAndGuardians,
  createAcademicSession,
  createClassWithArm,
  createTerm,
} from "@/server/db/roster";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import {
  cleanupSmokeRecords,
  countAuditLogsForTenant,
  findInvoiceIdForStudent,
  findStudentIdByAdmissionNo,
  listInvoicesWithoutTenantContext,
  listVirtualAccountsWithoutTenantContext,
} from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase 5 fees idempotency, audit logs, and RLS isolation", () => {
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

  it("prevents duplicate Paystack webhooks from double-crediting and isolates School B", async () => {
    const session = await createAcademicSession(schoolA.id, { name: "2028/2029", isActive: true });
    if (!session) throw new Error("Expected session");
    const term = await createTerm(schoolA.id, {
      sessionId: session.id,
      name: "First Term",
      isActive: true,
    });
    if (!term) throw new Error("Expected term");
    const { class: cls } = await createClassWithArm(schoolA.id, {
      className: "JSS 3",
      armName: "A",
    });

    await bulkUpsertStudentsAndGuardians(schoolA.id, [
      {
        admissionNo: "FEE-001",
        firstName: "Sadiq",
        lastName: "Musa",
        gender: "M",
        className: "JSS 3",
        armName: "A",
        guardianName: "Alhaji Musa",
        guardianPhone: "+2348038881111",
        relationship: "father",
      },
    ]);

    const studentId = await findStudentIdByAdmissionNo(schoolA.id, "FEE-001");
    if (!studentId) throw new Error("Expected student FEE-001");

    await createFeeStructure(schoolA.id, {
      termId: term.id,
      classId: cls.id,
      title: "Tuition",
      amountKobo: 5_000_000, // ₦50,000.00
      actorUserId: demoAdminUserId,
    });

    const gen = await generateTermInvoicesForClass(schoolA.id, {
      termId: term.id,
      classId: cls.id,
      actorUserId: demoAdminUserId,
    });
    expect(gen.generatedCount).toBe(1);
    expect(gen.totalKoboPerStudent).toBe(5_000_000);

    const invoiceId = await findInvoiceIdForStudent(schoolA.id, studentId);
    if (!invoiceId) throw new Error("Expected invoice");

    // First Paystack webhook
    const p1 = await recordPaymentIdempotent(schoolA.id, {
      invoiceId,
      amountKobo: 3_000_000,
      channel: "paystack",
      providerRef: "ps_ref_001",
    });
    expect(p1.applied).toBe(true);
    expect(p1.paidKobo).toBe(3_000_000);
    expect(p1.status).toBe("partial");

    // Duplicate webhook with same providerRef must NOT double-credit
    const p1Dup = await recordPaymentIdempotent(schoolA.id, {
      invoiceId,
      amountKobo: 3_000_000,
      channel: "paystack",
      providerRef: "ps_ref_001",
    });
    expect(p1Dup.applied).toBe(false);
    expect(p1Dup.paidKobo).toBe(3_000_000);

    const summaryA = await getFeeSummary(schoolA.id);
    expect(summaryA.collectedKobo).toBe(3_000_000);
    expect(summaryA.arrearsKobo).toBe(2_000_000);

    // Audit logs recorded for School A, 0 for School B
    expect(await countAuditLogsForTenant(schoolA.id)).toBeGreaterThanOrEqual(3);
    expect(await countAuditLogsForTenant(schoolB.id)).toBe(0);
    expect(await listInvoicesWithoutTenantContext()).toHaveLength(0);

    // Monnify virtual account settlement + idempotency + RLS isolation
    const accountRef = `eduflows:${schoolA.id}:${studentId}`;
    await upsertStudentVirtualAccount(schoolA.id, {
      studentId,
      accountReference: accountRef,
      accountNumber: "5051500001",
      bankName: "Moniepoint MFB",
      accountName: `${schoolA.name} - Sadiq Musa`,
    });

    const m1 = await settleMonnifyTransferByAccountRef({
      accountReference: accountRef,
      amountKobo: 2_000_000,
      transactionReference: "MNFY_TX_001",
    });
    expect(m1.applied).toBe(true);
    expect(m1.paidKobo).toBe(5_000_000);
    expect(m1.status).toBe("paid");

    // Duplicate Monnify webhook must not double-credit
    const m1Dup = await settleMonnifyTransferByAccountRef({
      accountReference: accountRef,
      amountKobo: 2_000_000,
      transactionReference: "MNFY_TX_001",
    });
    expect(m1Dup.applied).toBe(false);

    // School B and unscoped queries cannot see School A's virtual account
    expect(await getStudentVirtualAccount(schoolB.id, studentId)).toBeNull();
    expect(await listVirtualAccountsWithoutTenantContext()).toHaveLength(0);
  });
});
