# Konteks sesi berikutnya

- Mulai dari [rancangan aplikasi](../absensi/rancangan.md), [keputusan](DECISIONS.md), dan [daftar tugas](TASKS.md).
- Seluruh keputusan hingga **D-51** sudah final. D-42 sampai D-45 mencatat pilihan perombakan UI. D-46 mencatat pemasangan logo landscape PRIMA. D-47 sampai D-50 mencatat izin daftar, koreksi, alasan, dan rekap ABS-08. D-51 mencatat ekspor ABS-09.
- **ABS-13**, **ABS-05**, **ABS-06**, **ABS-07**, **ABS-08**, **ABS-09**, **ABS-10**, dan **ABS-12** telah selesai. ABS-09 menambah unduhan Excel/PDF rekap, PDF laporan kelas, PDF daftar siswa dan kelas, flyer JPG harian tanpa nama/NISN, serta arsip R2 `exports/`. ABS-10 menguji akses, kamera tanpa perangkat, tabel, impor, dan hasil cetak dengan akun staf fiktif.
- Perombakan UI Gerbang pagi sudah masuk `main` lewat PR #7: token terang, rel navy, teks Bahasa Indonesia lugas dengan sapaan Anda, ilustrasi katalog di `public/illustrations/`, kartu `og:image`, dan catatan rilis di `changelog/gerbang-pagi.mdx`.
- CI/deploy memakai Node.js 26. Lambang persegi SMP 1 Dawe tersimpan di `public/brand/logo-smp-1-dawe-square.jpg`. Logo landscape PRIMA tersimpan di `public/brand/logo-prima-landscape.png` dan dipakai di halaman masuk.
- Agen ilustrasi ada di `.agents/illustration/`. Ilustrasi yang lolos tinjauan masuk `public/illustrations/` beserta berkas asal. Model gambar tidak mengganti lambang, QR, atau foto siswa. Katalog masih melarang `attendance-chart` sampai rekap punya data nyata di lingkungan yang bisa ditinjau; ABS-09 tidak boleh memakai grafik karangan.
- Teks UI mengikuti `.agents/skills/bahasa-indonesia-plain/SKILL.md` dan menyapa staf dengan "Anda" (D-41).
- Tidak ada tugas berikutnya yang berstatus Siap. Semua tugas ABS-01 sampai ABS-13 sudah Selesai.
- Izin pindai tetap `duty_teacher` dan `admin`. Lihat absensi: wali kelas, TU, kepala sekolah, admin. Koreksi: wali kelas aktif pada kelas catatan itu, plus admin. Rekap: kepala sekolah, TU, wali kelas, admin; wali kelas hanya kelasnya sesuai `classAssignments` dan D-24. Rekap wali lama hanya mencantumkan kelas pada tanggal yang masih tercakup penugasannya.
- Gunakan data siswa/staf contoh fiktif saat membuat contoh, menguji, atau meninjau perubahan.
- Lingkungan awan sesi ABS-10 dapat masuk dengan akun staf fiktif. Jangan memakai atau mengubah akun admin sungguhan. Kamera fisik laptop dan HP tidak tersedia di lingkungan itu; pesan perangkat tidak ditemukan dan catatan manual sudah diuji. Izin kamera ditolak tidak muncul di UI karena browser lebih dulu gagal karena tidak ada perangkat video.
