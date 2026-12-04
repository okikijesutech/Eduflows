import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { consumeRateLimit } from "@/server/auth/rate-limit";
import { checkSlugAvailability } from "@/server/db/pilot";
import { errorResponse } from "@/server/http/response";

export async function GET(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown";

  const limit = await consumeRateLimit(`pilot-slug-check:${ip}`, 30, 60_000);
  if (!limit.allowed) {
    return errorResponse("RATE_LIMITED", "Too many checks. Please wait a moment.", 429);
  }

  const slug = request.nextUrl.searchParams.get("slug") ?? "";
  const city = request.nextUrl.searchParams.get("city") ?? undefined;
  const result = await checkSlugAvailability(slug, city);

  return NextResponse.json(
    { ok: true, data: result },
    { headers: { "Cache-Control": "no-store" } },
  );
}
