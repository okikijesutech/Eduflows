import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { normalizePhoneNumber } from "@/server/auth/phone";
import { consumeRateLimit } from "@/server/auth/rate-limit";
import { checkSlugAvailability, createPilotApplication } from "@/server/db/pilot";
import { errorResponse, okResponse } from "@/server/http/response";

export const pilotApplicationSchema = z.object({
  schoolName: z.string().trim().min(2, "School name is required.").max(120),
  cityState: z.string().trim().min(2, "City and state are required.").max(100),
  desiredSlug: z.string().trim().min(3, "School web code must be at least 3 characters.").max(63),
  estimatedStudents: z.coerce.number().int().min(1).max(50000),
  requestedTier: z.enum(["free", "pro", "enterprise"]).default("pro"),
  contactName: z.string().trim().min(2, "Contact name is required.").max(100),
  contactPhone: z.string().trim().min(7, "Phone number is required.").max(25),
  contactEmail: z
    .string()
    .trim()
    .email("Enter a valid email address.")
    .optional()
    .or(z.literal("")),
});

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = pilotApplicationSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid pilot application payload.",
      400,
    );
  }

  const normalizedPhone = normalizePhoneNumber(parsed.data.contactPhone);
  if (!normalizedPhone) {
    return errorResponse(
      "INVALID_PHONE",
      "Enter a valid Nigerian phone number (e.g. 08031234567 or +2348031234567).",
      400,
    );
  }

  const limit = await consumeRateLimit(`pilot-apply:${ip}:${normalizedPhone}`, 5, 60 * 60 * 1000);
  if (!limit.allowed) {
    return errorResponse(
      "RATE_LIMITED",
      "Too many applications submitted recently. Please wait before trying again.",
      429,
    );
  }

  const slugCheck = await checkSlugAvailability(parsed.data.desiredSlug, parsed.data.cityState);
  if (!slugCheck.available) {
    const message =
      slugCheck.reason === "reserved"
        ? `The school code '${slugCheck.normalizedSlug}' is reserved. Try one of the suggested alternatives.`
        : slugCheck.reason === "taken"
          ? `The school code '${slugCheck.normalizedSlug}' is already taken. Try one of the suggested alternatives.`
          : "Enter a valid school code (at least 3 lowercase letters, numbers, or hyphens).";

    return NextResponse.json(
      {
        ok: false,
        error: {
          code: "SLUG_UNAVAILABLE",
          message,
          suggestions: slugCheck.suggestions,
          normalizedSlug: slugCheck.normalizedSlug,
        },
      },
      { status: slugCheck.reason === "invalid" ? 400 : 409 },
    );
  }

  const created = await createPilotApplication({
    schoolName: parsed.data.schoolName,
    cityState: parsed.data.cityState,
    desiredSlug: slugCheck.normalizedSlug,
    estimatedStudents: parsed.data.estimatedStudents,
    requestedTier: parsed.data.requestedTier,
    contactName: parsed.data.contactName,
    contactPhone: normalizedPhone,
    contactEmail: parsed.data.contactEmail || null,
  });

  return okResponse(
    {
      applicationId: created.id,
      status: created.status,
      desiredSlug: created.desiredSlug,
    },
    201,
  );
}
