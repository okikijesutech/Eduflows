import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { assertFeatureEnabled, FeatureLockedError } from "@/server/billing/entitlements";
import { publishTermResults } from "@/server/db/results";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const publishSchema = z.object({
  termId: z.string().uuid(),
  classArmId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Admin access required.", 401);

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

  const parsed = publishSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid publish payload.",
      400,
    );
  }

  const published = await publishTermResults(tenant.id, {
    ...parsed.data,
    publishedByUserId: session.userId,
  });

  return okResponse(published, 200);
}
