# DapoerKita v2 — Rasa Rumahan, Dekat di Tangan.

Aplikasi pemesanan makanan & minuman rumahan berbasis web responsif (Desktop & Mobile) untuk area **Cibatu, Cikarang Selatan, Kabupaten Bekasi**.

## Fitur Utama v2
1. **Lokasi Pusat Cibatu, Cikarang Selatan, Kab. Bekasi**:
   - Titik awal GPS dan seluruh 8 dapur UMKM hasil seed tersebar realistis di wilayah Cibatu / Cikarang Selatan (radius maks ~3 km dari titik pusat `-6.3358, 107.1617`).
   - Tersedia integrasi GPS High-Accuracy, reverse-geocoding alamat, dan peta **Google Maps** otomatis (iframe embed interaktif + tombol **Buka Rute Google Maps**) pada pesanan **Ambil Sendiri (Pickup)**.
2. **Sistem Ulasan Berbasis Pesanan Selesai**:
   - Pembeli hanya dapat memberikan ulasan (bintang 1–5 & komentar) dari pesanan yang sudah berstatus **Selesai**, maksimal satu kali per pesanan.
   - Modal ulasan otomatis muncul sekali per pesanan saat pesanan berstatus **Selesai** dibuka/diterima, dan tombol **⭐ Beri Ulasan** tersedia pada kartu pesanan terkait.
   - Halaman toko hanya menampilkan daftar **Ulasan Pembeli** beserta rating rata-rata terbaru.
3. **Balasan Penjual atas Ulasan**:
   - Di tab **Dapur Saya**, penjual dapat melihat semua ulasan pembeli dan mengirim atau mengedit balasan (maksimal 600 karakter).
   - Balasan tampil di bawah ulasan terkait pada halaman toko dengan label **Balasan penjual**.
4. **Dapur Favorit, Jam Operasional & Notifikasi Pesanan**:
   - **Favorit (❤️)**: Tandai dapur favorit pada kartu atau header toko; dapur favorit tampil otomatis di bagian paling atas Beranda.
   - **Jam Buka/Tutup Toko**: Penjual dapat mengatur jam buka, jam tutup, serta toggle tutup sementara manual. Pemesanan dinonaktifkan saat dapur **● TUTUP**.
   - **Notifikasi Pesanan Masuk**: Menu **Dapur Saya** menampilkan badge angka merah untuk pesanan baru (`Menunggu Konfirmasi`) disertai bunyi notifikasi saat polling mendeteksi pesanan baru.
5. **Laporan Penjualan, Kustomisasi Menu & Profil**:
   - Tab **Dapur Saya** menampilkan omzet dari pesanan Selesai, jumlah transaksi selesai, dan menu terlaris.
   - Kustomisasi varian/topping & catatan per item.
   - Tab **Profil** menyediakan edit data diri/alamat GPS dan form **Ganti Kata Sandi** (validasi sandi lama).

## Cara Menjalankan
1. Import `schema.sql` ke MySQL (`dapoerkitav2`) atau sesuaikan `DB_NAME` di `.env`.
2. Pastikan file `.env` sudah dikonfigurasi dengan pengaturan database dan `JWT_SECRET`.
3. Jalankan:
   ```bash
   npm install
   node seed.js
   npm start
   ```
4. Buka `http://localhost:3000` dan masuk dengan akun demo:
   - **Email:** `demo@dapoerkita.id` (atau akun mitra `mitra1@dapoerkita.id` s.d. `mitra8@dapoerkita.id`)
   - **Password:** `admin123`
