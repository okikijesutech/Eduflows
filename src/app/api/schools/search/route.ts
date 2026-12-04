import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/server/auth/rate-limit";
import { searchActiveTenants } from "@/server/db/tenancy";
import { errorResponse } from "@/server/http/response";

export async function GET(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  const limit = await consumeRateLimit(`school-search:${ip}`, 30, 60_000);
  if (!limit.allowed) {
    return errorResponse("RATE_LIMITED", "Too many search requests. Please wait a moment.", 429);
  }

  const q = request.nextUrl.searchParams.get("q") ?? "";
  if (q.length > 100) {
    return errorResponse("QUERY_TOO_LONG", "Search query is too long.", 400);
  }

  const schools = await searchActiveTenants(q, 8);
  return NextResponse.json(
    { ok: true, data: { schools } },
    { headers: { "Cache-Control": "no-store" } },
  );
}
