import type { NextRequest } from "next/server";
import { recordPaymentIdempotent } from "@/server/db/fees";
import { verifyPaystackSignature } from "@/server/fees/paystack";
import { errorResponse, okResponse } from "@/server/http/response";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  if (!verifyPaystackSignature(rawBody, signature)) {
    return errorResponse("INVALID_SIGNATURE", "Invalid webhook signature.", 401);
  }

  let event: {
    event?: string;
    data?: {
      reference?: string;
      amount?: number;
      currency?: string;
      metadata?: { tenantId?: string; invoiceId?: string };
    };
  };

  try {
    event = JSON.parse(rawBody) as typeof event;
  } catch {
    return errorResponse("INVALID_JSON", "Malformed webhook payload.", 400);
  }

  if (event.event !== "charge.success") {
    return okResponse({ ignored: true }, 200);
  }

  const reference = event.data?.reference;
  const amountKobo = event.data?.amount;
  const currency = event.data?.currency;
  const tenantId = event.data?.metadata?.tenantId;
  const invoiceId = event.data?.metadata?.invoiceId;

  if (!reference || !amountKobo || currency !== "NGN" || !tenantId || !invoiceId) {
    return errorResponse("INVALID_METADATA", "Missing required payment metadata.", 400);
  }

  const result = await recordPaymentIdempotent(tenantId, {
    invoiceId,
    amountKobo,
    channel: "paystack",
    providerRef: reference,
  });

  return okResponse(result, 200);
}
