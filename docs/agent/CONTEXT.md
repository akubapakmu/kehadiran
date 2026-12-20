# Konteks sesi berikutnya

- Mulai dari [rancangan aplikasi](../absensi/rancangan.md), [keputusan](DECISIONS.md), dan [daftar tugas](TASKS.md).
- Rancangan dan fondasi lokal sudah tersedia. [ABS-05](TASKS.md) mencatat status integrasi Firebase. Pengguna ingin wawancara pada awal sesi untuk memutuskan pilihan bersama.
- Guru piket memindai saat kedatangan. Aplikasi menyimpan satu catatan per siswa per hari. Siswa tanpa akun.
- Versi awal untuk satu sekolah. Admin memilih zona waktu dan batas terlambat saat konfigurasi.
- Admin menetapkan username bebas dan email Google staf yang diizinkan.
- API memakai Hono.js dengan TypeScript pada Cloudflare Workers.
- Repo aplikasi adalah [sigrak/spensada-kehadiran](https://github.com/sigrak/spensada-kehadiran).
- Guru piket bisa memindai dari webcam laptop atau kamera HP. Tabel mendukung pengurutan dan filter melalui TanStack Table.
- Guru piket bisa mencatat dengan NISN dan alasan saat kamera gagal atau QR tertinggal. Pencatatan manual dan pemindaian memakai aturan satu catatan per hari yang sama.
- Ikuti [README](../../README.md) untuk menjalankan fondasi React dan Hono.js. Endpoint `/api/health` menunjukkan status Worker dan apakah Project ID terisi.
- Isi ulang `FIREBASE_PROJECT_ID` di `.dev.vars` jika workspace baru belum memilikinya. Ambil ID proyek pengembangan yang disepakati di sesi sebelumnya.
- Untuk melanjutkan ABS-05, periksa akses jaringan ke `oauth2.googleapis.com`, `firestore.googleapis.com`, dan `identitytoolkit.googleapis.com`. Setelah akses tersedia, gunakan kredensial Google yang berizin untuk memverifikasi proyek sebelum menyambungkan Firebase Auth dan Firestore.
- JPG adalah flyer rekap harian satu kelas atau semua kelas. Flyer memuat angka ringkasan tanpa nama atau NISN. PDF mencakup laporan dan data operasional sesuai akses.
- Dua logo ada di percakapan. Tempatkan berkas logo asli saat tersedia sebagai file di workspace. Gunakan logo PRIMA landscape untuk header dan lambang SMP 1 Dawe persegi untuk ikon.
- Gunakan data siswa contoh saat membuat contoh, menguji, atau meninjau perubahan.
