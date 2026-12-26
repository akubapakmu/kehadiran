# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Staf SMP Negeri 1 Dawe Kudus. Siswa tidak punya akun dan tidak membuka aplikasi. Lima peran staf memakai halaman masuk yang sama:

- Guru piket memindai QR kedatangan di koridor sekolah yang terang, sering di HP, kadang di laptop.
- Wali kelas melihat kehadiran kelasnya dan mengoreksi catatan yang sudah ada dengan alasan wajib.
- TU mencari dan merawat data siswa di laptop. TU juga melihat absensi dan rekap, tanpa mengoreksi. TU dapat mengunduh Excel, PDF, flyer JPG, serta PDF daftar siswa dan daftar kelas.
- Kepala sekolah melihat rekap kehadiran. Kepala sekolah dapat mengunduh Excel, PDF rekap, dan flyer JPG.
- Admin mengatur sekolah, hari libur, logo, akun staf, dan cadangan data di laptop. Admin juga dapat mengoreksi catatan semua kelas.

Satu staf boleh memegang beberapa peran sekaligus.

Sesi ini tidak diwawancarai langsung. Peran, tugas, dan batasan di atas diambil dari keputusan D-01 hingga D-53 dan dari brief perombakan UI. Adegan pemakaian (koridor terang, HP guru piket, laptop TU atau admin) diambil dari brief itu dan ditandai sebagai inferensi.

## Product Purpose

PRIMA Absensi mencatat kedatangan siswa. Guru piket memindai QR yang hanya berisi NISN, atau memasukkan NISN secara manual dengan alasan jika kamera gagal atau kartu tertinggal. Sistem menyimpan satu catatan per siswa per hari sekolah. Tepat pada jam batas tetap Hadir. Setelah jam batas, status Terlambat. Hari libur menolak pencatatan.

Keberhasilan: guru piket bisa mencatat siswa berikutnya tanpa kehilangan nama, kelas, dan status di layar. Wali kelas bisa melihat dan mengoreksi catatan kelasnya. TU dan kepala sekolah bisa membaca rekap dan mengunduh berkas yang diizinkan. Admin bisa menjaga pengaturan sekolah.

## Positioning

Satu sekolah, lima peran staf, QR NISN, dan satu catatan kedatangan per hari. Siswa tidak masuk aplikasi. Kartu QR dicetak dari data sekolah, bukan dari akun siswa.

## Operating Context

- Halaman masuk: username dan kata sandi, atau akun Google yang diizinkan admin. Bootstrap admin pertama hanya saat belum ada staf.
- Pindai QR: kamera laptop atau HP, pilih perangkat, hasil nama, kelas, jam, dan status, 20 pemindaian terakhir, input manual NISN dengan alasan 3 sampai 300 karakter.
- Data siswa: tabel, filter, kelas, impor XLSX dengan pratinjau selisih, kartu QR PDF ukuran KTP dan PNG.
- Administrasi: pengaturan sekolah, hari libur, unggah logo, akun staf, penugasan wali kelas, serta cadangan data. Admin membuat cadangan sekarang, melihat cadangan terakhir, dan mengunduh berkas. Sistem juga membuat cadangan harian. Cadangan disimpan 3 tahun. Pemulihan otomatis belum tersedia.
- Absensi kelas: tabel catatan per tanggal, filter kelas dan status, urutan nama atau jam datang, dan formulir koreksi wali kelas.
- Rekap: tabel jumlah Hadir, Terlambat, Izin, Sakit, Alfa, dan siswa yang belum ada catatan. Staf dapat mengunduh Excel, PDF, dan flyer JPG sesuai filter.
- Laporan kelas PDF dari `/attendance`. Daftar siswa dan daftar kelas PDF dari `/students` untuk TU dan admin.

## Capabilities and Constraints

Yang sudah ada: masuk, bootstrap, shell, beranda, pindai, data siswa, administrasi, tabel absensi kelas, koreksi catatan dengan alasan wajib, rekap kehadiran, serta unduhan Excel, PDF, dan flyer JPG. Laporan kelas PDF, daftar siswa PDF, dan daftar kelas PDF juga sudah bisa diunduh sesuai peran. Admin dapat membuat cadangan data, melihat daftar cadangan, dan mengunduh berkas. Sistem membuat cadangan harian dan menyimpan cadangan 3 tahun.

Yang belum ada dan tidak boleh ditampilkan seolah sudah jalan: uji lapangan kamera laptop dan HP, pemeriksaan hasil cetak di sekolah, serta pemulihan data dari cadangan.

Batasan teknis yang harus tetap: React + Hono, kontrak API, RBAC, aturan absensi, impor XLSX, kartu QR, perilaku pemindai. Lambang persegi `public/brand/logo-smp-1-dawe-square.jpg` adalah merek sekolah, favicon, cadangan BrandMark, dan cadangan kartu QR. Logo landscape PRIMA ada di `public/brand/logo-prima-landscape.png` dan dipakai di halaman masuk. Jangan membuat tiruannya.

Teks antarmuka memakai Bahasa Indonesia lugas dan menyapa staf dengan "Anda". Tanggal seperti "4 Juni 2026". Jam seperti "10.00".

Data contoh di layar, log, tangkapan, dan video harus fiktif.

Inferensi sesi ini: aplikasi dipakai di luar ruangan dan di kelas, jadi antarmuka terang. Palet navy sekolah `#14496b` dipertahankan kecuali dunia visual yang dikunci menggantinya dengan palet yang didokumentasikan dari sekolah. Plus Jakarta Sans dan Hugeicons dipertahankan karena sudah self-hosted dan menjadi keputusan brief.

## Brand Commitments

- Nama produk: PRIMA Absensi
- Sekolah: SMP Negeri 1 Dawe Kudus
- Lambang persegi resmi di `public/brand/logo-smp-1-dawe-square.jpg`
- Logo landscape PRIMA resmi di `public/brand/logo-prima-landscape.png`
- Suara: Bahasa Indonesia lugas, sapaan "Anda", sentence case
- Jangan mengarang testimoni, logo pelanggan, atau angka pemakaian

## Evidence on Hand

- Lambang persegi: `public/brand/logo-smp-1-dawe-square.jpg`, `public/favicon.png`, `public/apple-touch-icon.png`
- Font: `public/fonts/plus-jakarta-sans-latin.woff2` dan `plus-jakarta-sans-latin-ext.woff2`
- Logo landscape PRIMA: `public/brand/logo-prima-landscape.png`
- Testimoni, angka pemakaian, foto siswa atau staf: tidak ada dan tidak boleh dikarang

## Product Principles

1. Tugas staf lebih dulu daripada hiasan. Guru piket harus membaca hasil pindai sambil siswa berikutnya maju.
2. Satu catatan per siswa per hari. Status dan alasan harus jujur.
3. Siswa tidak memakai aplikasi. Data siswa hanya untuk staf yang berwenang.
4. Layar yang belum selesai mengatakan belum tersedia. Jangan menampilkan tabel atau angka palsu.
5. Merek sekolah memakai berkas resmi. Model gambar tidak mengganti lambang, QR, atau foto.

## Accessibility & Inclusion

Target sentuh harus bisa dipakai di HP. Fokus keyboard harus terlihat. Kontras teks isi minimal 4.5:1. Status kehadiran dibedakan dengan teks dan ikon, bukan warna saja. Hormati `prefers-reduced-motion`.
