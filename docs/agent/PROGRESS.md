# Progres aplikasi absensi

## Keadaan sekarang

- ABS-01 sampai ABS-14 selesai. Rancangan, README, katalog ilustrasi, dan daftar tugas diselaraskan dengan kode yang sudah jalan.
- Sisa pekerjaan ada di [Daftar tugas](TASKS.md): ABS-15 uji lapangan kamera, ABS-16 pemeriksaan cetak di sekolah, ABS-17 pemulihan cadangan, ABS-18 keputusan prefiks `students/`.
- Bagian di bawah adalah catatan sesi sebelumnya. Pernyataan lama di bagian itu menggambarkan keadaan saat sesi itu berjalan.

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

## Implementasi ABS-05 + Pondasi Auth, RBAC, R2 Aset Sekolah & Administrasi

- Mencatat keputusan wawancara teknis awal **D-27 s.d. D-29** di [Keputusan](DECISIONS.md) (bootstrap Admin pertama sekali pakai, route R2 aset sekolah, dan sinkronisasi awal kelas wali pada form staf `/admin`).
- Menambahkan `firebase@13.5.1` (dengan `allowBuilds` eksplisit `@firebase/util: false`, `protobufjs: false` di `pnpm-workspace.yaml`), font self-hosted `Plus Jakarta Sans` variable WOFF2 (`public/fonts/`), favicon SVG inline (`index.html`), dan `firestore.rules` default-deny (`allow read, write: if false;`).
- **Kontrak bersama (`src/shared/`):** memperluas `domain.ts` (label peran, hari kerja, normalisasi, dan fungsi D-23 `evaluateArrivalStatus` & `isEffectiveSchoolDay`) serta menambah `schemas.ts` (skema Zod v4 tanpa `.default()`).
- **Backend Worker (`src/worker/`):**
  - `lib/firestore.ts`: OAuth2 Service Account token via `jose` Web Crypto RS256 (cache memori), codec tipe Firestore REST, `getDocument`, `setDocument`, `patchDocument`, `deleteDocument`, `runQuery`, dan transaksi atomik (`beginTransaction`, `commitTransaction`, `runTransaction`, `FirestoreConflictError`).
  - `lib/firebase-auth.ts`: Identity Toolkit REST (verifikasi sandi & upsert akun) serta verifikasi Firebase ID Token memakai JWKS Google via `jose`.
  - `lib/session.ts`, `lib/rate-limit.ts`, `lib/auth.ts`, `lib/school-data.ts`: cookie sesi terenkripsi `A256GCM` (`prima_session`, `prima_csrf`, `HttpOnly`, `Secure` di HTTPS, `SameSite=Lax`), proteksi CSRF + same-origin, pembatasan laju login gagal, middleware `requireAuth` & multi-role `requireRole`, serta helper `@date-fns/tz`.
  - Rute ter-chain pada `AppType` (`src/worker/index.ts`): `routes/auth.ts` (`GET /setup-status`, `POST /setup`, `POST /username`, `POST /google`, `POST /logout`), `routes/me.ts` (`GET /api/me`), `routes/admin.ts` (`GET/PUT /settings`, `GET/POST/DELETE /holidays`, `GET/POST/PATCH /staff`, `PUT /assets/school/:filename`), dan `routes/assets.ts` (`GET /api/assets/school/:filename`).
- **Frontend React (`src/web/`):**
  - Klien Hono RPC (`lib/api.ts` dengan `credentials: "include"` + header `x-csrf-token`), helper sesi (`lib/auth.ts`), dan loader lazy Firebase Auth Web SDK (`lib/firebase-auth.ts`).
  - Komponen UI (`input`, `label`, `checkbox`, `tabs`, `dialog`, `skeleton`, `brand-mark`), `AppShell` adaptif (sidebar desktop + drawer mobile Radix), layar `/login` (form username/sandi + toggle visibilitas sandi + tombol Google + setup Admin pertama), halaman Beranda (`/`), route guard per peran, dan `/admin` (tab **Pengaturan Sekolah** + kalender libur + unggah logo R2, serta tab **Akun Staf** dengan **TanStack Table v9**, filter/cari, pengurutan `aria-sort`, dan dialog tambah/ubah staf multi-peran).
- **Verifikasi aktual:**
  - `pnpm lint`: 65 berkas diperiksa, 0 galat, 0 peringatan (dijalankan ulang setelah perbaikan akhir dan pembaruan dokumen).
  - `pnpm typecheck`: lulus tanpa galat.
  - `pnpm test`: 4 file, 25/25 tes lulus (`domain.test.ts`, `health.test.ts`, `firestore.test.ts`, `auth-and-admin.test.ts`).
  - `pnpm build`: Worker bundle `441.08 kB` (`101.32 kB` gzip) dan aset React `716.22 kB` JS utama (`219.32 kB` gzip) + chunk lazy Firebase + `36.47 kB` CSS (`7.47 kB` gzip).
  - `impeccable detect --json --changed`: 0 galat struktural (hanya 2 peringatan `overused-font` untuk font inkumben `Plus Jakarta Sans`).
  - **Verifikasi browser (desktop `1280x800` & mobile `390x844`) dengan mock lokal & data staf contoh (`Rina Kusuma, S.Pd.`, `Budi Santoso, S.Pd.`, `Siti Rahmawati`, `Drs. Hendra Wijaya`):** layar `/login`, login `admin.rina` (`POST /api/auth/username` -> `200`), App Shell `/`, navigasi mobile drawer, tab **Pengaturan Sekolah** (daftar hari libur & konfigurasi), dan perbaikan UI (lebar filter `<select>` `"Semua status"` mobile, `aria-label` tombol tampilkan sandi, tanda baca toast, dan favicon SVG inline) terkonfirmasi rapi. Pada sesi webview browser sandbox, beberapa panggilan `fetch` lanjutan (`/api/admin/holidays`, `/api/admin/staff`, `/api/auth/logout`) dicegat `403` oleh proxy sandbox sebelum mencapai Worker (terkonfirmasi dari log Worker yang hanya mencatat `GET /api/me`, `GET /api/admin/settings`, dan `GET /api/admin/holidays` berstatus `200`).
  - Catatan lingkungan: `firebase@13.5.1` memunculkan peringatan engine non-blocking (`wanted node >=24.12.0`, runtime lokal `22.23.5`).
  - Uji asap langsung ke proyek Firebase live belum dijalankan di sandbox ini dan siap dieksekusi saat `.dev.vars` lokal diisi atau setelah push ke `main` disetujui pengguna.

## Implementasi Paralel ABS-06 (Data Siswa, Kelas, Impor XLSX, Kartu QR) & ABS-07 (Pemindai QR, Pencatatan Manual, Absensi Harian)

- Mencatat keputusan final **D-30 s.d. D-37** di [Keputusan](DECISIONS.md), mengaktifkan hook desain Impeccable (`.codex/hooks.json` & `.impeccable/config.json`), memperbarui `.gitignore` (`.impeccable/config.local.json`, `.impeccable/cache/`), dan menambahkan `fflate` untuk pengarsipan ZIP kartu QR PNG di browser.
- **Kontrak bersama & registrasi rute:**
  - `src/shared/students.ts`: skema Zod v4 tanpa `.default()` untuk `ClassRecord`, `ClassSummary`, `StudentRecord`, `StudentNisnIndexDoc`, CRUD kelas/siswa, `MoveStudentsInputSchema`, `StudentListQuerySchema`, `STUDENT_IMPORT_COLUMNS`, `ImportPreviewResult`, `ImportCommitResult`, dan `makeClassDocId`.
  - `src/shared/attendance.ts`: skema `AttendanceEntryRecord`, `ScanAttendanceInputSchema`, `ManualAttendanceInputSchema`, `AttendanceRecordResult`, `AttendanceRejectionCode`, dan `AttendanceTodayContext`.
  - `src/worker/lib/students.ts`: `findStudentByNisn(source, nisn)` yang mendukung pembacaan melalui `FirestoreClient` maupun di dalam `FirestoreTransactionContext`.
  - `src/worker/index.ts` & `src/web/router.tsx`: chaining `.route("/classes", classesRoutes)`, `.route("/students", studentsRoutes)`, `.route("/attendance", attendanceRoutes)` pada `AppType`, serta pemasangan `<StudentsPage />` (`/students`) dan `<ScanPage />` (`/scan`).
- **ABS-06 (Data Siswa, Kelas, Impor XLSX, Kartu QR):**
  - Backend (`src/worker/routes/classes.ts`, `src/worker/routes/students.ts`, `src/worker/lib/student-store.ts`, `src/worker/lib/student-import.ts`): CRUD kelas tahun ajaran aktif dengan sinkronisasi `classId`/`className` pada siswa & penugasan wali kelas saat rename; CRUD siswa dengan pemeliharaan indeks `studentNisns/{nisn}` secara atomik, guard hapus permanen `lastAttendanceDate === null` (D-32), pindah kelas massal `/api/students/move`, pencarian/filter/urut + paginasi cursor stabil; serta `POST /api/students/imports/preview` & `POST /api/students/imports/:id/commit` dengan staging R2 `imports/{importId}.json`, deteksi NISN ganda dalam berkas, perhitungan diff `before -> after`, pembuatan kelas baru otomatis, dan seleksi `updateNisns` (D-21 & D-30).
  - Frontend (`src/web/routes/students-page.tsx`, `src/web/routes/students/*`, `src/web/lib/student-xlsx.ts`, `src/web/lib/student-qr-cards.ts`): tabel **TanStack Table v9** dengan seleksi baris massal, filter cepat kelas, header urut `aria-sort`, paginasi cursor dua arah, dialog kelola kelas & tambah/ubah/hapus siswa, dialog impor XLSX (`exceljs` lazy dengan format teks `@` pada kolom `NISN` & `NIS`), serta generator kartu QR ukuran KTP `85,6 × 54 mm` berupa lembar PDF A4 (`jspdf` + `qrcode` lazy) dan PNG satuan/ZIP (`fflate` lazy) berisi lambang sekolah / fallback `BrandMark` dan QR murni 10 digit NISN (D-06 & D-31).
- **ABS-07 (Pemindai QR, Pencatatan Manual, Absensi Harian):**
  - Backend (`src/worker/routes/attendance.ts`, `src/worker/lib/attendance-store.ts`): `GET /api/attendance/today`, `POST /api/attendance/scans`, dan `POST /api/attendance/manual` khusus `duty_teacher` & `admin` (`403 FORBIDDEN` untuk peran lain), perhitungan tanggal & jam lokal sekolah dari waktu Worker (`@date-fns/tz`), aturan tepat jam batas = `present` & lewat batas = `late` serta penolakan hari libur/non-efektif `422 NOT_SCHOOL_DAY` (D-23), transaksi Firestore dengan retry konflik otomatis sehingga balapan pemindaian QR + input manual bersamaan menghasilkan tepat 1 catatan (`201 recorded` lalu `200 already_recorded`) sekaligus memperbarui `students/{id}.lastAttendanceDate`.
  - Frontend (`src/web/routes/scan-page.tsx`, `src/web/routes/scan/*`, `src/web/lib/scanner.ts`, `src/web/lib/scan-sound.ts`, `src/web/components/ui/textarea.tsx`): header konteks hari ini & ringkasan `Hadir`/`Terlambat`, pemindai kamera `getUserMedia` + `barcode-detector/ponyfill` lazy dengan pemilih kamera multi-perangkat dan pelepasan penuh track `MediaStream` (saat berhenti, ganti kamera, unmount, atau `visibilitychange`), pembedaan galat izin/perangkat/konteks HTTPS/QR non-NISN/jaringan putus (`"Hasil simpan belum dikonfirmasi"` + tombol **Coba lagi** idempoten), kartu hasil menonjolkan **Nama Siswa & Kelas** (`role="status"`, `aria-live="polite"`), synthesizer Web Audio 3 nada berbeda + jeda klien 3 detik per NISN (D-36), daftar 20 pemindaian terbaru, dan form **Catat Manual NISN** dengan alasan teks bebas wajib 3–300 karakter (D-35).
- **Verifikasi aktual:**
  - `pnpm lint`: 100 berkas diperiksa, 0 galat, 0 peringatan.
  - `pnpm typecheck`: lulus 0 galat (`cf workers types && tsc --noEmit`).
  - `pnpm test`: 9 berkas uji, **54/54 tes lulus** (`domain.test.ts`, `students.test.ts` shared, `attendance.test.ts` shared, `health.test.ts`, `firestore.test.ts`, `auth-and-admin.test.ts`, `classes.test.ts`, `students.test.ts` worker, `attendance.test.ts` worker).
  - `pnpm build`: bundle Worker (`522.43 kB`, `117.82 kB` gzip) dan aset klien React beserta chunk lazy terpisah untuk `exceljs`, `jspdf`, `barcode-detector` ponyfill, `qrcode`, dan `fflate` terbangun 0 galat.
  - `.agents/skills/impeccable/scripts/impeccable detect --json --changed`: `[]` (0 temuan).
  - **Verifikasi browser (Chrome DevTools MCP pada Vite + Workerd lokal dengan data contoh `Aisyah Putri Ramadhani` `0091234561`, `Bima Prasetyo` `0091234562`, `Citra Lestari` `0081234563`, `Dimas Saputra` `0081234564`, `Rina Kusuma, S.Pd.`):**
    - `/students` pada desktop (`1280x800`, `scrollWidth === 1280`) dan mobile (`390x844`, `scrollWidth === 390`): tabel siswa, filter cepat kelas, bar tindakan massal, dialog **Impor XLSX**, serta guard tombol **Hapus** yang hanya muncul pada siswa tanpa riwayat absensi terkonfirmasi rapi.
    - `/scan` pada desktop (`1280x800`, `scrollWidth === 1280`) dan mobile (`390x844`, `scrollWidth === 390`): tata letak berdampingan desktop & satu tangan mobile, pencatatan manual `Dimas Saputra` (`0081234564`) memperbarui kartu hasil utama (`Kelas 8B`), daftar **Pemindaian Terbaru Hari Ini**, hitungan ringkasan, serta langsung mengunci penghapusan permanen `Dimas Saputra` di `/students` sesuai D-32.

## Pemeriksaan Impeccable Doctor & Pemasangan `paralect/saas-skills`

- `.agents/skills/impeccable/scripts/impeccable doctor --json`: **`findings: []` (0 temuan / tidak ada drift)** setelah hook desain dipasang melalui `impeccable hooks on`.
- Memasang seluruh 16 skill dari `https://github.com/paralect/saas-skills` (commit `33aea9c781ed0fb58276d6d03c1ca017dac58ec5`, beserta berkas `LICENSE` MIT di tiap folder skill) ke dalam `.agents/skills/` dan menambahkan direktori keluaran `out/` ke `.gitignore` (D-38).

## Node.js 26, action CI Node 24, dan lambang persegi SMP 1 Dawe

- Workflow `.github/workflows/ci.yml` dan `.github/workflows/deploy.yml` memakai `actions/checkout@v7`, `pnpm/action-setup@v6`, `actions/setup-node@v7`, dan `node-version: "26"` (D-39). `package.json` `engines.node` menjadi `>=26.0.0`, plus `.nvmrc` `26`.
- Berkas asli lambang persegi disimpan di `public/brand/logo-smp-1-dawe-square.jpg`. `BrandMark`, favicon `/favicon.png`, apple-touch-icon, dan fallback kartu QR memakai aset itu bila `logoSquareKey` R2 kosong.
- Logo landscape PRIMA belum dikirim, sehingga ABS-11 tetap berjalan.

## Logo landscape PRIMA

- Pengguna mengirim berkas asli logo landscape. Berkas resmi ada di `public/brand/logo-prima-landscape.png` (D-46). Kanvas transparan di sekeliling gambar dipangkas agar logo rapat di halaman masuk; gambar merek tidak diubah.
- Halaman masuk dan kartu bagikan memakai logo landscape. Navigasi ringkas tetap memakai lambang persegi.
- Jika Admin belum mengunggah logo ke R2, aplikasi memakai berkas repo. PDF dan flyer akan memakai berkas yang sama pada ABS-09.
- ABS-11 selesai untuk pemasangan berkas resmi di aplikasi.
- Pemeriksaan: `pnpm lint`, `pnpm typecheck`, `pnpm test` 54/54, dan `pnpm build` lulus. Browser: `/login` desktop 1280x800 dan mobile 390x844 menampilkan logo landscape, kiriman username fiktif ditolak, fokus keyboard terlihat. Kartu `/og/login` menampilkan logo dan judul.

## Agen ilustrasi dan prompt perombakan UI

- Folder `.agents/illustration/` menyimpan skill, templat prompt, katalog visual, dan batasan merek serta privasi (D-40).
- Aset yang lolos tinjauan ditujukan ke `public/illustrations/`. Draf tetap di `out/illustration/`.
- Prompt sesi perombakan UI disimpan di `docs/agent/prompts/ui-overhaul.md` dan mewajibkan agen ilustrasi untuk gambar pendukung.

## Bahasa UI

- Skill bahasa Indonesia lugas dari pengguna disimpan di `.agents/skills/bahasa-indonesia-plain/SKILL.md` (D-41).
- Sapaan staf ditetapkan "Anda". Penulisan ulang seluruh teks layar ditunda ke sesi perombakan UI, supaya tidak bentrok dengan desain yang belum diganti.

## Perombakan UI Gerbang pagi

- Dunia visual Gerbang pagi dicatat di `DESIGN.md` dan `.impeccable/design.json` (D-45). `PRODUCT.md` ditulis dari keputusan D-01 hingga D-41.
- Layar masuk, shell, beranda, pindai, data siswa, administrasi, serta placeholder absensi dan rekap ditulis ulang di React. Rel navigasi memakai navy sekolah. Hasil pindai menonjolkan nama, kelas, dan status.
- Teks staf memakai Bahasa Indonesia lugas dan sapaan Anda. ID tugas, Firestore, R2, dan Hono tidak ditampilkan kepada staf.
- Ilustrasi yang lolos tinjauan: `empty-students`, `empty-classes`, `camera-denied`, `holiday`, dan `login-scene`, masing-masing dengan berkas asal JSON. Draf yang memuat tulisan atau lambang palsu ditolak.
- Kartu bagikan statis ada di `public/og-login.png`. Catatan rilis staf ada di `changelog/gerbang-pagi.mdx` dengan sampul `public/changelog/gerbang-pagi/cover.png`.
- Pemeriksaan aktual:
  - `pnpm lint`: lulus.
  - `pnpm typecheck`: lulus.
  - `pnpm test`: 9 berkas, 54/54 tes lulus.
  - `pnpm build`: lulus.
  - `impeccable detect --json --changed`: hanya peringatan font Plus Jakarta Sans yang diwajibkan brief, plus saran warna kartu QR yang sudah ada di palet.
  - Browser: `/login` desktop 1280x800 dan mobile 390x844, termasuk kirim username fiktif yang ditolak, fokus keyboard, dan tanpa overflow horizontal.
  - Layar setelah masuk belum diverifikasi di lingkungan ini karena `.dev.vars` tidak ada.
  - Demo: rekaman masuk ada di `out/product-demo/` dan `out/website-scroll/`. Video bernarasi belum dibuat karena Kokoro belum terpasang.

## ABS-08 koreksi wali kelas dan rekap kepala sekolah

- Keputusan rekomendasi sesi ini dicatat sebagai **D-47 sampai D-50**: izin daftar/koreksi/rekap dipisah dari pindai, koreksi hanya wali kelas aktif plus admin, alasan 3–300 karakter, koreksi hanya pada catatan yang sudah ada, Hadir dan Terlambat tidak tumpang tindih, ekspor tetap ABS-09.
- Kontrak bersama: `GET /api/attendance`, `PATCH /api/attendance/:date/:studentId`, `GET /api/reports/attendance`. Siswa tanpa catatan tampil sebagai belum ada catatan, bukan Alfa.
- Backend daftar dan koreksi memakai `classAssignments` untuk cakupan D-24, termasuk kunci kelas pendek. Koreksi dan audit `attendanceDays/{date}/entries/{studentId}/changes/{id}` ditulis dalam satu transaksi.
- UI `/attendance` dan `/reports` memakai TanStack Table v9, filter, urutan, dan paginasi. Rekap tidak menampilkan tombol unduh palsu; teksnya "Unduhan laporan belum tersedia."
- Beranda tidak lagi mengatakan koreksi atau rekap belum tersedia.
- Pemeriksaan aktual:
  - `pnpm lint`: 129 berkas, 0 galat.
  - `pnpm typecheck`: lulus.
  - `pnpm test`: 11 berkas, 71/71 tes lulus, termasuk RBAC daftar/koreksi/rekap, cakupan wali kelas D-24, alasan wajib, transaksi koreksi+audit, filter/urut/paginasi, dan rekap yang selaras dengan catatan fiktif Aisyah Putri Ramadhani, Bima Prasetyo, Citra Lestari, dan Dimas Saputra.
  - `pnpm build`: lulus.
  - `impeccable detect --json --changed`: `[]`.
  - Browser desktop 1280x800 dan mobile 390x844: `/login` tampil, kiriman `wali.rina` ditolak dengan "Username atau kata sandi tidak valid.", dan `/attendance`, `/reports`, `/scan`, `/students`, `/admin` mengalihkan ke `/login` tanpa overflow horizontal.
  - Pratinjau UI dengan sesi dan API tiruan, data fiktif Aisyah Putri Ramadhani, Bima Prasetyo, Citra Lestari, Dimas Saputra, dan Rina Kusuma, S.Pd.: tabel absensi, formulir koreksi, filter belum ada catatan, tampilan TU tanpa tombol koreksi, serta tabel rekap tanpa tombol unduh. Ini bukan login staf sungguhan.
  - Layar `/attendance` dan `/reports` dengan akun staf sungguhan tidak diverifikasi. `.dev.vars` tidak ada dan kata sandi staf tidak tersedia. Tidak ada hasil login yang dikarang.

## ABS-09 ekspor XLSX, PDF, dan flyer JPG

- Keputusan **D-51**: berkas dibuat di browser, angka sama dengan rekap, ekspor seluruh hasil filter, flyer tanpa nama/NISN, arsip R2 setelah unduhan.
- `limit=all` pada daftar absensi, rekap, dan siswa. `POST /api/exports` mengarsipkan berkas ke `exports/`.
- `/reports` mengunduh Excel, PDF, dan flyer JPG. `/attendance` mengunduh PDF laporan kelas. `/students` mengunduh PDF daftar siswa dan daftar kelas.
- Flyer memakai logo landscape PRIMA, tanggal, jumlah per status, dan ringkasan per kelas. Nama dan NISN tidak digambar.
- Pemeriksaan aktual:
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` 14 berkas 85/85, `pnpm build`: lulus.
  - `impeccable detect --json --changed`: `[]`.
  - Berkas contoh fiktif: rekap XLSX tanpa NISN; PDF rekap tanpa nama; PDF laporan kelas memuat Aisyah Putri Ramadhani, Bima Prasetyo, Citra Lestari, Dimas Saputra; flyer JPG semua kelas menampilkan Hadir 3, Terlambat 1, total kedatangan 4.
  - Browser: `/login` desktop dan mobile, kiriman `tu.siti` ditolak, rute terlindungi kembali ke `/login`.
  - Pratinjau sesi tiruan TU Siti Rahmawati pada 17 Agustus 2026: unduhan Excel, PDF rekap, flyer JPG, PDF laporan kelas, PDF daftar siswa, dan PDF daftar kelas. Flyer tanpa nama/NISN. PDF laporan kelas memuat Aisyah Putri Ramadhani dan Bima Prasetyo. Ini bukan login staf sungguhan.
  - Login staf sungguhan tidak diverifikasi karena `.dev.vars` dan kata sandi tidak tersedia.

## ABS-10 uji akses, kamera, tabel, impor, dan hasil cetak

- Empat uji paralel memakai akun staf fiktif: `uji.piket.abs10`, `uji.wali.abs10`, `uji.wali.lama.abs10`, `uji.tu.abs10`, `uji.kepsek.abs10`, `uji.admin.abs10`, dan `uji.nonaktif.abs10`. Akun admin sungguhan tidak diubah. Siswa fiktif: Aisyah Putri Ramadhani, Bima Prasetyo, Citra Lestari, Dimas Saputra, Eka Nonaktif Contoh, dan Fajar Contoh Impor.
- Akses peran lulus. Guru piket dapat memindai dan mencatat manual. Wali 7A hanya melihat 7A dan dapat mengoreksi. TU dan kepala sekolah melihat rekap tanpa tombol koreksi. TU ditolak di `/scan`. Permintaan ubah data tanpa CSRF ditolak. Akun nonaktif tidak mendapat sesi.
- Kamera: VM tidak punya perangkat video. Setelah Mulai kamera, layar menampilkan "Perangkat kamera tidak ditemukan" dan formulir manual tetap ada. Jaringan putus saat simpan manual menampilkan "Hasil simpan belum dikonfirmasi" dan tombol Coba lagi. Pemindaian QR fisik tidak dijalankan.
- Tabel dan impor lulus: filter, urutan, paginasi, NISN teks 10 digit, pratinjau impor, dan commit. Baris NISN rusak ditolak. Siswa baru tanpa catatan tampil sebagai belum ada catatan, bukan Alfa.
- Hasil cetak lulus setelah data dimuat. Rekap 18 Desember 2026: 7A Hadir 1, Terlambat 1, belum ada catatan 1; 8B Izin 1, Sakit 1; total kedatangan 2. Flyer dan PDF rekap tidak memuat nama atau NISN. PDF laporan kelas, daftar siswa, daftar kelas, dan kartu QR memuat data operasional sesuai izin.
- Perbaikan dari uji:
  - Rekap wali lama pada tanggal di luar masa tugas tidak lagi mencantumkan kelas di `visibleClasses`. Filter kelas itu ditolak 403.
  - Tombol unduh rekap nonaktif sampai data filter selesai dimuat, supaya flyer tidak memakai label "Kelas yang dipilih".
- Catatan yang tidak diubah: login akun nonaktif menjawab 401 dengan pesan yang sama seperti kata sandi salah, karena akun Auth ikut dinonaktifkan.
- Pemeriksaan aktual:
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` 14 berkas 85/85, `pnpm build`: lulus.
  - API live: scan ulang tidak menggandakan catatan, alasan manual kurang dari 3 karakter ditolak, NISN tidak terdaftar 404, siswa nonaktif 422.
  - Browser desktop 1280x800 dan mobile 390x844 dengan login staf fiktif: pindai, absensi wali, rekap TU, data siswa, dialog impor, dan penolakan TU di `/scan`. Halaman pindai mobile tidak meluber horizontal.

## Sisa ABS-10 kamera tiruan, catatan rilis, dan PRODUCT.md

- Keputusan **D-52**: pengguna memilih sisa uji kamera tiruan Chrome, catatan rilis absensi/rekap/ekspor, dan perapian `PRODUCT.md`.
- Login guru piket fiktif `uji.piket.abs10`. Akun admin sungguhan tidak dipakai.
- Kamera tiruan Chrome dengan berkas Y4M berisi QR NISN `0091234561`:
  - Desktop: setelah **Mulai kamera**, satu track `live`. Kartu hasil menampilkan Aisyah Putri Ramadhani, kelas 7A, NISN 0091234561, status Sudah tercatat / Terlambat. Pengiriman ulang tidak macet di **Memproses**.
  - **Berhenti** melepas track (`ended`) dan mengembalikan pratinjau idle. Jika berhenti saat simpan ulang, kartu hasil tetap selesai.
  - Pindah ke Beranda di viewport 390x844 melepas track.
  - Stub `NotAllowedError` menampilkan **Izin akses kamera ditolak**. Formulir manual tetap ada.
  - Pemilih **Pilih perangkat kamera** muncul setelah harness menambah **Kamera uji kedua**. Ganti perangkat melepas stream lama dan membuka stream baru. Chrome palsu hanya punya satu kamera nyata; label perangkat pertama adalah jalur berkas Y4M.
  - Membuka tab lain di VM ini tidak mengubah `document.visibilityState`. Peristiwa `visibilitychange` sintetis melepas track dan mengembalikan pratinjau idle.
- Catatan rilis `changelog/absensi-rekap-ekspor.mdx` menjelaskan absensi kelas, koreksi, rekap, dan unduhan. Sampul ada di `public/changelog/absensi-rekap-ekspor/cover.png` dari rute `/cover/absensi-rekap-ekspor`. `changelog/gerbang-pagi.mdx` tidak lagi mengatakan absensi dan rekap belum tersedia. `PRODUCT.md` mencatat unduhan TU dan kepala sekolah, keputusan sampai D-51, serta sisa uji lapangan kamera, cetak sekolah, dan cadangan R2.
- Pemeriksaan aktual: `pnpm lint`, `pnpm typecheck`, `pnpm test` 14 berkas 85/85, `pnpm build` lulus. `impeccable detect --json --changed`: `[]`.
- Yang belum diuji: kamera fisik laptop dan HP, izin kamera sungguhan di perangkat sekolah, dua kamera fisik, serta tab tersembunyi alami di browser sekolah.

## ABS-14 cadangan berkala data sekolah

- Keputusan **D-53**: pengguna meminta sisa pekerjaan dicek dan tugas berikutnya dikerjakan. Cadangan berkala D-17 dan D-25 dikerjakan sebagai ABS-14.
- Subagen paralel mengerjakan backend dan tab Administrasi di worktree terpisah. Koordinator menyatukan hasil di cabang `cursor/abs-14-cadangan-r2-fd60`.
- Admin fiktif `uji.admin.abs10` membuka tab **Cadangan data**, membuat cadangan, dan mengunduh **Daftar siswa CSV**. Akun admin sungguhan tidak dipakai. Siswa fiktif Aisyah Putri Ramadhani, NISN 0091234561, ada di salinan cadangan.
- TU fiktif `uji.tu.abs10` tidak melihat Administrasi. Membuka `/admin` menampilkan "Halaman ini tidak bisa dibuka." API cadangan menjawab 403.
- Cadangan harian memakai jadwal 22.00 Asia/Jakarta. Cadangan yang lebih tua dari 1095 hari dihapus. Pemulihan otomatis belum dibuat.
- Kontrak cadangan tinggal di `src/shared/domain.ts` karena server pengembangan belum memuat berkas bersama yang baru. `src/shared/backups.ts` mengekspor ulang kontrak itu.
- Pemeriksaan aktual:
  - `pnpm lint`, `pnpm typecheck`, `pnpm test` 16 berkas 93/93, `pnpm build`: lulus setelah uji cadangan harian ditambah.
  - `impeccable detect --json --changed`: `[]`.
  - API live: login admin 200, daftar cadangan 200, unduhan CSV 200 berisi Aisyah Putri Ramadhani dan NISN 0091234561. Login TU 200, daftar cadangan 403.
  - Browser desktop 1280x800 dan mobile 390x844: tab Cadangan data terlihat, cadangan dibuat, CSV diunduh, fokus keyboard terlihat, halaman HP tidak meluber horizontal. TU ditolak di `/admin`.
- Yang belum dikerjakan: pemulihan data dari cadangan, uji lapangan kamera laptop dan HP, serta pemeriksaan hasil cetak di sekolah.
