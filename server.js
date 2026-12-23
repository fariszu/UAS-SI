/**
 * server.js — Backend REST API MySQL + RBAC 1 Pintu Login Terpadu
 * SIM-DEKOPINDA Kabupaten Bandung (TPS -> MIS -> EIS)
 * Menggunakan prepared statements (?) dan validasi ulang sisi server.
 */
"use strict";

require("dotenv").config();

const crypto = require("node:crypto");
const path = require("node:path");
const express = require("express");
const mysql = require("mysql2/promise");
const { seedDatabase, verifyPassword } = require("./scripts/seed");
const guard = require("./js/validation");

const PORT = Number(process.env.PORT || 3000);
const DB_CONFIG = {
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "sim_dekopinda",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  dateStrings: true
};

const pool = mysql.createPool(DB_CONFIG);
const app = express();

// Session map berbasis token acak kriptografis (in-memory untuk server lokal)
const sessions = new Map();

const ALLOWED_SUMBER_BERKAS = ["Web Online", "Inking System / Fisik", "WhatsApp"];
const ALLOWED_MEDIASI_TYPES = ["Mediasi Konflik", "Bantuan Hukum"];
const ALLOWED_KEUANGAN_TYPES = {
  "Harta (Aktiva)": "Neraca",
  "Utang (Kewajiban)": "Neraca",
  "Modal Anggota": "Neraca",
  "LRA - Realisasi Tahun Lalu": "LRA",
  "LRA - Rencana Tahun Depan": "LRA"
};

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname)));

function cleanAndValidate(value, rules, label) {
  const mode = rules && rules.mode ? rules.mode : "";
  const raw = mode === "password"
    ? String(value == null ? "" : value)
    : String(value == null ? "" : value).trim().replace(/\s{2,}/g, " ");
  const check = guard.validateFieldValue(raw, rules);
  if (!check.valid) {
    const err = new Error(`${label}: ${check.message}`);
    err.statusCode = 400;
    throw err;
  }
  return raw;
}

function getBearerToken(req) {
  const auth = req.headers.authorization || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  return "";
}

function requireAuth(req, res, next) {
  const token = getBearerToken(req);
  const sess = token ? sessions.get(token) : null;
  if (!sess) {
    return res.status(401).json({ error: "Sesi login tidak valid atau telah berakhir. Silakan masuk kembali." });
  }
  req.user = sess.user;
  req.token = token;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Anda tidak memiliki hak akses untuk tindakan ini." });
    }
    next();
  };
}

function formatLogTime(ts) {
  if (!ts) return "Baru saja";
  return String(ts).slice(0, 16);
}

async function addLog(conn, title, sub, actor = "Sistem", layer = "TPS") {
  await conn.execute(
    "INSERT INTO activity_logs (title, sub, actor, layer) VALUES (?, ?, ?, ?)",
    [String(title).slice(0, 200), String(sub).slice(0, 255), String(actor).slice(0, 120), layer]
  );
}

async function nextSeqId(conn, table, prefix, width) {
  const [rows] = await conn.query(`SELECT id FROM \`${table}\``);
  let maxNum = 0;
  for (const row of rows) {
    const m = String(row.id).match(/(\d+)$/);
    if (m) {
      const n = Number(m[1]);
      if (n > maxNum) maxNum = n;
    }
  }
  return prefix + String(maxNum + 1).padStart(width, "0");
}

async function fetchStateForUser(conn, user) {
  const isAnggota = user.role === "anggota";
  const isBidangBpkh = user.role === "bidang_bpkh";

  const [kopRows] = await conn.query(
    `SELECT id, nama, badan_hukum AS badanHukum, tahun_berdiri AS tahunBerdiri,
            kecamatan, jenis, ketua, telepon, jumlah_anggota AS jumlahAnggota,
            status_rat AS statusRAT, alamat, status_verifikasi AS statusVerifikasi,
            sumber_daftar AS sumberDaftar, catatan_verifikasi AS catatanVerifikasi
     FROM koperasi
     WHERE ${isAnggota ? "id = ?" : "status_verifikasi = 'Aktif'"}
     ORDER BY created_at DESC, id ASC`,
    isAnggota ? [user.koperasiId] : []
  );

  const [pendingRows] = (isAnggota || isBidangBpkh)
    ? [[]]
    : await conn.query(
        `SELECT id, nama, badan_hukum AS badanHukum, tahun_berdiri AS tahunBerdiri,
                kecamatan, jenis, ketua, telepon, jumlah_anggota AS jumlahAnggota,
                status_rat AS statusRAT, alamat, status_verifikasi AS statusVerifikasi,
                sumber_daftar AS sumberDaftar, catatan_verifikasi AS catatanVerifikasi,
                created_at AS createdAt
         FROM koperasi
         WHERE status_verifikasi = 'Menunggu Verifikasi'
         ORDER BY created_at DESC, id DESC`
      );

  const [ratRows] = await conn.query(
    `SELECT r.id, r.koperasi_id AS koperasiId, k.nama AS namaKoperasi, k.kecamatan,
            r.nomor_surat AS nomorSurat, r.sumber_berkas AS sumberBerkas,
            r.tanggal, r.waktu, r.lokasi, r.pengurus_hadir AS pengurusHadir, r.status
     FROM rat_schedules r
     JOIN koperasi k ON k.id = r.koperasi_id
     ${isAnggota ? "WHERE r.koperasi_id = ?" : ""}
     ORDER BY r.created_at DESC, r.tanggal DESC`,
    isAnggota ? [user.koperasiId] : []
  );

  const [medRows] = await conn.query(
    `SELECT m.id, m.koperasi_id AS koperasiId, k.nama AS namaKoperasi,
            m.jenis, m.pelapor, m.telepon, m.penanggung_jawab AS penanggungJawab,
            m.tanggal, m.ringkasan, m.status,
            m.catatan_disposisi AS catatanDisposisi, m.disposisi_oleh AS disposisiOleh,
            m.disposisi_at AS disposisiAt, m.catatan_progres AS catatanProgres
     FROM mediasi_cases m
     JOIN koperasi k ON k.id = m.koperasi_id
     ${isAnggota ? "WHERE m.koperasi_id = ?" : ""}
     ORDER BY m.created_at DESC, m.tanggal DESC`,
    isAnggota ? [user.koperasiId] : []
  );

  const [dikRows] = await conn.query(
    `SELECT id, judul, unit, tanggal, lokasi, pemateri, kuota
     FROM diklat_agendas
     ORDER BY tanggal ASC, id ASC`
  );

  const [pesRows] = await conn.query(
    `SELECT diklat_id AS diklatId, nama, nik, telepon, asal_koperasi AS asalKoperasi
     FROM diklat_peserta
     ORDER BY id ASC`
  );

  const pesertaMap = {};
  pesRows.forEach(p => {
    if (!pesertaMap[p.diklatId]) pesertaMap[p.diklatId] = [];
    pesertaMap[p.diklatId].push({
      nama: p.nama,
      nik: isAnggota ? (String(p.nik).slice(0, 6) + "**********") : p.nik,
      telepon: p.telepon,
      asalKoperasi: p.asalKoperasi
    });
  });

  const diklatAgendas = dikRows.map(d => ({
    id: d.id,
    judul: d.judul,
    unit: d.unit,
    tanggal: d.tanggal,
    lokasi: d.lokasi,
    pemateri: d.pemateri,
    kuota: Number(d.kuota),
    peserta: pesertaMap[d.id] || []
  }));

  const [jukRows] = await conn.query(
    `SELECT j.id, j.koperasi_id AS koperasiId, k.nama AS namaKoperasi, k.kecamatan,
            j.produk, j.sektor, j.pic, j.telepon, j.nominal
     FROM juk_listings j
     JOIN koperasi k ON k.id = j.koperasi_id
     ORDER BY j.created_at DESC, j.id DESC`
  );

  const [keuRows] = (isAnggota || isBidangBpkh)
    ? [[]]
    : await conn.query(
        `SELECT id, kelompok, jenis_catatan AS jenisCatatan, nama_item AS namaItem,
                nominal, tanggal, dicatat_oleh AS dicatatOleh
         FROM keuangan_records
         ORDER BY tanggal DESC, id DESC`
      );

  const [logRows] = isAnggota
    ? [[]]
    : await conn.query(
        `SELECT title, sub, actor, layer, created_at AS createdAt
         FROM activity_logs
         ORDER BY id DESC
         LIMIT 20`
      );

  return {
    user,
    koperasi: kopRows.map(k => ({ ...k, jumlahAnggota: Number(k.jumlahAnggota) })),
    pendingKoperasi: pendingRows.map(k => ({ ...k, jumlahAnggota: Number(k.jumlahAnggota) })),
    ratSchedules: ratRows,
    mediasiCases: medRows,
    diklatAgendas,
    jukListings: jukRows.map(j => ({ ...j, nominal: Number(j.nominal) })),
    keuanganRecords: keuRows.map(k => ({ ...k, nominal: Number(k.nominal) })),
    activityLogs: logRows.map(l => ({
      title: l.title,
      sub: l.sub,
      actor: l.actor,
      layer: l.layer,
      time: formatLogTime(l.createdAt)
    }))
  };
}

// ==================== HEALTH & AUTH ====================
app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, database: DB_CONFIG.database });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const username = cleanAndValidate(req.body.username, { mode: "username", required: true, minLen: 3 }, "Username").toLowerCase();
    const password = cleanAndValidate(req.body.password, { mode: "password", required: true, minLen: 6 }, "Password");

    const [[row]] = await pool.query(
      `SELECT u.id, u.username, u.password_hash AS passwordHash, u.nama_lengkap AS namaLengkap,
              u.jabatan, u.role, u.koperasi_id AS koperasiId, k.nama AS namaKoperasi
       FROM users u
       LEFT JOIN koperasi k ON k.id = u.koperasi_id
       WHERE LOWER(u.username) = ?`,
      [username]
    );

    if (!row || !verifyPassword(password, row.passwordHash)) {
      return res.status(401).json({ error: "Username atau password tidak sesuai. Silakan periksa kembali." });
    }

    const user = {
      id: row.id,
      username: row.username,
      namaLengkap: row.namaLengkap,
      jabatan: row.jabatan,
      role: row.role,
      koperasiId: row.koperasiId || null,
      namaKoperasi: row.namaKoperasi || null
    };

    const token = crypto.randomBytes(32).toString("hex");
    sessions.set(token, { user, createdAt: Date.now() });

    await addLog(pool, `Login ke sistem: ${user.namaLengkap}`, user.jabatan, user.namaLengkap, "AUTH");
    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

app.post("/api/auth/logout", requireAuth, async (req, res) => {
  sessions.delete(req.token);
  try {
    await addLog(pool, `Keluar dari sistem: ${req.user.namaLengkap}`, req.user.jabatan, req.user.namaLengkap, "AUTH");
  } catch (_e) { /* Abaikan error log saat logout */ }
  res.json({ ok: true });
});

// ==================== REGISTRASI PUBLIK (TANPA LOGIN) ====================
app.post("/api/public/register-koperasi", async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const nama = cleanAndValidate(req.body.nama, { mode: "letters", required: true, minLen: 4 }, "Nama Koperasi");
    const badanHukum = cleanAndValidate(req.body.badanHukum, { mode: "numeric", required: true, minLen: 6, maxLen: 16 }, "Nomor Badan Hukum");
    const tahunBerdiri = cleanAndValidate(req.body.tahunBerdiri, { mode: "numeric", required: true, minLen: 4, maxLen: 4, minVal: 1947, maxVal: 2026 }, "Tahun Berdiri");
    const kecamatan = cleanAndValidate(req.body.kecamatan, { mode: "text", required: true }, "Kecamatan");
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Koperasi");
    const ketua = cleanAndValidate(req.body.ketua, { mode: "letters", required: true, minLen: 3 }, "Nama Ketua");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor Telepon");
    const jumlahAnggota = Number(cleanAndValidate(req.body.jumlahAnggota, { mode: "numeric", required: true, minVal: 1, maxVal: 50000 }, "Jumlah Anggota"));
    const alamat = cleanAndValidate(req.body.alamat, { mode: "text", required: true, minLen: 6 }, "Alamat");

    await conn.beginTransaction();
    const newId = await nextSeqId(conn, "koperasi", "KOP-", 3);

    await conn.execute(
      `INSERT INTO koperasi (id, nama, badan_hukum, tahun_berdiri, kecamatan, jenis, ketua, telepon, jumlah_anggota, status_rat, alamat, status_verifikasi, sumber_daftar)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Belum RAT', ?, 'Menunggu Verifikasi', 'Registrasi Online')`,
      [newId, nama, badanHukum, tahunBerdiri, kecamatan, jenis, ketua, telepon, jumlahAnggota, alamat]
    );
    await addLog(conn, `Pendaftaran online masuk antrean: ${nama}`, `${newId} - Kec. ${kecamatan}`, ketua, "TPS");
    await conn.commit();

    res.status(201).json({
      id: newId,
      statusVerifikasi: "Menunggu Verifikasi",
      message: "Pendaftaran koperasi berhasil dikirim dan masuk ke antrean verifikasi Admin."
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ==================== STATE (RBAC) ====================
app.get("/api/state", requireAuth, async (req, res, next) => {
  try {
    const state = await fetchStateForUser(pool, req.user);
    res.json(state);
  } catch (err) {
    next(err);
  }
});

// ==================== KOPERASI & ANTREAN VERIFIKASI ====================
app.post("/api/koperasi", requireAuth, requireRole("admin_utama", "admin_pendamping"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const nama = cleanAndValidate(req.body.nama, { mode: "letters", required: true, minLen: 4 }, "Nama Koperasi");
    const badanHukum = cleanAndValidate(req.body.badanHukum, { mode: "numeric", required: true, minLen: 6, maxLen: 16 }, "Nomor Badan Hukum");
    const tahunBerdiri = cleanAndValidate(req.body.tahunBerdiri, { mode: "numeric", required: true, minLen: 4, maxLen: 4, minVal: 1947, maxVal: 2026 }, "Tahun Berdiri");
    const kecamatan = cleanAndValidate(req.body.kecamatan, { mode: "text", required: true }, "Kecamatan");
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Koperasi");
    const ketua = cleanAndValidate(req.body.ketua, { mode: "letters", required: true, minLen: 3 }, "Nama Ketua");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor Telepon");
    const jumlahAnggota = Number(cleanAndValidate(req.body.jumlahAnggota, { mode: "numeric", required: true, minVal: 1, maxVal: 50000 }, "Jumlah Anggota"));
    const statusRAT = cleanAndValidate(req.body.statusRAT, { mode: "text", required: true }, "Status RAT");
    const alamat = cleanAndValidate(req.body.alamat, { mode: "text", required: true, minLen: 6 }, "Alamat");

    await conn.beginTransaction();
    const newId = await nextSeqId(conn, "koperasi", "KOP-", 3);

    await conn.execute(
      `INSERT INTO koperasi (id, nama, badan_hukum, tahun_berdiri, kecamatan, jenis, ketua, telepon, jumlah_anggota, status_rat, alamat, status_verifikasi, sumber_daftar, catatan_verifikasi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif', 'Sekretariat', 'Diinput langsung melalui sekretariat.')`,
      [newId, nama, badanHukum, tahunBerdiri, kecamatan, jenis, ketua, telepon, jumlahAnggota, statusRAT, alamat]
    );
    await addLog(conn, `Pendaftaran koperasi baru: ${nama}`, `${newId} - Kec. ${kecamatan}`, req.user.namaLengkap, "TPS");
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.put("/api/koperasi/:id", requireAuth, requireRole("admin_utama", "admin_pendamping"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const nama = cleanAndValidate(req.body.nama, { mode: "letters", required: true, minLen: 4 }, "Nama Koperasi");
    const badanHukum = cleanAndValidate(req.body.badanHukum, { mode: "numeric", required: true, minLen: 6, maxLen: 16 }, "Nomor Badan Hukum");
    const tahunBerdiri = cleanAndValidate(req.body.tahunBerdiri, { mode: "numeric", required: true, minLen: 4, maxLen: 4, minVal: 1947, maxVal: 2026 }, "Tahun Berdiri");
    const kecamatan = cleanAndValidate(req.body.kecamatan, { mode: "text", required: true }, "Kecamatan");
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Koperasi");
    const ketua = cleanAndValidate(req.body.ketua, { mode: "letters", required: true, minLen: 3 }, "Nama Ketua");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor Telepon");
    const jumlahAnggota = Number(cleanAndValidate(req.body.jumlahAnggota, { mode: "numeric", required: true, minVal: 1, maxVal: 50000 }, "Jumlah Anggota"));
    const statusRAT = cleanAndValidate(req.body.statusRAT, { mode: "text", required: true }, "Status RAT");
    const alamat = cleanAndValidate(req.body.alamat, { mode: "text", required: true, minLen: 6 }, "Alamat");

    await conn.beginTransaction();
    const [result] = await conn.execute(
      `UPDATE koperasi
       SET nama=?, badan_hukum=?, tahun_berdiri=?, kecamatan=?, jenis=?, ketua=?, telepon=?, jumlah_anggota=?, status_rat=?, alamat=?
       WHERE id=?`,
      [nama, badanHukum, tahunBerdiri, kecamatan, jenis, ketua, telepon, jumlahAnggota, statusRAT, alamat, id]
    );
    if (result.affectedRows === 0) {
      const err = new Error("Data koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await addLog(conn, `Profil koperasi diperbarui: ${nama}`, `Kec. ${kecamatan} - Status RAT: ${statusRAT}`, req.user.namaLengkap, "TPS");
    await conn.commit();

    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.patch("/api/koperasi/:id/verify", requireAuth, requireRole("admin_utama", "admin_pendamping", "sekretaris"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const action = req.body.action === "reject" ? "reject" : "approve";
    const nextStatus = action === "approve" ? "Aktif" : "Ditolak";
    const catatan = req.body.catatan
      ? cleanAndValidate(req.body.catatan, { mode: "text", required: false }, "Catatan Verifikasi")
      : (action === "approve" ? `Disetujui oleh ${req.user.namaLengkap}` : `Ditolak oleh ${req.user.namaLengkap}`);

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama, status_verifikasi FROM koperasi WHERE id = ?", [id]);
    if (!kop) {
      const err = new Error("Data antrean koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute(
      "UPDATE koperasi SET status_verifikasi = ?, catatan_verifikasi = ? WHERE id = ?",
      [nextStatus, catatan.slice(0, 255), id]
    );
    await addLog(
      conn,
      `Verifikasi koperasi ${nextStatus === "Aktif" ? "disetujui" : "ditolak"}: ${kop.nama}`,
      `${id} - ${catatan}`,
      req.user.namaLengkap,
      "MIS"
    );
    await conn.commit();

    res.json({ ok: true, statusVerifikasi: nextStatus });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ==================== MONITORING RAT & BUKU AGENDA SURAT ====================
app.post("/api/rat", requireAuth, requireRole("admin_utama", "admin_pendamping", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const isAnggota = req.user.role === "anggota";
    const koperasiId = isAnggota
      ? req.user.koperasiId
      : cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi");
    const nomorSurat = cleanAndValidate(req.body.nomorSurat || "-", { mode: "text", required: true, minLen: 3 }, "Nomor Surat");
    const sumberBerkas = isAnggota
      ? "Web Online"
      : cleanAndValidate(req.body.sumberBerkas || "Web Online", { mode: "text", required: true }, "Sumber Berkas");

    if (!ALLOWED_SUMBER_BERKAS.includes(sumberBerkas)) {
      const err = new Error("Sumber berkas tidak valid.");
      err.statusCode = 400;
      throw err;
    }

    const tanggal = cleanAndValidate(req.body.tanggal, { mode: "text", required: true }, "Tanggal RAT");
    const waktu = cleanAndValidate(req.body.waktu, { mode: "text", required: true }, "Waktu Mulai");
    const lokasi = cleanAndValidate(req.body.lokasi, { mode: "text", required: true, minLen: 5 }, "Lokasi RAT");
    const pengurusHadir = isAnggota
      ? "Menunggu Penugasan Sekretariat"
      : cleanAndValidate(req.body.pengurusHadir, { mode: "text", required: true }, "Pengurus Hadir");

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama, status_rat FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const newId = await nextSeqId(conn, "rat_schedules", "RAT-", 3);

    await conn.execute(
      `INSERT INTO rat_schedules (id, koperasi_id, nomor_surat, sumber_berkas, tanggal, waktu, lokasi, pengurus_hadir, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Terjadwal')`,
      [newId, koperasiId, nomorSurat, sumberBerkas, tanggal, waktu, lokasi, pengurusHadir]
    );
    if (kop.status_rat === "Belum RAT") {
      await conn.execute("UPDATE koperasi SET status_rat = 'Terjadwal' WHERE id = ?", [koperasiId]);
    }
    await addLog(conn, `Undangan RAT dijadwalkan: ${kop.nama}`, `Surat ${nomorSurat} (${sumberBerkas})`, req.user.namaLengkap, "TPS");
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.patch("/api/rat/:id/complete", requireAuth, requireRole("admin_utama", "admin_pendamping"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const ratId = req.params.id;
    await conn.beginTransaction();
    const [[rat]] = await conn.query(
      "SELECT r.id, r.koperasi_id, k.nama FROM rat_schedules r JOIN koperasi k ON k.id = r.koperasi_id WHERE r.id = ?",
      [ratId]
    );
    if (!rat) {
      const err = new Error("Jadwal RAT tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute("UPDATE rat_schedules SET status = 'Selesai Hadir' WHERE id = ?", [ratId]);
    await conn.execute("UPDATE koperasi SET status_rat = 'Sudah RAT' WHERE id = ?", [rat.koperasi_id]);
    await addLog(conn, `RAT selesai dihadiri: ${rat.nama}`, "Status diperbarui ke Sudah RAT (EIS diperbarui)", req.user.namaLengkap, "MIS");
    await conn.commit();

    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ==================== MEDIASI & BANTUAN HUKUM BPKH (4 TAHAP + DISPOSISI) ====================
app.post("/api/mediasi", requireAuth, requireRole("admin_utama", "admin_pendamping", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const isAnggota = req.user.role === "anggota";
    const koperasiId = isAnggota
      ? req.user.koperasiId
      : cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi Terkait");
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Layanan");
    if (!ALLOWED_MEDIASI_TYPES.includes(jenis)) {
      const err = new Error("Jenis layanan tidak valid.");
      err.statusCode = 400;
      throw err;
    }
    const pelapor = cleanAndValidate(req.body.pelapor, { mode: "letters", required: true, minLen: 3 }, "Nama Pelapor");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Telepon Pelapor");
    const ringkasan = cleanAndValidate(req.body.ringkasan, { mode: "text", required: true, minLen: 12 }, "Ringkasan Permasalahan");

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const ticketId = await nextSeqId(conn, "mediasi_cases", "MED-2026-", 2);
    const today = new Date().toISOString().slice(0, 10);

    await conn.execute(
      `INSERT INTO mediasi_cases (id, koperasi_id, jenis, pelapor, telepon, penanggung_jawab, tanggal, ringkasan, status)
       VALUES (?, ?, ?, ?, ?, 'Menunggu Disposisi Sekretaris', ?, ?, 'Diajukan ke Sekretaris')`,
      [ticketId, koperasiId, jenis, pelapor, telepon, today, ringkasan]
    );
    await addLog(conn, `Pengajuan ${jenis} #${ticketId}`, `${kop.nama} - Pelapor: ${pelapor}`, req.user.namaLengkap, "TPS");
    await conn.commit();

    res.status(201).json({ id: ticketId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Wewenang khusus Sekretaris: Disposisi ke BPKH (Pak Saefudin)
app.patch("/api/mediasi/:id/disposisi", requireAuth, requireRole("sekretaris"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const catatanDisposisi = cleanAndValidate(req.body.catatanDisposisi, { mode: "text", required: true, minLen: 8 }, "Catatan Instruksi Disposisi");

    await conn.beginTransaction();
    const [[cas]] = await conn.query(
      "SELECT m.id, m.status, k.nama FROM mediasi_cases m JOIN koperasi k ON k.id = m.koperasi_id WHERE m.id = ?",
      [id]
    );
    if (!cas) {
      const err = new Error("Kasus mediasi/hukum tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    if (cas.status !== "Diajukan ke Sekretaris") {
      const err = new Error("Kasus ini sudah didisposisikan sebelumnya.");
      err.statusCode = 400;
      throw err;
    }

    await conn.execute(
      `UPDATE mediasi_cases
       SET status = 'Disposisi Sekretaris ke BPKH',
           penanggung_jawab = 'Saefudin (BPKH)',
           catatan_disposisi = ?,
           disposisi_oleh = ?,
           disposisi_at = NOW()
       WHERE id = ?`,
      [catatanDisposisi, req.user.namaLengkap, id]
    );
    await addLog(conn, `Disposisi Sekretaris ke BPKH: #${id}`, `${cas.nama} - Ditugaskan ke Saefudin (BPKH)`, req.user.namaLengkap, "MIS");
    await conn.commit();

    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Wewenang khusus Unsur Bidang & Badan Khusus (BPKH): memproses kasus pasca-disposisi Sekretaris hingga Selesai
app.patch("/api/mediasi/:id/status", requireAuth, requireRole("bidang_bpkh"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const nextStatus = cleanAndValidate(req.body.status, { mode: "text", required: true }, "Status Kasus");
    const allowedNext = ["Diproses Tim BPKH", "Selesai"];
    if (!allowedNext.includes(nextStatus)) {
      const err = new Error("Status tindak lanjut tidak valid. Gunakan disposisi Sekretaris untuk tahap awal.");
      err.statusCode = 400;
      throw err;
    }
    const catatanProgres = cleanAndValidate(req.body.catatanProgres, { mode: "text", required: true, minLen: 6 }, "Catatan Penanganan BPKH");

    await conn.beginTransaction();
    const [[cas]] = await conn.query(
      "SELECT m.id, m.status, k.nama FROM mediasi_cases m JOIN koperasi k ON k.id = m.koperasi_id WHERE m.id = ?",
      [id]
    );
    if (!cas) {
      const err = new Error("Kasus tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    if (cas.status === "Diajukan ke Sekretaris") {
      const err = new Error("Kasus harus didisposisikan oleh Sekretaris DEKOPINDA terlebih dahulu.");
      err.statusCode = 400;
      throw err;
    }
    if (cas.status === "Selesai") {
      const err = new Error("Kasus ini sudah selesai ditangani.");
      err.statusCode = 400;
      throw err;
    }

    await conn.execute(
      "UPDATE mediasi_cases SET status = ?, catatan_progres = ? WHERE id = ?",
      [nextStatus, catatanProgres, id]
    );
    await addLog(conn, `Tindak lanjut BPKH #${id}: ${nextStatus}`, `${cas.nama} - ${catatanProgres.slice(0, 100)}`, req.user.namaLengkap, "MIS");
    await conn.commit();

    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ==================== DIKLAT & PESERTA ====================
app.post("/api/diklat", requireAuth, requireRole("admin_utama", "admin_pendamping", "bidang_bpkh"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const judul = cleanAndValidate(req.body.judul, { mode: "text", required: true, minLen: 6 }, "Judul Kegiatan");
    const unit = cleanAndValidate(req.body.unit, { mode: "text", required: true }, "Unit Penyelenggara");
    const tanggal = cleanAndValidate(req.body.tanggal, { mode: "text", required: true }, "Tanggal");
    const lokasi = cleanAndValidate(req.body.lokasi, { mode: "text", required: true, minLen: 5 }, "Lokasi");
    const pemateri = cleanAndValidate(req.body.pemateri, { mode: "letters", required: true, minLen: 3 }, "Nama Pemateri");
    const kuota = Number(cleanAndValidate(req.body.kuota, { mode: "numeric", required: true, minVal: 5, maxVal: 500 }, "Kuota"));

    await conn.beginTransaction();
    const newId = await nextSeqId(conn, "diklat_agendas", "DIK-", 3);

    await conn.execute(
      `INSERT INTO diklat_agendas (id, judul, unit, tanggal, lokasi, pemateri, kuota)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId, judul, unit, tanggal, lokasi, pemateri, kuota]
    );
    await addLog(conn, `Agenda ${unit} ditambahkan`, judul, req.user.namaLengkap, "TPS");
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.post("/api/diklat/:id/peserta", requireAuth, requireRole("admin_utama", "admin_pendamping", "bidang_bpkh", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const diklatId = req.params.id;
    const isAnggota = req.user.role === "anggota";
    const nama = cleanAndValidate(req.body.nama, { mode: "letters", required: true, minLen: 3 }, "Nama Peserta");
    const nik = cleanAndValidate(req.body.nik, { mode: "numeric", required: true, minLen: 16, maxLen: 16 }, "NIK");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor HP");
    const asalKoperasi = isAnggota && req.user.namaKoperasi
      ? req.user.namaKoperasi
      : cleanAndValidate(req.body.asalKoperasi, { mode: "text", required: true }, "Asal Koperasi");

    await conn.beginTransaction();
    const [[agenda]] = await conn.query("SELECT id, judul, kuota FROM diklat_agendas WHERE id = ?", [diklatId]);
    if (!agenda) {
      const err = new Error("Agenda diklat tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const [[{ cnt }]] = await conn.query("SELECT COUNT(*) AS cnt FROM diklat_peserta WHERE diklat_id = ?", [diklatId]);
    if (Number(cnt) >= Number(agenda.kuota)) {
      const err = new Error("Kuota peserta kegiatan ini sudah penuh.");
      err.statusCode = 400;
      throw err;
    }

    await conn.execute(
      `INSERT INTO diklat_peserta (diklat_id, nama, nik, telepon, asal_koperasi)
       VALUES (?, ?, ?, ?, ?)`,
      [diklatId, nama, nik, telepon, asalKoperasi]
    );
    await addLog(conn, `Peserta diklat terdaftar: ${nama}`, `${agenda.judul} (${asalKoperasi})`, req.user.namaLengkap, "TPS");
    await conn.commit();

    res.status(201).json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ==================== DIREKTORI USAHA JUK ====================
app.post("/api/juk", requireAuth, requireRole("admin_utama", "admin_pendamping", "bidang_bpkh", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const isAnggota = req.user.role === "anggota";
    const koperasiId = isAnggota
      ? req.user.koperasiId
      : cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi");
    const produk = cleanAndValidate(req.body.produk, { mode: "text", required: true, minLen: 4 }, "Nama Produk");
    const sektor = cleanAndValidate(req.body.sektor, { mode: "text", required: true }, "Sektor Usaha");
    const pic = cleanAndValidate(req.body.pic, { mode: "letters", required: true, minLen: 3 }, "Nama PIC");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor Telepon PIC");
    const nominal = Number(cleanAndValidate(req.body.nominal, { mode: "numeric", required: true, minVal: 500, maxVal: 1000000000 }, "Estimasi Harga"));

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const newId = await nextSeqId(conn, "juk_listings", "JUK-", 3);

    await conn.execute(
      `INSERT INTO juk_listings (id, koperasi_id, produk, sektor, pic, telepon, nominal)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId, koperasiId, produk, sektor, pic, telepon, nominal]
    );
    await addLog(conn, `Listing usaha JUK baru: ${produk}`, kop.nama, req.user.namaLengkap, "MIS");
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ==================== KEUANGAN SEDERHANA (NERACA & LRA) ====================
app.post("/api/keuangan", requireAuth, requireRole("admin_utama", "admin_pendamping"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const jenisCatatan = cleanAndValidate(req.body.jenisCatatan, { mode: "text", required: true }, "Jenis Catatan");
    const kelompok = ALLOWED_KEUANGAN_TYPES[jenisCatatan];
    if (!kelompok) {
      const err = new Error("Jenis catatan keuangan tidak valid.");
      err.statusCode = 400;
      throw err;
    }
    const namaItem = cleanAndValidate(req.body.namaItem, { mode: "text", required: true, minLen: 4 }, "Nama Item");
    const nominal = Number(cleanAndValidate(req.body.nominal, { mode: "numeric", required: true, minVal: 1000, maxVal: 100000000000 }, "Nominal Rupiah"));
    const tanggal = cleanAndValidate(req.body.tanggal, { mode: "text", required: true }, "Tanggal");

    await conn.beginTransaction();
    const newId = await nextSeqId(conn, "keuangan_records", "KEU-", 3);

    await conn.execute(
      `INSERT INTO keuangan_records (id, kelompok, jenis_catatan, nama_item, nominal, tanggal, dicatat_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId, kelompok, jenisCatatan, namaItem, nominal, tanggal, req.user.namaLengkap]
    );
    await addLog(
      conn,
      `Catatan ${kelompok} ditambahkan: ${namaItem}`,
      `${jenisCatatan} - Rp ${nominal.toLocaleString("id-ID")}`,
      req.user.namaLengkap,
      "TPS"
    );
    await conn.commit();

    res.status(201).json({ id: newId, kelompok });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ==================== RESET DATA DEMO (KHUSUS ADMIN UTAMA) ====================
app.post("/api/reset", requireAuth, requireRole("admin_utama"), async (_req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const total = await seedDatabase(conn);
    res.json({ ok: true, totalKoperasi: total });
  } catch (err) {
    next(err);
  } finally {
    conn.release();
  }
});

app.use((err, _req, res, _next) => {
  const code = err.statusCode || 500;
  res.status(code).json({ error: err.message || "Terjadi kesalahan pada server MySQL." });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`SIM-DEKOPINDA berjalan di http://localhost:${PORT} (MySQL: ${DB_CONFIG.host}:${DB_CONFIG.port}/${DB_CONFIG.database})`);
  });
}

module.exports = { app, cleanAndValidate };
