import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { markClassAttendanceBatch } from "@/server/db/daily-ops";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const attendanceBatchSchema = z.object({
  classArmId: z.string().uuid(),
  termId: z.string().uuid().optional().nullable(),
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  clientMutationId: z.string().min(8).max(80),
  notifyParents: z.boolean().optional(),
  entries: z
    .array(
      z.object({
        studentId: z.string().uuid(),
        status: z.enum(["present", "absent", "late", "excused"]),
      }),
    )
    .min(1)
    .max(200),
});

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) {
    return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);
  }

  const session = await requireTenantSession(tenant.id, ["admin", "teacher"], request.headers);
  if (!session) {
    return errorResponse("UNAUTHORIZED", "Teacher or admin access required.", 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = attendanceBatchSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      "VALIDATION_ERROR",
      parsed.error.issues[0]?.message ?? "Invalid attendance payload.",
      400,
    );
  }

  const result = await markClassAttendanceBatch(tenant.id, {
    ...parsed.data,
    markedByUserId: session.userId,
  });

  return okResponse(result, 200);
}
