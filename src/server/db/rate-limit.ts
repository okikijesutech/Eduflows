import { sql } from "drizzle-orm";
import { getAppDb } from "./client";
import { rateLimits } from "./schema";

export async function incrementRateLimitBucket(
  key: string,
  windowMs: number,
): Promise<{ count: number; resetAt: Date }> {
  const db = getAppDb();
  const now = new Date();
  const nextReset = new Date(now.getTime() + windowMs);
  const nowIso = now.toISOString();
  const nextResetIso = nextReset.toISOString();

  const [row] = await db
    .insert(rateLimits)
    .values({
      key,
      count: 1,
      resetAt: nextReset,
    })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`CASE WHEN ${rateLimits.resetAt} <= ${nowIso}::timestamptz THEN 1 ELSE ${rateLimits.count} + 1 END`,
        resetAt: sql`CASE WHEN ${rateLimits.resetAt} <= ${nowIso}::timestamptz THEN ${nextResetIso}::timestamptz ELSE ${rateLimits.resetAt} END`,
      },
    })
    .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });

  if (!row) {
    throw new Error("Failed to update rate limit bucket.");
  }

  return row;
}
