import type { NextRequest } from "next/server";
import { requireTenantSession } from "@/server/auth/context";
import { PlanLimitError } from "@/server/billing/entitlements";
import { bulkUpsertStudentsAndGuardians } from "@/server/db/roster";
import { errorResponse, okResponse } from "@/server/http/response";
import { parseStudentRosterCsv } from "@/server/roster/csv";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB limit

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) {
    return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);
  }

  const session = await requireTenantSession(tenant.id, ["admin"], request.headers);
  if (!session) {
    return errorResponse("UNAUTHORIZED", "Admin access required.", 401);
  }

  let csvText = "";
  const contentType = request.headers.get("content-type") ?? "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return errorResponse("MISSING_FILE", "CSV file field 'file' is required.", 400);
    }
    if (file.size > MAX_CSV_BYTES) {
      return errorResponse("FILE_TOO_LARGE", "CSV file exceeds 2 MB limit.", 413);
    }
    csvText = await file.text();
  } else {
    csvText = await request.text();
    if (Buffer.byteLength(csvText, "utf8") > MAX_CSV_BYTES) {
      return errorResponse("FILE_TOO_LARGE", "CSV payload exceeds 2 MB limit.", 413);
    }
  }

  const parsed = parseStudentRosterCsv(csvText);
  if (parsed.errors.length > 0) {
    return errorResponse(
      "CSV_VALIDATION_ERROR",
      `Row ${parsed.errors[0]!.row}: ${parsed.errors[0]!.message}`,
      400,
    );
  }

  try {
    const summary = await bulkUpsertStudentsAndGuardians(tenant.id, parsed.rows);
    return okResponse(summary, 200);
  } catch (error) {
    if (error instanceof PlanLimitError) {
      return errorResponse(error.code, error.message, error.status);
    }
    throw error;
  }
}
