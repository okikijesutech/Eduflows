# Monnify Virtual Accounts Implementation Plan

> Builds on Phase 5 (`student_invoices`, `fee_payments`, `recordPaymentIdempotent()`, and `audit_logs`).
> Wait for user approval before writing code.

---

## 1. Proposed Dependencies (with reasons)
- **No new runtime dependencies required.** Monnify REST API & HMAC-SHA512 webhook verification use standard `fetch` and Node's `node:crypto`.

---

## 2. Database Schema & Migration (`0008_monnify_virtual_accounts.sql`)

1. **Extend `fee_payments` channel check:**
   - Allow `'monnify'` alongside `'paystack'`, `'bank_transfer'`, and `'cash'`.
2. **`student_virtual_accounts`** (tenant-scoped, forced Postgres RLS, `GRANT ... TO app_user`):
   - `id`, `tenant_id` (NOT NULL FK → `tenants`), `student_id` (NOT NULL FK → `students`), `account_reference` (unique per tenant, e.g., `eduflows:{tenantId}:{studentId}`), `account_number`, `bank_name`, `account_name`, `created_at`.
   - Unique `(tenant_id, student_id)` and unique `(account_reference)`.

---

## 3. Files to Create / Update

- `.env.example` — Document `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE`, `MONNIFY_BASE_URL`.
- `src/server/fees/monnify.ts` —
  - `verifyMonnifySignature(rawBody, signatureHeader)` using timing-safe `HMAC-SHA512` (`monnify-signature` header).
  - `reserveStudentVirtualAccount(...)` calling Monnify's `/api/v2/bank-transfer/reserved-accounts` (with OAuth token fetch).
- `src/server/db/fees.ts` — Add `upsertStudentVirtualAccount()`, `findVirtualAccountByReference()`, and extend `recordPaymentIdempotent()` for `"monnify"`.
- `src/app/api/school/fees/virtual-account/route.ts` — Admin/Parent endpoint to provision or view a student's reserved bank account number.
- `src/app/api/webhooks/monnify/route.ts` — Verifies `monnify-signature`, checks `eventType === "SUCCESSFUL_TRANSACTION"`, converts `amountPaid` (Naira → kobo `Math.round(amount * 100)`), and calls `recordPaymentIdempotent()` using `transactionReference` so duplicate webhooks never double-credit.

---

## 4. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit` — Timing-safe Monnify HMAC-SHA512 signature verification + Naira-to-kobo conversion tests.
3. `pnpm db:migrate && pnpm test:db` — Prove RLS isolation on `student_virtual_accounts` and idempotent Monnify webhook crediting across School A and School B.
4. `pnpm build && pnpm check:bundle`
