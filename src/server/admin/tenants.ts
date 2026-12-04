import { z } from "zod";
import { normalizePhoneNumber } from "@/server/auth/phone";
import { createTenantWithAdmin } from "@/server/db/tenancy";
import { isReservedSubdomain } from "@/server/tenancy/subdomain";

export const provisionSchoolSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/, "Invalid school slug")
    .refine((s) => !isReservedSubdomain(s), "This subdomain is reserved."),
  name: z.string().trim().min(2).max(120),
  tier: z.enum(["free", "pro", "enterprise"]).default("free"),
  adminName: z.string().trim().min(2).max(100),
  adminPhone: z.string().trim(),
});

export async function provisionSchool(rawInput: unknown) {
  const parsed = provisionSchoolSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      ok: false as const,
      code: "VALIDATION_ERROR",
      message: parsed.error.issues[0]?.message ?? "Invalid school payload",
    };
  }

  const normalizedPhone = normalizePhoneNumber(parsed.data.adminPhone);
  if (!normalizedPhone) {
    return {
      ok: false as const,
      code: "INVALID_PHONE",
      message: "Admin phone must be a valid Nigerian or E.164 phone number.",
    };
  }

  const result = await createTenantWithAdmin({
    slug: parsed.data.slug,
    name: parsed.data.name,
    tier: parsed.data.tier,
    adminName: parsed.data.adminName,
    adminPhone: normalizedPhone,
  });

  return { ok: true as const, data: result };
}
