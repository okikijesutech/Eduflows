import { timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { checkDatabaseReady } from "@/server/db/tenancy";

export const dynamic = "force-dynamic";

function isAuthorizedHealthCheck(request: NextRequest): boolean {
  const expected = process.env.HEALTH_CHECK_TOKEN;
  const provided = request.headers.get("x-health-token");
  if (!expected || !provided) return false;

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) return false;

  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedHealthCheck(request)) {
    return NextResponse.json(
      { ok: false, error: { code: "UNAUTHORIZED", message: "Health check token required." } },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    if (!process.env.DATABASE_URL || !process.env.BETTER_AUTH_SECRET) {
      throw new Error("Missing required environment variables.");
    }
    await checkDatabaseReady();

    return NextResponse.json(
      { ok: true, data: { status: "ready", db: "ok" } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Readiness check failed:", error);
    return NextResponse.json(
      {
        ok: false,
        error: { code: "NOT_READY", message: "Service dependencies unavailable." },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
