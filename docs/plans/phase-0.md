# Phase 0 Implementation Plan — Foundations

> Scope: **Phase 0 only.** No Phase 1+ auth, subdomain routing, roster, or AI SDKs.
> Wait for user approval before creating project code or installing packages.

---

## 1. Proposed Dependencies (with reasons)

### Runtime
- `next`, `react`, `react-dom` — Core Next.js App Router framework.
- `drizzle-orm`, `postgres` — Type-safe SQL ORM and `postgres.js` driver (supports `prepare: false` for Supavisor transaction mode).

### Dev / Tooling
- `typescript`, `@types/node`, `@types/react`, `@types/react-dom` — Strict TypeScript checking.
- `drizzle-kit` — SQL migration generation and execution using the migration/owner role.
- `eslint`, `eslint-config-next`, `prettier` — Linting (including import boundary rules) and formatting checks.
- `vitest` — Fast unit and Postgres integration/isolation test runner.
- `@next/bundle-analyzer` (or a lightweight CI check script on `.next` build output) — Enforce the client bundle-size limit.
- `@faker-js/faker` (dev-only) — Deterministic (`faker.seed(...)`) Nigerian-locale fake data for the seed script.

---

## 2. Files to Create

### Project & Config
- `package.json`, `tsconfig.json` (`strict: true`), `next.config.ts`, `drizzle.config.ts`
- `vercel.json` — Pin serverless functions to `lhr1` (`"regions": ["lhr1"]`).
- `.env.example` — Documents `DATABASE_URL` (app role, pooler `6543`), `DIRECT_DATABASE_URL` (migration role, `5432`), `APP_ENV`.
- `eslint.config.mjs` — Enforces `no-restricted-imports`:
  - Block importing `drizzle-orm` / `postgres` / `src/server/db/client` outside `src/server/db/**`.
  - Block importing AI/LLM SDKs outside `src/server/ai/gateway.ts`.
- `.prettierrc` — Formatting config.
- `.github/workflows/ci.yml` — Runs: typecheck, lint, format check, unit tests, DB isolation tests against a throwaway Postgres service container, and `next build` + bundle-size check.

### App & Server Skeleton
- `src/app/layout.tsx`, `src/app/page.tsx` — Minimal health/placeholder page (tiny client bundle).
- `src/app/api/health/route.ts` — Minimal healthcheck returning standard envelope `{ ok: true }`.
- `src/server/db/client.ts` — Exports `appDb` (using `app_user` + `prepare: false`) and `migrationDb` / admin connection helper (clearly separated, never used in request paths).
- `src/server/db/rls.ts` — `withTenant(tenantId, fn)` helper wrapping `db.transaction` + `SELECT set_config('app.tenant_id', $1, true)`.
- `src/server/db/schema.ts` — Minimal foundation table(s) needed to verify RLS in Phase 0 (see Question 4 below).
- `src/server/db/migrations/0000_roles_and_rls.sql` — Creates/verifies `app_user` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`), revokes `anon`/`authenticated` grants on `public`, and sets default privileges.
- `src/server/ai/gateway.ts` — Empty boundary stub (no LLM SDKs installed yet) so lint rules can be tested.
- `src/server/admin/index.ts` — Empty boundary stub for superadmin server operations.

### Seeds & Tests
- `src/server/db/seed/index.ts` — Deterministic seed (`faker.seed(42)`), Nigerian-locale data (Lagos/Abuja/PH schools, Nigerian names/phone formats), **production guard** (aborts if `NODE_ENV === 'production'` or `APP_ENV === 'production'`), and `createTwoFakeSchools()` helper.
- `tests/unit/rls-helper.test.ts` — Unit tests for `withTenant()` validation (rejects empty/invalid `tenantId`, fails closed) and seed production-guard check.
- `tests/db/isolation.test.ts` — Integration test against throwaway Postgres proving:
  1. `app_user` has `NOBYPASSRLS` and cannot read rows without `withTenant()`.
  2. School A inside `withTenant(schoolA)` cannot read or mutate School B's rows.
- `scripts/check-bundle-size.mjs` — Fails CI if First Load JS exceeds the configured budget.

---

## 3. Commands & Verification

1. `pnpm install` (or `npm install`) — Install locked dependencies.
2. `pnpm typecheck` (`tsc --noEmit`) — Verify strict TypeScript passes with zero errors.
3. `pnpm lint` — Verify ESLint passes, plus a negative check confirming importing `postgres` outside `src/server/db/` or an AI SDK outside `src/server/ai/gateway.ts` fails lint.
4. `pnpm format:check` (`prettier --check .`) — Verify formatting.
5. `pnpm test:unit` — Run unit tests (including seed production-guard test).
6. `pnpm db:migrate && pnpm test:db` — Run migrations and isolation tests against a local/CI throwaway Postgres instance.
7. `pnpm build && node scripts/check-bundle-size.mjs` — Verify Next.js production build succeeds within the bundle-size budget.

---

## 4. Questions / Flagged Items Before Starting

1. **Where to initialize the codebase:** Should we scaffold the Next.js project directly inside `C:\Users\HP\Desktop\eduflows` (where your docs are now), or in a workspace directory like `C:\Users\HP\.gemini\antigravity\scratch\eduflows`?
2. **Package manager:** Do you prefer `pnpm` (recommended for speed & strictness) or `npm`?
3. **Bundle-size limit:** What First Load JS budget should CI enforce for Phase 0 (e.g., `100 kB` or `120 kB` gzipped)?
4. **Minimal Phase 0 RLS verification table:** To test `withTenant()` and two-school isolation against real Postgres in Phase 0 without jumping into Phase 1's full schema, we need either a minimal `tenants` + `rls_test_records` table (or `tenants` + a `tenant_settings` stub). Are you okay with adding a minimal `tenants` table + a `rls_smoke_records` test table in Phase 0 solely to prove RLS isolation in CI?
