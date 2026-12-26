# Gambar catatan rilis

Rute render (`noindex`, tidak ditautkan dari menu):

- `/cover/gerbang-pagi`
- `/cover/absensi-rekap-ekspor`

Berkas:

- Adegan: `src/web/routes/changelog-cover-page.tsx`
- Catatan: `changelog/gerbang-pagi.mdx`, `changelog/absensi-rekap-ekspor.mdx`
- Sampul publik: `public/changelog/gerbang-pagi/cover.png`, `public/changelog/absensi-rekap-ekspor/cover.png`

Tangkap ulang saat server pengembangan berjalan:

```sh
node .agents/skills/write-changelog/scripts/capture.mjs --url http://127.0.0.1:5173/cover/gerbang-pagi --out out/write-changelog/gerbang-pagi/cover.png --wait 3500
node .agents/skills/write-changelog/scripts/capture.mjs --url http://127.0.0.1:5173/cover/absensi-rekap-ekspor --out out/write-changelog/absensi-rekap-ekspor/cover.png --wait 3500
```

Salin hasil ke `public/changelog/<slug>/cover.png`.

Data pada sampul fiktif:

- Gerbang pagi: Aisyah Putri Ramadhani, kelas 7A, NISN 0091234561.
- Absensi dan rekap: kelas 7A dan 7B pada 4 Juni 2026. Hadir 34, Terlambat 5, total kedatangan 39, belum ada catatan 3. Nama staf contoh: Rina Kusuma, S.Pd.

Kartu bagikan memakai rute `/og/login` dan berkas `public/og-login.png`.
