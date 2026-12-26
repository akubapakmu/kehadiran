# Arsip prompt perombakan UI

Prompt ini dipakai pada sesi perombakan tampilan Gerbang pagi. Pekerjaan itu sudah masuk `main`. Jangan menempel blok ini ke sesi baru.

Isi di bawah dipertahankan sebagai catatan sejarah. Beberapa syarat di dalamnya sudah usang: logo landscape PRIMA sudah ada, absensi kelas, rekap, dan unduhan sudah jalan, dan `PRODUCT.md` serta `DESIGN.md` sudah ditulis.

Untuk pekerjaan berikutnya, mulai dari [Konteks](../CONTEXT.md) dan [Daftar tugas](../TASKS.md).

```text
You are implementing a full visual and product-surface overhaul of the school attendance app in this repository.

Repository: arumiworks/kehadiran (also referenced as akubapakmu/kehadiran in older docs).
Product: PRIMA Absensi for SMP Negeri 1 Dawe Kudus.
This is an internal staff tool. Students have no accounts. The UI language is Indonesian.

## Mission

Overhaul the repository so the shipped product, design documentation, illustrations, and release artifacts follow:

- the agent skills in `.agents/skills/`
- the illustration agent in `.agents/illustration/`

Do not replace the working application with marketing mockups. Several skills output standalone HTML files under `out/`. Those files are planning or presentation artifacts. The product itself stays a React + Hono application.

Grok Image, or the session image tool, is available for illustration and supporting visuals. Use it only through `.agents/illustration/SKILL.md`. Image generation does not replace layout, components, the school emblem, QR codes, or real screenshots.

## Read first

Skills:

- `.agents/skills/impeccable/SKILL.md` and the references it tells you to load
- `.agents/skills/deslopify-ui/SKILL.md` and `references/patterns.md`
- `.agents/skills/saas-dashboard/SKILL.md`
- `.agents/skills/low-res-mockup/SKILL.md`
- `.agents/skills/landing-page/SKILL.md`
- `.agents/skills/bento-features/SKILL.md`
- `.agents/skills/saas-logo/SKILL.md`
- `.agents/skills/og-image/SKILL.md`
- `.agents/skills/og-image-animated/SKILL.md`
- `.agents/skills/og-image-live/SKILL.md`
- `.agents/skills/write-changelog/SKILL.md` and its references
- `.agents/skills/product-demo/SKILL.md`
- `.agents/skills/narrated-feature-video/SKILL.md`
- `.agents/skills/website-scroll/SKILL.md`
- `.agents/skills/article-image/SKILL.md`
- `.agents/skills/pulse-repo-stats/SKILL.md`
- `.agents/skills/website-screenshot-reel/SKILL.md`
- `.agents/skills/bahasa-indonesia-plain/SKILL.md`

Illustration agent:

- `.agents/illustration/README.md`
- `.agents/illustration/SKILL.md`
- `.agents/illustration/prompt.md`
- `.agents/illustration/references/catalog.md`
- `.agents/illustration/references/constraints.md`

Product truth:

- `AGENTS.md`
- `docs/agent/README.md`
- `docs/agent/CONTEXT.md`
- `docs/agent/DECISIONS.md` (decisions through D-41 are final)
- `docs/agent/TASKS.md`
- `docs/absensi/rancangan.md`
- `README.md`
- Current UI: `src/web/styles.css`, `src/web/router.tsx`, `src/web/components/layout/app-shell.tsx`, `src/web/components/ui/*`, `src/web/routes/*`, `index.html`

## Precedence when instructions conflict

1. User decisions in `docs/agent/DECISIONS.md` win.
2. Impeccable: the brief wins. School brand, Indonesian copy, roles, and attendance rules are the brief.
3. All user-facing copy follows `.agents/skills/bahasa-indonesia-plain/SKILL.md`. Address staff as "Anda". Use sentence case. Keep official names such as PRIMA Absensi, NISN, and QR. Do not use the skill's informal "kamu" or "Yuk" examples in this staff app.
4. For any shipped screen, `deslopify-ui`, Impeccable craft-floor, and `.agents/illustration/references/constraints.md` win over decorative defaults in `landing-page` and `bento-features`.
5. `saas-dashboard`, `landing-page`, `bento-features`, and `low-res-mockup` may produce HTML under `out/`. Recreate the chosen structure in the real React app. Do not ship Tailwind CDN pages as the product.
6. If a skill would invent proof, replace the school emblem, draw a fake QR code, or show a feature the code does not have, skip that output and record why.

## Hard constraints

Keep all of the following:

- Single-package repo: `src/web`, `src/worker`, `src/shared`
- pnpm, Biome, Vitest, Node >= 26, GitHub Actions on Node 26
- Hono 5, Hono RPC (`hc<AppType>`), Zod, `jose` sessions + CSRF
- Firestore REST + Firebase Auth, Cloudflare R2 binding `STORAGE`
- React 19, Vite, TanStack Router / Query / Table, Tailwind CSS v4, shadcn/ui + Radix, Hugeicons, React Hook Form, Sonner
- Existing API contracts, RBAC, attendance rules, XLSX import, QR cards, scanner behavior
- Square school emblem at `public/brand/logo-smp-1-dawe-square.jpg` as favicon, BrandMark fallback, and QR-card fallback until Admin uploads an R2 logo
- Landscape PRIMA logo is still missing. Do not invent one with an image model. Leave a clear TODO for the user.
- Do not run `saas-logo`, and do not ask Grok Image, to replace the school emblem or favicon.
- Use only fictional sample students and staff in UI, logs, screenshots, videos, changelog covers, and OG cards.
- Do not implement ABS-08 correction/recap or ABS-09 exports in this overhaul unless a screen cannot be redesigned without a tiny presentational stub. Placeholder pages may be redesigned, and they must still say the feature is not available yet.
- Do not change Worker authorization, Firestore schemas, or attendance write paths except where a UI bug forces a minimal fix. If you must touch backend code, keep behavior identical and add or adjust tests.
- Do not commit `out/`, secrets, or real student data.

## What Grok Image may and may not make

May make, and only after the visual world is chosen:

- Empty-state and blocked-state illustrations listed as allowed in `.agents/illustration/references/catalog.md`
- One login scene, only if the approved visual world asks for it
- Supporting background or object layers for the OG card and changelog cover
- Raster plates that Impeccable marks as `plate`, `image`, or `texture` after a composition is approved

May not make:

- School emblem, favicon, apple touch icon, or PRIMA landscape logo
- QR codes, NISN strings, or student ID cards meant to be scanned
- Faces or photos of students or staff
- Screenshots of tables, forms, scan results, or recap numbers
- Illustrations that imply ABS-08 or ABS-09 already works
- Decorative art on the duty-teacher scan result, where name, class, and status must stay dominant

Follow the illustration agent loop: pick one catalog row, fill `.agents/illustration/prompt.md`, save the exact prompt, generate 2 or 3 candidates into `out/illustration/drafts/`, reject bad text, faces, fake logos, and fake QR codes, then ship only the accepted file to `public/illustrations/` with a matching `.json` provenance file. Indonesian UI text stays in code. Every image needs alt text, and the empty-state sentence must still explain the next step if the image fails to load.

If the session has no image tool, write the filled prompts to `out/illustration/prompts/` and continue the UI work without blocking on pictures.

## Skill-by-skill work plan

### 0. Session setup

Follow `docs/agent/README.md`. Create a feature branch.

Run Impeccable setup exactly as the skill requires:

    .agents/skills/impeccable/scripts/impeccable context

There is no `PRODUCT.md` and no `DESIGN.md` until this session writes them. Follow Impeccable `init`, then new-work for a replacement visual world. This request is a redesign of the whole product UI.

Write `PRODUCT.md` from repository truth: one school, five staff roles, QR arrival scan, manual NISN with reason, student records, later homeroom correction and recap. Platform is web, used on a duty-teacher phone in a bright school corridor and on a TU or admin laptop.

Ask only questions that the repo does not already answer. If the session is unattended, infer from the decision log, label inferences in `PRODUCT.md`, and disclose that in the first status note.

Then run the Impeccable new-work world flow, including `concept-seed` when the skill requires it. Record the chosen world in `DESIGN.md` and `.impeccable/design.json`.

If Impeccable opens a composition round and an image tool exists, use that tool for the three direction comps. Those comps are approval artifacts under `.impeccable/mocks/`. Do not ship a comp as the UI. Do not start illustration production until the world, and the composition when a comp round ran, is settled.

Visual direction constraints that are already decided:

- Light UI. Staff use this outdoors and in classrooms.
- Keep the school navy already in tokens (`#14496b`) unless the committed world replaces it with a documented school-derived palette. Status colors must mean attendance status.
- Keep Plus Jakarta Sans, already self-hosted in `public/fonts/`.
- Keep Hugeicons.
- Indonesian copy. No English marketing voice in the staff UI.
- Rewrite every visible string with the plain-language skill: active verbs on buttons, sentence case, short sentences, errors that say what happened and what to do next, empty states that name the next step. Dates look like "4 Juni 2026". Times look like "10.00".
- After the copy pass, review the screens with the skill's RASA check.

### 1. Low-res structure pass (`low-res-mockup`)

Before rewriting React screens, generate grey wireframes under `out/low-res-mockup/` for:

- `/login` including first-admin bootstrap
- App shell, desktop and mobile drawer
- `/` home, with role emphasis for duty teacher, homeroom teacher, TU, headmaster, and admin
- `/scan` including camera, result, recent scans, manual NISN
- `/students` including table, class dialog, import preview, QR card actions
- `/admin` settings and staff
- `/attendance` and `/reports` as honest unfinished screens

Use these only to lock hierarchy. Do not commit `out/`.

### 2. Information architecture (`saas-dashboard`)

Apply the skill's product questions to this app. Do not paste its zinc starter over the school UI.

Core objects: student, class, attendance day, scan event, staff account, school settings.

First action by role:

- Duty teacher: scan the next student. `/scan` is the primary surface.
- Homeroom teacher: see today's class attendance. Until ABS-08 ships, home should send them to the unfinished attendance screen without fake rows.
- TU: find and maintain student records. `/students` is a table because staff compare many students and filter.
- Headmaster: recap. Until ABS-09 ships, do not invent charts.
- Admin: school settings and staff accounts.

Home (`/`) should answer what the signed-in staff member does now. Remove developer health details from the staff home. Those belong in admin or a local-only diagnostic.

Sidebar labels stay: Beranda, Pindai QR, Absensi Kelas, Data Siswa, Rekap, Administrasi. Hide items the role cannot open.

The real app must keep honest empty, loading, error, permission, camera-denied, offline, and holiday states. Allowed illustrations may support those states after the visual world is set. The sentence and the next action stay in text.

### 3. Rebuild the shipped UI in React

Redesign these surfaces in the existing stack. Keep routes, auth gates, and data hooks unless a rename is required for clarity.

1. Login and bootstrap. Landscape logo slot stays empty or uses the square emblem until the real PRIMA file exists. Username/password and Google sign-in stay.
2. App shell. Desktop sidebar and mobile drawer. Touch targets usable on a phone.
3. Home. Role-specific next action and the school-day facts staff actually use. No ABS task IDs and no stack health in user-facing copy.
4. Scan. Camera start/stop, device picker, result card, Web Audio tones, 3-second cooldown, offline retry, last 20 scans, manual NISN with required reason. Result readable while the next student steps up.
5. Students. TanStack Table, create/edit/deactivate, bulk move, XLSX import diff, QR PDF/PNG. Keep NISN as text.
6. Admin. School settings, holidays, staff CRUD, homeroom assignment, logo upload.
7. Attendance and reports placeholders. Clear unfinished states. No fake attendance tables or fake recap numbers.

Also redesign shared primitives in `src/web/components/ui/` so they match `DESIGN.md`.

Update QR card rendering in `src/web/lib/student-qr-cards.ts` only as needed so printed cards still use the school mark and stay KTP size. QR modules stay generated by `qrcode`.

### 4. Illustration pass

After `DESIGN.md` exists, and after any required composition approval:

1. Read the illustration catalog and constraints.
2. Produce only the allowed rows that the redesigned screens actually use.
3. Prefer no illustration over a weak one. A clear empty-state sentence is enough when the picture does not help the next action.
4. Wire accepted files from `public/illustrations/` into the matching empty or blocked states.
5. Do not illustrate `/attendance` or `/reports` as if those features were finished.

### 5. Public and share surfaces

Unauthenticated visitors hit `/login`.

- Do not add a public landing page with invented testimonials, customer logos, or usage numbers.
- If the login page needs a short explanation, keep it on `/login`: school name, what staff do here, and the sign-in form. No student data.
- `landing-page` and `bento-features` may explore that composition under `out/`. The shipped page must be React and light.
- Skip `article-image`, `website-screenshot-reel`, and `pulse-repo-stats`.

### 6. Deslop and Impeccable finish

After the React screens and any accepted illustrations exist:

1. Screenshot before/after into `out/deslopify-ui/` for login, home, scan, students, admin, and the mobile shell.
2. Audit all 21 patterns in `deslopify-ui/references/patterns.md`.
3. Fix every hit that does not do a real job.
4. Body text contrast at least 4.5:1.
5. Run Impeccable `audit`, `adapt`, `clarify`, `harden`, and `polish`.
6. Run `.agents/skills/impeccable/scripts/impeccable detect --json --changed`.
7. Re-check desktop 1280x800 and mobile 390x844, including keyboard focus, empty states, and error states.

User-facing copy must not mention ABS IDs, Firestore, R2, Hono, or task status. Recheck every rewritten string against `.agents/skills/bahasa-indonesia-plain/SKILL.md`.

### 7. Share card (`og-image`)

Build a static OG card from the real login or app shell, using fictional staff data only.

- Render route such as `/og/login`, `noindex`.
- Capture 1200x630 at 2x with the skill script.
- Put the PNG in `public/` and wire `og:*` and `twitter:*` in `index.html`.
- Show only UI that exists after this overhaul.
- An illustration may sit behind or beside that real UI. It must not replace the product shot.

Then, only if the static card is correct, `og-image-animated` and optionally `og-image-live` may produce motion files under `out/`. `og:image` stays the static PNG. A live card may animate only a real behavior, such as a scan result appearing.

### 8. Changelog (`write-changelog`)

Start a staff-facing changelog and write one Indonesian note for this redesign.

- Cover what staff can do and where to find it.
- Leave CI, refactors, and skill installation out of the note.
- Cover image from the real redesigned UI. A catalog-allowed supporting illustration is optional.
- There is no `.paralect.json`.

### 9. Demo recordings

After the UI is stable and a local server is running:

- `product-demo`: one 10–40s clip of the duty-teacher scan path with a fictional student. If no demo login exists, record `/login` only and say the signed-in clip is blocked.
- `website-scroll`: `/login` only.
- `narrated-feature-video`: one clip of scan or student import, 25–60s. If the voice or video tools cannot run, report the missing tool.

Never record real school data. Generated illustrations are not a substitute for these recordings.

### 10. Documentation and agent context

Update `README.md`, `docs/agent/CONTEXT.md`, `docs/agent/PROGRESS.md`, `docs/agent/TASKS.md`, and `AGENTS.md` if the illustration or UI workflow changed. Add a decision row only for a new user choice. Keep `docs/absensi/rancangan.md` aligned if screen purpose changes. Do not reopen settled attendance rules.

## Verification

Run and report actual results:

    pnpm lint
    pnpm typecheck
    pnpm test
    pnpm build
    .agents/skills/impeccable/scripts/impeccable detect --json --changed

Browser-check, with fictional data:

- `/login` desktop and mobile, including bootstrap if the environment is empty
- signed-in home if local auth works
- `/scan` camera permission, denied camera, manual form validation
- `/students` table, filters, import dialog, QR actions, empty state
- `/admin`
- placeholder `/attendance` and `/reports`
- keyboard navigation, visible focus, and no horizontal overflow at 390px
- each shipped illustration: correct file, alt text, and readable fallback text

If Firebase, camera, or image generation cannot be exercised, say exactly what was not verified.

## Done when

- `PRODUCT.md` and `DESIGN.md` exist and match the shipped UI
- Every current staff screen is redesigned in React, including honest unfinished states
- School emblem remains the brand mark
- Every user-facing string follows the plain Indonesian skill and addresses staff as "Anda"
- Shipped illustrations match the catalog, have provenance files, and do not carry UI text
- Deslop audit is clean or remaining exceptions are justified
- Lint, typecheck, tests, and build pass
- OG tags point at a real PNG
- Changelog note exists
- Demo artifacts exist under `out/` or the missing runtime is named
- A pull request is open with screenshots of login, home, scan, students, and admin at desktop and mobile sizes

## Out of scope

- Replacing Hono, React, Firestore, or R2
- Generating a new school logo or a fake PRIMA landscape logo
- Building ABS-08 or ABS-09
- Publishing marketing claims the school did not provide
- Using generated images as QR codes, student photos, or attendance charts
```
