# Rancangan absensi sekolah

Versi pertama melayani satu sekolah. Guru piket memindai QR siswa saat kedatangan. Sistem menyimpan satu catatan per siswa per hari. Admin menetapkan zona waktu sekolah dan jam batas terlambat saat konfigurasi awal.

Siswa membawa QR yang hanya berisi NISN. Siswa tidak memakai akun dan tidak membuka aplikasi. Lima peran staf memakai halaman masuk yang sama melalui username dan kata sandi atau akun Google yang diizinkan admin.

Keputusan yang mengikat ada di [Keputusan](../agent/DECISIONS.md). Sisa pekerjaan ada di [Daftar tugas](../agent/TASKS.md).

## Logo aplikasi

Logo landscape PRIMA dan SMP 1 Dawe Kudus ada di `public/brand/logo-prima-landscape.png`. Pakai di halaman Masuk serta di kepala flyer dan PDF. Lambang persegi SMP 1 Dawe ada di `public/brand/logo-smp-1-dawe-square.jpg`. Pakai di navigasi ringkas, favicon, dan kartu QR. Pertahankan proporsi masing-masing logo. Admin boleh mengganti logo lewat unggahan ke penyimpanan berkas.

## Akses staf

| Peran          | Tugas                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin          | Mengelola akun staf, hak akses, penugasan wali kelas, kalender sekolah, zona waktu, jam batas terlambat, dan cadangan data.                                                     |
| Kepala sekolah | Melihat rekap sekolah dan kelas. Mengunduh Excel, PDF rekap, dan flyer JPG sesuai cakupan yang dapat dilihat.                                                                   |
| TU             | Mengelola data siswa dan kelas, mengimpor Excel, melihat absensi dan rekap, serta mengunduh laporan dan data operasional sesuai izin. TU tidak mengoreksi catatan.              |
| Guru piket     | Memindai QR dan memeriksa identitas siswa dari hasilnya. Ketika kamera gagal atau siswa lupa membawa QR, guru piket boleh memasukkan NISN dan alasan untuk mencatat kedatangan. |
| Wali kelas     | Melihat dan mengoreksi catatan kelas yang ditugaskan. Menyertakan alasan saat mengoreksi. Mengunduh PDF laporan dan flyer JPG untuk kelas yang ditugaskan.                      |
| Siswa          | Membawa kartu QR. Data siswa dikelola TU.                                                                                                                                       |

Worker memeriksa izin pada setiap operasi, termasuk pembacaan dan ekspor. Akses wali kelas memakai penugasan kelas dan periode berlaku. Tampilan menu mengikuti izin yang diberikan Worker.

Wali kelas baru melihat riwayat penuh kelasnya pada tahun ajaran aktif. Wali kelas lama hanya melihat riwayat selama periode penugasannya, dan tidak mengoreksi setelah penugasan berakhir (D-24, D-48).

Izin pindai dan catat manual: guru piket dan admin. Lihat absensi: wali kelas, TU, kepala sekolah, admin. Rekap: kepala sekolah, TU, wali kelas, admin (D-47).

## Layar utama

| Layar         | Fungsi                                                                                                                                                                                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Masuk         | Form username dan kata sandi, tombol Masuk dengan Google, serta status akses akun staf. Halaman ini juga menjelaskan bahwa siswa tidak masuk ke aplikasi. Setup admin pertama hanya muncul saat belum ada akun staf.                                                         |
| Pindai QR     | Tombol Mulai kamera, pratinjau webcam laptop atau kamera HP, dan hasil siswa, kelas, jam, serta status. Di HP, hasil tampil lebih dulu. Pilih kamera jika ada beberapa perangkat. Tombol Berhenti menutup kamera. Formulir catat NISN secara manual meminta NISN dan alasan. |
| Absensi kelas | Tabel catatan dengan pengurutan dan filter. Wali kelas aktif dan admin dapat membuka formulir koreksi dengan alasan. Unduh PDF laporan kelas sesuai izin.                                                                                                                    |
| Data siswa    | Pencarian siswa, pengelolaan kelas, templat XLSX, pratinjau impor, keluaran QR, serta PDF daftar siswa dan daftar kelas untuk TU dan admin.                                                                                                                                  |
| Rekap         | Tabel ringkasan per tanggal, kelas, dan status. Staf mengunduh Excel, PDF, atau flyer JPG harian sesuai izin.                                                                                                                                                                |
| Administrasi  | Pengaturan sekolah, hari libur, unggah logo, akun staf, penugasan wali kelas, serta cadangan data. Hanya admin.                                                                                                                                                              |

Layar pindai bisa dipakai dengan satu tangan di HP dan dapat menampung pratinjau yang lebih lebar di laptop. Di HP, hasil nama, kelas, dan status tampil lebih dulu agar petugas dapat membacanya sambil menyiapkan siswa berikutnya. Gunakan teks dan ikon untuk membedakan hasil. Sampaikan perubahan hasil melalui area status yang dapat dibaca pembaca layar.

## Pemindaian dan koreksi

1. Guru piket masuk dan membuka Pindai QR. Setelah guru menekan Mulai kamera, browser meminta izin kamera. Gunakan webcam bawaan atau USB di laptop. Di HP, utamakan kamera belakang jika tersedia. Tampilkan pilihan kamera setelah izin diberikan jika perangkat memiliki lebih dari satu kamera.
2. `barcode-detector` (native `BarcodeDetector` dengan polyfill `zxing-wasm`) membaca QR di browser melalui `getUserMedia`. Aplikasi mengirim NISN yang terbaca ke Worker. Aplikasi melepas kamera ketika pengguna menutup pemindai, mengganti kamera, berpindah halaman, atau tab menjadi tersembunyi.
3. Worker memeriksa izin, format NISN, status aktif siswa, dan konfigurasi hari sekolah. Terima NISN sebagai string 10 digit agar nol di depan tetap utuh.
4. Gunakan jam Worker dan zona waktu sekolah untuk menentukan tanggal lokal. Datang tepat pada jam batas tetap Hadir. Status Terlambat berlaku setelah melewati jam batas. Pemindaian pada hari libur atau di luar hari efektif ditolak (D-23).
5. Firestore menyimpan catatan dengan kunci tanggal lokal dan ID siswa. Transaksi menangani dua pemindaian bersamaan dan permintaan ulang. Jika catatan sudah ada, kembalikan waktu dan status yang tersimpan.
6. Aplikasi menampilkan Hadir, Terlambat, atau Sudah tercatat sesuai respons Worker. Jika NISN tidak terdaftar atau kamera gagal, tampilkan arahan yang sesuai.
7. Wali kelas aktif atau admin mengajukan koreksi pada catatan yang sudah ada. Alasan wajib 3 sampai 300 karakter. Worker menyimpan perubahan dan catatan audit dalam satu transaksi. Isi audit mencakup pelaku, waktu, alasan, serta perubahan sebelumnya dan sesudahnya. Siswa tanpa catatan tampil sebagai belum ada catatan, bukan Alfa (D-49).

Bedakan keadaan izin ditolak, kamera tidak ditemukan, dan kamera sedang dipakai aplikasi lain. Saat koneksi putus, pemindai menampilkan bahwa hasil simpan belum dikonfirmasi. Guru piket bisa mengulang setelah tersambung. QR statis dapat disalin, sehingga guru piket mencocokkan nama dan kelas pada layar dengan siswa yang datang.

### Pencatatan manual

Guru piket membuka Catat manual jika kamera gagal atau siswa lupa membawa QR. Guru memasukkan NISN dan alasan 3 sampai 300 karakter. Worker memeriksa izin guru piket, NISN, siswa aktif, hari sekolah, dan alasan yang wajib diisi. Gunakan tanggal lokal, jam server, dan transaksi yang sama dengan pemindaian QR. Simpan sumber Manual, alasan, UID guru piket, dan waktu pencatatan pada catatan yang dibuat. Jika pemindaian dan input manual masuk bersamaan, pertahankan satu catatan dan tampilkan hasil yang sudah tersimpan.

## Tabel dan filter

Gunakan TanStack Table (`@tanstack/react-table`) untuk tabel React dan komponen shadcn/ui dengan Radix UI untuk tampilannya. TanStack Table mengelola urutan, filter kolom, dan halaman. TanStack Query mengambil data dan menyimpan hasil sementara.

| Tabel   | Filter dan urutan utama                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------- |
| Siswa   | Cari nama atau NISN sesuai izin. Filter kelas dan status aktif. Urutkan nama, NISN, atau kelas.         |
| Absensi | Filter tanggal, kelas, dan status. Urutkan jam datang atau nama siswa.                                  |
| Rekap   | Filter tanggal atau rentang tanggal dan kelas. Urutkan kelas, tanggal, atau kolom jumlah yang tersedia. |

Letakkan filter aktif di atas tabel dan sediakan tindakan Hapus filter. Tampilkan arah urutan di kepala kolom. Pada HP, utamakan kolom yang diperlukan untuk tugas dan sediakan akses ke detail baris.

Untuk daftar yang tersebar ke beberapa halaman, kirim filter dan kolom urut ke API sebelum mengambil halaman. Worker menentukan kolom yang didukung dan memeriksa izin. Gunakan cursor, yaitu penanda untuk melanjutkan dari halaman sebelumnya. Tetapkan pemecah seri yang stabil agar baris dengan nilai urut sama tetap terbaca. Ekspor membaca seluruh hasil yang sesuai dengan filter dan izin, termasuk baris pada halaman lain. Parameter `limit=all` mengambil semua baris hasil filter.

## Arsitektur

```mermaid
flowchart LR
    Browser["React + TanStack Router/Query/Table"] -->|"HTTPS + Hono RPC pada satu domain"| Worker["API Hono.js + TypeScript di Cloudflare Workers"]
    Browser -->|"Masuk dengan Google"| Auth["Firebase Authentication"]
    Worker -->|"Login username & verifikasi sesi (jose)"| Auth
    Worker -->|"Firestore REST dengan akun layanan"| DB["Cloud Firestore"]
    Worker -->|"Binding R2 privat (STORAGE)"| R2["Cloudflare R2"]
```

| Bagian             | Keputusan                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Struktur & Tooling | Single-package (`src/web`, `src/worker`, `src/shared`), `pnpm`, Biome (lint & format), Vitest (unit & Workers test), GitHub Actions, Node.js 26.                                                                                                                                                                                                                        |
| Frontend           | React 19, TypeScript, Vite 8, TanStack Router, TanStack Query, TanStack Table, React Hook Form + Zod, dan Sonner.                                                                                                                                                                                                                                                       |
| Antarmuka          | Tailwind CSS v4, shadcn/ui dengan primitif Radix UI, dan Hugeicons. Dunia visual Gerbang pagi: UI terang, rel navy sekolah.                                                                                                                                                                                                                                             |
| API                | Hono.js 5 dengan TypeScript pada Cloudflare Workers. Validasi masukan dengan Zod + `@hono/zod-validator` dan kontrak end-to-end dengan Hono RPC (`hc<AppType>`). Sajikan aset React dan API pada origin yang sama.                                                                                                                                                      |
| Basis data & Waktu | Cloud Firestore melalui REST (Worker sebagai satu-satunya jalur data siswa dan absensi). Waktu & zona waktu memakai `date-fns` + `@date-fns/tz`.                                                                                                                                                                                                                        |
| Autentikasi & Sesi | Firebase Authentication + `jose` (Web Crypto). Cookie sesi terenkripsi `prima_session` dan `prima_csrf` (`HttpOnly`, `Secure` di HTTPS, `SameSite=Lax`). Worker menerapkan hak akses dari profil staf aktif pada setiap permintaan.                                                                                                                                     |
| Object Storage     | Cloudflare R2 (1 bucket privat, binding `STORAGE`). Akses melewati Hono Worker: `school-assets/` (logo, di-cache publik), `exports/` (arsip PDF, XLSX, dan flyer JPG), `imports/` (staging impor Excel TU), dan `backups/` (cadangan JSON/CSV). Prefiks `students/` dicadangkan di kode dan belum dipakai. Kartu QR dibuat di browser. Foto profil siswa tidak dipakai. |
| QR                 | `barcode-detector` (`zxing-wasm` polyfill) untuk membaca kamera dan `qrcode` untuk membuat QR dari string NISN.                                                                                                                                                                                                                                                         |
| Berkas             | `exceljs` (lazy) untuk XLSX, `jspdf` dan `jspdf-autotable` untuk PDF, serta Canvas `toBlob` dengan tipe `image/jpeg` untuk flyer JPG di browser. Setelah unduhan, berkas dapat diarsipkan ke R2 `exports/`. Gagal arsip tidak membatalkan unduhan.                                                                                                                      |
| Cadangan           | Admin membuat cadangan manual. Worker membuat cadangan harian pukul 22.00 Asia/Jakarta. Berkas JSON/CSV dapat diunduh. Cadangan lebih tua dari 1095 hari dihapus. Pemulihan otomatis belum ada.                                                                                                                                                                         |

Muat pemindai dan pustaka keluaran saat fitur dibuka. Kamera memerlukan HTTPS di lingkungan yang dipakai sekolah. Batasi ukuran impor dan unduhan menggunakan hasil uji dengan jumlah siswa yang mewakili kondisi sekolah.

### Manajemen konfigurasi dan secret

- **Worker secrets** (`.dev.vars` untuk lokal, Cloudflare Workers Secrets untuk production, dicontohkan di `.dev.vars.example`): `FIREBASE_SERVICE_ACCOUNT_JSON` (berisi `project_id`, `client_email`, `private_key`, opsional fallback `FIREBASE_PROJECT_ID`), `FIREBASE_WEB_API_KEY`, dan `SESSION_SECRET`.
- **Konfigurasi R2 & CI/CD** (tersedia di GitHub Repository Secrets): `CLOUDFLARE_API_TOKEN`, `R2_ACCOUNT_ID` (sekaligus `CLOUDFLARE_ACCOUNT_ID`), `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, dan `R2_SECRET_ACCESS_KEY`. `cloudflare.config.ts` membaca `R2_BUCKET_NAME` saat build/deploy (dengan fallback lokal untuk pengembangan).
- **Variabel publik frontend** (`.env.local` / build-time, dicontohkan di `.env.example`): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, dan `VITE_FIREBASE_APP_ID`.
- Validasi seluruh variabel lingkungan memakai skema Zod saat startup/request agar kesalahan konfigurasi langsung terdeteksi. Sediakan skrip helper untuk sinkronisasi secret ke Cloudflare Workers tanpa pernah menyimpan nilai asli di Git.

### Masuk dengan username dan Google

Admin menetapkan username unik dan email Google yang diizinkan bagi staf. Nama pengguna bisa berbeda dari alamat email. Satu profil staf dan satu UID Firebase dipakai untuk kedua jalur. Admin memberikan dan mencabut peran dari profil tersebut.

- Username. Worker menormalkan username dan mencari akun login melalui indeks privat. Worker meneruskan pemeriksaan kata sandi ke Firebase Authentication. Pembatasan laju berlaku. Pesan gagal masuk disamakan. Kata sandi dan token tidak masuk log.
- Google. Browser memakai Firebase Auth untuk masuk dengan Google. Worker memeriksa token, email terverifikasi, dan email yang diizinkan admin sebelum memberikan akses. Penautan ke akun yang sudah ada menjaga UID yang sama.
- Setup admin pertama hanya berjalan saat koleksi staf masih kosong, lalu terkunci.

Sesi memakai cookie `prima_session` dan token CSRF pada operasi yang mengubah data.

### Model data

| Jalur Firestore                                                         | Isi                                                                                                                                    |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `settings/school` dan `settings/bootstrap`                              | Konfigurasi sekolah dan kunci setup admin pertama.                                                                                     |
| `schoolDays/{date}`                                                     | Pengecualian kalender per tanggal, termasuk hari libur.                                                                                |
| `staff/{uid}`, `staffUsernames/{username}`, `staffGoogleEmails/{email}` | Status aktif, izin, email Google yang diizinkan, serta indeks username dan email privat.                                               |
| `classes/{id}` dan `classAssignments/{id}`                              | Kelas per tahun ajaran serta UID wali kelas dan masa penugasannya.                                                                     |
| `students/{id}` dan `studentNisns/{nisn}`                               | Data siswa dan indeks NISN unik. Pendaftaran serta perubahan indeks terjadi dalam transaksi.                                           |
| `attendanceDays/{date}/entries/{studentId}`                             | Satu catatan kedatangan per hari. Simpan jam, status, sumber, pelaku, dan kelas saat pencatatan. Catatan manual juga menyimpan alasan. |
| `attendanceDays/{date}/entries/{studentId}/changes/{id}`                | Riwayat koreksi dengan pelaku, alasan, dan perubahan.                                                                                  |

Simpan perubahan kelas tanpa mengubah kelas pada catatan lama. Jika konfigurasi jam berubah, catatan terdahulu menyimpan status awalnya. Simpan kredensial Firebase untuk Worker sebagai secret. Firestore Security Rules menutup jalur data langsung dari browser. Akun layanan Worker mendapat izin sesuai operasi yang diperlukan.

Siswa pindah atau lulus dinonaktifkan. Riwayat absensi tetap utuh. Penghapusan permanen hanya diizinkan bila siswa belum pernah punya catatan absensi (D-32).

### Rute API

| Rute                                                                                  | Fungsi                                                                     |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `GET /api/health`                                                                     | Status Worker dan kesiapan konfigurasi.                                    |
| `GET /api/auth/setup-status`, `POST /api/auth/setup`                                  | Status dan pembuatan admin pertama.                                        |
| `POST /api/auth/username`, `POST /api/auth/google`, `POST /api/auth/logout`           | Memulai atau mengakhiri sesi staf.                                         |
| `GET /api/me`                                                                         | Mengambil profil, kemampuan, dan penugasan wali kelas staf aktif.          |
| `GET /api/admin/settings`, `PUT /api/admin/settings`                                  | Membaca dan menyimpan pengaturan sekolah.                                  |
| `GET/POST /api/admin/holidays`, `DELETE /api/admin/holidays/:date`                    | Mengelola hari libur.                                                      |
| `GET/POST /api/admin/staff`, `PATCH /api/admin/staff/:uid`                            | Mengelola akun staf.                                                       |
| `PUT /api/admin/assets/school/:filename`                                              | Admin mengunggah logo sekolah.                                             |
| `GET /api/assets/school/:filename`                                                    | Membaca logo sekolah yang di-cache.                                        |
| `GET/POST /api/admin/backups`, `GET /api/admin/backups/:backupId/:filename`           | Admin melihat, membuat, dan mengunduh cadangan.                            |
| `GET/POST /api/classes`, `PATCH/DELETE /api/classes/:id`                              | Mengelola kelas tahun ajaran aktif.                                        |
| `GET/POST /api/students`, `PATCH/DELETE /api/students/:id`, `POST /api/students/move` | Mengelola data siswa dan pindah kelas massal.                              |
| `POST /api/students/imports/preview`, `POST /api/students/imports/:id/commit`         | Memeriksa berkas, menampilkan hasil per baris, dan menyimpan impor.        |
| `GET /api/attendance/today`                                                           | Konteks hari sekolah dan ringkasan pemindaian.                             |
| `POST /api/attendance/scans`                                                          | Mencatat kehadiran dari NISN atau mengembalikan hasil sebelumnya.          |
| `POST /api/attendance/manual`                                                         | Mencatat kehadiran dari NISN dan alasan.                                   |
| `GET /api/attendance`, `PATCH /api/attendance/:date/:studentId`                       | Melihat dan mengoreksi catatan berdasarkan cakupan akses.                  |
| `GET /api/reports/attendance`                                                         | Mengambil rekap berdasarkan tanggal atau rentang tanggal dan filter kelas. |
| `POST /api/exports`                                                                   | Mengarsipkan berkas unduhan ke `exports/` setelah staf mengunduh.          |

## Impor, ekspor, dan cadangan

- Excel. TU mengunduh templat dengan kolom NISN sebagai teks. Aplikasi menampilkan pratinjau baris valid, NISN ganda, kelas tidak dikenal, dan data yang perlu dibetulkan. Jika NISN sudah terdaftar, TU melihat selisih lalu memilih perbarui atau lewati sebelum simpan (D-21). Worker memeriksa kembali sebelum menyimpan. Ekspor rekap memakai rentang tanggal dan filter kelas, lalu mengunduh seluruh hasil filter.
- PDF tersedia untuk rekap harian, rekap menurut rentang tanggal, laporan per kelas, serta daftar siswa dan kelas. Tampilkan logo landscape, judul laporan, cakupan, dan waktu pembuatan. Untuk tabel panjang, ulangi judul kolom pada setiap halaman. TU mengekspor data dan laporan operasional, kepala sekolah mengekspor rekap, dan wali kelas mengekspor laporan kelas yang ditugaskan.
- JPG berupa flyer rekap satu tanggal. Pilihan **Per kelas** menampilkan rekap kelas yang dipilih. Pilihan **Semua kelas** memuat total sekolah dan ringkasan tiap kelas untuk tanggal yang sama. Flyer memuat logo landscape, tanggal sekolah, dan jumlah per status. Flyer tidak memuat nama atau NISN siswa. TU, kepala sekolah, dan admin bisa membuat flyer semua kelas. Wali kelas bisa membuat flyer kelas yang ditugaskan.
- Gunakan data rekap yang sama untuk tabel, PDF, dan flyer agar jumlah selaras. Hadir dan Terlambat adalah dua angka yang tidak tumpang tindih. Total kedatangan menjumlahkan keduanya. Jumlah belum ada catatan dibedakan dari Alfa.
- Cadangan. Admin membuka Administrasi, tab Cadangan data. Sistem membuat cadangan harian. Admin dapat membuat cadangan sekarang dan mengunduh berkas. Pemulihan otomatis belum tersedia.

## Kriteria penerimaan versi pertama

- Guru piket dapat memindai kartu di browser dari webcam laptop dan kamera HP. Hasil memuat nama, kelas, jam, dan status. Uji izin kamera, pemilihan perangkat, dan pelepasan kamera saat menutup pemindai.
- Guru piket bisa memasukkan NISN manual dengan alasan yang tersimpan. API menolak alasan kosong dan permintaan dari staf tanpa izin guru piket.
- Pemindaian dan pencatatan manual bersamaan terhadap NISN yang sama menghasilkan satu catatan pada hari sekolah yang sama.
- Jam sekolah dan zona waktu menghasilkan tanggal serta status yang tepat, termasuk di sekitar pergantian hari.
- Login username dan Google yang diizinkan membuka profil staf yang sama. Google tanpa izin dan akun staf nonaktif tidak dapat membuka data.
- Wali kelas hanya dapat membuka dan mengoreksi catatan sesuai penugasan. Koreksi menyimpan alasan dan pelaku.
- Templat Excel mempertahankan nol di depan NISN. Kesalahan per baris terlihat sebelum TU menyimpan.
- Filter dan urutan berlaku pada seluruh daftar yang bisa diakses. Baris yang sama dapat ditemukan setelah pengguna berpindah halaman.
- Flyer JPG rekap harian bisa dibuat untuk satu kelas atau semua kelas sesuai izin. Total dan rincian kelas cocok dengan rekap pada tanggal yang dipilih. Uji bahwa seluruh kelas terlihat dan nama serta NISN tidak tampil pada flyer.
- PDF tiap jenis laporan dan data operasional memuat seluruh hasil sesuai filter dan akses. Tabel dapat dibaca ketika PDF dibuka dan dicetak.
- Admin dapat membuat cadangan, melihat daftar cadangan, dan mengunduh berkas. Cadangan harian berjalan. Cadangan lebih tua dari 3 tahun dihapus.

Uji lapangan kamera laptop dan HP, serta pemeriksaan hasil cetak di sekolah, masih menunggu lingkungan sekolah. Lihat [Daftar tugas](../agent/TASKS.md).

Rujukan [Hono.js pada Cloudflare Workers](https://hono.dev/docs/getting-started/cloudflare-workers), [Workers dan aset statis](https://developers.cloudflare.com/workers/static-assets/), [Firestore REST](https://firebase.google.com/docs/firestore/use-rest-api), [Firebase Auth dan Google](https://firebase.google.com/docs/auth/web/google-signin), [TanStack Table](https://tanstack.com/table), dan [akses kamera browser](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
