import { headers } from "next/headers";
import type { MembershipRole } from "@/server/db";
import { findActiveMembership } from "@/server/db/tenancy";
import { getAuth } from "./index";

export interface TenantSessionContext {
  userId: string;
  phoneNumber: string | null;
  tenantId: string;
  membershipId: string;
  role: MembershipRole;
}

/**
 * Verifies both a valid revocable Better Auth session AND an active
 * membership in the target tenant (via RLS-enforced withTenant).
 * Fails closed: returns null if unauthenticated, not a member, or role disallowed.
 */
export async function requireTenantSession(
  tenantId: string,
  allowedRoles?: readonly MembershipRole[],
  requestHeaders?: Headers,
): Promise<TenantSessionContext | null> {
  try {
    const hdrs = requestHeaders ?? (await headers());
    const sessionData = await getAuth().api.getSession({ headers: hdrs });

    if (!sessionData?.user?.id) {
      return null;
    }

    const membership = await findActiveMembership(tenantId, sessionData.user.id);
    if (!membership || membership.status !== "active") {
      return null;
    }

    if (allowedRoles && !allowedRoles.includes(membership.role)) {
      return null;
    }

    return {
      userId: sessionData.user.id,
      phoneNumber: sessionData.user.phoneNumber ?? null,
      tenantId,
      membershipId: membership.id,
      role: membership.role,
    };
  } catch (error) {
    console.error("Tenant session check failed (failing closed):", error);
    return null;
  }
}
