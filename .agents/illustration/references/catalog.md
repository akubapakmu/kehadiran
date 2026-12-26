# Katalog visual PRIMA Absensi

Gambar hanya untuk baris berstatus boleh. Baris lain dikerjakan dengan kode, aset resmi, atau berkas dari pengguna.

| ID | Permukaan | Kebutuhan | Rasio | Status |
| --- | --- | --- | --- | --- |
| `empty-students` | `/students` saat belum ada siswa | Map kelas dan lembar kosong di meja TU | `4:3` | Boleh |
| `empty-classes` | Dialog kelas saat belum ada kelas | Papan nama kelas kosong, tanpa tulisan | `4:3` | Boleh |
| `empty-scans` | `/scan` saat belum ada kedatangan | Kartu pelajar dan gerbang pagi, tanpa wajah | `4:3` | Boleh, kecil, teks tetap utama |
| `camera-denied` | `/scan` saat kamera ditolak | Kamera tertutup dan kartu NISN di sampingnya | `1:1` | Boleh, kecil |
| `holiday` | Pemindaian pada hari libur | Halaman sekolah yang sepi, tanpa tulisan | `16:9` | Boleh |
| `login-scene` | `/login` | Satu adegan masuk sekolah yang tenang | `4:3` atau `3:4` | Boleh hanya jika dunia visual memintanya |
| `og-support` | Kartu bagikan | Latar atau objek pendukung di belakang cuplikan UI nyata | `16:9` | Boleh sebagai lapisan, bukan pengganti UI |
| `changelog-cover` | Sampul catatan rilis | Objek pendukung di samping cuplikan UI nyata | `16:9` | Boleh sebagai lapisan |
| `school-mark` | Navigasi, favicon, kartu QR | Lambang SMP 1 Dawe | — | Dilarang. Pakai `public/brand/logo-smp-1-dawe-square.jpg` |
| `prima-landscape` | Masuk, kop PDF, flyer | Logo landscape PRIMA | — | Dilarang. Pakai `public/brand/logo-prima-landscape.png` |
| `student-photo` | Data siswa | Foto profil | — | Dilarang |
| `qr-code` | Kartu pelajar | Kode QR NISN | — | Dilarang. Dibuat oleh pustaka `qrcode` |
| `ui-screenshot` | Semua layar kerja | Tabel, formulir, hasil pindai | — | Dilarang. Bangun dengan komponen |
| `attendance-chart` | Rekap | Angka kehadiran | — | Dilarang sampai ABS-08 dan ABS-09 punya data nyata |

Keadaan kosong yang sudah ada di kode dan boleh mendapat gambar setelah desain ulang: belum ada siswa, belum ada kelas, belum ada pemindaian hari ini, kamera ditolak, dan hari libur. Keadaan "fitur belum tersedia" pada `/attendance` dan `/reports` cukup dengan teks dan tombol. Jangan menutupi fitur yang belum ada dengan ilustrasi seolah fitur itu sudah jalan.
