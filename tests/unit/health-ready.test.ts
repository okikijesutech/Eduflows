import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getReady } from "@/app/api/health/ready/route";

describe("health & readiness endpoints", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns no-store shallow healthy response from GET /api/health", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ok: true, data: { status: "healthy" } });
  });

  it("rejects GET /api/health/ready when token is missing or invalid", async () => {
    vi.stubEnv("HEALTH_CHECK_TOKEN", "secret-health-token");

    const missing = await getReady(new NextRequest("http://localhost:3000/api/health/ready"));
    expect(missing.status).toBe(401);

    const wrong = await getReady(
      new NextRequest("http://localhost:3000/api/health/ready", {
        headers: { "x-health-token": "wrong-token" },
      }),
    );
    expect(wrong.status).toBe(401);
  });
});
