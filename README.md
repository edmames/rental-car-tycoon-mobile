# RODA / Rental Mobil 3D

Game rental tycoon berbahasa Indonesia, portrait dan tap-only. Dunia Three.js memenuhi layar: kantor terbuka, ubin biru, pelanggan beserta kebutuhan, parkir, area cuci, pom mini, dan bengkel. Tidak ada dashboard, bar kas, navigasi bawah, atau kontrol WASD.

Implementasi mengikuti [desain V3](design/DESIGN-3D-V3.md) dan [design sheet](design/design-sheet-v3.html). Dokumen desain tersebut menyimpan riwayat tahap studi visual; game interaktif kini dimulai dari `index.html`.

## Jalankan

Gunakan browser modern dengan WebGL dan jalankan server statis:

```sh
python3 -m http.server 8080
```

Buka `http://localhost:8080`. Tidak perlu build, API key, CDN, atau backend. Three.js dan artwork tersedia lokal. Progres disimpan di browser ini, bukan di akun cloud. Host statis diperlukan; `file://` bukan jalur pengujian game.

## Cara main

1. Tap bubble kebutuhan atau tubuh pelanggan. Setiap karakter aktif memiliki ikon dan teks ringkas. Jika diminta, cocokkan KTP dengan kontrak terlebih dahulu.
2. Tap model mobil atau labelnya yang ditandai. Kursi, bagasi, kelas kenyamanan, kebersihan, BBM, dan kondisi harus cocok; harga mahal tidak menggantikan kapasitas bagasi.
3. Mobil keluar melalui jalur kendaraan, kembali otomatis, lalu membayar tarif yang dikutip. Tap mobil kembali dan **Periksa mobil** sebelum menyewakan atau merawatnya lagi.
4. Pilih **Cuci**, **Isi BBM**, atau **Servis** dari pilihan mobil. Kru dan area kerja juga dapat ditap. Setiap fasilitas memiliki satu bay dan antrean berbayar tanpa tagihan ganda.
5. Tap admin **Siap serah kunci** untuk buku rental, kas, pembelian mobil, tim, dan catatan transaksi. Perluas lot, buka bengkel, dan buka armada premium seiring progres.
6. **Jeda & simpan** di buku rental menyediakan bantuan, suara opsional, unduh/impor JSON, dan mulai ulang dengan konfirmasi.

Delapan model tanpa logo memiliki geometri berbeda: **Brio, Calya, Sigra, Avanza, Innova, Fortuner, Pajero, dan BMW**. Kap, wheelbase, kabin, fascia, lampu, ekor, serta roda bukan sekadar pertukaran warna. Karakter memakai figur 3D berartikulasi, aksesori per peran, rombongan, ekspresi kesabaran, dan gerak berjalan/kerja.

## Aturan bisnis

- Modal awal Rp1.250.000, lima mobil, dan tiga booking. Calya dan Sigra baru kembali serta memerlukan pemeriksaan.
- Hari buka pukul 08.00 sampai 20.00 berjalan 180 detik aktif. Sewa 4, 6, dan 8 jam berjalan 16, 24, dan 32 detik aktif.
- Kas sewa diterima saat mobil kembali. Rating berubah menurut kebersihan, BBM, kondisi kendaraan, dan antrean kedaluwarsa.
- Mobil siap disewa pada kebersihan minimal 65%, BBM 35%, dan kondisi 55%.
- Pemeriksaan gratis. Tarif dasar cuci Rp25.000, BBM Rp55.000, dan servis Rp95.000; ada waktu transfer, kerja, dan kembali ke parkir. Kru yang direkrut mengotomatiskan perawatan yang relevan, memberi diskon dan mempercepat kerja. Inspeksi dan BBM tetap manual.
- Pembelian mobil, rekrutmen, pembukaan zona, dan perawatan otomatis menjaga cadangan Rp100.000. Kapasitas awal lima mobil, meningkat menjadi delapan setelah perluasan.
- Perluasan membutuhkan tiga perjalanan selesai; pembelian kelas premium membutuhkan enam perjalanan dan zona premium. Bengkel membuka pembelian Innova.
- Dana darurat Rp250.000 tersedia lewat admin ketika kas di bawah Rp100.000, dengan batas utang Rp1.500.000. Cicilan mengambil 10% pendapatan sewa hingga lunas.
- Target harian memberi bonus Rp125.000 saat tercapai. Tidak ada penalti jika target terlewat.
- Hari berganti otomatis tanpa membatalkan perjalanan atau perawatan yang berjalan.
- Dokumen yang tidak cocok dapat ditolak tanpa penalti. Bukti berasal dari dokumen, bukan penampilan karakter.
- Penyimpanan otomatis memakai `roda-rental-save-v3` dan cadangan valid sebelumnya. Simpanan V1 dapat dimigrasikan tanpa mengubah kunci aslinya. Simpanan rusak disalin sebelum rental baru dibuka; impor valid tetap membutuhkan konfirmasi.
- Waktu berhenti saat jeda, tab tidak aktif, atau konteks WebGL hilang. Tidak ada pendapatan offline. Jika storage diblokir, game tetap berjalan dan admin menampilkan peringatan agar JSON diunduh.
- Pemulihan grafis memperbarui tekstur dan membuat ulang target bayangan. Status pulih hanya diberikan setelah frame baru terkirim; tab tersembunyi menunggu sampai terlihat, dan jeda pilihan pemain tetap dipertahankan.

## Pemeriksaan

```sh
npm run check
npm test

# Hanya untuk pemeriksaan browser, bukan menjalankan game:
npm ci
npx playwright install chromium
npm run qa:mobile
```

Runner browser melayani proyek pada subpath `/rental-car-tycoon-mobile/`, sama seperti Pages. Screenshot dan laporan berada di [`qa/mobile/`](qa/mobile/). `RODA_CHROMIUM=/path/to/chromium` dapat memilih browser lokal; `RODA_PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs` dapat memilih instalasi Playwright yang sudah tersedia. Tanpa override, runner memakai paket lokal dan browser Playwright.

Software-WebGL dapat membuat seluruh QA berjalan beberapa menit. Di lingkungan ini, beri timeout perintah setidaknya 600 detik; browser yang ditutup karena batas waktu shell bukan bukti kegagalan pemulihan konteks.

QA mencakup ukuran ponsel, target tap, kebutuhan semua karakter, transaksi dengan sentuhan nyata, raycast tubuh mobil, pengembalian dan perawatan, seluruh model, pembelian/rekrutmen, dokumen, ekspor/impor, persistence, storage terblokir, serta jeda tab. Tiga siklus pemulihan WebGL memeriksa frame baru, piksel tidak kosong, target bayangan baru, kesamaan gambar saat jeda, resize saat tab tersembunyi, dan raycast setelah pulih. Screenshot armada lengkap memakai fixture simpanan yang ditandai di laporan, bukan klaim bahwa seluruh progres sudah dimainkan manual. FPS Chromium software-WebGL bukan hasil pengukuran ponsel fisik.

Bagian statis karakter dan aksesori digabung per tubuh, kepala, serta anggota gerak: sembilan objek render per orang, termasuk dua alis dan mulut yang tetap bergerak sendiri. Tes membandingkan geometri, warna, UV, transform aksesori, dan pose dengan versi tanpa batching untuk seluruh peran beserta pendampingnya.

## Struktur implementasi

| File | Tanggung jawab |
| --- | --- |
| `engine.js` | Simulasi murni, kebutuhan, ekonomi, antrean, progres, validasi dan migrasi simpanan. |
| `world-v3.js` | Scene, kamera portrait, jalur mobil, karakter, kebutuhan, picking, dan pemulihan WebGL. |
| `game.js`, `game.css` | Sentuhan, pilihan kontekstual, penyimpanan, bantuan, audio opsional, dan status kegagalan. |
| `vehicles-3d.js`, `characters-3d.js`, `designs/` | Geometri delapan mobil serta katalog dan rig karakter. |
| `vendor/` | Dependensi lokal beserta lisensi. |
| `tests/` | Tes domain, geometri, dan runner QA browser. |

`app.js`, `styles.css`, `scene-3d.js`, dan `scene3d.mjs` dipertahankan sebagai implementasi terdahulu. Entry point aktif tidak memuat dashboard lama.

## Deploy

Semua path runtime relatif sehingga dapat dihosting langsung dari root branch GitHub Pages tanpa build. Push commit tidak dengan sendirinya membuktikan deployment selesai; versi live harus memuat `game.js` dan `world-v3.js`, bukan `app.js` lama.
