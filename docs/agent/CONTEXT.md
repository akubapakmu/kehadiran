# Konteks sesi berikutnya

- Mulai dari [rancangan aplikasi](../absensi/rancangan.md), [keputusan](DECISIONS.md), dan [daftar tugas](TASKS.md).
- Rancangan dan fondasi lokal sudah tersedia. [ABS-05](TASKS.md) mencatat status integrasi Firebase. Pengguna ingin wawancara pada awal sesi untuk memutuskan pilihan bersama.
- Guru piket memindai saat kedatangan. Aplikasi menyimpan satu catatan per siswa per hari. Siswa tanpa akun.
- Versi awal untuk satu sekolah. Admin memilih zona waktu dan batas terlambat saat konfigurasi.
- Admin menetapkan username bebas dan email Google staf yang diizinkan.
- API memakai Hono.js dengan TypeScript pada Cloudflare Workers.
- Repo resmi aplikasi adalah [akubapakmu/kehadiran](https://github.com/akubapakmu/kehadiran) (1 environment `production` + `local dev`).
- Stack yang disepakati (D-14 s.d. D-20): single-package (`src/web`, `src/worker`, `src/shared`), `pnpm`, Biome, Vitest, GitHub Actions; backend Hono.js + Hono RPC + Zod + `jose` + `date-fns`/`@date-fns/tz` pada Cloudflare Workers; frontend React 19 + Vite 8 + TanStack Router, Query, dan Table + Tailwind CSS v4 + shadcn/ui + Radix UI + Hugeicons + React Hook Form + Sonner; database Cloud Firestore (REST/Service Account) + Firebase Auth; storage 1 bucket privat Cloudflare R2 (`STORAGE`, diakses penuh lewat Worker).
- Guru piket bisa memindai dari webcam laptop atau kamera HP (`barcode-detector` / `zxing-wasm` + `qrcode`). Tabel mendukung pengurutan dan filter melalui TanStack Table.
- Guru piket bisa mencatat dengan NISN dan alasan saat kamera gagal atau QR tertinggal. Pencatatan manual dan pemindaian memakai aturan satu catatan per hari yang sama.
- Wawancara aturan operasional (W-03 hingga W-08) selesai dan dicatat pada D-21 hingga D-26 di [DECISIONS.md](DECISIONS.md): XLSX dengan pratinjau diff untuk NISN duplikat, wali kelas bebas catat Izin/Sakit/Alfa (wajib alasan & audit, tanpa kunci otomatis), tepat jam batas = Hadir & scan hari libur ditolak otomatis, staf multi-peran dengan riwayat wali kelas sesuai periode/tahun ajaran aktif, dan Firestore Standard (`asia-southeast2`/`asia-southeast1`) dengan retensi minimal 3 tahun ajaran + backup R2.
- Seluruh 13 secret telah tersedia di GitHub Repository Secrets (`akubapakmu/kehadiran`): `CLOUDFLARE_API_TOKEN`, `FIREBASE_SERVICE_ACCOUNT_JSON`, `FIREBASE_WEB_API_KEY`, `SESSION_SECRET`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`, `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, dan `R2_SECRET_ACCESS_KEY`.
- Ikuti [README](../../README.md) untuk menjalankan aplikasi lokal dengan `pnpm`. Endpoint `/api/health` menunjukkan status Worker, R2 binding, dan kelengkapan env tanpa membocorkan nilai rahasia.
- Untuk melanjutkan ABS-05, periksa akses jaringan ke `oauth2.googleapis.com`, `firestore.googleapis.com`, dan `identitytoolkit.googleapis.com`. Setelah akses tersedia, gunakan kredensial Google yang berizin untuk memverifikasi proyek sebelum menyambungkan Firebase Auth dan Firestore.
- JPG adalah flyer rekap harian satu kelas atau semua kelas. Flyer memuat angka ringkasan tanpa nama atau NISN. PDF mencakup laporan dan data operasional sesuai akses. Hasil ekspor dan impor dapat diarsipkan ke R2.
- Dua logo ada di percakapan. Tempatkan berkas logo asli saat tersedia sebagai file di workspace atau di R2 (`school-assets/`). Gunakan logo PRIMA landscape untuk header dan lambang SMP 1 Dawe persegi untuk ikon.
- Gunakan data siswa contoh saat membuat contoh, menguji, atau meninjau perubahan.
