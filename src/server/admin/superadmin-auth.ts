import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

export const SUPERADMIN_COOKIE_NAME = "eduflows_superadmin";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 8; // 8 hours

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export function verifySuperadminKey(provided: string | null | undefined): boolean {
  const expected = process.env.SUPERADMIN_API_KEY;
  if (!expected || !provided) return false;
  return safeEqualString(expected, provided);
}

function signSuperadminPayload(expiresAtMs: number): string | null {
  const key = process.env.SUPERADMIN_API_KEY;
  if (!key) return null;
  const payload = String(expiresAtMs);
  const sig = createHmac("sha256", key).update(payload).digest("hex");
  return `${payload}.${sig}`;
}

export function verifySuperadminCookieToken(token: string | null | undefined): boolean {
  const key = process.env.SUPERADMIN_API_KEY;
  if (!key || !token) return false;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return false;

  const payload = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expiresAtMs = Number(payload);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    return false;
  }

  const expectedSig = createHmac("sha256", key).update(payload).digest("hex");
  return safeEqualString(expectedSig, sig);
}

export function createSuperadminCookieValue(): { value: string; maxAge: number } | null {
  const expiresAtMs = Date.now() + COOKIE_MAX_AGE_SECONDS * 1000;
  const value = signSuperadminPayload(expiresAtMs);
  if (!value) return null;
  return { value, maxAge: COOKIE_MAX_AGE_SECONDS };
}

export function isAuthorizedSuperadminRequest(request: NextRequest): boolean {
  if (verifySuperadminKey(request.headers.get("x-superadmin-key"))) {
    return true;
  }
  const cookieToken = request.cookies.get(SUPERADMIN_COOKIE_NAME)?.value;
  return verifySuperadminCookieToken(cookieToken);
}

export async function hasSuperadminSessionCookie(): Promise<boolean> {
  const store = await cookies();
  return verifySuperadminCookieToken(store.get(SUPERADMIN_COOKIE_NAME)?.value);
}
