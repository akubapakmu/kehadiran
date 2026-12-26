# Rancangan absensi sekolah

Versi pertama melayani satu sekolah. Guru piket memindai QR siswa saat kedatangan. Sistem menyimpan satu catatan per siswa per hari. Admin menetapkan zona waktu sekolah dan jam batas terlambat saat konfigurasi awal.

Siswa membawa QR yang hanya berisi NISN. Siswa tidak memakai akun dan tidak membuka aplikasi. Lima peran staf memakai halaman masuk yang sama melalui username dan kata sandi atau akun Google yang diizinkan admin.

## Logo aplikasi

Gunakan kedua aset yang dikirim dalam wawancara. Logo landscape berisi tulisan PRIMA dan SMP 1 Dawe Kudus. Tempatkan di halaman Masuk dan di kepala flyer serta PDF. Gunakan logo persegi berlambang SMP 1 Dawe di navigasi ringkas dan sebagai sumber ikon aplikasi. Pertahankan proporsi masing-masing logo dan beri ruang di sekelilingnya. Simpan berkas asli di repo aplikasi ketika aset tersedia di workspace.

## Akses staf

| Peran          | Tugas                                                                                                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Admin          | Mengelola akun staf, hak akses, penugasan wali kelas, kalender sekolah, zona waktu, dan jam batas terlambat.                                                                    |
| Kepala sekolah | Melihat rekap sekolah dan kelas. Mengekspor rekap yang dapat dilihat ke PDF atau flyer JPG.                                                                                     |
| TU             | Mengelola data siswa dan kelas, mengimpor Excel, dan mengekspor seluruh laporan serta data operasional sesuai format yang tersedia.                                             |
| Guru piket     | Memindai QR dan memeriksa identitas siswa dari hasilnya. Ketika kamera gagal atau siswa lupa membawa QR, guru piket boleh memasukkan NISN dan alasan untuk mencatat kedatangan. |
| Wali kelas     | Melihat dan mengoreksi catatan kelas yang ditugaskan. Menyertakan alasan saat mengoreksi. Mengekspor PDF laporan dan flyer JPG untuk kelas yang ditugaskan.                     |
| Siswa          | Membawa kartu QR. Data siswa dikelola TU.                                                                                                                                       |

Worker memeriksa izin pada setiap operasi, termasuk pembacaan dan ekspor. Akses wali kelas memakai penugasan kelas dan periode berlaku. Tampilan menu mengikuti izin yang diberikan Worker. Cakupan riwayat setelah pergantian wali kelas masih menunggu keputusan.

## Layar utama

| Layar         | Fungsi                                                                                                                                                                                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Masuk         | Form username dan kata sandi, tombol Masuk dengan Google, serta status akses akun staf. Halaman ini juga menjelaskan bahwa siswa tidak masuk ke aplikasi.                                                                                                                    |
| Pindai QR     | Tombol Mulai kamera, pratinjau webcam laptop atau kamera HP, dan hasil siswa, kelas, jam, serta status. Di HP, hasil tampil lebih dulu. Pilih kamera jika ada beberapa perangkat. Tombol Berhenti menutup kamera. Formulir catat NISN secara manual meminta NISN dan alasan. |
| Absensi kelas | Tabel catatan dengan pengurutan dan filter. Wali kelas dapat membuka formulir koreksi dengan alasan.                                                                                                                                                                         |
| Data siswa    | Pencarian siswa, pengelolaan kelas, templat XLSX, pratinjau impor, dan keluaran QR yang disepakati.                                                                                                                                                                          |
| Rekap         | Tabel ringkasan per tanggal, kelas, dan status. Pengguna dapat memilih PDF atau flyer JPG harian sesuai izin.                                                                                                                                                                |
| Administrasi  | Pengaturan sekolah, akun staf, username, email Google yang diizinkan, dan penugasan wali kelas.                                                                                                                                                                              |

Layar pindai bisa dipakai dengan satu tangan di HP dan dapat menampung pratinjau yang lebih lebar di laptop. Di HP, hasil nama, kelas, dan status tampil lebih dulu agar petugas dapat membacanya sambil menyiapkan siswa berikutnya. Gunakan teks dan ikon untuk membedakan hasil. Sampaikan perubahan hasil melalui area status yang dapat dibaca pembaca layar.

## Pemindaian dan koreksi

1. Guru piket masuk dan membuka Pindai QR. Setelah guru menekan Mulai kamera, browser meminta izin kamera. Gunakan webcam bawaan atau USB di laptop. Di HP, utamakan kamera belakang jika tersedia. Tampilkan pilihan kamera setelah izin diberikan jika perangkat memiliki lebih dari satu kamera.
2. `barcode-detector` (native `BarcodeDetector` dengan polyfill `zxing-wasm`) membaca QR di browser melalui `getUserMedia`. Aplikasi mengirim NISN yang terbaca ke Worker. Aplikasi melepas kamera ketika pengguna menutup pemindai, mengganti kamera, atau berpindah halaman.
3. Worker memeriksa izin, format NISN, status aktif siswa, dan konfigurasi hari sekolah. Terima NISN sebagai string 10 digit agar nol di depan tetap utuh.
4. Gunakan jam Worker dan zona waktu sekolah untuk menentukan tanggal lokal. Usulan awal menetapkan Terlambat jika waktu datang melewati jam batas. Lihat keputusan terbuka untuk aturan tepat pada batas.
5. Firestore menyimpan catatan dengan kunci tanggal lokal dan ID siswa. Transaksi menangani dua pemindaian bersamaan dan permintaan ulang. Jika catatan sudah ada, kembalikan waktu dan status yang tersimpan.
6. Aplikasi menampilkan Hadir, Terlambat, atau Sudah tercatat sesuai respons Worker. Jika NISN tidak terdaftar atau kamera gagal, tampilkan arahan yang sesuai.
7. Wali kelas mengajukan koreksi sesuai izin kelas. Worker menyimpan perubahan dan catatan audit dalam satu transaksi. Isi audit mencakup pelaku, waktu, alasan, serta perubahan sebelumnya dan sesudahnya.

Bedakan keadaan izin ditolak, kamera tidak ditemukan, dan kamera sedang dipakai aplikasi lain. Saat koneksi putus, pemindai menampilkan bahwa hasil simpan belum dikonfirmasi. Guru piket bisa mengulang setelah tersambung. QR statis dapat disalin, sehingga guru piket mencocokkan nama dan kelas pada layar dengan siswa yang datang.

### Pencatatan manual

Guru piket membuka Catat manual jika kamera gagal atau siswa lupa membawa QR. Guru memasukkan NISN dan alasan. Worker memeriksa izin guru piket, NISN, siswa aktif, hari sekolah, dan alasan yang wajib diisi. Gunakan tanggal lokal, jam server, dan transaksi yang sama dengan pemindaian QR. Simpan sumber Manual, alasan, UID guru piket, dan waktu pencatatan pada catatan yang dibuat. Jika pemindaian dan input manual masuk bersamaan, pertahankan satu catatan dan tampilkan hasil yang sudah tersimpan.

## Tabel dan filter

Gunakan TanStack Table (`@tanstack/react-table`) untuk tabel React dan komponen shadcn/ui dengan Radix UI untuk tampilannya. TanStack Table mengelola urutan, filter kolom, dan halaman. TanStack Query mengambil data dan menyimpan hasil sementara.

| Tabel   | Filter dan urutan utama                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------- |
| Siswa   | Cari nama atau NISN sesuai izin. Filter kelas dan status aktif. Urutkan nama, NISN, atau kelas.         |
| Absensi | Filter tanggal, kelas, dan status. Urutkan jam datang atau nama siswa.                                  |
| Rekap   | Filter tanggal atau rentang tanggal dan kelas. Urutkan kelas, tanggal, atau kolom jumlah yang tersedia. |

Letakkan filter aktif di atas tabel dan sediakan tindakan Hapus filter. Tampilkan arah urutan di kepala kolom. Pada HP, utamakan kolom yang diperlukan untuk tugas dan sediakan akses ke detail baris.

Untuk daftar yang tersebar ke beberapa halaman, kirim filter dan kolom urut ke API sebelum mengambil halaman. Worker menentukan kolom yang didukung dan memeriksa izin. Gunakan cursor Firestore, yaitu penanda untuk melanjutkan dari halaman sebelumnya. Tetapkan pemecah seri yang stabil agar baris dengan nilai urut sama tetap terbaca. Ekspor membaca seluruh hasil yang sesuai dengan filter dan izin, termasuk baris pada halaman lain.

## Arsitektur

```mermaid
flowchart LR
    Browser["React + TanStack Router/Query/Table"] -->|"HTTPS + Hono RPC pada satu domain"| Worker["API Hono.js + TypeScript di Cloudflare Workers"]
    Browser -->|"Masuk dengan Google"| Auth["Firebase Authentication"]
    Worker -->|"Login username & verifikasi sesi (jose)"| Auth
    Worker -->|"Firestore REST dengan akun layanan"| DB["Cloud Firestore"]
    Worker -->|"Binding R2 privat (STORAGE)"| R2["Cloudflare R2"]
```

| Bagian             | Keputusan                                                                                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Struktur & Tooling | Single-package (`src/web`, `src/worker`, `src/shared`), `pnpm`, Biome (lint & format), Vitest (unit & Workers test), GitHub Actions.                                                                                                                                                       |
| Frontend           | React 19, TypeScript, Vite 8, TanStack Router, TanStack Query, TanStack Table, React Hook Form + Zod, dan Sonner.                                                                                                                                                                          |
| Antarmuka          | Tailwind CSS v4, shadcn/ui dengan primitif Radix UI, dan Hugeicons.                                                                                                                                                                                                                        |
| API                | Hono.js 5 dengan TypeScript pada Cloudflare Workers. Validasi masukan dengan Zod + `@hono/zod-validator` dan kontrak end-to-end dengan Hono RPC (`hc<AppType>`). Sajikan aset React dan API pada origin yang sama.                                                                         |
| Basis data & Waktu | Cloud Firestore melalui REST (Worker sebagai satu-satunya jalur data siswa dan absensi). Waktu & zona waktu memakai `date-fns` + `@date-fns/tz`.                                                                                                                                           |
| Autentikasi & Sesi | Firebase Authentication + `jose` (Web Crypto) untuk penandatanganan JWT akun layanan, cookie sesi, dan CSRF di Workerd. Worker menerapkan hak akses dari profil staf aktif pada setiap permintaan.                                                                                         |
| Object Storage     | Cloudflare R2 (1 bucket privat, binding `STORAGE`). Seluruh akses melewati Hono Worker: `school-assets/` (di-cache publik), `exports/` (arsip PDF & flyer JPG), `imports/` (staging & riwayat Excel TU), `students/` (foto profil & kartu QR), dan `backups/` (snapshot JSON/CSV berkala). |
| QR                 | `barcode-detector` (`zxing-wasm` polyfill) untuk membaca kamera dan `qrcode` untuk membuat QR dari string NISN.                                                                                                                                                                            |
| Berkas             | `exceljs` (lazy) untuk XLSX, `jspdf` dan `jspdf-autotable` untuk PDF, serta Canvas `toBlob` dengan tipe `image/jpeg` untuk flyer JPG di browser dengan opsi simpan arsip ke R2.                                                                                                            |

Muat pemindai dan pustaka keluaran saat fitur dibuka. Kamera memerlukan HTTPS di lingkungan yang dipakai sekolah. Batasi ukuran impor dan unduhan menggunakan hasil uji dengan jumlah siswa yang mewakili kondisi sekolah.

### Manajemen konfigurasi dan secret

- **Worker secrets** (`.dev.vars` untuk lokal, Cloudflare Workers Secrets untuk production, dicontohkan di `.dev.vars.example`): `FIREBASE_SERVICE_ACCOUNT_JSON` (berisi `project_id`, `client_email`, `private_key`, opsional fallback `FIREBASE_PROJECT_ID`), `FIREBASE_WEB_API_KEY`, dan `SESSION_SECRET`.
- **Konfigurasi R2 & CI/CD** (tersedia di GitHub Repository Secrets): `CLOUDFLARE_API_TOKEN`, `R2_ACCOUNT_ID` (sekaligus `CLOUDFLARE_ACCOUNT_ID`), `R2_BUCKET_NAME`, `R2_ENDPOINT`, `R2_ACCESS_KEY_ID`, dan `R2_SECRET_ACCESS_KEY`. `cloudflare.config.ts` membaca `R2_BUCKET_NAME` saat build/deploy (dengan fallback lokal untuk pengembangan).
- **Variabel publik frontend** (`.env.local` / build-time, dicontohkan di `.env.example`): `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, dan `VITE_FIREBASE_APP_ID`.
- Validasi seluruh variabel lingkungan memakai skema Zod saat startup/request agar kesalahan konfigurasi langsung terdeteksi. Sediakan skrip helper untuk sinkronisasi secret ke Cloudflare Workers tanpa pernah menyimpan nilai asli di Git.

### Masuk dengan username dan Google

Admin menetapkan username unik dan email Google yang diizinkan bagi staf. Nama pengguna bisa berbeda dari alamat email. Gunakan satu profil staf dan satu UID Firebase untuk kedua jalur. Admin memberikan dan mencabut peran dari profil tersebut.

- Usulan alur username. Worker menormalkan username dan mencari email login melalui indeks privat. Worker meneruskan pemeriksaan kata sandi ke Firebase Authentication. Terapkan pembatasan laju, samakan pesan gagal masuk, dan jauhkan kata sandi serta token dari log.
- Usulan alur Google. Browser memakai Firebase Auth untuk masuk dengan Google. Worker memeriksa token, email terverifikasi, dan izin admin sebelum memberikan akses. Penautan ke akun yang sudah ada harus menjaga UID yang sama dan memerlukan bukti kepemilikan akun.
- Uji satu pola sesi untuk keduanya. Kandidat awal memakai cookie sesi Firebase dengan `HttpOnly`, `Secure`, dan `SameSite`, serta perlindungan CSRF pada operasi yang mengubah data. Uji pembuatan sesi dan penautan akun pada Workerd dan proyek Firebase pengembangan.

### Model data awal

| Jalur Firestore                                          | Isi                                                                                                                                    |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `settings/school` dan `schoolDays/{date}`                | Konfigurasi sekolah dan pengecualian kalender per tanggal.                                                                             |
| `staff/{uid}` dan `staffUsernames/{username}`            | Status aktif, izin, email Google yang diizinkan, dan indeks username privat.                                                           |
| `classes/{id}` dan `classAssignments/{id}`               | Kelas per periode serta UID wali kelas dan masa penugasannya.                                                                          |
| `students/{id}` dan `studentNisns/{nisn}`                | Data siswa dan indeks NISN unik. Pendaftaran serta perubahan indeks terjadi dalam transaksi.                                           |
| `attendanceDays/{date}/entries/{studentId}`              | Satu catatan kedatangan per hari. Simpan jam, status, sumber, pelaku, dan kelas saat pencatatan. Catatan manual juga menyimpan alasan. |
| `attendanceDays/{date}/entries/{studentId}/changes/{id}` | Riwayat koreksi dengan pelaku, alasan, dan perubahan.                                                                                  |

Simpan perubahan kelas tanpa mengubah kelas pada catatan lama. Jika konfigurasi jam berubah, catatan terdahulu menyimpan status awalnya. Simpan kredensial Firebase untuk Worker sebagai secret. Firestore Security Rules menutup jalur data langsung dari browser. Akun layanan Worker mendapat izin sesuai operasi yang diperlukan.

### Rute API yang diusulkan

| Rute                                                                          | Fungsi                                                                                                                                       |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /api/auth/username`, `POST /api/auth/google`, `POST /api/auth/logout`   | Memulai atau mengakhiri sesi staf.                                                                                                           |
| `GET /api/me`                                                                 | Mengambil profil dan kemampuan staf aktif.                                                                                                   |
| `POST /api/attendance/scans`                                                  | Mencatat kehadiran dari NISN atau mengembalikan hasil sebelumnya.                                                                            |
| `POST /api/attendance/manual`                                                 | Mencatat kehadiran dari NISN dan alasan. Akses untuk guru piket.                                                                             |
| `GET /api/attendance`, `PATCH /api/attendance/:date/:studentId`               | Melihat dan mengoreksi catatan berdasarkan cakupan akses.                                                                                    |
| `POST /api/students/imports/preview`, `POST /api/students/imports/:id/commit` | Memeriksa berkas, menampilkan hasil per baris, dan menyimpan impor.                                                                          |
| `GET /api/reports/attendance`                                                 | Mengambil rekap berdasarkan tanggal atau rentang tanggal dan filter kelas. Mendukung cakupan satu kelas atau semua kelas untuk flyer harian. |

## Impor dan ekspor

- Excel. TU mengunduh templat dengan kolom NISN sebagai teks. Aplikasi menampilkan pratinjau baris valid, NISN ganda, kelas tidak dikenal, dan data yang perlu dibetulkan. Worker memeriksa kembali sebelum menyimpan. Usulan ekspor rekap memakai rentang tanggal dan filter kelas. Cakupan dan aturan pembaruan Excel masih terbuka.
- PDF tersedia untuk seluruh laporan dan data operasional yang bisa diekspor, termasuk rekap harian, rekap menurut rentang tanggal, laporan per kelas, serta daftar siswa dan kelas. Tampilkan logo landscape, judul laporan, cakupan, dan waktu pembuatan. Untuk tabel panjang, ulangi judul kolom pada setiap halaman. TU mengekspor data dan laporan operasional, kepala sekolah mengekspor rekap, dan wali kelas mengekspor laporan kelas yang ditugaskan.
- JPG berupa flyer rekap satu tanggal. Pilihan **Per kelas** menampilkan rekap kelas yang dipilih. Pilihan **Semua kelas** memuat total sekolah dan ringkasan tiap kelas untuk tanggal yang sama. Flyer memuat logo landscape, tanggal sekolah, dan jumlah per status. Flyer tidak memuat nama atau NISN siswa. TU dan kepala sekolah bisa membuat flyer semua kelas. Wali kelas bisa membuat flyer kelas yang ditugaskan.
- Gunakan data rekap yang sama untuk tabel, PDF, dan flyer agar jumlah selaras. Pisahkan Hadir tepat waktu dan Terlambat sebagai dua angka yang tidak tumpang tindih. Jika total kedatangan ditampilkan, jumlahkan keduanya. Pakai label untuk membedakan catatan yang belum tersedia dari status Alfa jika sekolah memakai status itu.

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

Lihat [Keputusan](../agent/DECISIONS.md) untuk hal yang masih perlu dibahas dan [Daftar tugas](../agent/TASKS.md) untuk urutan pelaksanaan.

Rujukan [Hono.js pada Cloudflare Workers](https://hono.dev/docs/getting-started/cloudflare-workers), [Workers dan aset statis](https://developers.cloudflare.com/workers/static-assets/), [Firestore REST](https://firebase.google.com/docs/firestore/use-rest-api), [Firebase Auth dan Google](https://firebase.google.com/docs/auth/web/google-signin), [cookie sesi Firebase](https://firebase.google.com/docs/auth/admin/manage-cookies), [penautan akun Firebase](https://firebase.google.com/docs/auth/web/account-linking), [TanStack Table](https://tanstack.com/table), dan [akses kamera browser](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
