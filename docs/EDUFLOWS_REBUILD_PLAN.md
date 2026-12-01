# EduFlows Rebuild Plan

> Place this file at `docs/EDUFLOWS_REBUILD_PLAN.md` in the repository.

## Principles
- **Pilot-first:** Build only what the 100-school AFED pilot (~1,500 students/school) needs. No speculative feature flags or unused modules.
- **One phase at a time:** Each phase has a clear scope and exit criteria. Do not scaffold tables, routes, or UI for later phases.
- **Verify isolation at every step:** Every phase that adds tenant data must include cross-tenant isolation tests.

---

## Phase 0 — Foundations
**Goal:** Establish a clean, verified modular-monolith skeleton with database-enforced tenant isolation boundaries.

**In Scope:**
- Next.js + TypeScript (`strict`) scaffold and folder map (`src/server/db/`, `ai/`, `admin/`).
- Two Postgres roles: migration/owner role and restricted app role (cannot bypass RLS).
- `withTenant()` transaction helper skeleton (`SET LOCAL app.tenant_id`).
- Lint rules: no raw DB client imports outside `src/server/db/`; no AI SDK imports outside `ai/gateway.ts`.
- CI pipeline: typecheck, lint, format check, unit tests, DB tests against throwaway Postgres, and production build with a bundle-size limit.
- Deterministic seed script (fixed random seed, Nigerian-locale fake data, production-abort guard, and a two-school isolation test helper).
- Vercel deployment config pinned to `lhr1` (matching London Supabase Postgres).

**Exit Criteria:**
- CI passes end-to-end on an empty/skeleton app.
- Automated test proves the app DB role cannot read across tenants when RLS is active.

---

## Phase 1 — Tenancy & Identity
**Goal:** Multi-tenant subdomain routing, school provisioning, and secure multi-school authentication.

**In Scope:**
- `tenants` table and school provisioning (superadmin/admin), pricing tier metadata (`free`, `pro`, `enterprise`).
- Wildcard subdomain routing (`{slug}.<domain>`) in Next.js middleware + basic school public landing page.
- User identity (phone number + OTP login, optional email) separate from school memberships and roles (`admin`, `teacher`, `student`, `parent`).
- Host-only, revocable session cookies; `Host` header selects portal context only, never grants access.
- Fail-closed rate limiting (Postgres-backed or in-memory/edge guard that fails closed).
- Consistent API response/error envelope.

**Exit Criteria:**
- A user can log in via phone OTP on `{school-a}.<domain>` and `{school-b}.<domain>` with separate host-only sessions and distinct roles.
- Unauthenticated or cross-tenant requests fail closed.

---

## Phase 2 — Roster
**Goal:** Core academic structure and people management for a school.

**In Scope:**
- Academic sessions and terms (with active term tracking).
- Classes, arms, and subjects.
- Staff/teacher profiles, student profiles, and **guardian links** (single parent model—no `parentId` on students).
- Bulk CSV/spreadsheet import for students, guardians, and staff (essential for onboarding ~1,500 students per pilot school).

**Exit Criteria:**
- A school admin can set up a session/term, classes, and bulk-import 1,500 students + guardian links without timeouts on `lhr1`.
- Isolation tests confirm School A cannot view or modify School B's roster.

---

## Phase 3 — Daily Ops
**Goal:** Daily attendance and reliable parent communication on weak mobile networks.

**In Scope:**
- Student attendance marking optimized for low-end Android and weak/intermittent networks (small payloads, offline-tolerant queue + idempotency keys).
- Transactional outbox table + `pg-boss` background worker setup.
- SMS and WhatsApp parent notifications (e.g., absence alerts) with retry, dead-letter/failure logging, and no silent cron failures.
- Basic school announcements/notices.

**Exit Criteria:**
- Attendance works smoothly on throttled mobile connections and deduplicates retries cleanly.
- Notification jobs survive transient provider failures and surface errors visibly.

---

## Phase 4 — Results
**Goal:** Assessment entry, Nigerian grading/positioning, and authentic school-branded report cards.

**In Scope:**
- Configurable CA (Continuous Assessment) and exam score entry, offline-tolerant for teachers.
- Term result computation (totals, averages, grades, class/subject positions, teacher/principal remarks).
- Dynamic report card generation using each tenant's own name, logo, stamp, and signature (never hardcoded).
- Parent and student portals to view/download term results.

**Exit Criteria:**
- Teachers can enter scores and admins can publish term results for a class.
- Report cards render dynamically per tenant with zero hardcoded school details.

---

## Phase 5 — Fees
**Goal:** Termly fee billing, Paystack payments, and reconciliation.

**In Scope:**
- Fee structures per term/class/tier and student fee invoices.
- Paystack payment initiation and webhook handling with signature verification + idempotent outbox processing.
- Manual/offline bank transfer or cash recording by school bursar/admin.
- Receipts, payment history, and arrears summary for parents and admins.

**Exit Criteria:**
- Duplicate Paystack webhooks do not double-credit an invoice.
- Parents can pay online or view verified receipts; admins see accurate termly collection and arrears.

---

## Phase 6 — Admissions
**Goal:** Public admissions intake on each school's subdomain.

**In Scope:**
- Public application form on `{slug}.<domain>` (mobile-friendly, minimal bundle).
- Optional application fee integration (reusing Phase 5 Paystack flow if enabled by school).
- Admin review workflow (pending, shortlisted, admitted, rejected).
- One-click conversion of an admitted applicant into a Phase 2 student + guardian link.

**Exit Criteria:**
- Prospective parents can submit an application on a school's subdomain without an existing account.
- Admitted applicants convert cleanly into the school's active roster without duplicate records.

---

## Phase 7 — AI Layer
**Goal:** Curriculum-grounded lesson note generation for teachers with zero student PII exposure.

**In Scope:**
- Superadmin-seeded, confirmed schemes of work for Nigerian state and national curricula (aligned with WAEC, NECO, JAMB, BECE).
- Initial slice: **JSS1 Basic Science and Mathematics**.
- AI gateway (`ai/gateway.ts`) enforcing strict prompt sanitization (no student PII).
- Teacher workflow: generate lesson note draft → edit → submit to school admin for review.
- Capture teacher edits as structured improvement signals for future prompt/curriculum refinement.

**Exit Criteria:**
- Teachers can generate, edit, and submit JSS1 Basic Science & Math lesson notes grounded in confirmed schemes of work.
- Automated checks verify no student PII can enter AI gateway calls.

---

## Explicitly Deferred (Do Not Build for Pilot)
- Transport/bus tracking, hostel/boarding management, library, inventory, biometric hardware integrations, and custom report builders. Only revisit after the 100-school pilot is stable.
