# Phase 3 Implementation Plan — Daily Ops

> Scope: **Phase 3 only** (per `docs/EDUFLOWS_REBUILD_PLAN.md` and `AGENTS.md`).
> Wait for user approval before installing dependencies or writing code.

---

## 1. Proposed Dependencies (with reasons)

### Runtime
- `pg-boss` — Postgres-backed job queue for reliable SMS/WhatsApp notification delivery and retries (runs in a dedicated `lhr` worker process using Supabase Session mode port `5432`).

*(No Redis, no Phase 4+ results/PDF, Paystack, or AI dependencies.)*

---

## 2. Database Schema & Migration (`0003_daily_ops.sql`)

All tenant-scoped tables below include `tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `GRANT SELECT, INSERT, UPDATE, DELETE ... TO app_user`:

1. **`attendance_records`** (tenant-scoped, RLS enforced):
   - `id`, `tenant_id`, `term_id` (FK → `terms`), `class_arm_id` (FK → `class_arms`), `student_id` (FK → `students`), `attendance_date` (`date`), `status` (`present` | `absent` | `late` | `excused`), `marked_by` (FK → `user`), `client_mutation_id` (idempotency key for offline retries), `updated_at`.
   - Unique index on `(tenant_id, student_id, attendance_date)` so offline retries/re-syncs are idempotent.
2. **`announcements`** (tenant-scoped, RLS enforced):
   - `id`, `tenant_id`, `title`, `body`, `audience` (`all` | `staff` | `parents`), `published_by` (FK → `user`), `created_at`.
3. **`outbox_events`** (transactional outbox — RLS enforced for tenant writes, read/updated by worker):
   - `id`, `tenant_id`, `event_type` (`attendance.absent_alert` | `announcement.broadcast`), `idempotency_key` (unique per tenant), `payload` (`jsonb`), `status` (`pending` | `dispatched` | `failed`), `attempts`, `last_error`, `created_at`, `processed_at`.

---

## 3. Architecture & Files to Create

- `src/server/db/daily-ops.ts` — All Drizzle queries inside `withTenant(tenantId, ...)`:
  - `markClassAttendanceBatch(tenantId, ...)` — Upserts attendance rows **and** inserts `attendance.absent_alert` rows into `outbox_events` in the **same Postgres transaction** (guarantees no silent lost notifications).
  - `createAnnouncement(tenantId, ...)` & `listAnnouncements(tenantId, ...)`.
- `src/server/notifications/dispatch.ts` — SMS & WhatsApp provider adapter (Termii SMS + WhatsApp hook; dev console logger in non-prod) with structured failure logging.
- `src/worker/index.ts` — Standalone `pg-boss` worker entry point (`BOSS_DATABASE_URL` on Session mode `5432`) that drains `outbox_events` and processes `send-notification` jobs with exponential backoff retries + dead-letter error recording.
- `src/app/api/school/attendance/route.ts` — Teacher/Admin endpoint (`requireTenantSession(tenant.id, ["admin", "teacher"])`) accepting compact batch payloads + `clientMutationId` for offline-tolerant retries.
- `src/app/api/school/announcements/route.ts` — Admin-only announcement creation + authenticated read.
- `src/app/school/[slug]/portal/attendance/page.tsx` — Lightweight attendance UI with `localStorage`/IndexedDB offline queue fallback for weak Nigerian mobile networks (auto-syncs when online).
- `src/app/school/[slug]/portal/announcements/page.tsx` — Minimal school announcements page.

---

## 4. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit` — Idempotent attendance payload validation + offline queue deduplication tests.
3. `pnpm db:migrate && pnpm test:db` — Prove RLS isolation on `attendance_records`, `announcements`, and `outbox_events`, plus verify duplicate `clientMutationId` / `attendance_date` retries do not duplicate outbox events.
4. `pnpm build && pnpm check:bundle`

---

## 5. Questions Before Starting Phase 3
1. **Absence alerts:** Should marking a student `absent` automatically enqueue a parent SMS/WhatsApp alert in `outbox_events` (or only when the teacher/admin enables `notifyParents: true` on submission)?
2. **WhatsApp provider:** Do you want Termii for both SMS and WhatsApp, or SMS-only in Phase 3 with a clean WhatsApp stub until a WhatsApp Business number is approved?
