import { desc, eq, inArray, sql } from "drizzle-orm";
import {
  isReservedSubdomain,
  slugifySchoolName,
  suggestAvailableSlugs,
} from "@/server/tenancy/subdomain";
import { getAppDb, getMigrationConnection } from "./client";
import { pilotApplications, tenants, type PilotApplicationStatus, type TenantTier } from "./schema";
import { createTenantWithAdminInTx } from "./tenancy";

export interface PilotApplicationRow {
  id: string;
  schoolName: string;
  cityState: string;
  desiredSlug: string;
  estimatedStudents: number;
  requestedTier: TenantTier;
  contactName: string;
  contactPhone: string;
  contactEmail: string | null;
  status: PilotApplicationStatus;
  provisionedTenantId: string | null;
  reviewNote: string | null;
  createdAt: Date;
}

export interface SlugAvailabilityResult {
  available: boolean;
  normalizedSlug: string;
  reason: "ok" | "invalid" | "reserved" | "taken";
  suggestions: string[];
}

export async function checkSlugAvailability(
  rawSlug: string,
  cityOrState?: string,
): Promise<SlugAvailabilityResult> {
  const normalizedSlug = slugifySchoolName(rawSlug);
  if (normalizedSlug.length < 3 || !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(normalizedSlug)) {
    return {
      available: false,
      normalizedSlug,
      reason: "invalid",
      suggestions: suggestAvailableSlugs(rawSlug || "school", cityOrState),
    };
  }

  if (isReservedSubdomain(normalizedSlug)) {
    return {
      available: false,
      normalizedSlug,
      reason: "reserved",
      suggestions: suggestAvailableSlugs(normalizedSlug, cityOrState),
    };
  }

  const db = getAppDb();
  const [existing] = await db
    .select({ id: tenants.id })
    .from(tenants)
    .where(sql`LOWER(${tenants.slug}) = ${normalizedSlug}`)
    .limit(1);

  if (!existing) {
    return {
      available: true,
      normalizedSlug,
      reason: "ok",
      suggestions: [],
    };
  }

  const candidates = suggestAvailableSlugs(normalizedSlug, cityOrState);
  const takenRows =
    candidates.length > 0
      ? await db
          .select({ slug: tenants.slug })
          .from(tenants)
          .where(inArray(tenants.slug, candidates))
      : [];
  const takenSet = new Set(takenRows.map((r) => r.slug.toLowerCase()));

  return {
    available: false,
    normalizedSlug,
    reason: "taken",
    suggestions: candidates.filter((c) => !takenSet.has(c)),
  };
}

export async function createPilotApplication(input: {
  schoolName: string;
  cityState: string;
  desiredSlug: string;
  estimatedStudents: number;
  requestedTier: TenantTier;
  contactName: string;
  contactPhone: string;
  contactEmail?: string | null;
}): Promise<{ id: string; status: PilotApplicationStatus; desiredSlug: string }> {
  const db = getAppDb();
  const [row] = await db
    .insert(pilotApplications)
    .values({
      schoolName: input.schoolName,
      cityState: input.cityState,
      desiredSlug: input.desiredSlug,
      estimatedStudents: input.estimatedStudents,
      requestedTier: input.requestedTier,
      contactName: input.contactName,
      contactPhone: input.contactPhone,
      contactEmail: input.contactEmail || null,
      status: "pending",
    })
    .returning({
      id: pilotApplications.id,
      status: pilotApplications.status,
      desiredSlug: pilotApplications.desiredSlug,
    });

  if (!row) {
    throw new Error("Failed to save pilot application.");
  }
  return row;
}

export async function listPilotApplications(): Promise<PilotApplicationRow[]> {
  const { db } = getMigrationConnection();
  return db
    .select({
      id: pilotApplications.id,
      schoolName: pilotApplications.schoolName,
      cityState: pilotApplications.cityState,
      desiredSlug: pilotApplications.desiredSlug,
      estimatedStudents: pilotApplications.estimatedStudents,
      requestedTier: pilotApplications.requestedTier,
      contactName: pilotApplications.contactName,
      contactPhone: pilotApplications.contactPhone,
      contactEmail: pilotApplications.contactEmail,
      status: pilotApplications.status,
      provisionedTenantId: pilotApplications.provisionedTenantId,
      reviewNote: pilotApplications.reviewNote,
      createdAt: pilotApplications.createdAt,
    })
    .from(pilotApplications)
    .orderBy(desc(pilotApplications.createdAt));
}

export async function provisionPilotApplication(input: {
  applicationId: string;
  slugOverride?: string;
  tierOverride?: TenantTier;
  reviewNote?: string;
}) {
  const { db } = getMigrationConnection();

  return db.transaction(async (tx) => {
    const [app] = await tx
      .select()
      .from(pilotApplications)
      .where(eq(pilotApplications.id, input.applicationId))
      .limit(1);

    if (!app) {
      throw new Error("Pilot application not found.");
    }
    if (app.status === "provisioned" && app.provisionedTenantId) {
      throw new Error("This pilot application has already been provisioned.");
    }

    const finalSlug = slugifySchoolName(input.slugOverride || app.desiredSlug);
    if (
      finalSlug.length < 3 ||
      !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(finalSlug) ||
      isReservedSubdomain(finalSlug)
    ) {
      throw new Error(`Invalid or reserved school slug: '${finalSlug}'.`);
    }

    const finalTier = input.tierOverride ?? app.requestedTier;

    const { tenant, adminUserId } = await createTenantWithAdminInTx(tx, {
      slug: finalSlug,
      name: app.schoolName,
      tier: finalTier,
      adminPhone: app.contactPhone,
      adminName: app.contactName,
    });

    await tx
      .update(pilotApplications)
      .set({
        status: "provisioned",
        desiredSlug: finalSlug,
        requestedTier: finalTier,
        provisionedTenantId: tenant.id,
        reviewNote: input.reviewNote ?? app.reviewNote,
        updatedAt: new Date(),
      })
      .where(eq(pilotApplications.id, app.id));

    return { tenant, adminUserId, applicationId: app.id };
  });
}

export async function rejectPilotApplication(input: {
  applicationId: string;
  reviewNote?: string;
}) {
  const { db } = getMigrationConnection();
  const [updated] = await db
    .update(pilotApplications)
    .set({
      status: "rejected",
      reviewNote: input.reviewNote ?? null,
      updatedAt: new Date(),
    })
    .where(eq(pilotApplications.id, input.applicationId))
    .returning({ id: pilotApplications.id, status: pilotApplications.status });

  if (!updated) {
    throw new Error("Pilot application not found.");
  }
  return updated;
}
