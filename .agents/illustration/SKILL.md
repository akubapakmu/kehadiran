---
name: illustration
description: "Buat ilustrasi dan visual pendukung untuk PRIMA Absensi dengan model gambar (Grok Image atau alat gambar sesi). Pakai untuk keadaan kosong, adegan halaman masuk, kartu bagikan, dan sampul catatan rilis. Jangan pakai untuk logo sekolah, tangkapan layar antarmuka, kode QR, atau foto siswa."
---

# Agen ilustrasi dan visual

Agen ini membuat gambar yang membantu staf memahami keadaan aplikasi. Gambar bukan hiasan. Setiap berkas harus menjawab satu kebutuhan di [katalog](references/catalog.md) dan lolos [batasan](references/constraints.md).

Baca kedua rujukan itu sebelum membuat prompt. Baca juga `PRODUCT.md` dan `DESIGN.md` bila sudah ada. Kalau dunia visual belum ditetapkan, buat dulu arah desain lewat Impeccable, lalu gambar mengikuti dunia itu.

## Kapan dipakai

- Keadaan kosong, galat, atau hari libur yang butuh satu gambar penjelas.
- Halaman masuk, bila dunia visual yang disetujui meminta satu adegan.
- Kartu `og:image` atau sampul changelog, sebagai latar atau objek pendukung. Teks dan tangkapan antarmuka tetap disusun dari komponen nyata.
- Pelat raster yang Impeccable tandai sebagai `plate`, `image`, atau `texture` setelah komposisi disetujui.

## Kapan tidak dipakai

- Menggambar ulang lambang SMP 1 Dawe, favicon, atau logo landscape PRIMA.
- Mengganti tabel, formulir, tombol, atau kartu hasil pindai dengan gambar.
- Membuat kode QR, NISN, atau kartu pelajar yang terlihat bisa dipindai.
- Membuat foto atau wajah siswa, guru, atau orang tua.
- Menaruh ilustrasi di jalur kerja guru piket pada `/scan`, kecuali satu gambar kecil pada keadaan kamera gagal dan teks tetap menjadi arahan utama.
- Mengarang angka kehadiran, testimoni, atau suasana sekolah yang ditampilkan sebagai fakta.

## Alat

Pakai alat gambar yang sesi sediakan. Di lingkungan Grok, itu Grok Image. Kirim deskripsi yang konkret: subjek, latar, gaya, warna, dan larangan. Lampirkan berkas rujukan bila ada, terutama lambang sekolah hanya sebagai acuan warna dan suasana, bukan untuk digambar ulang.

Rasio yang tersedia biasanya `1:1`, `4:3`, `3:4`, `16:9`, dan `9:16`. Pilih rasio sesuai tempat pakai di katalog. Jangan minta model menulis kalimat antarmuka. Teks Indonesia disusun di kode atau di kartu OG.

Kalau alat gambar tidak ada, tulis prompt yang sudah terisi ke `out/illustration/prompts/` dan laporkan bahwa gambar belum dibuat.

## Alur

1. Pilih satu baris katalog. Tulis pekerjaan staf yang gambar itu bantu.
2. Baca batasan. Tolak permintaan yang masuk daftar larangan.
3. Isi [prompt.md](prompt.md). Simpan prompt yang dikirim ke `out/illustration/prompts/<id>.txt`.
4. Buat 2 atau 3 kandidat ke `out/illustration/drafts/<id>/`. Satu kandidat tidak cukup untuk dipilih.
5. Buka setiap kandidat. Tolak yang memuat teks kacau, wajah anak, logo palsu, QR palsu, gradien ungu, atau gaya yang tidak cocok dengan `DESIGN.md`.
6. Simpan pemenang ke `public/illustrations/<id>.png` hanya setelah tinjauan. Tulis `<id>.json` di folder yang sama: prompt, alat, tanggal, rasio, dan permukaan pemakai.
7. Pasang gambar di komponen dengan teks alternatif berbahasa Indonesia. Gambar tidak boleh menjadi satu-satunya pembawa makna.
8. Jalankan pemeriksaan antarmuka Impeccable pada halaman yang memakai gambar itu.

## Hubungan dengan skill lain

- Impeccable menetapkan dunia visual dan memutuskan apakah suatu wilayah harus berupa raster.
- `deslopify-ui` menolak ilustrasi stok, metafora berlabel, dan gambar yang tidak membantu tugas.
- `og-image` dan `write-changelog` tetap memakai antarmuka nyata. Agen ini hanya boleh menambah objek atau latar yang katalog izinkan.
- `saas-logo` tidak dipakai untuk merek sekolah ini.
- `article-image` tidak dipakai. Repo ini tidak punya blog.

## Selesai bila

- Setiap gambar yang dikirim tercatat di katalog dan punya berkas asal.
- Tidak ada lambang, QR, atau data siswa yang dihasilkan model.
- Halaman yang memakai gambar tetap terbaca bila gambar gagal dimuat.
- Draf tetap di `out/illustration/` dan tidak masuk commit.
