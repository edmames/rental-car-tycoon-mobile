# RODA / Desain 3D V2: dunia rental fullscreen

**Status: studi visual saja. Bukan engine atau implementasi game.** 5 Desember 2026.

Pasangan visual: [design-sheet-v2.html](design-sheet-v2.html). Buka langsung di browser, tanpa server atau internet. Untuk bidang portrait tanpa halaman presentasi, buka `design-sheet-v2.html?scene=1` pada HP atau viewport portrait.

## 1. Koreksi yang mengikat

V2 menggantikan arah visual V1, **bukan kode game yang sudah ada**.

- Game memenuhi layar portrait. Scene 3D top-down adalah keseluruhan bidang bermain.
- **Tidak ada HUD**, dashboard, topbar operasional, progress target, rating permanen, panel SaaS, kartu booking, bottom sheet armada, atau tab bawah.
- UI yang boleh hadir: uang kecil, tombol setting, label unlock yang melekat pada zona, ikon kunci di counter, dan feedback kontekstual kecil saat objek dipilih.
- Antrean, pemilihan unit, serah-terima dan perawatan dirancang langsung di dunia rental.
- Kartu karakter dan mobil pada design sheet adalah **lembar aset di luar game**, bukan proposal UI dalam game.
- Tidak mengubah game utama, mengimplementasikan ekonomi/engine, membuat commit, atau melakukan push.

### Referensi dan tingkat kepastian

Referensi yang ditentukan user:

`~/workspace/user/files/35E2A573-9115-4794-8AE8-8FBFEEAC534E-photo-B98CD3FB-C62C-43A8-AD00-E5A7E93FB2AF.jpg`

**Batas akses:** tool sandbox menolak pembacaan foto tersebut. Foto belum dilihat, sehingga kesamaan komposisi, sudut kamera, dan material dengan foto tidak diklaim terverifikasi. Studi ini mengikuti rincian referensi dalam brief: mobile tycoon 3D cerah, ubin biru muda, kantor rental, garasi, sofa, antrean chibi, dan mobil glossy low-poly. Sebelum approval kemiripan, foto perlu tersedia di folder proyek yang dapat diakses.

File skill `~/workspace/skills/taste-skill/SKILL.md` dan `~/workspace/skills/tastemaker/SKILL.md` juga ditolak oleh sandbox. Aturan yang tersedia di instruksi sesi tetap diikuti; memori lokal `.tastemaker/` dibaca, tetapi arah HUD/tab/SaaS lamanya **tidak diteruskan ke V2** karena bertentangan dengan koreksi user. File memori lama tidak ditimpa.

## 2. Brief inference dan tiga dial

Pemain harus merasa masuk ke rental kecil yang hidup, bukan sedang mengoperasikan spreadsheet. Cerita dibaca dari keluarga dengan koper, admin di counter, mobil yang siap, serta kru yang bekerja. Nuansa Indonesia hadir lewat aktivitas dan aksesori keseharian, bukan ornamen berlebihan.

| Dial | Nilai arahan | Keputusan |
| --- | --- | --- |
| Variasi | 7/10 | Sepuluh peran dengan aksesori dan siluet berbeda; delapan mobil dengan envelope berbeda. |
| Gerak | 3/10 | Usulan animasi pendek dan terbaca. Sheet berupa still, tanpa autoplay atau loop game. |
| Kepadatan | Dunia 6/10; UI 1/10 | Ruang aktif dan beberapa grup pelanggan, tetapi tidak ada tumpukan panel atau angka. |

### Yang dibuang dari V1

| V1 | V2 |
| --- | --- |
| Lot hanya sebagian layar | Dunia 3D edge-to-edge |
| Kas, target, rating, hari/jam pada HUD | Satu nominal uang kecil, bila perlu |
| Booking / Armada / Upgrade | Tap orang / mobil / zona |
| Drawer booking dan inspector | Ring tanah + kebutuhan ringkas dekat karakter |
| Konfirmasi pada panel besar | Ikon kunci pada counter |
| Warna plester hangat dan lot beton | Ubin biru muda, counter koral, furniture krem/oranye |
| Figur dewasa proporsional | Chibi 3D: kepala besar, torso pendek, tangan mitten |

## 3. Kamera dan komposisi fullscreen

### Kontrak layar

- Acuan utama: **390 × 844 CSS px**, portrait.
- Dunia mengisi seluruh `100vw × 100svh`. Tidak ada padding halaman game, header judul, bar navigasi, atau frame kartu di dalam mockup.
- Mockup di halaman editorial memiliki caption dan tombol demonstrasi **di luar scene**. Mode `?scene=1` menyembunyikan semua materi editorial itu.
- Rasio lain memakai crop terpusat untuk studi visual. Pada handoff produksi, camera framing perlu menyesuaikan rasio tanpa mengecilkan karakter atau memotong target penting.
- Ubin dan dunia berlanjut sampai tepi layar. Tidak menggunakan latar kosong di luar sebuah lot yang mengambang.
- Safe area hanya menggeser uang/setting, bukan menambah bar warna solid.

### Kamera art

- Orthographic, top-down 3D, elevasi sekitar **56°**, yaw sekitar **4°**.
- Tidak ada orbit, joystick, WASD, atau kamera bebas.
- Kantor dan ruang tunggu di belakang/atas; sumbu antrean di tengah; area cuci/bengkel di kanan; garasi dan jalan keluar di depan/bawah.
- Atap tidak ditampilkan. Dinding cutaway rendah menjaga counter, kepala karakter, dan unit tetap terlihat.
- Ruang boleh melewati tepi layar. Jangan mengecilkan diorama hanya agar seluruh dinding masuk bingkai.

### Bahasa material

- Cahaya siang netral dari kiri depan, ambient dingin lembut, bayangan kontak di bawah kaki dan ban.
- Lantai ubin biru muda dengan grout tipis, variasi warna sempit, tanpa tekstur ramai.
- Furniture membulat dan chunky. Sofa benar-benar objek duduk dengan sandaran, bantalan dan kaki.
- Mobil glossy low-poly: clearcoat ringan, pantulan bidang lebar, kaca biru gelap, roda matte. Tidak ada bloom atau neon outline.
- Karakter matte/satin dengan bidang sederhana, bukan kulit fotorealistik atau boneka berkaki batang.
- Tidak memakai gradient UI ungu/biru, statistik hiasan, font Inter default, atau copy promosi.

## 4. UI minimal, bukan HUD yang diperkecil

| Elemen | Bentuk studi | Aturan |
| --- | --- | --- |
| Uang, opsional | Kapsul kecil kiri atas, `Rp1,25 jt` | Satu nominal. Tidak ada judul kas, target, meter, omzet, rating atau jam. |
| Setting | Ikon roda gigi 20 px pada lingkaran 34 px | Hit area 48 × 48; kanan atas; tidak ditempelkan ke topbar. |
| Kunci counter | Ikon kunci pada disc 28 px | Anchor ke counter, bukan screen-space CTA bawah. Hit area 48 × 48. |
| Unlock | Label kecil pada petak kosong | Garis putus lantai, ikon kunci, `Buka garasi / Rp750 rb`. Bukan toko upgrade. |
| Pelanggan dipilih | Ring tipis di bawah grup | Satu gelembung kebutuhan singkat, hanya selama pemilihan. |
| Mobil dipilih | Garis putus mengelilingi petak | Jangan memakai glow atau membuka inspector. |
| Selesai | Centang kecil di counter | Usulan durasi singkat; tidak mengubah dunia menjadi layar hasil. |

Nominal uang dan biaya pada studi adalah **contoh copy**, bukan balancing baru atau harga pasar. Demo tidak mengurangi/menambah uang.

Tidak ada elemen permanen lain di mockup idle. Tidak menambahkan bar kondisi mobil, daftar pelanggan mengambang, papan KPI, atau misi berukuran besar.

## 5. Karakter chibi Indonesia

### Aturan bentuk bersama

- Tinggi art dewasa sekitar 1,8 unit; kepala sekitar **sepertiga tinggi total**. Anak sekitar 60–65% tinggi dewasa.
- Kepala bulat besar, torso chunky, kaki pendek terpisah, sepatu lebar. Tangan mitten sederhana.
- Mata dua titik ber-volume, hidung kecil, senyum pendek. Baca peran terutama dari aksesori.
- Warna kulit bervariasi antartipe; pakaian atau identitas bukan penanda moral.
- Keluarga dan pasangan menjadi satu target tap. Target minimum 48 CSS px walau model kecil.
- Kaki menapak, ada contact shadow. Rambut, hijab, peci, topi dan aksesori tidak melayang.
- Pose/animasi di tabel adalah **arahan masa depan**, bukan fitur yang dijalankan sheet.

| ID | Tipe | Siluet / aksesori yang tampak pada studi | Gestur usulan / fungsi baca |
| --- | --- | --- | --- |
| C.01 | Keluarga mudik | Ayah berpeci, koper kuning, ibu berhijab, anak biru; tiga tinggi berbeda | Tarik koper, anak melambai. Kebutuhan: kursi dan bagasi. |
| C.02 | Ibu antar anak | Hijab pastel, tote bag, anak seragam putih-merah dan ransel | Bergandengan, cek jam. Bukan dua karakter dewasa yang diperkecil sama rata. |
| C.03 | Pebisnis | Setelan biru gelap, dasi koral | Cek jam, angguk; tas laptop menjadi variasi lanjutan, belum digambar pada still ini. |
| C.04 | Wisatawan | Topi bucket lebar, kamera, ransel jingga | Melihat sekitar, mengangkat kamera pada event. |
| C.05 | Pengantin | Pasangan gading, buket, hiasan bunga/melati, peci pasangan | Mendekat, buket bergerak kecil. Satu target pasangan. |
| C.06 | VIP | Setelan navy, kacamata gelap, koper kulit | Berdiri tenang, menerima kunci. Tidak perlu mahkota atau aura. |
| C.07 | Penipu, event fiktif | Jaket kasual, topi krem, dokumen | Menyodorkan berkas. Label pemain awal “Cek data”; ketidaksesuaian data adalah bukti, bukan wajah. |
| C.08 | Admin | Baju mint, hijab krem, lanyard, tablet | Di belakang counter, cek tablet dan serah kunci. |
| C.09 | Petugas cuci | Topi kuning, apron biru, spons dan ember | Sapuan besar; selang ditempatkan di sisi bay. |
| C.10 | Mekanik | Overall biru, kaus jingga, tool belt, kunci pas | Inspeksi setengah jongkok di samping kendaraan. |

Event penipu tidak memakai topeng kriminal, ciri ras, atau warna kulit sebagai petunjuk. Perbedaan dokumen ditampilkan melalui berkas kecil di counter; tidak perlu dashboard risiko.

## 6. Armada glossy low-poly tanpa logo

Studi bentuk bukan CAD, model produksi, turnaround tervalidasi, atau klaim afiliasi pabrikan. Nama model dipakai pada lembar desain; semua ilustrasi tidak memiliki logo/badge pabrikan, emblem setir, roundel, tulisan merek, atau wheel cap bermerek.

| ID | Acuan | Massa utama | Pembeda yang harus dijaga saat art produksi |
| --- | --- | --- | --- |
| V.01 | Brio, hatch gen. 2 | Paling pendek, kap pendek, belakang tegak | Bukan MPV pendek. Lampu menyapu dan C-pillar tebal perlu refinement. |
| V.02 | Calya | LCGC ramping, kabin memanjang, tiga bidang kaca | Grille bawah menyatu/trapesium, fascia lebih terbuka. |
| V.03 | Sigra | Keluarga massa serupa Calya | Trim muka/housing sudut berbeda; tidak hanya tukar warna. |
| V.04 | Avanza gen. 3 | MPV tegak, lebih lebar dari LCGC | Kabin keluarga, D-pillar tebal, hidung pendek. |
| V.05 | Innova Reborn | MPV besar, kap lebih panjang, bahu membulat | Jangan bercampur Zenix. Kaca ketiga dan massa kabin lebih besar. |
| V.06 | Fortuner gen. 2 | SUV tinggi, ban besar, rail dan step | Grille lebar/trapesium, lampu pipih, ground clearance. |
| V.07 | Pajero Sport gen. 3 | SUV tinggi dan agak ramping | Unit lampu/trim vertikal, lampu ekor memanjang; bukan Fortuner recolor. |
| V.08 | BMW sedan Seri 3 | Tiga volume, kabin rendah, kap panjang, bagasi nyata | Grille kembar sederhana tanpa badge; tidak menjadi SUV. |

### Kontrak detail

- Wheelbase dan tinggi kabin lebih penting daripada jumlah poligon.
- Ban tebal hitam matte, velg silver sederhana, kaca tetap memiliki pantulan.
- Plat kecil putih berawalan B menjadi detail lokal, bukan papan tulisan besar.
- Kotor: noda lokal di rocker/roda. Perlu servis: gestur mekanik atau kap terbuka. Tidak ada tiga meter permanen pada mobil.
- Render kartu menunjukkan studi tiga-perempat. Uji tanpa warna tersedia pada sheet untuk menilai perbedaan massa.
- **Batas fidelity:** bentuk masih toy-like/blocking. Refine fascia, bevel bodi dan empat sisi setiap model setelah arah visual disetujui. Tidak menyebut still ini aset produksi final.

## 7. Layout kantor dan garasi

Koordinat berikut adalah pedoman ilustrasi, **bukan navmesh atau ukuran fasilitas nyata**. Sumbu x kiri/kanan, y tinggi, z menuju depan rental.

| Area | Letak / blocking art | Isi dan prioritas baca |
| --- | --- | --- |
| A. Kantor / tunggu | Kiri dan tengah belakang, x sekitar -8 sampai 2,5; z -17,5 sampai 1 | Sofa oranye, meja kecil, lemari, tanaman, admin dan counter koral. Antrean mengarah ke counter pada sumbu tengah. |
| B1. Cuci | Kanan belakang, x 3 sampai 8; z -12 sampai -7 | Bay biru sedikit lebih gelap, drainase, selang, ember, petugas dan satu unit. |
| B2. Bengkel | Kanan tengah, x 3 sampai 8; z -6 sampai -1 | Bay terbuka, tool chest koral, roda lepas dan mekanik. Tidak menutup antrean. |
| C. Garasi | Depan, dua baris sekitar z 5 dan 12 | Tiga petak per baris; lima unit terisi dan satu petak ekspansi. Mobil menghadap depan agar kaca/kap terbaca. |
| D. Ekspansi | Petak kanan baris depan | Lantai kosong, garis putus, lock dan label harga kecil di dunia. |
| Ambang / jalan | Tepi depan sekitar z 17–20 | Kerb ringan dan jalan keluar. Bukan navigasi bawah yang disamarkan. |

Jalur pelanggan tidak ditumpuk di sela kap mobil. Dalam art produksi, sisakan koridor pejalan yang jelas dan lajur manuver di sisi petak. Diagram pada sheet menandai alur, tetapi tidak mengklaim routing collision-free sudah dibuat.

## 8. Alur tap langsung di dunia

### Utama

1. **Tap keluarga di antrean.** Ring muncul di bawah grup; satu gelembung `7 kursi · 2 koper`. Mobil cocok ditandai pada lantainya. Tidak ada kartu booking.
2. **Tap Avanza.** Petak ditandai. Kunci di counter diberi penegasan kecil. Tidak ada inspector atau daftar armada.
3. **Tap kunci di counter.** Ini titik konfirmasi terakhir. Usulan produksi: admin menyerahkan kunci, karakter menuju mobil. Tidak ada ringkasan memenuhi layar.
4. **Kembali ke rental.** Centang singkat di counter, ring hilang. Usulan produksi: mobil keluar dan petak menjadi kosong; sheet tidak menggerakkan kendaraan.

### Pendukung, belum diimplementasikan

- **Cuci:** tap unit kotor → tap bay cuci / petugas → penanda kecil di bay → kerja kru. Tidak membuka panel perawatan.
- **Servis:** tap unit → tap mekanik / tool chest → feedback di unit. Tidak ada tombol “Servis” di bawah layar.
- **Unlock:** tap petak bergaris putus → harga dan tanda konfirmasi kecil di lantai → area terbuka setelah konfirmasi. Demo hanya menandai petak; tidak membeli.
- **Dokumen:** tap berkas di counter → bandingkan dua dokumen kecil → centang/silang kontekstual. Tidak ada dashboard fraud.
- **Batal:** tap lantai kosong atau kembali satu langkah; tanpa aksi biaya sebelum konfirmasi. Pada sheet, tombol ulang dan Escape hanya mengubah anotasi.

### State pengecualian, arah visual

| State | Feedback di dunia |
| --- | --- |
| Unit tidak cocok | Simbol kursi kecil dan teks singkat dekat unit; bukan alert modal. |
| Semua unit keluar | Petak kosong terbaca; pelanggan menunggu di sofa, satu balon konteks bila dipilih. |
| Dana unlock kurang | Label petak menampilkan nominal kurang secara ringkas; tanpa membuka toko. |
| Dokumen berbeda | Dua berkas dan “Cek data” di counter; jangan menyerahkan kunci sebelum jelas. |
| Pelanggan mendesak | Gestur melirik jam/mengetuk kaki; tidak ada timer besar permanen. |
| Jeda | Dunia membeku; setting menjadi akses jeda, bukan deretan kontrol baru. |

## 9. Token dan aksesibilitas

| Token art | Hex | Peran |
| --- | --- | --- |
| Ubin | `#A7DCE9` | Dunia utama; variasi tile sempit. |
| Dinding | `#6CB7D0` | Cutaway dan pembatas bay. |
| Koral | `#F38458` | Counter, tool chest dan aksen furniture. |
| Kuning | `#FFCF4B` | Kunci, uang, aksesori. |
| Krem | `#FFF0CF` | Furniture dan label kecil. |
| Tinta | `#213E4A` | Teks dan detail. |

Warna material dalam render berubah karena lighting. Hex di atas adalah token art, bukan klaim warna piksel identik pada semua permukaan.

- Sheet memakai Avenir Next / Trebuchet MS / Arial / sans-serif lokal; tidak memuat font jaringan.
- Label pendek, teks gelap di permukaan terang. Warna bukan satu-satunya penanda state: ring, lock, key, check, dan copy tetap ada.
- Hit target minimal 48 × 48 CSS px pada baseline; ikon boleh lebih kecil. Pada viewport tersempit, hotspot transparan tetap tidak saling menutup.
- Fokus keyboard terlihat. Semua tombol punya label. Perubahan anotasi diumumkan lewat live region.
- Tidak ada autoplay atau timer. `prefers-reduced-motion` meniadakan transisi presentasi.
- Produksi harus menguji ulang label dunia pada 360 px dengan HUD tetap nihil. Jangan mengatasi keterbacaan dengan menambah panel permanen.

## 10. Batas teknis deliverable

### Yang dibuat

- `design/DESIGN-3D-V2.md`: kontrak visual ini.
- `design/design-sheet-v2.html`: halaman visual responsif, mode scene fullscreen, ring/penanda tap, kartu aset, denah dan alur.
- `design/v2-art/`: 19 PNG prarender lokal, satu scene, sepuluh studi karakter, delapan studi mobil.
- `design/.qa-v2/`: tooling offline pembuat still dan pemeriksaan/screenshot desain. Three.js lokal hanya digunakan **di studio artwork offline**, tidak diimpor oleh design sheet.

### Yang tidak dibuat atau diubah

Tidak ada engine, game loop, animasi kendaraan, pathfinding, collision, logika sewa, ekonomi, RNG, transaksi, localStorage, backend, API, atau integrasi game. Dokumen V1 dan perubahan game yang telah ada dibiarkan utuh. Tidak ada commit atau push.

HTML memakai PNG, SVG denah lokal dan JavaScript kecil untuk mengganti anotasi. Dapat dibuka via `file://`. Tidak mengimpor `app.js`, `scene-3d.js`, `scene3d.mjs`, `scene-layout.mjs`, `characters-3d.js`, `vehicles-3d.js`, atau library render.

### QA

Lihat `design/.qa-v2/results.json` untuk hasil pemeriksaan aktual dan `design/.qa-v2/` untuk screenshot. QA desain mencakup responsivitas, scene penuh portrait, jumlah aset, hit target, state tap, error browser, request eksternal, fallback tanpa JavaScript, reduced motion, dan hash file baseline agar pekerjaan game yang sudah ada tidak tertimpa. Pencocokan foto referensi tetap terblokir izin dan tidak dihitung lulus.

**Hasil aktual: PASS untuk QA deliverable desain.**

- Halaman diperiksa pada lebar 320, 360, 390, 430, 768, 1024, dan 1440 px, tanpa overflow horizontal.
- Mode scene mengisi tepat 320 × 690, 360 × 780, 390 × 844, dan 430 × 932, tanpa scroll atau panel.
- Seluruh 19 gambar terbaca. Ada 10 kartu karakter dan 8 kartu mobil; referensi SVG valid dan ID unik.
- Hit target scene minimal 48 × 48 px, berada di viewport, dan pusat target tidak tertutup elemen lain.
- Alur keluarga → Avanza → kunci, Escape, ulang, unlock ilustratif, setting ilustratif, dan tampilan mobil tanpa warna diperiksa.
- Sebelas pasangan warna teks diperiksa; rasio terendah 4,68:1. Ini pemeriksaan token UI/teks sheet, bukan sertifikasi semua piksel artwork.
- Tidak ada error JavaScript, request gagal, koneksi eksternal, impor engine, atau dependensi render pada sheet.
- Fallback tanpa JavaScript dan reduced motion diperiksa.
- **43 file yang sudah ada tetap identik secara SHA-256**, termasuk seluruh perubahan game milik user.
- **Belum terverifikasi:** kemiripan dengan foto user, karena izin akses ditolak.

Screenshot:

- [Scene fullscreen 390 px](.qa-v2/fullscreen-390.png), [360 px](.qa-v2/fullscreen-360.png), [430 px](.qa-v2/fullscreen-430.png).
- [Hero desktop](.qa-v2/desktop-hero.png) dan [halaman mobile](.qa-v2/mobile.png).
- [Karakter](.qa-v2/characters.png), [mobil](.qa-v2/cars.png), [denah](.qa-v2/office-garage.png), [alur tap](.qa-v2/tap-flow.png).
- [Tap keluarga](.qa-v2/tap-01-family.png), [pilih Avanza](.qa-v2/tap-02-avanza.png), [serah kunci](.qa-v2/tap-03-counter.png).

Tooling QA dapat dijalankan kembali dengan `node design/.qa-v2/check.mjs` di sandbox ini. Script memakai instalasi Playwright yang sudah tersedia di `/tmp/opencode/roda-design-check/` dan Chromium lokal dari QA V1. Dependensi tooling tersebut tidak dibutuhkan untuk membuka HTML hasil.

## 11. Gerbang persetujuan berikutnya

1. Cocokkan dengan foto user ketika file sudah dapat diakses.
2. Setujui komposisi fullscreen tanpa HUD, proporsi chibi, warna ubin dan skala unit.
3. Refine identitas delapan mobil dengan referensi empat sisi serta konsistensi aksesori karakter.
4. Baru sesudah itu bahas mesh, rig, animasi dan implementasi game dalam tugas terpisah. Tahap tersebut **tidak dikerjakan di sini**.
