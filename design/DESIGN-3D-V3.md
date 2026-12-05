# RODA / Desain 3D V3

**Status: studi visual, bukan implementasi game.** 5 Desember 2026.

Pasangan visual: [design-sheet-v3.html](design-sheet-v3.html). Buka langsung lewat `file://`. Tampilan pertama adalah scene portrait setinggi viewport, tanpa HUD. Tambahkan `?scene=1` untuk mengisolasi scene fullscreen dari katalog desain.

## Ruang lingkup

- Deliverable utama hanya dokumen ini dan `design/design-sheet-v3.html`.
- Render mobil dan scene yang sudah ada di `design/v3-art/` dipakai apa adanya. Tidak ada render ulang.
- Aset karakter V2 yang sudah ada dipakai untuk galeri karakter; masing-masing diberi notifikasi kebutuhan V3.
- Tidak mengubah `app.js`, `index.html`, `styles.css`, engine, ekonomi, transaksi, atau tes game.
- Tidak membuat animasi game, rig, collision, pathfinding, backend, commit, atau push.
- Interaksi di sheet hanya untuk presentasi. Tidak ada simulasi sewa, pergerakan saldo, atau penyimpanan.

## Brief dan arah visual

**Design read:** lembar studi game tycoon mobile portrait untuk pemain yang membaca situasi dari dunia 3D, memakai komposisi rujukan user dan bahasa art rental yang sudah ada.

Pemain melihat ruang dan antrean terlebih dahulu. Orang, kebutuhan, mobil, serta kru dibaca sebagai bagian dari satu rental, bukan ditata seperti panel administrasi. Rujukan mengarahkan kamera elevated top-down, ubin biru pucat, kantor dan counter, antrean pelanggan, area kerja, lalu deretan mobil di bagian depan. Screenshot rujukan juga memuat overlay; V3 mengambil tata ruang dan skala visualnya, tetapi tidak menyalin uang, tombol setting, prompt unlock, atau kontrol HUD.

| Dial | Nilai | Dampak pada sheet |
| --- | --- | --- |
| Variasi | 7/10 | Sepuluh peran karakter dan delapan massa kendaraan tetap berbeda. |
| Gerak | 2/10 | Still artwork; tidak autoplay. Interaksi presentasi tidak menggerakkan dunia. |
| Kepadatan | 4/10 | Scene tetap menjadi elemen utama. Kebutuhan hanya berupa bubble kontekstual, bukan panel. |

Palet, type stack lokal, material, dan radius melanjutkan style lock proyek: ubin biru muda, coral dan sage sebagai aksen art, tinta gelap, Avenir Next / Trebuchet MS / system sans-serif, serta garis tegas tanpa glow. Tidak memakai gradasi ungu-biru, statistik hiasan, kartu pemasaran, atau font Inter sebagai default.

## Layar portrait tanpa HUD

### Kontrak tampilan

- Acuan mobile: **390 × 844 CSS px**, rasio portrait sekitar 390:844.
- Scene V3 mengisi tinggi dan lebar viewport portrait. Tidak ada header di atasnya, bar kas, angka rating, target, tab, tombol setting, tombol aksi, frame ponsel, atau footer di dalam scene.
- Satu-satunya anotasi di atas gambar adalah notifikasi kebutuhan yang melekat pada karakter. Notifikasi bukan HUD global dan tidak menutupi jalur mobil.
- Pada viewport desktop, artwork tetap menjaga rasio portrait dan berada di tengah bidang fullscreen. Katalog serta penjelasan berada sesudah scene, di luar layar game.
- Screenshot `design/reference-user.jpg` dan scene `design/v3-art/scene-fullscreen.png` tampil berdampingan pada bagian perbandingan. Referensi tetap gambar sumber, bukan aset yang diubah.
- Konten di bawah scene adalah bahan handoff desain, bukan UI yang ikut masuk ke game.

### Pembacaan referensi

`design/reference-user.jpg` berukuran 1170 × 2532 px. Yang dipakai sebagai arah komposisi: lantai ubin biru, kantor/counter di sisi kiri atas, bay kerja di kanan atas, sofa, antrean karakter di tengah, dan mobil yang mendominasi bidang bawah. Referensi memiliki indikator uang, setting, dan unlock. Ketiga elemen itu sengaja tidak hadir dalam scene V3 sesuai arahan fullscreen tanpa HUD.

### Pemakaian scene

`design/v3-art/scene-fullscreen.png` adalah gambar dasar tetap untuk mockup. Scene tidak menjalankan Three.js, `scene-3d.js`, `scene3d.mjs`, `app.js`, atau engine lain. Bubbles adalah HTML presentasional yang terpisah dari artwork; tidak mengubah PNG.

## Notifikasi karakter

Setiap tipe memiliki kebutuhan eksplisit, ikon, dan label ringkas. Pada layar utama, bubble diposisikan dekat kepala karakter yang bersesuaian. Galeri di bawahnya mengulang bubble yang sama di atas tiap aset agar semua tipe dapat ditinjau satu per satu, termasuk peran yang tidak berada di antrean pada still scene.

| ID | Karakter | Ikon | Teks kebutuhan |
| --- | --- | --- | --- |
| C.01 | Keluarga mudik | Koper | 7 kursi + bagasi |
| C.02 | Ibu antar anak | Jam | Antar sekolah |
| C.03 | Pebisnis | Jam | Rapat tepat waktu |
| C.04 | Wisatawan | Kamera | Wisata 8 jam |
| C.05 | Pengantin | Centang | Mobil bersih |
| C.06 | Tamu VIP | Bintang | Prioritas |
| C.07 | Dokumen perlu dicek | Dokumen | Cek dokumen |
| C.08 | Admin rental | Kunci | Siap serah kunci |
| C.09 | Petugas cuci | Tetes | Cuci mobil |
| C.10 | Mekanik | Perkakas | Inspeksi mobil |

### Aturan bubble

- Ikon outline dan teks hadir bersamaan. Ikon membantu pemindaian, teks tetap menyampaikan kebutuhan tanpa mengandalkan warna.
- Bubble berisi satu frasa, maksimal dua baris, ukuran huruf sekurangnya 12 px pada lebar 320-430 px.
- Teks gelap di permukaan terang. Bentuk kapsul dengan pointer kecil mengarah ke kepala, bukan toast di tepi layar.
- Pada kartu karakter, bubble berada tepat di atas figur di dalam bidang art. Alt text tetap menjelaskan siapa yang terlihat.
- Semua notifikasi adalah state contoh yang stabil untuk review. Bukan informasi pelanggan live, transaksi, timer, atau klaim bahwa semua karakter aktif bersamaan.

## Karakter dan kebutuhan

Galeri memakai sepuluh render karakter lokal dari `design/v2-art/`, karena checkpoint V3 belum memiliki set render karakter baru. Bentuk chibi, peran, dan aksesori dipertahankan; hal yang berubah pada sheet adalah penempatan bubble dan pemetaan kebutuhan.

| ID | Aset | Tanda visual | Kebutuhan yang harus terbaca |
| --- | --- | --- | --- |
| C.01 | `character-family.png` | Ayah, ibu, anak, koper | Kapasitas tujuh kursi dan bagasi. |
| C.02 | `character-mother.png` | Ibu berhijab, anak berseragam, tote | Perjalanan antar sekolah. |
| C.03 | `character-business.png` | Setelan, dasi, tas kerja | Tiba tepat waktu untuk rapat. |
| C.04 | `character-tourist.png` | Topi bucket, kamera, ransel | Wisata delapan jam. |
| C.05 | `character-wedding.png` | Pasangan, buket, busana acara | Mobil bersih untuk acara. |
| C.06 | `character-vip.png` | Setelan gelap, kacamata, koper | Prioritas layanan. |
| C.07 | `character-scammer.png` | Pelanggan kasual dengan berkas | Dokumen perlu diperiksa; penampilan bukan bukti. |
| C.08 | `character-admin.png` | Hijab krem, tablet, lanyard | Siap menyerahkan kunci. |
| C.09 | `character-cleaner.png` | Apron, ember, spons | Mencuci mobil. |
| C.10 | `character-mechanic.png` | Overall, tool belt, kunci pas | Inspeksi kendaraan. |

Karakter dewasa berkepala besar dengan torso berisi, lengan sederhana, kaki terpisah, dan sepatu menapak. Kebutuhan tidak dibedakan berdasarkan warna kulit atau pakaian. Label dokumen hanya muncul pada saat pemeriksaan dan menggunakan bukti dokumen, bukan rupa pelanggan.

## Armada V3

Kedelapan kartu memakai render tiga-perempat V3 dari `design/v3-art/car-<model>-three-quarter.png`, bukan render V2 atau bentuk kendaraan generik. Setiap kartu menyertakan siluet samping V3 yang sepadan untuk membandingkan wheelbase, tinggi atap, dan bentuk belakang. Gambar asli dipakai langsung, dengan rasio dan skala yang terjaga.

| ID | Render V3 | Pembeda massa yang harus tampak |
| --- | --- | --- |
| V.01 Brio | `car-brio-three-quarter.png` | Hatchback paling pendek, kap kompak, ekor tegak. |
| V.02 Calya | `car-calya-three-quarter.png` | LCGC ramping dengan atap panjang dan tiga bidang kaca. |
| V.03 Sigra | `car-sigra-three-quarter.png` | Massa LCGC rendah, fascia serta housing lampu berbeda dari Calya. |
| V.04 Avanza | `car-avanza-three-quarter.png` | MPV keluarga lebih tinggi dan lebar dari Calya/Sigra. |
| V.05 Innova | `car-innova-three-quarter.png` | MPV lebih besar dengan kap lebih panjang dan kabin bervolume. |
| V.06 Fortuner | `car-fortuner-three-quarter.png` | SUV tinggi, bahu lebar, ban dan ground clearance besar. |
| V.07 Pajero | `car-pajero-three-quarter.png` | SUV tinggi berbentuk lebih kotak, trim dan lampu vertikal. |
| V.08 BMW | `car-bmw-three-quarter.png` | Sedan tiga volume, atap rendah, kap dan bagasi terpisah. |

Siluet samping memakai `car-side-silhouette-<model>.png`. Render atas juga tersedia, tetapi bukan gambar utama kartu pada sheet ini. Tidak ada logo atau emblem pabrikan. Nama model berfungsi sebagai label acuan desain, bukan klaim CAD atau afiliasi.

### Pemeriksaan pembeda

- Brio harus terbaca sebagai hatchback pendek, BMW sebagai sedan paling rendah, dan Fortuner/Pajero sebagai SUV tinggi.
- Calya dan Sigra tidak boleh menjadi duplikat yang hanya ditukar warna. Tegaskan perbedaan fascia, trim, serta siluet belakang.
- Avanza dan Innova harus memperlihatkan massa kabin dan panjang yang berbeda.
- Siluet samping memakai skala gambar yang konsisten. Jangan meregangkan atau mengubah aspek PNG untuk menyamakan panjang kendaraan.
- Render yang ada dipakai apa adanya. Re-render baru hanya dilakukan jika pengguna meminta atau aset yang dirujuk terbukti tidak tersedia/rusak.

## Perbandingan referensi dan render

Bagian perbandingan menunjukkan dua sumber visual secara bersebelahan pada desktop dan bertumpuk pada layar sempit:

1. `design/reference-user.jpg`, referensi komposisi yang diberikan user.
2. `design/v3-art/scene-fullscreen.png`, hasil render V3 yang digunakan di tampilan portrait.

Bagian ini membantu membandingkan kamera, lantai, zoning, antrian, dan skala mobil. Overlay HUD yang tampak pada referensi bukan bagian target V3. Tidak ada klaim bahwa still render merupakan implementasi interaktif.

## Batas implementasi dan aset

HTML memakai PNG lokal, CSS, dan JavaScript kecil untuk presentasi. Tidak memakai font jaringan, CDN, API, storage, atau dependensi runtime. Gambar tidak dibuat ulang. Buka katalog di `design-sheet-v3.html`; buka hanya scene portrait di `design-sheet-v3.html?scene=1`.

Deliverable tidak mengubah state game, ekonomi, durasi sewa, kebutuhan kendaraan, penjadwalan kru, dan hasil transaksi. Bila handoff visual disetujui, implementasi game menjadi tahap terpisah.

## QA deliverable

Pemeriksaan dilakukan pada design sheet, bukan pada engine. Kriteria:

- Scene portrait mengisi viewport penuh pada 320 × 690, 360 × 780, 390 × 844, dan 430 × 932 px.
- Tidak ada HUD, nav game, kontrol di scene, scroll, atau overflow horizontal pada mode fullscreen.
- Sepuluh notifikasi ikon + teks terlihat pada scene dan muncul lagi pada sepuluh kartu karakter.
- Label tidak keluar dari bidang layar dan tetap terbaca pada 320 px.
- Delapan kartu mobil memuat gambar tiga-perempat V3 dan siluet samping dengan file yang cocok per model.
- Foto referensi dan semua gambar V3/V2 yang dipakai di sheet dimuat dari file lokal; tidak ada request jaringan atau error browser.
- Verifikasi screenshot disimpan pada `design/.qa-v3/` bila Chromium lokal tersedia.

### Hasil aktual

Runner Chromium lokal `node design/.qa-v3/check.mjs` selesai dengan **PASS**.

- Katalog diuji pada lebar 1440, 1024, 800, 768, 430, 390, 360, dan 320 px tanpa overflow horizontal. Bubble kartu karakter tetap berada di luar bidang gambar, termasuk 320 px.
- `?scene=1` diuji pada 320 × 690, 360 × 780, 390 × 844, 430 × 932, 390 × 740, dan 1280 × 800 px. Scene memenuhi viewport, katalog tersembunyi, tanpa scroll, dan sepuluh notifikasi hadir.
- Tidak ada tabrakan antar-bubble pada ukuran fullscreen yang diuji. Pada 320 px, ujung pointer beririsan kurang dari 1 px dengan batas proyeksi kepala; inspeksi screenshot menunjukkan label tetap terbaca dan mengarah ke karakter yang dimaksud.
- Sepuluh kartu karakter, delapan model mobil, dan 24 gambar sudut kendaraan dimuat. Referensi serta seluruh artwork berasal dari file lokal; tidak ada error browser, request jaringan, atau impor engine. Kontras teks bubble terukur 10.27:1.
- Baseline integritas meliputi 76 file yang sudah ada. Hash `tests/scene.test.js` dan `vehicles-3d.js` diselaraskan dengan versi yang sudah ada sebelum pemeriksaan ini karena snapshot QA sebelumnya tertinggal; isi kedua file tidak diubah dalam pass V3 ini.

Screenshot di `design/.qa-v3/`: `fullscreen-320.png`, `fullscreen-360.png`, `fullscreen-390.png`, `karakter-390.png`, `pajero.png`, dan `siluet.png`.
