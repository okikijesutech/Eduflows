import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { phoneNumber } from "better-auth/plugins";
import { createAuthDatabaseAdapter } from "@/server/db/auth-adapter";
import { sendOtpSms } from "./sms";

let authInstance: ReturnType<typeof createAuth> | null = null;

function createAuth() {
  const isProd = process.env.NODE_ENV === "production";

  return betterAuth({
    secret: process.env.BETTER_AUTH_SECRET || "dev-only-secret-change-in-production-32chars",
    database: createAuthDatabaseAdapter(),
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 days
      updateAge: 60 * 60 * 24, // slide every 24 hours
      cookieCache: {
        enabled: false, // always verify DB session so revocation is immediate
      },
    },
    advanced: {
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: isProd,
        // Omit `domain` so cookies remain strictly host-only per school subdomain
      },
    },
    plugins: [
      phoneNumber({
        otpLength: 6,
        expiresIn: 300, // 5 minutes
        allowedAttempts: 5,
        sendOTP: async ({ phoneNumber: phone, code }) => {
          await sendOtpSms(phone, code);
        },
        signUpOnVerification: {
          getTempEmail: (phone) => `${phone.replace(/[^0-9]/g, "")}@phone.eduflows.invalid`,
          getTempName: (phone) => phone,
        },
      }),
      nextCookies(),
    ],
  });
}

export function getAuth() {
  if (!authInstance) {
    authInstance = createAuth();
  }
  return authInstance;
}
