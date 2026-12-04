import { afterEach, describe, expect, it, vi } from "vitest";
import { pilotApplicationSchema } from "@/app/api/pilot/route";
import {
  createSuperadminCookieValue,
  verifySuperadminCookieToken,
  verifySuperadminKey,
} from "@/server/admin/superadmin-auth";

describe("pilot validation & superadmin auth", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("validates pilot application payloads", () => {
    const valid = pilotApplicationSchema.safeParse({
      schoolName: "Royal Gate Academy",
      cityState: "Ikeja, Lagos",
      desiredSlug: "royal-gate-academy",
      estimatedStudents: "350",
      requestedTier: "pro",
      contactName: "Mrs. Adebayo",
      contactPhone: "08055551234",
      contactEmail: "",
    });
    expect(valid.success).toBe(true);

    const invalid = pilotApplicationSchema.safeParse({
      schoolName: "R",
      cityState: "Lagos",
      desiredSlug: "ab",
      estimatedStudents: 0,
      contactName: "A",
      contactPhone: "123",
    });
    expect(invalid.success).toBe(false);
  });

  it("verifies SUPERADMIN_API_KEY and signed session cookies safely", () => {
    vi.stubEnv("SUPERADMIN_API_KEY", "super-secret-pilot-key-123");

    expect(verifySuperadminKey("super-secret-pilot-key-123")).toBe(true);
    expect(verifySuperadminKey("wrong-key")).toBe(false);
    expect(verifySuperadminKey(undefined)).toBe(false);

    const cookie = createSuperadminCookieValue();
    expect(cookie).not.toBeNull();
    expect(verifySuperadminCookieToken(cookie?.value)).toBe(true);
    expect(verifySuperadminCookieToken(`${cookie?.value}tampered`)).toBe(false);
  });
});
