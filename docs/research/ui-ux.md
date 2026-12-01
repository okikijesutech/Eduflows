# UI/UX & Styling Research — EduFlows

---

## 1. Styling Stack: Tailwind CSS v4 (CSS-First)

- **Architecture & bundle impact** *(Fact, Confidence: High — [Tailwind CSS Docs](https://tailwindcss.com/docs/guides/nextjs))*:
  - Tailwind v4 uses `@tailwindcss/postcss` and a single `@import "tailwindcss";` in `globals.css` with `@theme { ... }` CSS variables—no `tailwind.config.js` runtime overhead.
  - Zero runtime JS (`0 kB` added to the `200 kB` client JS budget); production CSS is typically **< 10 kB gzipped** and tree-shaken automatically.
- **Avoid heavy UI component libraries** *(Opinion, Confidence: High)*:
  - Avoid shipping large client-side component libraries (MUI, Ant Design, Chakra) that inflate JS bundles and slow down 1–2 GB RAM Android CPUs.
  - Use **Server Components** + semantic HTML (`<dialog>`, `<details>`, `<form>`, native `<input>` / `<select>`) styled with Tailwind v4 utilities and a small set of local primitives (`src/components/ui/`).

---

## 2. Lazy Loading, Streaming & Core Web Vitals (Next.js App Router)

- **Lazy loading (`next/dynamic`)** *(Fact, Confidence: High — [Next.js Lazy Loading Docs](https://nextjs.org/docs/app/guides/lazy-loading))*:
  - Keep heavy or conditional interactive islands (e.g., CSV upload dropzone, lesson-note editor, score-entry table) loaded via `next/dynamic` so initial route JS stays minimal.
- **Streaming & `loading.tsx`** *(Fact, Confidence: High — [Next.js Loading UI Docs](https://nextjs.org/docs/app/api-reference/file-conventions/loading))*:
  - Add `loading.tsx` skeletons and granular `<Suspense>` boundaries around slow DB queries so the navigation shell renders instantly on 2G/3G networks instead of showing a blank white screen.
- **Core Web Vitals targets** *(Fact, Confidence: High — [web.dev](https://web.dev/articles/vitals))*:
  - **LCP ≤ 2.5s:** System fonts (`system-ui`), no heavy hero assets, Server Component HTML.
  - **INP ≤ 200ms:** Minimal client JS, no long main-thread tasks, optimistic pending states (`Saving...`, `Queued offline`).
  - **CLS ≤ 0.1:** Explicit `width`/`height` on school logos/stamps and reserved space for status banners.

---

## 3. Mobile Forms, Touch Targets & Accessibility

- **Touch targets & spacing** *(Fact, Confidence: High — [web.dev](https://web.dev/articles/accessible-tap-targets))*:
  - Minimum **48×48 px** tap targets with **≥ 8 px** spacing between adjacent buttons/links.
  - Always preserve visible `:focus-visible` outlines for keyboard/accessibility users.
- **Mobile form ergonomics** *(Fact, Confidence: High — [web.dev](https://web.dev/learn/forms/mobile))*:
  - Use `type="tel"`, `inputMode="numeric"` (for OTPs/scores), `16px+` input font size (prevents iOS auto-zoom), generous internal padding, explicit `<label htmlFor=...>`, and inline contextual error messages.

---

## 4. Fixed Bottom Tab Bar Principles (Mobile Navigation)

- **Item count & labels** *(Fact, Confidence: High — [Nielsen Norman Group](https://www.nngroup.com/articles/mobile-navigation-bar/))*:
  - Limit to **3 to 5 primary items** (never horizontally scrollable). If an admin has >5 sections, use a **"More"** tab/drawer for secondary routes.
  - **Always show concise 1-word text labels** under every icon (never icon-only, and never hide inactive labels).
  - Reserve bottom tabs for **top-level navigation** only (keep actions like "Submit" or "Import" inline).
  - Highlight the active tab clearly, and hide the bar on distraction-free sub-flows (e.g., public `/apply`, `/login`, or `@media print` report cards).
- **Locked choices for EduFlows:**
  - Crisp **light theme only** (high contrast outdoors, simpler QA), **slate/indigo + emerald/amber/rose** status palette with optional per-school accent CSS variable, and **fixed bottom tab bar on mobile** (collapsing to a clean sidebar/top nav on `md:` desktop).
