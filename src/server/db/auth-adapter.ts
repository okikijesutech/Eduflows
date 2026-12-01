import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { getAppDb } from "./client";
import * as schema from "./schema";

export function createAuthDatabaseAdapter() {
  return drizzleAdapter(getAppDb(), {
    provider: "pg",
    schema,
  });
}
