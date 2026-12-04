import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { assertFeatureEnabled, FeatureLockedError } from "@/server/billing/entitlements";
import {
  createFeeStructure,
  generateTermInvoicesForClass,
  getFeeSummary,
  recordPaymentIdempotent,
} from "@/server/db/fees";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const feeActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("create_structure"),
    termId: z.string().uuid(),
    classId: z.string().uuid(),
    title: z.string().trim().min(2).max(80),
    amountKobo: z.number().int().min(0).max(500_000_000),
  }),
  z.object({
    kind: z.literal("generate_invoices"),
    termId: z.string().uuid(),
    classId: z.string().uuid(),
  }),
  z.object({
    kind: z.literal("manual_payment"),
    invoiceId: z.string().uuid(),
    amountKobo: z.number().int().positive().max(500_000_000),
    channel: z.enum(["bank_transfer", "cash"]),
    providerRef: z.string().trim().min(4).max(80),
  }),
]);

export async function GET(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Admin access required.", 401);

  return okResponse(await getFeeSummary(tenant.id), 200);
}

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Admin access required.", 401);

  try {
    assertFeatureEnabled(tenant, "feesWrite");
  } catch (error) {
    if (error instanceof FeatureLockedError) {
      return errorResponse(error.code, error.message, error.status);
    }
    throw error;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = feeActionSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid fee payload.",
      400,
    );
  }

  const data = parsed.data;
  switch (data.kind) {
    case "create_structure":
      return okResponse(
        await createFeeStructure(tenant.id, { ...data, actorUserId: session.userId }),
        201,
      );
    case "generate_invoices":
      return okResponse(
        await generateTermInvoicesForClass(tenant.id, { ...data, actorUserId: session.userId }),
        200,
      );
    case "manual_payment":
      return okResponse(
        await recordPaymentIdempotent(tenant.id, { ...data, recordedByUserId: session.userId }),
        200,
      );
  }
}
