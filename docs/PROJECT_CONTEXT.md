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

## Stack decisions
- TypeScript modular monolith, Next.js, one Postgres (Supabase, London region).
- Vercel functions in `lhr1`, same region as the database.
- Tenant isolation by Postgres row-level security, enforced in the database, not only in code.
- Jobs in Postgres (`pg-boss` on a dedicated `lhr` worker in Phase 3+), no Redis for now. Outbox pattern for notifications and payments.
- Identity is separate from membership. A user can belong to several schools.
- Host header picks the school's portal. It never grants access. Cookies are host-only.
- ORM: **Drizzle ORM** (`postgres.js` with `prepare: false` for Supavisor transaction mode).
- Auth (Phase 1): **Better Auth** (core + `phoneNumber` plugin + custom `memberships` table).
- Server modules: `src/server/db/`, `src/server/ai/`, `src/server/admin/`.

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
