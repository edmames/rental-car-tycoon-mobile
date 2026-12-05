# RODA / Rental Mobil 3D

Game rental tycoon berbahasa Indonesia, portrait dengan interaksi tap dan kamera sentuh terbatas. Dunia Three.js tetap memenuhi layar: kantor terbuka berubin biru, pelanggan beserta kebutuhan, parkir aspal, area cuci, pom mini, dan bengkel. HUD ringkas menampilkan kas, hari/jam, jeda, serta langkah berikutnya. Menu bawah membuka **Admin, Bank, Armada, Perjalanan, dan Catatan** dalam satu panel kontekstual. Tidak ada kontrol WASD atau perubahan menjadi dashboard desktop.

Implementasi mengikuti [desain V3](design/DESIGN-3D-V3.md) dan [design sheet](design/design-sheet-v3.html). Dokumen desain tersebut menyimpan riwayat tahap studi visual; game interaktif kini dimulai dari `index.html`.

## Jalankan

Gunakan browser modern dengan WebGL dan jalankan server statis:

```sh
python3 -m http.server 8080
```

Buka `http://localhost:8080`. Tidak perlu build, API key, CDN, atau backend. Three.js dan artwork tersedia lokal. Progres disimpan di browser ini, bukan di akun cloud. Host statis diperlukan; `file://` bukan jalur pengujian game.

## Cara main

1. Tap bubble kebutuhan atau tubuh pelanggan, lalu **tinjau kontrak**: KTP, HP fiktif, tujuan, total tarif, DP, sisa tagihan, serta petunjuk risiko dari rute, jadwal, dan status kontak. Cocokkan dokumen, lalu tap **Sudah ditinjau, pilih mobil**. Detail kontrak selalu dapat dibuka kembali.
2. Tap model mobil atau labelnya yang ditandai. Kursi, bagasi, kelas kenyamanan, kebersihan, BBM, dan kondisi harus cocok; harga mahal tidak menggantikan kapasitas bagasi. Order berisiko membuka konfirmasi sebelum dispatch, bukan langsung mengirim mobil.
3. DP masuk **sekali saat berangkat**, lalu mobil kembali normal atau terlambat dan membayar **sisa** tarif. Hasil tidak diundi ulang saat reload. Tap mobil kembali dan **Periksa mobil** sebelum menyewakan atau merawatnya lagi.
4. Pilih **Cuci**, **Isi BBM**, atau **Servis** dari pilihan mobil. Kru dan area kerja juga dapat ditap. Setiap fasilitas memiliki satu bay dan antrean berbayar tanpa tagihan ganda.
5. Tap admin **Siap serah kunci** atau menu **Admin** untuk buku rental, pembelian mobil, tim, dan pengembangan lot. **Armada** menyediakan daftar mobil beserta statusnya, lalu membuka pemeriksaan/perawatan mobil yang dipilih. Tap menu tujuan yang sama lagi atau tutup panel untuk kembali melihat lot.
6. **Bank** menyediakan ringkasan saldo/piutang/arus kas, simpan dan tarik dana, dana darurat, serta cicilan manual. Setiap transaksi menampilkan saldo sebelum/sesudah dan meminta konfirmasi saat waktu berhenti. Membatalkan tidak mengubah saldo.
7. **Perjalanan** menampilkan sewa aktif beserta estimasi kembali dan 20 hasil terbaru dengan DP, pelunasan, biaya pemulihan, serta cicilan dana darurat sebagai angka terpisah. Geser panel untuk membaca hasil lama; daftar ini terpisah dari **Catatan** yang menampilkan arus kas dan 40 transaksi terakhir.
8. Tombol jeda pada HUD atau **Jeda & simpan** di buku rental menyediakan bantuan, suara opsional, unduh/impor JSON, dan mulai ulang dengan konfirmasi. HUD disembunyikan selama memilih kontrak pelanggan agar mobil yang cocok tetap mudah ditap.

Delapan model tanpa logo memiliki geometri berbeda: **Brio, Calya, Sigra, Avanza, Innova, Fortuner, Pajero, dan BMW**. Kap, wheelbase, kabin, fascia, lampu, ekor, serta roda bukan sekadar pertukaran warna. Karakter memakai figur 3D berartikulasi, aksesori per peran, rombongan, ekspresi kesabaran, dan gerak berjalan/kerja.

### Kamera dan material

- Geser **area kosong** untuk memutar dan memiringkan kamera. Cubit dengan dua jari yang dimulai di area kosong untuk zoom terbatas.
- Tap dua kali area kosong atau tombol kamera 44×44px untuk kembali ke pandangan awal. Kamera tidak dapat dipan bebas; seluruh slot, antrean, dan fasilitas dipertahankan dalam bingkai.
- Tap pelanggan, mobil, dan zona tetap memilih objek. Drag yang dimulai pada objek atau pelepasan pinch tidak dianggap tap. Kamera tidak mengubah saldo, progres, atau simpanan dan kembali ke posisi awal saat reload.
- Ubin, aspal, atap, kaca, cat, ban, interior, furnitur, dan tanaman memakai material procedural lokal. Detail rental mencakup rak helm, dispenser, papan kunci, poster rute, papan info tarif, dan rak perawatan. Tidak ada unduhan aset tambahan atau efek post-processing.

Pembanding dua ukuran, anggaran render, dan cakupan pengujian revisi `dc5f612` tersedia di [`qa/visual-camera/VISUAL-CAMERA.md`](qa/visual-camera/VISUAL-CAMERA.md). Hasil PASS tersebut tidak mencakup perubahan setelah revisi itu.

## Aturan bisnis

- Modal awal Rp1.250.000, lima mobil, dan tiga booking. Calya dan Sigra baru kembali serta memerlukan pemeriksaan.
- Hari buka pukul 08.00 sampai 20.00 berjalan 180 detik aktif. Sewa 4, 6, dan 8 jam berjalan 16, 24, dan 32 detik aktif.
- Order premium menawarkan tarif 1,65× tarif reguler dan DP sekitar 25% (dibulatkan turun Rp5.000). Order awal premium memberi contoh tarif Rp660.000, DP Rp165.000, sisa Rp495.000. Premium tidak berarti pasti berisiko.
- DP dan pelunasan dicatat terpisah pada hari kas diterima. DP mengurangi sisa tagihan, bukan biaya tambahan atau jaminan. Dana darurat yang sudah ada tetap dicicil 10% dari setiap penerimaan sewa. Rating berubah menurut kebersihan, BBM, kondisi kendaraan, dan antrean kedaluwarsa.
- Risiko hanya berasal dari isi kontrak: rute luar kota, jadwal mepet, atau jadwal pulang yang belum dikonfirmasi. Satu petunjuk memberi peluang terlambat 30%, tambahan 8 detik aktif, pemulihan maksimal Rp50.000. Dua atau tiga petunjuk: 50%, tambahan 12 detik, maksimal Rp75.000. Biaya juga dibatasi 20% tarif, dibulatkan turun Rp5.000. Tanpa petunjuk, kembali normal tanpa biaya pemulihan.
- Hasil, tambahan waktu, biaya pemulihan, dan keausan dikunci saat order diterima, disimpan bersama status DP/piutang, dan tidak memakai RNG saat kembali. Mobil selalu kembali; tidak ada kehilangan permanen, GPS, deposit jaminan, investor, leasing, atau asuransi.
- Mobil siap disewa pada kebersihan minimal 65%, BBM 35%, dan kondisi 55%.
- Pemeriksaan gratis. Tarif dasar cuci Rp25.000, BBM Rp55.000, dan servis Rp95.000; ada waktu transfer, kerja, dan kembali ke parkir. Kru yang direkrut mengotomatiskan perawatan yang relevan, memberi diskon dan mempercepat kerja. Inspeksi dan BBM tetap manual.
- Pembelian mobil, rekrutmen, pembukaan zona, dan perawatan otomatis menjaga cadangan Rp100.000. Kapasitas awal lima mobil, meningkat menjadi delapan setelah perluasan.
- Perluasan membutuhkan tiga perjalanan selesai; pembelian kelas premium membutuhkan enam perjalanan dan zona premium. Bengkel membuka pembelian Innova.
- Dana darurat bank Rp250.000 tersedia ketika **kas + simpanan di bawah Rp100.000**, dengan batas pokok utang Rp1.500.000. Tanpa bunga, biaya, atau jatuh tempo. Cicilan otomatis mengambil 10% dari setiap DP dan pelunasan, dibulatkan turun ke rupiah dan dibatasi sisa utang. Memindahkan uang ke simpanan tidak membuka akses pinjaman tambahan.
- Simpanan terpisah dari kas dan tidak terpakai otomatis untuk perawatan/pengembangan. Transfer Rp50.000, Rp100.000, atau Rp250.000 dan penarikan seluruh saldo tidak mengubah omzet, biaya usaha, atau target harian. Setoran dan cicilan manual menyisakan kas Rp100.000; cicilan manual tidak mengubah snapshot cicilan per perjalanan.
- Target harian memberi bonus Rp125.000 saat tercapai. Tidak ada penalti jika target terlewat.
- Hari berganti otomatis tanpa membatalkan perjalanan atau perawatan yang berjalan.
- Buku Perjalanan mencatat hasil saat mobil benar-benar kembali, terbaru di atas, maksimal 20 hasil. DP + pelunasan = total tarif; biaya pemulihan dan cicilan adalah pengeluaran terpisah, bukan perhitungan keuntungan. Snapshot hasil tidak hilang saat catatan kas mencapai batas 40 transaksi. Estimasi menggunakan waktu game dan countdown aktif; status berubah menjadi terlambat setelah jadwal awal terlewati. Pengembalian tepat pada pergantian hari masuk pukul 08.00 hari baru, konsisten dengan estimasi dan catatan kas.
- Semua order dapat ditolak tanpa penalti atau pembayaran. KTP tidak cocok tetap memblokir dispatch, termasuk setelah konfirmasi risiko. Risiko dan pemeriksaan dokumen tidak disimpulkan dari pakaian, nama, atau persona karakter.
- Penyimpanan otomatis tetap memakai `roda-rental-save-v3` dan cadangan valid sebelumnya; skema kini versi 6. Simpanan versi 1, 3, 4, dan 5, termasuk cadangan dan impor, dimigrasikan tanpa reset kas, utang, armada, progres, antrean, atau perawatan. Sewa dari versi 1/3 mempertahankan piutang/timer dan mendapat hasil normal tanpa DP retroaktif. Versi 4 mempertahankan hasil normal/terlambat, DP, dan sisa tagihan yang sudah dikunci; cicilan DP hanya ditambahkan dari bukti transaksi, tanpa menagih ulang. Riwayat perjalanan sebelum versi 5 dibiarkan kosong, bukan direkonstruksi dari catatan kas. Versi 5 mempertahankan seluruh riwayat dan pembayaran aktif persis. Jika bukti cicilan DP lama tidak lengkap, buku menandai angka sebagai cicilan yang masih tercatat, bukan total lengkap. Simpanan rusak disalin sebelum rental baru dibuka; impor valid tetap membutuhkan konfirmasi.
- Waktu berhenti saat jeda, tab tidak aktif, atau konteks WebGL hilang. Tidak ada pendapatan offline. Jika storage diblokir, game tetap berjalan dan admin menampilkan peringatan agar JSON diunduh.
- Pemulihan grafis memperbarui tekstur dan membuat ulang target bayangan. Status pulih hanya diberikan setelah frame baru terkirim; tab tersembunyi menunggu sampai terlihat, dan jeda pilihan pemain tetap dipertahankan.

### Arus kas, bukan laba

- Kas masuk = DP/pelunasan yang diterima + bonus + pinjaman masuk + penarikan simpanan.
- Kas keluar = perawatan/pengembangan/pemulihan + cicilan pokok + setoran ke simpanan. Transfer internal bukan omzet atau biaya usaha; pokok pinjaman bukan pendapatan sewa.
- Perubahan kas = kas masuk dikurangi kas keluar. Piutang sewa aktif belum masuk kas; DP yang sudah diterima tidak ditagih ulang. Modal awal ditampilkan pada transaksi, bukan sebagai omzet hari pertama.
- Hari migrasi ditandai **parsial**: saldo simpanan dan penghitung transaksi bank dimulai dari nol, bukan ditebak dari 40 catatan terakhir. Omzet/biaya harian lama dipertahankan; cicilan lama yang belum dipisahkan tetap disebutkan pada kelompok biaya lainnya. Penghitung baru dan penanda parsial direset saat hari berganti, tanpa mengubah saldo simpanan/utang.
- Bonus target dibukukan pada penutupan hari lama dan terlihat di catatan transaksi. Ringkasan langsung beralih ke hari baru, bukan menghitung bonus itu sebagai omzet hari baru.

## Pemeriksaan

```sh
npm run check
npm test

# Hanya untuk pemeriksaan browser, bukan menjalankan game:
npm ci
npx playwright install chromium
RODA_QA_OUT=qa/visual-camera/mobile npm run qa:mobile
```

Runner browser melayani proyek pada subpath `/rental-car-tycoon-mobile/`, sama seperti Pages. Bukti material/kamera terbaru berada di [`qa/visual-camera/mobile/`](qa/visual-camera/mobile/); bukti bank di `qa/finance/` dan iterasi terdahulu di `qa/mobile/` tetap dipertahankan. Untuk mereproduksi suite lengkap tanpa menimpa bukti bank, jalankan `RODA_QA_OUT=qa/visual-camera/mobile npm run qa:mobile`; tanpa override output lengkap tetap ke `qa/finance/`. `RODA_CHROMIUM=/path/to/chromium` dapat memilih browser lokal; `RODA_PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs` dapat memilih instalasi Playwright yang sudah tersedia. Tanpa override, runner memakai paket lokal dan browser Playwright. `RODA_QA_FOCUS=finance` menjalankan subset bank ke `/tmp/opencode/roda-qa-finance/`; pilihan subset lain adalah `scroll`, `persistence`, `recovery`, dan `camera`, dengan folder output terpisah. Hasil subset bukan PASS suite lengkap.

Software-WebGL dapat membuat seluruh QA berjalan puluhan menit. Di lingkungan ini, beri timeout perintah setidaknya 600 detik untuk subset atau 2400 detik untuk suite lengkap dengan gestur kamera dan 20 hasil; run material/kamera `dc5f612` memerlukan sekitar 22 menit. Browser yang ditutup karena batas waktu shell bukan bukti kegagalan pemulihan konteks. Jalankan hanya satu runner QA per checkout agar tidak berebut WebGL dan menimpa laporan/screenshot yang sama. Runner menolak proses kedua lewat PID lock di `/tmp/opencode`; hapus lock sisa interupsi hanya setelah memastikan PID pemiliknya sudah berhenti. Pemeriksaan layout/scroll memakai jam browser terkontrol agar durasi screenshot tidak menghabiskan kesabaran pelanggan atau menyelesaikan fixture sewa. Skenario gameplay live, migrasi, persistence, dan recovery tetap memakai waktu nyata.

Tap DOM live memakai pemeriksaan kestabilan posisi dan hit-target Playwright, bukan koordinat lama sebelum antrean berpindah. Uji raycast tubuh mobil memastikan titik sentuh mengenai canvas; panel Admin yang dipertahankan saat jeda ditutup lewat touch sebelum memeriksa picking pascapemulihan.

QA mencakup ukuran ponsel, target tap, kebutuhan semua karakter, transaksi dengan sentuhan nyata, raycast tubuh mobil, pengembalian dan perawatan, seluruh model, pembelian/rekrutmen, dokumen, ekspor/impor, persistence, storage terblokir, serta jeda tab. Kontrak diperiksa mekanis pada lima viewport 320–430 px: teks minimal 12 px, tidak terpotong horizontal, angka persis, risiko/biaya terbaca, dan mobil cocok tetap dapat ditap setelah review. Buku Perjalanan diuji pada 320, 360, 390, dan 430 px untuk kondisi kosong, sewa aktif, hasil selesai, serta 20 hasil yang dihasilkan oleh 25 pengembalian engine. Gestur touch menelusuri setiap field hingga hasil paling lama; nilai besar, nama/plat panjang, DP nol, dan cicilan parsial ikut diuji. Skenario premium memeriksa countdown/status live, perpindahan otomatis keluar daftar aktif saat kembali, satu DP/pelunasan/pemulihan, dan reload. Fixture V3/V4 menguji migrasi utama/cadangan dan lintas hari; file chooser/download menguji pembatalan, JSON aktif/selesai yang diimpor ulang, reload, riwayat/cicilan, dan penolakan data rusak atau versi masa depan. Hash sumber dan waktu run tersimpan dalam laporan agar bukti tidak tertukar dengan revisi lain.

QA bank menambahkan lima tujuan navigasi dan tutup-buka panel pada 320×690, 360×780, 390×740, 390×844, serta 430×932. Setoran, penarikan, cicilan manual, pembatalan, saldo sebelum/sesudah, dan reload memakai touch. Runner mengukur pemisahan HUD/panel/menu, font minimal 12px, target minimal 44px, safe-area atas 24px/bawah 34px, serta saldo/hari maksimum impor. Dana darurat diuji hingga pengembalian sewa nyata dengan cicilan otomatis, pemulihan WebGL saat konfirmasi, dan round-trip JSON. Fixture V5 beku dari `9a430e9` memeriksa saldo, riwayat, utang, serta DP/sisa tagihan yang tidak berubah saat migrasi utama/cadangan/impor.

Tes engine Buku Perjalanan memeriksa 168 kombinasi tarif/DP/utang/hasil, termasuk Rp1, tarif ganjil, serta batas nilai impor, lalu 25 pengembalian, batas 20 hasil/40 transaksi, urutan penyelesaian, snapshot mobil, migrasi V4 lengkap/tidak lengkap, validasi impor, dan batas hari tepat sebelum/pada pergantian. Controller produksi juga diuji untuk migrasi dan impor aktif/selesai tanpa pembayaran ganda.

Peta acceptance, keputusan migrasi/akuntansi, dan batas bukti bank ada di [`qa/finance/BANK-FINANCE.md`](qa/finance/BANK-FINANCE.md). Bukti Buku Perjalanan terdahulu ada di [`qa/mobile/JOURNEY-BOOK.md`](qa/mobile/JOURNEY-BOOK.md).

Tiga siklus pemulihan WebGL memeriksa frame baru, piksel tidak kosong, target bayangan baru, kesamaan gambar saat jeda, resize saat tab tersembunyi, dan raycast setelah pulih. Screenshot armada lengkap memakai fixture simpanan yang ditandai di laporan, bukan klaim bahwa seluruh progres sudah dimainkan manual. FPS Chromium software-WebGL bukan hasil pengukuran ponsel fisik.

Bagian statis karakter dan aksesori digabung per tubuh, kepala, serta anggota gerak: sembilan objek render per orang, termasuk dua alis dan mulut yang tetap bergerak sendiri. Tes membandingkan geometri, warna, UV, transform aksesori, dan pose dengan versi tanpa batching untuk seluruh peran beserta pendampingnya.

## Struktur implementasi

| File | Tanggung jawab |
| --- | --- |
| `engine.js` | Simulasi murni, kebutuhan, ekonomi/bank, arus kas, antrean, progres, validasi dan migrasi simpanan. |
| `world-v3.js` | Scene, kamera portrait, jalur mobil, karakter, kebutuhan, picking, dan pemulihan WebGL. |
| `camera-controls.js` | State dan batas orbit/tilt/zoom, pemisahan tap/drag/pinch, reset, serta pembersihan pointer. |
| `materials-3d.js` | Tekstur deterministik, material bersama, environment kecil, dan lifecycle GPU. |
| `world-props.js` | Detail kantor dan lot rental yang digabung per material. |
| `game.js`, `game.css` | Sentuhan, HUD/menu bawah, panel kontekstual, konfirmasi bank, penyimpanan, bantuan, audio opsional, dan status kegagalan. |
| `vehicles-3d.js`, `characters-3d.js`, `designs/` | Geometri delapan mobil serta katalog dan rig karakter. |
| `vendor/` | Dependensi lokal beserta lisensi. |
| `tests/` | Tes domain, geometri, dan runner QA browser. |

`app.js`, `styles.css`, `scene-3d.js`, dan `scene3d.mjs` dipertahankan sebagai implementasi terdahulu. Entry point aktif tidak memuat dashboard lama.

## Deploy

Semua path runtime relatif sehingga dapat dihosting langsung dari root branch GitHub Pages tanpa build. Push commit tidak dengan sendirinya membuktikan deployment selesai; versi live harus memuat `game.js` dan `world-v3.js`, bukan `app.js` lama.
