# Progres aplikasi absensi

## Sesi rancangan awal

| Pekerjaan          | Hasil                                                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Wawancara pertama  | Pengguna memilih pemindaian kedatangan, satu catatan sehari, pembagian akses awal, dan rancangan sebagai tahap pertama.                        |
| Wawancara lanjutan | Pengguna memilih satu sekolah dengan zona dan batas terlambat yang bisa diatur admin, serta username bebas dengan email Google yang diizinkan. |
| Kajian paralel     | Koordinator menggabungkan kajian Workers dan Firebase dengan kajian React, kamera QR, dan berkas dari dua subagen.                             |
| Rancangan          | Dokumen mencakup layar utama, batas akses, model data, alur pemindaian, dan kriteria penerimaan awal.                                          |
| Impeccable         | Distribusi Codex 4.13.16 dari commit `ba1ff6f68a9f5ac8b0ef3275214765a0ec41a83f` disiapkan beserta lisensi dan pemberitahuan.                   |

## Pilihan framework API

Pengguna memilih Hono.js. Rancangan, keputusan D-07, konteks sesi, dan tugas ABS-05 mencatat pilihan tersebut.

## Logo, kamera, tabel, dan ekspor

| Pekerjaan            | Hasil                                                                                                                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tujuan repo dan logo | Pengguna memilih `sigrak/spensada-kehadiran` dan memberikan rujukan logo persegi serta landscape.                                                                                     |
| Kamera dan tabel     | Rancangan mencakup webcam laptop, kamera HP, pengurutan, filter, dan halaman tabel.                                                                                                   |
| Ekspor               | Pengguna menyetujui flyer JPG harian berisi angka saja dan PDF untuk laporan serta data operasional. Hak unduh mengikuti izin TU, kepala sekolah, dan wali kelas.                     |
| Pemeriksaan          | Tautan lokal, tabel dokumen, ID tugas dan keputusan, serta berkas skill Impeccable cocok dengan distribusi resmi. Logo dicatat sebagai rujukan visual sampai berkas aslinya tersedia. |

## Lingkungan pengembangan dan pencatatan manual

Pengguna memilih proyek Firebase pengembangan yang sudah ada dan memberikan Project ID. Guru piket mendapat jalur input NISN manual dengan alasan tersimpan jika kamera gagal atau QR tertinggal.

## Fondasi lokal

- Siapkan aplikasi React dan Worker Hono.js dalam satu origin melalui Vite dan plugin Cloudflare.
- Muat Project ID dari `.dev.vars`. API status melaporkan apakah ID terisi tanpa mengirim nilai ID ke browser.
- Pemeriksaan lokal lulus. `npm run build` menghasilkan aset React dan Worker serta memeriksa TypeScript. Uji HTTP memastikan respons API dan rute 404. Chromium membuka hasil build dan menampilkan status Worker serta Project ID terisi.
- Pengujian Firebase langsung terhambat. Permintaan ke Firestore mendapat 403 dari proxy workspace, dan identitas Google belum tersedia di workspace.

## Serah terima sesi

Percobaan terakhir ke Google OAuth dan Firestore mendapat 403 dari proxy. Permintaan akses jaringan belum disetujui pada sesi ini. Pengujian dengan akun layanan masih tertunda. Git hanya menyimpan contoh konfigurasi. Mulai sesi baru dari [Konteks](CONTEXT.md) dan tugas ABS-05.

## Wawancara ulang tech stack, R2, dan konfigurasi repo

- Pengguna memutuskan ulang stack & konfigurasi repo melalui wawancara 3 tahap dan mencatat keputusan **D-14 hingga D-20** di [Keputusan](DECISIONS.md):
  - Repo resmi ditetapkan ke `akubapakmu/kehadiran` dengan 1 environment `production` + `local dev`.
  - Backend: Hono 5 + TypeScript di Cloudflare Workers, Zod + `@hono/zod-validator`, Hono RPC (`hc<AppType>`), `jose`, `date-fns` + `@date-fns/tz`, Cloud Firestore (REST + Service Account), dan Firebase Auth.
  - Storage: Cloudflare R2 (1 bucket privat per environment, nama bucket eksisting menunggu W-08), diakses penuh via Hono Worker untuk `school-assets/`, `exports/`, `imports/`, `students/`, dan `backups/`.
  - Frontend: React 19 + Vite 8 + TanStack Router, Query, dan Table + Tailwind CSS v4 + shadcn/ui + Radix UI + Hugeicons + React Hook Form + Sonner + `barcode-detector` (`zxing-wasm`) + `qrcode` + `exceljs` (lazy) + `jspdf`/`jspdf-autotable` + Canvas JPG.
  - Repo & Secret: single-package (`src/web`, `src/worker`, `src/shared`), `pnpm`, Biome, Vitest, GitHub Actions, skema `.dev.vars.example` + `.env.example`, validasi env Zod, dan skrip sync secret Cloudflare.
- Wawancara aturan operasional **W-03 hingga W-08** (ABS-04) selesai dan dicatat sebagai **D-21 hingga D-26** di [Keputusan](DECISIONS.md), termasuk inventaris 7 secret GitHub yang sudah tersedia di `akubapakmu/kehadiran`.

## Migrasi stack, R2, dan konfigurasi repo (ABS-13)

- Migrasi penuh ke `pnpm` (`pnpm-lock.yaml`, `pnpm-workspace.yaml` dengan `allowBuilds: { workerd: true, core-js: false }`, `.npmrc`), Biome 2.6 (`biome.json`), Vitest 5 (`vitest.config.ts`), dan GitHub Actions (`.github/workflows/ci.yml` & `.github/workflows/deploy.yml`).
- Konfigurasi `cloudflare.config.ts` dengan binding R2 privat `STORAGE` (membaca `R2_BUCKET_NAME`) serta deklarasi secret `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, dan `SESSION_SECRET`.
- Tambah kontrak bersama (`src/shared/domain.ts`, `src/shared/env.ts`), validasi env Worker & helper R2 aman (`src/worker/lib/env.ts`, `src/worker/lib/r2.ts`), dan Hono RPC `AppType` (`src/worker/index.ts`).
- Konfigurasi frontend React 19 + Vite 8 + Tailwind CSS v4 + shadcn/ui + Radix UI + Hugeicons + TanStack Router + TanStack Query + Sonner + Hono RPC client (`src/web/`).
- Sediakan `.dev.vars.example`, `.env.example`, dan `scripts/sync-cf-secrets.mjs` (menggunakan `cf workers secrets bulk-edit` via file temp `0600`).
- **Pemeriksaan aktual lulus:**
  - `pnpm lint`: 35 berkas diperiksa, 0 galat.
  - `pnpm typecheck` (`cf workers types && tsc --noEmit`): lulus tanpa galat.
  - `pnpm test`: 2 file, 11/11 tes lulus (`src/shared/__tests__/domain.test.ts` & `src/worker/__tests__/health.test.ts`).
  - `pnpm build`: bundle Worker (`204.26 kB`) dan aset React (`486.58 kB` JS, `20.57 kB` CSS) terbangun tanpa galat.
  - `SESSION_SECRET="..." pnpm secrets:sync -- --dry-run`: payload bulk-edit valid tanpa menampilkan nilai secret.
