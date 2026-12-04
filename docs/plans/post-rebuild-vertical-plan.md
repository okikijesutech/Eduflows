# EduFlows Post-Rebuild Vertical Implementation Plan (Phases A–E)

> Cross-references:
> - Research & root-cause analysis: `docs/research/qa-section1-and-market-research.md`
> - Baseline Phases 0–7 roadmap: `docs/EDUFLOWS_REBUILD_PLAN.md`
> - Full verification steps: `docs/plans/manual-qa-checklist.md`

This plan sequences every post-rebuild bug fix, security gap, UX enhancement, and onboarding workflow discovered during Section 1 QA into **five end-to-end testable vertical phases (Phases A–E)**. Each phase unlocks specific sections of `docs/plans/manual-qa-checklist.md` so you can implement, verify automatically, and manually test one vertical slice at a time without breaking the `< 200 kB` bundle budget or RLS isolation invariants.

---

## Phase Overview & QA Unlock Map

| Phase | Vertical Slice | Depends On | QA Checklist Sections Unlocked |
|---|---|---|---|
| **Phase A** | Tenant Auth 403 Fix, Phone Normalization, Login Error UX, Portal Sign-Out & Multi-Role QA Seed | Baseline Phases 0–7 | Unblocks **Section 1** login & **Sections 2–9** browser QA across `admin`, `teacher`, and `parent` roles |
| **Phase B** | Clean Slugs & Reserved Subdomain Guard, School Name Search, `SchoolFinder` Fix, Branded School Landing & Branded 404 | Phase A | Completes **Section 1** (school search, clean slugs, branded school landing, branded 404) |
| **Phase C** | Marketing Landing Redesign, Join Pilot Application Flow (`/pilot`) & Superadmin Console (`/admin`) | Phase B | Unlocks **Section 8** (Pilot application, collision suggestions, 1-click school provisioning) |
| **Phase D** | Health Endpoint Hardening (`/api/health` + `/api/health/ready`) & Two-Layer Subscription Gating | Phase C | Completes **Section 1** (`/api/health` & `/api/health/ready`) + **Section 8** (quotas & tier gating) |
| **Phase E** | Portal Privacy & Completeness (`/portal/results` guardian scoping, Branding Settings UI, Monnify reserve UI & Paystack checkout) | Phase A (independent of C/D) | Completes **Section 4** (parent result scoping + UI branding) & **Section 5** (UI Monnify/Paystack) |

---

## Phase A — Tenant Auth 403 Fix, Phone Normalization, Login Error UX, Portal Sign-Out & Multi-Role QA Seed

### Objective & QA Unblock Value
Fixes the blocking `403 INVALID_ORIGIN` error on `POST /api/auth/phone-number/send-otp` when logging into tenant subdomains (`http://lagos-academy-nwjb99.localhost:3000/login`), eliminates the duplicate-user bug caused by unnormalized `0803...` inputs, surfaces Better Auth error messages in `LoginForm`, adds a working Sign-Out button to `PortalShell`, and optionally seeds non-production `teacher` and `parent` accounts so all roles can be QA-tested immediately.

### Dependencies
- Baseline Phases 0–7 already present in repository (`src/server/auth/index.ts`, `src/app/api/auth/[...all]/route.ts`, `src/server/tenancy/subdomain.ts`, `src/components/portal/portal-shell.tsx`).

### Scope
1. **Database / Migration:** None.
2. **Server / API:**
   - **`src/server/auth/index.ts`:**
     - Add `trustedOrigins` as a dynamic callback `async (request) => { ... }` that explicitly guards `if (!request) return [apexOrigin]` (per `better-auth@1.7.29` `context/helpers.mjs:139`), inspects `Origin` (falling back to `Referer` per `origin-check.mjs:100`, and parsing the first entry of any comma-separated `x-forwarded-host` safely), and allows:
       - Apex origin (`https://${rootDomain}` in prod; `http://localhost:${port}` / `http://127.0.0.1:${port}` in non-production).
       - Tenant origins where `extractTenantSlug(url.host, rootDomain)` returns a valid non-reserved slug and protocol matches (`https:` in prod, `http:` in dev). Do **not** use a naive `*` wildcard (`https://*.eduflows.ng`) because Better Auth's `wildcardMatch` spans dots (`a.b.eduflows.ng`) and would trust reserved subdomains.
     - Enable `advanced: { trustedProxyHeaders: true, defaultCookieAttributes: { ... } }` and **omit `baseURL`** (and leave `BETTER_AUTH_URL` unset in multi-tenant deployments): per `better-auth@1.7.29` `context/helpers.mjs:65-71`, `baseURL.allowedHosts` auto-injects wildcards into `trustedOrigins` (re-introducing the `wildcardMatch` flaw), and per `utils/url.mjs:70-74`, `BETTER_AUTH_URL` short-circuits `getBaseURL()` before reading `x-forwarded-host`. Omitting both lets `trustedProxyHeaders: true` resolve Vercel's `x-forwarded-host` / `x-forwarded-proto` accurately per tenant subdomain.
   - **`src/app/api/auth/[...all]/route.ts`:**
     - For both `/phone-number/send-otp` and `/phone-number/verify`, parse JSON body and normalize `phoneNumber` with `normalizePhoneNumber()` (`src/server/auth/phone.ts`) before passing a reconstructed `Request` (preserving headers/cookies) to `toNextJsHandler(getAuth()).POST(...)`, returning `400` (`INVALID_PHONE`) cleanly if normalization throws.
   - **`src/server/db/seed/index.ts`:**
     - Keep deterministic `SEED_VALUE = 42` and `assertNotProduction()`.
     - Add one seeded teacher (`+2348030000002`, `role: "teacher"` in `lagos-academy-nwjb99`, `staff_profiles` row) and one seeded student + guardian link (`+2348030000003`, `role: "parent"` in `lagos-academy-nwjb99`, `students` + `guardian_links` row) alongside existing `Demo School Admin` (`+2348030000001`). *(Verify existing tests in `tests/db/` still pass with the extra seeded rows).*
   - **`.env.example`:**
     - Document explicitly that `BETTER_AUTH_URL` must remain **unset** for multi-tenant subdomain deployments (so `trustedProxyHeaders: true` resolves `x-forwarded-host` per school), and document `NEXT_PUBLIC_ROOT_DOMAIN` / dynamic `trustedOrigins` behavior.
3. **UI:**
   - **`src/app/school/[slug]/login/login-form.tsx`:**
     - Fix error parsing on both `send-otp` and `verify` responses: `body?.message ?? body?.error?.message ?? "Failed to send OTP."`.
     - Trim and hint Nigerian phone format cleanly while keeping `type="tel"` and `16px+` input styling.
   - **`src/components/portal/portal-shell.tsx` & `src/components/portal/sign-out-button.tsx`:**
     - Add a lightweight `"Sign out"` button (`min-h-[40px]` desktop / accessible mobile action) calling `POST /api/auth/sign-out` and navigating to `/login`.

### Exact Files to Create / Modify
- Modify: `src/server/auth/index.ts`
- Modify: `src/app/api/auth/[...all]/route.ts`
- Modify: `src/app/school/[slug]/login/login-form.tsx`
- Modify: `src/components/portal/portal-shell.tsx`
- Create: `src/components/portal/sign-out-button.tsx`
- Modify: `src/server/db/seed/index.ts`
- Modify: `.env.example`
- Create/Update tests: `tests/unit/auth-origin.test.ts`, update `tests/unit/phone.test.ts` if needed.

### Automated Checks
- `pnpm typecheck`
- `pnpm lint`
- `pnpm format:check`
- `pnpm test:unit` (verify dynamic `trustedOrigins` helper accepts `http://lagos-academy-nwjb99.localhost:3000`, `https://lagosacademy.eduflows.ng`, rejects `https://evil.com`, `https://a.b.eduflows.ng`, `https://admin.eduflows.ng`)
- `pnpm db:seed && pnpm test:db`
- `pnpm build && pnpm check:bundle`

### Concrete Manual Verification Steps
1. Open `http://lagos-academy-nwjb99.localhost:3000/login` in a browser **that already holds cookies** on `localhost`.
2. Enter `08030000001` (local format, not `+234...`), click `Send OTP`.
   - **Expected:** `POST /api/auth/phone-number/send-otp` returns `200`; server terminal logs `[DEV OTP] To +2348030000001: <6-digit-code>`; no `Invalid origin` 403 error.
3. Enter the 6-digit code -> redirects to `/portal` showing `Demo School Admin` / `admin` role and **all 8** nav links.
4. Click `Sign out` -> session is revoked and user returns to `/login`.
5. Repeat login with seeded teacher (`08030000002`) -> lands on `/portal` with **5** nav links (`Home`, `Attend`, `Results`, `Lessons`, `Notices`).
6. Repeat login with seeded parent (`08030000003`) -> lands on `/portal` with **4** nav links (`Home`, `Results`, `Fees`, `Notices`).
7. Negative check via `curl`: `POST http://lagos-academy-nwjb99.localhost:3000/api/auth/phone-number/send-otp` with `-H "Origin: https://evil.com" -H "Cookie: test=1"` returns `403` (`INVALID_ORIGIN`).

---

## Phase B — Clean Slugs & Reserved Subdomain Guard, School Name Search, `SchoolFinder` Fix, Branded School Landing & Branded 404

### Objective & QA Unblock Value
Removes the false impression that production schools need `-nwjb99` random hashes, prevents provisioning unusable reserved slugs (`admin`, `www`, `app`, `api`), lets parents/teachers find their school by **name** instead of memorizing slugs, fixes the `sm:sr-only` validation error bug in `SchoolFinder`, surfaces school branding (`logo`, `motto`, `address`) on `{slug}.domain/`, and replaces Next.js's generic 404 with a branded EduFlows / School-Not-Found rescue experience.

### Dependencies
- Phase A recommended (so clicking into a found school's `/login` works end-to-end, though Phase B routes can also be tested independently).

### Scope
1. **Database / Migration:**
   - Optional migration `0009_slug_case_insensitive_index.sql` (or verify lowercase normalization + `CREATE UNIQUE INDEX IF NOT EXISTS tenants_slug_lower_idx ON tenants (LOWER(slug))`).
   - Optionally add `school_slug_redirects` (`old_slug` PK, `tenant_id`, `expires_at`) if supporting slug renames immediately, or defer renames to post-pilot while enforcing reserved-word + clean-slug generation now.
2. **Server / API:**
   - **`src/server/tenancy/subdomain.ts`:**
     - Expand `RESERVED_SUBDOMAINS` (`www`, `app`, `api`, `admin`, `auth`, `login`, `signup`, `pilot`, `dashboard`, `settings`, `help`, `support`, `status`, `mail`, `static`, `assets`, `localhost`, `staging`, `test`).
     - Export `isReservedSubdomain(slug)` and `slugifySchoolName(name)` + `suggestAvailableSlugs(baseSlug, cityOrState?)`.
   - **`src/server/admin/tenants.ts`:**
     - Update `provisionSchoolSchema` to enforce `.refine((s) => !isReservedSubdomain(s), "This subdomain is reserved.")`.
   - **`src/server/db/tenancy.ts`:**
     - Add `searchActiveTenants(query: string, limit = 8)`: queries active `tenants` (`status = 'active'`) with case-insensitive `ILIKE` on `name` or `slug`, left-joining public `school_branding.address` only (zero PII, zero `tier`, zero student counts).
   - **`src/app/api/schools/search/route.ts`:**
     - `GET /api/schools/search?q=...`: validates `q.trim().length >= 2`, wraps in fail-closed `consumeRateLimit` (`30 req / min / IP`), returns `{ ok: true, data: { schools: [{ slug, name, address }] } }`.
3. **UI:**
   - **`src/app/school-finder.tsx`:**
     - Upgrade into a debounced (`250ms`) name-or-slug search combobox calling `GET /api/schools/search?q=...`, listing clickable matching schools (`King's College — Ikeja, Lagos` -> navigates to `{slug}.localhost:3000/` or `https://{slug}.{rootDomain}/`).
     - Still allow pressing Enter on a valid exact slug if desired.
     - Remove `sm:sr-only` on the `<p role="alert">` error message (line 45) so validation errors are visible on desktop & mobile.
     - Update placeholder from `"e.g. lagos-academy-nwjb99"` to `"Search by school name or code (e.g. Lagos Academy)"`.
   - **`src/app/school/[slug]/page.tsx`:**
     - Query public `school_branding` (`motto`, `address`, `logoDataUrl` — never `stampDataUrl`) and check non-redirecting `requireTenantSession(tenant.id)`.
     - Render school logo (`width={56} height={56}`), name, motto, address, `"Continue to Portal"` CTA if signed in (else `"Sign in with Phone OTP"` + `"Apply for Admission"`), and `"Powered by EduFlows"` link back to apex.
   - **`src/app/not-found.tsx` & `src/app/school/[slug]/not-found.tsx`:**
     - Branded EduFlows header, calm non-technical copy (*"We couldn't find that school portal."* / *"This page isn't available."*), embedded `<SchoolFinder />` rescue search, `"Back to EduFlows Home"` button, and `"Join Pilot"` / support link.

### Exact Files to Create / Modify
- Modify: `src/server/tenancy/subdomain.ts`
- Modify: `src/server/admin/tenants.ts`
- Modify: `src/server/db/tenancy.ts`
- Create: `src/app/api/schools/search/route.ts`
- Modify: `src/app/school-finder.tsx`
- Modify: `src/app/school/[slug]/page.tsx`
- Create: `src/app/not-found.tsx`
- Create: `src/app/school/[slug]/not-found.tsx`
- Optional Migration: `src/server/db/migrations/0009_slug_case_insensitive_index.sql` (update `src/server/db/migrations/meta/` if Drizzle tracks journal, or keep clean SQL migration matching `src/server/db/migrate.ts`).
- Create/Update tests: `tests/unit/subdomain.test.ts`, `tests/unit/slug-generator.test.ts`, `tests/db/tenancy-search.test.ts`.

### Automated Checks
- `pnpm typecheck && pnpm lint && pnpm format:check`
- `pnpm test:unit && pnpm db:migrate && pnpm test:db`
- `pnpm build && pnpm check:bundle`

### Concrete Manual Verification Steps
1. On `http://localhost:3000/`, type `"Royal Academy"` (by **name**, not slug) in `SchoolFinder` -> dropdown displays the seeded school name & slug without exposing any phone/admin PII; clicking it opens `http://lagos-academy-nwjb99.localhost:3000/`.
2. Type invalid characters (`"!!!"`) on desktop (`> 640px`) -> error message is **visibly displayed** (no longer hidden by `sm:sr-only`).
3. Visit `http://nonexistent-school.localhost:3000/` and `http://localhost:3000/does-not-exist` -> branded EduFlows 404 renders with inline `SchoolFinder` search and Home link.
4. Visit `http://lagos-academy-nwjb99.localhost:3000/` when signed in -> shows school branding (once configured) and `"Continue to Portal"` CTA; when signed out -> shows `"Sign in with Phone OTP"` and `"Apply for Admission"`.
5. Call `POST /api/admin/tenants` with `{ "slug": "admin", ... }` -> rejected with `400` validation error (`reserved subdomain`).

---

## Phase C — Marketing Landing Page Redesign, Join Pilot Application Flow & Superadmin Console

### Objective & QA Unblock Value
Replaces the `mailto:hello@eduflows.ng` dead-end with a structured, mobile-first **Pilot Application Flow** (`/pilot` + `POST /api/pilot` + `pilot_applications` table), equips the platform operator with a **Superadmin Review & One-Click Provisioning Console** (`/admin`), and upgrades the main landing page (`src/app/page.tsx`) using verified regional/global EdTech conversion patterns while staying within `< 200 kB` JS and `LCP <= 2.5s`.

### Dependencies
- Phase B (uses `slugifySchoolName`, `suggestAvailableSlugs`, `isReservedSubdomain`, and upgraded `SchoolFinder`).

### Scope
1. **Database / Migration (`0010_pilot_applications.sql`):**
   - Create global table `pilot_applications` (not tenant-scoped, restricted from `anon`/`authenticated`, accessible to app server/superadmin operations):
     - `id` (`uuid` PK), `school_name` (`text` NOT NULL), `city_state` (`text` NOT NULL), `desired_slug` (`text` NOT NULL), `estimated_students` (`integer` NOT NULL), `requested_tier` (`text` `'free' | 'pro' | 'enterprise'`), `contact_name` (`text` NOT NULL), `contact_phone` (`text` NOT NULL), `contact_email` (`text` nullable), `status` (`text` `'pending' | 'approved' | 'rejected' | 'provisioned'`), `provisioned_tenant_id` (`uuid` nullable FK -> `tenants.id`), `review_note` (`text` nullable), `created_at`, `updated_at`.
2. **Server / API:**
   - **`src/app/api/pilot/route.ts`:**
     - `POST /api/pilot`: Public endpoint guarded by fail-closed `consumeRateLimit` (`5 requests / hour / phone or IP`), Zod validation, Nigerian phone normalization, and `isReservedSubdomain` check. Checks if `desired_slug` is already taken in `tenants`; if taken, returns `409` with clean collision suggestions (e.g., `kingscollege-lagos`, `kingscollege-2`) so the form updates smoothly, or saves `pilot_applications` (`status: "pending"`) and returns `{ ok: true, data: { applicationId, status: "pending" } }`.
     - `GET /api/pilot/slug-check?slug=...`: Debounced availability check returning `{ available, normalizedSlug, suggestions[] }` (rate-limited).
   - **`src/server/admin/superadmin-auth.ts` & `src/app/api/admin/pilot/route.ts`:**
     - Protect `/admin` and `/api/admin/pilot` with timing-safe `SUPERADMIN_API_KEY` (via `x-superadmin-key` header or an `HttpOnly`, `SameSite=Lax` signed superadmin session cookie verified server-side).
     - `GET /api/admin/pilot`: Lists `pilot_applications`.
     - `POST /api/admin/pilot`: `action: "provision"` | `"reject"` — on `"provision"`, validates/updates slug, refactors `createTenantWithAdmin` (`src/server/db/tenancy.ts:69`, which currently opens its own `db.transaction()` on `getMigrationConnection()`) to accept an optional `tx` parameter (or wraps tenant provisioning + `pilot_applications` status/`provisioned_tenant_id` update inside a unified transaction helper), grants pilot Pro status if approved for pilot, updates `pilot_applications.status = "provisioned"` + `provisioned_tenant_id`, and returns the new school URL (`https://{slug}.{rootDomain}/login`).
3. **UI:**
   - **`src/app/page.tsx` Redesign:**
     - Top nav: `Features`, `Pricing`, `Find School` (`#find-school`), `Join Pilot` (`/pilot`).
     - Hero: Sharp proprietor/teacher/parent value prop + role clarity strip + upgraded `SchoolFinder`.
     - `#features`: Lightweight HTML/CSS product preview snippets (Attendance `Offline -> Synced`, WAEC `A1 / B2`, Monnify `Paid`, AI `BECE JSS 1`) with zero heavy image downloads.
     - `#pricing`: Actionable CTAs (`Start Free` -> `/pilot?tier=free`, `Apply for Pro Pilot` -> `/pilot?tier=pro`, `Contact for Enterprise` -> `/pilot?tier=enterprise`).
     - `#pilot` banner + trustworthy footer (`hello@eduflows.ng`, NDPA 2023 notice, Privacy/DPA summary anchor, `Find School`).
   - **`src/app/pilot/page.tsx` & `src/app/pilot/pilot-form.tsx`:**
     - Clean mobile-first form (`16px+` inputs, `min-h-[48px]` buttons): School Name (auto-populates clean `desiredSlug` preview), City/State, live slug availability & collision suggestion chips, Estimated Student Count, Requested Tier (pre-filled from `?tier=`), Contact Name, Phone (`type="tel"`), Optional Email.
   - **`src/app/admin/page.tsx` & `src/app/admin/admin-console.tsx`:**
     - Minimal server-gated superadmin portal at `http://localhost:3000/admin` (note: `"admin"` is already in `RESERVED_SUBDOMAINS`, so apex `/admin` never collides with tenant subdomains) to unlock with `SUPERADMIN_API_KEY`, review `pilot_applications`, edit slug/tier if needed, and click **Approve & Provision School** or **Reject**.

### Exact Files to Create / Modify
- Create: `src/server/db/migrations/0010_pilot_applications.sql`
- Modify: `src/server/db/schema.ts` (add `pilotApplications`)
- Modify: `src/server/db/tenancy.ts`, `src/server/admin/tenants.ts` (accept optional `tx` in `createTenantWithAdmin` / unified provisioning transaction helper)
- Create: `src/server/db/pilot.ts`
- Create: `src/server/admin/superadmin-auth.ts`
- Create: `src/app/api/pilot/route.ts`
- Create: `src/app/api/pilot/slug-check/route.ts`
- Create: `src/app/api/admin/pilot/route.ts`
- Modify: `src/app/page.tsx`
- Create: `src/app/pilot/page.tsx`
- Create: `src/app/pilot/pilot-form.tsx`
- Create: `src/app/admin/page.tsx`
- Create: `src/app/admin/admin-console.tsx`
- Create tests: `tests/unit/pilot-validation.test.ts`, `tests/db/pilot-provisioning.test.ts`.

### Automated Checks
- `pnpm typecheck && pnpm lint && pnpm format:check`
- `pnpm test:unit && pnpm db:migrate && pnpm test:db`
- `pnpm build && pnpm check:bundle` (confirm `< 200 kB` gzipped budget on `/` and `/pilot`)

### Concrete Manual Verification Steps
1. On `http://localhost:3000/`, click `Apply for Pro Pilot` -> navigates to `/pilot?tier=pro` with `Pro` pre-selected.
2. Type `"Royal Gate Academy"` -> clean slug `royal-gate-academy` auto-populates without any random hash; type `"lagos-academy-nwjb99"` -> collision indicator offers clean alternatives (e.g., `lagos-academy-nwjb99-lagos`, `lagos-academy-nwjb99-2`).
3. Submit a valid pilot application with phone `08055551234` -> receives confirmation with application reference.
4. Open `http://localhost:3000/admin`, authenticate with `SUPERADMIN_API_KEY`, inspect the pending application, and click **Approve & Provision School**.
   - **Expected:** Tenant is created cleanly with its chosen clean slug (`royal-gate-academy`), appears in `SchoolFinder` name search, and proprietor `08055551234` can log in via OTP on `http://royal-gate-academy.localhost:3000/login` as `admin`.

---

## Phase D — Health Endpoint Hardening & Two-Layer Subscription / Plan Feature Gating

### Objective & QA Unblock Value
Hardens `GET /api/health` against CDN caching, adds a token-protected deep readiness probe (`GET /api/health/ready`), and turns the cosmetic `tenants.tier` badge into real, Google-inspired two-layer server-enforced plan entitlements (student quotas, SMS alert gating, module gating, and grace-period handling).

### Dependencies
- Phase C (so provisioned pilot schools can hold explicit `tier`, `trialEndsAt`, and `graceEndsAt` states).

### Scope
1. **Database / Migration (`0011_tenant_subscription_windows.sql`):**
   - Add nullable columns to `tenants`: `trial_ends_at` (`timestamptz`), `grace_ends_at` (`timestamptz`), `student_quota_override` (`integer` nullable), and optional `enabled_modules` (`jsonb` nullable for Layer 2 admin/campus overrides).
2. **Server / API:**
   - **`src/app/api/health/route.ts`:** Add `export const dynamic = "force-dynamic"` and `Cache-Control: no-store` header; keep public shallow `{ ok: true, data: { status: "healthy" } }`.
   - **`src/app/api/health/ready/route.ts`:** Protected by `HEALTH_CHECK_TOKEN` (`x-health-token` timing-safe check; returns `401` if missing/invalid or unset). Runs `SELECT 1` against Postgres and checks required env vars; returns `200` `{ ok: true, data: { status: "ready", db: "ok" } }` or generic `503` `{ ok: false, error: { code: "NOT_READY", message: "Service dependencies unavailable." } }` (logging detailed error server-side only).
   - **`src/server/billing/entitlements.ts`:**
     - Pure function `resolveTenantEntitlements(tenant, now)`:
       - `free`: `maxStudents: 150`, `smsAlerts: false`, `resultsWrite: false`, `feesWrite: false`, `aiLessons: false`.
       - `pro` (or active `trialEndsAt > now` / `graceEndsAt > now`): `maxStudents: 1500`, `smsAlerts: true`, `resultsWrite: true`, `feesWrite: true`, `aiLessons: true`.
       - `enterprise`: `maxStudents: null`, all modules `true`.
     - Enforce **Layer 1 (Plan Entitlement)** + **Layer 2 (Tenant Module Toggle)** on:
       - `bulkUpsertStudentsAndGuardians` & `convertApplicantToStudent` (student count quota check before insert; throws `PlanLimitError` -> HTTP `402` / `403` `PLAN_LIMIT_EXCEEDED`).
       - `markClassAttendanceBatch` (only queues `attendance.absent_alert` outbox events if `entitlements.smsAlerts === true`).
       - `POST /api/school/results/scores`, `POST /api/school/results/publish`, `POST /api/school/fees`, `POST /api/school/fees/virtual-account`, `POST /api/school/lessons` (return `403` `FEATURE_LOCKED` on `free` tier).
       - **Read-preserving downgrade behavior:** `GET` / viewing existing published report cards and existing fee ledgers remains readable after downgrade/grace expiry (`write` actions gated, historical school records never hidden/lost).
3. **UI:**
   - **`src/app/school/[slug]/portal/page.tsx` & module pages:**
     - Display clear plan badge (`Free Plan`, `Pro Pilot (X days left)`, `Grace Period`, `Enterprise`) and upgrade prompt banners on gated modules (never relying on UI hiding alone).
   - **`.env.example`:** Document `HEALTH_CHECK_TOKEN`.

### Exact Files to Create / Modify
- Modify: `src/app/api/health/route.ts`
- Create: `src/app/api/health/ready/route.ts`
- Create: `src/server/db/migrations/0011_tenant_subscription_windows.sql`
- Modify: `src/server/db/schema.ts`, `src/server/db/tenancy.ts`
- Create: `src/server/billing/entitlements.ts`
- Modify: `src/server/db/roster.ts`, `src/server/db/admissions.ts`, `src/server/db/daily-ops.ts`
- Modify: `src/app/api/school/roster/import/route.ts`, `src/app/api/school/admissions/route.ts`, `src/app/api/school/results/scores/route.ts`, `src/app/api/school/results/publish/route.ts`, `src/app/api/school/fees/route.ts`, `src/app/api/school/fees/virtual-account/route.ts`, `src/app/api/school/lessons/route.ts`
- Modify: `src/app/school/[slug]/portal/page.tsx` (and lock banners on gated sub-pages)
- Modify: `.env.example`
- Create tests: `tests/unit/entitlements.test.ts`, `tests/unit/health-ready.test.ts`, `tests/db/plan-gating.test.ts`.

### Automated Checks
- `pnpm typecheck && pnpm lint && pnpm format:check`
- `pnpm test:unit && pnpm db:migrate && pnpm test:db`
- `pnpm build && pnpm check:bundle`

### Concrete Manual Verification Steps
1. `GET http://localhost:3000/api/health` -> returns `200` with `Cache-Control: no-store` and `{ ok: true, data: { status: "healthy" } }`.
2. `GET http://localhost:3000/api/health/ready` without `x-health-token` -> `401`; with valid `x-health-token` -> `200` `{ ok: true, data: { status: "ready", db: "ok" } }`.
3. Provision or set a school to `free` tier:
   - Import 160 students via CSV -> blocked cleanly at the 150-student quota (`PLAN_LIMIT_EXCEEDED`).
   - Mark student absent with SMS toggle checked -> attendance saves, zero `attendance.absent_alert` outbox events queued.
   - Attempt `POST /api/school/lessons` -> returns `403` `FEATURE_LOCKED`.
4. Upgrade school to `pro` (or active Pilot Pro trial) -> 160-student CSV import, absence SMS outbox queueing, fees, results, and AI lessons all succeed.

---

## Phase E — Portal Privacy & Completeness Fixes (`/portal/results` & Virtual Account Scoping, Branding Settings UI, Monnify Reserve UI & Paystack Checkout)

### Objective & QA Unblock Value
Resolves the remaining portal completeness and privacy gaps found during code inspection so every backend API has a complete UI workflow and both `/portal/results` and `GET /api/school/fees/virtual-account` enforce strict guardian-link/student isolation matching `/portal/fees`.

### Dependencies
- Phase A (multi-role login & sign-out working). Can be implemented independently of Phases C and D (or after Phase D if gating checks are already in place).

### Scope
1. **Database / Migration:** None (all required tables—`guardian_links`, `school_branding`, `student_virtual_accounts`, `student_invoices`—already exist in `0002`–`0008`).
2. **Server / API:**
   - **`src/server/db/roster.ts` / `src/server/db/results.ts`:**
     - Add `listLinkedStudentsForUser(tenantId, userId)` (joining `guardian_links` by `guardianUserId` or matching student user if applicable) so `parent` and `student` roles never receive the full school student roster in `/portal/results`.
     - Enforce ownership check inside `getStudentReportCard` (or pass `allowedStudentIds` / `viewerUserId` + `viewerRole`) so a parent/student requesting another child's `studentId` via URL query string receives `null` (not another child's grades).
   - **`src/app/api/school/fees/virtual-account/route.ts`:**
     - Fix the sibling IDOR in `GET /api/school/fees/virtual-account?studentId=...`: when `session.role === "parent"` or `session.role === "student"`, strictly verify `studentId` against `guardian_links` (or student ownership) before calling `getStudentVirtualAccount(tenant.id, studentId)`, returning HTTP `403` (`FORBIDDEN`) for unlinked students (`admin` retains school-wide access).
   - **`src/app/api/school/fees/paystack/route.ts` (if initiating Paystack checkout from portal):**
     - `POST /api/school/fees/paystack`: Admin/Parent initializes a Paystack transaction for an unpaid/partial `student_invoices` row (`metadata: { tenantId, invoiceId }`), calling Paystack `transaction/initialize` using `PAYSTACK_SECRET_KEY` and returning `authorization_url` for redirect.
3. **UI:**
   - **`src/app/school/[slug]/portal/results/page.tsx`:**
     - When `session.role === "parent" || session.role === "student"`, populate `ReportCardPicker` strictly with `listLinkedStudentsForUser(tenant.id, session.userId)` and enforce linkage before calling `getStudentReportCard`.
     - Add an admin-only `"School Branding & Grading Settings"` section (or `BrandingSettingsForm` client component) wired to `GET/POST /api/school/results/branding` so admins can upload PNG/JPEG/WebP logo & stamp (client-side size check <= 512 kB + server magic-byte validation), set school motto/address, and pick WAEC (`waec`) vs A–F (`af`) scale + CA/Exam split directly in the UI.
   - **`src/app/school/[slug]/portal/fees/page.tsx` & `fees-actions.tsx`:**
     - Add an admin action to **Reserve Monnify Virtual Account** for a student (`POST /api/school/fees/virtual-account`) instead of API-only invocation.
     - Add a parent `"Pay Online with Paystack"` button on unpaid/partial invoices when `PAYSTACK_SECRET_KEY` is configured.

### Exact Files to Create / Modify
- Modify: `src/server/db/results.ts`, `src/server/db/roster.ts`
- Modify: `src/app/api/school/fees/virtual-account/route.ts`
- Modify: `src/app/school/[slug]/portal/results/page.tsx`
- Create: `src/app/school/[slug]/portal/results/branding-form.tsx`
- Modify: `src/app/school/[slug]/portal/fees/page.tsx`, `src/app/school/[slug]/portal/fees/fees-actions.tsx`
- Create: `src/app/api/school/fees/paystack/route.ts` (and helper in `src/server/fees/paystack.ts`)
- Create tests: `tests/db/results-guardian-isolation.test.ts`, `tests/db/virtual-account-guardian-isolation.test.ts`, `tests/unit/paystack-init.test.ts`.

### Automated Checks
- `pnpm typecheck && pnpm lint && pnpm format:check`
- `pnpm test:unit && pnpm test:db`
- `pnpm build && pnpm check:bundle`

### Concrete Manual Verification Steps
1. Sign in as Parent A (`08030000003`) -> open `/portal/results`:
   - **Expected:** Dropdown lists **only** Parent A's linked child(ren). Manually changing `?studentId=<other-student-uuid>` in the URL returns `"No report card selected"` (never displays another child's report card).
2. Still signed in as Parent A (`08030000003`), call `GET /api/school/fees/virtual-account?studentId=<other-student-uuid>` vs `?studentId=<linked-child-uuid>`:
   - **Expected:** Unlinked student returns HTTP `403` (`FORBIDDEN`); linked child returns HTTP `200`.
3. Sign in as Admin -> open `/portal/results`, upload a PNG logo + stamp, set motto & address, save -> reload `/portal/results` and visit `http://{slug}.localhost:3000/` -> logo, motto, and address render on both report cards (and public school landing page from Phase B); uploading an `.svg` file is rejected with `INVALID_IMAGE`.
4. On `/portal/fees` as Admin -> click **Reserve Virtual Account** for a student -> Parent A refreshes `/portal/fees` and sees the dedicated Monnify bank account number.
5. On `/portal/fees` as Parent A -> click **Pay Online with Paystack** on an unpaid invoice (in test mode) -> completes checkout or webhook simulation and updates invoice to `paid` without double-crediting on duplicate webhook delivery.
