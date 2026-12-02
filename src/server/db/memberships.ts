import { inArray } from "drizzle-orm";
import type { TenantTx } from "./rls";
import { memberships, user, type MembershipRole } from "./schema";

/**
 * Finds or creates a global `user` by normalized phone number and ensures
 * an active `memberships` row exists for the current RLS-scoped tenant.
 */
export async function ensureTenantMembership(
  tx: TenantTx,
  input: {
    tenantId: string;
    phoneNumber: string;
    fullName: string;
    role: MembershipRole;
  },
): Promise<string> {
  const map = await ensureTenantMembershipsBatch(tx, input.tenantId, [
    { phoneNumber: input.phoneNumber, fullName: input.fullName, role: input.role },
  ]);
  return map.get(input.phoneNumber)!;
}

/**
 * Batched version of ensureTenantMembership for 1,500-student CSV imports.
 */
export async function ensureTenantMembershipsBatch(
  tx: TenantTx,
  tenantId: string,
  entries: { phoneNumber: string; fullName: string; role: MembershipRole }[],
): Promise<Map<string, string>> {
  const uniqueByPhone = new Map<string, { fullName: string; role: MembershipRole }>();
  for (const e of entries) {
    if (!uniqueByPhone.has(e.phoneNumber)) {
      uniqueByPhone.set(e.phoneNumber, { fullName: e.fullName, role: e.role });
    }
  }

  const phones = [...uniqueByPhone.keys()];
  const userIdByPhone = new Map<string, string>();
  if (phones.length === 0) return userIdByPhone;

  const existingUsers = await tx
    .select({ id: user.id, phoneNumber: user.phoneNumber })
    .from(user)
    .where(inArray(user.phoneNumber, phones));

  for (const u of existingUsers) {
    if (u.phoneNumber) userIdByPhone.set(u.phoneNumber, u.id);
  }

  const missingUsers = phones
    .filter((p) => !userIdByPhone.has(p))
    .map((phoneNumber) => {
      const id = crypto.randomUUID();
      userIdByPhone.set(phoneNumber, id);
      return {
        id,
        name: uniqueByPhone.get(phoneNumber)!.fullName,
        phoneNumber,
        phoneNumberVerified: true,
      };
    });

  if (missingUsers.length > 0) {
    await tx.insert(user).values(missingUsers).onConflictDoNothing();
  }

  const membershipValues = phones.map((phoneNumber) => ({
    tenantId,
    userId: userIdByPhone.get(phoneNumber)!,
    role: uniqueByPhone.get(phoneNumber)!.role,
    status: "active" as const,
  }));

  await tx
    .insert(memberships)
    .values(membershipValues)
    .onConflictDoNothing({
      target: [memberships.tenantId, memberships.userId],
    });

  return userIdByPhone;
}
