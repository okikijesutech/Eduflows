import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies Monnify webhook HMAC-SHA512 signature (`monnify-signature` header)
 * using timing-safe comparison. Fails closed if secret or signature is missing.
 */
export function verifyMonnifySignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  secretKey: string | undefined = process.env.MONNIFY_SECRET_KEY,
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

export function nairaToKobo(amountNaira: number): number {
  if (!Number.isFinite(amountNaira) || amountNaira <= 0) {
    throw new Error("Invalid Monnify Naira amount.");
  }
  return Math.round(amountNaira * 100);
}

async function getMonnifyAccessToken(
  baseUrl: string,
  apiKey: string,
  secretKey: string,
): Promise<string> {
  const credentials = Buffer.from(`${apiKey}:${secretKey}`).toString("base64");
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Monnify auth failed with status ${res.status}`);
  }

  const body = (await res.json()) as {
    requestSuccessful?: boolean;
    responseBody?: { accessToken?: string };
  };

  const token = body.responseBody?.accessToken;
  if (!body.requestSuccessful || !token) {
    throw new Error("Monnify returned an invalid auth response.");
  }
  return token;
}

export async function reserveStudentVirtualAccount(input: {
  accountReference: string;
  accountName: string;
  customerEmail: string;
  customerName: string;
}): Promise<{ accountNumber: string; bankName: string; accountName: string }> {
  const baseUrl = process.env.MONNIFY_BASE_URL || "https://sandbox.monnify.com";
  const apiKey = process.env.MONNIFY_API_KEY;
  const secretKey = process.env.MONNIFY_SECRET_KEY;
  const contractCode = process.env.MONNIFY_CONTRACT_CODE;

  if (!apiKey || !secretKey || !contractCode) {
    throw new Error("Monnify credentials are not configured.");
  }

  const token = await getMonnifyAccessToken(baseUrl, apiKey, secretKey);

  const res = await fetch(`${baseUrl}/api/v2/bank-transfer/reserved-accounts`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      accountReference: input.accountReference,
      accountName: input.accountName,
      currencyCode: "NGN",
      contractCode,
      customerEmail: input.customerEmail,
      customerName: input.customerName,
      getAllAvailableBanks: false,
      preferredBanks: ["50515"], // Moniepoint MFB
    }),
  });

  if (!res.ok) {
    throw new Error(`Monnify reserve account failed with status ${res.status}`);
  }

  const body = (await res.json()) as {
    requestSuccessful?: boolean;
    responseBody?: {
      accounts?: { accountNumber: string; bankName: string; accountName: string }[];
    };
  };

  const primary = body.responseBody?.accounts?.[0];
  if (!body.requestSuccessful || !primary?.accountNumber) {
    throw new Error("Monnify returned no reserved bank account.");
  }

  return primary;
}
