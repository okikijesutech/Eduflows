import { afterEach, describe, expect, it, vi } from "vitest";
import { initializePaystackPayment } from "@/server/fees/paystack";

describe("initializePaystackPayment()", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("throws when PAYSTACK_SECRET_KEY is missing", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "");
    await expect(
      initializePaystackPayment({
        email: "parent@school.ng",
        amountKobo: 500000,
        reference: "ref-1",
        metadata: { tenantId: "t1", invoiceId: "i1" },
      }),
    ).rejects.toThrow(/PAYSTACK_SECRET_KEY/);
  });

  it("initializes NGN checkout and returns authorizationUrl", async () => {
    vi.stubEnv("PAYSTACK_SECRET_KEY", "sk_test_example_12345");
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          status: true,
          data: {
            authorization_url: "https://checkout.paystack.com/test123",
            reference: "ref-123",
          },
        }),
        { status: 200 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await initializePaystackPayment({
      email: "fees+stu1@eduflows.ng",
      amountKobo: 2500000,
      reference: "ref-123",
      metadata: { tenantId: "t1", invoiceId: "i1" },
      callbackUrl: "https://lagosacademy.eduflows.ng/portal/fees",
    });

    expect(result).toEqual({
      authorizationUrl: "https://checkout.paystack.com/test123",
      reference: "ref-123",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
