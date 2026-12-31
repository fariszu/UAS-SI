/**
 * server.js — Backend REST API MySQL + Upload File Nyata + RBAC 4 Peran Utama (2025–2030)
 * SIM-DEKOPINDA Kabupaten Bandung (Prepared Statements + Validasi Ulang Server)
 */
"use strict";

require("dotenv").config();

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const express = require("express");
const mysql = require("mysql2/promise");
const { seedDatabase, hashPassword, verifyPassword } = require("./scripts/seed");
const guard = require("./js/validation");
const sharedData = require("./js/data");

const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = path.join(__dirname, "uploads");
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_FILE_EXTS = new Set([".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg", ".webp", ".gif"]);
const MIME_BY_EXT = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif"
};

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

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
const sessions = new Map();

const ALLOWED_JENIS_KOPERASI = ["Simpan Pinjam", "Konsumen", "Produsen", "Jasa"];
const ALLOWED_SUMBER_KOPERASI = ["Datang ke Kantor", "WhatsApp", "Papan Anggota", "Sekretariat"];
const ALLOWED_SUMBER_RAT = ["Web Online", "Surat Fisik / Kantor", "WhatsApp", "Inking System / Fisik"];
const ALLOWED_SUMBER_MEDIASI = ["Web Online", "Surat Fisik / Kantor", "WhatsApp"];
const ALLOWED_LPJ_OUTCOMES = ["LPJ Diterima", "LPJ Diterima dengan Catatan", "LPJ Tidak Diterima"];
const ALLOWED_MEDIASI_TYPES = ["Mediasi Konflik", "Bantuan Hukum"];
const ALLOWED_DIKLAT_UNITS = ["LAPENKOPDA", "BKWK", "BKPK"];
const ALLOWED_PESERTA_STATUS = ["Terdaftar", "Hadir", "Lulus"];
const ALLOWED_IURAN_TYPES = ["Iuran Wajib", "Dana Pendidikan", "Dana Pembangunan Daerah Kerja (DPDK)"];
const ALLOWED_KEUANGAN_TYPES = {
  "Harta (Aktiva)": "Neraca",
  "Utang (Kewajiban)": "Neraca",
  "Modal Anggota": "Neraca",
  "Pemasukan Pembinaan": "LRA",
  "Belanja Pembinaan": "LRA",
  "LRA - Realisasi Tahun Lalu": "LRA",
  "LRA - Rencana Tahun Depan": "LRA"
};
const RAT_BERHALANGAN_OPTION = sharedData.RAT_BERHALANGAN_OPTION;
const ALLOWED_UNSUR_PIMPINAN = sharedData.UNSUR_PIMPINAN_LIST;
const ALLOWED_RAT_PENUGASAN = sharedData.RAT_PENUGASAN_LIST;

app.use(express.json({ limit: "15mb" }));
app.use(express.static(path.join(__dirname)));

/* ==================== HELPERS: VALIDASI & FILE UPLOAD ==================== */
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

function sanitizeDisplayFilename(name) {
  const base = path.basename(String(name || "dokumen.pdf"));
  return base.replace(/[<>&"'/\\:*?|]/g, "_").replace(/\s{2,}/g, " ").trim().slice(0, 180) || "dokumen.pdf";
}

function saveUploadedFile(fileObj, options = {}) {
  const required = Boolean(options.required);
  const label = options.label || "Dokumen";
  if (!fileObj || !fileObj.data) {
    if (required) {
      const err = new Error(`${label}: Wajib memilih dan mengunggah file dokumen (PDF/Word/Gambar).`);
      err.statusCode = 400;
      throw err;
    }
    return null;
  }

  const displayName = sanitizeDisplayFilename(fileObj.name);
  const ext = path.extname(displayName).toLowerCase();
  if (!ALLOWED_FILE_EXTS.has(ext)) {
    const err = new Error(`${label}: Format file '${ext || "(tanpa ekstensi)"}' tidak didukung. Gunakan PDF, DOC, DOCX, atau gambar.`);
    err.statusCode = 400;
    throw err;
  }

  const dataStr = String(fileObj.data);
  const base64Part = dataStr.includes(",") ? dataStr.split(",").pop() : dataStr;
  const buf = Buffer.from(base64Part, "base64");
  if (!buf.length) {
    const err = new Error(`${label}: Isi file kosong atau rusak.`);
    err.statusCode = 400;
    throw err;
  }
  if (buf.length > MAX_FILE_BYTES) {
    const err = new Error(`${label}: Ukuran file melebihi batas maksimal 5 MB.`);
    err.statusCode = 400;
    throw err;
  }

  const storedName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const targetPath = path.join(UPLOAD_DIR, storedName);
  fs.writeFileSync(targetPath, buf);
  return { name: displayName, storedName, url: storedName, size: buf.length };
}

function escapePdfText(str) {
  return String(str || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function buildDemoPdfBuffer(filename) {
  const safeName = escapePdfText(filename);
  const streamText = [
    "BT",
    "/F1 16 Tf",
    "54 740 Td",
    "(SIM-DEKOPINDA KABUPATEN BANDUNG) Tj",
    "/F1 12 Tf",
    "0 -28 Td",
    "(Arsip Contoh / Demo Lampiran Digital) Tj",
    "0 -28 Td",
    `(Nama Dokumen: ${safeName}) Tj`,
    "0 -24 Td",
    "(Dokumen ini adalah pratinjau contoh untuk data awal sistem.) Tj",
    "0 -20 Td",
    "(File PDF/Word/Gambar yang Anda unggah melalui form akan disimpan) Tj",
    "0 -18 Td",
    "(secara nyata di folder server uploads/ dan dapat diunduh langsung.) Tj",
    "ET"
  ].join("\n");

  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 595 842] /Contents 5 0 R >> endobj\n",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    `5 0 obj << /Length ${Buffer.byteLength(streamText, "utf8")} >> stream\n${streamText}\nendstream endobj\n`
  ];

  let body = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(body, "utf8"));
    body += obj;
  }
  const xrefPos = Buffer.byteLength(body, "utf8");
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    body += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(body, "utf8");
}

function getBearerToken(req) {
  const auth = req.headers.authorization || "";
  if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
  if (req.query && typeof req.query.token === "string") return req.query.token.trim();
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
      return res.status(403).json({ error: "Akses ditolak (403 Forbidden). Peran Anda tidak memiliki wewenang untuk tindakan ini." });
    }
    next();
  };
}

function formatLogTime(ts) {
  if (!ts) return "Baru saja";
  return String(ts).slice(0, 16);
}

async function addLog(conn, title, sub, actor = "Sistem") {
  await conn.execute(
    "INSERT INTO activity_logs (title, sub, actor) VALUES (?, ?, ?)",
    [String(title).slice(0, 200), String(sub).slice(0, 255), String(actor).slice(0, 120)]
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

function coalesceFileUrl(col, urlCol) {
  return `COALESCE(NULLIF(${urlCol}, ''), CASE WHEN ${col} IS NOT NULL AND ${col} <> '-' THEN CONCAT('demo/', ${col}) ELSE NULL END)`;
}

/* ==================== AUTO-UPGRADE SKEMA IDEMPOTEN (MYSQL 8 & MARIADB) ==================== */
async function ensureColumn(conn, table, column, definitionSql) {
  const [rows] = await conn.query(
    `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  if (!rows.length) {
    await conn.query(`ALTER TABLE \`${table}\` ADD COLUMN ${definitionSql}`);
  }
}

async function ensureSchemaUpgrades() {
  const conn = await pool.getConnection();
  try {
    // 1. Koperasi: no_anggota & sumber_daftar baru
    await ensureColumn(conn, "koperasi", "no_anggota", "no_anggota VARCHAR(30) NULL AFTER id");
    await ensureColumn(conn, "koperasi", "bukti_badan_hukum_url", "bukti_badan_hukum_url VARCHAR(255) NULL");
    await conn.query("UPDATE koperasi SET no_anggota = badan_hukum WHERE no_anggota IS NULL OR no_anggota = ''");
    await conn.query("ALTER TABLE koperasi MODIFY COLUMN status_verifikasi ENUM('Aktif', 'Tidak Aktif', 'Menunggu Verifikasi', 'Ditolak') NOT NULL DEFAULT 'Aktif'");
    await conn.query("ALTER TABLE koperasi MODIFY COLUMN sumber_daftar ENUM('Sekretariat', 'Registrasi Online', 'Datang ke Kantor', 'WhatsApp', 'Papan Anggota') NOT NULL DEFAULT 'Papan Anggota'");

    // 2. Users: migrasi aman ke 4 peran utama ('ketua', 'sekretariat', 'bendahara', 'anggota')
    await conn.query("ALTER TABLE users MODIFY COLUMN role ENUM('ketua', 'sekretariat', 'bendahara', 'anggota', 'pimpinan', 'sekretaris', 'admin_utama', 'admin_pendamping', 'lapenkopda', 'juk', 'bkwk', 'bkpk', 'bpkh', 'penasehat') NOT NULL");
    await conn.query("DELETE FROM users WHERE role NOT IN ('ketua', 'sekretariat', 'bendahara', 'anggota')");

    const canonicalUsers = [
      ["ketua", hashPassword("Ketua@2026", "dekopinda_ktua"), "H. Juanda, M.M.", "Ketua DEKOPINDA", "ketua", null],
      ["sekretariat", hashPassword("Sekretariat@2026", "dekopinda_sekr"), "Sekretaris & Bagian Umum DEKOPINDA", "Sekretariat DEKOPINDA", "sekretariat", null],
      ["bendahara", hashPassword("Bendahara@2026", "dekopinda_bend"), "Bendahara DEKOPINDA", "Bendahara DEKOPINDA", "bendahara", null],
      ["rukunmekar", hashPassword("Anggota@2026", "dekopinda_angg"), "H. Endang Suryana", "Pengurus - KSP Rukun Mekar", "anggota", "KOP-133"]
    ];
    for (const [uname, phash, nama, jab, role, kopId] of canonicalUsers) {
      const [[exists]] = await conn.query("SELECT id FROM users WHERE username = ?", [uname]);
      if (!exists) {
        const uid = await nextSeqId(conn, "users", "USR-", 3);
        const safeKopId = kopId
          ? ((await conn.query("SELECT id FROM koperasi WHERE id = ?", [kopId]))[0][0] ? kopId : null)
          : null;
        await conn.execute(
          "INSERT INTO users (id, username, password_hash, nama_lengkap, jabatan, role, koperasi_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
          [uid, uname, phash, nama, jab, role, safeKopId]
        );
      }
    }
    await conn.query("ALTER TABLE users MODIFY COLUMN role ENUM('ketua', 'sekretariat', 'bendahara', 'anggota') NOT NULL");

    // 3. RAT Schedules: 4 status otomatis ke Ketua + hasil_lpj + sumber_berkas baru
    await ensureColumn(conn, "rat_schedules", "file_laporan_url", "file_laporan_url VARCHAR(255) NULL");
    await ensureColumn(conn, "rat_schedules", "hasil_lpj", "hasil_lpj ENUM('LPJ Diterima', 'LPJ Diterima dengan Catatan', 'LPJ Tidak Diterima') NULL");
    await ensureColumn(conn, "rat_schedules", "catatan_pembinaan", "catatan_pembinaan TEXT NULL");
    await ensureColumn(conn, "rat_schedules", "file_hasil_rat", "file_hasil_rat VARCHAR(200) NULL");
    await ensureColumn(conn, "rat_schedules", "file_hasil_rat_url", "file_hasil_rat_url VARCHAR(255) NULL");
    await ensureColumn(conn, "rat_schedules", "ditugaskan_ketua_oleh", "ditugaskan_ketua_oleh VARCHAR(120) NULL");
    await conn.query("ALTER TABLE rat_schedules MODIFY COLUMN sumber_berkas ENUM('Web Online', 'Surat Fisik / Kantor', 'WhatsApp', 'Inking System / Fisik') NOT NULL DEFAULT 'Web Online'");
    await conn.query("ALTER TABLE rat_schedules MODIFY COLUMN status ENUM('Terjadwal', 'Diterima Sekretaris', 'Menunggu Penugasan Ketua', 'Ditugaskan ke Pimpinan', 'Ditugaskan', 'Berhalangan - Menunggu Laporan', 'Selesai Hadir') NOT NULL DEFAULT 'Menunggu Penugasan Ketua'");
    await conn.query("UPDATE rat_schedules SET status = 'Menunggu Penugasan Ketua' WHERE status IN ('Terjadwal', 'Diterima Sekretaris')");
    await conn.query("UPDATE rat_schedules SET status = 'Ditugaskan' WHERE status = 'Ditugaskan ke Pimpinan'");
    await conn.query("ALTER TABLE rat_schedules MODIFY COLUMN status ENUM('Menunggu Penugasan Ketua', 'Ditugaskan', 'Berhalangan - Menunggu Laporan', 'Selesai Hadir') NOT NULL DEFAULT 'Menunggu Penugasan Ketua'");

    // 4. Mediasi Cases: 5 status otomatis ke Ketua + sumber_berkas
    await ensureColumn(conn, "mediasi_cases", "sumber_berkas", "sumber_berkas ENUM('Web Online', 'Surat Fisik / Kantor', 'WhatsApp') NOT NULL DEFAULT 'Web Online' AFTER jenis");
    await ensureColumn(conn, "mediasi_cases", "file_pengajuan", "file_pengajuan VARCHAR(200) NULL");
    await ensureColumn(conn, "mediasi_cases", "file_pengajuan_url", "file_pengajuan_url VARCHAR(255) NULL");
    await ensureColumn(conn, "mediasi_cases", "file_hasil", "file_hasil VARCHAR(200) NULL");
    await ensureColumn(conn, "mediasi_cases", "file_hasil_url", "file_hasil_url VARCHAR(255) NULL");
    await ensureColumn(conn, "mediasi_cases", "arahan_ketua", "arahan_ketua TEXT NULL");
    await ensureColumn(conn, "mediasi_cases", "arahan_ketua_oleh", "arahan_ketua_oleh VARCHAR(120) NULL");
    await ensureColumn(conn, "mediasi_cases", "alasan_eskalasi", "alasan_eskalasi TEXT NULL");
    await conn.query("ALTER TABLE mediasi_cases MODIFY COLUMN status ENUM('Diajukan', 'Disposisi Sekretaris', 'Diterima Sekretaris', 'Menunggu Arahan Ketua', 'Menunggu Keputusan Ketua', 'Ditangani Ketua', 'Diproses Pimpinan', 'Menunggu Eskalasi Ketua', 'Mediasi Pimpinan', 'Eskalasi ke BPKH', 'Disposisi BPKH', 'Eskalasi BPKH', 'Diproses BPKH', 'Selesai') NOT NULL DEFAULT 'Menunggu Keputusan Ketua'");
    await conn.query("UPDATE mediasi_cases SET status = 'Menunggu Keputusan Ketua' WHERE status IN ('Diajukan', 'Diterima Sekretaris', 'Menunggu Arahan Ketua')");
    await conn.query("UPDATE mediasi_cases SET status = 'Mediasi Pimpinan' WHERE status IN ('Ditangani Ketua', 'Diproses Pimpinan', 'Menunggu Eskalasi Ketua')");
    await conn.query("UPDATE mediasi_cases SET status = 'Eskalasi BPKH' WHERE status IN ('Disposisi Sekretaris', 'Eskalasi ke BPKH', 'Disposisi BPKH')");
    await conn.query("ALTER TABLE mediasi_cases MODIFY COLUMN status ENUM('Menunggu Keputusan Ketua', 'Mediasi Pimpinan', 'Eskalasi BPKH', 'Diproses BPKH', 'Selesai') NOT NULL DEFAULT 'Menunggu Keputusan Ketua'");

    // 5. Diklat Agendas: LAPENKOPDA, BKWK, BKPK + 'Disetujui / Dibuka'
    await conn.query("ALTER TABLE diklat_agendas MODIFY COLUMN unit ENUM('LAPENKOPDA', 'BKWK', 'BKPK', 'Advokasi') NOT NULL");
    await conn.query("UPDATE diklat_agendas SET unit = 'LAPENKOPDA' WHERE unit = 'Advokasi'");
    await conn.query("ALTER TABLE diklat_agendas MODIFY COLUMN unit ENUM('LAPENKOPDA', 'BKWK', 'BKPK') NOT NULL");
    await ensureColumn(conn, "diklat_agendas", "sasaran", "sasaran VARCHAR(200) NULL");
    await ensureColumn(conn, "diklat_agendas", "file_materi", "file_materi VARCHAR(200) NULL");
    await ensureColumn(conn, "diklat_agendas", "file_materi_url", "file_materi_url VARCHAR(255) NULL");
    await ensureColumn(conn, "diklat_agendas", "status_persetujuan", "status_persetujuan ENUM('Menunggu Persetujuan Ketua', 'Perlu Revisi', 'Disetujui & Dipublikasikan', 'Disetujui / Dibuka') NOT NULL DEFAULT 'Disetujui / Dibuka'");
    await conn.query("ALTER TABLE diklat_agendas MODIFY COLUMN status_persetujuan ENUM('Menunggu Persetujuan Ketua', 'Perlu Revisi', 'Disetujui & Dipublikasikan', 'Disetujui / Dibuka') NOT NULL DEFAULT 'Menunggu Persetujuan Ketua'");
    await conn.query("UPDATE diklat_agendas SET status_persetujuan = 'Disetujui / Dibuka' WHERE status_persetujuan = 'Disetujui & Dipublikasikan'");
    await conn.query("ALTER TABLE diklat_agendas MODIFY COLUMN status_persetujuan ENUM('Menunggu Persetujuan Ketua', 'Perlu Revisi', 'Disetujui / Dibuka') NOT NULL DEFAULT 'Menunggu Persetujuan Ketua'");
    await ensureColumn(conn, "diklat_agendas", "catatan_ketua", "catatan_ketua TEXT NULL");
    await ensureColumn(conn, "diklat_agendas", "disetujui_oleh", "disetujui_oleh VARCHAR(120) NULL");
    await ensureColumn(conn, "diklat_peserta", "status_kehadiran", "status_kehadiran ENUM('Terdaftar', 'Hadir', 'Lulus') NOT NULL DEFAULT 'Terdaftar'");

    // 6. JUK, Keuangan, Iuran
    await ensureColumn(conn, "juk_listings", "deskripsi", "deskripsi TEXT NULL");
    await ensureColumn(conn, "juk_listings", "catatan_kemitraan", "catatan_kemitraan TEXT NULL");
    await ensureColumn(conn, "juk_listings", "file_katalog", "file_katalog VARCHAR(200) NULL");
    await ensureColumn(conn, "juk_listings", "file_katalog_url", "file_katalog_url VARCHAR(255) NULL");
    await ensureColumn(conn, "juk_listings", "status_publikasi", "status_publikasi ENUM('Menunggu Tinjauan', 'Dipublikasikan', 'Ditolak') NOT NULL DEFAULT 'Dipublikasikan'");

    await conn.query("ALTER TABLE keuangan_records MODIFY COLUMN jenis_catatan ENUM('Harta (Aktiva)', 'Utang (Kewajiban)', 'Modal Anggota', 'Pemasukan Pembinaan', 'Belanja Pembinaan', 'LRA - Realisasi Tahun Lalu', 'LRA - Rencana Tahun Depan') NOT NULL");

    await ensureColumn(conn, "iuran_anggota", "bukti_transfer", "bukti_transfer VARCHAR(200) NULL");
    await ensureColumn(conn, "iuran_anggota", "bukti_transfer_url", "bukti_transfer_url VARCHAR(255) NULL");
    await ensureColumn(conn, "iuran_anggota", "catatan", "catatan VARCHAR(255) NULL");
    await ensureColumn(conn, "iuran_anggota", "status", "status ENUM('Menunggu Verifikasi', 'Terverifikasi', 'Ditolak') NOT NULL DEFAULT 'Terverifikasi'");
    await ensureColumn(conn, "iuran_anggota", "diverifikasi_oleh", "diverifikasi_oleh VARCHAR(120) NULL");

    // 7. Backfill URL pratinjau/unduh
    await conn.query("UPDATE koperasi SET bukti_badan_hukum_url = CONCAT('demo/', bukti_badan_hukum) WHERE (bukti_badan_hukum_url IS NULL OR bukti_badan_hukum_url = '') AND bukti_badan_hukum IS NOT NULL AND bukti_badan_hukum <> '-'");
    await conn.query("UPDATE rat_schedules SET file_laporan_url = CONCAT('demo/', file_laporan) WHERE (file_laporan_url IS NULL OR file_laporan_url = '') AND file_laporan IS NOT NULL AND file_laporan <> '-'");
    await conn.query("UPDATE rat_schedules SET file_hasil_rat_url = CONCAT('demo/', file_hasil_rat) WHERE (file_hasil_rat_url IS NULL OR file_hasil_rat_url = '') AND file_hasil_rat IS NOT NULL AND file_hasil_rat <> '-'");
    await conn.query("UPDATE mediasi_cases SET file_pengajuan_url = CONCAT('demo/', file_pengajuan) WHERE (file_pengajuan_url IS NULL OR file_pengajuan_url = '') AND file_pengajuan IS NOT NULL AND file_pengajuan <> '-'");
    await conn.query("UPDATE mediasi_cases SET file_hasil_url = CONCAT('demo/', file_hasil) WHERE (file_hasil_url IS NULL OR file_hasil_url = '') AND file_hasil IS NOT NULL AND file_hasil <> '-'");
    await conn.query("UPDATE diklat_agendas SET file_materi_url = CONCAT('demo/', file_materi) WHERE (file_materi_url IS NULL OR file_materi_url = '') AND file_materi IS NOT NULL AND file_materi <> '-'");
    await conn.query("UPDATE juk_listings SET file_katalog_url = CONCAT('demo/', file_katalog) WHERE (file_katalog_url IS NULL OR file_katalog_url = '') AND file_katalog IS NOT NULL AND file_katalog <> '-'");
    await conn.query("UPDATE iuran_anggota SET bukti_transfer_url = CONCAT('demo/', bukti_transfer) WHERE (bukti_transfer_url IS NULL OR bukti_transfer_url = '') AND bukti_transfer IS NOT NULL AND bukti_transfer <> '-'");
  } catch (err) {
    console.warn("Peringatan auto-upgrade skema (abaikan jika MySQL belum menyala):", err.message);
  } finally {
    conn.release();
  }
}

/* ==================== QUERY HELPERS ==================== */
async function queryKoperasiForUser(conn, user) {
  const isAnggota = user.role === "anggota";
  const [rows] = await conn.query(
    `SELECT id, COALESCE(NULLIF(no_anggota, ''), badan_hukum) AS noAnggota, nama,
            badan_hukum AS badanHukum, tahun_berdiri AS tahunBerdiri,
            kecamatan, desa_kelurahan AS desaKelurahan, jenis, ketua, telepon,
            jumlah_anggota AS jumlahAnggota, status_rat AS statusRAT, alamat,
            bukti_badan_hukum AS buktiBadanHukum,
            ${coalesceFileUrl("bukti_badan_hukum", "bukti_badan_hukum_url")} AS buktiBadanHukumUrl,
            status_verifikasi AS statusVerifikasi, sumber_daftar AS sumberDaftar,
            catatan_verifikasi AS catatanVerifikasi
     FROM koperasi
     WHERE ${isAnggota ? "id = ?" : "status_verifikasi IN ('Aktif', 'Tidak Aktif')"}
     ORDER BY id ASC`,
    isAnggota ? [user.koperasiId] : []
  );
  return rows.map(k => ({ ...k, jumlahAnggota: Number(k.jumlahAnggota) }));
}

async function queryPendingKoperasi(conn) {
  const [rows] = await conn.query(
    `SELECT id, COALESCE(NULLIF(no_anggota, ''), badan_hukum) AS noAnggota, nama,
            badan_hukum AS badanHukum, tahun_berdiri AS tahunBerdiri,
            kecamatan, desa_kelurahan AS desaKelurahan, jenis, ketua, telepon,
            jumlah_anggota AS jumlahAnggota, status_rat AS statusRAT, alamat,
            bukti_badan_hukum AS buktiBadanHukum,
            ${coalesceFileUrl("bukti_badan_hukum", "bukti_badan_hukum_url")} AS buktiBadanHukumUrl,
            status_verifikasi AS statusVerifikasi, sumber_daftar AS sumberDaftar,
            created_at AS createdAt
     FROM koperasi
     WHERE status_verifikasi = 'Menunggu Verifikasi'
     ORDER BY created_at DESC, id DESC`
  );
  return rows.map(k => ({ ...k, jumlahAnggota: Number(k.jumlahAnggota) }));
}

async function queryRatForUser(conn, user) {
  const isAnggota = user.role === "anggota";
  const [rows] = await conn.query(
    `SELECT r.id, r.koperasi_id AS koperasiId, k.nama AS namaKoperasi, k.kecamatan,
            r.nomor_surat AS nomorSurat, r.sumber_berkas AS sumberBerkas,
            r.file_laporan AS fileLaporan,
            ${coalesceFileUrl("r.file_laporan", "r.file_laporan_url")} AS fileLaporanUrl,
            r.tanggal, r.waktu, r.lokasi, r.pengurus_hadir AS pengurusHadir, r.status,
            r.hasil_lpj AS hasilLpj,
            r.catatan_pembinaan AS catatanPembinaan,
            r.file_hasil_rat AS fileHasilRat,
            ${coalesceFileUrl("r.file_hasil_rat", "r.file_hasil_rat_url")} AS fileHasilRatUrl,
            r.ditugaskan_ketua_oleh AS ditugaskanKetuaOleh
     FROM rat_schedules r
     LEFT JOIN koperasi k ON k.id = r.koperasi_id
     ${isAnggota ? "WHERE r.koperasi_id = ?" : ""}
     ORDER BY r.tanggal DESC, r.id DESC`,
    isAnggota ? [user.koperasiId] : []
  );
  return rows;
}

async function queryMediasiForUser(conn, user) {
  const isAnggota = user.role === "anggota";
  const [rows] = await conn.query(
    `SELECT m.id, m.koperasi_id AS koperasiId, k.nama AS namaKoperasi,
            m.jenis, COALESCE(m.sumber_berkas, 'Web Online') AS sumberBerkas,
            m.pelapor, m.jabatan_pelapor AS jabatanPelapor, m.telepon,
            m.penanggung_jawab AS penanggungJawab, m.tanggal, m.ringkasan,
            m.file_pengajuan AS filePengajuan,
            ${coalesceFileUrl("m.file_pengajuan", "m.file_pengajuan_url")} AS filePengajuanUrl,
            m.file_hasil AS fileHasil,
            ${coalesceFileUrl("m.file_hasil", "m.file_hasil_url")} AS fileHasilUrl,
            m.status, m.arahan_ketua AS arahanKetua, m.arahan_ketua_oleh AS arahanKetuaOleh,
            m.alasan_eskalasi AS alasanEskalasi, m.catatan_progres AS catatanProgres
     FROM mediasi_cases m
     LEFT JOIN koperasi k ON k.id = m.koperasi_id
     ${isAnggota ? "WHERE m.koperasi_id = ?" : ""}
     ORDER BY m.created_at DESC, m.tanggal DESC`,
    isAnggota ? [user.koperasiId] : []
  );
  return rows;
}

async function queryDiklatForUser(conn, user) {
  const isAnggota = user.role === "anggota";
  const [dikRows] = await conn.query(
    `SELECT id, judul, unit, sasaran, tanggal, lokasi, pemateri, kuota,
            file_materi AS fileMateri,
            ${coalesceFileUrl("file_materi", "file_materi_url")} AS fileMateriUrl,
            status_persetujuan AS statusPersetujuan, catatan_ketua AS catatanKetua,
            disetujui_oleh AS disetujuiOleh
     FROM diklat_agendas
     ${isAnggota ? "WHERE status_persetujuan = 'Disetujui / Dibuka'" : ""}
     ORDER BY tanggal ASC, id ASC`
  );

  const [pesRows] = await conn.query(
    `SELECT id, diklat_id AS diklatId, nama, nik, telepon,
            asal_koperasi AS asalKoperasi, status_kehadiran AS statusKehadiran
     FROM diklat_peserta
     ORDER BY id ASC`
  );

  const pesertaMap = {};
  const pesertaCountMap = {};
  const pesertaPendingMap = {};
  pesRows.forEach(p => {
    pesertaCountMap[p.diklatId] = (pesertaCountMap[p.diklatId] || 0) + 1;
    if (p.statusKehadiran === "Terdaftar") {
      pesertaPendingMap[p.diklatId] = (pesertaPendingMap[p.diklatId] || 0) + 1;
    }
    if (isAnggota && user.namaKoperasi && p.asalKoperasi !== user.namaKoperasi) {
      return;
    }
    if (!pesertaMap[p.diklatId]) pesertaMap[p.diklatId] = [];
    pesertaMap[p.diklatId].push({
      id: p.id,
      nama: p.nama,
      nik: isAnggota ? (String(p.nik).slice(0, 6) + "**********") : p.nik,
      telepon: p.telepon,
      asalKoperasi: p.asalKoperasi,
      statusKehadiran: p.statusKehadiran || "Terdaftar"
    });
  });

  return dikRows.map(d => ({
    id: d.id,
    judul: d.judul,
    unit: d.unit,
    sasaran: d.sasaran || "Pengurus & Anggota Koperasi",
    tanggal: d.tanggal,
    lokasi: d.lokasi,
    pemateri: d.pemateri,
    kuota: Number(d.kuota),
    fileMateri: d.fileMateri || null,
    fileMateriUrl: d.fileMateriUrl || null,
    statusPersetujuan: d.statusPersetujuan || "Disetujui / Dibuka",
    catatanKetua: d.catatanKetua || null,
    disetujuiOleh: d.disetujuiOleh || null,
    totalTerdaftar: pesertaCountMap[d.id] || 0,
    totalMenungguVerifikasi: pesertaPendingMap[d.id] || 0,
    peserta: pesertaMap[d.id] || []
  }));
}

async function queryJukForUser(conn, user) {
  const isAnggota = user.role === "anggota";
  const [rows] = await conn.query(
    `SELECT j.id, j.koperasi_id AS koperasiId, k.nama AS namaKoperasi, k.kecamatan,
            j.produk, j.sektor, j.pic, j.telepon, j.nominal,
            j.deskripsi, j.catatan_kemitraan AS catatanKemitraan,
            j.file_katalog AS fileKatalog,
            ${coalesceFileUrl("j.file_katalog", "j.file_katalog_url")} AS fileKatalogUrl,
            j.status_publikasi AS statusPublikasi
     FROM juk_listings j
     JOIN koperasi k ON k.id = j.koperasi_id
     ${isAnggota ? "WHERE j.status_publikasi = 'Dipublikasikan' OR j.koperasi_id = ?" : ""}
     ORDER BY FIELD(j.status_publikasi, 'Menunggu Tinjauan', 'Dipublikasikan', 'Ditolak'), j.created_at DESC, j.id DESC`,
    isAnggota ? [user.koperasiId] : []
  );
  return rows.map(j => ({ ...j, nominal: Number(j.nominal) }));
}

async function queryKeuangan(conn) {
  const [rows] = await conn.query(
    `SELECT id, kelompok, jenis_catatan AS jenisCatatan, nama_item AS namaItem,
            keterangan, nominal, tanggal, dicatat_oleh AS dicatatOleh
     FROM keuangan_records
     ORDER BY tanggal DESC, id DESC`
  );
  return rows.map(k => ({ ...k, nominal: Number(k.nominal) }));
}

async function queryIuranForUser(conn, user) {
  const isAnggota = user.role === "anggota";
  const [rows] = await conn.query(
    `SELECT i.id, i.koperasi_id AS koperasiId, k.nama AS namaKoperasi,
            i.jenis_iuran AS jenisIuran, i.bulan, i.tahun, i.nominal,
            i.tanggal_bayar AS tanggalBayar, i.dicatat_oleh AS dicatatOleh,
            i.bukti_transfer AS buktiTransfer,
            ${coalesceFileUrl("i.bukti_transfer", "i.bukti_transfer_url")} AS buktiTransferUrl,
            i.catatan, i.status, i.diverifikasi_oleh AS diverifikasiOleh
     FROM iuran_anggota i
     JOIN koperasi k ON k.id = i.koperasi_id
     ${isAnggota ? "WHERE i.koperasi_id = ?" : ""}
     ORDER BY FIELD(i.status, 'Menunggu Verifikasi', 'Terverifikasi', 'Ditolak'), i.tanggal_bayar DESC, i.id DESC`,
    isAnggota ? [user.koperasiId] : []
  );
  return rows.map(i => ({ ...i, nominal: Number(i.nominal), tahun: Number(i.tahun) }));
}

/* ==================== FETCH STATE SESUAI RBAC 4 PERAN ==================== */
async function fetchStateForUser(conn, user) {
  const role = user.role;
  const isOffice = ["ketua", "sekretariat"].includes(role);
  const isBendahara = role === "bendahara";
  const isAnggota = role === "anggota";

  const koperasi = await queryKoperasiForUser(conn, user);
  const pendingKoperasi = isOffice ? await queryPendingKoperasi(conn) : [];
  const ratSchedules = (isOffice || isAnggota) ? await queryRatForUser(conn, user) : [];
  const mediasiCases = (isOffice || isAnggota) ? await queryMediasiForUser(conn, user) : [];
  const diklatAgendas = (isOffice || isAnggota) ? await queryDiklatForUser(conn, user) : [];
  const jukListings = (isOffice || isAnggota) ? await queryJukForUser(conn, user) : [];
  const keuanganRecords = (isOffice || isBendahara) ? await queryKeuangan(conn) : [];
  const iuranAnggota = (isOffice || isBendahara || isAnggota) ? await queryIuranForUser(conn, user) : [];

  const [logRows] = (isOffice || isBendahara)
    ? await conn.query(
        `SELECT title, sub, actor, created_at AS createdAt
         FROM activity_logs
         ORDER BY id DESC
         LIMIT 20`
      )
    : [[]];

  return {
    user,
    koperasi,
    pendingKoperasi,
    ratSchedules,
    mediasiCases,
    diklatAgendas,
    jukListings,
    keuanganRecords,
    iuranAnggota,
    activityLogs: logRows.map(l => ({
      title: l.title,
      sub: l.sub,
      actor: l.actor,
      time: formatLogTime(l.createdAt)
    }))
  };
}

/* ==================== FILE PREVIEW & DOWNLOAD ==================== */
app.get("/api/files/demo/:filename", requireAuth, (req, res) => {
  const safeName = sanitizeDisplayFilename(req.params.filename);
  const pdfBuf = buildDemoPdfBuffer(safeName);
  const isDownload = req.query.download === "1";
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `${isDownload ? "attachment" : "inline"}; filename="${safeName.endsWith(".pdf") ? safeName : safeName + ".pdf"}"`);
  res.send(pdfBuf);
});

app.get("/api/files/:storedName", requireAuth, (req, res) => {
  const safeStored = path.basename(String(req.params.storedName || ""));
  if (!safeStored || safeStored.includes("..")) {
    return res.status(400).json({ error: "Nama file tidak valid." });
  }
  const fullPath = path.join(UPLOAD_DIR, safeStored);
  if (!fullPath.startsWith(UPLOAD_DIR) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: "File tidak ditemukan di server." });
  }
  const ext = path.extname(safeStored).toLowerCase();
  const mime = MIME_BY_EXT[ext] || "application/octet-stream";
  const isDownload = req.query.download === "1";
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Content-Type", mime);
  res.setHeader("Content-Disposition", `${isDownload ? "attachment" : "inline"}; filename="${safeStored}"`);
  res.sendFile(fullPath);
});

/* ==================== HEALTH & AUTH ==================== */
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

    await addLog(pool, `Masuk ke sistem: ${user.namaLengkap}`, user.jabatan, user.namaLengkap);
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
    await addLog(pool, `Keluar dari sistem: ${req.user.namaLengkap}`, req.user.jabatan, req.user.namaLengkap);
  } catch (_e) { /* Abaikan error log */ }
  res.json({ ok: true });
});

/* ==================== REGISTRASI PUBLIK & STATE ==================== */
app.post("/api/public/register-koperasi", async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const nama = cleanAndValidate(req.body.nama, { mode: "orgname", required: true, minLen: 4 }, "Nama Koperasi");
    const badanHukum = cleanAndValidate(req.body.badanHukum, { mode: "numeric", required: true, minLen: 6, maxLen: 16 }, "Nomor Badan Hukum");
    const tahunBerdiri = cleanAndValidate(req.body.tahunBerdiri, { mode: "numeric", required: true, minLen: 4, maxLen: 4, minVal: 1947, maxVal: 2026 }, "Tahun Berdiri");
    const kecamatan = cleanAndValidate(req.body.kecamatan, { mode: "text", required: true }, "Kecamatan");
    const desaKelurahan = cleanAndValidate(req.body.desaKelurahan, { mode: "letters", required: true, minLen: 3 }, "Desa / Kelurahan");
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Koperasi");
    if (!ALLOWED_JENIS_KOPERASI.includes(jenis)) {
      const err = new Error("Jenis koperasi harus Simpan Pinjam, Konsumen, Produsen, atau Jasa.");
      err.statusCode = 400;
      throw err;
    }
    const ketua = cleanAndValidate(req.body.ketua, { mode: "letters", required: true, minLen: 3 }, "Nama Ketua");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor Telepon");
    const jumlahAnggota = Number(cleanAndValidate(req.body.jumlahAnggota, { mode: "numeric", required: true, minVal: 1, maxVal: 50000 }, "Jumlah Anggota"));
    const alamat = cleanAndValidate(req.body.alamat, { mode: "text", required: true, minLen: 6 }, "Alamat Kantor");
    const uploaded = saveUploadedFile(req.body.buktiBadanHukumFile, { required: true, label: "Dokumen Legalitas (PDF)" });

    await conn.beginTransaction();
    const newId = await nextSeqId(conn, "koperasi", "KOP-", 3);

    await conn.execute(
      `INSERT INTO koperasi (id, no_anggota, nama, badan_hukum, tahun_berdiri, kecamatan, desa_kelurahan, jenis, ketua, telepon, jumlah_anggota, status_rat, alamat, bukti_badan_hukum, bukti_badan_hukum_url, status_verifikasi, sumber_daftar)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Belum RAT', ?, ?, ?, 'Menunggu Verifikasi', 'Registrasi Online')`,
      [newId, badanHukum, nama, badanHukum, tahunBerdiri, kecamatan, desaKelurahan, jenis, ketua, telepon, jumlahAnggota, alamat, uploaded.name, uploaded.url]
    );
    await addLog(conn, `Pendaftaran online masuk antrean: ${nama}`, `${newId} - Ds. ${desaKelurahan}, Kec. ${kecamatan}`, ketua);
    await conn.commit();

    res.status(201).json({ id: newId, statusVerifikasi: "Menunggu Verifikasi" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.get("/api/state", requireAuth, async (req, res, next) => {
  try {
    const state = await fetchStateForUser(pool, req.user);
    res.json(state);
  } catch (err) {
    next(err);
  }
});

/* ==================== ENDPOINT BACA MODUL (PENEGAKAN 403 LINTAS PERAN) ==================== */
app.get("/api/koperasi", requireAuth, async (req, res, next) => {
  try { res.json(await queryKoperasiForUser(pool, req.user)); } catch (err) { next(err); }
});
app.get("/api/rat", requireAuth, requireRole("ketua", "sekretariat", "anggota"), async (req, res, next) => {
  try { res.json(await queryRatForUser(pool, req.user)); } catch (err) { next(err); }
});
app.get("/api/mediasi", requireAuth, requireRole("ketua", "sekretariat", "anggota"), async (req, res, next) => {
  try { res.json(await queryMediasiForUser(pool, req.user)); } catch (err) { next(err); }
});
app.get("/api/diklat", requireAuth, requireRole("ketua", "sekretariat", "anggota"), async (req, res, next) => {
  try { res.json(await queryDiklatForUser(pool, req.user)); } catch (err) { next(err); }
});
app.get("/api/juk", requireAuth, requireRole("ketua", "sekretariat", "anggota"), async (req, res, next) => {
  try { res.json(await queryJukForUser(pool, req.user)); } catch (err) { next(err); }
});
app.get("/api/keuangan", requireAuth, requireRole("ketua", "sekretariat", "bendahara"), async (_req, res, next) => {
  try { res.json(await queryKeuangan(pool)); } catch (err) { next(err); }
});
app.get("/api/iuran", requireAuth, requireRole("ketua", "sekretariat", "bendahara", "anggota"), async (req, res, next) => {
  try { res.json(await queryIuranForUser(pool, req.user)); } catch (err) { next(err); }
});

/* ==================== MASTER DATA KOPERASI (Sekretariat Penuh; Anggota Edit Sendiri) ==================== */
app.post("/api/koperasi", requireAuth, requireRole("sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const nama = cleanAndValidate(req.body.nama, { mode: "orgname", required: true, minLen: 4 }, "Nama Koperasi");
    const badanHukum = cleanAndValidate(req.body.badanHukum, { mode: "numeric", required: true, minLen: 6, maxLen: 16 }, "Nomor Badan Hukum");
    const tahunBerdiri = cleanAndValidate(req.body.tahunBerdiri, { mode: "numeric", required: true, minLen: 4, maxLen: 4, minVal: 1947, maxVal: 2026 }, "Tahun Berdiri");
    const kecamatan = cleanAndValidate(req.body.kecamatan, { mode: "text", required: true }, "Kecamatan");
    const desaRaw = cleanAndValidate(req.body.desaKelurahan || "", { mode: "text", required: false }, "Desa / Kelurahan");
    const desaKelurahan = desaRaw || "-";
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Koperasi");
    if (!ALLOWED_JENIS_KOPERASI.includes(jenis)) {
      const err = new Error("Jenis koperasi tidak valid sesuai UU No. 25/1992.");
      err.statusCode = 400;
      throw err;
    }
    const sumberDaftar = cleanAndValidate(req.body.sumberDaftar || "Datang ke Kantor", { mode: "text", required: true }, "Sumber Pendaftaran");
    if (!ALLOWED_SUMBER_KOPERASI.includes(sumberDaftar)) {
      const err = new Error("Sumber pendaftaran kantor harus Datang ke Kantor, WhatsApp, atau Papan Anggota.");
      err.statusCode = 400;
      throw err;
    }
    const ketua = cleanAndValidate(req.body.ketua, { mode: "letters", required: true, minLen: 3 }, "Nama Ketua");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor Telepon");
    const jumlahAnggota = Number(cleanAndValidate(req.body.jumlahAnggota, { mode: "numeric", required: true, minVal: 1, maxVal: 50000 }, "Jumlah Anggota"));
    const statusRAT = ["Belum RAT", "Terjadwal", "Sudah RAT"].includes(req.body.statusRAT) ? req.body.statusRAT : "Belum RAT";
    const statusVerifikasi = req.body.statusVerifikasi === "Tidak Aktif" ? "Tidak Aktif" : "Aktif";
    const alamat = cleanAndValidate(req.body.alamat, { mode: "text", required: true, minLen: 6 }, "Alamat Kantor");
    const uploaded = saveUploadedFile(req.body.buktiBadanHukumFile, { required: false, label: "Dokumen Legalitas (PDF)" });

    await conn.beginTransaction();
    const newId = await nextSeqId(conn, "koperasi", "KOP-", 3);

    await conn.execute(
      `INSERT INTO koperasi (id, no_anggota, nama, badan_hukum, tahun_berdiri, kecamatan, desa_kelurahan, jenis, ketua, telepon, jumlah_anggota, status_rat, alamat, bukti_badan_hukum, bukti_badan_hukum_url, status_verifikasi, sumber_daftar, catatan_verifikasi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        newId, badanHukum, nama, badanHukum, tahunBerdiri, kecamatan, desaKelurahan, jenis, ketua, telepon,
        jumlahAnggota, statusRAT, alamat, uploaded ? uploaded.name : "-", uploaded ? uploaded.url : null,
        statusVerifikasi, sumberDaftar, `Diinput Sekretariat (${sumberDaftar}).`
      ]
    );
    await addLog(conn, `Input koperasi kantor (${sumberDaftar}): ${nama}`, `${newId} - Status ${statusVerifikasi}`, req.user.namaLengkap);
    await conn.commit();

    res.status(201).json({ id: newId });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.put("/api/koperasi/:id", requireAuth, requireRole("sekretariat", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const isAnggota = req.user.role === "anggota";
    if (isAnggota && req.user.koperasiId !== id) {
      return res.status(403).json({ error: "Akses ditolak (403 Forbidden). Pengurus Koperasi hanya dapat mengubah profil koperasinya sendiri." });
    }

    const nama = cleanAndValidate(req.body.nama, { mode: "orgname", required: true, minLen: 4 }, "Nama Koperasi");
    const badanHukum = cleanAndValidate(req.body.badanHukum, { mode: "numeric", required: true, minLen: 6, maxLen: 16 }, "Nomor Badan Hukum");
    const tahunBerdiri = cleanAndValidate(req.body.tahunBerdiri, { mode: "numeric", required: true, minLen: 4, maxLen: 4, minVal: 1947, maxVal: 2026 }, "Tahun Berdiri");
    const kecamatan = cleanAndValidate(req.body.kecamatan, { mode: "text", required: true }, "Kecamatan");
    const desaRaw = cleanAndValidate(req.body.desaKelurahan || "", { mode: "text", required: false }, "Desa / Kelurahan");
    const desaKelurahan = desaRaw || "-";
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Koperasi");
    if (!ALLOWED_JENIS_KOPERASI.includes(jenis)) {
      const err = new Error("Jenis koperasi tidak valid sesuai UU No. 25/1992.");
      err.statusCode = 400;
      throw err;
    }
    const ketua = cleanAndValidate(req.body.ketua, { mode: "letters", required: true, minLen: 3 }, "Nama Ketua");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor Telepon");
    const jumlahAnggota = Number(cleanAndValidate(req.body.jumlahAnggota, { mode: "numeric", required: true, minVal: 1, maxVal: 50000 }, "Jumlah Anggota"));
    const alamat = cleanAndValidate(req.body.alamat, { mode: "text", required: true, minLen: 6 }, "Alamat Kantor");
    const uploaded = saveUploadedFile(req.body.buktiBadanHukumFile, { required: false, label: "Dokumen Legalitas (PDF)" });

    await conn.beginTransaction();
    const [[existing]] = await conn.query(
      "SELECT id, no_anggota, status_rat, status_verifikasi, bukti_badan_hukum, bukti_badan_hukum_url FROM koperasi WHERE id = ?",
      [id]
    );
    if (!existing) {
      const err = new Error("Data koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }

    const nextStatusRat = isAnggota ? existing.status_rat : (["Belum RAT", "Terjadwal", "Sudah RAT"].includes(req.body.statusRAT) ? req.body.statusRAT : existing.status_rat);
    const nextStatusVer = isAnggota
      ? existing.status_verifikasi
      : (["Aktif", "Tidak Aktif"].includes(req.body.statusVerifikasi) ? req.body.statusVerifikasi : existing.status_verifikasi);
    const nextBukti = uploaded ? uploaded.name : existing.bukti_badan_hukum;
    const nextBuktiUrl = uploaded ? uploaded.url : existing.bukti_badan_hukum_url;
    const nextNoAnggota = existing.no_anggota || badanHukum;

    await conn.execute(
      `UPDATE koperasi
       SET no_anggota=?, nama=?, badan_hukum=?, tahun_berdiri=?, kecamatan=?, desa_kelurahan=?, jenis=?, ketua=?, telepon=?,
           jumlah_anggota=?, status_rat=?, alamat=?, bukti_badan_hukum=?, bukti_badan_hukum_url=?, status_verifikasi=?
       WHERE id=?`,
      [nextNoAnggota, nama, badanHukum, tahunBerdiri, kecamatan, desaKelurahan, jenis, ketua, telepon, jumlahAnggota, nextStatusRat, alamat, nextBukti, nextBuktiUrl, nextStatusVer, id]
    );
    await addLog(conn, `Profil koperasi diperbarui: ${nama}`, `Ds. ${desaKelurahan}, Kec. ${kecamatan} (${nextStatusVer})`, req.user.namaLengkap);
    await conn.commit();

    res.json({ ok: true, statusVerifikasi: nextStatusVer });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.patch("/api/koperasi/:id/status", requireAuth, requireRole("sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const nextStatus = req.body.statusVerifikasi === "Tidak Aktif" ? "Tidak Aktif" : "Aktif";
    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama FROM koperasi WHERE id = ?", [id]);
    if (!kop) {
      const err = new Error("Data koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute("UPDATE koperasi SET status_verifikasi = ? WHERE id = ?", [nextStatus, id]);
    await addLog(conn, `Status koperasi diubah ke ${nextStatus}: ${kop.nama}`, id, req.user.namaLengkap);
    await conn.commit();
    res.json({ ok: true, statusVerifikasi: nextStatus });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.patch("/api/koperasi/:id/verify", requireAuth, requireRole("sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const action = req.body.action === "reject" ? "reject" : "approve";
    const nextStatus = action === "approve" ? "Aktif" : "Ditolak";
    const catatan = action === "approve"
      ? `Disetujui oleh ${req.user.namaLengkap}`
      : `Ditolak oleh ${req.user.namaLengkap}`;

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama FROM koperasi WHERE id = ?", [id]);
    if (!kop) {
      const err = new Error("Data antrean koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute("UPDATE koperasi SET status_verifikasi = ?, catatan_verifikasi = ? WHERE id = ?", [nextStatus, catatan, id]);
    await addLog(conn, `Verifikasi koperasi ${nextStatus === "Aktif" ? "disetujui" : "ditolak"}: ${kop.nama}`, `${id} - ${catatan}`, req.user.namaLengkap);
    await conn.commit();

    res.json({ ok: true, statusVerifikasi: nextStatus });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/* ==================== ALUR RAT OTOMATIS KE KETUA ==================== */
app.post("/api/rat", requireAuth, requireRole("sekretariat", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const isAnggota = req.user.role === "anggota";
    const koperasiId = isAnggota
      ? req.user.koperasiId
      : cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi");
    const nomorSurat = cleanAndValidate(req.body.nomorSurat, { mode: "text", required: true, minLen: 3 }, "Nomor Surat Undangan");
    const sumberBerkas = isAnggota
      ? "Web Online"
      : cleanAndValidate(req.body.sumberBerkas || "Surat Fisik / Kantor", { mode: "text", required: true }, "Sumber Berkas");
    if (!ALLOWED_SUMBER_RAT.includes(sumberBerkas)) {
      const err = new Error("Sumber berkas RAT tidak valid.");
      err.statusCode = 400;
      throw err;
    }
    const uploaded = saveUploadedFile(req.body.fileLaporanFile, { required: isAnggota, label: "File Laporan / Scan Surat RAT (PDF/Word/Gambar)" });
    const tanggal = cleanAndValidate(req.body.tanggal, { mode: "text", required: true }, "Tanggal RAT");
    const waktu = cleanAndValidate(req.body.waktu, { mode: "text", required: true }, "Waktu Mulai");
    const lokasi = cleanAndValidate(req.body.lokasi, { mode: "text", required: true, minLen: 5 }, "Lokasi RAT");

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama, status_rat FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const newId = await nextSeqId(conn, "rat_schedules", "RAT-", 3);

    // Otomatis langsung masuk dengan status 'Menunggu Penugasan Ketua'
    await conn.execute(
      `INSERT INTO rat_schedules (id, koperasi_id, nomor_surat, sumber_berkas, file_laporan, file_laporan_url, tanggal, waktu, lokasi, pengurus_hadir, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Penugasan Ketua', 'Menunggu Penugasan Ketua')`,
      [newId, koperasiId, nomorSurat, sumberBerkas, uploaded ? uploaded.name : "-", uploaded ? uploaded.url : null, tanggal, waktu, lokasi]
    );
    if (kop.status_rat === "Belum RAT") {
      await conn.execute("UPDATE koperasi SET status_rat = 'Terjadwal' WHERE id = ?", [koperasiId]);
    }
    await addLog(
      conn,
      `Surat RAT otomatis masuk ke Ketua: ${kop.nama}`,
      `Surat ${nomorSurat} (${sumberBerkas})`,
      req.user.namaLengkap
    );
    await conn.commit();

    res.status(201).json({ id: newId, status: "Menunggu Penugasan Ketua" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Penunjukan Unsur Pimpinan RAT — KHUSUS KETUA
async function handleAssignRat(req, res, next) {
  const conn = await pool.getConnection();
  try {
    const ratId = String(req.params.id || "").trim();
    const pengurusHadirRaw = String(req.body.pengurusHadir || "").trim().replace(/\s{2,}/g, " ");
    const isBerhalangan = req.body.mode === "berhalangan" || pengurusHadirRaw === RAT_BERHALANGAN_OPTION;
    const pengurusHadir = isBerhalangan ? RAT_BERHALANGAN_OPTION : pengurusHadirRaw;
    if (!ALLOWED_RAT_PENUGASAN.includes(pengurusHadir)) {
      const err = new Error("Pilihan Unsur Pimpinan RAT harus berasal dari daftar resmi Struktur Organisasi 2025–2030.");
      err.statusCode = 400;
      throw err;
    }
    const nextStatus = isBerhalangan ? "Berhalangan - Menunggu Laporan" : "Ditugaskan";
    const catatanPembinaan = req.body.catatanPembinaan
      ? cleanAndValidate(req.body.catatanPembinaan, { mode: "text", required: false }, "Catatan Ketua")
      : "";

    await conn.beginTransaction();
    const [[rat]] = await conn.query(
      "SELECT r.id, r.status, COALESCE(k.nama, r.koperasi_id) AS nama FROM rat_schedules r LEFT JOIN koperasi k ON k.id = r.koperasi_id WHERE r.id = ?",
      [ratId]
    );
    if (!rat) {
      const err = new Error(`Jadwal RAT '${ratId}' tidak ditemukan di database.`);
      err.statusCode = 404;
      throw err;
    }
    if (rat.status === "Selesai Hadir") {
      const err = new Error("RAT ini sudah selesai dihadiri/dilaporkan.");
      err.statusCode = 400;
      throw err;
    }
    await conn.execute(
      "UPDATE rat_schedules SET status = ?, pengurus_hadir = ?, ditugaskan_ketua_oleh = ?, catatan_pembinaan = COALESCE(NULLIF(?, ''), catatan_pembinaan) WHERE id = ?",
      [nextStatus, pengurusHadir, req.user.namaLengkap, catatanPembinaan, ratId]
    );
    await addLog(
      conn,
      isBerhalangan ? `RAT ditandai seluruh pimpinan berhalangan: ${rat.nama}` : `Ketua menunjuk Unsur Pimpinan RAT: ${rat.nama}`,
      pengurusHadir,
      req.user.namaLengkap
    );
    await conn.commit();
    res.json({ ok: true, id: ratId, status: nextStatus, pengurusHadir });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
}

app.patch("/api/rat/:id/assign", requireAuth, requireRole("ketua"), handleAssignRat);
app.post("/api/rat/:id/assign", requireAuth, requireRole("ketua"), handleAssignRat);

// Sekretariat mencatat hasil kehadiran Unsur Pimpinan sepulang dari lapangan
app.patch("/api/rat/:id/complete", requireAuth, requireRole("sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const ratId = String(req.params.id || "").trim();
    const hasilLpj = cleanAndValidate(req.body.hasilLpj || "LPJ Diterima", { mode: "text", required: true }, "Hasil LPJ RAT");
    if (!ALLOWED_LPJ_OUTCOMES.includes(hasilLpj)) {
      const err = new Error("Hasil LPJ harus LPJ Diterima, LPJ Diterima dengan Catatan, atau LPJ Tidak Diterima.");
      err.statusCode = 400;
      throw err;
    }
    const catatanPembinaan = cleanAndValidate(req.body.catatanPembinaan, { mode: "text", required: true, minLen: 5 }, "Catatan Hasil Pembinaan");
    const uploaded = saveUploadedFile(req.body.fileHasilRatFile, { required: false, label: "Notulen / Laporan Hasil RAT" });

    await conn.beginTransaction();
    const [[rat]] = await conn.query(
      "SELECT r.id, r.koperasi_id, r.status, r.file_hasil_rat, r.file_hasil_rat_url, COALESCE(k.nama, r.koperasi_id) AS nama FROM rat_schedules r LEFT JOIN koperasi k ON k.id = r.koperasi_id WHERE r.id = ?",
      [ratId]
    );
    if (!rat) {
      const err = new Error("Jadwal RAT tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    if (rat.status !== "Ditugaskan") {
      const err = new Error("Hasil kehadiran lapangan hanya dapat dicatat untuk RAT berstatus Ditugaskan.");
      err.statusCode = 400;
      throw err;
    }
    await conn.execute(
      "UPDATE rat_schedules SET status = 'Selesai Hadir', hasil_lpj = ?, catatan_pembinaan = ?, file_hasil_rat = ?, file_hasil_rat_url = ? WHERE id = ?",
      [hasilLpj, catatanPembinaan, uploaded ? uploaded.name : rat.file_hasil_rat, uploaded ? uploaded.url : rat.file_hasil_rat_url, ratId]
    );
    await conn.execute("UPDATE koperasi SET status_rat = 'Sudah RAT' WHERE id = ?", [rat.koperasi_id]);
    await addLog(conn, `Hasil kehadiran RAT dicatat: ${rat.nama}`, `${hasilLpj} — ${catatanPembinaan}`, req.user.namaLengkap);
    await conn.commit();

    res.json({ ok: true, status: "Selesai Hadir", hasilLpj });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Pengurus Koperasi (own) atau Sekretariat (luar web) mengunggah Laporan Hasil RAT + hasil LPJ
app.patch("/api/rat/:id/report", requireAuth, requireRole("anggota", "sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const ratId = String(req.params.id || "").trim();
    const hasilLpj = cleanAndValidate(req.body.hasilLpj || "LPJ Diterima", { mode: "text", required: true }, "Hasil LPJ RAT");
    if (!ALLOWED_LPJ_OUTCOMES.includes(hasilLpj)) {
      const err = new Error("Hasil LPJ harus LPJ Diterima, LPJ Diterima dengan Catatan, atau LPJ Tidak Diterima.");
      err.statusCode = 400;
      throw err;
    }
    const uploaded = saveUploadedFile(req.body.fileHasilRatFile, { required: true, label: "Laporan Hasil RAT (PDF/Word/Gambar)" });
    const catatanPembinaan = req.body.catatanPembinaan
      ? cleanAndValidate(req.body.catatanPembinaan, { mode: "text", required: false }, "Catatan Hasil RAT")
      : `Laporan hasil RAT diterima (${hasilLpj}).`;

    await conn.beginTransaction();
    const [[rat]] = await conn.query(
      "SELECT r.id, r.koperasi_id, r.status, COALESCE(k.nama, r.koperasi_id) AS nama FROM rat_schedules r LEFT JOIN koperasi k ON k.id = r.koperasi_id WHERE r.id = ?",
      [ratId]
    );
    if (!rat) {
      const err = new Error("Jadwal RAT tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    if (req.user.role === "anggota" && req.user.koperasiId !== rat.koperasi_id) {
      return res.status(403).json({ error: "Akses ditolak (403 Forbidden). Anda hanya dapat mengunggah laporan RAT koperasi Anda sendiri." });
    }
    await conn.execute(
      "UPDATE rat_schedules SET status = 'Selesai Hadir', hasil_lpj = ?, file_hasil_rat = ?, file_hasil_rat_url = ?, catatan_pembinaan = ? WHERE id = ?",
      [hasilLpj, uploaded.name, uploaded.url, catatanPembinaan, ratId]
    );
    await conn.execute("UPDATE koperasi SET status_rat = 'Sudah RAT' WHERE id = ?", [rat.koperasi_id]);
    await addLog(conn, `Laporan Hasil RAT diterima: ${rat.nama}`, `${hasilLpj} — ${uploaded.name}`, req.user.namaLengkap);
    await conn.commit();
    res.json({ ok: true, status: "Selesai Hadir", hasilLpj });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/* ==================== ALUR MEDIASI & BPKH OTOMATIS KE KETUA ==================== */
app.post("/api/mediasi", requireAuth, requireRole("sekretariat", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const isAnggota = req.user.role === "anggota";
    const koperasiId = isAnggota
      ? req.user.koperasiId
      : cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi Terkait");
    const jenis = cleanAndValidate(req.body.jenis, { mode: "text", required: true }, "Jenis Layanan");
    if (!ALLOWED_MEDIASI_TYPES.includes(jenis)) {
      const err = new Error("Jenis layanan harus Mediasi Konflik atau Bantuan Hukum.");
      err.statusCode = 400;
      throw err;
    }
    const sumberBerkas = isAnggota
      ? "Web Online"
      : cleanAndValidate(req.body.sumberBerkas || "Surat Fisik / Kantor", { mode: "text", required: true }, "Sumber Surat");
    if (!ALLOWED_SUMBER_MEDIASI.includes(sumberBerkas)) {
      const err = new Error("Sumber surat mediasi tidak valid.");
      err.statusCode = 400;
      throw err;
    }
    const pelapor = cleanAndValidate(req.body.pelapor, { mode: "letters", required: true, minLen: 3 }, "Nama Pelapor (Pengurus Koperasi)");
    const jabatanPelapor = cleanAndValidate(req.body.jabatanPelapor || "Pengurus Koperasi", { mode: "text", required: true, minLen: 3 }, "Jabatan Pelapor di Koperasi");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Telepon Pelapor");
    const ringkasan = cleanAndValidate(req.body.ringkasan, { mode: "text", required: true, minLen: 12 }, "Ringkasan Permasalahan");
    const uploaded = saveUploadedFile(req.body.filePengajuanFile, { required: true, label: "Berkas Pendukung / Scan Surat (PDF/Word/Gambar)" });

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const ticketId = await nextSeqId(conn, "mediasi_cases", "MED-2026-", 2);
    const today = new Date().toISOString().slice(0, 10);

    // Otomatis langsung masuk ke Ketua dengan status 'Menunggu Keputusan Ketua'
    await conn.execute(
      `INSERT INTO mediasi_cases (id, koperasi_id, jenis, sumber_berkas, pelapor, jabatan_pelapor, telepon, penanggung_jawab, tanggal, ringkasan, file_pengajuan, file_pengajuan_url, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'Menunggu Keputusan Ketua', ?, ?, ?, ?, 'Menunggu Keputusan Ketua')`,
      [ticketId, koperasiId, jenis, sumberBerkas, pelapor, jabatanPelapor, telepon, today, ringkasan, uploaded.name, uploaded.url]
    );
    await addLog(
      conn,
      `Pengajuan ${jenis} #${ticketId} otomatis masuk ke Ketua`,
      `${kop.nama} (${sumberBerkas}) - ${pelapor} (${jabatanPelapor})`,
      req.user.namaLengkap
    );
    await conn.commit();

    res.status(201).json({ id: ticketId, status: "Menunggu Keputusan Ketua" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Keputusan Ketua: tunjuk Unsur Pimpinan (Mediasi Pimpinan) ATAU Eskalasi BPKH (Saefudin — BPKH)
app.patch("/api/mediasi/:id/chair-action", requireAuth, requireRole("ketua"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const action = String(req.body.action || "");
    const arahanKetua = cleanAndValidate(req.body.arahanKetua, { mode: "text", required: true, minLen: 6 }, "Arahan / Keputusan Ketua");

    let nextStatus = "";
    let pj = "";
    let alasanEskalasi = null;
    if (action === "delegate_pimpinan") {
      nextStatus = "Mediasi Pimpinan";
      pj = String(req.body.penanggungJawab || "").trim().replace(/\s{2,}/g, " ");
      if (!ALLOWED_UNSUR_PIMPINAN.includes(pj)) {
        const err = new Error("Unsur Pimpinan harus dipilih dari daftar resmi Struktur Organisasi 2025–2030.");
        err.statusCode = 400;
        throw err;
      }
    } else if (action === "escalate_bpkh") {
      nextStatus = "Eskalasi BPKH";
      pj = "Saefudin — BPKH";
      alasanEskalasi = arahanKetua;
    } else {
      const err = new Error("Pilihan keputusan Ketua tidak valid.");
      err.statusCode = 400;
      throw err;
    }

    await conn.beginTransaction();
    const [[cas]] = await conn.query(
      "SELECT m.id, m.status, COALESCE(k.nama, m.koperasi_id) AS nama FROM mediasi_cases m LEFT JOIN koperasi k ON k.id = m.koperasi_id WHERE m.id = ?",
      [id]
    );
    if (!cas) {
      const err = new Error("Kasus mediasi/hukum tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    if (!["Menunggu Keputusan Ketua", "Mediasi Pimpinan"].includes(cas.status)) {
      const err = new Error(`Status kasus saat ini (${cas.status}) tidak dapat diputuskan ulang oleh Ketua.`);
      err.statusCode = 400;
      throw err;
    }

    await conn.execute(
      `UPDATE mediasi_cases
       SET status = ?, penanggung_jawab = ?, arahan_ketua = ?, arahan_ketua_oleh = ?,
           alasan_eskalasi = COALESCE(?, alasan_eskalasi)
       WHERE id = ?`,
      [nextStatus, pj, arahanKetua, req.user.namaLengkap, alasanEskalasi, id]
    );
    await addLog(conn, `Keputusan Ketua #${id}: ${nextStatus}`, `${cas.nama} - ${pj}`, req.user.namaLengkap);
    await conn.commit();
    res.json({ ok: true, status: nextStatus, penanggungJawab: pj });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Sekretariat mencatat progres lapangan Unsur Pimpinan maupun Tim BPKH (Saefudin), Diproses BPKH, dan Berita Acara -> Selesai
app.patch("/api/mediasi/:id/progress", requireAuth, requireRole("sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const nextStatus = cleanAndValidate(req.body.status, { mode: "text", required: true }, "Status Progres");
    const catatanProgres = cleanAndValidate(req.body.catatanProgres, { mode: "text", required: true, minLen: 6 }, "Catatan Progres / Berita Acara");

    await conn.beginTransaction();
    const [[cas]] = await conn.query(
      "SELECT m.id, m.status, m.file_hasil, m.file_hasil_url, COALESCE(k.nama, m.koperasi_id) AS nama FROM mediasi_cases m LEFT JOIN koperasi k ON k.id = m.koperasi_id WHERE m.id = ?",
      [id]
    );
    if (!cas) {
      const err = new Error("Kasus mediasi/hukum tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    if (cas.status === "Menunggu Keputusan Ketua") {
      return res.status(403).json({ error: "Penunjukan Unsur Pimpinan atau eskalasi ke BPKH adalah wewenang Ketua." });
    }
    if (cas.status === "Selesai") {
      const err = new Error("Kasus ini sudah ditutup (Selesai).");
      err.statusCode = 400;
      throw err;
    }
    if (!["Mediasi Pimpinan", "Diproses BPKH", "Selesai"].includes(nextStatus)) {
      const err = new Error("Status progres tidak valid.");
      err.statusCode = 400;
      throw err;
    }
    if (nextStatus === "Diproses BPKH" && !["Eskalasi BPKH", "Diproses BPKH"].includes(cas.status)) {
      const err = new Error("Status Diproses BPKH hanya berlaku setelah Ketua menetapkan Eskalasi BPKH.");
      err.statusCode = 403;
      throw err;
    }

    const uploaded = saveUploadedFile(req.body.fileHasilFile, {
      required: nextStatus === "Selesai",
      label: "Berita Acara Penyelesaian (PDF/Word/Gambar)"
    });
    const nextFileHasil = uploaded ? uploaded.name : cas.file_hasil;
    const nextFileHasilUrl = uploaded ? uploaded.url : cas.file_hasil_url;

    await conn.execute(
      "UPDATE mediasi_cases SET status = ?, catatan_progres = ?, file_hasil = ?, file_hasil_url = ? WHERE id = ?",
      [nextStatus, catatanProgres, nextFileHasil, nextFileHasilUrl, id]
    );
    await addLog(conn, `Progres lapangan #${id}: ${nextStatus}`, cas.nama, req.user.namaLengkap);
    await conn.commit();
    res.json({ ok: true, status: nextStatus });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/* ==================== ALUR DIKLAT (LAPENKOPDA, BKWK, BKPK) ==================== */
app.post("/api/diklat", requireAuth, requireRole("sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const judul = cleanAndValidate(req.body.judul, { mode: "text", required: true, minLen: 6 }, "Judul Kegiatan");
    const unit = cleanAndValidate(req.body.unit, { mode: "text", required: true }, "Lembaga Penyelenggara");
    if (!ALLOWED_DIKLAT_UNITS.includes(unit)) {
      const err = new Error("Lembaga penyelenggara harus LAPENKOPDA, BKWK, atau BKPK.");
      err.statusCode = 400;
      throw err;
    }
    const sasaran = req.body.sasaran
      ? cleanAndValidate(req.body.sasaran, { mode: "text", required: false }, "Sasaran / Sumber Usulan")
      : (unit === "BKPK" ? "Badan Komunikasi Pemuda Koperasi — Siswa SMA, Mahasiswa & Pemuda Koperasi" : "Pengurus & Anggota Koperasi");
    const tanggal = cleanAndValidate(req.body.tanggal, { mode: "text", required: true }, "Tanggal");
    const lokasi = cleanAndValidate(req.body.lokasi, { mode: "text", required: true, minLen: 5 }, "Lokasi");
    const pemateri = cleanAndValidate(req.body.pemateri, { mode: "letters", required: true, minLen: 3 }, "Nama Pemateri");
    const kuota = Number(cleanAndValidate(req.body.kuota, { mode: "numeric", required: true, minVal: 5, maxVal: 500 }, "Kuota"));
    const uploaded = saveUploadedFile(req.body.fileMateriFile, { required: false, label: "Materi / Proposal Kegiatan (PDF/Word)" });

    await conn.beginTransaction();
    const newId = await nextSeqId(conn, "diklat_agendas", "DIK-", 3);

    await conn.execute(
      `INSERT INTO diklat_agendas (id, judul, unit, sasaran, tanggal, lokasi, pemateri, kuota, file_materi, file_materi_url, status_persetujuan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Persetujuan Ketua')`,
      [newId, judul, unit, sasaran, tanggal, lokasi, pemateri, kuota, uploaded ? uploaded.name : null, uploaded ? uploaded.url : null]
    );
    await addLog(conn, `Usulan agenda ${unit} otomatis masuk ke Ketua`, judul, req.user.namaLengkap);
    await conn.commit();

    res.status(201).json({ id: newId, statusPersetujuan: "Menunggu Persetujuan Ketua" });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// Persetujuan Ketua -> 'Disetujui / Dibuka' atau 'Perlu Revisi'
app.patch("/api/diklat/:id/approve", requireAuth, requireRole("ketua"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const statusPersetujuan = req.body.statusPersetujuan === "Perlu Revisi" ? "Perlu Revisi" : "Disetujui / Dibuka";
    const catatanKetua = req.body.catatanKetua
      ? cleanAndValidate(req.body.catatanKetua, { mode: "text", required: false }, "Catatan Ketua")
      : (statusPersetujuan === "Disetujui / Dibuka" ? "Disetujui dan dibuka untuk pendaftaran." : "Mohon sesuaikan materi atau jadwal.");

    await conn.beginTransaction();
    const [[agenda]] = await conn.query("SELECT id, unit, judul FROM diklat_agendas WHERE id = ?", [id]);
    if (!agenda) {
      const err = new Error("Agenda diklat tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute(
      "UPDATE diklat_agendas SET status_persetujuan = ?, catatan_ketua = ?, disetujui_oleh = ? WHERE id = ?",
      [statusPersetujuan, catatanKetua, req.user.namaLengkap, id]
    );
    await addLog(conn, `Keputusan Ketua agenda ${agenda.unit}: ${statusPersetujuan}`, agenda.judul, req.user.namaLengkap);
    await conn.commit();
    res.json({ ok: true, statusPersetujuan });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.post("/api/diklat/:id/peserta", requireAuth, requireRole("sekretariat", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const diklatId = req.params.id;
    const isAnggota = req.user.role === "anggota";
    const nama = cleanAndValidate(req.body.nama, { mode: "letters", required: true, minLen: 3 }, "Nama Peserta");
    const nik = cleanAndValidate(req.body.nik, { mode: "numeric", required: true, minLen: 16, maxLen: 16 }, "NIK");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor HP");
    const asalKoperasi = isAnggota && req.user.namaKoperasi
      ? req.user.namaKoperasi
      : cleanAndValidate(req.body.asalKoperasi, { mode: "text", required: true, minLen: 3 }, "Asal Koperasi / Sekolah / Kampus");

    await conn.beginTransaction();
    const [[agenda]] = await conn.query("SELECT id, judul, unit, kuota, status_persetujuan FROM diklat_agendas WHERE id = ?", [diklatId]);
    if (!agenda) {
      const err = new Error("Agenda diklat tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    if (isAnggota && agenda.status_persetujuan !== "Disetujui / Dibuka") {
      return res.status(403).json({ error: "Agenda ini belum disetujui Ketua untuk pendaftaran." });
    }

    const [[{ cnt }]] = await conn.query("SELECT COUNT(*) AS cnt FROM diklat_peserta WHERE diklat_id = ?", [diklatId]);
    if (Number(cnt) >= Number(agenda.kuota)) {
      const err = new Error("Kuota peserta kegiatan ini sudah penuh.");
      err.statusCode = 400;
      throw err;
    }

    await conn.execute(
      `INSERT INTO diklat_peserta (diklat_id, nama, nik, telepon, asal_koperasi, status_kehadiran)
       VALUES (?, ?, ?, ?, ?, 'Terdaftar')`,
      [diklatId, nama, nik, telepon, asalKoperasi]
    );
    await addLog(conn, `Peserta diklat didaftarkan: ${nama}`, `${agenda.judul} (${asalKoperasi})`, req.user.namaLengkap);
    await conn.commit();

    res.status(201).json({ ok: true });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.patch("/api/diklat/:diklatId/peserta/:pesertaId/status", requireAuth, requireRole("sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { diklatId, pesertaId } = req.params;
    const nextStatus = cleanAndValidate(req.body.statusKehadiran, { mode: "text", required: true }, "Status Kehadiran");
    if (!ALLOWED_PESERTA_STATUS.includes(nextStatus)) {
      const err = new Error("Status peserta harus Terdaftar, Hadir, atau Lulus.");
      err.statusCode = 400;
      throw err;
    }
    await conn.beginTransaction();
    const [[agenda]] = await conn.query("SELECT id, judul FROM diklat_agendas WHERE id = ?", [diklatId]);
    if (!agenda) {
      const err = new Error("Agenda diklat tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const [[pes]] = await conn.query("SELECT id, nama FROM diklat_peserta WHERE id = ? AND diklat_id = ?", [pesertaId, diklatId]);
    if (!pes) {
      const err = new Error("Data peserta tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute("UPDATE diklat_peserta SET status_kehadiran = ? WHERE id = ?", [nextStatus, pesertaId]);
    await addLog(conn, `Status peserta diklat: ${pes.nama} (${nextStatus})`, agenda.judul, req.user.namaLengkap);
    await conn.commit();
    res.json({ ok: true, statusKehadiran: nextStatus });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/* ==================== ALUR DIREKTORI USAHA JUK (NON-TRANSAKSI) ==================== */
app.post("/api/juk", requireAuth, requireRole("sekretariat", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const isAnggota = req.user.role === "anggota";
    const koperasiId = isAnggota
      ? req.user.koperasiId
      : cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi Pemilik Usaha");
    const produk = cleanAndValidate(req.body.produk, { mode: "text", required: true, minLen: 4 }, "Nama Produk / Layanan");
    const sektor = cleanAndValidate(req.body.sektor, { mode: "text", required: true }, "Kategori / Sektor Usaha");
    if (!ALLOWED_JENIS_KOPERASI.includes(sektor)) {
      const err = new Error("Sektor usaha tidak valid.");
      err.statusCode = 400;
      throw err;
    }
    const pic = cleanAndValidate(req.body.pic, { mode: "letters", required: true, minLen: 3 }, "Nama PIC");
    const telepon = cleanAndValidate(req.body.telepon, { mode: "numeric", required: true, minLen: 10, maxLen: 14 }, "Nomor Telepon PIC");
    const nominal = Number(cleanAndValidate(req.body.nominal, { mode: "numeric", required: true, minVal: 500, maxVal: 1000000000 }, "Estimasi Harga"));
    const deskripsi = req.body.deskripsi
      ? cleanAndValidate(req.body.deskripsi, { mode: "text", required: false }, "Deskripsi Produk")
      : "";
    const catatanKemitraan = req.body.catatanKemitraan
      ? cleanAndValidate(req.body.catatanKemitraan, { mode: "text", required: false }, "Catatan Mitra / Temu Usaha")
      : null;
    const uploaded = saveUploadedFile(req.body.fileKatalogFile, { required: false, label: "Foto / Katalog Produk" });
    const statusPublikasi = isAnggota ? "Menunggu Tinjauan" : "Dipublikasikan";

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Usaha yang didaftarkan wajib milik Koperasi Anggota yang terdaftar.");
      err.statusCode = 404;
      throw err;
    }
    const newId = await nextSeqId(conn, "juk_listings", "JUK-", 3);

    await conn.execute(
      `INSERT INTO juk_listings (id, koperasi_id, produk, sektor, pic, telepon, nominal, deskripsi, catatan_kemitraan, file_katalog, file_katalog_url, status_publikasi)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, koperasiId, produk, sektor, pic, telepon, nominal, deskripsi, catatanKemitraan, uploaded ? uploaded.name : null, uploaded ? uploaded.url : null, statusPublikasi]
    );
    await addLog(conn, `Usaha JUK ${isAnggota ? "diajukan untuk tinjauan" : "dipublikasikan"}: ${produk}`, kop.nama, req.user.namaLengkap);
    await conn.commit();

    res.status(201).json({ id: newId, statusPublikasi });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.patch("/api/juk/:id/status", requireAuth, requireRole("sekretariat"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const statusPublikasi = req.body.statusPublikasi === "Ditolak" ? "Ditolak" : "Dipublikasikan";
    await conn.beginTransaction();
    const [[juk]] = await conn.query("SELECT id, produk FROM juk_listings WHERE id = ?", [id]);
    if (!juk) {
      const err = new Error("Listing JUK tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute("UPDATE juk_listings SET status_publikasi = ? WHERE id = ?", [statusPublikasi, id]);
    await addLog(conn, `Katalog JUK ${statusPublikasi}: ${juk.produk}`, id, req.user.namaLengkap);
    await conn.commit();
    res.json({ ok: true, statusPublikasi });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.patch("/api/juk/:id/kemitraan", requireAuth, requireRole("sekretariat", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const catatanKemitraan = cleanAndValidate(req.body.catatanKemitraan, { mode: "text", required: true, minLen: 5 }, "Catatan Hasil Kemitraan");
    await conn.beginTransaction();
    const [[juk]] = await conn.query("SELECT id, koperasi_id, produk, status_publikasi FROM juk_listings WHERE id = ?", [id]);
    if (!juk) {
      const err = new Error("Listing JUK tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    if (req.user.role === "anggota" && juk.koperasi_id !== req.user.koperasiId) {
      return res.status(403).json({ error: "Akses ditolak (403 Forbidden). Anda hanya dapat mencatat kemitraan pada listing usaha koperasi Anda sendiri." });
    }
    await conn.execute("UPDATE juk_listings SET catatan_kemitraan = ? WHERE id = ?", [catatanKemitraan, id]);
    await addLog(conn, `Catatan kemitraan JUK (non-transaksi): ${juk.produk}`, catatanKemitraan, req.user.namaLengkap);
    await conn.commit();
    res.json({ ok: true, catatanKemitraan });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/* ==================== ALUR KEUANGAN & IURAN (KHUSUS BENDAHARA) ==================== */
app.post("/api/keuangan", requireAuth, requireRole("bendahara"), async (req, res, next) => {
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
    const keterangan = req.body.keterangan
      ? cleanAndValidate(req.body.keterangan, { mode: "text", required: false }, "Keterangan")
      : "-";
    const nominal = Number(cleanAndValidate(req.body.nominal, { mode: "numeric", required: true, minVal: 1000, maxVal: 100000000000 }, "Nominal Rupiah"));
    const tanggal = cleanAndValidate(req.body.tanggal, { mode: "text", required: true }, "Tanggal");

    await conn.beginTransaction();
    const newId = await nextSeqId(conn, "keuangan_records", "KEU-", 3);

    await conn.execute(
      `INSERT INTO keuangan_records (id, kelompok, jenis_catatan, nama_item, keterangan, nominal, tanggal, dicatat_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, kelompok, jenisCatatan, namaItem, keterangan, nominal, tanggal, req.user.namaLengkap]
    );
    await addLog(conn, `Catatan ${kelompok} ditambahkan: ${namaItem}`, `${jenisCatatan} - Rp ${nominal.toLocaleString("id-ID")}`, req.user.namaLengkap);
    await conn.commit();

    res.status(201).json({ id: newId, kelompok });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.post("/api/iuran", requireAuth, requireRole("bendahara", "anggota"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const isAnggota = req.user.role === "anggota";
    const koperasiId = isAnggota
      ? req.user.koperasiId
      : cleanAndValidate(req.body.koperasiId, { mode: "text", required: true }, "Koperasi Penyetor");
    const jenisIuran = cleanAndValidate(req.body.jenisIuran, { mode: "text", required: true }, "Jenis Iuran");
    if (!ALLOWED_IURAN_TYPES.includes(jenisIuran)) {
      const err = new Error("Jenis iuran harus Iuran Wajib, Dana Pendidikan, atau DPDK.");
      err.statusCode = 400;
      throw err;
    }
    const bulan = cleanAndValidate(req.body.bulan, { mode: "text", required: true }, "Bulan");
    const nominal = Number(cleanAndValidate(req.body.nominal, { mode: "numeric", required: true, minVal: 10000, maxVal: 1000000000 }, "Nominal Iuran"));
    const tanggalBayar = cleanAndValidate(req.body.tanggalBayar, { mode: "text", required: true }, "Tanggal Bayar");
    const catatan = req.body.catatan ? cleanAndValidate(req.body.catatan, { mode: "text", required: false }, "Catatan Setoran") : "";
    const uploaded = saveUploadedFile(req.body.buktiTransferFile, {
      required: isAnggota,
      label: "Bukti Transfer / Setoran (PDF/Gambar)"
    });
    const status = isAnggota ? "Menunggu Verifikasi" : "Terverifikasi";
    const diverifikasiOleh = isAnggota ? null : req.user.namaLengkap;

    await conn.beginTransaction();
    const [[kop]] = await conn.query("SELECT id, nama FROM koperasi WHERE id = ?", [koperasiId]);
    if (!kop) {
      const err = new Error("Koperasi tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    const newId = await nextSeqId(conn, "iuran_anggota", "IUR-", 3);

    await conn.execute(
      `INSERT INTO iuran_anggota (id, koperasi_id, jenis_iuran, bulan, tahun, nominal, tanggal_bayar, dicatat_oleh, bukti_transfer, bukti_transfer_url, catatan, status, diverifikasi_oleh)
       VALUES (?, ?, ?, ?, 2026, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId, koperasiId, jenisIuran, bulan, nominal, tanggalBayar, req.user.namaLengkap, uploaded ? uploaded.name : null, uploaded ? uploaded.url : null, catatan, status, diverifikasiOleh]
    );
    await addLog(
      conn,
      isAnggota ? `Bukti iuran menunggu verifikasi Bendahara: ${kop.nama}` : `Setoran ${jenisIuran} dicatat Bendahara: ${kop.nama}`,
      `Bulan ${bulan} - Rp ${nominal.toLocaleString("id-ID")}`,
      req.user.namaLengkap
    );
    await conn.commit();

    res.status(201).json({ id: newId, status });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

app.patch("/api/iuran/:id/verify", requireAuth, requireRole("bendahara"), async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const id = req.params.id;
    const action = req.body.action === "reject" ? "reject" : "approve";
    const nextStatus = action === "approve" ? "Terverifikasi" : "Ditolak";
    const catatan = req.body.catatan ? cleanAndValidate(req.body.catatan, { mode: "text", required: false }, "Catatan Verifikasi") : null;

    await conn.beginTransaction();
    const [[row]] = await conn.query(
      "SELECT i.id, i.jenis_iuran, i.bulan, k.nama FROM iuran_anggota i JOIN koperasi k ON k.id = i.koperasi_id WHERE i.id = ?",
      [id]
    );
    if (!row) {
      const err = new Error("Data setoran iuran tidak ditemukan.");
      err.statusCode = 404;
      throw err;
    }
    await conn.execute(
      "UPDATE iuran_anggota SET status = ?, diverifikasi_oleh = ?, catatan = COALESCE(?, catatan) WHERE id = ?",
      [nextStatus, req.user.namaLengkap, catatan, id]
    );
    await addLog(conn, `Setoran iuran ${nextStatus}: ${row.nama}`, `${row.jenis_iuran} - ${row.bulan}`, req.user.namaLengkap);
    await conn.commit();

    res.json({ ok: true, status: nextStatus });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

/* ==================== RESET DEMO ==================== */
app.post("/api/reset", requireAuth, requireRole("sekretariat"), async (_req, res, next) => {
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

app.use("/api", (req, res) => {
  res.status(404).json({
    error: `Endpoint API ${req.method} ${req.originalUrl} tidak ditemukan di server. Hentikan server (Ctrl+C) lalu jalankan ulang 'npm start'.`
  });
});

app.use((err, _req, res, _next) => {
  const code = err.statusCode || 500;
  res.status(code).json({ error: err.message || "Terjadi kesalahan pada server MySQL." });
});

if (require.main === module) {
  ensureSchemaUpgrades().finally(() => {
    app.listen(PORT, () => {
      console.log(`SIM-DEKOPINDA berjalan di http://localhost:${PORT} (MySQL: ${DB_CONFIG.host}:${DB_CONFIG.port}/${DB_CONFIG.database})`);
    });
  });
}

module.exports = { app, cleanAndValidate, saveUploadedFile, buildDemoPdfBuffer };
