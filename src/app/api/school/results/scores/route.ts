import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { assertFeatureEnabled, FeatureLockedError } from "@/server/billing/entitlements";
import { recordSubjectScoresBatch } from "@/server/db/results";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const scoresBatchSchema = z.object({
  termId: z.string().uuid(),
  classArmId: z.string().uuid(),
  subjectId: z.string().uuid(),
  clientMutationId: z.string().min(8).max(80),
  entries: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        caScore: z.number().int().min(0).max(100),
        examScore: z.number().int().min(0).max(100),
      }),
    )
    .min(1)
    .max(200),
});

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin", "teacher"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Teacher or admin access required.", 401);

  try {
    assertFeatureEnabled(tenant, "resultsWrite");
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

  const parsed = scoresBatchSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid scores payload.",
      400,
    );
  }

  try {
    const result = await recordSubjectScoresBatch(tenant.id, {
      ...parsed.data,
      enteredByUserId: session.userId,
    });
    return okResponse(result, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to save scores.";
    return errorResponse("SCORE_VALIDATION_ERROR", message, 400);
  }
}
