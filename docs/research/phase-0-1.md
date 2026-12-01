# Phase 0–1 Architecture Research

---

## 1. Supabase: Roles, Pooler, `SET LOCAL`, and Data API

- **Roles & RLS bypass** *(Fact, Confidence: High — [Supabase Docs](https://supabase.com/docs/guides/database/postgres/row-level-security))*:
  - `postgres` (superuser) and `service_role` have `BYPASSRLS` and ignore all RLS policies. `anon` and `authenticated` are Data API roles subject to RLS.
  - **App role:** Create a dedicated role with `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS` (e.g., `app_user`), grant `USAGE` on `public` and `SELECT, INSERT, UPDATE, DELETE` on tables + `USAGE, SELECT` on sequences (plus `ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public ...`). Do **not** grant `CREATE` on `public` to `app_user`; keep migrations on the `postgres` owner role.
  - Note: Table owners bypass RLS unless `ALTER TABLE ... FORCE ROW LEVEL SECURITY` is set; using a separate non-owner `app_user` avoids this automatically.
- **Pooler modes & `SET LOCAL`** *(Fact, Confidence: High — [Supabase Connection Pooling Docs](https://supabase.com/docs/guides/database/connecting-to-postgres#connection-pooler))*:
  - **Transaction mode (Supavisor port `6543`)** recycles the backend Postgres connection after every transaction. Global `SET` leaks tenant state across requests; **you must wrap queries in an explicit transaction and use `SET LOCAL` / `set_config('app.tenant_id', $1, true)`**, which scopes the variable to that transaction only.
  - **Session mode (port `5432`)** pins a connection for the client session; required for `LISTEN/NOTIFY` and advisory locks.
- **Connection strings** *(Fact, Confidence: High — [Supabase Docs](https://supabase.com/docs/guides/database/connecting-to-postgres), [pg-boss](https://github.com/timgit/pg-boss))*:
  - **App serverless queries (Vercel `lhr1`):** Transaction pooler (port `6543`, `app_user` role, `?pgbouncer=true` or `prepare: false` on `postgres.js`).
  - **Migrations:** Direct connection (port `5432`) as `postgres` (owner role).
  - **`pg-boss` worker:** Requires **Session mode (port `5432`)** because it uses advisory locks and optional `LISTEN/NOTIFY`, which break under Transaction mode. (Note: `pg-boss` tables are system/queue tables, so either run `pg-boss` in its own schema or with a dedicated worker role).
- **Locking down the auto-generated Data API (PostgREST)** *(Fact, Confidence: High — [Supabase Data API Docs](https://supabase.com/docs/guides/api))*:
  - In **Project Settings → Data API**, toggle off **Enable Data API** (or clear **Exposed schemas** so `public` is removed).
  - Defense-in-depth in SQL migrations: `REVOKE USAGE ON SCHEMA public FROM anon, authenticated;` and `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;`, plus `ENABLE ROW LEVEL SECURITY` on every table.

---

## 2. Prisma vs. Drizzle for Per-Request RLS

- **Drizzle pattern** *(Fact, Confidence: High — [Drizzle Docs](https://orm.drizzle.team/docs/transactions))*:
  ```ts
  export async function withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>) {
    return db.transaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.tenant_id', ${tenantId}, true)`);
      return fn(tx);
    });
  }
  ```
  Requires `postgres.js` with `prepare: false` when using Supabase Transaction mode (`6543`).
- **Prisma pattern** *(Fact, Confidence: High — [Prisma Docs](https://www.prisma.io/docs/orm/prisma-client/queries/transactions))*:
  Wrap queries in `prisma.$transaction(async (tx) => { await tx.$executeRaw\`SELECT set_config('app.tenant_id', ${tenantId}, true)\`; return fn(tx); })`, or use Prisma Client Extensions (`$extends`) + `AsyncLocalStorage` to wrap operations automatically (each single query still pays a transaction round-trip if not grouped).
- **Recommendation for a solo developer** *(Opinion, Confidence: High)*: **Drizzle**.
  - Smaller serverless bundle and faster cold starts on Vercel (no Rust query engine binary), which aligns with low-end Android / `lhr1` latency goals.
  - Explicit `tx` passing in `withTenant(tenantId, async (tx) => ...)` makes tenant-scoping visible in code review and avoids Prisma's `$extends` magic or hidden extra transaction round-trips.

---

## 3. Wildcard Subdomains on Vercel (`*.domain`)

- **DNS & SSL** *(Fact, Confidence: High — [Vercel Domains Docs](https://vercel.com/docs/projects/domains/working-with-domains))*:
  - Add both `domain.com` and `*.domain.com` in Vercel Project Settings → Domains.
  - **Nameservers:** Vercel requires pointing your domain's nameservers to Vercel DNS (`ns1.vercel-dns.com`, `ns2.vercel-dns.com`) to issue and auto-renew wildcard SSL certificates automatically (external DNS requires manual DNS-01 TXT challenge delegation).
- **Next.js middleware routing** *(Fact, Confidence: High — [Vercel Multi-Tenant Guide](https://vercel.com/guides/nextjs-multi-tenant-application))*:
  - Read `req.headers.get('host')`, strip the root domain (or `.localhost:3000` in dev), and `NextResponse.rewrite()` to an internal route like `/${slug}${pathname}`.
  - Remember: `Host` only selects the school portal—never trust it for authorization.
- **Cookie & certificate pitfalls** *(Fact, Confidence: High — [Vercel Docs](https://vercel.com/docs/projects/domains/working-with-domains))*:
  - **Cookie leakage:** Never set `Domain=.domain.com` on session cookies; omit `Domain` so cookies remain **host-only** (`school-a.domain.com` cookies are not sent to `school-b.domain.com`).
  - **Public Suffix List (PSL):** If tenants ever host untrusted scripts/HTML on subdomains, register on the PSL to enforce browser site isolation.
  - **Local dev:** Browsers treat `*.localhost` inconsistently for cookies; test with `school-a.localhost:3000` or `/etc/hosts` entries.
  - **Cert scope:** Wildcard certs cover only one level (`a.domain.com`), not `x.a.domain.com`.

---

## 4. Auth: Phone OTP + Multi-School + Host-Only Revocable Sessions

- **Better Auth** *(Fact, Confidence: High — [Better Auth Docs](https://www.better-auth.com/docs/plugins/phone-number))*:
  - Has a first-class **`phoneNumber` plugin** (OTP generation, `sendOTP` hook for Termii/Twilio, verification, and `phoneNumberVerified` schema fields) plus native **database-backed revocable sessions** (`session` table) and Drizzle/Prisma adapters.
  - Cookie domain defaults to host-only when `domain` is omitted.
  - Has an `organization` plugin, though for EduFlows' custom school memberships + roles + guardian links, a custom `memberships` table paired with Better Auth's core `user`/`session` + `phoneNumber` plugin is cleaner than forcing `organization` if school roles diverge.
- **Auth.js (NextAuth v5)** *(Fact, Confidence: High — [Auth.js Docs](https://authjs.dev/getting-started/providers/credentials))*:
  - `Credentials` provider (needed for Phone + OTP) **forces JWT sessions** and does not write to the database `Session` table by default. Achieving revocable DB sessions requires intercepting `jwt`/`encode` callbacks to manually create and look up DB session rows—fragile and non-standard.
- **Thin custom auth layer** *(Opinion, Confidence: High)*:
  - Feasible (~200–300 lines with `oslo`/`arctic`/crypto + Drizzle `sessions` & `otp_tokens` tables), zero magic, full control over host-only cookies and Nigerian phone normalization (`+234`). Risk: you own OTP brute-force protection, timing-safe comparison, and session rotation yourself.
- **Recommendation** *(Opinion, Confidence: High)*: **Better Auth** (core + `phoneNumber` plugin, Drizzle adapter, host-only DB sessions, custom `memberships` table). It gives you phone OTP and revocable DB sessions out of the box without Auth.js's Credentials/JWT hack, while keeping school memberships under your own domain schema.

---

## Open Questions for You
1. **Folder structure:** Should `ai/` and `admin/` live under `src/server/` (`src/server/ai/`, `src/server/admin/`) or directly under `src/`?
2. **SMS/WhatsApp provider for OTP:** Do you already have a preferred Nigerian gateway (e.g., Termii, Africa's Talking, Twilio) for Phase 1?
3. **`pg-boss` hosting:** In Phase 3, where will the `pg-boss` worker process run? (Vercel serverless functions cannot run a long-lived `pg-boss` polling daemon, so you'll need either a small worker service on Railway/Fly/Render in `lhr` or a cron-triggered outbox drainer).
4. **Auth choice confirmation:** Are you happy to proceed with **Drizzle + Better Auth** (core + `phoneNumber` plugin + custom `memberships` table), or do you prefer a thin custom auth layer?
