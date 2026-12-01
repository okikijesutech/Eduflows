import { incrementRateLimitBucket } from "@/server/db/rate-limit";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
}

/**
 * Fail-closed rate limiter: if the database fails or throws,
 * access is denied (`allowed: false`).
 */
export async function consumeRateLimit(
  key: string,
  maxAttempts: number,
  windowMs: number,
  incrementFn: typeof incrementRateLimitBucket = incrementRateLimitBucket,
): Promise<RateLimitResult> {
  try {
    const { count } = await incrementFn(key, windowMs);
    const allowed = count <= maxAttempts;
    return {
      allowed,
      remaining: Math.max(0, maxAttempts - count),
    };
  } catch (error) {
    console.error("Rate limiter error (failing closed):", error);
    return { allowed: false, remaining: 0 };
  }
}
