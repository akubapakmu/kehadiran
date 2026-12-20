# Progres aplikasi absensi

## Sesi rancangan awal

| Pekerjaan | Hasil |
| --- | --- |
| Wawancara pertama | Pengguna memilih pemindaian kedatangan, satu catatan sehari, pembagian akses awal, dan rancangan sebagai tahap pertama. |
| Wawancara lanjutan | Pengguna memilih satu sekolah dengan zona dan batas terlambat yang bisa diatur admin, serta username bebas dengan email Google yang diizinkan. |
| Kajian paralel | Koordinator menggabungkan kajian Workers dan Firebase dengan kajian React, kamera QR, dan berkas dari dua subagen. |
| Rancangan | Dokumen mencakup layar utama, batas akses, model data, alur pemindaian, dan kriteria penerimaan awal. |
| Impeccable | Distribusi Codex 4.13.16 dari commit `ba1ff6f68a9f5ac8b0ef3275214765a0ec41a83f` disiapkan beserta lisensi dan pemberitahuan. |

## Pilihan framework API

Pengguna memilih Hono.js. Rancangan, keputusan D-07, konteks sesi, dan tugas ABS-05 mencatat pilihan tersebut.

## Logo, kamera, tabel, dan ekspor

| Pekerjaan | Hasil |
| --- | --- |
| Tujuan repo dan logo | Pengguna memilih `sigrak/spensada-kehadiran` dan memberikan rujukan logo persegi serta landscape. |
| Kamera dan tabel | Rancangan mencakup webcam laptop, kamera HP, pengurutan, filter, dan halaman tabel. |
| Ekspor | Pengguna menyetujui flyer JPG harian berisi angka saja dan PDF untuk laporan serta data operasional. Hak unduh mengikuti izin TU, kepala sekolah, dan wali kelas. |
| Pemeriksaan | Tautan lokal, tabel dokumen, ID tugas dan keputusan, serta berkas skill Impeccable cocok dengan distribusi resmi. Logo dicatat sebagai rujukan visual sampai berkas aslinya tersedia. |

## Lingkungan pengembangan dan pencatatan manual

Pengguna memilih proyek Firebase pengembangan yang sudah ada dan memberikan Project ID. Guru piket mendapat jalur input NISN manual dengan alasan tersimpan jika kamera gagal atau QR tertinggal.

## Fondasi lokal

- Siapkan aplikasi React dan Worker Hono.js dalam satu origin melalui Vite dan plugin Cloudflare.
- Muat Project ID dari `.dev.vars`. API status melaporkan apakah ID terisi tanpa mengirim nilai ID ke browser.
- Pemeriksaan lokal lulus. `npm run build` menghasilkan aset React dan Worker serta memeriksa TypeScript. Uji HTTP memastikan respons API dan rute 404. Chromium membuka hasil build dan menampilkan status Worker serta Project ID terisi.
- Pengujian Firebase langsung terhambat. Permintaan ke Firestore mendapat 403 dari proxy workspace, dan identitas Google belum tersedia di workspace.

## Serah terima sesi

Percobaan terakhir ke Google OAuth dan Firestore mendapat 403 dari proxy. Permintaan akses jaringan belum disetujui pada sesi ini. Pengujian dengan akun layanan masih tertunda. Git hanya menyimpan contoh konfigurasi. Mulai sesi baru dari [Konteks](CONTEXT.md) dan tugas ABS-05.

## ABS-05 — Klien Firestore dan uji emulator

- Koordinator menambahkan binding secret Worker dan klien REST baca-saja pada `src/worker/firestore.ts`. Pemeriksaan `npm run check:firebase` memakai klien yang sama untuk mendapatkan metadata database. Balasan `/api/health` hanya melaporkan apakah konfigurasi terisi.
- Pilihan pengguna pada sesi sebelumnya adalah mulai dengan pengujian lokal karena edisi dan lokasi database belum diketahui. Uji Workerd lulus dengan pertukaran token OAuth simulasi, pembacaan dokumen contoh di Firestore Emulator, serta penolakan akses langsung dari klien.
- Uji Firebase Auth Emulator lulus. Login sandi dan Google simulasi memakai UID yang sama setelah penautan dan masing-masing menghasilkan cookie sesi emulator.
- `npm run build` lulus. Di workspace ini, permintaan daftar database mencapai Google dan mendapat HTTP 401 tanpa kredensial. Edisi dan lokasi proyek pengembangan masih menunggu akun layanan berizin.
- Rute login, validasi sesi staf, dan pemeriksaan penyedia Google pada proyek pengembangan masih terbuka. [Instruksi pemeriksaan dan emulator](../../README.md)

## ABS-05 — Verifikasi Firestore pengembangan

Akun layanan yang diberikan pengguna berhasil mendapatkan token baca dan mengambil metadata Firestore. Google melaporkan satu database bernama `spensada`, edisi `ENTERPRISE`, mode `FIRESTORE_NATIVE`, dan lokasi `asia-southeast2` (Jakarta). Pemeriksaan hanya meminta metadata database. Gunakan nama database tersebut untuk akses data dari Worker.
