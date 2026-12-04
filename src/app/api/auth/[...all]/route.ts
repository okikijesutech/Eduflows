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
  const isSendOtp = pathname.endsWith("/phone-number/send-otp");
  const isVerifyOtp = pathname.endsWith("/phone-number/verify");

  if (isSendOtp || isVerifyOtp) {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    if (typeof body?.phoneNumber !== "string") {
      return errorResponse("INVALID_PHONE", "Phone number is required.", 400);
    }

    const normalizedPhone = normalizePhoneNumber(body.phoneNumber);
    if (!normalizedPhone) {
      return errorResponse(
        "INVALID_PHONE",
        "Enter a valid Nigerian phone number (e.g. 08031234567 or +2348031234567).",
        400,
      );
    }

    if (isSendOtp) {
      const limit = await consumeRateLimit(
        `otp:${normalizedPhone}`,
        OTP_MAX_ATTEMPTS,
        OTP_WINDOW_MS,
      );
      if (!limit.allowed) {
        return errorResponse(
          "RATE_LIMITED",
          "Too many OTP requests. Please wait before trying again.",
          429,
        );
      }
    }

    const headers = new Headers(request.headers);
    headers.set("content-type", "application/json");
    headers.delete("content-length");

    const normalizedRequest = new Request(request.url, {
      method: request.method,
      headers,
      body: JSON.stringify({ ...body, phoneNumber: normalizedPhone }),
    });

    return getHandler().POST(normalizedRequest);
  }

  return getHandler().POST(request);
}
