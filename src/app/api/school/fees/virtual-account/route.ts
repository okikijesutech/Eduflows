import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { assertFeatureEnabled, FeatureLockedError } from "@/server/billing/entitlements";
import { getStudentVirtualAccount, upsertStudentVirtualAccount } from "@/server/db/fees";
import { isStudentLinkedToUser } from "@/server/db/roster";
import { reserveStudentVirtualAccount } from "@/server/fees/monnify";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const reserveSchema = z.object({
  studentId: z.string().uuid(),
  studentName: z.string().trim().min(2).max(120),
  customerEmail: z.string().email().optional(),
});

export async function GET(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(
    tenant.id,
    ["admin", "parent", "student"],
    request.headers,
  );
  if (!session) return errorResponse("UNAUTHORIZED", "Authentication required.", 401);

  const studentId = request.nextUrl.searchParams.get("studentId");
  if (!studentId || !z.string().uuid().safeParse(studentId).success) {
    return errorResponse("VALIDATION_ERROR", "Valid studentId query parameter is required.", 400);
  }

  if (session.role !== "admin") {
    const linked = await isStudentLinkedToUser(tenant.id, session.userId, studentId);
    if (!linked) {
      return errorResponse(
        "FORBIDDEN",
        "You can only view virtual accounts for linked students.",
        403,
      );
    }
  }

  return okResponse(await getStudentVirtualAccount(tenant.id, studentId), 200);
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

  const parsed = reserveSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid virtual account request.",
      400,
    );
  }

  const accountReference = `eduflows:${tenant.id}:${parsed.data.studentId}`;
  try {
    const reserved = await reserveStudentVirtualAccount({
      accountReference,
      accountName: `${tenant.name} - ${parsed.data.studentName}`.slice(0, 100),
      customerEmail: parsed.data.customerEmail ?? `fees+${parsed.data.studentId}@eduflows.ng`,
      customerName: parsed.data.studentName,
    });

    const saved = await upsertStudentVirtualAccount(tenant.id, {
      studentId: parsed.data.studentId,
      accountReference,
      ...reserved,
    });

    return okResponse(saved, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to reserve Monnify account.";
    return errorResponse("MONNIFY_ERROR", message, 502);
  }
}
