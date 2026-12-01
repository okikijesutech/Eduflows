# Phase 2 Implementation Plan — Roster

> Scope: **Phase 2 only** (per `docs/EDUFLOWS_REBUILD_PLAN.md` and `AGENTS.md`).
> Wait for user approval before installing dependencies or writing code.

---

## 1. Proposed Dependencies (with reasons)
- No new runtime dependencies required if we use a small, strict RFC-4180 CSV parser helper in TypeScript (keeps client/server bundles tiny). If Excel `.xlsx` import is needed later, we can evaluate a lightweight parser then.

---

## 2. Database Schema & Migration (`0002_roster.sql`)

All tables below are **tenant-scoped** (`tenant_id uuid NOT NULL REFERENCES tenants(id) ON DELETE CASCADE`), with `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `tenant_isolation_policy` (`tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`), plus `GRANT SELECT, INSERT, UPDATE, DELETE ... TO app_user`:

1. **`academic_sessions`**: `id`, `tenant_id`, `name` (e.g. `2026/2027`), `is_active` (partial unique index ensuring at most one active session per tenant), `created_at`.
2. **`terms`**: `id`, `tenant_id`, `session_id` (FK), `name` (`First Term` | `Second Term` | `Third Term`), `starts_on`, `ends_on`, `is_active` (partial unique index: one active term per tenant).
3. **`classes` & `class_arms`**:
   - `classes`: `id`, `tenant_id`, `name` (e.g. `JSS 1`, `SS 2`), `sort_order`.
   - `class_arms`: `id`, `tenant_id`, `class_id` (FK), `name` (e.g. `A`, `Gold`), unique `(tenant_id, class_id, name)`.
4. **`subjects` & `subject_assignments`**:
   - `subjects`: `id`, `tenant_id`, `code`, `name`, unique `(tenant_id, code)`.
   - `subject_assignments`: `id`, `tenant_id`, `class_arm_id` (FK), `subject_id` (FK), `staff_id` (FK → `staff_profiles`), unique `(tenant_id, class_arm_id, subject_id)`.
5. **`staff_profiles`**: `id`, `tenant_id`, `user_id` (nullable FK → `user`, linked when staff logs in), `staff_no`, `full_name`, `phone_number`, `role_title`, `status`, unique `(tenant_id, staff_no)`.
6. **`students`**: `id`, `tenant_id`, `admission_no`, `first_name`, `last_name`, `gender`, `date_of_birth`, `class_arm_id` (FK), `status` (`active` | `graduated` | `withdrawn`), unique `(tenant_id, admission_no)`. *(No `parentId` column—guardian links only.)*
7. **`guardian_links`**: `id`, `tenant_id`, `student_id` (FK → `students`), `guardian_user_id` (nullable FK → `user`), `guardian_name`, `guardian_phone`, `relationship` (`mother` | `father` | `guardian`), `is_primary`, unique `(tenant_id, student_id, guardian_phone)`.

---

## 3. Server Modules & Routes to Create

- `src/server/db/roster.ts` — All Drizzle queries inside `withTenant(tenantId, ...)` for sessions, terms, classes/arms, subjects, staff, students, guardian links, and batched bulk upsert (`onConflictDoUpdate` in chunks of 250–500 rows so 1,500-student imports finish well under Vercel's timeout).
- `src/server/roster/csv.ts` — Pure CSV parser + Zod row validator (normalizes Nigerian phone numbers, validates required columns, returns row-level errors before writing).
- `src/app/api/school/roster/setup/route.ts` — Admin-only (`requireTenantSession(tenant.id, ["admin"])`) endpoints for sessions, terms, classes, arms, and subjects.
- `src/app/api/school/roster/import/route.ts` — Admin-only bulk CSV import endpoint for students + guardian links (with row cap & validation).
- `src/app/school/[slug]/portal/roster/page.tsx` — Minimal, low-JS admin roster overview & CSV upload UI.

---

## 4. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit` (CSV parser, validation, Nigerian phone normalization, chunking)
3. `pnpm db:migrate && pnpm test:db` — Prove RLS isolation on all 7 new tables + benchmark a 1,500-student bulk import for School A while confirming School B sees 0 rows.
4. `pnpm build && pnpm check:bundle`

---

## 5. Questions Before Starting Phase 2
1. **Admission numbers:** Should bulk CSV import require an `admission_no` column per student (best for idempotent re-uploads), or auto-generate one if missing?
2. **CSV size limit:** Is a single-file cap of 2,000 rows (covering ~1,500 students + buffer) good for Phase 2?
