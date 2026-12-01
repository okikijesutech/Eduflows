import { describe, expect, it } from "vitest";
import { assertValidTenantId } from "@/server/db/rls";
import { assertNotProduction } from "@/server/db/seed/guard";

describe("withTenant() validation", () => {
  it("accepts a valid UUID", () => {
    expect(() => assertValidTenantId("550e8400-e29b-41d4-a716-446655440000")).not.toThrow();
  });

  it("rejects empty or malformed tenant IDs (fail closed)", () => {
    expect(() => assertValidTenantId("")).toThrow();
    expect(() => assertValidTenantId("not-a-uuid")).toThrow();
    expect(() => assertValidTenantId("1234; DROP TABLE tenants;--")).toThrow();
  });
});

describe("seed production guard", () => {
  it("throws when NODE_ENV or APP_ENV is production", () => {
    expect(() => assertNotProduction({ NODE_ENV: "production" })).toThrow();
    expect(() => assertNotProduction({ NODE_ENV: "development", APP_ENV: "production" })).toThrow();
  });

  it("allows development and test environments", () => {
    expect(() => assertNotProduction({ NODE_ENV: "test", APP_ENV: "test" })).not.toThrow();
    expect(() => assertNotProduction({ NODE_ENV: "development" })).not.toThrow();
  });
});
