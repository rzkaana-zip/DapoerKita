-- Skema database DapoerKita v2 (MySQL 8 / MariaDB)
-- Jalankan: mysql -u root -p < schema.sql

CREATE DATABASE IF NOT EXISTS dapoerkitav2 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE dapoerkitav2;

CREATE TABLE IF NOT EXISTS users (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  nama VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  nomor_whatsapp VARCHAR(20) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS addresses (
  address_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  label VARCHAR(50),
  alamat_lengkap TEXT NOT NULL,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS categories (
  category_id INT AUTO_INCREMENT PRIMARY KEY,
  nama_kategori VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS stores (
  store_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  nama_toko VARCHAR(120) NOT NULL,
  kategori VARCHAR(50) NOT NULL DEFAULT 'Makanan berat',
  deskripsi TEXT NULL,
  alamat VARCHAR(255) NULL,
  foto VARCHAR(500),
  nomor_whatsapp VARCHAR(20) NOT NULL,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  delivery_available BOOLEAN NOT NULL DEFAULT TRUE,
  pickup_available BOOLEAN NOT NULL DEFAULT TRUE,
  delivery_radius_km DECIMAL(5,2) NOT NULL DEFAULT 2.00,
  delivery_fee INT NOT NULL DEFAULT 5000,
  jam_buka VARCHAR(5) NOT NULL DEFAULT '07:00',
  jam_tutup VARCHAR(5) NOT NULL DEFAULT '23:00',
  tutup_manual BOOLEAN NOT NULL DEFAULT FALSE,
  status_toko ENUM('aktif','tutup') NOT NULL DEFAULT 'aktif',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS products (
  product_id INT AUTO_INCREMENT PRIMARY KEY,
  store_id INT NOT NULL,
  category_id INT,
  nama_produk VARCHAR(120) NOT NULL,
  deskripsi TEXT,
  harga INT NOT NULL,
  foto VARCHAR(500),
  opsi_kustom JSON,
  ketersediaan BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY (store_id) REFERENCES stores(store_id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES categories(category_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS product_options (
  option_id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  nama_grup VARCHAR(100) NOT NULL,
  tipe ENUM('radio','check') NOT NULL DEFAULT 'radio',
  wajib BOOLEAN NOT NULL DEFAULT FALSE,
  urutan INT NOT NULL DEFAULT 0,
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS product_option_values (
  value_id INT AUTO_INCREMENT PRIMARY KEY,
  option_id INT NOT NULL,
  nama_pilihan VARCHAR(120) NOT NULL,
  harga_tambahan INT NOT NULL DEFAULT 0,
  urutan INT NOT NULL DEFAULT 0,
  FOREIGN KEY (option_id) REFERENCES product_options(option_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  order_id INT AUTO_INCREMENT PRIMARY KEY,
  buyer_id INT NOT NULL,
  store_id INT NOT NULL,
  address_id INT,
  alamat_pengantaran TEXT NULL,
  buyer_lat DECIMAL(10,7) NULL,
  buyer_lng DECIMAL(10,7) NULL,
  jarak_km DECIMAL(6,2) NULL,
  metode_pemenuhan ENUM('delivery','pickup') NOT NULL,
  metode_pembayaran ENUM('Tunai/COD','QRIS','Transfer') NOT NULL,
  status_pembayaran ENUM('belum dibayar','sudah dibayar') NOT NULL DEFAULT 'belum dibayar',
  status_pesanan ENUM('Menunggu Konfirmasi','Diterima','Diproses','Dalam Pengantaran','Siap Diambil','Selesai','Ditolak','Dibatalkan') NOT NULL DEFAULT 'Menunggu Konfirmasi',
  ongkir INT NOT NULL DEFAULT 0,
  total_harga INT NOT NULL,
  catatan_pesanan TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (buyer_id) REFERENCES users(user_id),
  FOREIGN KEY (store_id) REFERENCES stores(store_id),
  FOREIGN KEY (address_id) REFERENCES addresses(address_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS order_items (
  order_item_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NULL,
  nama_produk_snapshot VARCHAR(120) NULL,
  foto_snapshot VARCHAR(500) NULL,
  jumlah INT NOT NULL,
  harga_saat_pesan INT NOT NULL,
  catatan_item VARCHAR(255),
  subtotal INT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS order_item_options (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_item_id INT NOT NULL,
  nama_grup VARCHAR(100) NOT NULL,
  nama_pilihan VARCHAR(120) NOT NULL,
  harga_tambahan INT NOT NULL DEFAULT 0,
  FOREIGN KEY (order_item_id) REFERENCES order_items(order_item_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS order_status_history (
  history_id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  status VARCHAR(40) NOT NULL,
  changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reviews (
  review_id INT AUTO_INCREMENT PRIMARY KEY,
  store_id INT NOT NULL,
  user_id INT NOT NULL,
  order_id INT NULL,
  rating TINYINT NOT NULL,
  komentar TEXT NOT NULL,
  balasan TEXT NULL,
  balasan_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (store_id) REFERENCES stores(store_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INT NOT NULL,
  store_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, store_id),
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (store_id) REFERENCES stores(store_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS notifications (
  notification_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  order_id INT NULL,
  judul VARCHAR(120) NOT NULL,
  pesan TEXT NOT NULL,
  tipe VARCHAR(30) NOT NULL DEFAULT 'order',
  dibaca BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
  FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
);
