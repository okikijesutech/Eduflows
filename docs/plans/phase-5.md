# Phase 5 Implementation Plan — Fees

> Scope: **Phase 5 only** (per `docs/EDUFLOWS_REBUILD_PLAN.md` and `AGENTS.md`).
> Wait for user approval before writing code.

---

## 1. Proposed Dependencies (with reasons)
- **No new runtime dependencies required.** Paystack uses standard `fetch` + Node's built-in `node:crypto` for timing-safe HMAC-SHA512 webhook verification.

---

## 2. Cybersecurity Roadmap Items (Phase 5)
1. **Timing-safe Paystack Webhook Verification** (`src/server/fees/paystack.ts`): Verify `x-paystack-signature` using `crypto.createHmac("sha512", PAYSTACK_SECRET_KEY)` + `crypto.timingSafeEqual()`, failing closed if the secret is missing or signature mismatches.
2. **Immutable `audit_logs` Table** (OWASP A09): Records financial & sensitive admin actions (`fee.manual_payment`, `fee.paystack_settled`, `fee.invoice_created`) with `actor_user_id`, `action`, `target_id`, and `metadata` (zero secrets/PII).

---

## 3. Database Schema & Migration (`0005_fees.sql`)

All tables are **tenant-scoped** (`tenant_id uuid NOT NULL`) with `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `GRANT ... TO app_user`:
*(All monetary amounts stored as `integer` / `bigint` **kobo** — never floats.)*

1. **`fee_structures`**: `id`, `tenant_id`, `term_id` (FK), `class_id` (FK), `title` (e.g., `Tuition`), `amount_kobo` (`integer >= 0`), `created_at`.
2. **`student_invoices`**: `id`, `tenant_id`, `term_id` (FK), `student_id` (FK), `total_kobo`, `paid_kobo` (default `0`), `status` (`unpaid` | `partial` | `paid`), `created_at`, `updated_at`. Unique `(tenant_id, term_id, student_id)`.
3. **`fee_payments`**: `id`, `tenant_id`, `invoice_id` (FK → `student_invoices`), `amount_kobo` (`integer > 0`), `channel` (`paystack` | `bank_transfer` | `cash`), `provider_ref` (nullable, unique `(tenant_id, provider_ref)` for idempotency), `recorded_by` (nullable FK → `user`), `paid_at`.
4. **`audit_logs`**: `id`, `tenant_id`, `actor_user_id`, `action`, `target_type`, `target_id`, `metadata` (`jsonb`), `created_at`.

---

## 4. Files to Create
- `src/server/fees/paystack.ts` — `verifyPaystackSignature(rawBody, signature)` + `initializePaystackTransaction(...)`.
- `src/server/db/fees.ts` — All Drizzle queries inside `withTenant()`:
  - `createFeeStructure`, `generateTermInvoicesForClass`
  - `recordPaymentIdempotent(...)` — Inserts `fee_payments` (`onConflictDoNothing` on `(tenant_id, provider_ref)`), increments `student_invoices.paid_kobo` & updates `status` (`partial`/`paid`) **only if** the payment row was newly inserted, and writes an `audit_logs` entry in the same transaction.
  - `getFeeSummaryAndArrears(tenantId, termId)`.
- `src/app/api/school/fees/route.ts` — Admin endpoints for fee structures, invoice generation, and manual cash/bank transfer recording.
- `src/app/api/webhooks/paystack/route.ts` — Public webhook endpoint verifying HMAC-SHA512 signature, extracting `tenantId` + `invoiceId` from Paystack `metadata`, and calling `recordPaymentIdempotent()`.
- `src/app/school/[slug]/portal/fees/page.tsx` — Admin collection/arrears summary & parent invoice/receipt view.

---

## 5. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit` — Timing-safe Paystack signature verification (valid, tampered body, missing header, wrong secret).
3. `pnpm db:migrate && pnpm test:db` — Prove duplicate Paystack `provider_ref` webhooks do **not** double-credit `paid_kobo`, verify `audit_logs` entries, and verify RLS isolation across School A and School B.
4. `pnpm build && pnpm check:bundle`

---

## 6. Questions Before Starting Phase 5
1. **Currency:** Confirm all fees are in **NGN (kobo)** for the pilot?
2. **Paystack keys:** Should Paystack use a platform-level `PAYSTACK_SECRET_KEY` (with subaccount/settlement per school later) or per-school keys? Platform-level env var is fastest for Phase 5.
