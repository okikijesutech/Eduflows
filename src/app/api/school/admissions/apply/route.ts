import type { NextRequest } from "next/server";
import { z } from "zod";
import { normalizePhoneNumber } from "@/server/auth/phone";
import { consumeRateLimit } from "@/server/auth/rate-limit";
import { submitApplication } from "@/server/db/admissions";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const APPLY_WINDOW_MS = 60 * 60 * 1000; // 1 hour
const APPLY_MAX_ATTEMPTS = 10;

const applySchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  gender: z.enum(["M", "F"]).optional().nullable(),
  targetClassName: z.string().trim().min(1).max(40),
  guardianName: z.string().trim().min(2).max(100),
  guardianPhone: z.string().trim().min(7),
  relationship: z.enum(["mother", "father", "guardian"]).default("guardian"),
});

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) {
    return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = applySchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid application payload.",
      400,
    );
  }

  const normalizedPhone = normalizePhoneNumber(parsed.data.guardianPhone);
  if (!normalizedPhone) {
    return errorResponse("INVALID_PHONE", "Invalid Nigerian or E.164 guardian phone number.", 400);
  }

  const limit = await consumeRateLimit(
    `apply:${tenant.id}:${normalizedPhone}`,
    APPLY_MAX_ATTEMPTS,
    APPLY_WINDOW_MS,
  );
  if (!limit.allowed) {
    return errorResponse(
      "RATE_LIMITED",
      "Too many applications submitted. Please try again later.",
      429,
    );
  }

  const created = await submitApplication(tenant.id, {
    ...parsed.data,
    guardianPhone: normalizedPhone,
  });

  return okResponse({ id: created?.id, status: created?.status }, 201);
}
