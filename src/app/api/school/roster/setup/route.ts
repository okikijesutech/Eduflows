import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { normalizePhoneNumber } from "@/server/auth/phone";
import {
  createAcademicSession,
  createClassWithArm,
  createStaffProfile,
  createSubject,
  createTerm,
} from "@/server/db/roster";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const setupActionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("session"),
    name: z.string().trim().min(4).max(30),
    isActive: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("term"),
    sessionId: z.string().uuid(),
    name: z.enum(["First Term", "Second Term", "Third Term"]),
    isActive: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("class_arm"),
    className: z.string().trim().min(1).max(40),
    armName: z.string().trim().min(1).max(40),
    sortOrder: z.number().int().min(0).max(100).optional(),
  }),
  z.object({
    kind: z.literal("subject"),
    code: z.string().trim().min(2).max(20),
    name: z.string().trim().min(2).max(80),
  }),
  z.object({
    kind: z.literal("staff"),
    staffNo: z.string().trim().min(1).max(40),
    fullName: z.string().trim().min(2).max(100),
    phoneNumber: z.string().trim(),
    roleTitle: z.string().trim().min(2).max(60).optional(),
  }),
]);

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

  const parsed = setupActionSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid roster payload.",
      400,
    );
  }

  const data = parsed.data;
  switch (data.kind) {
    case "session":
      return okResponse(await createAcademicSession(tenant.id, data), 201);
    case "term":
      return okResponse(await createTerm(tenant.id, data), 201);
    case "class_arm":
      return okResponse(await createClassWithArm(tenant.id, data), 201);
    case "subject":
      return okResponse(await createSubject(tenant.id, data), 201);
    case "staff": {
      const phone = normalizePhoneNumber(data.phoneNumber);
      if (!phone) {
        return errorResponse("INVALID_PHONE", "Invalid staff phone number.", 400);
      }
      return okResponse(await createStaffProfile(tenant.id, { ...data, phoneNumber: phone }), 201);
    }
  }
}
