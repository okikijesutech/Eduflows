import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTwoFakeSchools, type SeededSchool } from "@/server/db/seed";
import { searchActiveTenants } from "@/server/db/tenancy";
import { cleanupSmokeRecords } from "@/server/db/testing";

const hasDbEnv = Boolean(process.env.DATABASE_URL && process.env.DIRECT_DATABASE_URL);

describe.skipIf(!hasDbEnv)("Phase B school name & slug search", () => {
  let schoolA: SeededSchool;

  beforeAll(async () => {
    const seeded = await createTwoFakeSchools();
    schoolA = seeded.schoolA;
  });

  afterAll(async () => {
    await cleanupSmokeRecords();
  });

  it("finds active schools by display name and slug without exposing PII", async () => {
    const byName = await searchActiveTenants("Royal Academy");
    expect(byName.some((s) => s.slug === schoolA.slug && s.name === schoolA.name)).toBe(true);
    expect(Object.keys(byName[0] ?? {}).sort()).toEqual(["name", "slug"]);

    const bySlug = await searchActiveTenants(schoolA.slug);
    expect(bySlug.some((s) => s.slug === schoolA.slug)).toBe(true);

    expect(await searchActiveTenants("a")).toEqual([]);
  });
});
