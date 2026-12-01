import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies Paystack webhook HMAC-SHA512 signature using timing-safe comparison.
 * Fails closed if secret or signature is missing.
 */
export function verifyPaystackSignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secretKey: string | undefined = process.env.PAYSTACK_SECRET_KEY,
): boolean {
  if (!secretKey || !signatureHeader) {
    return false;
  }

  const expectedHex = createHmac("sha512", secretKey).update(rawBody).digest("hex");
  const expectedBuf = Buffer.from(expectedHex, "utf8");
  const providedBuf = Buffer.from(signatureHeader.trim().toLowerCase(), "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function initializePaystackPayment(input: {
  email: string;
  amountKobo: number;
  reference: string;
  metadata: { tenantId: string; invoiceId: string };
  callbackUrl?: string;
}): Promise<{ authorizationUrl: string; reference: string }> {
  const secretKey = process.env.PAYSTACK_SECRET_KEY;
  if (!secretKey) {
    throw new Error("PAYSTACK_SECRET_KEY is not configured.");
  }

  const res = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email: input.email,
      amount: input.amountKobo,
      currency: "NGN",
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: input.metadata,
    }),
  });

  if (!res.ok) {
    throw new Error(`Paystack initialization failed with status ${res.status}`);
  }

  const body = (await res.json()) as {
    status: boolean;
    data?: { authorization_url: string; reference: string };
  };

  if (!body.status || !body.data?.authorization_url) {
    throw new Error("Paystack returned an invalid initialization response.");
  }

  return {
    authorizationUrl: body.data.authorization_url,
    reference: body.data.reference,
  };
}
