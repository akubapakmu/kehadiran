# Templat prompt gambar

Isi setiap slot. Hapus slot yang tidak berlaku. Kirim teks hasilnya apa adanya ke alat gambar, lalu simpan teks yang sama sebagai catatan asal.

```text
Buat 1 ilustrasi untuk aplikasi absensi sekolah PRIMA Absensi, SMP Negeri 1 Dawe Kudus.

KEBUTUHAN
{{id katalog dan pekerjaan staf yang gambar ini bantu}}

SUBJEK
{{benda atau tempat, bukan wajah orang. Contoh: kartu QR di tangan, gerbang sekolah pagi hari, meja TU dengan map kelas}}

GAYA
{{ikuti DESIGN.md. Jika belum ada: ilustrasi datar yang tenang, garis jelas, sedikit bayangan, cocok untuk layar kerja siang hari}}

WARNA
Latar terang. Aksen utama navy sekolah sekitar #14496b, kecuali DESIGN.md menetapkan palet lain. Satu aksen saja. Tanpa gradien ungu, tanpa neon, tanpa kisi latar.

KOMPOSISI
{{rasio}}. Subjek di tengah atau sedikit ke satu sisi. Sisakan ruang kosong. Jangan penuhi bingkai.

TEKS
Jangan tulis kata, huruf, angka, NISN, atau label di dalam gambar.

LARANGAN
Jangan gambar lambang sekolah, logo PRIMA, kode QR yang terbaca, wajah siswa atau guru, seragam yang meniru anak nyata, tangkapan layar aplikasi, atau suasana yang terlihat seperti foto dokumenter.

KELUARAN
Satu gambar utuh, siap dipotong ke {{ukuran pakai}}.
```

Untuk pelat transparan, tambahkan: `Latar transparan. Subjek terpotong rapi, tanpa halo.`

Untuk kartu bagikan, gambar ini hanya latar atau objek. Judul dan cuplikan antarmuka disusun terpisah dari komponen aplikasi.
