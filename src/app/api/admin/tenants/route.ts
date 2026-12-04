import type { NextRequest } from "next/server";
import { isAuthorizedSuperadminRequest } from "@/server/admin/superadmin-auth";
import { provisionSchool } from "@/server/admin/tenants";
import { errorResponse, okResponse } from "@/server/http/response";

export async function POST(request: NextRequest) {
  if (!isAuthorizedSuperadminRequest(request)) {
    return errorResponse("UNAUTHORIZED", "Superadmin authorization required.", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  try {
    const result = await provisionSchool(body);
    if (!result.ok) {
      return errorResponse(result.code, result.message, 400);
    }
    return okResponse(result.data, 201);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to provision school.";
    return errorResponse("PROVISION_FAILED", message, 409);
  }
}
