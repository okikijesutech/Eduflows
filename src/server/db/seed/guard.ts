/**
 * Prevents seed scripts from ever running against a production environment.
 */
export function assertNotProduction(env: NodeJS.ProcessEnv = process.env): void {
  if (env.NODE_ENV === "production" || env.APP_ENV === "production") {
    throw new Error("Refusing to run seed script in production environment.");
  }
}
