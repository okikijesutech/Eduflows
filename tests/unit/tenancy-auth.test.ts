import { describe, expect, it } from "vitest";
import { normalizePhoneNumber } from "@/server/auth/phone";
import { consumeRateLimit } from "@/server/auth/rate-limit";
import { extractTenantSlug } from "@/server/tenancy/subdomain";

describe("extractTenantSlug()", () => {
  const root = "eduflows.ng";

  it("extracts valid school subdomains", () => {
    expect(extractTenantSlug("kings-college.eduflows.ng", root)).toBe("kings-college");
    expect(extractTenantSlug("SchoolA.eduflows.ng:443", root)).toBe("schoola");
    expect(extractTenantSlug("demo.localhost:3000", root)).toBe("demo");
  });

  it("returns null for apex, reserved subdomains, or multi-level hosts", () => {
    expect(extractTenantSlug("eduflows.ng", root)).toBeNull();
    expect(extractTenantSlug("www.eduflows.ng", root)).toBeNull();
    expect(extractTenantSlug("admin.eduflows.ng", root)).toBeNull();
    expect(extractTenantSlug("localhost:3000", root)).toBeNull();
    expect(extractTenantSlug("a.b.eduflows.ng", root)).toBeNull();
    expect(extractTenantSlug("evil.com", root)).toBeNull();
  });
});

describe("normalizePhoneNumber()", () => {
  it("normalizes Nigerian local and international formats to E.164", () => {
    expect(normalizePhoneNumber("08031234567")).toBe("+2348031234567");
    expect(normalizePhoneNumber("0812 345 6789")).toBe("+2348123456789");
    expect(normalizePhoneNumber("2349012345678")).toBe("+2349012345678");
    expect(normalizePhoneNumber("+2347012345678")).toBe("+2347012345678");
  });

  it("rejects invalid numbers", () => {
    expect(normalizePhoneNumber("")).toBeNull();
    expect(normalizePhoneNumber("12345")).toBeNull();
    expect(normalizePhoneNumber("06012345678")).toBeNull();
  });
});

describe("consumeRateLimit() fail-closed behavior", () => {
  it("denies access when the underlying store throws", async () => {
    const result = await consumeRateLimit("otp:+2348030000001", 5, 60_000, async () => {
      throw new Error("DB connection lost");
    });
    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });

  it("allows up to maxAttempts and blocks beyond it", async () => {
    let count = 0;
    const fakeIncrement = async () => ({ count: ++count, resetAt: new Date() });

    expect((await consumeRateLimit("k", 2, 60_000, fakeIncrement)).allowed).toBe(true);
    expect((await consumeRateLimit("k", 2, 60_000, fakeIncrement)).allowed).toBe(true);
    expect((await consumeRateLimit("k", 2, 60_000, fakeIncrement)).allowed).toBe(false);
  });
});
