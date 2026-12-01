import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { provisionSchool } from "@/server/admin/tenants";
import { errorResponse, okResponse } from "@/server/http/response";

function isAuthorizedSuperadmin(request: NextRequest): boolean {
  const expected = process.env.SUPERADMIN_API_KEY;
  const provided = request.headers.get("x-superadmin-key");
  if (!expected || !provided) return false;

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedSuperadmin(request)) {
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
