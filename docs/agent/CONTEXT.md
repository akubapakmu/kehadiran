# Konteks sesi berikutnya

- Mulai dari [rancangan aplikasi](../absensi/rancangan.md), [keputusan](DECISIONS.md), dan [daftar tugas](TASKS.md).
- Seluruh keputusan hingga **D-53** sudah final. D-42 sampai D-45 mencatat pilihan perombakan UI. D-46 mencatat pemasangan logo landscape PRIMA. D-47 sampai D-50 mencatat izin daftar, koreksi, alasan, dan rekap. D-51 mencatat ekspor. D-52 mencatat sisa uji kamera tiruan, catatan rilis absensi/rekap/ekspor, dan perapian `PRODUCT.md`. D-53 mencatat cadangan berkala.
- **ABS-01 sampai ABS-14** sudah Selesai. Aplikasi mencatat kedatangan, koreksi, rekap, unduhan, dan cadangan. Rancangan, README, katalog ilustrasi, dan daftar tugas sudah diselaraskan dengan kode.
- Sisa pekerjaan berstatus Menunggu:
  - **ABS-15** uji lapangan kamera laptop dan HP di sekolah.
  - **ABS-16** pemeriksaan hasil cetak PDF, flyer, dan kartu QR di sekolah.
  - **ABS-17** pemulihan data dari cadangan. Perlu keputusan alur.
  - **ABS-18** pemakaian prefiks penyimpanan `students/`. Perlu keputusan.
- Tidak ada tugas berstatus Siap. Jangan mulai ABS-17 atau ABS-18 sebelum pengguna memutuskan.
- Perombakan UI Gerbang pagi ada di `main`: token terang, rel navy, teks Bahasa Indonesia lugas dengan sapaan Anda, ilustrasi katalog di `public/illustrations/`, kartu `og:image`, dan catatan rilis di `changelog/gerbang-pagi.mdx` serta `changelog/absensi-rekap-ekspor.mdx`. Prompt sesi perombakan UI di `docs/agent/prompts/ui-overhaul.md` adalah arsip.
- CI/deploy memakai Node.js 26. Lambang persegi SMP 1 Dawe tersimpan di `public/brand/logo-smp-1-dawe-square.jpg`. Logo landscape PRIMA tersimpan di `public/brand/logo-prima-landscape.png` dan dipakai di halaman masuk.
- Agen ilustrasi ada di `.agents/illustration/`. Ilustrasi yang lolos tinjauan masuk `public/illustrations/` beserta berkas asal. Model gambar tidak mengganti lambang, QR, atau foto siswa. Katalog melarang `attendance-chart` karena rekap memakai tabel, PDF, dan flyer, bukan grafik karangan.
- Teks UI mengikuti `.agents/skills/bahasa-indonesia-plain/SKILL.md` dan menyapa staf dengan "Anda" (D-41).
- Izin pindai tetap `duty_teacher` dan `admin`. Lihat absensi: wali kelas, TU, kepala sekolah, admin. Koreksi: wali kelas aktif pada kelas catatan itu, plus admin. Rekap: kepala sekolah, TU, wali kelas, admin; wali kelas hanya kelasnya sesuai `classAssignments` dan D-24. Rekap wali lama hanya mencantumkan kelas pada tanggal yang masih tercakup penugasannya.
- Gunakan data siswa/staf contoh fiktif saat membuat contoh, menguji, atau meninjau perubahan.
- Lingkungan awan dapat masuk dengan akun staf fiktif. Jangan memakai atau mengubah akun admin sungguhan. Kamera fisik laptop dan HP tidak tersedia. Kamera tiruan Chrome sudah dipakai untuk QR, izin ditolak, dan lepas track. Chrome di VM ini hanya mengekspos satu kamera palsu. Tab kedua tidak mengubah `document.visibilityState`; lepas kamera saat tab tersembunyi diuji dengan peristiwa sintetis.
