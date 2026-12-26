# Konteks sesi berikutnya

- Mulai dari [rancangan aplikasi](../absensi/rancangan.md), [keputusan](DECISIONS.md), dan [daftar tugas](TASKS.md).
- Seluruh keputusan hingga **D-50** sudah final. D-42 sampai D-45 mencatat pilihan perombakan UI. D-46 mencatat pemasangan logo landscape PRIMA. D-47 sampai D-50 mencatat izin daftar, koreksi, alasan, dan rekap ABS-08.
- **ABS-13**, **ABS-05**, **ABS-06**, **ABS-07**, **ABS-08**, dan **ABS-12** telah selesai. ABS-08 menambah tabel `/attendance`, koreksi wali kelas dengan alasan wajib dan audit transaksional, serta rekap `/reports`. ABS-12 mencakup tabel siswa, absensi, dan rekap.
- Perombakan UI Gerbang pagi sudah masuk `main` lewat PR #7: token terang, rel navy, teks Bahasa Indonesia lugas dengan sapaan Anda, ilustrasi katalog di `public/illustrations/`, kartu `og:image`, dan catatan rilis di `changelog/gerbang-pagi.mdx`.
- CI/deploy memakai Node.js 26. Lambang persegi SMP 1 Dawe tersimpan di `public/brand/logo-smp-1-dawe-square.jpg`. Logo landscape PRIMA tersimpan di `public/brand/logo-prima-landscape.png` dan dipakai di halaman masuk.
- Agen ilustrasi ada di `.agents/illustration/`. Ilustrasi yang lolos tinjauan masuk `public/illustrations/` beserta berkas asal. Model gambar tidak mengganti lambang, QR, atau foto siswa. Katalog masih melarang `attendance-chart` sampai rekap punya data nyata di lingkungan yang bisa ditinjau; ABS-09 tidak boleh memakai grafik karangan.
- Teks UI mengikuti `.agents/skills/bahasa-indonesia-plain/SKILL.md` dan menyapa staf dengan "Anda" (D-41).
- Pekerjaan berikutnya yang siap dimulai:
  1. **ABS-09** (ekspor XLSX rekap, PDF laporan & data operasional `jspdf-autotable` dengan kop logo landscape, serta flyer JPG harian tanpa nama/NISN sesuai D-10 & D-11 disertai arsip ke R2 `exports/`). Pakai angka rekap yang sama dengan `/api/reports/attendance`. Hadir dan Terlambat tetap dua angka yang tidak tumpang tindih.
- Izin pindai tetap `duty_teacher` dan `admin`. Lihat absensi: wali kelas, TU, kepala sekolah, admin. Koreksi: wali kelas aktif pada kelas catatan itu, plus admin. Rekap: kepala sekolah, TU, wali kelas, admin; wali kelas hanya kelasnya sesuai `classAssignments` dan D-24.
- Gunakan data siswa/staf contoh fiktif saat membuat contoh, menguji, atau meninjau perubahan.
- Verifikasi masuk staf di lingkungan awan ini terhambat karena `.dev.vars` tidak ada dan kata sandi staf tidak tersedia, sehingga layar `/attendance` dan `/reports` setelah login belum bisa dibuka di browser sesi ini.
