import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireTenantSession } from "@/server/auth/context";
import { getInvoiceForCheckout } from "@/server/db/fees";
import { isStudentLinkedToUser } from "@/server/db/roster";
import { initializePaystackPayment } from "@/server/fees/paystack";
import { errorResponse, okResponse } from "@/server/http/response";
import { resolveTenantFromHost } from "@/server/tenancy/resolve";

const paystackInitSchema = z.object({
  invoiceId: z.string().uuid(),
});

export async function POST(request: NextRequest) {
  const tenant = await resolveTenantFromHost(request.headers.get("host"));
  if (!tenant) return errorResponse("TENANT_NOT_FOUND", "School portal not found.", 404);

  const session = await requireTenantSession(
    tenant.id,
    ["admin", "parent", "student"],
    request.headers,
  );
  if (!session) return errorResponse("UNAUTHORIZED", "Authentication required.", 401);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = paystackInitSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse("VALIDATION_ERROR", "Valid invoiceId is required.", 400);
  }

  const invoice = await getInvoiceForCheckout(tenant.id, parsed.data.invoiceId);
  if (!invoice) {
    return errorResponse("NOT_FOUND", "Invoice not found.", 404);
  }

  if (session.role !== "admin") {
    const linked = await isStudentLinkedToUser(tenant.id, session.userId, invoice.studentId);
    if (!linked) {
      return errorResponse("FORBIDDEN", "You can only pay invoices for linked students.", 403);
    }
  }

  const balanceKobo = invoice.totalKobo - invoice.paidKobo;
  if (balanceKobo <= 0) {
    return errorResponse("ALREADY_PAID", "This invoice is already fully paid.", 400);
  }

  try {
    const origin = request.headers.get("origin");
    const init = await initializePaystackPayment({
      email: `fees+${invoice.studentId}@eduflows.ng`,
      amountKobo: balanceKobo,
      reference: `eduflows-${invoice.id}-${Date.now()}`,
      metadata: { tenantId: tenant.id, invoiceId: invoice.id },
      callbackUrl: origin ? `${origin}/portal/fees` : undefined,
    });
    return okResponse(init, 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to initialize Paystack.";
    return errorResponse("PAYSTACK_ERROR", message, 502);
  }
}
