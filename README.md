# PRIMA Absensi SMP 1 Dawe Kudus

Aplikasi absensi kedatangan siswa berbasis QR NISN. Guru piket memindai QR dengan kamera laptop atau HP, atau mencatat manual dengan alasan bila kamera atau kartu terkendala. Sistem menyimpan satu catatan kehadiran per siswa per hari sekolah.

Staf masuk dengan username dan kata sandi, atau akun Google yang diizinkan admin. Siswa tidak memakai aplikasi ini. Setelah masuk, beranda menampilkan tugas sesuai peran. Guru piket diarahkan ke pindai QR.

Wali kelas melihat dan mengoreksi catatan kelasnya. TU dan kepala sekolah membaca rekap. Staf mengunduh Excel, PDF, atau flyer JPG sesuai izin. Admin mengatur sekolah dan cadangan data.

## Tech stack

- **Backend dan hosting:** Hono 5 + TypeScript pada Cloudflare Workers (`cf` dan `@cloudflare/vite-plugin`, single-origin), validasi Zod + `@hono/zod-validator`, kontrak end-to-end Hono RPC, sesi via `jose`, zona waktu via `date-fns` + `@date-fns/tz`.
- **Database dan auth:** Cloud Firestore (REST API + Service Account dari Worker) dan Firebase Authentication.
- **Object storage:** Cloudflare R2 (1 bucket privat dengan binding `STORAGE`). Akses lewat Worker untuk `school-assets/`, `exports/`, `imports/`, dan `backups/`. Prefiks `students/` dicadangkan dan belum dipakai.
- **Frontend dan UI:** React 19 + Vite 8 + TanStack Router, TanStack Query, TanStack Table + Tailwind CSS v4 + shadcn/ui + Radix UI + Hugeicons + React Hook Form + Sonner.
- **QR dan ekspor:** `barcode-detector` (`zxing-wasm`), `qrcode`, `exceljs` (lazy), `jspdf` + `jspdf-autotable`, dan Canvas JPG.
- **Tooling repo:** `pnpm`, Biome, Vitest, dan GitHub Actions CI/CD. Node.js `>=26.0.0`.

## Menjalankan secara lokal

Gunakan Node.js `>=26.0.0` dan `pnpm >=10`.

1. Salin berkas contoh konfigurasi lokal (keduanya diabaikan oleh Git):

   ```sh
   cp .dev.vars.example .dev.vars
   cp .env.example .env.local
   ```

2. Isi secret di `.dev.vars` dan variabel Firebase di `.env.local`.
3. Pasang dependensi dan jalankan server pengembangan:

   ```sh
   pnpm install
   pnpm dev
   ```

## Perintah utama

| Perintah                                         | Fungsi                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------- |
| `pnpm dev`                                       | Menjalankan Vite + Cloudflare Worker lokal                          |
| `pnpm lint`                                      | Menjalankan pemeriksaan lint dan format Biome                       |
| `pnpm lint:fix`                                  | Memperbaiki lint dan format otomatis dengan Biome                   |
| `pnpm typecheck`                                 | Regenerasi tipe Cloudflare (`cf workers types`) dan cek TypeScript  |
| `pnpm test`                                      | Menjalankan seluruh unit test Vitest                                |
| `pnpm build`                                     | Membangun bundle React + Worker dan memeriksa TypeScript            |
| `pnpm secrets:sync -- --from-dev-vars --dry-run` | Uji dry-run sinkronisasi secret ke Cloudflare Workers               |
| `pnpm run cf:deploy`                             | Membangun dan mendeploy Worker + secret secara atomik ke Cloudflare |

## Konfigurasi secret GitHub dan Cloudflare

Seluruh 13 secret berikut sudah terpasang di GitHub Repository Secrets `akubapakmu/kehadiran` dan terhubung otomatis di `.github/workflows/deploy.yml`:

| Secret                                                                                                   | Lokasi                          | Fungsi                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`                                                                                   | GitHub Secret                   | Autentikasi `cf deploy` dan sync secret di CI/CD                                                                                               |
| `R2_ACCOUNT_ID`                                                                                          | GitHub Secret                   | Dipakai sebagai `CLOUDFLARE_ACCOUNT_ID` untuk deploy Worker dan R2                                                                             |
| `R2_BUCKET_NAME`                                                                                         | GitHub Secret                   | Nama bucket R2 production yang dibaca `cloudflare.config.ts`                                                                                   |
| `FIREBASE_SERVICE_ACCOUNT_JSON`                                                                          | GitHub Secret dan Worker Secret | Kredensial akun layanan Firestore REST di Worker                                                                                               |
| `FIREBASE_WEB_API_KEY`                                                                                   | GitHub Secret dan Worker Secret | Login username + kata sandi via Firebase Identity Toolkit                                                                                      |
| `SESSION_SECRET`                                                                                         | GitHub Secret dan Worker Secret | Secret acak minimal 32 karakter untuk signing sesi dan CSRF (`jose`)                                                                           |
| `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` | GitHub Secret (build Vite)      | Konfigurasi Firebase Web SDK untuk tombol Masuk dengan Google (`VITE_FIREBASE_PROJECT_ID` juga dipakai sebagai fallback `FIREBASE_PROJECT_ID`) |
| `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`                                                | GitHub Secret                   | Kredensial S3-compatible R2 (cadangan atau tooling eksternal)                                                                                  |

## Dokumen

- [Rancangan aplikasi](docs/absensi/rancangan.md)
- [Konteks sesi](docs/agent/CONTEXT.md)
- [Keputusan](docs/agent/DECISIONS.md)
- [Daftar tugas dan sisa pekerjaan](docs/agent/TASKS.md)
- [Progres](docs/agent/PROGRESS.md)
- [Cara kerja agen](docs/agent/README.md)
- [Produk](PRODUCT.md)
- [Desain](DESIGN.md)
- [Skill Impeccable](.agents/skills/impeccable/SKILL.md)
- [Bahasa Indonesia lugas untuk UI](.agents/skills/bahasa-indonesia-plain/SKILL.md)
- [Agen ilustrasi dan visual](.agents/illustration/SKILL.md)
- [Catatan rilis tampilan Gerbang pagi](changelog/gerbang-pagi.mdx)
- [Catatan rilis absensi, rekap, dan unduhan](changelog/absensi-rekap-ekspor.mdx)
- [Gambar catatan rilis](docs/changelog_images.md)
- [Arsip prompt perombakan UI](docs/agent/prompts/ui-overhaul.md)
