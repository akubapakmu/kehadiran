# Konteks sesi berikutnya

- Mulai dari [rancangan aplikasi](../absensi/rancangan.md), [keputusan](DECISIONS.md), dan [daftar tugas](TASKS.md).
- Seluruh keputusan hingga **D-45** sudah final. D-42 sampai D-45 mencatat pilihan perombakan UI: beranda guru piket mengutamakan pindai, hasil pindai di HP tetap paling menonjol, tampilan alat kerja sekolah, dan dunia visual Gerbang pagi.
- **ABS-13**, **ABS-05**, **ABS-06**, dan **ABS-07** telah selesai dan sudah masuk `main`.
- Perombakan UI Gerbang pagi sudah dikerjakan di cabang `cursor/ui-overhaul-prima-814d`: token terang, rel navy, teks Bahasa Indonesia lugas dengan sapaan Anda, ilustrasi katalog di `public/illustrations/`, kartu `og:image`, dan catatan rilis di `changelog/gerbang-pagi.mdx`.
- Backend dan kontrak API tidak diubah. ABS-08 dan ABS-09 tetap layar jujur yang belum tersedia.
- CI/deploy memakai Node.js 26. Lambang persegi SMP 1 Dawe tersimpan di `public/brand/logo-smp-1-dawe-square.jpg`. Logo landscape PRIMA belum tersedia.
- Agen ilustrasi ada di `.agents/illustration/`. Ilustrasi yang lolos tinjauan masuk `public/illustrations/` beserta berkas asal. Model gambar tidak mengganti lambang, QR, atau foto siswa.
- Teks UI mengikuti `.agents/skills/bahasa-indonesia-plain/SKILL.md` dan menyapa staf dengan "Anda" (D-41).
- Pekerjaan berikutnya yang siap dimulai:
  1. **ABS-08** (tabel `/attendance` untuk wali kelas/TU/kepala sekolah/admin, formulir koreksi wali kelas untuk status Izin/Sakit/Alfa/Hadir/Terlambat dengan alasan wajib dan penulisan log audit transaksional di `attendanceDays/{date}/entries/{studentId}/changes/{id}` sesuai D-22, serta cakupan periode penugasan wali kelas sesuai D-24 dan tampilan awal rekap kepala sekolah).
  2. **ABS-09** (ekspor XLSX rekap, PDF laporan & data operasional `jspdf-autotable` dengan kop logo landscape, serta flyer JPG harian tanpa nama/NISN sesuai D-10 & D-11 disertai arsip ke R2 `exports/`).
- Gunakan data siswa/staf contoh fiktif saat membuat contoh, menguji, atau meninjau perubahan.
- Verifikasi masuk staf di lingkungan awan ini terhambat karena `.dev.vars` tidak ada, sehingga layar setelah login belum bisa dibuka tanpa secret lokal.
