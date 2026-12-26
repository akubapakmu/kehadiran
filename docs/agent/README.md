# Cara kerja agen aplikasi absensi

1. Koordinator membuka wawancara pada awal sesi. Baca [Konteks](CONTEXT.md) dan [Keputusan](DECISIONS.md) sebelum bertanya. Pakai pertanyaan singkat untuk keputusan yang memengaruhi hasil.
2. Pilih pekerjaan pada [Daftar tugas](TASKS.md). Catat ID, penanggung jawab, ruang lingkup, berkas, dan cara memastikan hasil.
3. Koordinator dapat menugaskan pekerjaan yang terpisah ke beberapa subagen bila lingkungan mendukungnya. Untuk tugas yang mengubah berkas, tetapkan satu penulis per bagian dan gunakan worktree terpisah bila perubahan berpotensi bertabrakan. Sampaikan kontrak data dan batas perubahan untuk tiap tugas.
4. Subagen melaporkan hasil, berkas atau bukti, pemeriksaan yang dijalankan, keputusan yang diperlukan, dan hambatan kepada koordinator.
5. Koordinator meninjau perubahan, menyatukan hasil, dan menjalankan pemeriksaan yang mewakili alur pengguna. Tulis keputusan yang disepakati dan perbarui [Progres](PROGRESS.md).
6. Sebelum menutup sesi, simpan tugas aktif, pertanyaan terbuka, dan konteks yang diperlukan oleh sesi berikutnya. Jika keputusan masih terbuka, lanjutkan pekerjaan yang dapat dikerjakan secara mandiri.

Pakai dokumen progres untuk mencatat hasil pemeriksaan aktual. Pakai dokumen keputusan untuk mencatat pilihan pengguna beserta pengaruhnya. Sisa pekerjaan yang menunggu lingkungan atau keputusan ada di [Daftar tugas](TASKS.md).

Saat merancang atau meninjau antarmuka, gunakan Impeccable dari direktori skill repo. Tulis dan tinjau teks antarmuka dengan skill di `.agents/skills/bahasa-indonesia-plain/SKILL.md`, dan sapa staf dengan "Anda". Saat membutuhkan ilustrasi keadaan kosong, adegan masuk, atau lapisan visual kartu bagikan, gunakan agen di `.agents/illustration/`. Untuk fitur kamera, uji izin perangkat, perangkat tanpa kamera, jaringan putus, dan pemindaian ganda.
