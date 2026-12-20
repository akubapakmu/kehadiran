# Keputusan aplikasi absensi

## Disepakati

| ID | Keputusan |
| --- | --- |
| D-01 | Guru piket memindai QR saat siswa datang. Satu catatan per siswa per hari. Jam batas membedakan hadir dan terlambat. |
| D-02 | Admin mengelola akun dan konfigurasi. TU mengelola data siswa dan ekspor. Guru piket memindai. Wali kelas mengoreksi kelasnya. Kepala sekolah melihat rekap. Siswa tanpa akun. |
| D-03 | Versi pertama untuk satu sekolah. Admin memilih zona waktu dan batas terlambat saat konfigurasi awal. |
| D-04 | Admin menetapkan username bebas yang unik dan email Google staf yang diizinkan. |
| D-05 | Tahap ini menghasilkan rancangan dan catatan keputusan. Implementasi dimulai setelah keputusan utama disepakati. |
| D-06 | QR memuat NISN saja. Stack mencakup TypeScript, React, Cloudflare Workers, Firebase, shadcn/ui, Radix UI, dan Hugeicons. |
| D-07 | Pakai Hono.js sebagai framework API. Kode backend memakai TypeScript dan berjalan di Cloudflare Workers. |
| D-08 | Repo aplikasi adalah `sigrak/spensada-kehadiran`. Gunakan logo PRIMA landscape dan lambang SMP 1 Dawe persegi dari pengguna. |
| D-09 | Pemindaian NISN memakai kamera browser di laptop atau HP. Tabel mendukung pengurutan dan filter. |
| D-10 | JPG berupa flyer rekap satu hari untuk satu kelas atau semua kelas. Isinya logo, tanggal, angka per status, dan ringkasan per kelas. Flyer tidak memuat nama dan NISN. |
| D-11 | PDF tersedia untuk laporan dan data operasional. Hak unduh PDF dan JPG mengikuti peran. TU mencakup data operasional, kepala sekolah mencakup rekap, dan wali kelas mencakup laporan kelas yang ditugaskan. |
| D-12 | Ketika kamera gagal atau siswa lupa membawa QR, guru piket boleh memasukkan NISN secara manual. Sistem menyimpan alasan, pelaku, sumber, dan waktu. Aturan satu catatan per siswa per hari berlaku pada kedua jalur. |
| D-13 | Gunakan proyek Firebase pengembangan yang sudah ada. Pengguna memberikan Project ID untuk konfigurasi lokal. |

## Wawancara terbuka

| ID | Pertanyaan | Pengaruh |
| --- | --- | --- |
| W-03 | Apakah Excel cukup untuk impor data siswa dan ekspor rekap? Saat NISN sudah ada, baris memperbarui data atau menunggu keputusan TU? | Kolom templat dan aturan impor. |
| W-04 | Apakah wali kelas boleh mencatat izin, sakit, atau alfa, dan kapan koreksi dikunci? | Status, izin, dan audit koreksi. |
| W-05 | Jika waktu datang tepat pada jam batas, apakah statusnya tetap Hadir? Siapa menetapkan hari libur dan menangani pemindaian di luar hari sekolah? | Penentuan status dan kalender. |
| W-06 | Apakah staf dapat memegang beberapa peran? Seberapa jauh wali kelas bisa melihat riwayat saat penugasan berganti? | Model izin dan periode penugasan. |
| W-07 | Apa edisi dan lokasi Firestore proyek pengembangan? Berapa lama menyimpan catatan dan audit? | Konfigurasi pengembangan, uji, dan produksi. |

## Usulan teknis untuk pembuktian

- Verifikasi Hono.js, Firestore REST, dan pembuatan sesi Firebase pada Workerd sebelum membangun fitur lain yang bergantung padanya.
- Pakai transaksi Firestore untuk pemindaian dan koreksi. Gunakan waktu Worker sebagai sumber waktu.
- Uji kompatibilitas login dengan username bebas dan penautan Google ke UID yang sama sebelum menetapkan pola sesi.
- Gunakan TanStack Table untuk pengurutan, filter, dan halaman. Uji bahwa API dan ekspor menerapkan urutan serta filter pada semua hasil yang berada dalam cakupan akses staf.
