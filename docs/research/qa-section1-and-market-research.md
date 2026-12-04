# Section 1 QA Investigation, Auth 403 Diagnosis & Competitor Research

> Companion documents:
> - Vertical implementation plan: `docs/plans/post-rebuild-vertical-plan.md`
> - Updated manual QA checklist: `docs/plans/manual-qa-checklist.md`
> - Prior architecture context: `docs/PROJECT_CONTEXT.md`, `docs/research/phase-0-1.md`, `docs/research/ui-ux.md`

---

## Part 1 — R1: Codebase-Grounded Product & Technical Answers

### 1. Health Endpoint (`GET /api/health`)

#### Current Codebase Behavior
- **Handler (`src/app/api/health/route.ts:1-5`):** *(Fact, Confidence: High — verified directly in `src/app/api/health/route.ts`)*
  `GET /api/health` is an unauthenticated Next.js App Router handler that returns HTTP `200` with JSON `{ ok: true, data: { status: "healthy" } }`.
- **Routing & Middleware (`src/proxy.ts:25`):** *(Fact, Confidence: High — verified in `src/proxy.ts`)*
  `src/proxy.ts` exports `matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"]`, so all `/api/*` paths bypass tenant subdomain rewriting. As a result, `GET /api/health` responds on both apex (`http://localhost:3000/api/health`) and any tenant host (`http://lagos-academy-nwjb99.localhost:3000/api/health`).
- **Missing Checks & Caching Directives:** *(Fact, Confidence: High — verified in `src/app/api/health/route.ts`)*
  The handler executes **no** authentication, **no** PostgreSQL query (`SELECT 1`), **no** `pg-boss` worker check (no Redis exists in the stack per `docs/PROJECT_CONTEXT.md:35`), and **no** environment variable validation. It also does not explicitly set `export const dynamic = "force-dynamic"` or `Cache-Control: no-store`.

#### Industry Standards & Best Practices
- **IETF `draft-inadarei-api-health-check`:** *(Fact, Confidence: High — [IETF Datatracker](https://datatracker.ietf.org/doc/draft-inadarei-api-health-check/))*
  Defines the de facto `application/health+json` convention with a mandatory `status` (`pass`/`warn`/`fail`, or aliases `ok`/`up`/`error`/`down`), optional `version`/`releaseId`/`checks`, and `2xx–3xx` for healthy vs `4xx–5xx` (typically `503`) for failure.
- **Kubernetes Liveness vs. Readiness Probe Separation:** *(Fact, Confidence: High — [Kubernetes Pod Lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/), [Kubernetes Probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/))*
  Separates **Liveness** (checks only whether the web process responds; must **never** call external databases because a brief DB blip would fail all pods simultaneously and trigger cascading restarts) from **Readiness** (verifies downstream dependencies before routing traffic).
- **OWASP API Security Top 10 (API8:2023 – Security Misconfiguration):** *(Fact, Confidence: High — `owasp.org` API8:2023 & Vercel/Next.js guidance)*
  Exposing database hostnames, migration/library versions, or stack traces on an unauthenticated endpoint leaks reconnaissance data. Failing deep checks must return a generic `503` externally while logging error details server-side only.
- **Next.js / Vercel CDN Caching Pitfall:** *(Fact, Confidence: High — Vercel / Next.js health-check guidance via `nurbak.com` / `vercel.com`)*
  Without `export const dynamic = "force-dynamic"` and `Cache-Control: no-store`, Edge/CDN layers can cache a stale `200 OK` while the backend is degraded.

#### Recommendation & Where/How to Expose It
*(Opinion, Confidence: High)*
1. **Keep `GET /api/health` publicly accessible (browser, curl, UptimeRobot/Better Stack) as a strictly shallow liveness probe:**
   - Keep the response minimal (`{ ok: true, data: { status: "healthy" } }`), perform zero DB queries (preventing DB DoS amplification from public polling), and add `export const dynamic = "force-dynamic"` + `Cache-Control: no-store`.
2. **Add a protected `GET /api/health/ready` endpoint for deep readiness checks:**
   - Guard with a shared `HEALTH_CHECK_TOKEN` header (`x-health-token`, compared timing-safely) or internal allowlist, returning `401` when unauthorized.
   - Verify Postgres connectivity (`SELECT 1` with short timeout) and required critical env keys (`DATABASE_URL`, `BETTER_AUTH_SECRET`) without exposing raw connection strings, versions, or SQL error text (`200` if ready, generic `503` if degraded).

---

### 2. School-Specific Landing Pages

#### Current Codebase Behavior
- **Subdomain Rewrite (`src/proxy.ts:4-26`, `src/server/tenancy/subdomain.ts:8-35`):** *(Fact, Confidence: High)*
  When a visitor opens `https://{slug}.eduflows.ng/` (or `http://{slug}.localhost:3000/` in local dev), `extractTenantSlug(host, rootDomain)` strips the port, verifies a single-level subdomain not in `RESERVED_SUBDOMAINS`, and internally rewrites `/` to `/school/{slug}`.
- **Current School Landing Page (`src/app/school/[slug]/page.tsx:6-38`):** *(Fact, Confidence: High)*
  Fetches only `findActiveTenantBySlug(slug)` (`id`, `slug`, `name`, `tier`, `status`) and renders a generic `max-w-xl` card showing `"School Portal"`, `{tenant.name}`, a static subtitle, and two links: `Sign in with Phone OTP` (`/login`) and `Apply for Admission` (`/apply`).
- **Missing School Branding & Session Awareness:** *(Fact, Confidence: High — verified in `src/app/school/[slug]/page.tsx` and `src/server/db/schema.ts:381-396`)*
  Although `school_branding` exists in `src/server/db/schema.ts` (storing `motto`, `address`, `logoDataUrl`, `stampDataUrl`, `gradingScale`, etc.), `src/app/school/[slug]/page.tsx` never queries `school_branding`. Furthermore, it never checks `getAuth().api.getSession()` to offer a `"Continue to Portal"` CTA for already-signed-in staff/parents.

#### Enhancement Plan
*(Opinion, Confidence: High)*
- Every active school already gets an isolated subdomain landing page at `https://{slug}.{rootDomain}/`. Enhance `src/app/school/[slug]/page.tsx` (in Phase B) to:
  1. Load public-safe fields from `school_branding` (`motto`, `address`, `logoDataUrl`) via `withTenant(tenant.id, ...)`—never exposing `stampDataUrl` (report-card official seal) or any student/staff PII on a public page.
  2. Render the school's logo (`width={56} height={56}` for `CLS <= 0.1`), name, motto, and street address.
  3. Check `requireTenantSession(tenant.id)` (non-redirecting): if signed in as an active member, show `"Continue to Portal"` (`/portal`); otherwise show `"Sign in with Phone OTP"` (`/login`) and `"Apply for Admission"` (`/apply`), plus a subtle `"Powered by EduFlows"` link back to the root domain.

---

### 3. School Slugs & Name Collisions

#### Origin of `lagos-academy-nwjb99`
- **Deterministic Dev Seed (`src/server/db/seed/index.ts:8,27,30-39`):** *(Fact, Confidence: High)*
  The `-nwjb99` suffix is **not** a production requirement. It comes strictly from the deterministic dev seed script (`SEED_VALUE = 42`, `faker.seed(42)`), which generates `const suffix = faker.string.alphanumeric(6).toLowerCase()` (`"nwjb99"`) and sets:
  - School A: `slug: "lagos-academy-nwjb99"`, `name: "${faker.person.lastName()} Royal Academy, Lagos"`
  - School B: `slug: "abuja-college-nwjb99"`, `name: "${faker.person.lastName()} Heritage College, Abuja"`
  `src/app/school-finder.tsx:35` then copies `"e.g. lagos-academy-nwjb99"` into its input placeholder.
- **Schema & Validation Rules (`src/server/db/schema.ts:34`, `src/server/admin/tenants.ts:6-10`, `src/server/tenancy/subdomain.ts:1,30-35`, `src/server/db/tenancy.ts:70-78`):** *(Fact, Confidence: High)*
  - `tenants.slug` only requires `UNIQUE` and valid DNS label syntax. Neither Postgres nor `createTenantWithAdmin` requires a random suffix.
  - **Bug/Mismatch Found:** `provisionSchoolSchema` in `src/server/admin/tenants.ts:6-10` uses `/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/` (min 3 chars) and **does not reject `RESERVED_SUBDOMAINS`** (`www`, `app`, `api`, `admin`), whereas `extractTenantSlug` in `src/server/tenancy/subdomain.ts:1,30` blocks those four words. An admin could provision `"admin"` in Postgres and then find it unreachable via subdomain routing.
  - On collision, `createTenantWithAdmin` throws `Error("School slug '<slug>' is already taken.")` and `POST /api/admin/tenants` returns HTTP `409`. There is no name-to-slug generator or collision disambiguation helper yet.

#### Industry Best Practices & Recommended Policy
- **Clean Slugs First, Disambiguate Only on Collision:** *(Fact, Confidence: High — verified across Slack, Notion, Linear, Teachable, Canvas, Schoology, EDVES, EduTAMS)*
  Leading SaaS and EdTech platforms give the first school a clean, memorable subdomain (`lagosacademy.eduflows.ng` or `kingscollege.eduflows.ng`). Random hashes or location suffixes are applied **only when a collision occurs**.
- **Collision & Lifecycle Safeguards:** *(Fact, Confidence: High — verified via `vercel.com`, `slack.com`, `shortcut.com`, `secureideas.com`, `threatdefence.com`)*
  1. Normalize inputs early (lowercase, trim, collapse spaces/punctuation to single hyphens, strip leading/trailing hyphens).
  2. Enforce a **case-insensitive `UNIQUE` constraint** (`LOWER(slug)`) and an expanded **reserved-subdomain blocklist** (`www`, `app`, `api`, `admin`, `auth`, `login`, `signup`, `pilot`, `dashboard`, `settings`, `help`, `support`, `status`, `mail`, `static`, `assets`, `localhost`, `staging`, `test`).
  3. On name collision (e.g., two `"King's College"` schools): suggest semantic disambiguators first (city/state or branch, e.g., `kingscollege-lagos`, `kingscollege-ikeja`), then numeric (`kingscollege-2`) or short alphanumeric fallback (`kingscollege-4x`) if needed.
  4. **Rename / Deletion Protection:** If a school ever renames or closes, retain `old_slug -> new_slug` `301/308` redirects or place abandoned slugs in a **quarantine/cooldown** window so third parties cannot re-register an old school URL for phishing.

---

### 4. Pricing / Subscription Gating

#### Current Codebase State
- **Zero Feature or Quota Gating Exists Today:** *(Fact, Confidence: High — verified across `src/app/page.tsx:28-65`, `src/server/db/schema.ts:36`, `src/app/school/[slug]/portal/page.tsx:67`, `src/server/db/roster.ts`, `src/server/db/daily-ops.ts`)*
  - `src/app/page.tsx:28-65,160-187` advertises three tiers: **Free** (`₦0`, up to 150 students), **Pro** (`₦25,000/term`, up to 1,500 students, SMS/WhatsApp absence alerts, WAEC report cards & fees, AI lesson notes), and **Enterprise** (`Custom`, unlimited students & campuses).
  - `tenants.tier` (`"free" | "pro" | "enterprise"`, default `"free"`) is stored in Postgres and displayed purely as a `<Badge tone="slate">{tenant.tier} plan</Badge>` on `/portal` (`src/app/school/[slug]/portal/page.tsx:67`).
  - **Every advertised limit is currently unenforced:**
    - `parseStudentRosterCsv` (`src/server/roster/csv.ts:5`) and `bulkUpsertStudentsAndGuardians` (`src/server/db/roster.ts:213-320`) permit up to `MAX_CSV_ROWS = 2000` regardless of `free` tier's 150-student cap.
    - `markClassAttendanceBatch` (`src/server/db/daily-ops.ts:70-111`) queues `attendance.absent_alert` SMS/WhatsApp outbox jobs even for `free` tenants.
    - `/portal/results`, `/portal/fees`, `/portal/lessons`, and their `/api/school/*` handlers never inspect `tenant.tier`.

#### How Google Implements Subscription / Edition Gating
Verified from Google Workspace Admin Help (`https://support.google.com/a/`) and the Enterprise License Manager API (`developers.google.com/workspace/admin/licensing`): *(Fact, Confidence: High)*
1. **Editions & SKU Architecture:**
   - Google separates commercial plans into discrete **Product IDs + SKU IDs**: e.g., **Education Fundamentals** (free baseline SKU `1010070001`, plus zero-cost `Gmail Only` `1010070004` and `Archived User` `1010340007`), **Education Standard** (`1010310005`–`1010310007`), **Teaching and Learning Upgrade** (per-educator add-on SKU `1010370001`), and **Education Plus** (`1010310008`).
   - Paid Education editions (Standard / Plus) enforce a domain-wide coverage rule: every active Fundamentals user must hold a paid license (inactive users must be archived or moved to `Gmail Only`), whereas Teaching and Learning Upgrade can be assigned per seat.
2. **Two-Layer Control — Entitlements vs. Admin Service Toggles:**
   - **Layer 1 (Edition/SKU Entitlement):** Determines what capabilities the tenant has paid for (`Billing > License settings`, automatic vs manual/CSV assignment).
   - **Layer 2 (OU & Access Group Toggles):** In `admin.google.com` (`Apps > Google Workspace > Service status`), school IT admins toggle entitled services `ON`/`OFF` per **Organizational Unit (OU)** (`Inherit` vs `Override`) or cross-OU **Access Groups**.
3. **Downgrades & 30-Day Grace Period:**
   - Flexible monthly plans adjust immediately; **Annual / Fixed-term plans** schedule downgrades for **contract renewal** rather than mid-term.
   - During single-license Education renewal transitions, Google applies a **30-day grace period** with admin reminders (30 days and 1 day before expiry), keeping core services running uninterrupted; if unresolved after 30 days, premium features revert to `OFF` or suspend. On storage-reducing downgrades, accounts over the lower quota are blocked from uploading or sending until usage drops.

#### Recommended Gating Architecture for EduFlows
*(Opinion, Confidence: High)*
Mirror Google's two-layer model cleanly without over-engineering for the 100-school pilot:
1. **Layer 1 — Declarative Plan Entitlements (`src/server/billing/entitlements.ts`):** Map `tenants.tier` (`free` | `pro` | `enterprise`) plus optional `trialEndsAt` / `graceEndsAt` timestamps to explicit capabilities:
   - `free`: `maxStudents: 150`, `smsAlerts: false`, `results: false` (or view-only), `fees: false`, `aiLessons: false`.
   - `pro` (and active Pilot Pro trial): `maxStudents: 1500`, `smsAlerts: true`, `results: true`, `fees: true`, `aiLessons: true`.
   - `enterprise`: `maxStudents: null` (unlimited), all modules `true`.
2. **Layer 2 — Server-Side Enforcement + Read-Preserving Grace:**
   - Enforce quotas in `bulkUpsertStudentsAndGuardians` and `convertApplicantToStudent` (count existing active students + new additions before insert; return HTTP `402` or `403` `PLAN_LIMIT_EXCEEDED` with upgrade guidance).
   - Enforce module gates in `markClassAttendanceBatch` (skip/reject SMS alert outbox queueing on `free`), `/api/school/results/*`, `/api/school/fees/*`, and `/api/school/lessons`—never relying on UI hiding alone.
   - On downgrade/trial expiry: honor a **14–30 day grace window** (`graceEndsAt`), and even after grace expiry keep **historical records readable** (never delete student rosters, published report cards, or fee ledgers) while blocking **new writes/generations** above the plan limit.

---

### 5. School Login Roles

#### Verified Membership & Auth Model
- **Global Identity + Tenant-Scoped Roles (`src/server/db/schema.ts:15,46-69,101-116`, `migrations/0001_tenancy_and_identity.sql:20-87`):** *(Fact, Confidence: High)*
  - Better Auth `user`, `session`, `account`, and `verification` tables are global. One phone number (`user`) can belong to multiple schools.
  - `memberships` is RLS-enforced with `role` in `('admin', 'teacher', 'student', 'parent')`, `status` in `('active', 'suspended')`, and unique `(tenant_id, user_id)`—meaning a user holds one active role per school, and potentially different roles across different schools.
  - **Authentication method (`src/server/auth/index.ts:30-44`):** Only `phoneNumber` OTP is enabled (`signUpOnVerification: true`, 6-digit OTP, 300s expiry, 5 verification attempts).
- **How Teachers & Parents Receive Login Access:** *(Fact, Confidence: High)*
  - **Teachers (`role: "teacher"`):** Created when an admin submits `kind: "staff"` on `/portal/roster` (`POST /api/school/roster/setup` -> `createStaffProfile` in `src/server/db/roster.ts:120-149`), which upserts `user` by normalized phone and calls `ensureTenantMembership(..., role: "teacher")`. The UI confirms `"Staff profile saved & teacher portal login enabled."` (`setup-form.tsx:57`).
  - **Parents (`role: "parent"`):** Automatically created during bulk CSV import (`bulkUpsertStudentsAndGuardians`, `src/server/db/roster.ts:275-283`) and when admitting/enrolling an applicant (`convertApplicantToStudent`, `src/server/db/admissions.ts:199-204`), both calling `ensureTenantMembership(..., role: "parent")`.
  - **Students (`role: "student"`):** Supported by `memberships` schema, `requireTenantSession`, and `PortalShell`, though no current UI or CSV importer provisions `"student"` memberships automatically yet.
- **Role Navigation & Server RBAC Matrix (`src/server/auth/context.ts:19-52`, `src/components/portal/portal-shell.tsx:13-49`):** *(Fact, Confidence: High)*

| Role | Portal Nav Items | Allowed Pages & Actions | Blocked Pages & APIs |
|---|---|---|---|
| `admin` | `Home`, `Roster`, `Attend`, `Results`, `Fees`, `Intake`, `Lessons`, `Notices` | Full access to all 7 modules + announcements + publish results + branding API + admissions + lesson review. | None within tenant |
| `teacher` | `Home`, `Attend`, `Results`, `Lessons`, `Notices` | Mark attendance, enter CA/exam scores, view report cards, generate/edit/submit lesson notes, read announcements. | `/portal/roster`, `/portal/fees`, `/portal/admissions`, `results/publish`, `results/branding`, `lessons` `review` (`403`), `announcements POST` |
| `parent` / `student` | `Home`, `Results`, `Fees`, `Notices` | View **published** report cards (`enforcePublished: true`), view linked children's invoices & Monnify virtual accounts (`getParentInvoicesAndAccounts`), read announcements. | `/portal/roster`, `/portal/attendance`, `/portal/admissions`, `/portal/lessons`, `results/scores`, `results/publish`, `fees POST` |

- **Three Important Gaps Discovered During Verification:** *(Fact, Confidence: High)*
  1. **No seeded teacher or parent in `pnpm db:seed`:** `src/server/db/seed/index.ts` only seeds `Demo School Admin` (`+2348030000001`). Manual multi-role QA requires creating a teacher via `/portal/roster` and a parent via CSV/admissions (or adding dev-only QA seed accounts in Phase A).
  2. **No Sign-Out button in `PortalShell`:** `src/components/portal/portal-shell.tsx:1-155` renders navigation links and role/school header but has no logout button calling `/api/auth/sign-out`.
  3. **Parent/Student Privacy Gap on `/portal/results`:** While `/portal/fees` properly scopes data via `getParentInvoicesAndAccounts(tenant.id, session.userId)` (`fees/page.tsx:30`), `/portal/results` (`results/page.tsx:32-41`) passes `listRosterOptions(tenant.id)` (all school students, up to 300) into `ReportCardPicker` and `getStudentReportCard` does not check `guardian_links` for `parent` or `student` roles. This allows an authenticated parent to view another child's published report card in the same school and must be fixed in Phase E.

---

### 6. School Search by Name

#### Current Codebase Behavior
- **Slug-Only `SchoolFinder` (`src/app/school-finder.tsx:6-51`):** *(Fact, Confidence: High)*
  - Accepts only an exact slug string (`id="school-slug"`, placeholder `"e.g. lagos-academy-nwjb99"`), runs client-side regex validation, and executes `window.location.assign(...)` blindly—meaning typos or unknown slugs navigate straight to a 404.
  - **UI Bug Found (`src/app/school-finder.tsx:44-48`):** The error paragraph `<p role="alert" className="text-xs text-rose-700 sm:sr-only">` hides validation errors visually on viewports `>= 640px` (`sm:sr-only`).

#### Verified EdTech Lookup Patterns & EduFlows Plan
- **How Competitors Solve This:** *(Fact, Confidence: High — verified via `https://canvas.instructure.com`, `classdojo.com`, `safsms.com`, `powerschool.com`)*
  - **Canvas (`canvas.instructure.com`):** Central "Find your school" search by institution name redirects to `[school].instructure.com`.
  - **ClassDojo:** Live school-name lookup (`"+ Add"` fallback for teachers, unsuitable unvetted for formal SIS/fintech portals).
  - **SAFSMS (`safsms.com`):** Centralized email lookup auto-routes users to their school portal.
  - **PowerSchool (`powerschool.com`):** District/school lookup routing to `[school].schoology.com` or district SSO without exposing private roster data.
- **Recommended Implementation for EduFlows (Phase B):** *(Opinion, Confidence: High)*
  1. Add `GET /api/schools/search?q=<query>` (require `q.trim().length >= 2`, limit to `8–10` results, filter `tenants.status = 'active'` using case-insensitive `ILIKE` on `name` and `slug`, optionally joining `school_branding.address` for city/state disambiguation).
  2. **Security & Privacy Guards:** Return **only** `{ slug, name, addressSnippet }`—never `tier`, student counts, phone numbers, or admin identities. Wrap in fail-closed `consumeRateLimit()` (e.g., 30 requests/minute/IP) to prevent bulk tenant scraping.
  3. Upgrade `SchoolFinder` into a debounced (`250ms`) name-or-slug combobox/typeahead that lets parents/teachers pick their school from matching results (still supporting direct slug entry) and fix the `sm:sr-only` bug so errors are visible on all screen sizes.

---

## Part 2 — R2: Tenant OTP `403` Root-Cause Diagnosis & Exact Fix Plan

### Exact Runtime Failure Trace

When opening `http://lagos-academy-nwjb99.localhost:3000/login` and requesting an OTP (`+2348030000001`), the browser emits `POST http://lagos-academy-nwjb99.localhost:3000/api/auth/phone-number/send-otp` and receives HTTP `403` alongside server log `ERROR [Better Auth]: Invalid origin: http://lagos-academy-nwjb99.localhost:3000`. Every link in this failure chain is verified directly in source and `node_modules/better-auth@1.7.29`:

1. **App Configuration (`src/server/auth/index.ts:9-46` & `.env` / `.env.example`):** *(Fact, Confidence: High)*
   - `createAuth()` invokes `betterAuth({ secret, database, session, advanced, plugins: [phoneNumber(...), nextCookies()] })`.
   - `trustedOrigins` is **not configured**.
   - `baseURL` is **not configured**.
   - `advanced.trustedProxyHeaders` is **not configured** (only `defaultCookieAttributes` is set).
   - Neither `BETTER_AUTH_URL`, `NEXT_PUBLIC_BETTER_AUTH_URL`, `BASE_URL`, nor `BETTER_AUTH_TRUSTED_ORIGINS` is set in `.env` or `.env.example`.
2. **Routing & Client Request (`src/proxy.ts:25`, `src/app/api/auth/[...all]/route.ts:11-45`, `src/app/school/[slug]/login/login-form.tsx:23-33`):** *(Fact, Confidence: High)*
   - `src/proxy.ts:25` excludes `/api` from subdomain rewrites, so `/api/auth/phone-number/send-otp` routes directly to `src/app/api/auth/[...all]/route.ts`.
   - `LoginForm` calls same-origin `fetch("/api/auth/phone-number/send-otp", ...)`. The browser attaches `Origin: http://lagos-academy-nwjb99.localhost:3000` (and any `Cookie` header present on `localhost` / subdomain).
   - Note also a UI error-parsing bug in `login-form.tsx:31`: it reads `body?.error?.message ?? "Failed to send OTP."`, whereas Better Auth `APIError` returns `{ code: "INVALID_ORIGIN", message: "Invalid origin" }` at top level, masking the true message.
3. **Better Auth `1.7.29` Per-Request `baseURL` Fallback (`node_modules/better-auth/dist/auth/base.mjs:28-44` & `utils/url.mjs:68-87`):** *(Fact, Confidence: High)*
   - Because `options.baseURL` is `undefined`, `ctx.options.baseURL` initializes to `""` (`context/create-context.mjs:86`).
   - On every incoming request, `base.mjs:33` calls `getBaseURL(void 0, "/api/auth", request, void 0, ctx.options.advanced?.trustedProxyHeaders)`.
   - In `utils/url.mjs:68-87`, because `url`, `BETTER_AUTH_URL` env vars, and `trustedProxyHeaders` are all unset/falsy, line 74 (`x-forwarded-host`) is skipped and line 82 falls back to `getOrigin(request.url)`.
   - In Next.js `next dev`, `NextRequest.url` carries the server bind origin (`http://localhost:3000/api/auth/...`), **not** the `Host` header (`lagos-academy-nwjb99.localhost:3000`). Therefore `getBaseURL` returns `"http://localhost:3000/api/auth"`.
4. **`trustedOrigins` Derivation (`node_modules/better-auth/dist/context/helpers.mjs:63-89`):** *(Fact, Confidence: High)*
   - `getTrustedOrigins(trustOptions, request)` builds `trustedOrigins` from `new URL(baseURL).origin` -> `["http://localhost:3000"]` (plus `options.trustedOrigins` and `BETTER_AUTH_TRUSTED_ORIGINS`, both empty).
5. **Global Origin Check Middleware Rejection (`node_modules/better-auth/dist/api/index.mjs:162-165`, `api/middlewares/origin-check.mjs:43-45,96-118`, `auth/trusted-origins.mjs:103-117`):** *(Fact, Confidence: High)*
   - Better Auth mounts `originCheckMiddleware` globally on `"/**"`.
   - On `POST`, `validateOrigin` checks `if (!(forceValidate || useCookies)) return;` where `useCookies = headers.has("cookie")`. When any cookie is present (e.g., from prior navigation or local dev cookies on `localhost`), line 113 calls `matchesOriginPattern("http://lagos-academy-nwjb99.localhost:3000", "http://localhost:3000")`.
   - Because `"http://lagos-academy-nwjb99.localhost:3000"` !== `"http://localhost:3000"`, `origin-check.mjs:114` logs `ERROR [Better Auth]: Invalid origin: http://lagos-academy-nwjb99.localhost:3000` and line 116 throws `APIError.from("FORBIDDEN", BASE_ERROR_CODES.INVALID_ORIGIN)` -> HTTP `403`.

### Why a Naive Wildcard (`"https://*.eduflows.ng"`) Is Risky
*(Fact, Confidence: High — verified in `node_modules/better-auth/dist/auth/trusted-origins.mjs:103-117` & `utils/wildcard.mjs:21-73`)*
Better Auth's `matchesOriginPattern` calls `wildcardMatch(pattern)(origin)` **without** `{ separator: "." }`. Because `*` defaults to separator `/`, `"https://*.eduflows.ng"` would match multi-level domains (`https://a.b.eduflows.ng`) and reserved subdomains (`https://admin.eduflows.ng`, `https://www.eduflows.ng`).

### Exact Planned Fix (Phase A)
1. **Dynamic `trustedOrigins` Callback in `src/server/auth/index.ts`:**
   - Pass `trustedOrigins: async (request) => { ... }` (supported natively in Better Auth `1.7.29` per `context/helpers.mjs:79-83`).
   - Explicitly guard `if (!request) return [apexOrigin]` (since `context/helpers.mjs:139` can pass `undefined` in non-HTTP contexts).
   - Inspect the request's `Origin` header (falling back to `Referer` per `origin-check.mjs:100`, or safely parsing the first host entry of comma-separated `x-forwarded-host` / `host` headers when computing the request's origin). Allow:
     - Apex origin (`https://${rootDomain}`, and in non-production `http://localhost:${port}` / `http://127.0.0.1:${port}`).
     - Single-level tenant subdomain origins **only if** `extractTenantSlug(url.host, rootDomain)` returns a non-null slug (which enforces single-level DNS label syntax and excludes `RESERVED_SUBDOMAINS`) **and** `url.protocol === (isProd ? "https:" : "http:")` (in production, also verify `findActiveTenantBySlug(slug)` or allow valid tenant host pattern strictly scoped to `rootDomain`).
   - Untrusted origins (e.g., `https://evil.com`, `https://a.b.eduflows.ng`, `https://admin.eduflows.ng`) are **not** returned, so `originCheckMiddleware` still rejects them with `403 INVALID_ORIGIN`.
2. **Enable `advanced.trustedProxyHeaders: true` & Omit `baseURL` / `BETTER_AUTH_URL`:**
   - Configure `advanced: { trustedProxyHeaders: true, defaultCookieAttributes: { ... } }` in `src/server/auth/index.ts`, and **omit `baseURL` and `BETTER_AUTH_URL`** in multi-tenant deployments:
     - Do **not** configure `baseURL: { allowedHosts: [...] }`: per `better-auth@1.7.29` (`node_modules/better-auth/dist/context/helpers.mjs:65-71`), dynamic `baseURL.allowedHosts` auto-pushes `https://${host}` / `http://${host}` directly into `trustedOrigins`—meaning `"*.eduflows.ng"` re-introduces the exact `wildcardMatch` dot-spanning and reserved-subdomain flaw, while omitting a wildcard rejects tenant hosts in `resolveDynamicBaseURL` (`utils/url.mjs:206-215`).
     - Do **not** set `BETTER_AUTH_URL` in `.env` for multi-tenant deployments: per `utils/url.mjs:70-74`, `BETTER_AUTH_URL` returns early on line 72 before `getBaseURL()` reads `x-forwarded-host` / `x-forwarded-proto`. Leaving `baseURL` and `BETTER_AUTH_URL` unset lets `trustedProxyHeaders: true` resolve each tenant subdomain cleanly from Vercel's proxy headers (`lhr1`).
3. **Fix Two Companion Auth Bugs Discovered Alongside R2:**
   - **Phone Normalization Duplicate-User Bug (`src/app/api/auth/[...all]/route.ts:25-44` & `src/server/auth/index.ts`):** Today `/api/auth/[...all]/route.ts` clones the request only to normalize the rate-limit key, passing raw `"08030000001"` to Better Auth (`routes.mjs:353-373`), which creates a duplicate `user` with `phoneNumber: "08030000001"` and zero school memberships instead of matching seeded/imported `"+2348030000001"`. Normalize `phoneNumber` in the auth route/form before forwarding to Better Auth for both `/phone-number/send-otp` and `/phone-number/verify`.
   - **Login Error Message Parsing (`src/app/school/[slug]/login/login-form.tsx:31,54`):** Parse `body?.message ?? body?.error?.message ?? "Failed to send OTP."` so Better Auth errors display clearly.

---

## Part 3 — R3: Competitor Research & Design Deliberation (Landing Page, 404 & Pilot Onboarding)

### 1. Regional (Nigerian / African) Competitors

All platform claims and domains below are verified via `teamwork_spec_miner_market/handoff.md`: *(Fact, Confidence: High)*

| Platform | Verified Domain(s) | Positioning & Segment | Conversion & Onboarding | Login / School Lookup | Pricing Model | Key Differentiators |
|---|---|---|---|---|---|---|
| **EDVES** | `https://edves.ng` (`edves.net`) | AI K-12 & school-group ERP + LMS | Sales-assisted `"Book Your Demo"` / `"Book a Tour"` (tests with school's own fee & grading templates) | `[schoolname].edves.net` subdomains + Staff/Student/Parent gateways | Custom quotes by student count/modules/term | NERDC/WAEC/NECO/UTME alignment, CBT, low-bandwidth resilience, multi-campus, instalment fees |
| **SAFSMS (FlexiSAF)** | `https://safsms.com` | Nigerian school ERP & parent-teacher portal | `"Try Demo"` / `"Request a Demo"`, guided step-by-step onboarding + training | **Centralized email-routed login** on `safsms.com` + SAF-Mobile Parents App | Custom enterprise quotes + free entry tier (~50 students) | SAF-Pay reconciliation, CA & affective/psychomotor traits, clinic/store records |
| **EduTAMS** | `https://edutams.net` | Cloud SMS/LMS for private K-12 (`Basic`), state (`Essential`), tertiary (`Pro`) | Demo + guided registration submitting institutional details/region; onboarding webinars | `[shortname].edutams.net` subdomains + tier/agent portals | Tiered/per-student custom quotes | Virtual accounts for fees, digital admission letters, e-lesson notes, CBT, broadsheets |
| **Schoolable** | `schoolable.co` | EdTech fintech & ops for K-12 private schools | Sales/onboarding inquiry for financial setup | Web & mobile school/parent financial portals | Transaction-based / tiered SaaS | Tuition automation, invoicing, payment plans, expense tracking, fee financing |
| **Gradely** | `https://www.gradely.co` / `https://gradely.info` | AI LMS, CBT & adaptive learning + ops | School trial period + direct B2C plans | Web & mobile portals for school, parent, student | B2C from ₦6,000/month; custom school tiers | Adaptive diagnostics, Nigerian & British question banks, proctored CBT |
| **MySkool Portal** | `krystaldigitalng.com` / `myskoolportal.com` | Enterprise private & state school administration | Institutional/enterprise deployment agreements | Central portal + `MySkool Portal` Android app (multi-ward) | Custom institutional (~₦500–₦1,500+/student/term market range) | Multi-ward parent access, automated broadsheets, levy/PTA payments |
| **Skooly** | `getskooly.com` | Global multi-country preschool/K-12 admin & comms | Self-serve / demo global SaaS onboarding | Web + mobile parent/staff portals | Global SaaS tiers | International preschool/academy focus (not localized for WAEC/NERDC) |

### 2. Global EdTech Competitors

| Platform | Verified Domain | Segment | Landing & Conversion Flow | Login / School Lookup | UX / 404 / Onboarding Takeaways |
|---|---|---|---|---|---|
| **Brightwheel** | `mybrightwheel.com` | Early childhood & daycare | Dual CTAs: **"Get a demo"** (interactive multi-step wizard) + **"Get Started"** + **"Login"** in top nav | Dedicated Admin, Educator, Family portals + mobile apps | Role-segmented demo wizard qualifies school size/role before booking |
| **Toddle** | `toddleapp.com` | IB & progressive K-12 LMS | **"Book a demo"** in top nav & hero; curriculum-first social proof | **"Sign in"** routes to Community, Teacher, Student, Family portals + SSO | Program-specific onboarding playbooks & migration guides |
| **ManageBac** | `managebac.com` | International / IB / Cambridge K-12 | **"Get a Demo"** / **"Request a Demo Today"** lead capture | School subdomains + central accounts portal + Google/Microsoft SSO | Academic-year setup playbooks |
| **ClassDojo** | `classdojo.com` | Elementary classroom engagement | Audience tabs (*Teachers, Parents, Schools, Districts*) + social proof | Role-first sign-in + **QR / 6-char codes** + live `"Join a school"` search (`"+ Add"` fallback) | Warm, reassuring visual hierarchy & ultra-low-friction entry |
| **Seesaw** | `seesaw.com` / `seesaw.me` | Primary student portfolios | Friendly educator/family framing + prominent **"Sign In" role selector** | Role selector (*Teacher, Student, Family, Administrator*) | Eliminates login ambiguity before lookup |
| **Alma** | `getalma.com` | Modern K-12 SIS + LMS | Institutional trust, compliance, gradebooks, admissions | School subdomain or portal lookup (no open self-join) | Security-conscious SIS provisioning |
| **PowerSchool** | `powerschool.com` | Enterprise district SIS + Schoology | District transformation, compliance & analytics | **"Search your district or school"** routing to `[school].schoology.com` or SSO | Strict district-provisioned onboarding |

---

### 3. Deliberation & Actionable Plan

#### A. 404 & "School Not Found" Page Design
- **Problem Today:** Zero `not-found.tsx` files exist in `src/app/`. Navigating to an unknown subdomain (`http://unknown.localhost:3000/`), a suspended school, or an invalid route renders Next.js's generic unbranded `404 | This page could not be found.` with no navigation back to `eduflows.ng`.
- **Competitor Synthesis:** Security-conscious SIS/EdTech platforms use calm, non-technical copy, preserve main brand styling (preventing parents from fearing a broken or phishing page), and provide immediate rescue actions (school search bar, return home CTA, support link).
- **Recommended Design (`src/app/not-found.tsx` + `src/app/school/[slug]/not-found.tsx`):**
  - **Shared Branded Header & Palette:** Same clean `slate-50` / `indigo-700` light theme, EduFlows wordmark, and `Nigeria Pilot` badge so users know they are still on EduFlows.
  - **Context-Aware Copy:**
    - On a missing/suspended school subdomain (`/school/[slug]`): *"We couldn't find a school portal at that address."* + subcopy *"Check the web address or search for your school by name below."*
    - On an unknown root path: *"This page isn't available."* + link back to `/` and `#pilot`.
  - **Embedded Rescue Actions:** Inline `<SchoolFinder />` (with live school-name search from Phase B), a primary `"Go to EduFlows Home"` link (`https://{rootDomain}`), and a `"Request Pilot Onboarding"` / support link (`mailto:hello@eduflows.ng`).
  - **Performance:** Server Component shell + dynamically imported `SchoolFinder`, adding near-zero bundle weight (`< 200 kB` budget preserved).

#### B. Main Landing Page Redesign & Marketing Content (`src/app/page.tsx`)
- **Gaps Today:** No `Login` / `Find School` link in the top navigation bar; text-only feature cards without visual product previews; pricing cards lack CTA buttons; `mailto:` dead-end in `#pilot`; bare one-line footer lacking privacy/NDPA/support links; `SchoolFinder` accepts slugs only.
- **Competitor-Informed Improvements (Preserving `LCP <= 2.5s` and `< 200 kB` Client JS):**
  1. **Top Nav Enhancement:** Keep `Features` (`#features`), `Pricing` (`#pricing`), add `"Find Your School"` (`#find-school` / focus finder), and promote `"Join Pilot"` (`/pilot` or `#pilot`). On mobile `< sm`, keep nav items concise with `min-h-[48px]` tap targets.
  2. **Hero + School Finder Card (`#find-school`):**
     - Sharpen headline for Nigerian proprietors, bursars, teachers, and parents: clear mention of offline attendance, WAEC A1–F9 report cards, Paystack/Monnify school fees, and SMS/WhatsApp alerts.
     - Add a concise **3-bullet role strip** inside/below the Finder card (*Admins · Teachers · Parents sign in with Phone OTP*) so teachers and parents immediately see they belong on the same portal.
     - Upgrade `SchoolFinder` to search by **school name or slug** (`GET /api/schools/search?q=`).
  3. **Lightweight HTML/CSS Product Previews (Zero Heavy Images):**
     - Instead of heavy PNG screenshots that hurt 3G `LCP`, build **semantic HTML/Tailwind mini-preview cards** inside `#features` (e.g., a crisp mini WAEC report card snippet showing `A1 / B2`, a mini Monnify virtual-account fee badge `Paid / Partial`, and an `Offline Queue -> Synced` attendance pill). Zero extra network requests, `CLS = 0`, `< 1 kB` CSS.
  4. **Nigerian Private School Proof & Conversion Strip:**
     - Add concrete operational metrics grounded in the architecture (`1,500+ student CSV import`, `6-digit Phone OTP`, `lhr1 London low-latency`, `Database-enforced school isolation`, `NDPA 2023`).
  5. **Pricing CTAs:**
     - Add action buttons to each pricing card (`Start Free` -> `/pilot?tier=free`, `Join Pilot (Pro)` -> `/pilot?tier=pro`, `Contact for Multi-Campus` -> `/pilot?tier=enterprise`) that pre-select the desired tier on the pilot application form.
  6. **Trustworthy Footer:**
     - Multi-column lightweight footer with `hello@eduflows.ng`, `NDPA 2023 Data Processing Commitment`, `Privacy & Children's Data Notice` section/modal, and `Find Your School`.

#### C. "Join Pilot" & New School Onboarding Trade-Off Analysis

| Option | How It Works | Pros | Cons | Verdict for EduFlows 100-School Pilot |
|---|---|---|---|---|
| **Option 1: Current `mailto:` + Manual `curl`** | Prospective proprietor clicks `mailto:hello@eduflows.ng`, emails back and forth, operator runs `curl -X POST /api/admin/tenants`. | Zero UI to build. | Broken UX if no desktop mail client configured (especially on Android phones), zero structured data capture (school size, desired slug, admin phone), high drop-off. | **Reject** — fails mobile-first pilot UX. |
| **Option 2: Unvetted Pure Self-Serve Instant Provisioning** | Anyone submits a form on `/` and immediately gets a live subdomain + DB tenant without review. | Zero operator work per school. | High risk of slug squatting (`kingscollege`, `lagosacademy`), spam/abuse of Termii SMS OTP & Gemini AI quotas, unvetted fake schools appearing in search, and mismatched fee/CA structures (why EDVES/SAFSMS/EduTAMS all avoid pure unvetted ERP self-serve). | **Reject for full pilot**, though clean code should still support fast provisioning. |
| **Option 3: Recommended Hybrid — Structured Pilot Application + Superadmin Review & One-Click Provisioning** | 1. School fills `/pilot` (or `#pilot` form): school name, city/state, desired clean slug (live availability + collision suggestions), estimated student count, proprietor/admin name & Nigerian phone, preferred tier (`free`/`pro`/`enterprise`).<br>2. Persisted in `pilot_applications` (`pending` \| `approved` \| `rejected` \| `provisioned`).<br>3. Platform operator logs into `/admin` (protected by `SUPERADMIN_API_KEY` cookie/session or server-checked key), reviews application, tweaks slug/tier if needed, and clicks **"Approve & Provision School"** -> atomically calls `provisionSchool()` + grants Pilot Pro trial if applicable + logs status. | Structured mobile-friendly intake (no `mailto:` dead end); prevents slug squatting & SMS/AI abuse; checks slug collisions interactively; turns `POST /api/admin/tenants` into a 1-click superadmin workflow; matches regional leaders (EduTAMS/EDVES/SAFSMS) + Brightwheel's qualification flow. | Requires 1 small table (`pilot_applications`) and 2 lightweight pages (`/pilot`, `/admin`). | **Recommended** — best security, conversion, and operational fit for the 100-school AFED pilot. |
