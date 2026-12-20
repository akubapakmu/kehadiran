# PRIMA Absensi SMP 1 Dawe Kudus

Aplikasi absensi kedatangan siswa. Guru piket memindai QR berisi NISN dengan kamera laptop atau HP. Sistem mencatat satu kehadiran per siswa per hari. Siswa cukup membawa QR.

Rancangan memakai React dan TanStack Table untuk antarmuka, Hono.js dengan TypeScript di Cloudflare Workers untuk API, serta Firebase Auth dan Firestore. Staf dapat mengunduh laporan PDF dan flyer JPG rekap harian sesuai izin.

## Jalankan fondasi lokal

Gunakan Node.js 22.12 atau yang lebih baru. Salin `.dev.vars.example` ke `.dev.vars` dan isi `FIREBASE_PROJECT_ID` dengan ID proyek pengembangan.

```sh
npm ci
npm run dev
```

Halaman utama memeriksa API Hono.js pada origin yang sama. Endpoint `/api/health` melaporkan status Worker dan apakah Project ID terisi. Status tersebut hanya memeriksa konfigurasi lokal. Gunakan `npm run build` untuk memastikan tipe TypeScript dan hasil build React serta Worker.

## Rancangan dan workflow

- [Rancangan aplikasi](docs/absensi/rancangan.md)
- [Keputusan wawancara](docs/agent/DECISIONS.md)
- [Cara kerja agen](docs/agent/README.md)
- [Daftar tugas dan kriteria penyelesaiannya](docs/agent/TASKS.md)
- [Skill Impeccable untuk Codex](.agents/skills/impeccable/SKILL.md)
