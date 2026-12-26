# Gambar catatan rilis

Rute render: `/cover/gerbang-pagi` (`noindex`, tidak ditautkan dari menu).

Berkas:

- Adegan: `src/web/routes/changelog-cover-page.tsx`
- Catatan: `changelog/gerbang-pagi.mdx`
- Sampul publik: `public/changelog/gerbang-pagi/cover.png`

Tangkap ulang saat server pengembangan berjalan:

```sh
node .agents/skills/write-changelog/scripts/capture.mjs --url http://127.0.0.1:5173/cover/gerbang-pagi --out out/write-changelog/gerbang-pagi/cover.png --wait 3500
```

Salin hasil ke `public/changelog/gerbang-pagi/cover.png`. Data pada sampul fiktif: Aisyah Putri Ramadhani, kelas 7A, NISN 0091234561.

Kartu bagikan memakai rute `/og/login` dan berkas `public/og-login.png`.
