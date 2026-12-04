# Roda

Game tycoon rental mobil berbahasa Indonesia. Lot utama dirender dengan Canvas 2D, kontrol memakai tap, dan panel booking, armada, serta upgrade memakai HTML.

## Jalankan

Buka `index.html` di browser modern atau jalankan server statis:

```sh
python3 -m http.server 8080
```

Buka `http://localhost:8080`. Tidak perlu build, paket eksternal, API, font eksternal, atau koneksi internet.

## Cara main

1. Tap pelanggan di lot. Mobil yang cocok akan menyala, termasuk mobil kelas lebih tinggi.
2. Tap mobil bercahaya untuk mengirimnya. Kendaraan berangkat dari lot, kembali otomatis, lalu pendapatan dan rating diperbarui.
3. Tap zona cuci, BBM, atau bengkel di scene, atau tombol pintas di bawahnya. Pilih mobil yang akan ditangani.
4. Gunakan panel Booking, Armada, dan Upgrade di navigasi bawah untuk mengelola antrean, kondisi kendaraan, serta staf.

Mobil digambar langsung di Canvas dengan bentuk Brio, Calya/Sigra, Avanza, Innova, Fortuner/Pajero, dan sedan mewah tanpa logo. Body, kaca, ban, bayangan, plat B, debu, dan goresan ikut digambar. Karakter pelanggan dan kru rental juga dibuat dari Canvas.

## Aturan bisnis

- Modal awal Rp1.250.000, dua mobil, dan dua booking.
- Hari buka pukul 08.00 sampai 20.00 berjalan 120 detik aktif. Sewa 4, 6, dan 8 jam berjalan 16, 24, dan 32 detik nyata.
- Kas sewa diterima saat mobil kembali. Rating berubah menurut kebersihan, BBM, kondisi kendaraan, dan antrean kedaluwarsa.
- Mobil siap disewa pada kebersihan minimal 65%, BBM 35%, dan kondisi 55%.
- Perawatan memakai tarif dan timer yang sama seperti sebelumnya. Petugas cuci dan mekanik dapat bekerja otomatis setelah direkrut. BBM tetap manual.
- Pembelian upgrade menjaga cadangan Rp200.000. Maksimal 8 kendaraan.
- Target harian memberi bonus Rp125.000 saat tercapai. Tidak ada penalti jika target terlewat.
- Progres disimpan otomatis di `localStorage` dengan validasi simpanan sebelum dimuat. Game berhenti saat dijeda atau tab tidak aktif.

## Pemeriksaan

```sh
node --check app.js
node --test tests/domain.test.js
```

Test domain memeriksa kompatibilitas simpanan, pemilihan mobil, interaksi tap di Canvas, perjalanan pulang dan pemasukan, perawatan, upgrade, rating antrean, zona kerja, serta jalur gambar Canvas.
