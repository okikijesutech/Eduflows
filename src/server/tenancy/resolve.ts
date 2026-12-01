import { findActiveTenantBySlug, type ResolvedTenant } from "@/server/db/tenancy";
import { extractTenantSlug } from "./subdomain";

export type { ResolvedTenant };

export function getRootDomain(): string {
  return process.env.NEXT_PUBLIC_ROOT_DOMAIN || "eduflows.ng";
}

export async function resolveTenantFromHost(
  hostHeader: string | null | undefined,
): Promise<ResolvedTenant | null> {
  const slug = extractTenantSlug(hostHeader, getRootDomain());
  if (!slug) return null;
  return findActiveTenantBySlug(slug);
}
