# Phase 7 Implementation Plan — AI Layer (Lesson Notes)

> Scope: **Phase 7 only** (per `docs/PROJECT_CONTEXT.md`, `docs/EDUFLOWS_REBUILD_PLAN.md`, and `AGENTS.md`).
> Wait for user approval before writing code.

---

## 1. Proposed Dependencies (with reasons)
- **No new runtime dependencies required.** `src/server/ai/gateway.ts` can call the Gemini API via standard `fetch` (zero extra bundle weight, and ESLint already restricts any model SDK imports to `src/server/ai/gateway.ts`).

---

## 2. Cybersecurity & Privacy Guardrails (Phase 7)
- **NDPA 2023 / Zero Student PII in Prompts (`assertNoStudentPii`):**
  - `src/server/ai/pii-guard.ts` + `src/server/ai/gateway.ts` reject/strip phone numbers (`+234...`, `080...`), email addresses, and student-specific identifiers before any prompt leaves the server.
  - Prompts only accept confirmed `curriculum_schemes` metadata (class level, subject, topic, week, exam alignment, and teacher-specified pedagogical notes).

---

## 3. Database Schema & Migration (`0007_ai_lesson_notes.sql`)

1. **`curriculum_schemes`** (global superadmin-seeded, read-only for `app_user`):
   - `id`, `class_level` (e.g. `JSS 1`), `subject` (`Basic Science` | `Mathematics`), `term_name`, `week_number`, `topic`, `objectives` (`jsonb`), `exam_alignment` (`WAEC` | `NECO` | `JAMB` | `BECE` | `NERDC`), `is_confirmed`, `created_at`.
2. **`lesson_notes`** (tenant-scoped, forced Postgres RLS):
   - `id`, `tenant_id` (NOT NULL FK → `tenants`), `scheme_id` (FK → `curriculum_schemes`), `author_user_id` (FK → `user`), `title`, `generated_content`, `edited_content`, `status` (`draft` | `submitted` | `approved` | `revision_requested`), `reviewer_user_id` (FK → `user`), `review_comment`, `created_at`, `updated_at`.
3. **`lesson_note_edit_signals`** (tenant-scoped, forced Postgres RLS):
   - `id`, `tenant_id`, `lesson_note_id` (FK → `lesson_notes`), `scheme_id` (FK), `teacher_user_id` (FK), `edit_summary` (`jsonb` — length delta, sections modified, no PII), `created_at`.

---

## 4. Files to Create

- `src/server/ai/pii-guard.ts` — `assertNoPiiInPrompt(text)` rejecting Nigerian/E.164 phone numbers and email addresses.
- `src/server/ai/gateway.ts` — Implements `generateLessonNoteFromScheme(...)` calling Gemini API (or deterministic structured fallback in `test`/unconfigured dev), gated by `assertNoPiiInPrompt()`.
- `src/server/db/ai-lessons.ts` — All Drizzle queries inside `withTenant()` for listing confirmed schemes, creating generated `lesson_notes`, saving teacher edits + recording `lesson_note_edit_signals`, submitting for review, and admin approval/revision.
- `src/server/db/seed/index.ts` — Seeds confirmed **JSS1 Basic Science and Mathematics** schemes of work (aligned with `BECE`/`NERDC`/`WAEC` foundation).
- `src/app/api/school/lessons/route.ts` — Teacher/Admin endpoints for generating, editing, submitting, and reviewing lesson notes.
- `src/app/school/[slug]/portal/lessons/page.tsx` — Minimal teacher/admin lesson note workspace.

---

## 5. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit` — PII guard rejects phone numbers/emails in prompts; gateway blocks unconfirmed schemes.
3. `pnpm db:migrate && pnpm test:db` — Prove RLS isolation on `lesson_notes` and `lesson_note_edit_signals`, and verify the full teacher generate → edit (creates signal) → submit → admin approve lifecycle.
4. `pnpm build && pnpm check:bundle`

---

## 6. Questions Before Starting Phase 7
1. **Model provider:** Should `src/server/ai/gateway.ts` target **Gemini** (`GEMINI_API_KEY` env var) with a deterministic local fallback when unset?
2. **After Phase 7:** Ready to add **Monnify** virtual accounts + a **UI/UX styling pass** right after Phase 7 is verified and pushed?
