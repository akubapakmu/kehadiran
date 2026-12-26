# Changelog images

Render routes (`noindex`, not linked from the menu):

- `/cover/gerbang-pagi`
- `/cover/absensi-rekap-ekspor`

Files:

- Scene: `src/web/routes/changelog-cover-page.tsx`
- Notes: `changelog/gerbang-pagi.mdx`, `changelog/absensi-rekap-ekspor.mdx`
- Public covers: `public/changelog/gerbang-pagi/cover.png`, `public/changelog/absensi-rekap-ekspor/cover.png`

Recapture while the development server is running:

```sh
node .agents/skills/write-changelog/scripts/capture.mjs --url http://127.0.0.1:5173/cover/gerbang-pagi --out out/write-changelog/gerbang-pagi/cover.png --wait 3500
node .agents/skills/write-changelog/scripts/capture.mjs --url http://127.0.0.1:5173/cover/absensi-rekap-ekspor --out out/write-changelog/absensi-rekap-ekspor/cover.png --wait 3500
```

Copy the result to `public/changelog/<slug>/cover.png`.

Cover data is fictional:

- Gerbang pagi: Aisyah Putri Ramadhani, class 7A, NISN 0091234561.
- Attendance and recap: classes 7A and 7B on 4 June 2026. Present 34, Late 5, total arrivals 39, no record 3. Sample staff name: Rina Kusuma, S.Pd.

The share card uses the `/og/login` route and the file `public/og-login.png`.
