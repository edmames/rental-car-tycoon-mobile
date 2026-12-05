# Material procedural dan kamera sentuh

## Cakupan

Iterasi ini mempertahankan komposisi V3, delapan model tanpa logo, figur Indo, portrait, Bahasa Indonesia, HUD ringkas, lima tujuan bawah, satu langkah onboarding, dan progres Admin. `engine.js`, katalog `designs/`, serta rig `characters-3d.js` tidak diubah. Harga, biaya, RNG simulasi, bank, skema simpanan/migrasi, dan mekanisme rental tetap menggunakan implementasi sebelumnya.

Baseline visual diambil dari runtime `c34a149` sebelum material/kamera diedit. Commit dokumentasi/bukti `f246f86` yang sudah ada pada branch tidak mengubah runtime tersebut. Bukti baru diisolasi di direktori ini; pekerjaan lokal awal di `design/`, `.tastemaker/`, dan screenshot QA lama tidak dirapikan atau ditimpa.

## Pembanding

| Ukuran | Sebelum | Sesudah |
| --- | --- | --- |
| 320×690 | [Baseline](before-320-690.png) | [Material baru](mobile/after-320-690.png) |
| 390×844 | [Baseline](before-390-844.png) | [Material baru](mobile/after-390-844.png) |

Pandangan kamera juga direkam sebagai `mobile/camera-orbit-*`, `camera-pinch-*`, dan `camera-limit-*` pada lima viewport. Scene awal mempertahankan pandangan default, bukan diganti dengan sudut showcase yang menyembunyikan kontrol. [Armada lengkap](mobile/all-eight-models.png), [mobil berangkat](mobile/car-departing.png), [cuci](mobile/washing.png), dan [sentuhan setelah recovery](mobile/graphics-recovered-touch.png) memakai runner gameplay yang sama.

Review screenshot awal/gesture pada kelima ukuran memeriksa pemisahan ubin-aspal, markah, cat/kaca mobil, palet terang, keterikatan label dengan orang/mobil, dan ruang HUD/menu bawah. Detail dinding serta prop kecil dapat tertutup HUD atau terlalu kecil untuk dibaca pada 320px; semuanya dekoratif, bukan pengganti petunjuk/angka di UI. Ini self-review, bukan persetujuan visual pemain.

## Kontrol dan batas kamera

| Kontrol | Perilaku |
| --- | --- |
| Tap pelanggan/mobil/zona | Memilih target yang sama saat pointer ditekan dan dilepas. Label pelanggan tetap merupakan target sentuh yang sah. |
| Geser area kosong | Orbit horizontal dan tilt; latch 8px tidak berubah kembali menjadi tap walau jari kembali ke titik awal. |
| Cubit area kosong | Zoom hanya bila kedua pointer dimulai tanpa target. Semua pelepasan, termasuk ekor satu jari, tidak memilih objek. |
| Tap dua kali area kosong | Mengembalikan arah, tilt, zoom, dan framing. Tap objek tidak dialihkan menjadi reset. |
| Tombol kamera | Alternatif reset 44×44px. Disembunyikan saat panel, jeda, atau kegagalan grafis tampil. |
| Cancel, blur, tab tersembunyi, context loss | Membatalkan gesture tanpa selection tertinggal. Resize mempertahankan arah kamera. |

Kamera orthographic berpusat pada `(0, 0, -0.5)`, tanpa pan bebas. Batas azimuth `[-0.18, 0.28]`, elevasi `[0.87, 1.16]` radian, dan zoom `[0.88, 1.12]`. Framing juga dibatasi envelope seluruh delapan slot, empat posisi antrean, serta fasilitas. Envelope dapat membatasi pembesaran sebelum mencapai batas zoom nominal. Ketinggian kamera pada semua kombinasi ekstrem lebih dari 45 unit, jauh di atas atap dan tanah. Tidak ada kontrol keyboard baru atau perubahan posisi objek/gameplay.

`touch-action: none` dibatasi pada canvas. Panel tetap dapat digulir, dan tombol/label tetap memakai interaksi DOM. Kamera bersifat sementara dan tidak ditambahkan ke schema simpanan; reload mengembalikan posisi awal.

## Material dan lingkungan

- Sembilan `DataTexture` deterministik: warna/bump ubin, roughness halus, aspal, rusuk atap, kayu, kain, alur ban, dan highlight kaca. Ukuran maksimum 256px, mipmaps, trilinear filtering, dan anisotropy maksimum 4. Entropy visual privat tidak mengonsumsi RNG ekonomi.
- Lantai kantor dan cuci berubin, parkir/jalur masuk/keluar beraspal, serta tepi berpaving. Markah parkir dan panah lajur memakai geometri tipis, tidak mengubah jalur mobil.
- Plester dan trim dinding, kanopi tipis yang tidak menutup kantor, kaca jendela/monitor, furnitur coral, kayu, logam, serta pot/daun memakai role material bersama.
- Cat mobil menggunakan roughness rendah dan pantulan lebar; kaca tinted ber-UV, ban beralur halus, serta kursi/dashboard sederhana. Tidak ada transmission/refraction, refleksi real-time, model eksternal, atau post-processing.
- Cube environment 32px hanya untuk cat/kaca/ubin/pot/logam tertentu. Satu matahari berbayangan 1024px, hemisphere dan fill tanpa shadow, serta DPR maksimum 1.5 dipertahankan sebagai batas runtime.
- Rak helm/aksesori, dispenser, papan tarif bertuliskan **CEK DI ADMIN** tanpa angka dekoratif, jam, poster rute, papan kunci, majalah, lampu gantung, cone, dan rak perawatan digabung menjadi 11 mesh statis per material. Tidak ada loop animasi/dependency baru untuk prop.
- Pemulihan WebGL mengunggah ulang map/environment dan membuat ulang target bayangan. Material cat yang dihapus dikeluarkan dari registry; kit bersama memiliki lifecycle restore/dispose sendiri.

## Anggaran dan risiko performa

Baseline scene awal pada kedua ukuran pembanding: **274 calls, 28.968 triangles, 283 geometries, 6 textures, 90 materials**, DPR 1. Rincian dan hash sumber: [`before.json`](before.json). Angka akhir dari sumber terbaru tersedia di `mobile/report.json`, bagian `diagnostics` dan `materialChecks`.

Anggaran regresi proyek adalah `calls <= 360` dan `triangles < 45.000`, bukan janji FPS ponsel. Penggabungan prop statis dan wheel arches menekan draw calls/materials, sementara geometri detail, shader PBR, map, dan prefilter environment menambah biaya. Sembilan map procedural memerlukan **1,125 MiB** RGBA dengan mipmaps; angka ini bukan total VRAM dan tidak mencakup signage, environment/PMREM, framebuffer, atau shadow map.

Kontrak proyek ini lebih longgar daripada titik awal mobile generik 150 calls/200 geometries: mempertahankan mobil/figur berartikulasi yang sudah disetujui adalah tradeoff yang disengaja. Tidak ada klaim perangkat kelas bawah sudah lancar. Risiko utama yang masih memerlukan profiling perangkat adalah first-use shader/environment upload, shadow pass, kaca transparan, biaya layout label saat gesture, dan pengisian piksel pada DPR tinggi.

Tiga modul baru berukuran **17.921 byte** mentah. Seluruh script entry dan CSS bertambah dari 857.651 menjadi **879.271 byte** mentah; angka ini tidak termasuk HTML, gambar katalog, dan kompresi HTTP. Semua path entry lokal dan tersedia; tidak ada dependency runtime baru. Tekstur dibuat di browser, bukan file gambar yang diunduh.

## Verifikasi

```sh
npm test
npm run check
RODA_QA_OUT=qa/visual-camera/mobile npm run qa:mobile
git diff --check
```

Harness screenshot/touch yang sudah ada diperluas, bukan diganti dependency atau bot baru. Clock terkontrol dipakai untuk snapshot layout/gesture; rental, pembayaran, migrasi, persistence, dan recovery tetap memakai waktu nyata. Sentuhan CDP/Playwright melewati hit-target DOM atau raycast canvas sungguhan, tanpa memanggil aksi gameplay langsung untuk membuat tes lolos. Fixture armada lengkap bukan klaim seluruh progres dimainkan manual.

- `tests/camera-controls.test.js`: tap/jitter, drag bolak-balik, pinch, double-tap, cancel/disabled/long press, target berpindah, dan seluruh kombinasi ekstrem pada lima ukuran.
- `tests/materials-3d.test.js`: determinisme, batas ukuran/memori/filtering, restore/dispose, batching prop, dan UV kaca setelah batching.
- `tests/game-contracts.test.js`: reset kamera tidak mengubah rental/bank dan terblokir saat jeda/context loss.
- `tests/mobile-qa.mjs`: gesture nyata, tombol reset, tap mobil/zona melalui canvas dan pelanggan melalui label, batas framing, resize/cancel, serta field ekonomi yang tidak berubah pada 320×690, 360×780, 390×740, 390×844, dan 430×932. Regresi bank, onboarding/Admin, kontrak, seluruh model, departure/return/wash, impor/migrasi/reload, safe area, dan recovery tetap dijalankan.

Runner menolak proses QA paralel pada checkout yang sama serta perubahan hash runtime/QA selama run. Output subset `RODA_QA_FOCUS=camera` bukan PASS suite lengkap.

### Perbaikan harness dari run pertama

Run penuh 2026-12-05 08:15:36–08:30:55 UTC berhenti setelah 11 skenario. Pelanggan dokumen awal dipakai ulang sesudah rental, pengembalian, inspeksi, dan cuci dengan clock nyata. Screenshot dokumen menunjukkan sisa kesabaran 7 detik; pelanggan kemudian kedaluwarsa dan panel tertutup sebelum tombol penolakan ditap. Ini tidak dijadikan PASS atau disembunyikan dengan timeout lebih panjang.

Uji dokumen sekarang membuka sesi awal terpisah dengan clock nyata. Assertion dokumen ditolak dan rating tidak turun tetap dipertahankan; assertion kas, jumlah pelanggan kedaluwarsa, dan penghapusan booking sesudah penolakan ditambahkan. Runtime, kesabaran pelanggan, timer rental, dan simulasi tidak diubah untuk memperbaiki tes. Run gagal beserta seluruh 128 capture diarsipkan di `/tmp/opencode/roda-visual-camera-failed-20261205T081536/`, terpisah dari bukti rilis. Suite lengkap dijalankan ulang dari awal, bukan hanya melewati langkah yang gagal.

## File implementasi

| File | Perubahan |
| --- | --- |
| `camera-controls.js` | Modul state/gesture terbatas, pemisahan selection, reset, pointer capture, dan cleanup. |
| `materials-3d.js` | Kit procedural deterministik, role material bersama, environment kecil, metrik, dan lifecycle. |
| `world-props.js` | Variasi prop rental dan tanaman yang dibatch per material. |
| `world-v3.js` | Integrasi kit/prop, pemisahan permukaan, lighting, envelope kamera, label yang menghindari kontrol, serta recovery/disposal. |
| `vehicles-3d.js` | Injeksi surface, UV kaca, interior sederhana, alur ban, dan batching wheel arches tanpa mengganti delapan desain. |
| `game.js`, `index.html`, `game.css` | Delegasi gesture/reset, tombol kecil, bantuan Indonesia, urutan modul lokal, dan koreksi teks kecil ke 12px. |
| `tests/camera-controls.test.js`, `tests/materials-3d.test.js`, `tests/game-contracts.test.js`, `tests/mobile-qa.mjs` | Unit/regresi input-material-ekonomi, sentuhan browser, hash sumber, dan diagnostics. |
| `package.json`, `README.md` | Syntax check untuk modul baru, petunjuk kontrol, struktur, dan output QA terpisah. |
| `qa/visual-camera/` | Baseline asli, bukti suite terbaru, dan laporan ini. Draft eksperimen/failure tidak menjadi bukti rilis. |

## Batas bukti

- Pengujian browser menggunakan headless Chromium dan software WebGL, bukan Safari/iOS/Android fisik. FPS emulasi tidak digunakan sebagai angka performa ponsel.
- Belum ada verifikasi deployment live untuk revisi material/kamera ini. Push yang berhasil pun tidak membuktikan Pages sudah melayani versi baru.
- `taste-skill` dan `tastemaker` diminta dibaca tetapi tool menolak akses (`permission.rejected`); iterasi memakai style lock proyek dan referensi V3 yang dapat dibaca. Tidak ada klaim scan tastemaker baru atau persetujuan visual user.
- Screenshot dan metrik tidak membuktikan rasa gesture pada perangkat nyata. Penilaian subjektif pemain tetap diperlukan, terutama pada 320px saat target label 44px menutup tubuh chibi.
