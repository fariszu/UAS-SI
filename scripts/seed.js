/**
 * scripts/seed.js — Generator skema MySQL + data awal 283 koperasi Kabupaten Bandung
 * Dapat di-require oleh server.js / generator SQL maupun dijalankan langsung: npm run seed
 */
"use strict";

const KECAMATAN_LIST = [
  "Soreang", "Baleendah", "Banjaran", "Majalaya", "Ciparay",
  "Cileunyi", "Bojongsoang", "Dayeuhkolot", "Katapang", "Ciwidey",
  "Pangalengan", "Rancaekek", "Margahayu", "Cicalengka", "Paseh",
  "Solokanjeruk", "Cangkuang", "Pameungpeuk", "Kutawaringin", "Cimenyan"
];

const JENIS_LIST = ["Simpan Pinjam", "Konsumen", "Produsen", "Jasa", "Pemasaran"];

const NAMA_DEPAN = ["Koperasi", "KSP", "KSU", "Kopti", "Kopkar", "KUD", "Kopwan", "Koppas"];
const NAMA_TENGAH = [
  "Mandiri", "Sejahtera", "Harapan", "Maju", "Makmur", "Sinar",
  "Bakti", "Karya", "Mitra", "Subur", "Berdaya", "Sentosa",
  "Amanah", "Bersama", "Lestari", "Utama", "Tani", "Niaga",
  "Harmoni", "Pangan", "Surya", "Prima", "Jaya", "Mulya"
];
const NAMA_KETUA_DEPAN = [
  "Asep", "Dedi", "Hendra", "Ujang", "Yayat", "Tatang", "Rina",
  "Siti", "Dewi", "Euis", "Nani", "Agus", "Budi", "Endang",
  "Cecep", "Maman", "Iwan", "Yudi", "Lilis", "Ai"
];
const NAMA_KETUA_BELAKANG = [
  "Suryana", "Hidayat", "Kurniawan", "Setiawan", "Permana",
  "Nugraha", "Rohman", "Wahyudin", "Kartika", "Rahmawati",
  "Kusuma", "Mulyana", "Sutisna", "Hermawan", "Fauziah"
];

function pad3(n) {
  return String(n).padStart(3, "0");
}

function buildSeedData() {
  const koperasi = [];
  for (let i = 1; i <= 283; i++) {
    const kec = KECAMATAN_LIST[(i - 1) % KECAMATAN_LIST.length];
    const jenis = JENIS_LIST[(i * 3 + 1) % JENIS_LIST.length];
    const prefix = NAMA_DEPAN[(i - 1) % NAMA_DEPAN.length];
    const mid = NAMA_TENGAH[(i * 5 + 2) % NAMA_TENGAH.length];
    const suffixNum = Math.floor((i - 1) / 24) + 1;
    const nama = `${prefix} ${mid} ${kec}${suffixNum > 1 ? " " + suffixNum : ""}`;

    const kd = NAMA_KETUA_DEPAN[(i * 7) % NAMA_KETUA_DEPAN.length];
    const kb = NAMA_KETUA_BELAKANG[(i * 11) % NAMA_KETUA_BELAKANG.length];
    const ketua = `${kd} ${kb}`;

    const modRat = i % 10;
    const statusRAT = modRat <= 5 ? "Sudah RAT" : (modRat <= 7 ? "Terjadwal" : "Belum RAT");
    const tahun = 1995 + ((i * 7) % 30);
    const anggota = 38 + ((i * 19) % 360);
    const phoneSuffix = String(10000000 + ((i * 7919) % 89999999));

    koperasi.push({
      id: `KOP-${pad3(i)}`,
      nama,
      badanHukum: `3204${tahun}${pad3(i)}`,
      tahunBerdiri: String(tahun),
      kecamatan: kec,
      jenis,
      ketua,
      telepon: `0812${phoneSuffix}`,
      jumlahAnggota: anggota,
      statusRAT,
      alamat: `Jl. Raya ${kec} No. ${(i % 90) + 10} Kab. Bandung`
    });
  }

  const ratSchedules = [
    {
      id: "RAT-001",
      koperasiId: "KOP-007",
      tanggal: "2026-12-20",
      waktu: "09:00",
      lokasi: `Aula Kantor ${koperasi[6].nama}`,
      pengurusHadir: "Drs. Dedi Kurniadi (Div. Kelembagaan)",
      status: "Terjadwal"
    },
    {
      id: "RAT-002",
      koperasiId: "KOP-008",
      tanggal: "2026-12-22",
      waktu: "10:00",
      lokasi: `Gedung Serbaguna Kecamatan ${koperasi[7].kecamatan}`,
      pengurusHadir: "H. Wawan Ruswandi, S.Pd. (Bid. Organisasi)",
      status: "Terjadwal"
    },
    {
      id: "RAT-003",
      koperasiId: "KOP-017",
      tanggal: "2026-12-26",
      waktu: "09:30",
      lokasi: `Kantor Koperasi ${koperasi[16].kecamatan}`,
      pengurusHadir: "Didi (Bagian Umum)",
      status: "Terjadwal"
    },
    {
      id: "RAT-004",
      koperasiId: "KOP-001",
      tanggal: "2026-12-08",
      waktu: "09:00",
      lokasi: `Aula Koperasi ${koperasi[0].kecamatan}`,
      pengurusHadir: "H. Juanda, M.M. (Ketua)",
      status: "Selesai Hadir"
    },
    {
      id: "RAT-005",
      koperasiId: "KOP-002",
      tanggal: "2026-12-10",
      waktu: "13:00",
      lokasi: `Balai Pertemuan ${koperasi[1].kecamatan}`,
      pengurusHadir: "Drs. Asep Rusmana, M.Si. (Sekretaris)",
      status: "Selesai Hadir"
    }
  ];

  const mediasiCases = [
    {
      id: "MED-2026-01",
      koperasiId: "KOP-004",
      jenis: "Mediasi Konflik",
      pelapor: "Dedi Hidayat",
      telepon: "081321456789",
      penanggungJawab: "Enceng Sutisna, SE (Divisi Advokasi)",
      tanggal: "2026-12-09",
      ringkasan: "Perbedaan pemahaman mengenai jadwal pembagian Sisa Hasil Usaha (SHU) tahun buku berjalan antara pengurus dan perwakilan anggota.",
      status: "Diproses"
    },
    {
      id: "MED-2026-02",
      koperasiId: "KOP-011",
      jenis: "Bantuan Hukum",
      pelapor: "Rina Kartika",
      telepon: "085722334411",
      penanggungJawab: "Saefudin (BPKH)",
      tanggal: "2026-12-12",
      ringkasan: "Permohonan pendampingan hukum terkait verifikasi legalitas aset lahan gudang simpanan hasil produksi susu koperasi.",
      status: "Diajukan"
    },
    {
      id: "MED-2026-03",
      koperasiId: "KOP-003",
      jenis: "Mediasi Konflik",
      pelapor: "Yayat Suryana",
      telepon: "081223344556",
      penanggungJawab: "Anora S. Situmorang, SH (Advokasi)",
      tanggal: "2026-11-28",
      ringkasan: "Klarifikasi administrasi keanggotaan dan hak suara menjelang Rapat Anggota Luar Biasa telah dicapai kesepakatan bersama.",
      status: "Selesai"
    },
    {
      id: "MED-2026-04",
      koperasiId: "KOP-014",
      jenis: "Bantuan Hukum",
      pelapor: "Tatang Permana",
      telepon: "082199887766",
      penanggungJawab: "Teguh Tata Atmaja, Ap. (BKPK)",
      tanggal: "2026-12-14",
      ringkasan: "Konsultasi penyesuaian Anggaran Dasar koperasi dan pembaruan perizinan usaha simpan pinjam sesuai regulasi terbaru.",
      status: "Diajukan"
    }
  ];

  const diklatAgendas = [
    {
      id: "DIK-001",
      judul: "Pelatihan Tata Kelola Keuangan & Pelaporan RAT",
      unit: "LAPENKOPDA",
      tanggal: "2026-12-21",
      lokasi: "Aula Sekretariat DEKOPINDA Kab. Bandung",
      pemateri: "Ahmad Fadhila",
      kuota: 40
    },
    {
      id: "DIK-002",
      judul: "Sosialisasi Kewirausahaan Perempuan Berkoperasi",
      unit: "BKWK",
      tanggal: "2026-12-24",
      lokasi: "Gedung Serbaguna Baleendah",
      pemateri: "Eulis Rostikawati",
      kuota: 50
    },
    {
      id: "DIK-003",
      judul: "Sosialisasi Kebijakan Perkoperasian & Kepatuhan Hukum",
      unit: "Advokasi & Kebijakan",
      tanggal: "2026-12-28",
      lokasi: "Ruang Rapat DEKOPINDA Kab. Bandung",
      pemateri: "Andri Novandi",
      kuota: 35
    }
  ];

  const diklatPeserta = [
    { diklatId: "DIK-001", nama: "Asep Suryana", nik: "3204011203850001", telepon: "081211223344", asalKoperasi: koperasi[0].nama },
    { diklatId: "DIK-001", nama: "Dewi Rahmawati", nik: "3204024506880002", telepon: "081355667788", asalKoperasi: koperasi[1].nama },
    { diklatId: "DIK-001", nama: "Ujang Rohman", nik: "3204031009900003", telepon: "085677889900", asalKoperasi: koperasi[2].nama },
    { diklatId: "DIK-002", nama: "Siti Rahmawati", nik: "3204055104920004", telepon: "081933445566", asalKoperasi: koperasi[4].nama },
    { diklatId: "DIK-002", nama: "Lilis Kartika", nik: "3204066208910005", telepon: "082144556677", asalKoperasi: koperasi[5].nama },
    { diklatId: "DIK-003", nama: "Hendra Kurniawan", nik: "3204081407840006", telepon: "081266778899", asalKoperasi: koperasi[8].nama }
  ];

  const jukListings = [
    {
      id: "JUK-001",
      koperasiId: "KOP-011",
      produk: "Susu Segar & Olahan Pasteurisasi",
      sektor: "Agribisnis & Pangan",
      pic: "Endang Kusuma",
      telepon: "081290001122",
      nominal: 14500
    },
    {
      id: "JUK-002",
      koperasiId: "KOP-010",
      produk: "Kopi Arabika & Stroberi Kemasan",
      sektor: "Produk Olahan & UMKM",
      pic: "Agus Mulyana",
      telepon: "085790003344",
      nominal: 65000
    },
    {
      id: "JUK-003",
      koperasiId: "KOP-004",
      produk: "Paket Sembako & Beras Koperasi",
      sektor: "Ritel & Kebutuhan Pokok",
      pic: "Budi Setiawan",
      telepon: "081390005566",
      nominal: 125000
    }
  ];

  const activityLogs = [
    { title: "Basis data MySQL berisi 283 koperasi anggota siap digunakan", sub: "DEKOPINDA Kabupaten Bandung" },
    { title: "Pengajuan Bantuan Hukum #MED-2026-04", sub: `${koperasi[13].nama} — Tim BKPK` },
    { title: `Undangan RAT tercatat untuk ${koperasi[6].nama}`, sub: "Pendamping: Drs. Dedi Kurniadi" },
    { title: "Agenda Diklat LAPENKOPDA dibuka", sub: "Kuota 40 peserta pengurus koperasi" }
  ];

  return {
    koperasi,
    ratSchedules,
    mediasiCases,
    diklatAgendas,
    diklatPeserta,
    jukListings,
    activityLogs
  };
}

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS koperasi (
    id VARCHAR(20) PRIMARY KEY,
    nama VARCHAR(150) NOT NULL,
    badan_hukum VARCHAR(30) NOT NULL,
    tahun_berdiri CHAR(4) NOT NULL,
    kecamatan VARCHAR(80) NOT NULL,
    jenis VARCHAR(50) NOT NULL,
    ketua VARCHAR(120) NOT NULL,
    telepon VARCHAR(20) NOT NULL,
    jumlah_anggota INT NOT NULL DEFAULT 1,
    status_rat ENUM('Sudah RAT', 'Terjadwal', 'Belum RAT') NOT NULL DEFAULT 'Belum RAT',
    alamat VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_kop_kecamatan (kecamatan),
    INDEX idx_kop_status_rat (status_rat)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS rat_schedules (
    id VARCHAR(20) PRIMARY KEY,
    koperasi_id VARCHAR(20) NOT NULL,
    tanggal DATE NOT NULL,
    waktu VARCHAR(10) NOT NULL,
    lokasi VARCHAR(200) NOT NULL,
    pengurus_hadir VARCHAR(150) NOT NULL,
    status ENUM('Terjadwal', 'Selesai Hadir') NOT NULL DEFAULT 'Terjadwal',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_rat_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS mediasi_cases (
    id VARCHAR(30) PRIMARY KEY,
    koperasi_id VARCHAR(20) NOT NULL,
    jenis ENUM('Mediasi Konflik', 'Bantuan Hukum') NOT NULL,
    pelapor VARCHAR(120) NOT NULL,
    telepon VARCHAR(20) NOT NULL,
    penanggung_jawab VARCHAR(150) NOT NULL,
    tanggal DATE NOT NULL,
    ringkasan TEXT NOT NULL,
    status ENUM('Diajukan', 'Diproses', 'Selesai') NOT NULL DEFAULT 'Diajukan',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_mediasi_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS diklat_agendas (
    id VARCHAR(20) PRIMARY KEY,
    judul VARCHAR(200) NOT NULL,
    unit VARCHAR(80) NOT NULL,
    tanggal DATE NOT NULL,
    lokasi VARCHAR(200) NOT NULL,
    pemateri VARCHAR(120) NOT NULL,
    kuota INT NOT NULL DEFAULT 30,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS diklat_peserta (
    id INT AUTO_INCREMENT PRIMARY KEY,
    diklat_id VARCHAR(20) NOT NULL,
    nama VARCHAR(120) NOT NULL,
    nik CHAR(16) NOT NULL,
    telepon VARCHAR(20) NOT NULL,
    asal_koperasi VARCHAR(150) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_peserta_diklat FOREIGN KEY (diklat_id) REFERENCES diklat_agendas(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS juk_listings (
    id VARCHAR(20) PRIMARY KEY,
    koperasi_id VARCHAR(20) NOT NULL,
    produk VARCHAR(150) NOT NULL,
    sektor VARCHAR(80) NOT NULL,
    pic VARCHAR(120) NOT NULL,
    telepon VARCHAR(20) NOT NULL,
    nominal BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_juk_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS activity_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    sub VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
];

async function seedDatabase(conn) {
  for (const ddl of DDL_STATEMENTS) {
    await conn.query(ddl);
  }

  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  await conn.query("TRUNCATE TABLE activity_logs");
  await conn.query("TRUNCATE TABLE juk_listings");
  await conn.query("TRUNCATE TABLE diklat_peserta");
  await conn.query("TRUNCATE TABLE diklat_agendas");
  await conn.query("TRUNCATE TABLE mediasi_cases");
  await conn.query("TRUNCATE TABLE rat_schedules");
  await conn.query("TRUNCATE TABLE koperasi");
  await conn.query("SET FOREIGN_KEY_CHECKS = 1");

  const data = buildSeedData();

  const kopValues = data.koperasi.map(k => [
    k.id, k.nama, k.badanHukum, k.tahunBerdiri, k.kecamatan,
    k.jenis, k.ketua, k.telepon, k.jumlahAnggota, k.statusRAT, k.alamat
  ]);
  await conn.query(
    `INSERT INTO koperasi (id, nama, badan_hukum, tahun_berdiri, kecamatan, jenis, ketua, telepon, jumlah_anggota, status_rat, alamat) VALUES ?`,
    [kopValues]
  );

  const ratValues = data.ratSchedules.map(r => [
    r.id, r.koperasiId, r.tanggal, r.waktu, r.lokasi, r.pengurusHadir, r.status
  ]);
  await conn.query(
    `INSERT INTO rat_schedules (id, koperasi_id, tanggal, waktu, lokasi, pengurus_hadir, status) VALUES ?`,
    [ratValues]
  );

  const medValues = data.mediasiCases.map(m => [
    m.id, m.koperasiId, m.jenis, m.pelapor, m.telepon, m.penanggungJawab, m.tanggal, m.ringkasan, m.status
  ]);
  await conn.query(
    `INSERT INTO mediasi_cases (id, koperasi_id, jenis, pelapor, telepon, penanggung_jawab, tanggal, ringkasan, status) VALUES ?`,
    [medValues]
  );

  const dikValues = data.diklatAgendas.map(d => [
    d.id, d.judul, d.unit, d.tanggal, d.lokasi, d.pemateri, d.kuota
  ]);
  await conn.query(
    `INSERT INTO diklat_agendas (id, judul, unit, tanggal, lokasi, pemateri, kuota) VALUES ?`,
    [dikValues]
  );

  const pesValues = data.diklatPeserta.map(p => [
    p.diklatId, p.nama, p.nik, p.telepon, p.asalKoperasi
  ]);
  await conn.query(
    `INSERT INTO diklat_peserta (diklat_id, nama, nik, telepon, asal_koperasi) VALUES ?`,
    [pesValues]
  );

  const jukValues = data.jukListings.map(j => [
    j.id, j.koperasiId, j.produk, j.sektor, j.pic, j.telepon, j.nominal
  ]);
  await conn.query(
    `INSERT INTO juk_listings (id, koperasi_id, produk, sektor, pic, telepon, nominal) VALUES ?`,
    [jukValues]
  );

  const logValues = data.activityLogs.map(a => [a.title, a.sub]);
  await conn.query(
    `INSERT INTO activity_logs (title, sub) VALUES ?`,
    [logValues]
  );

  return data.koperasi.length;
}

async function runCliSeed() {
  require("dotenv").config();
  const mysql = require("mysql2/promise");
  const dbName = process.env.DB_NAME || "sim_dekopinda";
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || ""
  });
  try {
    await conn.query(`CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
    await conn.query(`USE \`${dbName}\``);
    const total = await seedDatabase(conn);
    console.log(`Seed MySQL selesai: database '${dbName}' siap dengan ${total} koperasi.`);
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  runCliSeed().catch(err => {
    console.error("Gagal seed MySQL:", err.message);
    process.exit(1);
  });
}

module.exports = {
  buildSeedData,
  DDL_STATEMENTS,
  seedDatabase
};
