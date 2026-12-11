require("dotenv").config();
const express = require("express"), mysql = require("mysql2/promise"), bcrypt = require("bcryptjs"), jwt = require("jsonwebtoken"), path = require("path"), fs = require("fs");
const app = express();
app.use(express.json({ limit: "10mb" }));

const UPLOAD_DIR = path.join(__dirname, "public", "img", "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASS || "",
  database: process.env.DB_NAME || "dapoerkitav2",
  decimalNumbers: true
});

const SECRET = process.env.JWT_SECRET || "ganti-ini-di-env";
const FLOW = m => ["Menunggu Konfirmasi", "Diterima", "Diproses", m === "delivery" ? "Dalam Pengantaran" : "Siap Diambil", "Selesai"];
const fail = (status, message) => Object.assign(new Error(message), { status });
const wrap = f => (q, s) => f(q, s).catch(e => {
  if (!e.status) console.error(e);
  s.status(e.status || 500).json({ error: e.status ? e.message : "Terjadi kesalahan di server" });
});
const auth = (q, s, n) => {
  try {
    q.uid = jwt.verify((q.headers.authorization || "").replace("Bearer ", ""), SECRET).uid;
    n();
  } catch {
    s.status(401).json({ error: "Sesi habis, silakan masuk lagi" });
  }
};
const sign = u => ({
  token: jwt.sign({ uid: u.user_id }, SECRET, { expiresIn: "7d" }),
  user: { name: u.nama, email: u.email, wa: u.nomor_whatsapp }
});
const rad = x => x * Math.PI / 180;
const hav = (a, b) => {
  const q = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(q));
};

function saveUploadedImage(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const m = dataUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i);
  if (!m) return null;
  const ext = m[1].toLowerCase() === "jpeg" ? "jpg" : m[1].toLowerCase();
  const fname = "up_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7) + "." + ext;
  fs.writeFileSync(path.join(UPLOAD_DIR, fname), Buffer.from(m[2], "base64"));
  return "uploads/" + fname;
}

function getJakartaHHMM() {
  return new Date().toLocaleTimeString("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false
  });
}

function isStoreOpen(st) {
  if (!st || st.status_toko !== "aktif") return false;
  if (st.tutup_manual) return false;
  const open = st.jam_buka || "07:00";
  const close = st.jam_tutup || "23:00";
  if (open === close) return false;
  const now = getJakartaHHMM();
  if (open < close) return now >= open && now < close;
  return now >= open || now < close;
}

const isValidHHMM = v => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v.trim());

async function ensureColumn(table, col, def) {
  const [rows] = await db.query(`SHOW COLUMNS FROM \`${table}\` LIKE ?`, [col]);
  if (!rows.length) {
    await db.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${col}\` ${def}`);
  }
}

async function createNotif(conn, userId, orderId, judul, pesan, tipe = "order") {
  try {
    await (conn || db).query(
      "INSERT INTO notifications(user_id,order_id,judul,pesan,tipe) VALUES(?,?,?,?,?)",
      [userId, orderId || null, judul.slice(0, 120), pesan, tipe]
    );
  } catch (e) {}
}

function normalizeOptsInput(opts) {
  if (!Array.isArray(opts)) return [];
  const out = [];
  for (const grp of opts) {
    const label = String((grp && grp.label) || "").trim().slice(0, 100);
    if (!label) continue;
    const type = grp.type === "check" ? "check" : "radio";
    const required = !!grp.required;
    const choices = Array.isArray(grp.choices)
      ? grp.choices
          .map(ch => ({
            name: String((ch && ch.name) || "").trim().slice(0, 120),
            price: Math.max(0, Math.floor(+(ch && ch.price) || 0))
          }))
          .filter(ch => ch.name)
      : [];
    if (choices.length) out.push({ label, type, required, choices });
  }
  return out;
}

async function syncProductOptionsToTables(conn, productId, opts) {
  await conn.query("DELETE FROM product_options WHERE product_id=?", [productId]);
  for (let gi = 0; gi < opts.length; gi++) {
    const grp = opts[gi];
    const [r] = await conn.query(
      "INSERT INTO product_options(product_id,nama_grup,tipe,wajib,urutan) VALUES(?,?,?,?,?)",
      [productId, grp.label, grp.type, !!grp.required, gi]
    );
    for (let ci = 0; ci < grp.choices.length; ci++) {
      const ch = grp.choices[ci];
      await conn.query(
        "INSERT INTO product_option_values(option_id,nama_pilihan,harga_tambahan,urutan) VALUES(?,?,?,?)",
        [r.insertId, ch.name, ch.price, ci]
      );
    }
  }
}

const ready = (async () => {
  try {
    await ensureColumn("addresses", "is_primary", "BOOLEAN NOT NULL DEFAULT FALSE");
    await ensureColumn("stores", "deskripsi", "TEXT NULL");
    await ensureColumn("stores", "alamat", "VARCHAR(255) NULL");
    await ensureColumn("stores", "jam_buka", "VARCHAR(5) NOT NULL DEFAULT '07:00'");
    await ensureColumn("stores", "jam_tutup", "VARCHAR(5) NOT NULL DEFAULT '23:00'");
    await ensureColumn("stores", "tutup_manual", "BOOLEAN NOT NULL DEFAULT FALSE");
    await ensureColumn("products", "opsi_kustom", "JSON NULL");
    await ensureColumn("orders", "alamat_pengantaran", "TEXT NULL");
    await ensureColumn("orders", "buyer_lat", "DECIMAL(10,7) NULL");
    await ensureColumn("orders", "buyer_lng", "DECIMAL(10,7) NULL");
    await ensureColumn("orders", "jarak_km", "DECIMAL(6,2) NULL");
    await ensureColumn("orders", "catatan_pesanan", "TEXT NULL");
    await ensureColumn("order_items", "nama_produk_snapshot", "VARCHAR(120) NULL");
    await ensureColumn("order_items", "foto_snapshot", "VARCHAR(500) NULL");
    await ensureColumn("order_items", "catatan_item", "VARCHAR(255) NULL");
    await db.query("ALTER TABLE stores MODIFY COLUMN foto VARCHAR(500) NULL");
    await db.query("ALTER TABLE products MODIFY COLUMN foto VARCHAR(500) NULL");
    await db.query("ALTER TABLE orders MODIFY COLUMN status_pesanan ENUM('Menunggu Konfirmasi','Diterima','Diproses','Dalam Pengantaran','Siap Diambil','Selesai','Ditolak','Dibatalkan') NOT NULL DEFAULT 'Menunggu Konfirmasi'");

    // Pastikan order_items.product_id nullable & ON DELETE SET NULL agar hapus menu tidak merusak riwayat
    try {
      const [fks] = await db.query(
        `SELECT rc.CONSTRAINT_NAME, rc.DELETE_RULE
         FROM information_schema.REFERENTIAL_CONSTRAINTS rc
         JOIN information_schema.KEY_COLUMN_USAGE kcu
           ON rc.CONSTRAINT_SCHEMA=kcu.CONSTRAINT_SCHEMA AND rc.CONSTRAINT_NAME=kcu.CONSTRAINT_NAME
         WHERE rc.CONSTRAINT_SCHEMA=DATABASE() AND kcu.TABLE_NAME='order_items' AND kcu.COLUMN_NAME='product_id'`
      );
      for (const fk of fks) {
        if (fk.DELETE_RULE !== "SET NULL") {
          await db.query(`ALTER TABLE order_items DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME}\``);
          await db.query("ALTER TABLE order_items MODIFY COLUMN product_id INT NULL");
          await db.query("ALTER TABLE order_items ADD CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE SET NULL");
        }
      }
    } catch (e) {}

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
    await db.query(`CREATE TABLE IF NOT EXISTS order_item_options (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_item_id INT NOT NULL,
      nama_grup VARCHAR(100) NOT NULL,
      nama_pilihan VARCHAR(120) NOT NULL,
      harga_tambahan INT NOT NULL DEFAULT 0,
      FOREIGN KEY (order_item_id) REFERENCES order_items(order_item_id) ON DELETE CASCADE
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
    await ensureColumn("reviews", "balasan", "TEXT NULL");
    await ensureColumn("reviews", "balasan_at", "DATETIME NULL");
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

    // Pastikan kategori dasar tersedia
    for (const catName of ["Makanan berat", "Camilan", "Minuman", "Kue"]) {
      await db.query("INSERT IGNORE INTO categories(nama_kategori) VALUES(?)", [catName]);
    }
  } catch (e) {
    console.error("Schema migration error:", e.message);
  }
})();

app.use("/api", (q, s, n) => ready.then(() => n(), n));

// === AUTH ===
app.post("/api/auth/register", wrap(async (q, s) => {
  const { name, email, wa, password } = q.body || {};
  if (!name || !email || !wa || !password || password.length < 6) throw fail(400, "Lengkapi semua kolom. Kata sandi minimal 6 karakter.");
  if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, "Format email belum benar.");
  const [[ex]] = await db.query("SELECT user_id FROM users WHERE email=?", [email.toLowerCase()]);
  if (ex) throw fail(409, "Email ini sudah terdaftar. Silakan masuk.");
  const [r] = await db.query("INSERT INTO users(nama,email,nomor_whatsapp,password_hash) VALUES(?,?,?,?)", [name.trim(), email.toLowerCase(), wa.trim(), await bcrypt.hash(password, 10)]);
  s.json(sign({ user_id: r.insertId, nama: name.trim(), email: email.toLowerCase(), nomor_whatsapp: wa.trim() }));
}));

app.post("/api/auth/login", wrap(async (q, s) => {
  const [[u]] = await db.query("SELECT * FROM users WHERE email=?", [String((q.body || {}).email || "").toLowerCase()]);
  if (!u || !(await bcrypt.compare(String(q.body.password || ""), u.password_hash))) throw fail(401, "Email atau kata sandi salah.");
  s.json(sign(u));
}));

// === PROFILE & MULTI-ADDRESS ===
async function getUserAddresses(uid) {
  const [rows] = await db.query("SELECT address_id id, label, alamat_lengkap address, latitude lat, longitude lng, is_primary isPrimary FROM addresses WHERE user_id=? ORDER BY is_primary DESC, address_id DESC", [uid]);
  return rows.map(r => ({ ...r, isPrimary: !!r.isPrimary }));
}

app.get("/api/me", auth, wrap(async (q, s) => {
  const [[u]] = await db.query("SELECT * FROM users WHERE user_id=?", [q.uid]);
  if (!u) throw fail(401, "Akun tidak ditemukan");
  const addresses = await getUserAddresses(q.uid);
  const primary = addresses.find(a => a.isPrimary) || addresses[0] || null;
  s.json({
    user: {
      ...sign(u).user,
      address: primary ? primary.address : "",
      lat: primary ? primary.lat : null,
      lng: primary ? primary.lng : null
    },
    addresses
  });
}));

app.put("/api/me", auth, wrap(async (q, s) => {
  const { name, wa, address, lat, lng } = q.body || {};
  if (!name || !wa) throw fail(400, "Nama lengkap dan nomor WhatsApp wajib diisi");
  await db.query("UPDATE users SET nama=?, nomor_whatsapp=? WHERE user_id=?", [name.trim(), wa.trim(), q.uid]);
  if (typeof address === "string" && address.trim()) {
    const [[ad]] = await db.query("SELECT address_id FROM addresses WHERE user_id=? ORDER BY is_primary DESC, address_id DESC LIMIT 1", [q.uid]);
    const aLat = Number.isFinite(+lat) ? +lat : -6.3358;
    const aLng = Number.isFinite(+lng) ? +lng : 107.1617;
    if (ad) {
      await db.query("UPDATE addresses SET alamat_lengkap=?, latitude=?, longitude=? WHERE address_id=?", [address.trim(), aLat, aLng, ad.address_id]);
    } else {
      await db.query("INSERT INTO addresses(user_id,label,alamat_lengkap,latitude,longitude,is_primary) VALUES(?,?,?,?,?,?)", [q.uid, "Utama", address.trim(), aLat, aLng, true]);
    }
  }
  const [[u]] = await db.query("SELECT * FROM users WHERE user_id=?", [q.uid]);
  const addresses = await getUserAddresses(q.uid);
  const primary = addresses.find(a => a.isPrimary) || addresses[0] || null;
  s.json({
    user: {
      ...sign(u).user,
      address: primary ? primary.address : "",
      lat: primary ? primary.lat : null,
      lng: primary ? primary.lng : null
    },
    addresses
  });
}));

app.get("/api/me/addresses", auth, wrap(async (q, s) => {
  s.json(await getUserAddresses(q.uid));
}));

app.post("/api/me/addresses", auth, wrap(async (q, s) => {
  const b = q.body || {};
  const label = String(b.label || "Alamat").trim().slice(0, 50);
  const address = String(b.address || "").trim();
  const lat = Number(b.lat), lng = Number(b.lng);
  if (!address) throw fail(400, "Alamat lengkap wajib diisi");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw fail(400, "Koordinat lokasi wajib valid");
  const existing = await getUserAddresses(q.uid);
  const makePrimary = !!b.isPrimary || existing.length === 0;
  if (makePrimary) await db.query("UPDATE addresses SET is_primary=FALSE WHERE user_id=?", [q.uid]);
  const [r] = await db.query(
    "INSERT INTO addresses(user_id,label,alamat_lengkap,latitude,longitude,is_primary) VALUES(?,?,?,?,?,?)",
    [q.uid, label || "Alamat", address, lat, lng, makePrimary]
  );
  s.json({ ok: true, id: r.insertId, addresses: await getUserAddresses(q.uid) });
}));

app.put("/api/me/addresses/:id", auth, wrap(async (q, s) => {
  const aid = +q.params.id;
  const b = q.body || {};
  const [[ex]] = await db.query("SELECT * FROM addresses WHERE address_id=? AND user_id=?", [aid, q.uid]);
  if (!ex) throw fail(404, "Alamat tidak ditemukan");
  const label = b.label !== undefined ? String(b.label).trim().slice(0, 50) : ex.label;
  const address = b.address !== undefined ? String(b.address).trim() : ex.alamat_lengkap;
  const lat = b.lat !== undefined ? Number(b.lat) : ex.latitude;
  const lng = b.lng !== undefined ? Number(b.lng) : ex.longitude;
  if (!address) throw fail(400, "Alamat lengkap wajib diisi");
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw fail(400, "Koordinat lokasi wajib valid");
  if (b.isPrimary) await db.query("UPDATE addresses SET is_primary=FALSE WHERE user_id=?", [q.uid]);
  const isPrim = b.isPrimary !== undefined ? !!b.isPrimary : !!ex.is_primary;
  await db.query(
    "UPDATE addresses SET label=?, alamat_lengkap=?, latitude=?, longitude=?, is_primary=? WHERE address_id=? AND user_id=?",
    [label || "Alamat", address, lat, lng, isPrim, aid, q.uid]
  );
  s.json({ ok: true, addresses: await getUserAddresses(q.uid) });
}));

app.delete("/api/me/addresses/:id", auth, wrap(async (q, s) => {
  const aid = +q.params.id;
  const [[ex]] = await db.query("SELECT * FROM addresses WHERE address_id=? AND user_id=?", [aid, q.uid]);
  if (!ex) throw fail(404, "Alamat tidak ditemukan");
  await db.query("DELETE FROM addresses WHERE address_id=? AND user_id=?", [aid, q.uid]);
  if (ex.is_primary) {
    const [[next]] = await db.query("SELECT address_id FROM addresses WHERE user_id=? ORDER BY address_id DESC LIMIT 1", [q.uid]);
    if (next) await db.query("UPDATE addresses SET is_primary=TRUE WHERE address_id=?", [next.address_id]);
  }
  s.json({ ok: true, addresses: await getUserAddresses(q.uid) });
}));

app.post("/api/me/addresses/:id/primary", auth, wrap(async (q, s) => {
  const aid = +q.params.id;
  const [[ex]] = await db.query("SELECT address_id FROM addresses WHERE address_id=? AND user_id=?", [aid, q.uid]);
  if (!ex) throw fail(404, "Alamat tidak ditemukan");
  await db.query("UPDATE addresses SET is_primary=FALSE WHERE user_id=?", [q.uid]);
  await db.query("UPDATE addresses SET is_primary=TRUE WHERE address_id=? AND user_id=?", [aid, q.uid]);
  s.json({ ok: true, addresses: await getUserAddresses(q.uid) });
}));

app.put("/api/me/password", auth, wrap(async (q, s) => {
  const { oldPassword, newPassword } = q.body || {};
  if (!oldPassword || !newPassword) throw fail(400, "Kata sandi lama dan baru wajib diisi");
  if (String(newPassword).length < 6) throw fail(400, "Kata sandi baru minimal 6 karakter");
  const [[u]] = await db.query("SELECT user_id, password_hash FROM users WHERE user_id=?", [q.uid]);
  if (!u) throw fail(401, "Akun tidak ditemukan");
  if (!(await bcrypt.compare(String(oldPassword), u.password_hash))) {
    throw fail(400, "Kata sandi lama tidak sesuai");
  }
  await db.query("UPDATE users SET password_hash=? WHERE user_id=?", [await bcrypt.hash(String(newPassword), 10), q.uid]);
  s.json({ ok: true });
}));

// === CATEGORIES ===
app.get("/api/categories", auth, wrap(async (q, s) => {
  const [cats] = await db.query("SELECT category_id id, nama_kategori name FROM categories ORDER BY category_id");
  s.json(cats);
}));

app.post("/api/categories", auth, wrap(async (q, s) => {
  const name = String((q.body || {}).name || "").trim().slice(0, 50);
  if (!name) throw fail(400, "Nama kategori wajib diisi");
  await db.query("INSERT IGNORE INTO categories(nama_kategori) VALUES(?)", [name]);
  const [[cat]] = await db.query("SELECT category_id id, nama_kategori name FROM categories WHERE nama_kategori=?", [name]);
  s.json(cat);
}));

// === STORES & FAVORITES ===
app.get("/api/stores", auth, wrap(async (q, s) => {
  const [st] = await db.query("SELECT * FROM stores WHERE status_toko='aktif'");
  const [pr] = await db.query("SELECT p.*, c.nama_kategori cat_name FROM products p LEFT JOIN categories c ON c.category_id=p.category_id ORDER BY p.product_id");
  const [po] = await db.query("SELECT * FROM product_options ORDER BY urutan, option_id");
  const [pov] = await db.query("SELECT * FROM product_option_values ORDER BY urutan, value_id");
  let rv = [];
  try {
    [rv] = await db.query("SELECT r.*, u.nama reviewer FROM reviews r JOIN users u ON u.user_id=r.user_id ORDER BY r.review_id DESC");
  } catch (e) {}
  let favSet = new Set();
  try {
    const [favs] = await db.query("SELECT store_id FROM favorites WHERE user_id=?", [q.uid]);
    favSet = new Set(favs.map(f => f.store_id));
  } catch (e) {}

  s.json(st.map(x => {
    const storeReviews = rv.filter(r => r.store_id === x.store_id).map(r => ({
      id: r.review_id,
      orderId: r.order_id,
      user: r.reviewer,
      rating: r.rating,
      comment: r.komentar,
      date: r.created_at,
      balasan: r.balasan || null,
      balasanAt: r.balasan_at || null
    }));
    const avgRating = storeReviews.length
      ? +(storeReviews.reduce((a, b) => a + b.rating, 0) / storeReviews.length).toFixed(1)
      : 0;

    return {
      id: x.store_id,
      name: x.nama_toko,
      cat: x.kategori,
      desc: x.deskripsi || "",
      address: x.alamat || "Area Cibatu, Cikarang Selatan, Kab. Bekasi",
      img: x.foto,
      lat: x.latitude,
      lng: x.longitude,
      radius: x.delivery_radius_km,
      fee: x.delivery_fee,
      del: !!x.delivery_available,
      pick: !!x.pickup_available,
      wa: x.nomor_whatsapp,
      openTime: x.jam_buka || "07:00",
      closeTime: x.jam_tutup || "23:00",
      manualClosed: !!x.tutup_manual,
      isOpen: isStoreOpen(x),
      fav: favSet.has(x.store_id),
      mine: x.user_id === q.uid,
      rating: avgRating,
      reviewCount: storeReviews.length,
      reviews: storeReviews,
      menu: pr.filter(p => p.store_id === x.store_id).map(p => {
        const pOpts = po.filter(o => o.product_id === p.product_id);
        let opts = null;
        if (pOpts.length) {
          opts = pOpts.map(o => ({
            id: o.option_id,
            label: o.nama_grup,
            type: o.tipe,
            required: !!o.wajib,
            choices: pov.filter(v => v.option_id === o.option_id).map(v => ({
              id: v.value_id,
              name: v.nama_pilihan,
              price: v.harga_tambahan
            }))
          }));
        } else if (p.opsi_kustom) {
          try { opts = typeof p.opsi_kustom === "string" ? JSON.parse(p.opsi_kustom) : p.opsi_kustom; } catch {}
        }
        return {
          id: p.product_id,
          categoryId: p.category_id || null,
          categoryName: p.cat_name || x.kategori,
          img: p.foto,
          name: p.nama_produk,
          price: p.harga,
          desc: p.deskripsi || "",
          opts: opts,
          ok: !!p.ketersediaan
        };
      })
    };
  }));
}));

app.post("/api/stores/:id/favorite", auth, wrap(async (q, s) => {
  const sid = +q.params.id;
  const [[st]] = await db.query("SELECT store_id FROM stores WHERE store_id=? AND status_toko='aktif'", [sid]);
  if (!st) throw fail(404, "Toko tidak ditemukan");
  const [[ex]] = await db.query("SELECT store_id FROM favorites WHERE user_id=? AND store_id=?", [q.uid, sid]);
  if (ex) {
    await db.query("DELETE FROM favorites WHERE user_id=? AND store_id=?", [q.uid, sid]);
    s.json({ ok: true, fav: false });
  } else {
    await db.query("INSERT INTO favorites(user_id, store_id) VALUES(?,?)", [q.uid, sid]);
    s.json({ ok: true, fav: true });
  }
}));

// === REVIEWS & SELLER REPLIES ===
app.post("/api/stores/:id/reviews", auth, wrap(async (q, s) => {
  const sid = +q.params.id;
  const b = q.body || {};
  const rawRating = Number(b.rating);
  const comment = String(b.comment || "").trim();
  const orderId = Number(b.orderId ?? b.order_id);

  if (!Number.isInteger(orderId) || orderId <= 0) {
    throw fail(400, "Ulasan hanya dapat dikirim dari pesanan yang sudah selesai");
  }
  if (!Number.isFinite(rawRating) || rawRating < 1 || rawRating > 5) {
    throw fail(400, "Pilih rating 1 sampai 5 bintang");
  }
  const rating = Math.floor(rawRating);
  if (!comment) throw fail(400, "Tulis komentar ulasan terlebih dahulu");
  if (comment.length > 600) throw fail(400, "Komentar ulasan maksimal 600 karakter");

  const [[st]] = await db.query("SELECT user_id FROM stores WHERE store_id=?", [sid]);
  if (!st) throw fail(404, "Toko tidak ditemukan");
  if (st.user_id === q.uid) throw fail(400, "Kamu tidak bisa mengulas tokomu sendiri");

  const [[ord]] = await db.query("SELECT order_id, buyer_id, store_id, status_pesanan FROM orders WHERE order_id=?", [orderId]);
  if (!ord) throw fail(404, "Pesanan tidak ditemukan");
  if (ord.buyer_id !== q.uid) throw fail(403, "Pesanan ini bukan milik akunmu");
  if (ord.store_id !== sid) throw fail(400, "Pesanan ini tidak sesuai dengan toko tersebut");
  if (ord.status_pesanan !== "Selesai") throw fail(400, "Ulasan hanya dapat diberikan setelah pesanan berstatus Selesai");

  const [[existingRev]] = await db.query("SELECT review_id FROM reviews WHERE order_id=?", [orderId]);
  if (existingRev) throw fail(409, "Pesanan ini sudah pernah diulas");

  await db.query("INSERT INTO reviews(store_id,user_id,order_id,rating,komentar) VALUES(?,?,?,?,?)", [sid, q.uid, orderId, rating, comment]);
  s.json({ ok: true });
}));

app.post("/api/my/reviews/:id/reply", auth, wrap(async (q, s) => {
  const rid = +q.params.id;
  const reply = String((q.body || {}).reply ?? (q.body || {}).balasan ?? "").trim();
  if (!reply) throw fail(400, "Tulis balasan terlebih dahulu");
  if (reply.length > 600) throw fail(400, "Balasan maksimal 600 karakter");

  const [[rev]] = await db.query(
    "SELECT r.review_id FROM reviews r JOIN stores s ON s.store_id=r.store_id WHERE r.review_id=? AND s.user_id=?",
    [rid, q.uid]
  );
  if (!rev) throw fail(404, "Ulasan tidak ditemukan atau bukan untuk tokomu");

  await db.query("UPDATE reviews SET balasan=?, balasan_at=NOW() WHERE review_id=?", [reply, rid]);
  s.json({ ok: true, balasan: reply });
}));

// === STORE REGISTRATION & SETTINGS ===
app.post("/api/stores", auth, wrap(async (q, s) => {
  const b = q.body || {};
  if (!b.name || !b.wa || b.lat == null || b.lng == null) throw fail(400, "Nama toko, WhatsApp, dan lokasi wajib diisi");
  const [[ex]] = await db.query("SELECT store_id FROM stores WHERE user_id=?", [q.uid]);
  if (ex) throw fail(409, "Akunmu sudah punya toko");
  const del = b.del !== undefined ? !!b.del : true;
  const pick = b.pick !== undefined ? !!b.pick : true;
  if (!del && !pick) throw fail(400, "Minimal satu metode pemenuhan (antar atau ambil sendiri) harus aktif");
  const radius = Number(b.radius ?? 3);
  const fee = Number(b.fee ?? 5000);
  if (!Number.isFinite(radius) || radius < 0) throw fail(400, "Radius pengantaran tidak boleh negatif");
  if (!Number.isFinite(fee) || fee < 0) throw fail(400, "Ongkos kirim tidak boleh negatif");
  const openTime = isValidHHMM(b.openTime) ? b.openTime.trim() : "07:00";
  const closeTime = isValidHHMM(b.closeTime) ? b.closeTime.trim() : "23:00";
  if (closeTime <= openTime) throw fail(400, "Jam tutup harus lebih akhir dari jam buka");

  const foto = b.photoData ? saveUploadedImage(b.photoData) : (b.img || null);
  const cat = String(b.cat || "Makanan berat").trim().slice(0, 50) || "Makanan berat";
  await db.query(
    "INSERT INTO stores(user_id,nama_toko,kategori,deskripsi,alamat,foto,nomor_whatsapp,latitude,longitude,delivery_available,pickup_available,delivery_radius_km,delivery_fee,jam_buka,jam_tutup) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
    [q.uid, String(b.name).trim(), cat, b.desc ? String(b.desc).trim() : null, b.address ? String(b.address).trim() : null, foto, String(b.wa).trim(), +b.lat, +b.lng, del, pick, radius, Math.floor(fee), openTime, closeTime]
  );
  s.json({ ok: true });
}));

app.put("/api/my/store", auth, wrap(async (q, s) => {
  const b = q.body || {};
  const [[cur]] = await db.query("SELECT * FROM stores WHERE user_id=?", [q.uid]);
  if (!cur) throw fail(404, "Kamu belum punya toko");

  const nextName = b.name !== undefined ? String(b.name).trim() : cur.nama_toko;
  const nextCat = b.cat !== undefined ? String(b.cat).trim().slice(0, 50) : cur.kategori;
  const nextDesc = b.desc !== undefined ? String(b.desc).trim() : cur.deskripsi;
  const nextAddr = b.address !== undefined ? String(b.address).trim() : cur.alamat;
  const nextWa = b.wa !== undefined ? String(b.wa).trim() : cur.nomor_whatsapp;
  const nextLat = b.lat !== undefined ? Number(b.lat) : cur.latitude;
  const nextLng = b.lng !== undefined ? Number(b.lng) : cur.longitude;
  const nextDel = b.del !== undefined ? !!b.del : !!cur.delivery_available;
  const nextPick = b.pick !== undefined ? !!b.pick : !!cur.pickup_available;
  const nextRadius = b.radius !== undefined ? Number(b.radius) : Number(cur.delivery_radius_km);
  const nextFee = b.fee !== undefined ? Number(b.fee) : Number(cur.delivery_fee);
  const nextManual = b.manualClosed !== undefined ? !!b.manualClosed : !!cur.tutup_manual;
  const nextOpen = b.openTime !== undefined ? String(b.openTime).trim() : (cur.jam_buka || "07:00");
  const nextClose = b.closeTime !== undefined ? String(b.closeTime).trim() : (cur.jam_tutup || "23:00");

  if (!nextName) throw fail(400, "Nama toko wajib diisi");
  if (!nextWa) throw fail(400, "Nomor WhatsApp toko wajib diisi");
  if (!nextDel && !nextPick) throw fail(400, "Minimal satu metode pemenuhan (antar atau ambil sendiri) harus aktif");
  if (!Number.isFinite(nextRadius) || nextRadius < 0) throw fail(400, "Radius pengantaran tidak boleh negatif");
  if (!Number.isFinite(nextFee) || nextFee < 0) throw fail(400, "Ongkos kirim tidak boleh negatif");
  if (!isValidHHMM(nextOpen) || !isValidHHMM(nextClose)) throw fail(400, "Format jam buka/tutup tidak valid (HH:MM)");
  if (nextClose <= nextOpen) throw fail(400, "Jam tutup harus lebih akhir dari jam buka");
  if (nextDel && (!Number.isFinite(nextLat) || !Number.isFinite(nextLng))) {
    throw fail(400, "Lokasi toko wajib diatur sebelum mengaktifkan layanan antar");
  }

  let nextFoto = cur.foto;
  if (b.photoData) {
    const saved = saveUploadedImage(b.photoData);
    if (saved) nextFoto = saved;
  }

  await db.query(
    `UPDATE stores SET nama_toko=?, kategori=?, deskripsi=?, alamat=?, foto=?, nomor_whatsapp=?, latitude=?, longitude=?,
     delivery_available=?, pickup_available=?, delivery_radius_km=?, delivery_fee=?, jam_buka=?, jam_tutup=?, tutup_manual=?
     WHERE store_id=?`,
    [nextName, nextCat || "Makanan berat", nextDesc || null, nextAddr || null, nextFoto, nextWa, nextLat, nextLng, nextDel, nextPick, nextRadius, Math.floor(nextFee), nextOpen, nextClose, nextManual, cur.store_id]
  );
  s.json({ ok: true });
}));

// === PRODUCTS CRUD ===
async function resolveCategoryId(b, fallbackCatName) {
  if (b.categoryId && Number.isInteger(+b.categoryId)) {
    const [[c]] = await db.query("SELECT category_id FROM categories WHERE category_id=?", [+b.categoryId]);
    if (c) return c.category_id;
  }
  const catName = String(b.categoryName || fallbackCatName || "Makanan berat").trim().slice(0, 50);
  if (!catName) return null;
  await db.query("INSERT IGNORE INTO categories(nama_kategori) VALUES(?)", [catName]);
  const [[c]] = await db.query("SELECT category_id FROM categories WHERE nama_kategori=?", [catName]);
  return c ? c.category_id : null;
}

app.post("/api/my/products", auth, wrap(async (q, s) => {
  const b = q.body || {};
  const [[st]] = await db.query("SELECT store_id, kategori FROM stores WHERE user_id=?", [q.uid]);
  if (!st) throw fail(404, "Daftarkan toko dulu");
  if (!b.name || !String(b.name).trim() || !(+b.price > 0)) throw fail(400, "Nama dan harga menu wajib diisi (> 0)");
  const img = b.photoData ? saveUploadedImage(b.photoData) : (b.img || null);
  const opts = normalizeOptsInput(b.opts);
  const optsJson = opts.length ? JSON.stringify(opts) : null;
  const catId = await resolveCategoryId(b, st.kategori);
  const ok = b.ok !== undefined ? !!b.ok : true;

  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query(
      "INSERT INTO products(store_id,category_id,nama_produk,deskripsi,harga,foto,opsi_kustom,ketersediaan) VALUES(?,?,?,?,?,?,?,?)",
      [st.store_id, catId, String(b.name).trim(), b.desc ? String(b.desc).trim() : null, Math.floor(+b.price), img, optsJson, ok]
    );
    await syncProductOptionsToTables(c, r.insertId, opts);
    if (img) await c.query("UPDATE stores SET foto=? WHERE store_id=? AND (foto IS NULL OR foto='')", [img, st.store_id]);
    await c.commit();
    s.json({ ok: true, id: r.insertId });
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}));

app.put("/api/my/products/:id", auth, wrap(async (q, s) => {
  const pid = +q.params.id;
  const b = q.body || {};
  const [[prod]] = await db.query(
    "SELECT p.*, s.kategori store_cat FROM products p JOIN stores s ON s.store_id=p.store_id WHERE p.product_id=? AND s.user_id=?",
    [pid, q.uid]
  );
  if (!prod) throw fail(404, "Menu tidak ditemukan");
  const name = b.name !== undefined ? String(b.name).trim() : prod.nama_produk;
  const price = b.price !== undefined ? Math.floor(+b.price) : prod.harga;
  if (!name || !(price > 0)) throw fail(400, "Nama dan harga menu wajib diisi (> 0)");
  const desc = b.desc !== undefined ? String(b.desc).trim() : prod.deskripsi;
  const ok = b.ok !== undefined ? !!b.ok : !!prod.ketersediaan;
  const img = b.photoData ? (saveUploadedImage(b.photoData) || prod.foto) : (b.img !== undefined ? b.img : prod.foto);
  const catId = (b.categoryId !== undefined || b.categoryName !== undefined)
    ? await resolveCategoryId(b, prod.store_cat)
    : prod.category_id;

  let opts = null;
  if (b.opts !== undefined) {
    opts = normalizeOptsInput(b.opts);
  }

  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    await c.query(
      "UPDATE products SET category_id=?, nama_produk=?, deskripsi=?, harga=?, foto=?, ketersediaan=?" + (opts !== null ? ", opsi_kustom=?" : "") + " WHERE product_id=?",
      opts !== null
        ? [catId, name, desc || null, price, img, ok, opts.length ? JSON.stringify(opts) : null, pid]
        : [catId, name, desc || null, price, img, ok, pid]
    );
    if (opts !== null) await syncProductOptionsToTables(c, pid, opts);
    await c.commit();
    s.json({ ok: true });
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}));

app.delete("/api/my/products/:id", auth, wrap(async (q, s) => {
  const pid = +q.params.id;
  const [r] = await db.query(
    "DELETE p FROM products p JOIN stores s ON s.store_id=p.store_id WHERE p.product_id=? AND s.user_id=?",
    [pid, q.uid]
  );
  if (!r.affectedRows) throw fail(404, "Menu tidak ditemukan");
  s.json({ ok: true });
}));

app.patch("/api/my/products/:id", auth, wrap(async (q, s) => {
  const [r] = await db.query(
    "UPDATE products p JOIN stores s ON s.store_id=p.store_id SET p.ketersediaan=? WHERE p.product_id=? AND s.user_id=?",
    [!!q.body.ok, q.params.id, q.uid]
  );
  if (!r.affectedRows) throw fail(404, "Menu tidak ditemukan");
  s.json({ ok: true });
}));

// === ORDERS ===
async function listOrders(where, params, mine) {
  const [o] = await db.query(
    `SELECT o.*, u.nama who, u.nomor_whatsapp buyer_wa,
            a.alamat_lengkap addr_text, a.latitude addr_lat, a.longitude addr_lng,
            st.nama_toko store_name, st.nomor_whatsapp store_wa, st.alamat store_addr, st.latitude store_lat, st.longitude store_lng,
            r.review_id, r.rating review_rating, r.komentar review_comment
     FROM orders o
     JOIN users u ON u.user_id=o.buyer_id
     JOIN stores st ON st.store_id=o.store_id
     LEFT JOIN addresses a ON a.address_id=o.address_id
     LEFT JOIN reviews r ON r.order_id=o.order_id
     WHERE ${where}
     ORDER BY o.order_id`,
    params
  );
  if (!o.length) return [];
  const oids = o.map(x => x.order_id);
  const [it] = await db.query(
    `SELECT oi.*, COALESCE(oi.nama_produk_snapshot, p.nama_produk, 'Menu dihapus') item_name, COALESCE(oi.foto_snapshot, p.foto) item_foto
     FROM order_items oi
     LEFT JOIN products p ON p.product_id=oi.product_id
     WHERE oi.order_id IN (?)`,
    [oids]
  );
  const itemIds = it.map(i => i.order_item_id);
  let itemOpts = [];
  if (itemIds.length) {
    [itemOpts] = await db.query("SELECT * FROM order_item_options WHERE order_item_id IN (?)", [itemIds]);
  }
  const [hist] = await db.query("SELECT order_id, status, changed_at FROM order_status_history WHERE order_id IN (?) ORDER BY history_id ASC", [oids]);

  return o.map(x => {
    const orderItems = it.filter(i => i.order_id === x.order_id).map(i => ({
      id: i.order_item_id,
      productId: i.product_id,
      name: i.item_name,
      img: i.item_foto || null,
      q: i.jumlah,
      price: i.harga_saat_pesan,
      subtotal: i.subtotal,
      variant: i.catatan_item || "",
      options: itemOpts.filter(op => op.order_item_id === i.order_item_id).map(op => ({
        group: op.nama_grup,
        choice: op.nama_pilihan,
        price: op.harga_tambahan
      }))
    }));
    const itemsSubtotal = orderItems.reduce((s, i) => s + Number(i.subtotal || i.q * i.price), 0);
    return {
      id: x.order_id,
      sid: x.store_id,
      buyer: mine ? "me" : "b" + x.buyer_id,
      who: x.who,
      buyerWa: x.buyer_wa,
      storeName: x.store_name,
      storeWa: x.store_wa,
      storeAddress: x.store_addr || "Area Cibatu, Cikarang Selatan, Kab. Bekasi",
      storeLat: x.store_lat,
      storeLng: x.store_lng,
      address: x.alamat_pengantaran || x.addr_text || "",
      buyerLat: x.buyer_lat ?? x.addr_lat ?? null,
      buyerLng: x.buyer_lng ?? x.addr_lng ?? null,
      jarakKm: x.jarak_km != null ? +x.jarak_km : null,
      note: x.catatan_pesanan || "",
      method: x.metode_pemenuhan,
      pay: x.metode_pembayaran,
      paid: x.status_pembayaran === "sudah dibayar",
      status: x.status_pesanan,
      ongkir: x.ongkir,
      subtotal: itemsSubtotal,
      total: x.total_harga,
      createdAt: x.created_at,
      reviewed: !!x.review_id,
      reviewRating: x.review_rating || null,
      reviewComment: x.review_comment || null,
      history: hist.filter(h => h.order_id === x.order_id).map(h => ({ status: h.status, at: h.changed_at })),
      items: orderItems
    };
  });
}

app.get("/api/orders", auth, wrap(async (q, s) => {
  const a = await listOrders("o.buyer_id=?", [q.uid], true);
  const b = await listOrders("o.store_id IN (SELECT store_id FROM stores WHERE user_id=?) AND o.buyer_id<>?", [q.uid, q.uid], false);
  s.json([...a, ...b]);
}));

async function loadProductOptsForServer(p) {
  const [pOpts] = await db.query("SELECT * FROM product_options WHERE product_id=? ORDER BY urutan, option_id", [p.product_id]);
  if (pOpts.length) {
    const [vals] = await db.query("SELECT * FROM product_option_values WHERE option_id IN (?) ORDER BY urutan, value_id", [pOpts.map(o => o.option_id)]);
    return pOpts.map(o => ({
      label: o.nama_grup,
      type: o.tipe,
      required: !!o.wajib,
      choices: vals.filter(v => v.option_id === o.option_id).map(v => ({ name: v.nama_pilihan, price: v.harga_tambahan }))
    }));
  }
  if (p.opsi_kustom) {
    try {
      const parsed = typeof p.opsi_kustom === "string" ? JSON.parse(p.opsi_kustom) : p.opsi_kustom;
      if (Array.isArray(parsed)) return parsed;
    } catch {}
  }
  return [];
}

app.post("/api/orders", auth, wrap(async (q, s) => {
  const { storeId, items, method, pay, address, addressId, lat, lng, note } = q.body || {};
  const [[st]] = await db.query("SELECT * FROM stores WHERE store_id=? AND status_toko='aktif'", [storeId]);
  if (!st) throw fail(404, "Toko tidak ditemukan");
  if (!isStoreOpen(st)) throw fail(400, "Maaf, dapur ini sedang tutup");
  if (st.user_id === q.uid) throw fail(400, "Kamu tidak bisa memesan dari tokomu sendiri");
  if (!Array.isArray(items) || !items.length) throw fail(400, "Keranjang masih kosong");
  if (!["delivery", "pickup"].includes(method)) throw fail(400, "Pilih delivery atau ambil sendiri");
  if (!["Tunai/COD", "QRIS", "Transfer"].includes(pay)) throw fail(400, "Metode pembayaran tidak dikenal");

  let delivAddrText = address ? String(address).trim() : "";
  let buyerLat = lat != null && Number.isFinite(+lat) ? +lat : null;
  let buyerLng = lng != null && Number.isFinite(+lng) ? +lng : null;
  let savedAddrId = null;

  if (addressId) {
    const [[savedAd]] = await db.query("SELECT * FROM addresses WHERE address_id=? AND user_id=?", [+addressId, q.uid]);
    if (!savedAd) throw fail(404, "Alamat yang dipilih tidak ditemukan");
    savedAddrId = savedAd.address_id;
    if (!delivAddrText) delivAddrText = savedAd.alamat_lengkap;
    buyerLat = savedAd.latitude;
    buyerLng = savedAd.longitude;
  }

  let jarakKm = (buyerLat != null && buyerLng != null)
    ? +hav({ lat: buyerLat, lng: buyerLng }, { lat: st.latitude, lng: st.longitude }).toFixed(2)
    : null;

  let fee = 0;
  if (method === "delivery") {
    if (!st.delivery_available) throw fail(400, "Toko ini tidak menyediakan layanan antar");
    if (buyerLat == null || buyerLng == null || !delivAddrText) throw fail(400, "Alamat dan lokasi pengantaran wajib diisi");
    if (jarakKm > Number(st.delivery_radius_km)) throw fail(400, "Lokasimu di luar radius antar toko ini");
    fee = st.delivery_fee;
  } else if (!st.pickup_available) {
    throw fail(400, "Toko ini tidak menyediakan ambil sendiri");
  }

  let total = fee;
  const preparedItems = [];
  for (const i of items) {
    const [[p]] = await db.query("SELECT * FROM products WHERE product_id=? AND store_id=?", [i.productId, storeId]);
    const qty = Math.floor(+i.qty);
    if (!p || !p.ketersediaan) throw fail(400, "Ada menu yang sudah tidak tersedia");
    if (!(qty >= 1 && qty <= 99)) throw fail(400, "Jumlah pesanan tidak valid");

    const dbOpts = await loadProductOptsForServer(p);
    let extra = 0;
    const chosenOptions = [];
    const chosenLabels = [];
    const sel = i.selectedOpts || {};

    for (let gi = 0; gi < dbOpts.length; gi++) {
      const grp = dbOpts[gi];
      const choices = Array.isArray(grp.choices) ? grp.choices : [];
      if (grp.type === "radio") {
        const rawIdx = sel.radios && sel.radios[gi] !== undefined ? Number(sel.radios[gi]) : (grp.required ? 0 : null);
        if (rawIdx === null || !Number.isInteger(rawIdx) || !choices[rawIdx]) {
          if (grp.required) throw fail(400, `Pilihan wajib belum dipilih: ${grp.label}`);
          continue;
        }
        const ch = choices[rawIdx];
        const chPrice = Math.max(0, Math.floor(+ch.price || 0));
        extra += chPrice;
        chosenLabels.push(ch.name);
        chosenOptions.push({ group: grp.label, choice: ch.name, price: chPrice });
      } else {
        let pickedCount = 0;
        for (let ci = 0; ci < choices.length; ci++) {
          if (sel.checks && sel.checks[`${gi}_${ci}`]) {
            const ch = choices[ci];
            const chPrice = Math.max(0, Math.floor(+ch.price || 0));
            extra += chPrice;
            chosenLabels.push("+" + ch.name);
            chosenOptions.push({ group: grp.label, choice: ch.name, price: chPrice });
            pickedCount++;
          }
        }
        if (grp.required && pickedCount === 0) {
          throw fail(400, `Pilih minimal satu untuk: ${grp.label}`);
        }
      }
    }

    const itemNote = i.itemNote ? String(i.itemNote).trim().slice(0, 120) : "";
    if (itemNote) chosenLabels.push(`Catatan: "${itemNote}"`);
    const variantStr = chosenLabels.length
      ? chosenLabels.join(" · ").slice(0, 250)
      : (i.variant && !dbOpts.length ? String(i.variant).slice(0, 250) : null);

    const unitPrice = p.harga + extra;
    const subtotal = unitPrice * qty;
    preparedItems.push({
      productId: p.product_id,
      nameSnapshot: p.nama_produk,
      fotoSnapshot: p.foto || null,
      qty,
      unitPrice,
      variantStr,
      subtotal,
      chosenOptions
    });
    total += subtotal;
  }

  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    let addr = savedAddrId;
    if (method === "delivery" && !addr) {
      addr = (await c.query(
        "INSERT INTO addresses(user_id,label,alamat_lengkap,latitude,longitude,is_primary) VALUES(?,?,?,?,?,?)",
        [q.uid, "Pengantaran", delivAddrText, buyerLat, buyerLng, false]
      ))[0].insertId;
    }
    const oid = (await c.query(
      "INSERT INTO orders(buyer_id,store_id,address_id,alamat_pengantaran,buyer_lat,buyer_lng,jarak_km,metode_pemenuhan,metode_pembayaran,ongkir,total_harga,catatan_pesanan) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      [q.uid, storeId, addr, method === "delivery" ? delivAddrText : null, buyerLat, buyerLng, jarakKm, method, pay, fee, total, note ? String(note).slice(0, 500) : null]
    ))[0].insertId;

    for (const item of preparedItems) {
      const [ir] = await c.query(
        "INSERT INTO order_items(order_id,product_id,nama_produk_snapshot,foto_snapshot,jumlah,harga_saat_pesan,catatan_item,subtotal) VALUES(?,?,?,?,?,?,?,?)",
        [oid, item.productId, item.nameSnapshot, item.fotoSnapshot, item.qty, item.unitPrice, item.variantStr, item.subtotal]
      );
      for (const op of item.chosenOptions) {
        await c.query(
          "INSERT INTO order_item_options(order_item_id,nama_grup,nama_pilihan,harga_tambahan) VALUES(?,?,?,?)",
          [ir.insertId, op.group, op.choice, op.price]
        );
      }
    }
    await c.query("INSERT INTO order_status_history(order_id,status) VALUES(?,?)", [oid, "Menunggu Konfirmasi"]);
    await createNotif(c, q.uid, oid, "Pesanan berhasil dibuat", `Pesanan #${oid} ke ${st.nama_toko} sedang menunggu konfirmasi penjual.`);
    await createNotif(c, st.user_id, oid, "Pesanan baru masuk", `Pesanan #${oid} masuk ke ${st.nama_toko}. Segera konfirmasi!`);
    await c.commit();
    s.json({ id: oid });
  } catch (e) {
    await c.rollback();
    throw e;
  } finally {
    c.release();
  }
}));

const myOrder = async (id, uid) => {
  const [[o]] = await db.query(
    "SELECT o.*, st.nama_toko store_name FROM orders o JOIN stores st ON st.store_id=o.store_id WHERE o.order_id=? AND st.user_id=?",
    [id, uid]
  );
  if (!o) throw fail(404, "Pesanan tidak ditemukan");
  return o;
};

const STATUS_NOTIF_MAP = {
  "Diterima": ["Pesanan diterima penjual", "telah diterima oleh penjual."],
  "Diproses": ["Pesanan mulai diproses", "sedang dimasak/disiapkan oleh dapur."],
  "Siap Diambil": ["Pesanan siap diambil", "sudah siap diambil di dapur penjual."],
  "Dalam Pengantaran": ["Pesanan sedang diantar", "sedang dalam pengantaran menuju lokasimu."],
  "Selesai": ["Pesanan selesai", "telah selesai. Yuk beri ulasan!"],
  "Ditolak": ["Pesanan ditolak", "ditolak oleh penjual."],
  "Dibatalkan": ["Pesanan dibatalkan", "dibatalkan oleh pembeli."]
};

const setStatus = async (o, status) => {
  await db.query("UPDATE orders SET status_pesanan=? WHERE order_id=?", [status, o.order_id]);
  await db.query("INSERT INTO order_status_history(order_id,status) VALUES(?,?)", [o.order_id, status]);
  const info = STATUS_NOTIF_MAP[status];
  if (info) {
    const targetUid = status === "Dibatalkan" ? o.seller_uid : o.buyer_id;
    if (targetUid) {
      await createNotif(null, targetUid, o.order_id, info[0], `Pesanan #${o.order_id} (${o.store_name || "Dapur"}) ${info[1]}`);
    }
  }
};

app.post("/api/orders/:id/next", auth, wrap(async (q, s) => {
  const o = await myOrder(q.params.id, q.uid), f = FLOW(o.metode_pemenuhan), i = f.indexOf(o.status_pesanan);
  if (i < 0 || i >= f.length - 1) throw fail(400, "Pesanan sudah selesai, ditolak, atau dibatalkan");
  await setStatus(o, f[i + 1]);
  s.json({ ok: true, status: f[i + 1] });
}));

app.post("/api/orders/:id/reject", auth, wrap(async (q, s) => {
  const o = await myOrder(q.params.id, q.uid);
  if (o.status_pesanan !== "Menunggu Konfirmasi") throw fail(400, "Pesanan sudah diproses, tidak bisa ditolak");
  await setStatus(o, "Ditolak");
  s.json({ ok: true });
}));

app.post("/api/orders/:id/cancel", auth, wrap(async (q, s) => {
  const [[o]] = await db.query(
    "SELECT o.*, st.nama_toko store_name, st.user_id seller_uid FROM orders o JOIN stores st ON st.store_id=o.store_id WHERE o.order_id=? AND o.buyer_id=?",
    [q.params.id, q.uid]
  );
  if (!o) throw fail(404, "Pesanan tidak ditemukan");
  if (!["Menunggu Konfirmasi", "Diterima"].includes(o.status_pesanan)) {
    throw fail(400, "Pesanan yang sudah diproses atau selesai tidak dapat dibatalkan");
  }
  await setStatus(o, "Dibatalkan");
  s.json({ ok: true });
}));

app.post("/api/orders/:id/paid", auth, wrap(async (q, s) => {
  const o = await myOrder(q.params.id, q.uid);
  if (["Ditolak", "Dibatalkan"].includes(o.status_pesanan)) {
    throw fail(400, "Tidak dapat mengonfirmasi pembayaran pada pesanan yang ditolak atau dibatalkan");
  }
  await db.query("UPDATE orders SET status_pembayaran='sudah dibayar' WHERE order_id=?", [o.order_id]);
  await createNotif(null, o.buyer_id, o.order_id, "Pembayaran dikonfirmasi", `Pembayaran pesanan #${o.order_id} (${o.store_name}) telah dikonfirmasi lunas oleh penjual.`);
  s.json({ ok: true });
}));

// === SELLER ANALYTICS ===
app.get("/api/my/analytics", auth, wrap(async (q, s) => {
  const [[st]] = await db.query("SELECT store_id FROM stores WHERE user_id=?", [q.uid]);
  if (!st) throw fail(404, "Kamu belum punya toko");
  const period = ["today", "7d", "month", "all"].includes(q.query.period) ? q.query.period : "all";
  let dateCond = "1=1";
  if (period === "today") dateCond = "DATE(o.created_at) = CURDATE()";
  else if (period === "7d") dateCond = "o.created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)";
  else if (period === "month") dateCond = "YEAR(o.created_at)=YEAR(CURDATE()) AND MONTH(o.created_at)=MONTH(CURDATE())";

  const [[summary]] = await db.query(
    `SELECT
       COALESCE(SUM(CASE WHEN o.status_pesanan='Selesai' THEN o.total_harga ELSE 0 END), 0) AS omzet,
       COUNT(CASE WHEN o.status_pesanan='Selesai' THEN 1 END) AS completedCount,
       COUNT(CASE WHEN o.status_pesanan IN ('Menunggu Konfirmasi','Diterima','Diproses','Dalam Pengantaran','Siap Diambil') THEN 1 END) AS activeIncomingCount,
       COUNT(*) AS totalOrdersCount
     FROM orders o
     WHERE o.store_id=? AND ${dateCond}`,
    [st.store_id]
  );

  const [[menuStats]] = await db.query(
    "SELECT COUNT(CASE WHEN ketersediaan=TRUE THEN 1 END) availableMenuCount, COUNT(*) totalMenuCount FROM products WHERE store_id=?",
    [st.store_id]
  );
  const [[revStats]] = await db.query(
    "SELECT COUNT(*) reviewCount, COALESCE(ROUND(AVG(rating),1), 0) avgRating FROM reviews WHERE store_id=?",
    [st.store_id]
  );

  const [topMenus] = await db.query(
    `SELECT COALESCE(oi.nama_produk_snapshot, p.nama_produk, 'Menu') AS name,
            SUM(oi.jumlah) AS qty,
            SUM(oi.subtotal) AS revenue
     FROM order_items oi
     JOIN orders o ON o.order_id=oi.order_id
     LEFT JOIN products p ON p.product_id=oi.product_id
     WHERE o.store_id=? AND o.status_pesanan='Selesai' AND ${dateCond}
     GROUP BY COALESCE(oi.nama_produk_snapshot, p.nama_produk, 'Menu')
     ORDER BY qty DESC, revenue DESC`,
    [st.store_id]
  );

  const [chartRows] = await db.query(
    `SELECT DATE_FORMAT(o.created_at, '%Y-%m-%d') AS day,
            COALESCE(SUM(o.total_harga), 0) AS revenue,
            COUNT(*) AS orders
     FROM orders o
     WHERE o.store_id=? AND o.status_pesanan='Selesai' AND ${dateCond}
     GROUP BY DATE_FORMAT(o.created_at, '%Y-%m-%d')
     ORDER BY day ASC`,
    [st.store_id]
  );

  const [completedOrders] = await db.query(
    `SELECT o.order_id id, o.total_harga total, o.metode_pemenuhan method, o.metode_pembayaran pay, o.status_pembayaran payStatus, o.created_at createdAt, u.nama buyerName
     FROM orders o
     JOIN users u ON u.user_id=o.buyer_id
     WHERE o.store_id=? AND o.status_pesanan='Selesai' AND ${dateCond}
     ORDER BY o.order_id DESC`,
    [st.store_id]
  );

  s.json({
    period,
    omzet: +summary.omzet || 0,
    completedCount: +summary.completedCount || 0,
    activeIncomingCount: +summary.activeIncomingCount || 0,
    totalOrdersCount: +summary.totalOrdersCount || 0,
    availableMenuCount: +menuStats.availableMenuCount || 0,
    totalMenuCount: +menuStats.totalMenuCount || 0,
    reviewCount: +revStats.reviewCount || 0,
    avgRating: +revStats.avgRating || 0,
    topMenus: topMenus.map(t => ({ name: t.name, qty: +t.qty, revenue: +t.revenue })),
    dailyChart: chartRows.map(c => ({ day: c.day, revenue: +c.revenue, orders: +c.orders })),
    completedOrders
  });
}));

// === NOTIFICATIONS ===
app.get("/api/notifications", auth, wrap(async (q, s) => {
  const [rows] = await db.query(
    "SELECT notification_id id, order_id orderId, judul title, pesan message, tipe type, dibaca isRead, created_at createdAt FROM notifications WHERE user_id=? ORDER BY notification_id DESC LIMIT 40",
    [q.uid]
  );
  const unreadCount = rows.filter(r => !r.isRead).length;
  s.json({ unreadCount, items: rows.map(r => ({ ...r, isRead: !!r.isRead })) });
}));

app.post("/api/notifications/read", auth, wrap(async (q, s) => {
  const nid = (q.body || {}).id ? +(q.body || {}).id : null;
  if (nid) {
    await db.query("UPDATE notifications SET dibaca=TRUE WHERE notification_id=? AND user_id=?", [nid, q.uid]);
  } else {
    await db.query("UPDATE notifications SET dibaca=TRUE WHERE user_id=?", [q.uid]);
  }
  s.json({ ok: true });
}));

app.use(express.static(path.join(__dirname, "public")));
app.listen(process.env.PORT || 3000, () => console.log("DapoerKita v2 berjalan di http://localhost:" + (process.env.PORT || 3000)));
