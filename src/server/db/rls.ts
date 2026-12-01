import { sql } from "drizzle-orm";
import { getAppDb, type AppDatabase } from "./client";

export type TenantTx = Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function assertValidTenantId(tenantId: string): void {
  if (!tenantId || !UUID_REGEX.test(tenantId)) {
    throw new Error("Invalid or missing tenantId for withTenant() context.");
  }
}

/**
 * Executes a callback inside a Postgres transaction with `app.tenant_id`
 * scoped locally to the transaction via `set_config(..., true)`.
 * Fails closed if `tenantId` is missing or not a valid UUID.
 */
export async function withTenant<T>(
  tenantId: string,
  fn: (tx: TenantTx) => Promise<T>,
): Promise<T> {
  assertValidTenantId(tenantId);
  const db = getAppDb();

  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
    return fn(tx);
  });
}
