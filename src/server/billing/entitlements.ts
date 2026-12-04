import type { EnabledModulesOverride, TenantTier } from "@/server/db/schema";

export type GatedFeature = "smsAlerts" | "resultsWrite" | "feesWrite" | "aiLessons";

export interface TenantEntitlementInput {
  tier: TenantTier;
  trialEndsAt?: Date | null;
  graceEndsAt?: Date | null;
  studentQuotaOverride?: number | null;
  enabledModules?: EnabledModulesOverride | null;
}

export interface TenantEntitlements {
  effectiveTier: TenantTier;
  planLabel: string;
  inGracePeriod: boolean;
  maxStudents: number | null;
  smsAlerts: boolean;
  resultsWrite: boolean;
  feesWrite: boolean;
  aiLessons: boolean;
}

export class PlanLimitError extends Error {
  readonly code = "PLAN_LIMIT_EXCEEDED";
  readonly status = 403;
  constructor(message: string) {
    super(message);
    this.name = "PlanLimitError";
  }
}

export class FeatureLockedError extends Error {
  readonly code = "FEATURE_LOCKED";
  readonly status = 403;
  constructor(message: string) {
    super(message);
    this.name = "FeatureLockedError";
  }
}

export function resolveTenantEntitlements(
  tenant: TenantEntitlementInput,
  now = new Date(),
): TenantEntitlements {
  let effectiveTier: TenantTier = tenant.tier;
  let planLabel =
    tenant.tier === "enterprise" ? "Enterprise" : tenant.tier === "pro" ? "Pro Plan" : "Free Plan";
  let inGracePeriod = false;

  if (tenant.tier === "free") {
    if (tenant.trialEndsAt && tenant.trialEndsAt.getTime() > now.getTime()) {
      effectiveTier = "pro";
      const daysLeft = Math.max(
        1,
        Math.ceil((tenant.trialEndsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)),
      );
      planLabel = `Pro Pilot (${daysLeft}d left)`;
    } else if (tenant.graceEndsAt && tenant.graceEndsAt.getTime() > now.getTime()) {
      effectiveTier = "pro";
      inGracePeriod = true;
      planLabel = "Grace Period";
    }
  }

  const layer1 =
    effectiveTier === "enterprise"
      ? {
          maxStudents: null,
          smsAlerts: true,
          resultsWrite: true,
          feesWrite: true,
          aiLessons: true,
        }
      : effectiveTier === "pro"
        ? {
            maxStudents: 1500,
            smsAlerts: true,
            resultsWrite: true,
            feesWrite: true,
            aiLessons: true,
          }
        : {
            maxStudents: 150,
            smsAlerts: false,
            resultsWrite: false,
            feesWrite: false,
            aiLessons: false,
          };

  const overrides = tenant.enabledModules ?? {};

  return {
    effectiveTier,
    planLabel,
    inGracePeriod,
    maxStudents:
      tenant.studentQuotaOverride !== undefined && tenant.studentQuotaOverride !== null
        ? tenant.studentQuotaOverride
        : layer1.maxStudents,
    smsAlerts: overrides.smsAlerts ?? layer1.smsAlerts,
    resultsWrite: overrides.resultsWrite ?? layer1.resultsWrite,
    feesWrite: overrides.feesWrite ?? layer1.feesWrite,
    aiLessons: overrides.aiLessons ?? layer1.aiLessons,
  };
}

export function assertFeatureEnabled(
  tenant: TenantEntitlementInput,
  feature: GatedFeature,
  now = new Date(),
): TenantEntitlements {
  const entitlements = resolveTenantEntitlements(tenant, now);
  if (!entitlements[feature]) {
    throw new FeatureLockedError(
      `This feature (${feature}) requires an active Pro or Enterprise plan.`,
    );
  }
  return entitlements;
}
