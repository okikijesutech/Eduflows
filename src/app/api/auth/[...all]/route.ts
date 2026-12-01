import { toNextJsHandler } from "better-auth/next-js";
import type { NextRequest } from "next/server";
import { getAuth } from "@/server/auth";
import { normalizePhoneNumber } from "@/server/auth/phone";
import { consumeRateLimit } from "@/server/auth/rate-limit";
import { errorResponse } from "@/server/http/response";

const OTP_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_MAX_ATTEMPTS = 5;

function getHandler() {
  return toNextJsHandler(getAuth());
}

export async function GET(request: NextRequest) {
  return getHandler().GET(request);
}

export async function POST(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (pathname.endsWith("/phone-number/send-otp")) {
    let phoneKey = "unknown";
    try {
      const cloned = request.clone();
      const body = (await cloned.json()) as { phoneNumber?: unknown };
      if (typeof body?.phoneNumber === "string") {
        phoneKey = normalizePhoneNumber(body.phoneNumber) ?? body.phoneNumber;
      }
    } catch {
      return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const limit = await consumeRateLimit(`otp:${phoneKey}`, OTP_MAX_ATTEMPTS, OTP_WINDOW_MS);
    if (!limit.allowed) {
      return errorResponse(
        "RATE_LIMITED",
        "Too many OTP requests. Please wait before trying again.",
        429,
      );
    }
  }

  return getHandler().POST(request);
}
