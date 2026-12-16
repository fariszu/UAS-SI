/**
 * server.js — Backend REST API MySQL + Static File Server untuk SIM-DEKOPINDA
 * Menggunakan prepared statements (?) dan validasi input ketat di sisi server.
 */
"use strict";

require("dotenv").config();

const path = require("path");
const express = require("express");
const mysql = require("mysql2/promise");
const { seedDatabase } = require("./scripts/seed");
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

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname)));

function cleanAndValidate(value, rules, label) {
  const raw = String(value == null ? "" : value).trim().replace(/\s{2,}/g, " ");
  const check = guard.validateFieldValue(raw, rules);
  if (!check.valid) {
    const err = new Error(`${label}: ${check.message}`);
    err.statusCode = 400;
    throw err;
  }
  return raw;
}

function formatLogTime(ts) {
  if (!ts) return "Baru saja";
  const str = String(ts);
  return str.slice(0, 16);
}

async function addLog(conn, title, sub) {
  await conn.execute(
    "INSERT INTO activity_logs (title, sub) VALUES (?, ?)",
    [String(title).slice(0, 200), String(sub).slice(0, 255)]
  );
}

async function fetchFullState(conn) {
  const [kopRows] = await conn.query(
    `SELECT id, nama, badan_hukum AS badanHukum, tahun_berdiri AS tahunBerdiri,
            kecamatan, jenis, ketua, telepon, jumlah_anggota AS jumlahAnggota,
            status_rat AS statusRAT, alamat
     FROM koperasi
     ORDER BY created_at DESC, id ASC`
  );

  const [ratRows] = await conn.query(
    `SELECT r.id, r.koperasi_id AS koperasiId, k.nama AS namaKoperasi, k.kecamatan,
            r.tanggal, r.waktu, r.lokasi, r.pengurus_hadir AS pengurusHadir, r.status
     FROM rat_schedules r
     JOIN koperasi k ON k.id = r.koperasi_id
     ORDER BY r.created_at DESC, r.tanggal ASC`
  );

  const [medRows] = await conn.query(
    `SELECT m.id, m.koperasi_id AS koperasiId, k.nama AS namaKoperasi,
            m.jenis, m.pelapor, m.telepon, m.penanggung_jawab AS penanggungJawab,
            m.tanggal, m.ringkasan, m.status
     FROM mediasi_cases m
     JOIN koperasi k ON k.id = m.koperasi_id
     ORDER BY m.created_at DESC, m.tanggal DESC`
  );

  const [dikRows] = await conn.query(
    `SELECT id, judul, unit, tanggal, lokasi, pemateri, kuota
     FROM diklat_agendas
     ORDER BY created_at DESC, tanggal ASC`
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
      nik: p.nik,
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
     ORDER BY j.created_at DESC`
  );

  const [logRows] = await conn.query(
    `SELECT title, sub, created_at AS createdAt
     FROM activity_logs
     ORDER BY id DESC
     LIMIT 12`
  );

  return {
    koperasi: kopRows.map(k => ({ ...k, jumlahAnggota: Number(k.jumlahAnggota) })),
    ratSchedules: ratRows,
    mediasiCases: medRows,
    diklatAgendas,
    jukListings: jukRows.map(j => ({ ...j, nominal: Number(j.nominal) })),
    activityLogs: logRows.map(l => ({
      title: l.title,
      sub: l.sub,
      time: formatLogTime(l.createdAt)
    }))
  };
}

// 1. Cek koneksi MySQL
app.get("/api/health", async (_req, res) => {
  try {
    await pool.query("SELECT 1");
    res.json({ ok: true, database: DB_CONFIG.database });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 2. Ambil seluruh state dari MySQL
app.get("/api/state", async (_req, res, next) => {
  try {
    const state = await fetchFullState(pool);
    res.json(state);
  } catch (err) {
    next(err);
  }
});

// 3. Tambah koperasi baru (TPS)
app.post("/api/koperasi", async (req, res, next) => {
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
    const [[{ cnt }]] = await conn.query("SELECT COUNT(*) AS cnt FROM koperasi");
    const newId = "KOP-" + String(Number(cnt) + 1).padStart(3, "0");

    await conn.execute(
      `INSERT INTO koperasi (id, nama, badan_hukum, tahun_berdiri, kecamatan, jenis, ketua, telepon, jumlah_anggota, status_rat, alamat)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, nama, badanHukum, tahunBerdiri, kecamatan, jenis, ketua, telepon, jumlahAnggota, statusRAT, alamat]
    );
    await addLog(conn, `Pendaftaran koperasi baru: ${nama}`, `ID ${newId} • Kec. ${kecamatan}`);
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 4. Edit profil koperasi (TPS)
app.put("/api/koperasi/:id", async (req, res, next) => {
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
    await addLog(conn, `Profil koperasi diperbarui: ${nama}`, `Kec. ${kecamatan} • Status RAT: ${statusRAT}`);
    await conn.commit();

    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 5. Tambah undangan RAT (TPS + MIS)
app.post("/api/rat", async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const koperasiId = cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi");
    const tanggal = cleanAndValidate(req.body.tanggal, { mode: "text", required: true }, "Tanggal RAT");
    const waktu = cleanAndValidate(req.body.waktu, { mode: "text", required: true }, "Waktu Mulai");
    const lokasi = cleanAndValidate(req.body.lokasi, { mode: "text", required: true, minLen: 5 }, "Lokasi RAT");
    const pengurusHadir = cleanAndValidate(req.body.pengurusHadir, { mode: "text", required: true }, "Pengurus Hadir");

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama, status_rat FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const [[{ cnt }]] = await conn.query("SELECT COUNT(*) AS cnt FROM rat_schedules");
    const newId = "RAT-" + String(Number(cnt) + 1).padStart(3, "0");

    await conn.execute(
      `INSERT INTO rat_schedules (id, koperasi_id, tanggal, waktu, lokasi, pengurus_hadir, status)
       VALUES (?, ?, ?, ?, ?, ?, 'Terjadwal')`,
      [newId, koperasiId, tanggal, waktu, lokasi, pengurusHadir]
    );
    if (kop.status_rat === "Belum RAT") {
      await conn.execute("UPDATE koperasi SET status_rat = 'Terjadwal' WHERE id = ?", [koperasiId]);
    }
    await addLog(conn, `Undangan RAT dijadwalkan: ${kop.nama}`, `Pendamping: ${pengurusHadir}`);
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 6. Tandai RAT selesai dihadiri -> otomatis update status koperasi ke Sudah RAT (EIS)
app.patch("/api/rat/:id/complete", async (req, res, next) => {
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
    await addLog(conn, `RAT selesai dihadiri: ${rat.nama}`, "Status diperbarui ke Sudah RAT (EIS diperbarui)");
    await conn.commit();

    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 7. Ajukan Mediasi / Bantuan Hukum
app.post("/api/mediasi", async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const koperasiId = cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi Terkait");
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Layanan");
    const pelapor = cleanAndValidate(req.body.pelapor, { mode: "letters", required: true, minLen: 3 }, "Nama Pelapor");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Telepon Pelapor");
    const penanggungJawab = cleanAndValidate(req.body.penanggungJawab, { mode: "text", required: true }, "Penanggung Jawab");
    const ringkasan = cleanAndValidate(req.body.ringkasan, { mode: "text", required: true, minLen: 12 }, "Ringkasan Permasalahan");

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const [[{ cnt }]] = await conn.query("SELECT COUNT(*) AS cnt FROM mediasi_cases");
    const ticketId = "MED-2026-" + String(Number(cnt) + 1).padStart(2, "0");
    const today = new Date().toISOString().slice(0, 10);

    await conn.execute(
      `INSERT INTO mediasi_cases (id, koperasi_id, jenis, pelapor, telepon, penanggung_jawab, tanggal, ringkasan, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Diajukan')`,
      [ticketId, koperasiId, jenis, pelapor, telepon, penanggungJawab, today, ringkasan]
    );
    await addLog(conn, `Pengajuan ${jenis} #${ticketId}`, `${kop.nama} • Pelapor: ${pelapor}`);
    await conn.commit();

    res.status(201).json({ id: ticketId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 8. Perbarui status kasus mediasi/hukum
app.patch("/api/mediasi/:id/status", async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const nextStatus = cleanAndValidate(req.body.status, { mode: "text", required: true }, "Status Kasus");
    if (!["Diajukan", "Diproses", "Selesai"].includes(nextStatus)) {
      const err = new Error("Status kasus tidak valid.");
      err.statusCode = 400;
      throw err;
    }

    await conn.beginTransaction();
    const [[cas]] = await conn.query(
      "SELECT m.id, k.nama FROM mediasi_cases m JOIN koperasi k ON k.id = m.koperasi_id WHERE m.id = ?",
      [id]
    );
    if (!cas) {
      const err = new Error("Kasus tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute("UPDATE mediasi_cases SET status = ? WHERE id = ?", [nextStatus, id]);
    await addLog(conn, `Status #${id} diperbarui ke ${nextStatus}`, cas.nama);
    await conn.commit();

    res.json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 9. Tambah agenda diklat / sosialisasi
app.post("/api/diklat", async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const judul = cleanAndValidate(req.body.judul, { mode: "text", required: true, minLen: 6 }, "Judul Kegiatan");
    const unit = cleanAndValidate(req.body.unit, { mode: "text", required: true }, "Unit Penyelenggara");
    const tanggal = cleanAndValidate(req.body.tanggal, { mode: "text", required: true }, "Tanggal");
    const lokasi = cleanAndValidate(req.body.lokasi, { mode: "text", required: true, minLen: 5 }, "Lokasi");
    const pemateri = cleanAndValidate(req.body.pemateri, { mode: "letters", required: true, minLen: 3 }, "Nama Pemateri");
    const kuota = Number(cleanAndValidate(req.body.kuota, { mode: "numeric", required: true, minVal: 5, maxVal: 500 }, "Kuota"));

    await conn.beginTransaction();
    const [[{ cnt }]] = await conn.query("SELECT COUNT(*) AS cnt FROM diklat_agendas");
    const newId = "DIK-" + String(Number(cnt) + 1).padStart(3, "0");

    await conn.execute(
      `INSERT INTO diklat_agendas (id, judul, unit, tanggal, lokasi, pemateri, kuota)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId, judul, unit, tanggal, lokasi, pemateri, kuota]
    );
    await addLog(conn, `Agenda ${unit} ditambahkan`, judul);
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 10. Tambah peserta diklat
app.post("/api/diklat/:id/peserta", async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const diklatId = req.params.id;
    const nama = cleanAndValidate(req.body.nama, { mode: "letters", required: true, minLen: 3 }, "Nama Peserta");
    const nik = cleanAndValidate(req.body.nik, { mode: "numeric", required: true, minLen: 16, maxLen: 16 }, "NIK");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor HP");
    const asalKoperasi = cleanAndValidate(req.body.asalKoperasi, { mode: "text", required: true }, "Asal Koperasi");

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
    await addLog(conn, `Peserta diklat terdaftar: ${nama}`, agenda.judul);
    await conn.commit();

    res.status(201).json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 11. Tambah listing Direktori JUK
app.post("/api/juk", async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const koperasiId = cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi");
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
    const [[{ cnt }]] = await conn.query("SELECT COUNT(*) AS cnt FROM juk_listings");
    const newId = "JUK-" + String(Number(cnt) + 1).padStart(3, "0");

    await conn.execute(
      `INSERT INTO juk_listings (id, koperasi_id, produk, sektor, pic, telepon, nominal)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [newId, koperasiId, produk, sektor, pic, telepon, nominal]
    );
    await addLog(conn, `Listing usaha JUK baru: ${produk}`, kop.nama);
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 12. Reset database ke 283 data awal demo
app.post("/api/reset", async (_req, res, next) => {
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
