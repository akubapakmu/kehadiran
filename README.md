# PRIMA Absensi SMP 1 Dawe Kudus

Aplikasi absensi kedatangan siswa. Guru piket memindai QR berisi NISN dengan kamera laptop atau HP. Sistem mencatat satu kehadiran per siswa per hari. Siswa cukup membawa QR.

Rancangan memakai React dan TanStack Table untuk antarmuka, Hono.js dengan TypeScript di Cloudflare Workers untuk API, serta Firebase Auth dan Firestore. Staf dapat mengunduh laporan PDF dan flyer JPG rekap harian sesuai izin.

## Jalankan fondasi lokal

Gunakan Node.js 22.12 atau yang lebih baru. Salin `.dev.vars.example` ke `.dev.vars` dan isi `FIREBASE_PROJECT_ID` dengan ID proyek pengembangan.

```sh
npm ci
npm run dev
```

Halaman utama memeriksa API Hono.js pada origin yang sama. Endpoint `/api/health` melaporkan status Worker dan apakah Project ID serta secret akun layanan terisi. Gunakan `npm run build` untuk memastikan tipe TypeScript dan hasil build React serta Worker.

## Sambungan Firestore

Buat akun layanan khusus pengembangan di Google Cloud IAM. Untuk pemeriksaan baca-saja, beri akun tersebut peran **Cloud Datastore Viewer** pada proyek pengembangan. Gunakan Project ID proyek tersebut untuk `FIREBASE_PROJECT_ID`.

Simpan isi JSON akun layanan dalam secret Worker bernama `FIREBASE_SERVICE_ACCOUNT_JSON`. Untuk satu kali pemeriksaan dari Codex Cloud, pasang nama yang sama sebagai secret environment. Jika memakai `.dev.vars` di komputer lokal, letakkan JSON pada satu baris dan apit nilainya dengan tanda kutip tunggal. Simpan kunci hanya di penyimpanan rahasia atau konfigurasi lokal yang diabaikan Git. [Secret Cloudflare Workers](https://developers.cloudflare.com/workers/configuration/secrets/)

Jalankan `npm run check:firebase` untuk menukar kredensial dengan token baca Firestore dan melihat nama, lokasi, edisi, dan mode database yang dilaporkan Google. Perintah ini hanya meminta metadata database.

## Uji Firebase lokal

Gunakan Java 25 untuk Firebase CLI 16. Jalankan Auth dan Firestore Emulator dengan proyek fiktif `demo-prima`.

```sh
npx --yes firebase-tools@16.0.1 emulators:exec --only auth,firestore --project demo-prima --config firebase.emulators.json 'npm run test:firebase'
```

Uji Workerd menggunakan respons OAuth dan metadata database simulasi. Firestore Emulator menyimpan dokumen contoh dan melayani pemeriksaan baca. Auth Emulator menguji penautan login sandi dan Google simulasi ke UID yang sama dan penerbitan cookie sesi. Aturan pada konfigurasi ini khusus untuk emulator.

## Rancangan dan workflow

- [Rancangan aplikasi](docs/absensi/rancangan.md)
- [Keputusan wawancara](docs/agent/DECISIONS.md)
- [Cara kerja agen](docs/agent/README.md)
- [Daftar tugas dan kriteria penyelesaiannya](docs/agent/TASKS.md)
- [Skill Impeccable untuk Codex](.agents/skills/impeccable/SKILL.md)
