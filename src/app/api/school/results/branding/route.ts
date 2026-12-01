import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { getSchoolBranding, upsertSchoolBranding } from "@/server/db/results";
import { errorResponse, okResponse } from "@/server/http/response";
import { validateBrandingImageDataUrl } from "@/server/results/branding";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const brandingSchema = z
  .object({
    motto: z.string().trim().max(160).optional().nullable(),
    address: z.string().trim().max(240).optional().nullable(),
    logoDataUrl: z.string().optional().nullable(),
    stampDataUrl: z.string().optional().nullable(),
    gradingScale: z.enum(["waec", "af"]).default("waec"),
    caMaxScore: z.number().int().min(0).max(100).default(40),
    examMaxScore: z.number().int().min(0).max(100).default(60),
  })
  .refine((d) => d.caMaxScore + d.examMaxScore === 100, {
    message: "caMaxScore + examMaxScore must equal 100.",
  });

export async function GET(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(tenant.id, ["admin"], request.headers);
  if (!session) return errorResponse("UNAUTHORIZED", "Admin access required.", 401);

  return okResponse(await getSchoolBranding(tenant.id), 200);
}

export async function POST(request: NextRequest) {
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

  const parsed = brandingSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid branding payload.",
      400,
    );
  }

  if (parsed.data.logoDataUrl) {
    const check = validateBrandingImageDataUrl(parsed.data.logoDataUrl);
    if (!check.ok) return errorResponse("INVALID_IMAGE", check.error ?? "Invalid logo.", 400);
  }

  if (parsed.data.stampDataUrl) {
    const check = validateBrandingImageDataUrl(parsed.data.stampDataUrl);
    if (!check.ok) return errorResponse("INVALID_IMAGE", check.error ?? "Invalid stamp.", 400);
  }

  const updated = await upsertSchoolBranding(tenant.id, parsed.data);
  return okResponse(updated, 200);
}
