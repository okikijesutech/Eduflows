import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { createAnnouncement, listAnnouncements } from "@/server/db/daily-ops";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const createAnnouncementSchema = z.object({
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(2000),
  audience: z.enum(["all", "staff", "parents"]).default("all"),
});

export async function GET(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) {
    return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);
  }

  const session = await requireTenantSession(tenant.id, undefined, request.headers);
  if (!session) {
    return errorResponse("UNAUTHORIZED", "Authentication required.", 401);
  }

  const items = await listAnnouncements(tenant.id);
  return okResponse(items, 200);
}

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) {
    return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);
  }

  const session = await requireTenantSession(tenant.id, ["admin"], request.headers);
  if (!session) {
    return errorResponse("UNAUTHORIZED", "Admin access required.", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = createAnnouncementSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid announcement payload.",
      400,
    );
  }

  const created = await createAnnouncement(tenant.id, {
    ...parsed.data,
    publishedByUserId: session.userId,
  });

  return okResponse(created, 201);
}
