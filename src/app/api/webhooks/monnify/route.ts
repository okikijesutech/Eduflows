import type { NextRequest } from "next/server";
import { settleMonnifyTransferByAccountRef } from "@/server/db/fees";
import { nairaToKobo, verifyMonnifySignature } from "@/server/fees/monnify";
import { errorResponse, okResponse } from "@/server/http/response";

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  const signature = request.headers.get("monnify-signature");

  if (!verifyMonnifySignature(rawBody, signature)) {
    return errorResponse("INVALID_SIGNATURE", "Invalid Monnify webhook signature.", 401);
  }

  let payload: {
    eventType?: string;
    eventData?: {
      transactionReference?: string;
      amountPaid?: number;
      currency?: string;
      product?: { reference?: string };
    };
  };

  try {
    payload = JSON.parse(rawBody) as typeof payload;
  } catch {
    return errorResponse("INVALID_JSON", "Malformed Monnify webhook payload.", 400);
  }

  if (payload.eventType !== "SUCCESSFUL_TRANSACTION") {
    return okResponse({ ignored: true }, 200);
  }

  const txRef = payload.eventData?.transactionReference;
  const amountPaid = payload.eventData?.amountPaid;
  const currency = payload.eventData?.currency;
  const accountRef = payload.eventData?.product?.reference;

  if (!txRef || typeof amountPaid !== "number" || currency !== "NGN" || !accountRef) {
    return errorResponse("INVALID_METADATA", "Missing required Monnify transaction fields.", 400);
  }

  try {
    const result = await settleMonnifyTransferByAccountRef({
      accountReference: accountRef,
      amountKobo: nairaToKobo(amountPaid),
      transactionReference: txRef,
    });
    return okResponse(result, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Monnify settlement failed.";
    return errorResponse("SETTLEMENT_FAILED", message, 400);
  }
}
