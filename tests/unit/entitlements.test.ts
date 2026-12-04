import { describe, expect, it } from "vitest";
import {
  assertFeatureEnabled,
  FeatureLockedError,
  resolveTenantEntitlements,
} from "@/server/billing/entitlements";

describe("resolveTenantEntitlements() & assertFeatureEnabled()", () => {
  const now = new Date("2026-12-04T12:00:00.000Z");

  it("enforces free tier defaults", () => {
    const ent = resolveTenantEntitlements({ tier: "free" }, now);
    expect(ent.effectiveTier).toBe("free");
    expect(ent.maxStudents).toBe(150);
    expect(ent.smsAlerts).toBe(false);
    expect(ent.resultsWrite).toBe(false);
    expect(ent.feesWrite).toBe(false);
    expect(ent.aiLessons).toBe(false);

    expect(() => assertFeatureEnabled({ tier: "free" }, "aiLessons", now)).toThrow(
      FeatureLockedError,
    );
  });

  it("unlocks pro entitlements during active trial or grace period", () => {
    const trialEnt = resolveTenantEntitlements(
      { tier: "free", trialEndsAt: new Date("2026-12-10T12:00:00.000Z") },
      now,
    );
    expect(trialEnt.effectiveTier).toBe("pro");
    expect(trialEnt.planLabel).toBe("Pro Pilot (6d left)");
    expect(trialEnt.maxStudents).toBe(1500);
    expect(trialEnt.smsAlerts).toBe(true);

    const graceEnt = resolveTenantEntitlements(
      {
        tier: "free",
        trialEndsAt: new Date("2026-12-01T12:00:00.000Z"),
        graceEndsAt: new Date("2026-12-08T12:00:00.000Z"),
      },
      now,
    );
    expect(graceEnt.effectiveTier).toBe("pro");
    expect(graceEnt.inGracePeriod).toBe(true);
    expect(graceEnt.planLabel).toBe("Grace Period");
  });

  it("supports Layer 2 quota and module overrides", () => {
    const ent = resolveTenantEntitlements(
      {
        tier: "free",
        studentQuotaOverride: 300,
        enabledModules: { smsAlerts: true, feesWrite: true },
      },
      now,
    );
    expect(ent.maxStudents).toBe(300);
    expect(ent.smsAlerts).toBe(true);
    expect(ent.feesWrite).toBe(true);
    expect(ent.aiLessons).toBe(false);
  });

  it("grants unlimited students on enterprise", () => {
    const ent = resolveTenantEntitlements({ tier: "enterprise" }, now);
    expect(ent.maxStudents).toBeNull();
    expect(ent.aiLessons).toBe(true);
  });
});
