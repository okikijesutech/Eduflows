import { describe, expect, it } from "vitest";
import { provisionSchoolSchema } from "@/server/admin/tenants";
import {
  extractTenantSlug,
  isReservedSubdomain,
  slugifySchoolName,
  suggestAvailableSlugs,
} from "@/server/tenancy/subdomain";

describe("subdomain & slug helpers", () => {
  it("detects reserved subdomains", () => {
    for (const reserved of ["www", "app", "api", "admin", "pilot", "login", "staging"]) {
      expect(isReservedSubdomain(reserved)).toBe(true);
    }
    expect(isReservedSubdomain("lagosacademy")).toBe(false);
    expect(isReservedSubdomain("kingscollege")).toBe(false);
  });

  it("slugifies school names cleanly", () => {
    expect(slugifySchoolName("King's College, Lagos")).toBe("kings-college-lagos");
    expect(slugifySchoolName("  Ngozi Royal Academy!  ")).toBe("ngozi-royal-academy");
    expect(slugifySchoolName("St. Jude's High")).toBe("st-judes-high");
  });

  it("suggests non-reserved collision alternatives", () => {
    const suggestions = suggestAvailableSlugs("kingscollege", "Lagos");
    expect(suggestions).toContain("kingscollege-lagos");
    expect(suggestions).toContain("kingscollege-ng");
    expect(suggestions).toContain("kingscollege-2");
    expect(suggestions.every((s) => !isReservedSubdomain(s))).toBe(true);
  });

  it("rejects reserved subdomains in provisionSchoolSchema and extractTenantSlug", () => {
    const parsed = provisionSchoolSchema.safeParse({
      slug: "admin",
      name: "Admin School",
      tier: "free",
      adminName: "Ada",
      adminPhone: "+2348030000001",
    });
    expect(parsed.success).toBe(false);
    expect(extractTenantSlug("admin.eduflows.ng", "eduflows.ng")).toBeNull();
    expect(extractTenantSlug("kingscollege.eduflows.ng", "eduflows.ng")).toBe("kingscollege");
  });
});
