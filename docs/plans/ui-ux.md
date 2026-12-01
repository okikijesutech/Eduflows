# UI/UX & Styling Implementation Plan — EduFlows

> Grounded in `docs/research/ui-ux.md` and `AGENTS.md`.
> Wait for user approval before installing packages or editing code.

---

## 1. Proposed Dependencies (with reasons)

### Dev Dependencies (0 kB client JS)
- `tailwindcss`, `@tailwindcss/postcss`, `postcss` — Tailwind CSS v4 CSS-first styling engine.

*(No client icon libraries or heavy UI component kits—we will use tiny inline SVGs and semantic HTML.)*

---

## 2. Design System & Shell

### `postcss.config.mjs` & `src/app/globals.css`
- Configure `@tailwindcss/postcss` and `@import "tailwindcss";`.
- Define `@theme` tokens (light-only, high-contrast academic palette: slate neutrals, indigo primary `#4338ca`, emerald/amber/rose status tokens, `system-ui` font stack).
- Add `@media print` rules (`print:hidden` for nav bars, clean page margins for report cards).

### Reusable Primitives (`src/components/ui/`)
- `Card`, `Badge`, `Button` (`min-h-[48px]`, clear `:focus-visible` ring), `Field` (`16px` input text to prevent iOS zoom, explicit `<label>`), `EmptyState`, `Skeleton`.

### Role-Tailored Portal Shell (`src/components/portal/portal-shell.tsx`)
- **Desktop (`md:`):** Clean top bar + compact left sidebar with school name & role badge.
- **Mobile (`< md`):** **Fixed bottom tab bar** (`print:hidden`) with **4–5 items max** and **always-visible 1-word labels** + inline SVG icons:
  - **Admin:** `Home`, `Roster`, `Fees`, `Results`, `More` (opens drawer/menu for `Attendance`, `Admissions`, `Announcements`, `Lessons`).
  - **Teacher:** `Home`, `Attend`, `Results`, `Lessons`, `Notices`.
  - **Parent / Student:** `Home`, `Results`, `Fees`, `Notices`.

---

## 3. Performance, Lazy Loading & Perceived Speed
- Add `src/app/school/[slug]/portal/loading.tsx` skeleton so 2G/3G navigations render immediately.
- Use `next/dynamic` for interactive client islands (`CsvUploadForm`, `AttendanceSyncStatus`) so non-active routes don't pay their JS cost.
- Explicit `width`/`height` on school logo/stamp images in `/portal/results` (`CLS <= 0.1`).

---

## 4. Pages to Upgrade
1. `src/app/page.tsx` — Clean EduFlows platform root page.
2. `src/app/school/[slug]/page.tsx` — Public school landing page (school name, motto/CTA cards for Portal Sign In & Admissions).
3. `src/app/school/[slug]/login/` — Mobile-first Phone OTP card (`inputMode="numeric"` for 6-digit OTP).
4. `src/app/school/[slug]/apply/` — Mobile-first public admissions form.
5. `src/app/school/[slug]/portal/` — Role-tailored dashboard + `loading.tsx` + all 7 sub-pages (`roster`, `attendance`, `announcements`, `results`, `fees`, `admissions`, `lessons`) wrapped in `PortalShell`.

---

## 5. Verification Plan
1. `pnpm typecheck && pnpm lint && pnpm format:check`
2. `pnpm test:unit` (all 26+ unit tests pass)
3. `pnpm build && pnpm check:bundle` (confirm client JS remains `< 200 kB` gzipped)
4. `pnpm test:db` (confirm zero regressions across all 8 DB isolation suites)
