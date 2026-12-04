import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createSuperadminCookieValue,
  isAuthorizedSuperadminRequest,
  SUPERADMIN_COOKIE_NAME,
  verifySuperadminKey,
} from "@/server/admin/superadmin-auth";
import {
  listPilotApplications,
  provisionPilotApplication,
  rejectPilotApplication,
} from "@/server/db/pilot";
import { errorResponse, okResponse } from "@/server/http/response";
import { getRootDomain } from "@/server/tenancy/resolve";

const adminPilotActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("login"),
    apiKey: z.string().min(1),
  }),
  z.object({
    action: z.literal("logout"),
  }),
  z.object({
    action: z.literal("provision"),
    applicationId: z.string().uuid(),
    slugOverride: z.string().trim().optional(),
    tierOverride: z.enum(["free", "pro", "enterprise"]).optional(),
    reviewNote: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("reject"),
    applicationId: z.string().uuid(),
    reviewNote: z.string().trim().max(500).optional(),
  }),
]);

function buildSchoolLoginUrl(slug: string): string {
  const rootDomain = getRootDomain();
  return process.env.NODE_ENV === "production"
    ? `https://${slug}.${rootDomain}/login`
    : `http://${slug}.localhost:3000/login`;
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedSuperadminRequest(request)) {
    return errorResponse("UNAUTHORIZED", "Superadmin authorization required.", 401);
  }

  const applications = await listPilotApplications();
  return okResponse({ applications });
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = adminPilotActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid action payload.",
      400,
    );
  }

  if (parsed.data.action === "login") {
    if (!verifySuperadminKey(parsed.data.apiKey)) {
      return errorResponse("UNAUTHORIZED", "Invalid superadmin key.", 401);
    }
    const cookieData = createSuperadminCookieValue();
    if (!cookieData) {
      return errorResponse("MISCONFIGURED", "SUPERADMIN_API_KEY is not configured.", 500);
    }
    const res = NextResponse.json({ ok: true, data: { authenticated: true } });
    res.cookies.set(SUPERADMIN_COOKIE_NAME, cookieData.value, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: cookieData.maxAge,
    });
    return res;
  }

  if (parsed.data.action === "logout") {
    const res = NextResponse.json({ ok: true, data: { authenticated: false } });
    res.cookies.delete(SUPERADMIN_COOKIE_NAME);
    return res;
  }

  if (!isAuthorizedSuperadminRequest(request)) {
    return errorResponse("UNAUTHORIZED", "Superadmin authorization required.", 401);
  }

  try {
    if (parsed.data.action === "provision") {
      const result = await provisionPilotApplication({
        applicationId: parsed.data.applicationId,
        slugOverride: parsed.data.slugOverride,
        tierOverride: parsed.data.tierOverride,
        reviewNote: parsed.data.reviewNote,
      });
      return okResponse({
        ...result,
        loginUrl: buildSchoolLoginUrl(result.tenant.slug),
      });
    }

    const rejected = await rejectPilotApplication({
      applicationId: parsed.data.applicationId,
      reviewNote: parsed.data.reviewNote,
    });
    return okResponse(rejected);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to process pilot application.";
    return errorResponse("ACTION_FAILED", message, 409);
  }
}
