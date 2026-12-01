# AGENTS.md — EduFlows Engineering & Agent Rules

This file governs all AI agents and contributors working in this repository. Read `docs/PROJECT_CONTEXT.md` before starting any task.

---

## 1. Workflow & Scope Discipline

- **One phase at a time.** Only implement the current approved phase in `docs/EDUFLOWS_REBUILD_PLAN.md`. Do not scaffold tables, routes, UI, or dependencies for future phases.
- **No unrequested additions.** Do not add extra features, feature flags, packages, or abstractions unless explicitly approved. If you want to add a dependency, state the reason and get approval first.
- **Ask before assuming.** If a requirement, schema detail, or folder boundary is unclear, ask before writing code.
- **Verify before finishing.** Do not report a task as complete until typecheck, lint, format check, unit tests, and relevant database tests pass.

---

## 2. Non-Negotiable Architecture Rules

These rules exist because of lessons learned from earlier audits. Breaking any of them is a blocker.

### Tenant Isolation & Auth
- **Database-enforced RLS:** Every tenant-scoped table must have Row-Level Security enabled and a non-nullable `tenant_id`.
- **Use `withTenant()`:** All tenant-scoped database access must go through `withTenant()`, which sets `app.tenant_id` locally inside a transaction (`SET LOCAL`).
- **Separate DB roles:** Application code must use the restricted app role (no RLS bypass). Only migrations and explicit superadmin/system tooling may use the migration/owner role.
- **Host header ≠ authorization:** The `Host` header selects which school's portal to display. It never grants access. Always verify the authenticated user's membership for that tenant.
- **Host-only cookies:** Session cookies must be host-only (`Domain` attribute omitted) and revocable.
- **Identity vs. membership:** User identity (phone/email login) is separate from school membership. A single user can belong to multiple schools with different roles.
- **One parent model:** Use guardian links only. Never add a `parentId` column to student records.

### Module & Import Boundaries
- **Thin route handlers:** Keep business logic out of Next.js API routes and page components. Route handlers only validate input, enforce auth/tenant context, call a server module, and return a standard response shape.
- **DB boundary:** Never import the raw database client outside `src/server/db/`.
- **AI boundary:** Never import model/LLM SDKs outside `ai/gateway.ts` (or `src/server/ai/gateway.ts` once finalized in Phase 0).

### Reliability & Fail-Closed Behavior
- **Fail closed:** Auth, rate limiting, and tenant checks must deny access on error or timeout—never fail open.
- **No silent background failures:** Use `pg-boss` and the transactional outbox pattern for notifications (SMS/WhatsApp/email) and payment side-effects. Every job must log failures and support retries.
- **No hardcoded tenant data:** Never hardcode school names, stamps, logos, or domain strings (e.g., on report cards or landing pages).

---

## 3. Compliance, Privacy & Target Users

- **NDPA 2023 first (children's data):** Treat all student and guardian records as sensitive personal data.
- **No student PII in AI prompts:** Never send student names, phone numbers, IDs, or personal records to any LLM.
- **Low-end Android & weak networks:** Optimize for small client bundles, minimal client-side JavaScript, and fast server responses. Respect the CI bundle-size limit.
- **Region alignment:** Keep Vercel functions in `lhr1` to match the London Supabase Postgres region.

---

## 4. Database, Seeds & Testing Standards

- **Consistent API responses:** Use one shared response/error envelope across all API routes.
- **Isolation tests:** Every new tenant-scoped query or endpoint must have a test proving School A cannot read or mutate School B's data.
- **Seed safety:** Seed scripts must use a fixed random seed, Nigerian-locale fake data, and an explicit guard that aborts immediately if run against a production environment.
- **Migrations:** Never modify already-applied migrations. Create a new forward migration for schema changes.

---

## 5. Code Style

- TypeScript `strict` mode, no `any` unless justified and isolated.
- Keep functions small, single-purpose, and easy to follow.
- Preserve existing comments and documentation unless they become inaccurate due to your changes.
