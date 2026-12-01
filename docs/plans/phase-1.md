# Phase 1 Implementation Plan — Tenancy & Identity

> Scope: **Phase 1 only** (per `docs/EDUFLOWS_REBUILD_PLAN.md` and `docs/research/phase-0-1.md`).
> Wait for user approval before installing dependencies or writing code.

---

## 1. Proposed Dependencies (with reasons)

### Runtime
- `better-auth` — Core auth, `phoneNumber` OTP plugin, Drizzle adapter, and revocable database sessions.
- `zod` — Request payload and environment/input validation at route boundaries.

*(No Phase 2+ roster, `pg-boss`, Paystack, or AI dependencies.)*

---

## 2. Database Schema & Migration (`0001_tenancy_and_identity.sql`)

1. **Extend `tenants`:**
   - Add `tier` (`free` | `pro` | `enterprise`, default `free`), `status` (`active` | `suspended`, default `active`), and `updated_at`.
2. **Global Identity Tables (Better Auth + Drizzle):**
   - `user` (`id`, `name`, `phone_number` unique, `phone_number_verified`, optional `email`, `created_at`, `updated_at`)
   - `session` (`id`, `token` unique, `user_id` FK → `user`, `expires_at`, `ip_address`, `user_agent`, `created_at`, `updated_at`)
   - `verification` (`id`, `identifier`, `value`, `expires_at`, `created_at`, `updated_at`)
   - *Note:* Identity tables are global (one user can belong to multiple schools) and do not have `tenant_id`.
3. **Tenant-Scoped `memberships` Table (RLS enabled & forced):**
   - `id`, `tenant_id` (NOT NULL FK → `tenants`), `user_id` (NOT NULL FK → `user`), `role` (`admin` | `teacher` | `student` | `parent`), `status` (`active` | `suspended`), `created_at`.
   - Unique index on `(tenant_id, user_id)`.
   - RLS policy: `tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`.
4. **Fail-Closed `rate_limits` Table:**
   - `key` (PK), `count`, `reset_at` for Postgres-backed OTP/login rate limiting.

---

## 3. Files to Create

### HTTP & Validation
- `src/server/http/response.ts` — Standard `{ ok: true, data }` / `{ ok: false, error: { code, message } }` JSON envelope.

### Tenancy & Middleware
- `src/middleware.ts` — Parses `Host` header (`*.domain` / `*.localhost:3000`), strips port, rewrites school subdomain requests to `/school/[slug]/...`.
- `src/server/tenancy/resolve.ts` — Looks up active `tenant` by `slug` (portal selection only; never grants authorization).

### Auth, SMS & Rate Limiting
- `src/server/auth/phone.ts` — Nigerian phone normalization (`0803...` → `+234803...`) + E.164 validation.
- `src/server/auth/sms.ts` — Thin `sendOtpSms(phone, code)` interface (dev console logger now; Termii/Africa's Talking adapter hook via env vars).
- `src/server/auth/rate-limit.ts` — Fail-closed Postgres rate limiter (e.g., max 5 OTP sends per phone per 15 minutes; denies on DB error).
- `src/server/auth/index.ts` — Better Auth instance with Drizzle adapter, `phoneNumber` plugin, revocable DB sessions, and **host-only** cookies (`domain` omitted).
- `src/server/auth/context.ts` — `requireTenantSession(tenantId, allowedRoles?)` verifying both Better Auth session and active `memberships` row inside `withTenant(tenantId, ...)`.

### Superadmin Provisioning & Routes
- `src/server/admin/tenants.ts` — `provisionSchool()` creating a `tenants` row + initial `admin` membership.
- `src/app/api/auth/[...all]/route.ts` — Better Auth route handler wrapped with fail-closed rate limiting on OTP send.
- `src/app/api/admin/tenants/route.ts` — Protected superadmin provisioning endpoint.
- `src/app/school/[slug]/page.tsx` — Minimal public school landing page shell.
- `src/app/school/[slug]/login/page.tsx` — Phone OTP login UI (small client bundle).
- `src/app/school/[slug]/portal/page.tsx` — Authenticated role-aware portal shell (verifies `requireTenantSession`).

### Tests
- `tests/unit/tenancy-auth.test.ts` — Subdomain parsing, Nigerian phone normalization, API envelope, and fail-closed rate-limit/auth checks.
- `tests/db/tenancy-isolation.test.ts` — Proves multi-school memberships isolate roles (School A `teacher` vs. School B `parent` vs. School C denied) and revoked sessions immediately lose access.

---

## 4. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit`
3. `pnpm db:migrate && pnpm test:db` (against Docker Postgres)
4. `pnpm build && pnpm check:bundle` (confirm client bundle stays within `200 kB` budget)

---

## 5. Questions Before Starting Phase 1
1. **Root domain env var:** What domain will you use for local/staging/prod (e.g., `NEXT_PUBLIC_ROOT_DOMAIN=eduflows.ng` or `eduflows.app`)?
2. **Superadmin bootstrap:** For Phase 1's `POST /api/admin/tenants` endpoint, is a `SUPERADMIN_API_KEY` header secret (checked with timing-safe comparison) good for now until a superadmin UI is built later?
3. **Seed data:** Should `pnpm db:seed` also create a demo admin user (`+234...`) on the two fake schools so you can immediately log in locally during Phase 1 testing?
