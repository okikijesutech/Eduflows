# Phase 6 Implementation Plan — Admissions

> Scope: **Phase 6 only** (per `docs/EDUFLOWS_REBUILD_PLAN.md` and `AGENTS.md`).
> Wait for user approval before writing code.

---

## 1. Proposed Dependencies (with reasons)
- **No new runtime dependencies required.** Uses existing `zod`, `consumeRateLimit()`, and `withTenant()`.

---

## 2. Database Schema & Migration (`0006_admissions.sql`)

1. **`admission_applications`** (tenant-scoped, forced Postgres RLS, `GRANT ... TO app_user`):
   - `id`, `tenant_id` (NOT NULL FK → `tenants`), `first_name`, `last_name`, `gender` (`M` | `F`), `target_class_name`, `guardian_name`, `guardian_phone`, `relationship` (`mother` | `father` | `guardian`), `status` (`pending` | `shortlisted` | `admitted` | `rejected` | `enrolled`), `converted_student_id` (nullable FK → `students`), `reviewed_by` (nullable FK → `user`), `created_at`, `updated_at`.

---

## 3. Files to Create

- `src/server/db/admissions.ts` — All Drizzle queries inside `withTenant()`:
  - `submitApplication(tenantId, input)`
  - `listApplications(tenantId, status?)`
  - `updateApplicationStatus(tenantId, applicationId, status, reviewerUserId)`
  - `convertApplicantToStudent(tenantId, applicationId, { admissionNo, classArmId, actorUserId })` — Atomic transaction that:
    1. Verifies status is `admitted` and `converted_student_id IS NULL` (prevents duplicate conversions).
    2. Inserts into `students` + `guardian_links`.
    3. Updates `admission_applications.status = 'enrolled'` and `converted_student_id`.
    4. Writes an `audit_logs` entry (`admissions.enrolled`).
- `src/app/api/school/admissions/apply/route.ts` — Public `POST` endpoint on `{slug}.eduflows.ng`, protected by fail-closed `consumeRateLimit()` (e.g., 10 applications/hour per phone/IP) + Zod + Nigerian phone normalization.
- `src/app/api/school/admissions/route.ts` — Admin-only (`requireTenantSession(tenant.id, ["admin"])`) `GET` / `PATCH` (status update or `convert` action).
- `src/app/school/[slug]/apply/page.tsx` & `apply-form.tsx` — Lightweight public admissions form linked from `/school/[slug]`.
- `src/app/school/[slug]/portal/admissions/page.tsx` — Admin review & enrollment view.

---

## 4. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit` — Application payload & Nigerian phone validation.
3. `pnpm db:migrate && pnpm test:db` — Prove RLS isolation across School A and School B, and verify converting an admitted applicant creates exactly one `students` + `guardian_links` row and blocks double-conversion.
4. `pnpm build && pnpm check:bundle`

---

## 5. Questions Before Starting Phase 6
1. **Conversion requirement:** When converting an admitted applicant to a student, should the admin supply the `admission_no` (matching Phase 2's rule) or auto-generate one?
2. **Application fee:** Should we skip optional application fees in Phase 6 for now (since parents can already pay termly fees in Phase 5), or include a simple toggle?
