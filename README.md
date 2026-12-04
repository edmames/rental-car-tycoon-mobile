# Roda

Game tycoon rental mobil berbahasa Indonesia dengan tampilan operasional SaaS. Dirancang untuk ponsel portrait dan dimainkan dengan tap, tanpa WASD, drag, atau kontrol mengemudi.

## Menjalankan

Buka `index.html` langsung di browser modern, atau jalankan server statis dari folder ini:

```sh
python3 -m http.server 8080
```

Buka `http://localhost:8080` di browser. Untuk ponsel di jaringan yang sama, gunakan alamat IP komputer dan port 8080. Tidak ada build, instalasi paket, API, font eksternal, atau koneksi internet yang dibutuhkan setelah file tersedia.

Gunakan alamat yang sama setiap kali bermain. Simpanan `file://`, localhost, port lain, dan alamat IP berbeda tidak selalu berbagi penyimpanan browser.

## Cara bermain

1. Mulai dengan kas **Rp1.250.000**, satu mobil kota, satu MPV, dan dua booking.
2. Di **Booking**, tap **Terima booking**. Game memilih mobil siap dengan kelas sesuai atau lebih tinggi. Harga tetap sesuai penawaran pelanggan.
3. Mobil berangkat otomatis. Sewa 4, 6, atau 8 jam berlangsung 16, 24, atau 32 detik nyata. Pendapatan baru masuk saat mobil kembali.
4. Di **Armada**, tap **Cuci**, **Isi BBM**, atau **Servis**. Masing-masing memiliki biaya dan waktu pengerjaan. Mobil tidak dapat disewa atau dirawat bersamaan. Kas tidak bisa digunakan melebihi saldo.
5. Mobil siap disewa bila kebersihan minimal **65%**, BBM **35%**, dan kondisi **55%**. Tombol perawatan hangat menandai nilai di bawah batas. Perawatan opsional juga tersedia sebelum nilai mencapai batas.
6. Di **Upgrade**, beli mobil hingga kapasitas **8 mobil**, pasang iklan, atau rekrut petugas. Pembelian selalu menyisakan **Rp200.000** sebagai cadangan perawatan. Semua harga kendaraan adalah simulasi game, bukan harga pasar.

### Rating dan antrean

- Mobil berangkat dengan bersih minimal 85%, BBM 60%, dan kondisi 75%: rating **+0,04** setelah kembali. Jika tidak, rating **-0,03**. Tarif tetap dibayar penuh.
- Booking kedaluwarsa: rating **-0,05**. Tombol silang melewati booking tanpa penalti rating.
- Rating dibatasi 1 sampai 5. Maksimal empat booking menunggu. Booking hanya meminta kelas mobil yang dimiliki pemain.

### Tim dan pemasaran

- **Iklan lokal** mengurangi jeda kedatangan 2,5 detik per level, sampai batas jeda minimum.
- **Petugas cuci** otomatis mencuci satu mobil pada satu waktu ketika kebersihan di bawah 65%, dengan biaya Rp18.000.
- **Mekanik siaga** otomatis menservis satu mobil pada satu waktu ketika kondisi di bawah 55%, dengan biaya Rp85.000.
- Naik level mempercepat pekerjaan petugas. Masing-masing upgrade maksimal level 3. Tim tetap membutuhkan kas; tidak ada gaji harian. **Isi BBM selalu manual.**

### Hari dan arus kas

- Satu hari buka pukul 08.00 sampai 20.00 berlangsung **120 detik aktif**.
- Target hari pertama Rp900.000, naik Rp125.000 per hari, maksimal Rp4.000.000. Target hanya menghitung pendapatan sewa.
- Mencapai target memberi bonus Rp125.000. Tidak ada denda bila target tidak tercapai.
- Rekap akhir hari menampilkan omzet, biaya termasuk upgrade, rating, dan selisih kas. Tap **Buka hari berikutnya** untuk melanjutkan. Sewa, perawatan, dan antrean yang belum selesai dibawa ke hari berikutnya.
- **Catatan kas** menampilkan pemasukan, pengeluaran, selisih harian, dan enam transaksi terakhir. Modal awal tercatat terpisah dari pemasukan harian. Simpanan menyimpan maksimal 40 transaksi.

## Jeda dan penyimpanan

Tombol jeda, menu, cara main, dan rekap harian menghentikan simulasi. Simulasi juga berhenti saat tab browser tersembunyi atau layar ponsel terkunci. Tidak ada pendapatan, pelanggan hilang, atau progres offline. Perangkat lambat tidak dipaksa mengejar waktu yang terlewat.

`localStorage` menggunakan kunci `roda-rental-save-v1`. Progres disimpan setiap empat detik aktif, pada transaksi penting, saat membuka menu, dan ketika halaman ditinggalkan. Posisi timer, antrean, kas, rating, mobil, upgrade, dan rekap tertunda ikut disimpan. Simpanan divalidasi sebelum dimuat. Simpanan rusak atau versi yang tidak cocok memulai game baru dengan pemberitahuan.

Jika penyimpanan diblokir atau penuh, game tetap berjalan dalam memori dan menampilkan peringatan. Progres tersebut tidak bertahan setelah halaman ditutup. Mode privat dapat menghapus penyimpanan saat sesi berakhir. Untuk mengulang game, buka menu lalu **Mulai ulang permainan** dan konfirmasikan. Reset hanya menimpa simpanan Roda, bukan penyimpanan aplikasi lain.

## Berkas

| Berkas | Isi |
| --- | --- |
| `index.html` | Struktur aplikasi, panel, ikon SVG lokal, navigasi, dan dialog |
| `styles.css` | Layout portrait maksimal 460 px, warna solid hangat, safe area, tombol besar, reduced motion |
| `app.js` | Simulasi, booking, perawatan, upgrade, arus kas, validasi dan penyimpanan |
| `README.md` | Petunjuk menjalankan dan aturan game |

Stack hanya HTML, CSS, dan JavaScript murni. SVG kendaraan digambar lokal. Browser modern dengan dukungan `dialog` dan `localStorage` direkomendasikan. Pada desktop, layout tetap selebar ponsel, bukan dashboard desktop.

## Pemeriksaan sintaks

```sh
node --check app.js
```
