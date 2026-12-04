import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { getAppDb, getMigrationConnection } from "./client";
import { withTenant } from "./rls";
import {
  memberships,
  schoolBranding,
  tenants,
  user,
  type EnabledModulesOverride,
  type MembershipRole,
  type TenantTier,
} from "./schema";

export interface ResolvedTenant {
  id: string;
  slug: string;
  name: string;
  tier: TenantTier;
  status: "active" | "suspended";
  trialEndsAt?: Date | null;
  graceEndsAt?: Date | null;
  studentQuotaOverride?: number | null;
  enabledModules?: EnabledModulesOverride | null;
}

export async function checkDatabaseReady(): Promise<void> {
  const db = getAppDb();
  await db.execute(sql`SELECT 1`);
}

export async function findActiveTenantBySlug(slug: string): Promise<ResolvedTenant | null> {
  const db = getAppDb();
  const [row] = await db
    .select({
      id: tenants.id,
      slug: tenants.slug,
      name: tenants.name,
      tier: tenants.tier,
      status: tenants.status,
      trialEndsAt: tenants.trialEndsAt,
      graceEndsAt: tenants.graceEndsAt,
      studentQuotaOverride: tenants.studentQuotaOverride,
      enabledModules: tenants.enabledModules,
    })
    .from(tenants)
    .where(and(eq(tenants.slug, slug), eq(tenants.status, "active")))
    .limit(1);

  return row ?? null;
}

export interface PublicSchoolSearchResult {
  slug: string;
  name: string;
}

/**
 * Searches active schools by name or slug without exposing PII, tiers, or counts.
 */
export async function searchActiveTenants(
  query: string,
  limit = 8,
): Promise<PublicSchoolSearchResult[]> {
  const cleaned = query.trim();
  if (cleaned.length < 2) {
    return [];
  }

  const pattern = `%${cleaned.replace(/[%_\\]/g, "\\$&")}%`;
  const db = getAppDb();

  return db
    .select({
      slug: tenants.slug,
      name: tenants.name,
    })
    .from(tenants)
    .where(
      and(
        eq(tenants.status, "active"),
        or(ilike(tenants.name, pattern), ilike(tenants.slug, pattern)),
      ),
    )
    .orderBy(asc(tenants.name))
    .limit(Math.min(Math.max(limit, 1), 15));
}

export interface PublicSchoolBranding {
  motto: string | null;
  address: string | null;
  logoDataUrl: string | null;
}

/**
 * Loads public school branding for the tenant landing page (excludes stampDataUrl).
 */
export async function findPublicSchoolBranding(
  tenantId: string,
): Promise<PublicSchoolBranding | null> {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select({
        motto: schoolBranding.motto,
        address: schoolBranding.address,
        logoDataUrl: schoolBranding.logoDataUrl,
      })
      .from(schoolBranding)
      .where(eq(schoolBranding.tenantId, tenantId))
      .limit(1);

    return row ?? null;
  });
}

export async function findActiveMembership(
  tenantId: string,
  userId: string,
): Promise<{ id: string; role: MembershipRole; status: "active" | "suspended" } | null> {
  return withTenant(tenantId, async (tx) => {
    const [row] = await tx
      .select({
        id: memberships.id,
        role: memberships.role,
        status: memberships.status,
      })
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.userId, userId),
          eq(memberships.status, "active"),
        ),
      )
      .limit(1);

    return row ?? null;
  });
}

export type MigrationTx = Parameters<
  Parameters<ReturnType<typeof getMigrationConnection>["db"]["transaction"]>[0]
>[0];

export interface CreateTenantWithAdminInput {
  slug: string;
  name: string;
  tier: TenantTier;
  adminPhone: string;
  adminName: string;
}

/**
 * Creates a tenant and its initial admin membership inside an existing
 * privileged transaction.
 */
export async function createTenantWithAdminInTx(
  tx: MigrationTx,
  input: CreateTenantWithAdminInput,
): Promise<{ tenant: ResolvedTenant; adminUserId: string }> {
  const [existingTenant] = await tx
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.slug, input.slug))
    .limit(1);

  if (existingTenant) {
    throw new Error(`School slug '${input.slug}' is already taken.`);
  }

  const [tenant] = await tx
    .insert(tenants)
    .values({
      slug: input.slug,
      name: input.name,
      tier: input.tier,
      status: "active",
    })
    .returning({
      id: tenants.id,
      slug: tenants.slug,
      name: tenants.name,
      tier: tenants.tier,
      status: tenants.status,
    });

  if (!tenant) {
    throw new Error("Failed to create tenant.");
  }

  const [existingUser] = await tx
    .select({ id: user.id })
    .from(user)
    .where(eq(user.phoneNumber, input.adminPhone))
    .limit(1);

  let adminUserId = existingUser?.id;
  if (!adminUserId) {
    adminUserId = crypto.randomUUID();
    await tx.insert(user).values({
      id: adminUserId,
      name: input.adminName,
      phoneNumber: input.adminPhone,
      phoneNumberVerified: true,
    });
  }

  await tx.insert(memberships).values({
    tenantId: tenant.id,
    userId: adminUserId,
    role: "admin",
    status: "active",
  });

  return { tenant, adminUserId };
}

/**
 * Superadmin provisioning helper using the privileged migration connection
 * because it creates a new tenant and assigns its initial admin membership.
 */
export async function createTenantWithAdmin(
  input: CreateTenantWithAdminInput,
): Promise<{ tenant: ResolvedTenant; adminUserId: string }> {
  const { db } = getMigrationConnection();
  return db.transaction((tx) => createTenantWithAdminInTx(tx, input));
}
