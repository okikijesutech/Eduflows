# EduFlows: Antigravity kickoff pack

Use this in three steps. Do not skip ahead.

1. Save Part 1 into the repo as `docs/PROJECT_CONTEXT.md`.
2. Run Part 2 (research) in **Planning mode**. Read the result yourself.
3. Run Part 3 (Phase 0 plan) in **Planning mode**. Review the plan before approving.

Also keep `AGENTS.md` in the repo root, and `EDUFLOWS_REBUILD_PLAN.md` in `docs/`.

---

## Part 1: docs/PROJECT_CONTEXT.md

# EduFlows: project context

## What it is
A multi-tenant school management platform for Nigerian private schools. Each school is a
tenant with its own subdomain (`{slug}.<domain>`), a public landing page, and portals for
admins, teachers, students, and parents. Primary go-to-market is the AFED school network.
Three pricing tiers (free, pro, enterprise).

## Why a rebuild
The previous codebase (Next.js, Prisma, NextAuth, Supabase, Upstash Redis, Vercel, Paystack,
Twilio) had about 88 API routes and 56 pages, with business logic inside route handlers and
about ten feature-flagged modules, most off by default. It felt bloated. Rebuild lean, one
module at a time, only what the pilot needs.

## Lessons from earlier audits (do not repeat)
- 25 API routes bypassed the tenant-scoping layer. Tenant ID was nullable.
- Redis failures failed open (requests allowed through).
- Bulk notification cron jobs could fail silently.
- A school's name was hardcoded on report cards (placeholder stamps).
- Inconsistent API response shapes.
- Functions ran in a US region while users are in Lagos.
- Two parent models existed (`parentId` and guardian links). Keep only guardian links.

## Targets
- Pilot: 100 schools, about 1,500 students per school.
- Users are on weak mobile networks and low-end Android phones. Small bundles, offline-tolerant
  attendance and score entry, SMS and WhatsApp for parents.
- Compliance: Nigeria Data Protection Act 2023 first, GDPR-style expectations second.
  Children's data. Each school signs a Data Processing Agreement. 72-hour breach process.

## Stack decisions so far
- TypeScript modular monolith, Next.js, one Postgres (Supabase, London region).
- Vercel functions in `lhr1`, same region as the database.
- Tenant isolation by Postgres row-level security, enforced in the database, not only in code.
- Jobs in Postgres (pg-boss), no Redis for now. Outbox pattern for notifications and payments.
- Identity is separate from membership. A user can belong to several schools.
- Host header picks the school's portal. It never grants access. Cookies are host-only.
- ORM: undecided (Prisma or Drizzle). Research below.

## Phases
0 Foundations, 1 Tenancy and identity, 2 Roster, 3 Daily ops, 4 Results, 5 Fees,
6 Admissions, 7 AI layer. See `docs/EDUFLOWS_REBUILD_PLAN.md`.

## AI layer (phase 7, context only, do not build yet)
Lesson notes grounded in confirmed schemes of work for Nigerian state and national curricula,
seeded by a superadmin. Teachers edit, then submit to school admin for review. Teacher edits
feed back as improvement signals. First slice: JSS1 Basic Science and Mathematics. Exam
bodies to align with: WAEC, NECO, JAMB, BECE. No student personal data goes into prompts.

## Working rules
Follow `AGENTS.md`. One phase at a time. Do not add features, tables, or dependencies
that were not requested.

---

## Part 2: Research prompt (Planning mode, no code changes)

Read `docs/PROJECT_CONTEXT.md` and `AGENTS.md`. Do not write or change any code.

Research these four questions using current official documentation first. Write the findings
to `docs/research/phase-0-1.md`. For every finding give the source link, say whether it is a
fact from documentation or your opinion, and mark confidence (high, medium, low). If you cannot
confirm something, say so instead of guessing. Keep the file under two pages.

1. **Supabase with server-side Postgres access and RLS.** Which database roles exist, which of
   them bypass RLS, and how do I create an app role that cannot? How do the pooler modes
   (transaction vs session) interact with `SET LOCAL` inside a transaction? Which connection
   string should migrations use and which should the app use? How do I make sure the
   auto-generated data API cannot expose my tables?
2. **Prisma vs Drizzle for per-request RLS** (set `app.tenant_id` inside a transaction on every
   request). Show the pattern each one needs and recommend one for a solo developer.
3. **Wildcard subdomains on Vercel** (`*.domain`). What are the DNS and nameserver
   requirements, how do I read the subdomain in Next.js middleware, and what are the pitfalls
   for cookies and certificates?
4. **Auth for this model**: login by phone number with OTP, optional email, multi-school
   memberships, host-only cookies, revocable sessions. Compare Better Auth and Auth.js (and
   rolling a thin custom layer) for fit and risk. Recommend one.

End with a short list of open questions for me. Then stop and wait.

---

## Part 3: Phase 0 planning prompt (Planning mode)

Read `docs/PROJECT_CONTEXT.md`, `AGENTS.md`, and `docs/research/phase-0-1.md`.

Produce an implementation plan for **Phase 0 only**. Do not plan or build any later phase.

Phase 0 scope:
- project scaffold and folder map (`src/server/db/`, `ai/`, `admin/`)
- two database roles (migration owner and app role without RLS bypass)
- `withTenant()` helper skeleton
- lint rules: no raw database client import outside `db/`, no model SDK import outside
  `ai/gateway.ts`
- CI: typecheck, lint, format check, unit tests, database tests against a throwaway Postgres,
  build with a bundle-size limit
- seed script with a fixed random seed, Nigerian-locale fake data, a guard that refuses to run
  against production, and a helper that creates two fake schools for isolation tests
- Vercel region `lhr1`

The plan must list the files to create, the commands to run, and how each step is verified.
Flag anything you are unsure about, and any dependency you want to add with the reason.
Ask me questions before assuming. Wait for my approval before changing any file.

---

## Review checklist for the plan (for you, not the agent)

- [ ] Nothing from Phase 1 or later is in the plan
- [ ] No dependency added without a stated reason
- [ ] App role cannot bypass RLS; migrations use a separate role
- [ ] Seed script refuses to run on production
- [ ] CI checks match the list above
- [ ] Region is `lhr1` and matches the database
