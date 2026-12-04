# EduFlows Master Manual QA Checklist (Sections 0–10)

> **Reconstruction Note:** No prior manual QA checklist existed anywhere in the repository or git history (`git ls-files` and `git log` confirmed only automated verification commands in `docs/plans/phase-0..7.md`, `monnify.md`, and `ui-ux.md`). This master checklist is **reconstructed directly from the full codebase** (`12` page routes, `24` HTTP handlers across `17` route files, `4` membership roles, `9` SQL migrations `0000`–`0008`) and **updated** with Section 1 QA findings, root-cause diagnoses (`docs/research/qa-section1-and-market-research.md`), and verification cases for **Phases A–E** (`docs/plans/post-rebuild-vertical-plan.md`).

**Tag Legend:**
- **[Baseline]** — Works on current `main` (Phases 0–7) unless noted as a known blocker.
- **[Known Issue Pre-Phase A/B/E]** — Fails or lacks UI on current `main`; documented with exact expected failure vs fix phase.
- **[Post-Phase A]** / **[Post-Phase B]** / **[Post-Phase C]** / **[Post-Phase D]** / **[Post-Phase E]** — Run immediately after implementing that vertical phase.

---

## Section 0 — Pre-Flight, Environment, Migrations, Seed & Services

### 0.1 Environment Variables (`.env`)
- [ ] **[Baseline]** Confirm `.env` exists (copied from `.env.example`) with:
  - `APP_ENV=development` (must **not** be `production` when running `pnpm db:seed`)
  - `NEXT_PUBLIC_ROOT_DOMAIN=eduflows.ng`
  - `BETTER_AUTH_SECRET` (32+ char random string)
  - `SUPERADMIN_API_KEY` (non-empty secret for `x-superadmin-key`)
  - `DATABASE_URL` (app role `app_user`, transaction pooler `6543` in prod or local Postgres URL)
  - `DIRECT_DATABASE_URL` (owner `postgres` role on `5432` for migrations)
  - `BOSS_DATABASE_URL` (Session mode `5432` for `pg-boss` worker)
  - Optional payment/AI keys for full Section 5 & 7 testing: `PAYSTACK_SECRET_KEY`, `MONNIFY_BASE_URL`, `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE`, `GEMINI_API_KEY`
  - **[Post-Phase D]** `HEALTH_CHECK_TOKEN` set for `/api/health/ready`.

### 0.2 Automated Baseline Gate
- [ ] **[Baseline]** Run `pnpm typecheck && pnpm lint && pnpm format:check` -> all pass with 0 errors.
- [ ] **[Baseline]** Run `pnpm test:unit` -> all unit test suites pass.
- [ ] **[Baseline]** Run `pnpm db:migrate` -> migrations `0000` through `0008` (and `0009`–`0011` after Phases B–D) apply cleanly.
- [ ] **[Baseline]** Run `pnpm test:db` -> all 8 RLS/DB isolation suites pass.

### 0.3 Deterministic Seed (`pnpm db:seed`)
- [ ] **[Baseline]** Run `pnpm db:seed`:
  - **Expected:** Succeeds when `APP_ENV !== "production"` and `NODE_ENV !== "production"` (`src/server/db/seed/guard.ts`).
  - **Seeded Tenants (`faker.seed(42)` in `src/server/db/seed/index.ts`):**
    - School A: slug `lagos-academy-nwjb99`, name `<LastName> Royal Academy, Lagos`, tier `free`, status `active`
    - School B: slug `abuja-college-nwjb99`, name `<LastName> Heritage College, Abuja`, tier `free`, status `active`
  - **Seeded Users:**
    - `Demo School Admin`: phone `+2348030000001` (`admin` in both School A and School B)
    - **[Post-Phase A]** Seeded Teacher (`+2348030000002` in School A) & Seeded Parent (`+2348030000003` linked to a seeded student in School A)
  - **Seeded Curriculum Schemes:** 2 confirmed `JSS 1` `First Term` Week 1 schemes (`Basic Science` and `Mathematics`, `BECE` aligned).

### 0.4 Local Servers
- [ ] **[Baseline]** Terminal 1: run `pnpm dev` (starts Next.js on `http://localhost:3000`).
- [ ] **[Baseline]** Terminal 2: run `pnpm worker:start` (starts `pg-boss` worker `src/worker/index.ts` on `BOSS_DATABASE_URL` when testing Section 3 outbox notifications).

---

## Section 1 — Health Check, Landing Page, School Finder, Subdomain Routing, 404 & Phone OTP Auth

### 1.1 Health Endpoints
- [ ] **[Baseline]** Browser / `curl -i http://localhost:3000/api/health`:
  - **Expected:** HTTP `200`, JSON `{"ok":true,"data":{"status":"healthy"}}` (accessible on browser and `*.localhost:3000/api/health`).
- [ ] **[Post-Phase D]** Check response headers on `GET /api/health` -> includes `Cache-Control: no-store` (not CDN-cached).
- [ ] **[Post-Phase D]** `GET /api/health/ready` without `x-health-token` -> HTTP `401`. With valid `x-health-token` -> HTTP `200` `{"ok":true,"data":{"status":"ready","db":"ok"}}`. Confirm zero DB hostnames, stack traces, or versions appear on error (`503`).

### 1.2 Main Landing Page & School Finder (`http://localhost:3000/`)
- [ ] **[Baseline]** Visit `http://localhost:3000/`:
  - Verify `EduFlows` + `Nigeria Pilot` header, Hero (`100-School Pilot Open`), `Open Your School Portal` card, 4 trust strip items (`NDPA 2023 Compliant`, `Built for Low-End Android & 3G`, `Database-Enforced School Isolation`, `Hosted in London (lhr1) for Lagos Speed`), `#features`, `#pricing`, `#pilot`.
- [ ] **[Known Issue Pre-Phase B]** Enter invalid characters `"!!!"` into `SchoolFinder` on desktop (`>= 640px`):
  - Pre-Phase B: `<p role="alert" className="... sm:sr-only">` hides the error visually on desktop.
  - **[Post-Phase B]** Validation error is clearly visible on both mobile and desktop.
- [ ] **[Baseline]** Enter exact seeded slug `lagos-academy-nwjb99` and submit -> navigates to `http://lagos-academy-nwjb99.localhost:3000/login` (or `/` post-Phase B).
- [ ] **[Post-Phase B]** Type school **name** (e.g., `"Royal Academy"`) in `SchoolFinder` -> live dropdown shows matching active schools (slug + name + address snippet only, zero PII); clicking opens the school subdomain.
- [ ] **[Post-Phase C]** Verify updated landing page: `Find School` / `Login` link in top nav, lightweight HTML/CSS feature previews, actionable pricing CTAs (`Start Free`, `Apply for Pro Pilot`, `Contact for Enterprise`) linking to `/pilot?tier=...`, and footer NDPA/support links.

### 1.3 School Subdomain Landing & Branded 404
- [ ] **[Baseline]** Visit `http://lagos-academy-nwjb99.localhost:3000/`:
  - **Expected:** Displays `lagos-academy-nwjb99`'s school name, `Sign in with Phone OTP` (`/login`), and `Apply for Admission` (`/apply`).
- [ ] **[Post-Phase B]** When `school_branding` has logo/motto/address saved, verify they render on `http://lagos-academy-nwjb99.localhost:3000/` (and `"Continue to Portal"` appears if already logged in).
- [ ] **[Known Issue Pre-Phase B vs Post-Phase B]** Visit `http://unknown-school.localhost:3000/` and `http://localhost:3000/does-not-exist`:
  - Pre-Phase B: renders unbranded Next.js default 404.
  - **[Post-Phase B]** Renders branded EduFlows 404 / School Not Found page with inline `SchoolFinder` search and `"Go to EduFlows Home"` CTA.

### 1.4 Phone OTP Authentication & Cookies-Present Regression Check
- [ ] **[Known Issue Pre-Phase A]** On current `main`, visiting `http://lagos-academy-nwjb99.localhost:3000/login` **when browser cookies exist** and submitting `+2348030000001` fails with `POST /api/auth/phone-number/send-otp 403` (`ERROR [Better Auth]: Invalid origin: http://lagos-academy-nwjb99.localhost:3000`).
- [ ] **[Post-Phase A]** Pre-seed a cookie on `localhost` / `lagos-academy-nwjb99.localhost` (e.g., via DevTools `document.cookie="qa_cookie=1; path=/"`), open `http://lagos-academy-nwjb99.localhost:3000/login`, and submit **`+2348030000001`**:
  - **Expected:** `POST /api/auth/phone-number/send-otp` returns `200 OK`; Next.js server terminal prints `[DEV OTP] To +2348030000001: <6-digit-code>`.
- [ ] **[Post-Phase A — Local Phone Normalization]** Log out, then submit **`08030000001`** (without `+234`) on `/login`:
  - **Expected:** Terminal prints `[DEV OTP] To +2348030000001: <6-digit-code>`; after verifying OTP, redirects to `/portal` as **`Demo School Admin`** (`admin` role, **not** a duplicate user with zero memberships).
- [ ] **[Baseline / Post-Phase A]** **Wrong OTP & Rate Limit:**
  - Enter wrong 6-digit code `000000` -> displays clear inline error (e.g., invalid OTP) and stays on verification step.
  - Trigger `Send OTP` 6 times within 15 minutes for the same phone -> 6th attempt returns `429` (`RATE_LIMITED`) from `rate_limits`.
- [ ] **[Post-Phase A]** **Sign-Out:** Click `Sign out` in `PortalShell` -> clears session and returns to `/login`; visiting `/portal` redirects back to `/login`.
- [ ] **[Post-Phase A]** **Multi-Role Login Verification (Same `/login` Form):**
  - Log in as **Teacher** (`08030000002` or created in Section 2) -> `/portal` shows 5 nav items (`Home`, `Attend`, `Results`, `Lessons`, `Notices`).
  - Log in as **Parent** (`08030000003` or created in Section 2/6) -> `/portal` shows 4 nav items (`Home`, `Results`, `Fees`, `Notices`).

---

## Section 2 — Admin Roster Setup & Bulk CSV Import

> *Requires authenticated `admin` session on `http://lagos-academy-nwjb99.localhost:3000/portal/roster`.*

- [ ] **[Baseline]** Open `Roster` (`/portal/roster`) -> verify 4 summary cards (`Classes`, `Staff`, `Students`, `Guardians`).
- [ ] **[Baseline]** Under **Academic Structure & Staff Setup**:
  1. Select `Academic Session` -> enter `2026/2027` -> click `Save` -> `"Academic record saved."`
  2. Select `Term` -> pick `2026/2027` and `First Term` -> click `Save`.
  3. Select `Class & Arm` -> Class `JSS 1`, Arm `A` -> click `Save`.
  4. Select `Subject` -> Code `MTH101`, Name `Mathematics` -> click `Save`. (Repeat for `BSC101` / `Basic Science`.)
  5. Select `Teacher / Staff (auto-creates login)` -> Staff No `STF-001`, Full Name `Mrs. Adebayo`, Phone `08031112233` -> click `Save`.
     - **Expected:** Banner `"Staff profile saved & teacher portal login enabled."`; `Staff` summary increments; `08031112233` can now log in at `/login` with `teacher` role.
- [ ] **[Baseline]** **Bulk CSV Import (`CsvUploadForm`):**
  - Prepare a valid CSV with columns `admission_no,first_name,last_name,class_name,arm_name,gender,guardian_name,guardian_phone,relationship` (e.g., 5–10 rows, plus a 1,500-row performance file for pilot scale verification).
  - Upload via `Import Roster CSV` -> `"Imported X students and Y guardian links."`; `Students` and `Guardians` counts update; guardian phone can now log in at `/login` as `parent`.
- [ ] **[Baseline]** **Idempotent Re-Upload:** Re-upload the same CSV with an updated student `first_name` for an existing `admission_no` -> student is updated in place without duplicate rows.
- [ ] **[Baseline]** **Validation & Limits:** Upload CSV with an invalid phone (e.g. `12345`) or missing `admission_no` -> returns `400` row-level error and writes **0** partial rows. Upload > `2,000` rows (or > `2 MB`) -> rejected cleanly.
- [ ] **[Baseline]** **RBAC Check:** Teacher or Parent navigating directly to `/portal/roster` is redirected/blocked.

---

## Section 3 — Daily Attendance, Offline Queue, Announcements & Outbox Worker

> *Requires `admin` or `teacher` session on `/portal/attendance` and `pnpm worker:start` running in Terminal 2.*

- [ ] **[Baseline]** Open `Attend` (`/portal/attendance`) -> select Class Arm `JSS 1 A` and today's date.
- [ ] **[Baseline]** **Online Attendance + Absent Alert Outbox:**
  - Mark 1 student `absent` and 1 `present`, ensure `Send SMS/WhatsApp alert to parents of absent students` is checked, click submit.
  - **Expected:** Attendance saves; `outbox_events` receives 1 `attendance.absent_alert` row; `worker:start` terminal logs processing/dispatch (`[DEV]` SMS/WhatsApp stub) and marks row `dispatched`.
- [ ] **[Baseline]** **Offline Queue & Auto-Sync (`localStorage`):**
  - Open Browser DevTools -> Network -> toggle **Offline** (or disconnect network).
  - Mark attendance for `JSS 1 A` and submit -> UI queues payload in `localStorage` (`eduflows_attendance_queue`) and `AttendanceSyncStatus` displays pending count (`1 queued`).
  - Toggle Network back to **Online** -> `online` event triggers automatic flush (`AttendanceSyncStatus` syncs and clears pending queue).
- [ ] **[Baseline]** **Idempotency Retry:** Re-submit the same date / `clientMutationId` -> attendance updates without creating duplicate `attendance_records` or duplicate `outbox_events`.
- [ ] **[Baseline]** **Announcements (`/portal/announcements`):**
  - As `admin`, create announcement (`Title`, `Body`, Audience `all` or `parents`) -> appears in list immediately; readable by `teacher` and `parent` roles; `teacher`/`parent` cannot see `New Announcement` form (`POST` returns `403`).

---

## Section 4 — Results, Grading, School Branding & Report Card Printing

> *Requires `admin` / `teacher` / `parent` sessions on `/portal/results`.*

- [ ] **[Baseline]** **Score Entry (`admin` or `teacher`):**
  - On `/portal/results`, under `Enter Subject Score`, select `First Term`, `Mathematics`, and a student in `JSS 1 A`.
  - Enter invalid split (`CA: 50`, `Exam: 60`) -> rejected with `400` validation error (`caMax = 40`, `examMax = 60`).
  - Enter valid scores (`CA: 32`, `Exam: 52`) -> click `Save Score` -> `"Score saved."` (`Total: 84`, WAEC `A1`).
- [ ] **[Baseline]** **Unpublished Privacy Check:**
  - Before publishing, sign in as `parent` -> open `/portal/results`, select `First Term` + child, click `View Report` -> shows `"No report card selected"` (unpublished draft results hidden).
- [ ] **[Baseline]** **Publish Results (`admin` only):**
  - Verify `teacher` does **not** see `Publish Class Results` (and `POST /api/school/results/publish` returns `403` for `teacher`).
  - As `admin`, select `First Term` and `JSS 1 A` -> click `Publish Results` -> `"Term results published for parents and students."`
- [ ] **[Baseline]** **Report Card Print (`@media print`):**
  - Click `View Report`, verify `Published` badge, subject rows, `Total`, `Average`, and `Position: 1 of X`.
  - Open Print Preview (`Print` button / `Ctrl+P`) -> sidebar, bottom mobile nav, and `ReportCardPicker` (`print:hidden`) are hidden; clean printable card displays.
- [ ] **[Known Issue Pre-Phase E vs Post-Phase E — Parent Result Scoping]:**
  - Pre-Phase E: Parent dropdown lists all school students (`listRosterOptions`), not filtered by `guardian_links`.
  - **[Post-Phase E]** Parent dropdown lists **only** that parent's linked child(ren); attempting `?studentId=<other-student-uuid>` returns `"No report card selected"`.
- [ ] **[Baseline API / Post-Phase E UI — School Branding & SVG Rejection]:**
  - Test `POST /api/school/results/branding` (via Admin Branding UI in Phase E, or `curl` with admin cookie pre-Phase E):
    - Upload an `.svg` file / `data:image/svg+xml,...` -> rejected with `400 INVALID_IMAGE` (magic-byte check).
    - Upload valid `PNG`/`JPEG`/`WebP` `<= 512 kB` logo & stamp + `motto` + `address` -> saved and rendered with explicit `width`/`height` on report cards (`CLS <= 0.1`).

---

## Section 5 — Fees, Invoices, Manual Payments, Monnify Virtual Accounts & Paystack Webhooks

> *Requires `admin` and `parent` sessions on `/portal/fees`.*

- [ ] **[Baseline]** **Fee Structure & Invoice Generation (`admin`):**
  - Open `Fees` (`/portal/fees`) -> verify 4 KPI cards (`Invoices`, `Expected`, `Collected`, `Outstanding Arrears`).
  - Under `1. Add Fee Item`, select `First Term`, `JSS 1`, title `Tuition`, amount `45000` (NGN) -> click `Add Fee Structure`.
  - Under `2. Generate Class Invoices`, select `First Term`, `JSS 1` -> click `Generate Invoices` -> KPI `Invoices` and `Expected` (`₦45,000.00` per student) increment accurately (integer kobo math, zero floating-point drift).
- [ ] **[Baseline]** **Manual Offline Payment & Partial/Paid Transitions (`admin`):**
  - Copy a student invoice UUID from DB or parent view; under `Record Offline Bank Transfer / Cash Payment`, enter `20000` NGN, Channel `Bank Transfer`, Ref `TRF-001` -> `"Payment recorded (invoice status: partial)."`
  - Re-submit identical Ref `TRF-001` -> `"Duplicate reference ignored (already recorded)."` (`paidKobo` does **not** double-count).
  - Submit remaining `25000` NGN with Ref `TRF-002` -> `"Payment recorded (invoice status: paid)."` Verify `audit_logs` contains `fees.payment_recorded` entries.
- [ ] **[Baseline]** **Parent Fees View (`parent`):**
  - Sign in as Parent A -> open `/portal/fees` -> sees **only** linked child(ren)'s invoices (`paid`/`partial`/`unpaid` badges) and Monnify virtual bank account card if reserved. Another parent with no linked children sees `"No linked student invoices"`.
- [ ] **[Known Issue Pre-Phase E vs Post-Phase E — Virtual Account Sibling IDOR (`GET /api/school/fees/virtual-account`)]:**
  - Pre-Phase E: `GET /api/school/fees/virtual-account?studentId=<other-student-uuid>` does not verify `guardian_links` ownership for `parent`/`student` callers.
  - **[Post-Phase E]** Signed in as Parent A (or Student), call `GET /api/school/fees/virtual-account?studentId=<other-student-uuid>` for an unlinked student -> returns HTTP `403` (`FORBIDDEN`); calling with a linked child's `studentId` returns HTTP `200` (and `admin` retains school-wide lookup).
- [ ] **[Baseline API / Post-Phase E UI — Monnify & Paystack]:**
  - **[Post-Phase E]** Admin clicks `Reserve Virtual Account` on `/portal/fees` -> calls `POST /api/school/fees/virtual-account` and surfaces bank name + NUBAN to Parent A.
  - **[Post-Phase E]** Parent clicks `Pay Online with Paystack` on an unpaid invoice -> initiates checkout.
  - **Webhook Signature & Idempotency (`curl` / test payload):**
    - `POST /api/webhooks/paystack` with bad `x-paystack-signature` -> `401 INVALID_SIGNATURE`. With valid HMAC-SHA512 signature for `charge.success` (twice with same `reference`) -> first credits invoice, second is idempotent no-op.
    - `POST /api/webhooks/monnify` with bad `monnify-signature` -> `401 INVALID_SIGNATURE`. With valid HMAC-SHA512 signature for `SUCCESSFUL_TRANSACTION` (twice with same `transactionReference`) -> credits invoice once only.

---

## Section 6 — Public Admissions & Applicant-to-Student Enrollment

- [ ] **[Baseline]** **Public Application Without Login (`/apply`):**
  - Open an incognito window (logged out) at `http://lagos-academy-nwjb99.localhost:3000/apply`.
  - Fill Student First Name `Chidi`, Last Name `Okafor`, Gender `Male`, Target Class `JSS 1`, Parent Name `Mrs. Okafor`, Parent Phone `08099988877`, Relationship `Mother` -> click `Submit Application`.
  - **Expected:** `"Application submitted to ... The school will contact you."`
- [ ] **[Baseline]** **Admissions Rate Limit (`10 / hour`):**
  - Submit 11 applications rapidly for the same tenant + phone -> 11th returns `429` (`RATE_LIMITED`).
- [ ] **[Baseline]** **Admin Review & Enrollment (`/portal/admissions`):**
  - Sign in as `admin` -> open `Intake` (`/portal/admissions`) -> locate `Chidi Okafor` (`pending` badge).
  - Click `Admit` -> status updates to `admitted`.
  - Click `Enroll Student` -> generates sequential admission number, sets status `enrolled`, creates `students` + `guardian_links` + `memberships` (`role: "parent"` for `+2348099988877`), and logs `admissions.enrolled` in `audit_logs`.
  - **Double-Enroll Guard:** Verify `Enroll Student` button disappears (and direct `PATCH /api/school/admissions` `action: "enroll"` on already-enrolled applicant fails cleanly).
  - Sign in as `+2348099988877` at `/login` -> parent portal immediately active.

---

## Section 7 — AI Lesson Notes & PII Guard

> *Requires `admin` or `teacher` session on `/portal/lessons`.*

- [ ] **[Baseline]** Open `Lessons` (`/portal/lessons`) -> verify subtitle reports `2 confirmed JSS 1 schemes of work (BECE/NERDC aligned)`.
- [ ] **[Baseline]** **PII Guard Rejection:**
  - In `Pedagogical guidance`, enter `"Include Chidi 08031234567 or parent@example.com"` -> click `Generate Lesson Note` -> rejected with `400` PII error; zero outbound AI request made.
- [ ] **[Baseline]** **Generate -> Edit -> Submit -> Review Lifecycle:**
  - As `teacher`, select `Week 1: Basic Science`, enter clean guidance `"Include local Lagos water examples"`, click `Generate Lesson Note` -> creates `draft` note (uses Gemini if `GEMINI_API_KEY` set, or deterministic curriculum fallback if unset).
  - Click `Submit for Review` -> status changes to `submitted` and logs `lesson_note_edit_signals` without PII.
  - **RBAC Check:** Verify `teacher` does **not** see `Approve` / `Request Revision` buttons (and `POST /api/school/lessons` `kind: "review"` returns `403` for `teacher`).
  - Sign in as `admin` -> open `/portal/lessons` -> click `Request Revision` -> status becomes `revision_requested` with review note; teacher re-submits -> admin clicks `Approve` -> status becomes `approved`.

---

## Section 8 — Pilot Onboarding, Superadmin Provisioning & Subscription Gating (`[Post-Phase C/D]`)

- [ ] **[Post-Phase C]** **Pilot Application (`/pilot`):**
  - From `http://localhost:3000/`, click `Apply for Pro Pilot` -> opens `/pilot?tier=pro`.
  - Enter school name `"Emerald Crest Academy"` -> live slug preview auto-generates clean slug `emerald-crest-academy` (no random hash).
  - Enter existing slug `lagos-academy-nwjb99` -> collision helper warns and offers clean suggestions (`lagos-academy-nwjb99-lagos`, etc.).
  - Submit valid pilot form (`08055551234`) -> persisted in `pilot_applications` (`status: "pending"`).
- [ ] **[Post-Phase C]** **Superadmin Review & Provisioning (`/admin`):**
  - Open `http://localhost:3000/admin` -> unauthenticated access blocked; enter `SUPERADMIN_API_KEY`.
  - Locate `"Emerald Crest Academy"`, click `Approve & Provision School` -> creates tenant + admin user; new school immediately appears in `SchoolFinder` name search and `08055551234` logs in at `http://emerald-crest-academy.localhost:3000/login`.
- [ ] **[Post-Phase D]** **Subscription / Plan Gating Verification:**
  - On a `free` tier school:
    - CSV import exceeding `150` total active students returns `PLAN_LIMIT_EXCEEDED`.
    - Attendance with absent SMS toggle checked saves attendance but queues **0** `attendance.absent_alert` outbox events.
    - Calling `POST /api/school/lessons` or `POST /api/school/fees` returns `403 FEATURE_LOCKED`.
  - Upgrade school to `pro` (or active Pilot Pro trial) -> 160-student CSV import, SMS outbox alerts, results, fees, and AI lessons succeed; downgrading keeps existing historical report cards/ledgers **readable** while gating new writes after grace expiry.

---

## Section 9 — Cross-Tenant RLS Isolation, Role Authorization & Security Regressions

- [ ] **[Baseline]** **Cross-Tenant Isolation (School A vs School B):**
  - Log in as an admin of School A (`lagos-academy-nwjb99`), create students/invoices/announcements/lesson notes.
  - Log in on School B (`abuja-college-nwjb99`) -> School B sees **0** records from School A across `/portal/roster`, `/portal/attendance`, `/portal/results`, `/portal/fees`, `/portal/admissions`, `/portal/lessons`, `/portal/announcements`.
  - Attempt cross-tenant ID injection (e.g., passing School A `invoiceId` or `studentId` into School B's `/api/school/fees` or `/portal/results`) -> fails closed (`404`/no rows via RLS `withTenant`).
- [ ] **[Post-Phase E]** **Intra-Tenant Role & Guardian-Link Authorization (No Parent/Student IDOR):**
  - Signed in as Parent A in School A, attempt `GET /api/school/fees/virtual-account?studentId=<unlinked-student-uuid>` -> returns HTTP `403` (`FORBIDDEN`).
  - Signed in as Parent A in School A, navigate to `/portal/results?studentId=<unlinked-student-uuid>` -> returns `"No report card selected"` (never leaks another child's published report card).
- [ ] **[Baseline]** **Host Header Spoofing & Cookie Isolation:**
  - Authenticate on `http://lagos-academy-nwjb99.localhost:3000` only -> inspect browser DevTools Cookies -> confirm session cookie has **no** wildcard `Domain` attribute (host-only).
  - Switch host to `http://abuja-college-nwjb99.localhost:3000/portal` with a user who has membership **only** in School A -> `requireTenantSession` denies access and redirects to `/login`.
- [ ] **[Baseline]** **Suspended Tenant Denial:**
  - Set `tenants.status = 'suspended'` for a test tenant in SQL -> visiting `{slug}.localhost:3000/` or `/login` or `/api/school/*` returns `404`.
- [ ] **[Post-Phase A]** **Untrusted Origin Protection:**
  - `curl -X POST http://lagos-academy-nwjb99.localhost:3000/api/auth/phone-number/send-otp -H "Origin: https://evil.com" -H "Cookie: test=1" -H "Content-Type: application/json" -d '{"phoneNumber":"+2348030000001"}'` -> HTTP `403` (`INVALID_ORIGIN`).

---

## Section 10 — Mobile UX (`375px`), Low-Bandwidth 3G, Accessibility, Print & Performance

- [ ] **[Baseline]** **Viewport `375x812` (Android Mobile) Layout Check:**
  - Inspect `/`, `/school/[slug]`, `/login`, `/apply`, `/portal` and all sub-pages at `375px` width -> **0** horizontal overflow (`scrollWidth <= innerWidth`).
- [ ] **[Baseline]** **Mobile Bottom Tab Bar (`src/components/portal/portal-shell.tsx`):**
  - Admin mobile view shows `Home`, `Roster`, `Fees`, `Results`, `More` (tapping `More` toggles `Attend`, `Intake`, `Lessons`, `Notices`).
  - Teacher shows 5 tabs (`Home`, `Attend`, `Results`, `Lessons`, `Notices`); Parent shows 4 tabs (`Home`, `Results`, `Fees`, `Notices`).
  - All tabs show visible 1-word text labels and are hidden on `/login`, `/apply`, and in `@media print`.
- [ ] **[Baseline]** **Touch Targets & Form Ergonomics:**
  - Primary buttons/inputs meet `min-h-[48px]` with `>= 8px` spacing; inputs use `16px+` (`text-base`) font size (no iOS zoom), `type="tel"` on phone fields, `inputMode="numeric"` on OTP/scores, and visible `:focus-visible` rings on keyboard `Tab`.
- [ ] **[Baseline]** **Slow 3G Throttling & Bundle Budget:**
  - Throttle DevTools Network to **Slow 3G** -> verify `loading.tsx` skeletons render immediately during navigation instead of blank white screens.
  - Run `pnpm build && pnpm check:bundle` -> passes `< 200 kB` gzipped client JS budget.
