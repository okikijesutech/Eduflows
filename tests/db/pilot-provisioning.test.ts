import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkSlugAvailability,
  createPilotApplication,
  provisionPilotApplication,
  rejectPilotApplication,
} from "@/server/db/pilot";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import { findActiveMembership } from "@/server/db/tenancy";
import { cleanupSmokeRecords } from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase C pilot application & provisioning", () => {
  let schoolA: SeededSchool;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolA = seeded.schoolA;
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("detects slug collisions, creates pending application, and provisions tenant + admin atomically", async () => {
    const taken = await checkSlugAvailability(schoolA.slug, "Lagos");
    expect(taken.available).toBe(false);
    expect(taken.reason).toBe("taken");
    expect(taken.suggestions.length).toBeGreaterThan(0);

    const uniqueSlug = `royal-gate-${Date.now().toString().slice(-6)}`;
    const avail = await checkSlugAvailability(uniqueSlug);
    expect(avail.available).toBe(true);

    const app = await createPilotApplication({
      schoolName: "Royal Gate Academy",
      cityState: "Ikeja, Lagos",
      desiredSlug: uniqueSlug,
      estimatedStudents: 400,
      requestedTier: "pro",
      contactName: "Mrs. Adebayo",
      contactPhone: "+2348055551234",
      contactEmail: "admin@royalgate.ng",
    });
    expect(app.status).toBe("pending");

    const provisioned = await provisionPilotApplication({
      applicationId: app.id,
      reviewNote: "Approved for pilot",
    });
    expect(provisioned.tenant.slug).toBe(uniqueSlug);
    expect(provisioned.tenant.tier).toBe("pro");

    const membership = await findActiveMembership(provisioned.tenant.id, provisioned.adminUserId);
    expect(membership?.role).toBe("admin");

    await expect(provisionPilotApplication({ applicationId: app.id })).rejects.toThrow(
      /already been provisioned/i,
    );
  });

  it("marks rejected applications cleanly", async () => {
    const app = await createPilotApplication({
      schoolName: "Test Reject School",
      cityState: "Abuja",
      desiredSlug: `reject-school-${Date.now().toString().slice(-6)}`,
      estimatedStudents: 50,
      requestedTier: "free",
      contactName: "Mr. Obi",
      contactPhone: "+2348055559999",
    });

    const rejected = await rejectPilotApplication({
      applicationId: app.id,
      reviewNote: "Duplicate request",
    });
    expect(rejected.status).toBe("rejected");
  });
});
