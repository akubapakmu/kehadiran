# Agen ilustrasi dan visual

Folder ini adalah rumah agen pembuat ilustrasi dan visual untuk PRIMA Absensi. Skill yang dibaca agen ada di [SKILL.md](SKILL.md).

Pakai folder ini saat sesi perlu gambar yang kode tidak bisa menggambar dengan jujur: keadaan kosong, adegan masuk, kartu bagikan, atau sampul catatan rilis. Jangan pakai folder ini untuk mengganti lambang sekolah, menggambar antarmuka, atau membuat foto siswa.

## Isi folder

| Berkas | Fungsi |
| --- | --- |
| [SKILL.md](SKILL.md) | Alur kerja agen, alat gambar, dan batas pemakaian |
| [prompt.md](prompt.md) | Templat prompt gambar |
| [references/catalog.md](references/catalog.md) | Daftar visual yang aplikasi ini butuhkan, beserta yang dilarang |
| [references/constraints.md](references/constraints.md) | Aturan merek, privasi, dan penolakan hasil |

## Tempat berkas

| Lokasi | Isi |
| --- | --- |
| `out/illustration/` | Draf dan lembar banding. Diabaikan Git. |
| `public/illustrations/` | Aset yang sudah lolos tinjauan dan dipakai aplikasi |
| `public/brand/` | Lambang resmi sekolah. Agen ilustrasi hanya membaca, tidak menimpa. |

Setiap berkas yang dikirim ke `public/illustrations/` wajib punya catatan asal: prompt yang benar-benar dikirim, alat, tanggal, dan permukaan yang memakainya.
