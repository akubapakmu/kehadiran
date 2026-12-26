---

name: PRIMA Absensi
description: Alat kerja staf SMP Negeri 1 Dawe Kudus untuk mencatat kedatangan siswa.
colors:
primary: "#14496b"
primary-hover: "#0f3a56"
primary-foreground: "#ffffff"
background: "#eef3f6"
surface: "#ffffff"
surface-subtle: "#e4edf2"
foreground: "#102432"
muted: "#d9e4eb"
muted-foreground: "#3d5566"
border: "#c5d4de"
border-strong: "#8aa0b0"
status-present: "#1f7a4d"
status-late: "#b45309"
status-reject: "#b42318"
ring: "#14496b"
typography:
display:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "3rem"
fontWeight: 700
lineHeight: 1.05
letterSpacing: "-0.03em"
headline:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "1.75rem"
fontWeight: 700
lineHeight: 1.2
letterSpacing: "-0.02em"
title:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "1.125rem"
fontWeight: 600
lineHeight: 1.35
body:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "0.9375rem"
fontWeight: 400
lineHeight: 1.55
label:
fontFamily: "Plus Jakarta Sans, system-ui, sans-serif"
fontSize: "0.8125rem"
fontWeight: 600
lineHeight: 1.3
rounded:
sm: "8px"
md: "12px"
lg: "16px"
spacing:
sm: "8px"
md: "16px"
lg: "24px"
xl: "32px"
components:
button-primary:
backgroundColor: "{colors.primary}"
textColor: "{colors.primary-foreground}"
rounded: "{rounded.sm}"
padding: "10px 16px"
height: "44px"
button-primary-hover:
backgroundColor: "{colors.primary-hover}"
textColor: "{colors.primary-foreground}"
button-outline:
backgroundColor: "{colors.surface}"
textColor: "{colors.foreground}"
rounded: "{rounded.sm}"
padding: "10px 16px"
height: "44px"
input:
backgroundColor: "{colors.surface}"
textColor: "{colors.foreground}"
rounded: "{rounded.sm}"
padding: "10px 12px"
height: "44px"
nav-active:
backgroundColor: "{colors.surface}"
textColor: "{colors.primary}"
rounded: "{rounded.sm}"
---

# Design System: PRIMA Absensi

<!-- SEED: Gerbang pagi dipilih untuk perombakan ini. Perbarui token dari kode setelah layar selesai. -->

## Overview

**Creative North Star: "Gerbang pagi"**

Staf memakai aplikasi ini di koridor yang terang dan di meja TU. Dunia visualnya adalah pemeriksaan kedatangan: satu siswa, nama yang terbaca dari jauh, kelas, dan status. Rel navigasi memakai navy sekolah. Bidang kerja tetap terang. Hasil pindai membesar; panel lain meredup sampai nama dan status terbaca.

Plus Jakarta Sans tetap dipakai karena sudah di-host sendiri dan ditetapkan brief. Lambang persegi sekolah tetap menjadi merek navigasi. Logo landscape PRIMA dipakai di halaman masuk.

Arah ini menolak situs pemasaran, konsol gelap, dan dasbor yang menumpuk kartu metrik.

**Key Characteristics:**

- UI terang untuk koridor dan kelas
- Rel navy sekolah, bidang kerja putih
- Hasil nama, kelas, dan status lebih besar daripada kontrol lain
- Status kehadiran memakai warna dan teks
- Sentence case, sapaan Anda

## Colors

Palet sekolah: navy untuk merek dan tindakan utama, hijau untuk Hadir, jingga untuk Terlambat, merah untuk ditolak.

### Primary

- **Navy sekolah** (#14496b): rel navigasi, tombol utama, fokus.

### Neutral

- **Kabut koridor** (#eef3f6): latar halaman.
- **Kertas kerja** (#ffffff): permukaan formulir, tabel, dan hasil.
- **Tinta** (#102432): teks utama.
- **Tinta redup** (#3d5566): teks sekunder, kontras minimal 4.5:1 di atas putih.

### Named Rules

**The Status Color Rule.** Hijau, jingga, dan merah hanya untuk status kehadiran atau galat. Jangan dipakai sebagai hiasan.

**The Light Corridor Rule.** Halaman kerja tetap terang. Mode gelap tidak dipakai.

## Typography

**Display Font:** Plus Jakarta Sans
**Body Font:** Plus Jakarta Sans
**Label Font:** Plus Jakarta Sans

**The Scale First Rule.** Hierarki datang dari ukuran. Nama siswa pada hasil pindai jauh lebih besar daripada label.

### Hierarchy

- **Display** (700, 3rem, 1.05): nama siswa pada hasil pindai.
- **Headline** (700, 1.75rem, 1.2): judul halaman.
- **Title** (600, 1.125rem, 1.35): judul bagian.
- **Body** (400, 0.9375rem, 1.55): teks isi.
- **Label** (600, 0.8125rem, 1.3): label formulir dan kolom.

## Layout

Desktop memakai rel kiri 248px dan bidang kerja. HP memakai kepala lengket dan laci. Target sentuh minimal 44px. Jarak mengikuti kelipatan 8px. Tabel siswa tetap tabel karena TU membandingkan banyak baris.

## Elevation & Depth

Permukaan kerja datar dengan garis tepi. Bayangan hanya untuk hasil pindai yang sedang dibaca dan untuk dialog yang mengambang.

**Shadow Vocabulary**

- **Hasil aktif** (`0 10px 30px rgba(16, 36, 50, 0.08)`): kartu hasil pindai.
- **Dialog** (`0 16px 40px rgba(16, 36, 50, 0.16)`): panel yang menutupi halaman.

## Shapes

Sudut kontrol 8px. Kartu hasil 16px. Jangan memakai pil untuk tombol kerja.

## Components

### Buttons

Tombol utama navy, tinggi 44px, kata kerja aktif. Tombol hapus berdiri terpisah dari tombol simpan.

### Inputs

Label di atas kolom. Tinggi 44px. Galat menjelaskan apa yang terjadi dan langkah berikutnya.

### Navigation

Rel navy. Item aktif putih dengan teks navy. Menu yang tidak boleh dibuka peran itu disembunyikan.

### Scan result

Komponen tanda tangan. Nama, kelas, jam, dan status. Kamera dan daftar terakhir lebih redup selama hasil tampil.

## Do's and Don'ts

### Do:

- **Do** pakai lambang `public/brand/logo-smp-1-dawe-square.jpg` di navigasi ringkas dan logo landscape `public/brand/logo-prima-landscape.png` di halaman masuk, sampai Admin mengunggah pengganti.
- **Do** tulis tanggal seperti 4 Juni 2026 dan jam seperti 10.00.
- **Do** tampilkan tabel absensi dan rekap dari data sekolah. Unduhan memakai filter yang sedang dipilih dan seluruh baris hasil filter.

### Don't:

- **Don't** membuat tiruan logo landscape PRIMA.
- **Don't** menampilkan ID tugas, Firestore, R2, atau Hono kepada staf.
- **Don't** menaruh ilustrasi di hasil pindai guru piket.
- **Don't** memakai tampilan situs pemasaran.
