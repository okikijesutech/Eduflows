# Phase 4 Implementation Plan — Results

> Scope: **Phase 4 only** (per `docs/EDUFLOWS_REBUILD_PLAN.md` and `AGENTS.md`).
> Wait for user approval before writing code.

---

## 1. Proposed Dependencies (with reasons)
- **No new runtime dependencies required.** Report cards render as clean, `@media print`-optimized HTML/CSS (zero heavy PDF-generation bundles, fast on low-end Android phones).

---

## 2. Cybersecurity Roadmap Items (Phase 4)
1. **Strict `Content-Security-Policy` (CSP)** in `next.config.ts` to protect school portals and report-card views from XSS.
2. **Safe Image Validation** (`src/server/results/branding.ts`): If schools upload/set a logo or stamp, validate magic bytes (`PNG`/`JPEG`/`WebP` only, max `512 kB`) and **reject SVG** to prevent stored XSS.

---

## 3. Database Schema & Migration (`0004_results.sql`)

All new tables are **tenant-scoped** (`tenant_id uuid NOT NULL`) with `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, and `GRANT ... TO app_user`:

1. **`school_branding`** (1 row per tenant, RLS enforced):
   - `tenant_id` (PK, FK → `tenants`), `motto`, `address`, `logo_data_url` (or `logo_url`), `stamp_data_url`, `ca_max_score` (default `40`), `exam_max_score` (default `60`), `updated_at`.
   - Guarantees report cards **never** use hardcoded school names or placeholder stamps.
2. **`subject_scores`** (tenant-scoped, RLS enforced):
   - `id`, `tenant_id`, `term_id` (FK → `terms`), `class_arm_id` (FK → `class_arms`), `subject_id` (FK → `subjects`), `student_id` (FK → `students`), `ca_score` (numeric/int), `exam_score`, `total_score` (computed), `grade`, `remark`, `entered_by` (FK → `user`), `client_mutation_id`, `updated_at`.
   - Unique index on `(tenant_id, term_id, subject_id, student_id)` for offline-tolerant idempotent score entry.
3. **`term_result_publications`** (tenant-scoped, RLS enforced):
   - `id`, `tenant_id`, `term_id` (FK), `class_arm_id` (FK), `published_by` (FK → `user`), `published_at`.
   - Unique `(tenant_id, term_id, class_arm_id)` — parents/students can **only** view results once published by an admin.

---

## 4. Files to Create
- `src/server/results/grading.ts` — Pure Nigerian grading & ranking functions (validates `0 <= ca <= caMax`, `0 <= exam <= examMax`, computes grade `A1..F9` or `A..F`, dense rank positions).
- `src/server/results/branding.ts` — Magic-byte image validator (`PNG`/`JPEG`/`WebP`, ≤ `512 kB`, no SVG).
- `src/server/db/results.ts` — All Drizzle queries inside `withTenant()` for branding, batched score entry, result publication, and report card data assembly (enforcing `published` check for `student`/`parent` roles).
- `src/app/api/school/results/scores/route.ts` — Teacher/Admin score entry endpoint (`POST`).
- `src/app/api/school/results/publish/route.ts` — Admin-only result publication endpoint (`POST`).
- `src/app/school/[slug]/portal/results/page.tsx` — Printable, school-branded report card & score-entry portal.

---

## 5. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit` — Grading, dense ranking, score bounds validation, and magic-byte image validation (including SVG rejection).
3. `pnpm db:migrate && pnpm test:db` — RLS isolation across two schools, unpublished results hidden from parents/students, and dynamic tenant branding check.
4. `pnpm build && pnpm check:bundle`

---

## 6. Questions Before Starting Phase 4
1. **Grading scale:** Should the default Nigerian scale be **WAEC (`A1–F9`)** or simple **`A–F`** (with schools able to configure CA/Exam split, e.g., 40/60)?
2. **Logo/stamp storage:** For Phase 4, are you okay storing validated small logos/stamps (`<= 512 kB` PNG/JPEG/WebP) or URLs directly in `school_branding` until object storage (Supabase Storage) is added later?
