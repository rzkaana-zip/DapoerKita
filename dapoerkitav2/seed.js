// Mengisi database DapoerKita v2 dengan akun demo (demo@dapoerkita.id / admin123)
// + 11 toko rumahan di area Cibatu, Cikarang Selatan, Kab. Bekasi yang memakai koleksi foto lokal di public/img/.
// Jalankan: node seed.js [lat] [lng]
require("dotenv").config();
const mysql = require("mysql2/promise"), bcrypt = require("bcryptjs");
const LAT = +(process.argv[2] || process.env.SEED_LAT || -6.3358);
const LNG = +(process.argv[3] || process.env.SEED_LNG || 107.1617);

const OPT_PEDAS = [
  { label: "Tingkat Kepedasan", type: "radio", required: true, choices: [{ name: "Tidak Pedas (Level 0)", price: 0 }, { name: "Pedas Sedang (Level 2)", price: 0 }, { name: "Pedas Nampol (Level 5)", price: 0 }] },
  { label: "Tambahan Topping", type: "check", required: false, choices: [{ name: "Ekstra Telur / Ceker", price: 4000 }, { name: "Ekstra Kerupuk / Pangsit", price: 3000 }, { name: "Nasi Putih Hangat", price: 5000 }] }
];
const OPT_AYAM = [
  { label: "Level Sambal", type: "radio", required: true, choices: [{ name: "Tidak Pedas (Pisah Sambal)", price: 0 }, { name: "Pedas Sedang", price: 0 }, { name: "Super Pedas", price: 0 }] },
  { label: "Tambahan Lauk", type: "check", required: false, choices: [{ name: "Tahu & Tempe Goreng", price: 4000 }, { name: "Ekstra Nasi Putih", price: 5000 }] }
];
const OPT_MINUMAN = [
  { label: "Takaran Gula", type: "radio", required: true, choices: [{ name: "Normal Sugar", price: 0 }, { name: "Less Sugar (Sedikit Gula)", price: 0 }, { name: "No Sugar (Tanpa Gula)", price: 0 }] },
  { label: "Takaran Es", type: "radio", required: true, choices: [{ name: "Normal Ice", price: 0 }, { name: "Less Ice", price: 0 }, { name: "Panas / Hangat", price: 0 }] }
];
const OPT_CEMILAN = [
  { label: "Saus & Bumbu", type: "radio", required: true, choices: [{ name: "Tidak Pedas (Mayones / Keju)", price: 0 }, { name: "Pedas Manis", price: 0 }, { name: "Chili Oil Super Pedas", price: 0 }] },
  { label: "Tambahan", type: "check", required: false, choices: [{ name: "Ekstra Saus Keju Lumer", price: 3000 }, { name: "Ekstra Chili Oil", price: 2000 }] }
];
const OPT_KUE = [
  { label: "Tingkat Manis", type: "radio", required: true, choices: [{ name: "Normal Sweet", price: 0 }, { name: "Less Sugar (Tidak Terlalu Manis)", price: 0 }] },
  { label: "Tambahan", type: "check", required: false, choices: [{ name: "Kartu Ucapan", price: 2000 }, { name: "Ekstra Saus Cokelat", price: 4000 }] }
];

const OPT_PADANG = [
  { label: "Pilihan Sambal", type: "radio", required: true, choices: [{ name: "Sambal Merah (Pedas)", price: 0 }, { name: "Sambal Hijau", price: 0 }, { name: "Tanpa Sambal", price: 0 }] },
  { label: "Tambahan Lauk", type: "check", required: false, choices: [{ name: "Telur Balado", price: 5000 }, { name: "Daun Singkong", price: 4000 }, { name: "Ekstra Nasi Putih", price: 5000 }] }
];
const OPT_SOTO = [
  { label: "Pelengkap", type: "radio", required: true, choices: [{ name: "Pakai Nasi", price: 0 }, { name: "Pakai Lontong", price: 1000 }, { name: "Tanpa Nasi", price: 0 }] },
  { label: "Tambahan", type: "check", required: false, choices: [{ name: "Telur Rebus", price: 4000 }, { name: "Kerupuk", price: 2000 }, { name: "Sambal Extra", price: 1000 }] }
];
const OPT_BUMBU = [
  { label: "Tingkat Pedas Bumbu", type: "radio", required: true, choices: [{ name: "Tidak Pedas", price: 0 }, { name: "Pedas Sedang", price: 0 }, { name: "Pedas Banget", price: 0 }] },
  { label: "Tambahan", type: "check", required: false, choices: [{ name: "Ekstra Bumbu / Cuko", price: 2000 }, { name: "Ekstra Kerupuk", price: 3000 }] }
];

const storesData = [
  {
    name: "Seblak Teh Neng Bandung",
    cat: "Makanan berat",
    desc: "Dapur rumahan spesialis seblak kuah kencur otentik khas Bandung, dibuat fresh setiap pesanan.",
    addr: "Jl. Kp. Bangkuang No. 8, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "seblak",
    dx: -0.8, dy: 0.6, radius: 3, fee: 4000, del: true, pick: true, wa: "081234560001",
    menu: [
      { name: "Seblak Ceker & Tulang Komplit", price: 17000, desc: "Kerupuk aci, ceker empuk, makaroni, siomay kering, kuah kencur medok", img: "seblak", opts: OPT_PEDAS, ok: true },
      { name: "Mie Pedas Level Gobyos", price: 16000, desc: "Mie kenyal pedas cabai rawit segar dengan taburan ayam cincang", img: "miepedas", opts: OPT_PEDAS, ok: true },
      { name: "Tteokbokki Saus Gochujang", price: 19000, desc: "Kue beras kenyal dengan saus pedas manis & telur rebus", img: "toppokki", opts: OPT_PEDAS, ok: true },
      { name: "Es Mocha Cokelat Pereda Pedas", price: 15000, desc: "Minuman dingin cokelat kopi lembut", img: "mochacoffee", opts: OPT_MINUMAN, ok: true }
    ]
  },
  {
    name: "Bakso & Mie Ayam Pak Harjo",
    cat: "Makanan berat",
    desc: "Bakso urat sapi asli dan mie ayam racikan rumahan tanpa pengawet dengan kuah kaldu gurih.",
    addr: "Jl. Raya Cibatu No. 24, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "bakso",
    dx: 0.4, dy: 0.2, radius: 4, fee: 5000, del: true, pick: true, wa: "081234560002",
    menu: [
      { name: "Bakso Urat Sapi Jumbo", price: 20000, desc: "Kuah kaldu sapi gurih 100% daging asli, mie kuning, bihun, tetelan", img: "bakso", opts: OPT_PEDAS, ok: true },
      { name: "Mie Ayam Pangsit Goreng", price: 16000, desc: "Mie kenyal buatan sendiri, topping ayam kecap melimpah & pangsit", img: "mieayam", opts: OPT_PEDAS, ok: true },
      { name: "Mie Pedas Kuah Kaldu", price: 17000, desc: "Mie pedas gurih dengan irisan bakso & sawi hijau", img: "miepedas", opts: OPT_PEDAS, ok: true },
      { name: "Iced Cafe Latte", price: 15000, desc: "Es kopi susu segar teman makan siang", img: "latte", opts: OPT_MINUMAN, ok: true }
    ]
  },
  {
    name: "Ayam Pedas & Geprek Bu Sari",
    cat: "Makanan berat",
    desc: "Aneka olahan ayam goreng, geprek, dan sate dengan sambal bawang ulek dadakan.",
    addr: "Jl. MH Thamrin Lippo Cikarang Blok B-5, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "ayampedas",
    dx: 1.1, dy: -0.7, radius: 4, fee: 5000, del: true, pick: true, wa: "081234560003",
    menu: [
      { name: "Paket Ayam Pedas Sambal Bawang", price: 19000, desc: "Ayam goreng bumbu pedas meresap + sambal bawang segar & lalapan", img: "ayampedas", opts: OPT_AYAM, ok: true },
      { name: "Sate Ayam Bumbu Kacang (10 Tusuk)", price: 25000, desc: "Daging ayam bakar empuk dengan bumbu kacang kental & lontong", img: "sate", opts: OPT_AYAM, ok: true },
      { name: "Shawarma Ayam Panggang", price: 22000, desc: "Daging ayam rempah panggang dengan saus bawang putih spesial", img: "shawarma", opts: OPT_CEMILAN, ok: true },
      { name: "Es Mocha Kopi Susu", price: 16000, desc: "Kopi susu cokelat segar", img: "mochacoffee", opts: OPT_MINUMAN, ok: true },
      { name: "Ayam Geprek Sambal Bawang", price: 18000, desc: "Ayam crispy digeprek dengan sambal bawang ulek, nasi putih hangat & lalapan", img: "ayamgeprek", opts: OPT_AYAM, ok: true },
      { name: "Ayam Bakar Utuh Bumbu Rempah", price: 85000, desc: "Satu ekor ayam bakar bumbu rempah untuk berbagi, lengkap dengan sambal & lalapan", img: "ayambakarutuh", opts: OPT_AYAM, ok: true }
    ]
  },
  {
    name: "Dimsum & Risol Mbak Lia",
    cat: "Camilan",
    desc: "Camilan gurih rumahan buatan harian: dimsum ayam udang, risol mayo, samosa, dan corndog.",
    addr: "Jl. H.M. Ogo No. 15, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "dimsum",
    dx: -0.5, dy: -0.6, radius: 3, fee: 4000, del: true, pick: true, wa: "081234560004",
    menu: [
      { name: "Dimsum Ayam Udang Kukus (Isi 4)", price: 18000, desc: "Full daging ayam & udang segar, disajikan hangat dengan saus", img: "dimsum", opts: OPT_CEMILAN, ok: true },
      { name: "Risol Mayo Smoked Beef (Isi 3)", price: 14000, desc: "Kulit renyah isi daging asap, telur rebus, dan mayones lumer", img: "risol", opts: OPT_CEMILAN, ok: true },
      { name: "Samosa Daging Kari (Isi 3)", price: 15000, desc: "Kulit renyah dengan isian daging & kentang berbumbu kari", img: "samosa", opts: OPT_CEMILAN, ok: true },
      { name: "Corndog Mozzarella Krispi", price: 16000, desc: "Keju mozzarella tarik berbalut tepung roti renyah", img: "corndog", opts: OPT_CEMILAN, ok: true },
      { name: "Dimsum Mentai Keju Panggang (Isi 3)", price: 22000, desc: "Dimsum ayam dengan saus mentai dan keju lumer, dipanggang sebentar", img: "dimsummentai", opts: OPT_CEMILAN, ok: true }
    ]
  },
  {
    name: "Kopi & Croissant Pak Dodi",
    cat: "Minuman",
    desc: "Kopi susu gula aren, espresso Arabika, dan pastry panggang hangat dari dapur rumahan.",
    addr: "Perumahan Meadow Green No. 11, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "latte",
    dx: 0.7, dy: 1.4, radius: 5, fee: 3000, del: true, pick: true, wa: "081234560005",
    menu: [
      { name: "Signature Iced Cafe Latte", price: 18000, desc: "Espresso 100% Arabika dengan susu segar pilihan", img: "latte", opts: OPT_MINUMAN, ok: true },
      { name: "Iced Mocha Whipped Cream", price: 21000, desc: "Perpaduan espresso, cokelat pekat, dan krim lembut", img: "mochacoffee", opts: OPT_MINUMAN, ok: true },
      { name: "Butter Almond Croissant", price: 17000, desc: "Pastry renyah berlapis mentega dengan taburan almond panggang", img: "croissant", opts: OPT_KUE, ok: true },
      { name: "Donat Bomboloni Krim", price: 16000, desc: "Donat empuk dengan isian krim vanila & cokelat lumer", img: "donatbom", opts: OPT_KUE, ok: true }
    ]
  },
  {
    name: "Kue & Brownies Ibu Ratna",
    cat: "Kue",
    desc: "Brownies fudgy, bolu cokelat, cookies, dan donat empuk buatan rumah dengan bahan premium.",
    addr: "Cluster Taman Simprug No. 3, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "brownies",
    dx: -1.8, dy: -0.5, radius: 4, fee: 5000, del: true, pick: true, wa: "081234560006",
    menu: [
      { name: "Fudgy Dark Choco Brownies", price: 32000, desc: "Brownies panggang shiny crust dengan cokelat batang premium & almond", img: "brownies", opts: OPT_KUE, ok: true },
      { name: "Dark Chocolate Ganache Cake", price: 35000, desc: "Bolu cokelat lembut berlapis krim ganache", img: "choccake", opts: OPT_KUE, ok: true },
      { name: "Soft Baked Choco Cookies (Isi 6)", price: 24000, desc: "Renyah di pinggir, lembut lumer di tengah dengan choco chunks", img: "cookies", opts: OPT_KUE, ok: true },
      { name: "Donat Kampung Gula Salju (Isi 6)", price: 18000, desc: "Empuk lembut tanpa pengawet, dibuat segar setiap pagi", img: "donat", opts: OPT_KUE, ok: true },
      { name: "Donat Bomboloni Lumer (Isi 3)", price: 20000, desc: "Isian krim cokelat & tiramisu melimpah", img: "donatbom", opts: OPT_KUE, ok: true }
    ]
  },
  {
    name: "Sate & Martabak Bang Udin",
    cat: "Makanan berat",
    desc: "Sate ayam bakar arang bumbu kacang kental serta martabak telur dan martabak manis hangat.",
    addr: "Jl. Orange County Boulevard No. 7, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "sate",
    dx: 1.9, dy: 1.4, radius: 5, fee: 6000, del: true, pick: true, wa: "081234560007",
    menu: [
      { name: "Sate Ayam Madura (10 Tusuk + Lontong)", price: 26000, desc: "Daging ayam fillet bakar arang dengan bumbu kacang kental & bawang merah", img: "sate", opts: OPT_PEDAS, ok: true },
      { name: "Martabak Telur Bebek Spesial", price: 30000, desc: "Isi daging sapi cincang berbumbu kari, daun bawang, acar timun cabai", img: "martabaktelur", opts: OPT_PEDAS, ok: true },
      { name: "Martabak Manis Cokelat Keju", price: 32000, desc: "Adonan bersarang lembut dengan mentega wisman, meses & keju", img: "martabakmanis", opts: OPT_KUE, ok: true }
    ]
  },
  {
    name: "Jajan Kekinian Kak Dewi",
    cat: "Camilan",
    desc: "Burger patty homemade, pizza rumahan, taco, dan hotdog porsi mengenyangkan.",
    addr: "Jl. Serang Cibatu KM 1, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "burger",
    dx: -1.9, dy: 1.8, radius: 4, fee: 5000, del: true, pick: true, wa: "081234560008",
    menu: [
      { name: "Double Beef Cheese Burger", price: 28000, desc: "Patty sapi 100% homemade, keju cheddar leleh, saus spesial", img: "burger", opts: OPT_CEMILAN, ok: true },
      { name: "Hotdog Sosis Sapi Jumbo", price: 20000, desc: "Roti lembut dengan sosis panggang, saus mustard & tomat", img: "hotdog", opts: OPT_CEMILAN, ok: true },
      { name: "Crispy Beef Tacos (Isi 2)", price: 22000, desc: "Kulit tortilla renyah isi daging cincang berbumbu, selada & saus salsa", img: "tacos", opts: OPT_CEMILAN, ok: true },
      { name: "Pizza Rumahan Meat Lovers", price: 32000, desc: "Roti empuk homemade dengan mozzarella melimpah, sosis & daging asap", img: "pizza", opts: OPT_CEMILAN, ok: true },
      { name: "Shawarma Daging Panggang", price: 23000, desc: "Tortilla panggang isi daging rempah & sayuran segar", img: "shawarma", opts: OPT_CEMILAN, ok: true }
    ]
  },
  {
    name: "Warung Padang Uni Rina",
    cat: "Makanan berat",
    desc: "Masakan Padang rumahan: rendang empuk, sambal merah, dan lauk pauk dimasak setiap pagi.",
    addr: "Jl. Raya Cibatu - Cikarang Selatan No. 31, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "nasipadang",
    dx: 0.9, dy: -1.2, radius: 4, fee: 5000, del: true, pick: true, wa: "081234560009",
    menu: [
      { name: "Nasi Padang Komplit", price: 28000, desc: "Nasi putih, rendang, telur balado, sayur singkong, dan sambal merah", img: "nasipadang", opts: OPT_PADANG, ok: true },
      { name: "Nasi Rames Lauk Pilihan", price: 22000, desc: "Nasi dengan ayam, perkedel, sayur, dan sambal untuk makan siang hemat", img: "nasirames", opts: OPT_PADANG, ok: true },
      { name: "Rendang Daging Sapi", price: 30000, desc: "Daging sapi dimasak pelan dengan santan dan rempah sampai bumbu meresap", img: "rendang", opts: OPT_PADANG, ok: true },
      { name: "Perkedel Kentang (Isi 4)", price: 12000, desc: "Perkedel kentang gurih dengan irisan daun bawang, digoreng hangat", img: "perkedel", opts: OPT_PADANG, ok: true }
    ]
  },
  {
    name: "Soto & Bubur Bu Tini",
    cat: "Makanan berat",
    desc: "Soto ayam kuah kuning, bubur ayam, dan kwetiau goreng untuk sarapan sampai makan malam.",
    addr: "Jl. Pahlawan No. 12, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "soto",
    dx: -1.2, dy: -1.3, radius: 3, fee: 4000, del: true, pick: true, wa: "081234560010",
    menu: [
      { name: "Soto Ayam Kuah Kuning", price: 18000, desc: "Suwiran ayam kampung, telur rebus, soun, dan kuah kuning rempah", img: "soto", opts: OPT_SOTO, ok: true },
      { name: "Bubur Ayam Komplit", price: 15000, desc: "Bubur lembut dengan suwiran ayam, telur, kerupuk, dan bawang goreng", img: "buburayam", opts: OPT_SOTO, ok: true },
      { name: "Kwetiau Goreng Seafood", price: 24000, desc: "Kwetiau wajan panas dengan udang, sawi, dan bumbu pedas gurih", img: "kwetiau", opts: OPT_PEDAS, ok: true },
      { name: "Bubur Sumsum Gula Merah", price: 10000, desc: "Bubur tepung beras lembut dengan siraman kuah gula merah", img: "bubursumsum", opts: OPT_KUE, ok: true }
    ]
  },
  {
    name: "Jajan Pasar & Rujak Mbah Yati",
    cat: "Camilan",
    desc: "Jajanan tradisional: klepon, pempek, ketoprak, rujak, dan es pisang ijo buatan sendiri.",
    addr: "Jl. Setu Cibatu No. 5, Cibatu, Cikarang Selatan, Kab. Bekasi",
    img: "klepon",
    dx: 1.4, dy: 0.2, radius: 3, fee: 4000, del: true, pick: true, wa: "081234560011",
    menu: [
      { name: "Klepon Gula Merah (Isi 8)", price: 12000, desc: "Bola ketan pandan isi gula merah, digulung kelapa parut segar", img: "klepon", opts: OPT_KUE, ok: true },
      { name: "Pempek Kapal Selam + Cuko", price: 20000, desc: "Pempek ikan isi telur dengan kuah cuko asam manis pedas", img: "pempek", opts: OPT_BUMBU, ok: true },
      { name: "Ketoprak Betawi", price: 17000, desc: "Lontong, tahu, bihun, tauge, dan bumbu kacang dengan kerupuk", img: "ketoprak", opts: OPT_BUMBU, ok: true },
      { name: "Rujak Buah Bumbu Kacang", price: 15000, desc: "Potongan buah segar dengan bumbu kacang gula merah yang pedas manis", img: "rujak", opts: OPT_BUMBU, ok: true },
      { name: "Es Pisang Ijo", price: 14000, desc: "Pisang berbalut adonan hijau, sirup merah, dan es serut", img: "espisangijo", opts: OPT_MINUMAN, ok: true }
    ]
  }
];

async function ensureColumn(db, table, col, def) {
  const [rows] = await db.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [col]);
  if (!rows.length) {
    await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${def}`);
  }
}

(async () => {
  const dbName = process.env.DB_NAME || "dapoerkitav2";
  const rootConn = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || ""
  });
  await rootConn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await rootConn.end();

  const db = await mysql.createConnection({
    host: process.env.DB_HOST || "localhost",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASS || "",
    database: dbName
  });

  await db.query(`CREATE TABLE IF NOT EXISTS users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    nomor_whatsapp VARCHAR(20) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS addresses (
    address_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    label VARCHAR(50),
    alamat_lengkap TEXT NOT NULL,
    latitude DECIMAL(10,7) NOT NULL,
    longitude DECIMAL(10,7) NOT NULL,
    is_primary BOOLEAN NOT NULL DEFAULT FALSE,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS categories (
    category_id INT AUTO_INCREMENT PRIMARY KEY,
    nama_kategori VARCHAR(50) NOT NULL UNIQUE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS stores (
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
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS products (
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
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS product_options (
    option_id INT AUTO_INCREMENT PRIMARY KEY,
    product_id INT NOT NULL,
    nama_grup VARCHAR(100) NOT NULL,
    tipe ENUM('radio','check') NOT NULL DEFAULT 'radio',
    wajib BOOLEAN NOT NULL DEFAULT FALSE,
    urutan INT NOT NULL DEFAULT 0,
    FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS product_option_values (
    value_id INT AUTO_INCREMENT PRIMARY KEY,
    option_id INT NOT NULL,
    nama_pilihan VARCHAR(120) NOT NULL,
    harga_tambahan INT NOT NULL DEFAULT 0,
    urutan INT NOT NULL DEFAULT 0,
    FOREIGN KEY (option_id) REFERENCES product_options(option_id) ON DELETE CASCADE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS orders (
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
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS order_items (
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
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS order_item_options (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_item_id INT NOT NULL,
    nama_grup VARCHAR(100) NOT NULL,
    nama_pilihan VARCHAR(120) NOT NULL,
    harga_tambahan INT NOT NULL DEFAULT 0,
    FOREIGN KEY (order_item_id) REFERENCES order_items(order_item_id) ON DELETE CASCADE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS order_status_history (
    history_id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    status VARCHAR(40) NOT NULL,
    changed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS reviews (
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
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS favorites (
    user_id INT NOT NULL,
    store_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, store_id),
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (store_id) REFERENCES stores(store_id) ON DELETE CASCADE
  )`);
  await db.query(`CREATE TABLE IF NOT EXISTS notifications (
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
  )`);

  try {
    await ensureColumn(db, "addresses", "is_primary", "BOOLEAN NOT NULL DEFAULT FALSE");
    await ensureColumn(db, "stores", "deskripsi", "TEXT NULL");
    await ensureColumn(db, "stores", "alamat", "VARCHAR(255) NULL");
    await ensureColumn(db, "stores", "jam_buka", "VARCHAR(5) NOT NULL DEFAULT '07:00'");
    await ensureColumn(db, "stores", "jam_tutup", "VARCHAR(5) NOT NULL DEFAULT '23:00'");
    await ensureColumn(db, "stores", "tutup_manual", "BOOLEAN NOT NULL DEFAULT FALSE");
    await ensureColumn(db, "products", "opsi_kustom", "JSON NULL");
    await ensureColumn(db, "orders", "alamat_pengantaran", "TEXT NULL");
    await ensureColumn(db, "orders", "buyer_lat", "DECIMAL(10,7) NULL");
    await ensureColumn(db, "orders", "buyer_lng", "DECIMAL(10,7) NULL");
    await ensureColumn(db, "orders", "jarak_km", "DECIMAL(6,2) NULL");
    await ensureColumn(db, "orders", "catatan_pesanan", "TEXT NULL");
    await ensureColumn(db, "order_items", "nama_produk_snapshot", "VARCHAR(120) NULL");
    await ensureColumn(db, "order_items", "foto_snapshot", "VARCHAR(500) NULL");
    await ensureColumn(db, "order_items", "catatan_item", "VARCHAR(255) NULL");
    await ensureColumn(db, "reviews", "balasan", "TEXT NULL");
    await ensureColumn(db, "reviews", "balasan_at", "DATETIME NULL");
    await db.query("ALTER TABLE stores MODIFY COLUMN foto VARCHAR(500) NULL");
    await db.query("ALTER TABLE products MODIFY COLUMN foto VARCHAR(500) NULL");
    await db.query("ALTER TABLE orders MODIFY COLUMN status_pesanan ENUM('Menunggu Konfirmasi','Diterima','Diproses','Dalam Pengantaran','Siap Diambil','Selesai','Ditolak','Dibatalkan') NOT NULL DEFAULT 'Menunggu Konfirmasi'");
  } catch (e) {}

  async function syncProductOptions(productId, opts) {
    if (!Array.isArray(opts) || !opts.length) return;
    const [[cnt]] = await db.query("SELECT COUNT(*) c FROM product_options WHERE product_id=?", [productId]);
    if (cnt.c > 0) return;
    for (let gi = 0; gi < opts.length; gi++) {
      const grp = opts[gi];
      const [r] = await db.query(
        "INSERT INTO product_options(product_id,nama_grup,tipe,wajib,urutan) VALUES(?,?,?,?,?)",
        [productId, grp.label, grp.type === "check" ? "check" : "radio", !!grp.required, gi]
      );
      const choices = Array.isArray(grp.choices) ? grp.choices : [];
      for (let ci = 0; ci < choices.length; ci++) {
        await db.query(
          "INSERT INTO product_option_values(option_id,nama_pilihan,harga_tambahan,urutan) VALUES(?,?,?,?)",
          [r.insertId, choices[ci].name, Math.max(0, +choices[ci].price || 0), ci]
        );
      }
    }
  }

  const defaultPassHash = await bcrypt.hash("admin123", 10);

  const demoEmail = "demo@dapoerkita.id";
  let [[demoUser]] = await db.query("SELECT user_id, password_hash FROM users WHERE email=?", [demoEmail]);
  if (!demoUser) {
    const [r] = await db.query(
      "INSERT INTO users(nama,email,nomor_whatsapp,password_hash) VALUES(?,?,?,?)",
      ["Pengguna Demo DapoerKita", demoEmail, "081234567890", defaultPassHash]
    );
    demoUser = { user_id: r.insertId };
  } else if (await bcrypt.compare("demo1234", demoUser.password_hash)) {
    await db.query("UPDATE users SET password_hash=? WHERE user_id=?", [defaultPassHash, demoUser.user_id]);
  }

  const [[demoAddr]] = await db.query("SELECT address_id FROM addresses WHERE user_id=? LIMIT 1", [demoUser.user_id]);
  if (!demoAddr) {
    await db.query(
      "INSERT INTO addresses(user_id,label,alamat_lengkap,latitude,longitude,is_primary) VALUES(?,?,?,?,?,?)",
      [demoUser.user_id, "Rumah", "Jl. Raya Cibatu, Cikarang Selatan, Kab. Bekasi", LAT, LNG, true]
    );
  }

  for (let idx = 0; idx < storesData.length; idx++) {
    const s = storesData[idx];
    const ownerEmail = `mitra${idx + 1}@dapoerkita.id`;
    let [[owner]] = await db.query("SELECT user_id, password_hash FROM users WHERE email=?", [ownerEmail]);
    if (!owner) {
      const [r] = await db.query(
        "INSERT INTO users(nama,email,nomor_whatsapp,password_hash) VALUES(?,?,?,?)",
        ["Pemilik " + s.name, ownerEmail, s.wa, defaultPassHash]
      );
      owner = { user_id: r.insertId };
    } else if (await bcrypt.compare("demo1234", owner.password_hash)) {
      await db.query("UPDATE users SET password_hash=? WHERE user_id=?", [defaultPassHash, owner.user_id]);
    }

    const lat = LAT + s.dy / 111;
    const lng = LNG + s.dx / (111 * Math.cos(LAT * Math.PI / 180));
    let [[c]] = await db.query("SELECT category_id FROM categories WHERE nama_kategori=?", [s.cat]);
    if (!c) {
      const [r] = await db.query("INSERT INTO categories(nama_kategori) VALUES(?)", [s.cat]);
      c = { category_id: r.insertId };
    }

    const [[exStore]] = await db.query("SELECT store_id, deskripsi, alamat FROM stores WHERE user_id=?", [owner.user_id]);
    if (exStore) {
      await db.query(
        "UPDATE stores SET foto=?, latitude=?, longitude=?, delivery_radius_km=?, delivery_fee=?, deskripsi=COALESCE(NULLIF(deskripsi,''), ?), alamat=COALESCE(NULLIF(alamat,''), ?) WHERE store_id=?",
        [s.img, lat, lng, s.radius, s.fee, s.desc, s.addr, exStore.store_id]
      );
      for (const m of s.menu) {
        const [[exProd]] = await db.query("SELECT product_id FROM products WHERE store_id=? AND nama_produk=?", [exStore.store_id, m.name]);
        if (exProd) {
          await db.query("UPDATE products SET foto=?, opsi_kustom=? WHERE product_id=?", [m.img, JSON.stringify(m.opts), exProd.product_id]);
          await syncProductOptions(exProd.product_id, m.opts);
        } else {
          const [pr] = await db.query(
            "INSERT INTO products(store_id,category_id,nama_produk,deskripsi,harga,foto,opsi_kustom,ketersediaan) VALUES(?,?,?,?,?,?,?,?)",
            [exStore.store_id, c.category_id, m.name, m.desc, m.price, m.img, JSON.stringify(m.opts), m.ok]
          );
          await syncProductOptions(pr.insertId, m.opts);
        }
      }
      const [[revCnt]] = await db.query("SELECT COUNT(*) cnt FROM reviews WHERE store_id=?", [exStore.store_id]);
      if (!revCnt.cnt) {
        await db.query(
          "INSERT INTO reviews(store_id,user_id,rating,komentar) VALUES(?,?,?,?)",
          [exStore.store_id, demoUser.user_id, 5, "Masakannya hangat, bumbunya terasa rumahan banget dan pengantaran di area Cibatu cepat!"]
        );
      }
      continue;
    }

    const [sr] = await db.query(
      "INSERT INTO stores(user_id,nama_toko,kategori,deskripsi,alamat,foto,nomor_whatsapp,latitude,longitude,delivery_available,pickup_available,delivery_radius_km,delivery_fee,jam_buka,jam_tutup,tutup_manual) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      [owner.user_id, s.name, s.cat, s.desc, s.addr, s.img, s.wa, lat, lng, s.del, s.pick, s.radius, s.fee, "07:00", "23:00", false]
    );

    for (const m of s.menu) {
      const [pr] = await db.query(
        "INSERT INTO products(store_id,category_id,nama_produk,deskripsi,harga,foto,opsi_kustom,ketersediaan) VALUES(?,?,?,?,?,?,?,?)",
        [sr.insertId, c.category_id, m.name, m.desc, m.price, m.img, JSON.stringify(m.opts), m.ok]
      );
      await syncProductOptions(pr.insertId, m.opts);
    }

    await db.query(
      "INSERT INTO reviews(store_id,user_id,rating,komentar) VALUES(?,?,?,?)",
      [sr.insertId, demoUser.user_id, 5, "Masakannya hangat, bumbunya terasa rumahan banget dan pengantaran di area Cibatu cepat!"]
    );
  }

  console.log("Selesai! 11 toko area Cibatu, Cikarang Selatan, Kab. Bekasi + ulasan awal berhasil diisi.");
  console.log("Login Demo: demo@dapoerkita.id / admin123");
  await db.end();
})();
