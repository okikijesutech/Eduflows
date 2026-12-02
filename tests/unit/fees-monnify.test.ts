import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { nairaToKobo, verifyMonnifySignature } from "@/server/fees/monnify";

describe("verifyMonnifySignature()", () => {
  const secret = "monnify_secret_test_123";
  const payload = JSON.stringify({ eventType: "SUCCESSFUL_TRANSACTION" });

  it("accepts a valid HMAC-SHA512 signature", () => {
    const sig = createHmac("sha512", secret).update(payload).digest("hex");
    expect(verifyMonnifySignature(payload, sig, secret)).toBe(true);
  });

  it("fails closed on invalid signature, tampered body, or missing secret", () => {
    const sig = createHmac("sha512", secret).update(payload).digest("hex");
    expect(verifyMonnifySignature(`${payload} `, sig, secret)).toBe(false);
    expect(verifyMonnifySignature(payload, sig, "wrong_secret")).toBe(false);
    expect(verifyMonnifySignature(payload, null, secret)).toBe(false);
  });
});

describe("nairaToKobo()", () => {
  it("converts Naira amounts to exact integer kobo", () => {
    expect(nairaToKobo(25000)).toBe(2_500_000);
    expect(nairaToKobo(1250.5)).toBe(125_050);
    expect(() => nairaToKobo(0)).toThrow();
    expect(() => nairaToKobo(-100)).toThrow();
  });
});
