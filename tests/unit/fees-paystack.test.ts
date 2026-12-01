import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyPaystackSignature } from "@/server/fees/paystack";

describe("verifyPaystackSignature()", () => {
  const secret = "sk_test_1234567890abcdef";
  const payload = JSON.stringify({ event: "charge.success", data: { reference: "ref_001" } });

  it("accepts a valid HMAC-SHA512 signature", () => {
    const sig = createHmac("sha512", secret).update(payload).digest("hex");
    expect(verifyPaystackSignature(payload, sig, secret)).toBe(true);
  });

  it("fails closed on tampered body, wrong secret, or missing signature", () => {
    const sig = createHmac("sha512", secret).update(payload).digest("hex");
    expect(verifyPaystackSignature(`${payload} `, sig, secret)).toBe(false);
    expect(verifyPaystackSignature(payload, sig, "wrong_secret")).toBe(false);
    expect(verifyPaystackSignature(payload, null, secret)).toBe(false);
    expect(verifyPaystackSignature(payload, sig, undefined)).toBe(false);
  });
});
