import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { PlanLimitError } from "@/server/billing/entitlements";
import {
  configureAdmissionNumberFormat,
  convertApplicantToStudent,
  listApplications,
  updateApplicationStatus,
} from "@/server/db/admissions";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const adminActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("configure_format"),
    prefix: z.string().trim().min(1).max(16),
    format: z.string().trim().min(3).max(40),
  }),
  z.object({
    kind: z.literal("review"),
    applicationId: z.string().uuid(),
    status: z.enum(["pending", "shortlisted", "admitted", "rejected"]),
  }),
  z.object({
    kind: z.literal("enroll"),
    applicationId: z.string().uuid(),
    classArmId: z.string().uuid().optional().nullable(),
  }),
]);

export async function GET(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Admin access required.", 401);

  return okResponse(await listApplications(tenant.id), 200);
}

export async function PATCH(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Admin access required.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = adminActionSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid admissions action.",
      400,
    );
  }

  const data = parsed.data;
  try {
    switch (data.kind) {
      case "configure_format":
        return okResponse(await configureAdmissionNumberFormat(tenant.id, data), 200);
      case "review":
        return okResponse(
          await updateApplicationStatus(tenant.id, {
            applicationId: data.applicationId,
            status: data.status,
            reviewerUserId: session.userId,
          }),
          200,
        );
      case "enroll":
        return okResponse(
          await convertApplicantToStudent(tenant.id, {
            applicationId: data.applicationId,
            classArmId: data.classArmId,
            actorUserId: session.userId,
          }),
          200,
        );
    }
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return errorResponse(error.code, error.message, error.status);
    }
    const message = error instanceof Error ? error.message : "Admissions action failed.";
    return errorResponse("ADMISSIONS_ERROR", message, 400);
  }
}
