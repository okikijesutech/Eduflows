import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres, { type Sql } from "postgres";
import * as schema from "./schema";

export type AppDatabase = PostgresJsDatabase<typeof schema>;

let appSql: Sql | null = null;
let appDbInstance: AppDatabase | null = null;
let migrationSql: Sql | null = null;
let migrationDbInstance: AppDatabase | null = null;

function requireEnv(name: "DATABASE_URL" | "DIRECT_DATABASE_URL"): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

/**
 * Restricted application DB client (uses app_user with NOBYPASSRLS).
 * `prepare: false` is required for Supabase Supavisor transaction mode (port 6543).
 */
export function getAppDb(): AppDatabase {
  if (!appDbInstance) {
    appSql = postgres(requireEnv("DATABASE_URL"), { prepare: false, max: 10 });
    appDbInstance = drizzle(appSql, { schema });
  }
  return appDbInstance;
}

/**
 * Privileged migration/admin DB client (direct connection, port 5432).
 * Never import or call this from Next.js routes, pages, or domain services.
 */
export function getMigrationConnection(): { sql: Sql; db: AppDatabase } {
  if (!migrationSql || !migrationDbInstance) {
    migrationSql = postgres(requireEnv("DIRECT_DATABASE_URL"), { max: 2 });
    migrationDbInstance = drizzle(migrationSql, { schema });
  }
  return { sql: migrationSql, db: migrationDbInstance };
}

export async function closeDbConnections(): Promise<void> {
  if (appSql) {
    await appSql.end();
    appSql = null;
    appDbInstance = null;
  }
  if (migrationSql) {
    await migrationSql.end();
    migrationSql = null;
    migrationDbInstance = null;
  }
}
