# RODA / Desain 3D rental mobil Indonesia

**Status: konsep visual, bukan implementasi game.** Versi 01 · 5 Desember 2026.

Pasangan dokumen ini: [design-sheet.html](design-sheet.html). Buka langsung di browser, termasuk tanpa internet. Semua ilustrasi SVG, CSS, dan interaksi presentasi berada di satu HTML; tidak memuat file game utama.

## Batas pekerjaan

- Deliverable hanya `design/DESIGN-3D.md` dan `design/design-sheet.html`.
- Tidak mengubah `app.js`, `index.html`, `styles.css`, aturan bisnis, penyimpanan, ataupun tes game.
- Tidak membuat engine, simulasi sewa, aset mesh produksi, backend SaaS, integrasi pembayaran, commit, atau push.
- Tombol pada sheet hanya mengganti tampilan referensi dan langkah mockup. Angka kas, booking, waktu, kondisi, serta tarif adalah **data contoh desain**, bukan harga pasar atau telemetry.

## Brief dan keputusan visual

Rental di pinggir jalan Jakarta Selatan, dikelola dari ponsel. Hangat karena material dan manusia, bukan filter kuning. Dunia berupa diorama 3D berproporsi dekat objek nyata; panel berupa SaaS operasional yang rapi. Orang, kendaraan, dan pekerjaan harus dapat dikenali sebelum membaca label.

**Urutan baca:** karakter → mobil → lot → HUD/panel → palet dan alur tap.

| Dial | Nilai | Keputusan |
| --- | --- | --- |
| Variasi | 7/10 | Siluet, aksesori, kelas kendaraan dan massa bangunan berbeda; bukan satu bentuk berganti warna. |
| Gerak | 2/10 | Idle ringan dan feedback pendek; sheet tetap diam, tidak autoplay. |
| Kepadatan | 7/10 | Lot menjadi pusat layar, informasi operasi singkat, satu CTA utama per panel. |

Arah konsep pada sheet ini: hijau hutan, terakota, latar hangat, Avenir Next/Trebuchet/system, garis tipis, radius 4/8/12/18. Serif hanya untuk judul editorial sheet, bukan UI game. Hindari logo mobil, emoji pengganti ikon, neon, gradasi ungu/biru, kartu fitur pemasaran, dan ornamen statistik.

## 01 / Karakter dulu

### Bahasa bentuk bersama

- Tinggi dewasa 1,55–1,82 m; anak 1,05–1,20 m. Kepala sekitar 1/5 tinggi tubuh, tangan cukup besar untuk membaca gestur di ponsel. Bukan figur batang atau kepala raksasa.
- Tubuh dibangun dari massa torso ber-volume, lengan bertaper, kaki terpisah, sepatu yang menyentuh lantai. Sisi gelap 12–18% lebih gelap dari sisi depan, tanpa outline hitam tebal.
- Wajah: mata, alis, mulut; senyum kecil, netral, atau tegang. Ekspresi dibantu pose dan gelembung status. Jangan mengandalkan detail wajah pada ukuran scene 36–56 px.
- Ragam warna kulit hangat dan pakaian Indonesia kontemporer tersebar di seluruh peran. Hijab, batik, dan pakaian kerja digunakan sebagai variasi keseharian, bukan penanda moral atau kelas tetap.
- Tap target minimum 48 × 48 CSS px, meskipun model terlihat lebih kecil. Kelompok keluarga dihitung satu target.
- Sheet menampilkan ilustrasi warna **dan miniatur siluet hitam** per karakter. Tombol “Uji siluet” menghitamkan ilustrasi utama untuk menguji pembacaan bentuk.

### C01 · Keluarga mudik

- **Siluet:** kelompok dua dewasa + satu anak; tinggi bertingkat, koper kotak rendah dan tas besar melebar ke samping. Bukan tiga orang identik.
- **Warna:** baju ayah terakota `#B1512D`, ibu sage `#7F9479`, anak mustard `#D6A34C`; celana hijau gelap.
- **Aksesori:** koper beroda, tas oleh-oleh kain, bantal leher anak. Barang tidak di atas kepala atau menghalangi jalur.
- **Ekspresi/status:** antusias → menoleh jam saat menunggu → lega. Chip “7 kursi · bagasi”.
- **Pose/animasi usulan:** ayah menarik koper; ibu merangkul anak; anak melambaikan tangan. Idle 2,8 dtk dengan gerakan tangan kecil; berangkat 0,8 dtk menghadap mobil.
- **Kebutuhan visual:** Calya/Sigra/Avanza; Innova untuk perjalanan lebih nyaman. Orang dan barang tidak boleh ditumpuk melebihi kapasitas yang ditampilkan.

### C02 · Ibu antar anak

- **Siluet:** dewasa dengan hem panjang berbentuk A, anak kecil di samping, tangan bergandengan; ransel merah anak menjadi bentuk sekunder.
- **Warna:** hijab/atasan sage, rok krem, seragam anak putih-merah `#A54436`.
- **Aksesori:** tas selempang ibu, ransel dan botol minum anak. Varian lain dapat tanpa hijab dengan gestur yang sama.
- **Ekspresi/status:** ramah, lalu fokus pada jam. Chip “Antar sekolah · 4 jam”.
- **Pose/animasi usulan:** ibu sedikit membungkuk mendengar anak; anak menunjuk gerbang. Idle 2,4 dtk; langkah anak sedikit lebih cepat, tidak menyeret tangan.
- **Kebutuhan visual:** Brio atau MPV kecil, bukan otomatis kelas termurah karena identitas pelanggan.

### C03 · Pebisnis

- **Siluet:** torso jas tegak, kaki lurus, tas laptop tipis bersudut; lengan ponsel terangkat.
- **Warna:** jas arang `#38413F`, kemeja tulang, aksen dasi terakota.
- **Aksesori:** tas laptop, jam tangan, ponsel tanpa merek.
- **Ekspresi/status:** netral → alis mendekat ketika mendesak → angguk. Chip “Meeting · tepat waktu”.
- **Pose/animasi usulan:** cek jam, satu anggukan 0,35 dtk; idle 3,2 dtk. Tidak terus mengetik sambil berjalan.
- **Kebutuhan visual:** Innova atau sedan, brief waktu lebih penting daripada pakaian.

### C04 · Wisatawan

- **Siluet:** topi lebar, ransel menonjol, kamera di dada; kaki lebih renggang dan torso santai.
- **Warna:** kemeja pasir `#D5B986`, celana olive, kamera arang.
- **Aksesori:** kamera, topi, peta lipat; varian wisatawan domestik dan internasional dengan kebutuhan sama.
- **Ekspresi/status:** penasaran → bingung melihat peta → senang. Chip “Wisata · 8 jam”.
- **Pose/animasi usulan:** membentangkan peta, mengamati papan harga; idle 3 dtk, mengangkat kamera hanya pada event foto.
- **Kebutuhan visual:** Brio untuk kota, Avanza untuk rombongan, SUV untuk perjalanan yang memang membutuhkan.

### C05 · Pengantin

- **Siluet:** pasangan; gaun/kebaya putih berbentuk lonceng + setelan lurus. Buket bulat di depan, veil pendek tidak menyapu lot.
- **Warna:** gading `#F4EBDD`, jas hijau tua, bunga terakota dan daun sage. Bayangan kain taupe agar putih tetap terbaca.
- **Aksesori:** buket, hiasan rambut, undangan kecil. Ornamen batik cukup sebagai bidang, tidak menjadi tekstur ramai.
- **Ekspresi/status:** senyum → antusias → lega ketika kendaraan siap. Chip “Acara · mobil bersih”.
- **Pose/animasi usulan:** saling mendekat, buket naik 4 cm; idle 3,6 dtk. Sambutan 0,8 dtk, bukan confetti berulang.
- **Kebutuhan visual:** BMW/MPV premium; prioritas kebersihan dan waktu acara.

### C06 · VIP

- **Siluet:** bahu lebar, blazer panjang, berdiri tenang, tas dokumen kecil; berbeda dari pebisnis yang sibuk dengan telepon.
- **Warna:** blazer hijau hutan `#35483E`, celana krem, aksesori emas kusam `#B28C4E`.
- **Aksesori:** kacamata, jam tipis, dompet dokumen. Tidak perlu mahkota atau pengawal yang menghalangi lot.
- **Ekspresi/status:** tenang → satu alis terangkat jika menunggu → senyum kecil. Chip “VIP · prioritas”.
- **Pose/animasi usulan:** satu tangan di saku, tangan lain menerima kunci; idle 4 dtk sangat kecil. Tidak memakai glow.
- **Kebutuhan visual:** Fortuner, Pajero Sport, atau BMW menurut booking, bukan otomatis memberi semua SUV.

### C07 · Penipu / booking bermasalah

- **Siluet:** pelanggan berpakaian biasa, jaket kasual dan amplop dokumen; tidak ada topeng, pakaian kriminal, atau ciri fisik khusus.
- **Warna:** jaket taupe `#9B8876`, denim desaturasi, amplop gading. Warna netral juga digunakan pada pelanggan sah.
- **Aksesori:** dua dokumen dengan data tidak cocok; layar hanya memakai identitas fiktif.
- **Ekspresi/status:** tersenyum biasa → melirik saat pemeriksaan → gelisah **setelah bukti ketidaksesuaian muncul**. Sebelum pemeriksaan label publik tetap “Periksa dokumen”, bukan “Penipu”.
- **Pose/animasi usulan:** menyodorkan amplop, memindahkan berat tubuh; idle 2,6 dtk. Alis/gestur bukan bukti tunggal fraud.
- **Penanda operasional:** ikon dokumen + chip amber “Data tidak cocok”; drawer menjelaskan nama pemesan dan dokumen berbeda, menawarkan “Tinjau” atau “Tolak booking”. Mobil tidak diserahkan sampai verifikasi selesai. Ini rancangan state, bukan logika yang diimplementasikan.

### C08 · Admin rental

- **Siluet:** polo berlengan pendek, tablet kotak, lanyard vertikal; berdiri di meja/pintu kantor, bukan di lajur mobil.
- **Warna:** polo hijau hutan, celana pasir, lanyard terakota.
- **Aksesori:** tablet, gantungan kunci, tanda staf “RODA”, tanpa logo mobil.
- **Ekspresi/status:** senyum membantu → konsentrasi verifikasi → angguk selesai. Chip “Admin · cek dokumen”.
- **Pose/animasi usulan:** menunjuk tablet, menyerahkan kunci; idle 3 dtk, tap tablet 0,45 dtk, handover 0,7 dtk.

### C09 · Petugas cuci

- **Siluet:** apron lebar, sepatu boot, selang melengkung dan nozzle yang membentuk garis diagonal.
- **Warna:** apron teal kusam `#477B76`, kaus gading, sarung tangan mustard, boot arang.
- **Aksesori:** nozzle, selang, lap microfiber; selang digantung ketika idle, bukan melintang di jalur pelanggan.
- **Ekspresi/status:** fokus → puas. Chip “Cuci · sedang dikerjakan” dengan ikon tetes, bukan warna saja.
- **Pose/animasi usulan:** kaki menapak lebar, nozzle menjauh dari orang. Semprot 1,6 dtk per sapuan, tiga droplet besar, bukan kabut yang menutupi layar.

### C10 · Mekanik

- **Siluet:** overall kotak, tool belt melebar, kunci pas di tangan, lutut menekuk saat inspeksi.
- **Warna:** overall arang, kaus terakota, jahitan sage, logam abu muda.
- **Aksesori:** kunci pas, kain lap, kotak perkakas kecil; APD sesuai pekerjaan pada aset lanjutan.
- **Ekspresi/status:** fokus → mengangguk setelah inspeksi. Chip “Servis · inspeksi”.
- **Pose/animasi usulan:** inspeksi setengah jongkok, putar kunci 0,8 dtk, berdiri 0,6 dtk. Tidak masuk ke kolong kendaraan tanpa lift/support.

### State bahasa tubuh bersama

| State | Tubuh/wajah | Penanda antarmuka |
| --- | --- | --- |
| Datang | Menghadap kantor, melambai pendek | Nomor booking + ikon orang |
| Dipilih | Berputar kecil ke kamera | Ring putus-putus + nama + check, bukan neon |
| Menunggu | Melihat jam, mulut netral | Ikon jam + sisa waktu tertulis |
| Mendesak | Bahu maju sedikit, alis mendekat | Chip “Segera” + batas waktu; tidak hanya merah |
| Selesai | Angguk / senyum | Check + teks “Siap berangkat” |
| Perlu verifikasi | Menyerahkan dokumen | Ikon dokumen + alasan pemeriksaan |

## 02 / Mobil: proporsi lebih dulu, badge tidak perlu

Nama model hanya menjadi **label referensi desain**. Bentuk dibuat ulang sebagai ilustrasi orisinal tanpa emblem, logo setir, tulisan merek di grille/bagasi, atau center cap bermerek. Bukan CAD, bukan aset final, bukan klaim afiliasi.

### Standar bersama

- Skala produksi usulan: 1 unit = 1 meter. Envelope di bawah dibulatkan untuk blocking visual, **bukan spesifikasi pabrikan tersertifikasi**. Sheet memakai proyeksi 3/4 sederhana dengan sisi depan di kanan dan informasi dimensi di bawah kartu.
- Generasi dikunci agar tidak mencampur fascia, atap, dan lampu dari tahun berbeda. BMW dipersempit menjadi sedan Seri 3 G20, bukan SUV atau sedan generik.
- Pertahankan wheelbase, tinggi kabin, panjang kap, jumlah kaca, overhang, serta ukuran roda. Calya dan Sigra memang berbagi keluarga bodi; pembeda utamanya fascia, grille, velg, dan trim.
- Ban hitam matte, sidewall terlihat; velg tidak sebesar seluruh roda. Kaca gelap hijau-abu, masih memantulkan satu bidang terang, bukan hitam pekat.
- Plat persegi panjang putih bertulisan hitam, awalan **B**, baris masa berlaku kecil saat close-up. Nomor di sheet adalah contoh fiktif, tidak mengacu pemilik kendaraan.
- Siap: bodi bersih. Kotor: debu pada rocker/lengkung roda. Rusak: goresan lokal. BBM rendah tidak mengubah bentuk mobil, ditandai ikon pompa + angka di panel.

| ID / model referensi | Envelope art P × L × T; rasio P:T | Atap, kap, dan kaca | Lampu, muka, roda | Warna utama / plat contoh |
| --- | --- | --- | --- | --- |
| V01 **Brio**, gen. 2 facelift 2023 | ≈3,80 × 1,68 × 1,49 m; 2,55:1 | Hatch pendek, kap pendek turun, atap sedikit turun ke belakang, C-pillar tebal; dua kaca samping utama dan quarter kecil. | Lampu depan lebar menyapu ke samping; grille bawah lebar; roda visual 14 inci, ban masih tebal. Belakang lampu sudut kompak, bukan ekor MPV. | Kuning jeruk `#C6B85B`, putih tulang; **B 1284 RDA** |
| V02 **Calya**, facelift 2022 | ≈4,07 × 1,66 × 1,60 m; 2,54:1 | MPV rendah dan ramping, atap panjang hampir datar, hidung pendek; tiga bidang kaca, quarter belakang menyudut. | Lampu mendatar, grille bawah trapesium besar dengan bar krom tipis; roda 14 inci. Fascia lebih terbuka daripada Sigra. | Silver hangat `#BCC3C0`; **B 1642 RDA** |
| V03 **Sigra**, facelift 2022 | ≈4,11 × 1,66 × 1,60 m; 2,57:1 | Satu keluarga massa dengan Calya, bukan bodi SUV; tiga kaca, belakang tegak. | Grille atas gelap berbilah, housing foglamp bersudut/segitiga, lampu menyipit; velg multi-spoke 14 inci. Jangan hanya menukar warna Calya. | Maroon `#8E4943`; **B 1763 RDA** |
| V04 **Avanza**, gen. 3 2021 | ≈4,40 × 1,73 × 1,70 m; 2,59:1 | Bahu dan kabin lebih besar dari Calya, atap datar tinggi, kaca kuartal jelas, D-pillar tebal; garis sabuk naik ringan. | Lampu pipih horizontal, grille bawah bertingkat, roda 15 inci. Lebih lebar dan kotak, bukan Calya yang diregangkan. | Putih mutiara `#E7E2D7`; **B 2048 RDA** |
| V05 **Innova Reborn**, facelift 2020 | ≈4,74 × 1,83 × 1,80 m; 2,63:1 | Bukan Zenix: kap nyata lebih panjang, kabin bervolume, kaca ketiga besar; bagian belakang tinggi membulat. | Lampu persegi panjang menanjak ringan, grille trapesium tebal berbilah; roda 16 inci dengan profil ban tinggi. | Bronze abu `#9C9787`; **B 2361 RDA** |
| V06 **Fortuner**, gen. 2 facelift 2020 | ≈4,80 × 1,86 × 1,84 m; 2,61:1 | SUV tinggi, kap horizontal besar, beltline naik, quarter belakang mengecil; bahu tegas dan roof rail. | Lampu sangat tipis, grille trapesium besar, fender berotot, step samping; roda 18 inci dan ground clearance jelas. | Graphite `#626C68`; **B 2816 RDA** |
| V07 **Pajero Sport**, gen. 3 facelift 2021 | ≈4,83 × 1,82 × 1,84 m; 2,63:1 | Kabin SUV lebih ramping, kap tinggi, kaca belakang menanjak; rail dan spoiler kecil. | Lampu atas tipis + unit vertikal bawah, dua bingkai samping fascia tanpa emblem; roda 18 inci. Lampu belakang vertikal panjang menjadi pembeda rear-view wajib. | Putih gading `#E6E1D5`; **B 2947 RDA** |
| V08 **BMW Seri 3 G20**, fase awal 2019 | ≈4,71 × 1,83 × 1,44 m; 3,27:1 | Sedan tiga volume: kap panjang, kabin rendah mundur, bagasi terpisah, lengkung atap halus dan tekukan balik kaca belakang. | Sepasang grille kecil tanpa emblem, dua modul lampu per sisi, roda 18 inci dengan ban lebih tipis. Jangan pakai grille vertikal raksasa dari model lain. | Hijau mineral `#536D66`; **B 3128 RDA** |

### Referensi bentuk dan tingkat kepastian

- [Honda Indonesia / Brio](https://www.honda-indonesia.com/brio): halaman produk dan foto samping resmi diperiksa; penopang arah hatch, garis sabuk, dan overhang. Foto merupakan referensi, tidak disalin ke deliverable.
- [Daihatsu / Sigra](https://daihatsu.co.id/product/sigra/): foto 3/4 dan dimensi halaman produk diperiksa; mendasari kabin ramping dan perbedaan fascia. Halaman saat ini dapat menampilkan trim lebih baru, jadi tahun aset tetap mengikuti tabel di atas.
- [Mitsubishi / Pajero Sport](https://www.mitsubishi-motors.co.id/our-cars/pajero-sport): halaman produk mengidentifikasi lampu, grille, rail dan lampu belakang; trim situs terkini bukan penguncian tahun aset.
- [Toyota / Calya](https://www.toyota.astra.co.id/product/calya), [Avanza](https://www.toyota.astra.co.id/product/avanza), [Innova](https://www.toyota.astra.co.id/product/kijang-innova): akses halaman dinamis hanya memberi konten terbatas. Proporsi pada sheet adalah studi ilustratif, belum turnaround produksi yang terverifikasi.
- Fortuner dan BMW pada sheet adalah studi bentuk berdasarkan generasi yang disebut, belum divalidasi dengan foto orthographic dalam pekerjaan ini. Sebelum pemodelan produksi, cocokkan empat sisi dan brosur generasi/trim yang sama untuk **semua** mobil.

**Uji pembeda:** tanpa warna, Brio tetap hatch, sedan tetap paling rendah, SUV tetap paling tinggi. Sheet menambah inset fascia depan Calya/Sigra dan lampu belakang Fortuner/Pajero agar pembeda tidak bergantung pada cat. Turnaround produksi masih harus meninjau keempat sisi. Sheet bukan janji kemiripan fotorealistik.

## 03 / Lot 3D: rental pinggir jalan, bukan showroom steril

### Kamera dan material

- Diorama orthographic, yaw sekitar 35°, elevasi sekitar 48°. Kamera terkunci portrait; tidak memerlukan orbit, WASD, drag, atau joystick.
- Modul ground awal 30 × 24 m, jalan di tepi depan. Sketsa SVG menunjukkan kedalaman lewat proyeksi lantai, dinding, atap, dan bayangan, bukan renderer 3D.
- Cahaya pagi netral dari kiri atas, bayangan pendek ke kanan bawah; ambient lembut. Cat matte, beton sedikit berpori, kaca gelap, seng dengan beberapa rusuk lebar, tidak ada bloom.
- Detail Indo: kantor plester, kanopi seng, pot tanaman, bangku tunggu, marka putih, kerb hitam-putih, papan tarif rupiah, plat B. Tidak perlu menumpuk bendera, ornamen atau motif etnik.

### Penempatan dan ukuran blocking

Sistem lokal: x ke kanan, z ke belakang, y ke atas. Jalan berada di z = 0, lot membentang x = 0–30 dan z = 0–24. Koordinat ini pedoman art, bukan navmesh.

| Objek | Posisi / footprint usulan | Siluet, material, dan fungsi baca |
| --- | --- | --- |
| **Kantor** | Kiri belakang, x 1–8 / z 17–23; 7 × 6 m, tinggi 3 m | Massa plester krem, kanopi hijau, jendela lebar, pintu terakota, meja admin terlihat. Atap/kanopi dipotong atau dibuat transparan saat menghalangi karakter terpilih. |
| **Gerbang** | Tengah depan, x 11–17 / z 0–2; lebar 6 m | Dua tiang bata, palang merah-putih sederhana, papan “MASUK / KELUAR”; motor dekor tidak menghalangi pintu. |
| **8 slot parkir** | Dua deret 4 slot pada x 1–13 / z 5–10 dan z 11–16 | Slot 3 × 5,5 m termasuk toleransi art, nomor P01–P08. Marka siku putih; ujung mobil tidak menutupi label. |
| **Lajur manuver** | Tengah, x 13–20 / z 2–19 | Lebar usulan 6 m; panah arah dan garis putus. Orang berjalan di koridor berbeda, bukan melintas di depan mobil keluar. |
| **Zona cuci** | Kanan belakang, x 21–29 / z 16–23 | Kanopi teal, lantai berwarna sedikit lebih dingin, drainase dan reel selang. Satu bay, signage “CUCI”, ikon tetes. |
| **Pompa BBM** | Kanan tengah, x 22–28 / z 10–14 | Pompa kotak mustard, nozzle hitam, bollard, ikon pompa. Terpisah dari drainase cuci dan pekerjaan panas bengkel; alat pemadam pada sisi terlihat. Sketsa bukan rekomendasi tata keselamatan fasilitas nyata. |
| **Bengkel** | Kanan depan, x 21–29 / z 2–8 | Atap seng arang, bukaan lebar, lift rendah dan tool chest terakota, papan “BENGKEL”. Roda cadangan menjadi penanda massa. |
| **Papan harga** | Kiri depan dekat kantor/antrean, x 2–5 / z 2–3 | A-frame hijau, tulisan krem “MULAI Rp250 rb / hari”. Tarif adalah contoh art, bukan balancing game baru. |
| **Antrean** | Sisi kantor; koridor pejalan minimal 1,5 m | Tiga titik tunggu, bangku, pot pembatas. Keluarga tetap satu grup; overflow direpresentasikan chip antrean, bukan menjejalkan orang ke lajur. |

### Layer informasi dan seleksi

1. Ground, marka, drainase.
2. Massa bangunan dan parkir.
3. Kendaraan dan karakter; kaki/ban memiliki contact shadow.
4. Label zona yang selalu terbaca, tidak mengikuti perspektif sampai terbalik.
5. Selection ring putus-putus di tanah, outline terakota tipis pada unit, check + label.
6. Balon status terpilih; maksimal dua balon terlihat bersamaan.

Label objek jangan bergantung pada warna atap. Elemen dekoratif tidak memiliki respons tap. Sheet menyediakan tombol zona yang mengubah anotasi, bukan memindahkan mobil atau menjalankan pekerjaan.

## 04 / HUD dan panel SaaS mobile portrait

### Komposisi 390 × 844 CSS px

| Rentang y | Isi | Aturan |
| --- | --- | --- |
| 0–28 | Safe area atas | Menyesuaikan perangkat, bukan padding tetap pada produksi. |
| 28–78 | Topbar “RODA”, hari, jam, jeda | Tinggi 50; ikon memiliki label aksesibel. |
| 86–194 | HUD hijau | Kas dominan, omzet/target dan rating sekunder. Angka memakai tabular numerals. |
| 206–554 | Lot 3D | Sekitar 41% layar; karakter dan kendaraan tetap pusat perhatian. Label lokasi di atas, tombol zona 48 px di bawah. |
| 566–746 | Peek panel / bottom sheet | Satu booking terpilih; drawer dapat naik ke 72% viewport tanpa menutupi topbar. Konten drawer scroll sendiri. |
| 762–826 | Navigasi bawah | Booking, Armada, Upgrade. Area aktif terlihat dari bentuk, label, dan warna. |
| 826–844 | Safe area bawah | Tombol tidak tepat pada tepi gesture sistem. |

Ukuran 360 × 780: kurangi ruang dekoratif dan tinggi scene sedikit, bukan mengecilkan target tap atau teks. Sheet menampilkan mockup portrait responsif, bukan mengikat CSS game utama ke angka di atas.

### Anatomi panel

- **Booking:** nama/grup, rute “Jakarta → Solo”, kursi, bagasi, durasi, nilai contoh, dokumen, batas tunggu. CTA “Pilih mobil”.
- **Pilih armada:** model + plat + kursi; kondisi **Bersih / BBM / Kondisi** ditampilkan dengan angka dan label. Unit tidak cocok tetap terlihat dengan alasan, misalnya “5 kursi, butuh 7”. CTA “Konfirmasi unit”.
- **Konfirmasi:** ringkasan orang + kendaraan + durasi + harga; status dokumen terlihat. CTA eksplisit “Serahkan kunci”. Tombol kembali mempertahankan pilihan sebelumnya.
- **Armada:** baris aset rapat, filter “Semua / Siap / Perawatan”, avatar mobil 3/4, plat, status, tiga meter. Tap baris membuka inspector, bukan langsung menyewakan.
- **Perawatan:** nama zona, kapasitas bay, unit, kondisi awal, biaya/waktu contoh, “Jadwalkan cuci”. Bay sibuk memakai label “1 antrean”, bukan tombol mati tanpa alasan.
- **Upgrade:** perubahan kapasitas/staf dan biaya terpisah, bukan subscription pricing SaaS. Dana cadangan ditampilkan. Tidak ada checkout sungguhan.
- **Kas:** ledger pemasukan dan biaya dengan tanda +/− dan teks, bukan warna saja. Rupiah utuh pada detail; “rb/jt” hanya ringkasan sempit.
- **Risiko:** chip dokumen amber membuka alasan dan aksi tinjau; tidak menyamarkan risiko menjadi label hijau.

### Keadaan yang harus dirancang saat handoff

| Keadaan | Tampilan / copy |
| --- | --- |
| Belum ada booking | Bangku kosong dan “Belum ada booking. Armada bisa disiapkan dulu.” |
| Tidak ada unit cocok | Unit noncocok beralasan + “Kembali ke booking”; tanpa auto-upgrade diam-diam. |
| Kas kurang | Saldo tersedia dan kekurangan ditulis; CTA biaya dinonaktifkan dengan alasan. |
| Menunggu verifikasi | “Dokumen perlu ditinjau”; handover diblokir secara desain. |
| Kendaraan kotor | Ikon tetes + “Perlu cuci”, noda hanya pada bodi bawah. |
| Jeda | Sheet/rancangan overlay “Dijeda”; tidak meniru layar error. |
| Simpan gagal/offline | Banner kecil dengan “Coba lagi”; jangan mengklaim cloud sync jika belum ada backend. |

### Interaksi, aksesibilitas dan motion

- Semua aksi utama minimum 48 px; teks UI produksi minimum 12 px untuk metadata, 14 px untuk isi, 16 px untuk CTA. Tidak mengecilkan teks untuk mengejar semua panel dalam satu layar.
- Kontras teks normal minimal 4,5:1; simbol/status besar minimal 3:1. Warna muted tetap terbaca di krem. Garis dekor bukan batas status tunggal.
- Fokus keyboard terlihat, urutan DOM logis, nama kontrol jelas, status berubah diumumkan lewat live region. Back/Escape mengembalikan langkah pemilihan.
- Usulan motion: seleksi 140 ms, panel 220 ms ease-out, perpindahan tangan 350–700 ms. Reduced motion: hilangkan translasi/bounce; state tetap jelas.
- Tidak ada timer nyata, ekonomi, RNG pelanggan, save, simulasi kendaraan, atau transaksi pada design sheet.

## 05 / Palet dan komponen

| Token | Hex | Peran |
| --- | --- | --- |
| Kertas | `#FFFBF9` | Latar, permukaan utama |
| Plester | `#F9EFEC` | Panel sekunder |
| Tinta | `#221814` | Teks utama |
| Teks sekunder | `#71645B` | Metadata di latar terang |
| Terakota | `#B1512D` | CTA, fokus, seleksi |
| Hijau rental | `#35483E` | HUD, kanopi, navigasi aktif |
| Sage | `#7F9479` | Material dan isi meter, bukan teks kecil di putih |
| Beton | `#D9D3C7` | Lantai lot |
| Cuci | `#477B76` | Atap cuci, ikon dan aksen material |
| Amber gelap | `#81581F` | Teks peringatan di latar `#F4E5C8` |
| Merah bata | `#A54436` | Masalah kritis + teks/ikon yang eksplisit |

Grid jarak 4/8/12/16/24/32. Radius produksi 4/8/12/18. Garis 1 px. Bayangan benda berupa contact shadow dan bidang gelap pendek; shadow panel sangat kecil. Tidak ada glow.

## 06 / Alur tap yang digambar

### Alur utama, empat langkah

1. **Tap pelanggan atau baris booking:** keluarga dipilih; ring tanah, chip “7 kursi · 2 koper”, drawer booking naik.
2. **Tap mobil yang cocok:** Avanza ditandai check; Brio tetap terlihat dengan alasan kapasitas. Inspector menampilkan plat dan tiga indikator.
3. **Periksa dan konfirmasi:** pelanggan, unit, durasi, tarif, serta dokumen terlihat bersama. Aksi bernama “Serahkan kunci”, bukan “OK”.
4. **State berangkat:** ring hilang, label “Dalam perjalanan”, slot terlihat kosong pada rancangan produksi. Sheet hanya mengganti contoh panel statis, tidak menjalankan perpindahan atau hitungan waktu.

### Alur pendukung

- **Perawatan:** tap zona → pilih unit → tinjau biaya/waktu → jadwalkan → chip antrean.
- **Booking bermasalah:** tap chip dokumen → baca ketidaksesuaian → tinjau/tolak → handover tetap terkunci sampai valid.
- **Batal/kembali:** kembali satu langkah tanpa menghapus konteks booking; tidak ada aksi biaya sebelum konfirmasi.

Sheet memiliki stepper empat langkah yang menyelaraskan anotasi dan panel mockup, tab Booking/Armada/Upgrade, pilihan anotasi zona lot, serta pengujian siluet. Ini **prototipe presentasi**, bukan loop game.

## Checklist penerimaan desain

- [x] Sepuluh tipe karakter sesuai brief, masing-masing memiliki warna, siluet, aksesori, ekspresi/status, dan usulan pose/animasi.
- [x] Delapan kendaraan terpisah, termasuk Calya dan Sigra, ditampilkan dengan SVG 3/4; badan, atap, kaca, lampu, ban dan plat B terlihat.
- [x] Generasi dan pembeda model dicatat, batas referensi yang belum tervalidasi dijelaskan.
- [x] Lot memuat kantor, gerbang, delapan slot, cuci, BBM, bengkel, dan papan harga; ada kedalaman/proyeksi serta anotasi.
- [x] HUD/panel portrait, palet, state operasional dan alur tap disertakan secara visual dan tertulis.
- [x] HTML mandiri, tanpa font/CDN/API/asset eksternal, tidak mengimpor kode game.
- [x] Tidak ada perubahan engine, commit, ataupun push.

### Pemeriksaan deliverable

- Dibuka langsung dengan `file://` di Chromium: 10 kartu karakter, 8 kartu mobil, 7 anotasi zona, seluruh referensi SVG lokal valid dan ID unik.
- Layout diperiksa pada lebar 320, 360, 390, 768, 1024, dan 1440 CSS px. Tidak ada overflow horizontal halaman; navigasi isi dapat digeser horizontal di layar sempit.
- Tombol siluet, tampilan mobil tanpa warna, tujuh anotasi lot, empat langkah mockup, CTA, Escape untuk kembali, dan tiga tab panel diuji.
- Tidak ada error JavaScript atau request jaringan. Dengan JavaScript dimatikan, seluruh ilustrasi, spesifikasi visual, dan state booking pertama tetap terlihat. Reduced motion tetap berfungsi.
- Pemeriksaan ini untuk **design sheet saja**, bukan pengujian engine atau validasi aset 3D produksi. File di luar `design/` tidak menjadi bagian perubahan desain ini.

**Batas tahap berikutnya:** butuh persetujuan visual sebelum pemodelan 3D, turnaround empat sisi, rig karakter, animasi, atau integrasi game. Tidak ada langkah tersebut yang dikerjakan dalam deliverable ini.
