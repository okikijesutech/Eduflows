import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveTrustedOriginsForRequest } from "@/server/auth/origins";

describe("resolveTrustedOriginsForRequest()", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns only apex origin when request is undefined", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "eduflows.ng");

    expect(resolveTrustedOriginsForRequest()).toEqual(["https://eduflows.ng"]);
  });

  it("allows single-level tenant localhost origins in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "eduflows.ng");

    const req = new Request(
      "http://lagos-academy-nwjb99.localhost:3000/api/auth/phone-number/send-otp",
      {
        method: "POST",
        headers: {
          origin: "http://lagos-academy-nwjb99.localhost:3000",
        },
      },
    );

    const origins = resolveTrustedOriginsForRequest(req);
    expect(origins).toContain("http://lagos-academy-nwjb99.localhost:3000");
  });

  it("allows single-level non-reserved tenant subdomains over https in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "eduflows.ng");

    const req = new Request("https://lagosacademy.eduflows.ng/api/auth/phone-number/send-otp", {
      method: "POST",
      headers: {
        origin: "https://lagosacademy.eduflows.ng",
      },
    });

    const origins = resolveTrustedOriginsForRequest(req);
    expect(origins).toContain("https://lagosacademy.eduflows.ng");
  });

  it("rejects http tenant origins in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "eduflows.ng");

    const req = new Request("https://lagosacademy.eduflows.ng/api/auth/phone-number/send-otp", {
      method: "POST",
      headers: {
        origin: "http://lagosacademy.eduflows.ng",
      },
    });

    expect(resolveTrustedOriginsForRequest(req)).toEqual(["https://eduflows.ng"]);
  });

  it("rejects external, multi-level, and reserved subdomain origins", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "eduflows.ng");

    for (const badOrigin of [
      "https://evil.com",
      "https://a.b.eduflows.ng",
      "https://admin.eduflows.ng",
      "https://www.eduflows.ng",
    ]) {
      const req = new Request("https://eduflows.ng/api/auth/phone-number/send-otp", {
        method: "POST",
        headers: { origin: badOrigin },
      });
      expect(resolveTrustedOriginsForRequest(req)).toEqual(["https://eduflows.ng"]);
    }
  });

  it("parses the first host from comma-separated x-forwarded-host", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_ROOT_DOMAIN", "eduflows.ng");

    const req = new Request("https://eduflows.ng/api/auth/session", {
      headers: {
        "x-forwarded-host": "kingscollege.eduflows.ng, internal-proxy.local",
        "x-forwarded-proto": "https, http",
      },
    });

    expect(resolveTrustedOriginsForRequest(req)).toContain("https://kingscollege.eduflows.ng");
  });
});
