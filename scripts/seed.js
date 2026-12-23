/**
 * scripts/seed.js — Generator skema MySQL (9 tabel relasional) + data awal realistis
 * SIM-DEKOPINDA Kabupaten Bandung (1 Pintu Login Terpadu, RBAC TPS -> MIS -> EIS)
 * Perintah:
 *   npm run seed                   -> buat database, tabel, dan isi data ke MySQL
 *   node scripts/seed.js --write-sql -> perbarui file database/sim_dekopinda.sql
 */
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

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

function hashPassword(password, salt) {
  const actualSalt = salt || crypto.randomBytes(12).toString("hex");
  const hash = crypto.scryptSync(String(password), actualSalt, 32).toString("hex");
  return `${actualSalt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !String(storedHash).includes(":")) return false;
  const [salt, keyHex] = String(storedHash).split(":");
  const derived = crypto.scryptSync(String(password), salt, 32);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function buildSeedData() {
  const koperasi = [];
  for (let i = 1; i <= 283; i++) {
    const kec = KECAMATAN_LIST[(i - 1) % KECAMATAN_LIST.length];
    const jenis = JENIS_LIST[(i * 3 + 1) % JENIS_LIST.length];
    const prefix = NAMA_DEPAN[(i - 1) % NAMA_DEPAN.length];
    const mid = NAMA_TENGAH[(i * 5 + 2) % NAMA_TENGAH.length];
    const suffixNum = Math.floor((i - 1) / 24) + 1;
    let nama = `${prefix} ${mid} ${kec}${suffixNum > 1 ? " " + suffixNum : ""}`;
    let ketua = `${NAMA_KETUA_DEPAN[(i * 7) % NAMA_KETUA_DEPAN.length]} ${NAMA_KETUA_BELAKANG[(i * 11) % NAMA_KETUA_BELAKANG.length]}`;
    let jenisVal = jenis;
    let alamat = `Jl. Raya ${kec} No. ${(i % 90) + 10} Kab. Bandung`;
    let anggota = 38 + ((i * 19) % 360);
    let tahun = 1995 + ((i * 7) % 30);
    const modRat = i % 10;
    let statusRAT = modRat <= 5 ? "Sudah RAT" : (modRat <= 7 ? "Terjadwal" : "Belum RAT");

    // Koperasi contoh akun demo Anggota Koperasi
    if (i === 1) {
      nama = "Koperasi Rukun Mekar";
      ketua = "H. Endang Suryana";
      jenisVal = "Simpan Pinjam";
      alamat = "Jl. Al Fathu No. 18 Soreang Kab. Bandung";
      anggota = 214;
      tahun = 2012;
      statusRAT = "Terjadwal";
    }

    const phoneSuffix = String(10000000 + ((i * 7919) % 89999999));

    koperasi.push({
      id: `KOP-${pad3(i)}`,
      nama,
      badanHukum: `3204${tahun}${pad3(i)}`,
      tahunBerdiri: String(tahun),
      kecamatan: kec,
      jenis: jenisVal,
      ketua,
      telepon: `0812${phoneSuffix}`,
      jumlahAnggota: anggota,
      statusRAT,
      alamat,
      statusVerifikasi: "Aktif",
      sumberDaftar: "Sekretariat",
      catatanVerifikasi: "Terverifikasi aktif dalam database induk DEKOPINDA."
    });
  }

  // 3 Antrean Pendaftaran Online baru (Menunggu Verifikasi Admin)
  const pendingKoperasi = [
    {
      id: "KOP-284",
      nama: "Koperasi Tani Sugih Ciwidey",
      badanHukum: "32042026284",
      tahunBerdiri: "2026",
      kecamatan: "Ciwidey",
      jenis: "Produsen",
      ketua: "Ujang Kurnia",
      telepon: "081344556677",
      jumlahAnggota: 48,
      statusRAT: "Belum RAT",
      alamat: "Jl. Raya Ciwidey KM 28 Desa Lebakmuncang Kab. Bandung",
      statusVerifikasi: "Menunggu Verifikasi",
      sumberDaftar: "Registrasi Online",
      catatanVerifikasi: null
    },
    {
      id: "KOP-285",
      nama: "Kopwan Berkah Mandiri Majalaya",
      badanHukum: "32042026285",
      tahunBerdiri: "2025",
      kecamatan: "Majalaya",
      jenis: "Konsumen",
      ketua: "Eulis Suminar",
      telepon: "085712349876",
      jumlahAnggota: 65,
      statusRAT: "Belum RAT",
      alamat: "Jl. Tengah Majalaya No. 42 Kab. Bandung",
      statusVerifikasi: "Menunggu Verifikasi",
      sumberDaftar: "Registrasi Online",
      catatanVerifikasi: null
    },
    {
      id: "KOP-286",
      nama: "KSP Sinar Harapan Bojongsoang",
      badanHukum: "32042026286",
      tahunBerdiri: "2026",
      kecamatan: "Bojongsoang",
      jenis: "Simpan Pinjam",
      ketua: "Cecep Supriatna",
      telepon: "082187654321",
      jumlahAnggota: 32,
      statusRAT: "Belum RAT",
      alamat: "Jl. Raya Bojongsoang No. 115 Kab. Bandung",
      statusVerifikasi: "Menunggu Verifikasi",
      sumberDaftar: "Registrasi Online",
      catatanVerifikasi: null
    }
  ];

  const allKoperasi = koperasi.concat(pendingKoperasi);

  // 6 Akun Resmi — 4 Unsur Organisasi DEKOPINDA Kabupaten Bandung
  // (salt deterministik agar seed & SQL identik)
  const users = [
    {
      id: "USR-001",
      username: "didi",
      passwordHash: hashPassword("Didi@2026", "dekopinda_didi"),
      namaLengkap: "Pak Didi",
      jabatan: "Unsur Sekretariat — Bagian Umum",
      role: "admin_utama",
      koperasiId: null
    },
    {
      id: "USR-002",
      username: "ahmad",
      passwordHash: hashPassword("Ahmad@2026", "dekopinda_ahmd"),
      namaLengkap: "Pak Ahmad",
      jabatan: "Unsur Sekretariat — Bendahara & Admin",
      role: "admin_pendamping",
      koperasiId: null
    },
    {
      id: "USR-003",
      username: "sekretaris",
      passwordHash: hashPassword("Sekretaris@2026", "dekopinda_sekr"),
      namaLengkap: "Drs. Asep Rusmana, M.Si.",
      jabatan: "Unsur Sekretariat — Sekretaris DEKOPINDA",
      role: "sekretaris",
      koperasiId: null
    },
    {
      id: "USR-004",
      username: "bpkh",
      passwordHash: hashPassword("Bpkh@2026", "dekopinda_bpkh"),
      namaLengkap: "Saefudin (BPKH)",
      jabatan: "Unsur Bidang & Badan Khusus — BPKH / Diklat / JUK",
      role: "bidang_bpkh",
      koperasiId: null
    },
    {
      id: "USR-005",
      username: "ketua",
      passwordHash: hashPassword("Ketua@2026", "dekopinda_ktua"),
      namaLengkap: "H. Juanda, M.M.",
      jabatan: "Unsur Pimpinan & Konsultatif — Ketua EIS",
      role: "ketua",
      koperasiId: null
    },
    {
      id: "USR-006",
      username: "rukunmekar",
      passwordHash: hashPassword("Anggota@2026", "dekopinda_angg"),
      namaLengkap: "H. Endang Suryana",
      jabatan: "Anggota Koperasi — Koperasi Rukun Mekar",
      role: "anggota",
      koperasiId: "KOP-001"
    }
  ];

  const ratSchedules = [
    {
      id: "RAT-001",
      koperasiId: "KOP-001",
      nomorSurat: "014/KRM/UND-RAT/XII/2026",
      sumberBerkas: "Web Online",
      tanggal: "2026-12-27",
      waktu: "09:00",
      lokasi: "Aula Kantor Koperasi Rukun Mekar Soreang",
      pengurusHadir: "Drs. Dedi Kurniadi (Div. Kelembagaan)",
      status: "Terjadwal"
    },
    {
      id: "RAT-002",
      koperasiId: "KOP-007",
      nomorSurat: "009/UND-RAT/XII/2026",
      sumberBerkas: "Inking System / Fisik",
      tanggal: "2026-12-28",
      waktu: "09:30",
      lokasi: `Aula Kantor ${koperasi[6].nama}`,
      pengurusHadir: "H. Wawan Ruswandi, S.Pd. (Bid. Organisasi)",
      status: "Terjadwal"
    },
    {
      id: "RAT-003",
      koperasiId: "KOP-008",
      nomorSurat: "022/UND-RAT/XII/2026",
      sumberBerkas: "WhatsApp",
      tanggal: "2026-12-29",
      waktu: "10:00",
      lokasi: `Gedung Serbaguna Kecamatan ${koperasi[7].kecamatan}`,
      pengurusHadir: "Didi (Bagian Umum)",
      status: "Terjadwal"
    },
    {
      id: "RAT-004",
      koperasiId: "KOP-017",
      nomorSurat: "031/UND-RAT/XII/2026",
      sumberBerkas: "Inking System / Fisik",
      tanggal: "2026-12-30",
      waktu: "13:00",
      lokasi: `Balai Pertemuan ${koperasi[16].kecamatan}`,
      pengurusHadir: "Ahmad (Admin Pendamping)",
      status: "Terjadwal"
    },
    {
      id: "RAT-005",
      koperasiId: "KOP-002",
      nomorSurat: "003/UND-RAT/XII/2026",
      sumberBerkas: "Web Online",
      tanggal: "2026-12-08",
      waktu: "09:00",
      lokasi: `Aula Koperasi ${koperasi[1].kecamatan}`,
      pengurusHadir: "H. Juanda, M.M. (Ketua)",
      status: "Selesai Hadir"
    },
    {
      id: "RAT-006",
      koperasiId: "KOP-003",
      nomorSurat: "005/UND-RAT/XII/2026",
      sumberBerkas: "Inking System / Fisik",
      tanggal: "2026-12-10",
      waktu: "13:30",
      lokasi: `Gedung Koperasi ${koperasi[2].kecamatan}`,
      pengurusHadir: "Drs. Asep Rusmana, M.Si. (Sekretaris)",
      status: "Selesai Hadir"
    }
  ];

  const mediasiCases = [
    {
      id: "MED-2026-01",
      koperasiId: "KOP-011",
      jenis: "Bantuan Hukum",
      pelapor: "Rina Kartika",
      telepon: "085722334411",
      penanggungJawab: "Menunggu Disposisi Sekretaris",
      tanggal: "2026-12-18",
      ringkasan: "Permohonan pendampingan hukum terkait verifikasi legalitas aset lahan gudang penyimpanan hasil produksi susu koperasi.",
      status: "Diajukan ke Sekretaris",
      catatanDisposisi: null,
      disposisiOleh: null,
      catatanProgres: null
    },
    {
      id: "MED-2026-02",
      koperasiId: "KOP-014",
      jenis: "Mediasi Konflik",
      pelapor: "Tatang Permana",
      telepon: "082199887766",
      penanggungJawab: "Menunggu Disposisi Sekretaris",
      tanggal: "2026-12-19",
      ringkasan: "Perbedaan tafsir antara pengurus dan pengawas mengenai jadwal pergantian kepengurusan tahun buku 2026.",
      status: "Diajukan ke Sekretaris",
      catatanDisposisi: null,
      disposisiOleh: null,
      catatanProgres: null
    },
    {
      id: "MED-2026-03",
      koperasiId: "KOP-004",
      jenis: "Mediasi Konflik",
      pelapor: "Dedi Hidayat",
      telepon: "081321456789",
      penanggungJawab: "Saefudin (BPKH)",
      tanggal: "2026-12-14",
      ringkasan: "Perbedaan pemahaman mengenai jadwal pembagian Sisa Hasil Usaha (SHU) antara pengurus dan perwakilan anggota.",
      status: "Disposisi Sekretaris ke BPKH",
      catatanDisposisi: "Mohon Pak Saefudin jadwalkan pertemuan klarifikasi bersama pengurus dan perwakilan anggota pekan ini.",
      disposisiOleh: "Drs. Asep Rusmana, M.Si.",
      catatanProgres: null
    },
    {
      id: "MED-2026-04",
      koperasiId: "KOP-001",
      jenis: "Bantuan Hukum",
      pelapor: "H. Endang Suryana",
      telepon: "081211889900",
      penanggungJawab: "Saefudin (BPKH)",
      tanggal: "2026-12-11",
      ringkasan: "Konsultasi penyesuaian Anggaran Dasar Koperasi Rukun Mekar dan pembaruan perizinan unit simpan pinjam.",
      status: "Diproses Tim BPKH",
      catatanDisposisi: "Harap didampingi penelaahan dokumen AD/ART sebelum diajukan ke Dinas Koperasi Kabupaten Bandung.",
      disposisiOleh: "Drs. Asep Rusmana, M.Si.",
      catatanProgres: "Draft perubahan AD/ART sedang diperiksa Tim BPKH bersama notaris rekanan."
    },
    {
      id: "MED-2026-05",
      koperasiId: "KOP-003",
      jenis: "Mediasi Konflik",
      pelapor: "Yayat Suryana",
      telepon: "081223344556",
      penanggungJawab: "Saefudin (BPKH)",
      tanggal: "2026-11-28",
      ringkasan: "Klarifikasi administrasi keanggotaan dan hak suara menjelang Rapat Anggota Luar Biasa telah dicapai kesepakatan.",
      status: "Selesai",
      catatanDisposisi: "Fasilitasi musyawarah mufakat dan buatkan berita acara kesepakatan.",
      disposisiOleh: "Drs. Asep Rusmana, M.Si.",
      catatanProgres: "Berita acara kesepakatan telah ditandatangani kedua belah pihak pada 5 Desember 2026."
    }
  ];

  const diklatAgendas = [
    {
      id: "DIK-001",
      judul: "Pelatihan Tata Kelola Keuangan dan Pelaporan RAT",
      unit: "LAPENKOPDA",
      tanggal: "2026-12-27",
      lokasi: "Aula Sekretariat DEKOPINDA Kab. Bandung",
      pemateri: "Ahmad Fadhila",
      kuota: 40
    },
    {
      id: "DIK-002",
      judul: "Sosialisasi Kewirausahaan Perempuan Berkoperasi",
      unit: "BKWK",
      tanggal: "2026-12-30",
      lokasi: "Gedung Serbaguna Baleendah",
      pemateri: "Eulis Rostikawati",
      kuota: 50
    },
    {
      id: "DIK-003",
      judul: "Sosialisasi Advokasi Regulasi dan Kepatuhan Hukum",
      unit: "Advokasi & Kebijakan",
      tanggal: "2027-01-05",
      lokasi: "Ruang Rapat DEKOPINDA Kab. Bandung",
      pemateri: "Andri Novandi",
      kuota: 35
    }
  ];

  const diklatPeserta = [
    { diklatId: "DIK-001", nama: "Asep Suryana", nik: "3204011203850001", telepon: "081211223344", asalKoperasi: "Koperasi Rukun Mekar" },
    { diklatId: "DIK-001", nama: "Dewi Rahmawati", nik: "3204024506880002", telepon: "081355667788", asalKoperasi: koperasi[1].nama },
    { diklatId: "DIK-001", nama: "Ujang Rohman", nik: "3204031009900003", telepon: "085677889900", asalKoperasi: koperasi[2].nama },
    { diklatId: "DIK-002", nama: "Siti Rahmawati", nik: "3204055104920004", telepon: "081933445566", asalKoperasi: koperasi[4].nama },
    { diklatId: "DIK-002", nama: "Lilis Kartika", nik: "3204066208910005", telepon: "082144556677", asalKoperasi: koperasi[5].nama },
    { diklatId: "DIK-003", nama: "Hendra Kurniawan", nik: "3204081407840006", telepon: "081266778899", asalKoperasi: koperasi[8].nama },
    { diklatId: "DIK-003", nama: "Nani Fauziah", nik: "3204094802870007", telepon: "081377889911", asalKoperasi: "Koperasi Rukun Mekar" }
  ];

  const jukListings = [
    {
      id: "JUK-001",
      koperasiId: "KOP-001",
      produk: "Paket Simpanan dan Pembiayaan Mikro UMKM",
      sektor: "Jasa & Pembiayaan",
      pic: "Endang Suryana",
      telepon: "081211889900",
      nominal: 5000000
    },
    {
      id: "JUK-002",
      koperasiId: "KOP-011",
      produk: "Susu Segar dan Olahan Pasteurisasi",
      sektor: "Agribisnis & Pangan",
      pic: "Endang Kusuma",
      telepon: "081290001122",
      nominal: 14500
    },
    {
      id: "JUK-003",
      koperasiId: "KOP-010",
      produk: "Kopi Arabika dan Stroberi Kemasan",
      sektor: "Produk Olahan & UMKM",
      pic: "Agus Mulyana",
      telepon: "085790003344",
      nominal: 65000
    },
    {
      id: "JUK-004",
      koperasiId: "KOP-004",
      produk: "Paket Sembako dan Beras Koperasi",
      sektor: "Ritel & Kebutuhan Pokok",
      pic: "Budi Setiawan",
      telepon: "081390005566",
      nominal: 125000
    },
    {
      id: "JUK-005",
      koperasiId: "KOP-014",
      produk: "Sayuran Dataran Tinggi Pangalengan",
      sektor: "Agribisnis & Pangan",
      pic: "Maman Sutisna",
      telepon: "085611224433",
      nominal: 28000
    }
  ];

  // Neraca SEIMBANG: Total Harta (485jt) === Total Utang (85jt) + Modal Anggota (400jt)
  // LRA berpasangan: Realisasi Tahun Lalu (2025) vs Rencana Anggaran Tahun Depan (2027)
  const keuanganRecords = [
    { id: "KEU-001", kelompok: "Neraca", jenisCatatan: "Harta (Aktiva)", namaItem: "Kas dan Setara Kas Sekretariat", nominal: 145000000, tanggal: "2026-12-01", dicatatOleh: "Pak Didi" },
    { id: "KEU-002", kelompok: "Neraca", jenisCatatan: "Harta (Aktiva)", namaItem: "Piutang Iuran Anggota Koperasi", nominal: 60000000, tanggal: "2026-12-05", dicatatOleh: "Pak Didi" },
    { id: "KEU-003", kelompok: "Neraca", jenisCatatan: "Harta (Aktiva)", namaItem: "Inventaris Gedung dan Peralatan Kantor", nominal: 280000000, tanggal: "2026-12-05", dicatatOleh: "Pak Ahmad" },
    { id: "KEU-004", kelompok: "Neraca", jenisCatatan: "Utang (Kewajiban)", namaItem: "Kewajiban Operasional dan Jasa Pihak Ketiga", nominal: 35000000, tanggal: "2026-12-06", dicatatOleh: "Pak Didi" },
    { id: "KEU-005", kelompok: "Neraca", jenisCatatan: "Utang (Kewajiban)", namaItem: "Cadangan Dana Kegiatan Diklat Terjadwal", nominal: 50000000, tanggal: "2026-12-08", dicatatOleh: "Pak Ahmad" },
    { id: "KEU-006", kelompok: "Neraca", jenisCatatan: "Modal Anggota", namaItem: "Akumulasi Simpanan Pokok dan Wajib Anggota", nominal: 310000000, tanggal: "2026-12-10", dicatatOleh: "Pak Didi" },
    { id: "KEU-007", kelompok: "Neraca", jenisCatatan: "Modal Anggota", namaItem: "Cadangan Umum Organisasi DEKOPINDA", nominal: 90000000, tanggal: "2026-12-10", dicatatOleh: "Pak Didi" },

    { id: "KEU-008", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Iuran dan Hibah Pembinaan", nominal: 215000000, tanggal: "2025-12-20", dicatatOleh: "Pak Didi" },
    { id: "KEU-009", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Iuran dan Hibah Pembinaan", nominal: 260000000, tanggal: "2026-12-12", dicatatOleh: "Drs. Asep Rusmana, M.Si." },
    { id: "KEU-010", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Program Diklat LAPENKOPDA", nominal: 95000000, tanggal: "2025-12-20", dicatatOleh: "Pak Ahmad" },
    { id: "KEU-011", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Program Diklat LAPENKOPDA", nominal: 120000000, tanggal: "2026-12-12", dicatatOleh: "Drs. Asep Rusmana, M.Si." },
    { id: "KEU-012", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Pemberdayaan BKWK dan JUK", nominal: 68000000, tanggal: "2025-12-21", dicatatOleh: "Pak Ahmad" },
    { id: "KEU-013", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Pemberdayaan BKWK dan JUK", nominal: 90000000, tanggal: "2026-12-13", dicatatOleh: "Drs. Asep Rusmana, M.Si." },
    { id: "KEU-014", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Advokasi dan Operasional BPKH", nominal: 52000000, tanggal: "2025-12-22", dicatatOleh: "Pak Didi" },
    { id: "KEU-015", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Advokasi dan Operasional BPKH", nominal: 75000000, tanggal: "2026-12-14", dicatatOleh: "Drs. Asep Rusmana, M.Si." }
  ];

  const activityLogs = [
    { title: "Basis data MySQL siap dengan 283 koperasi aktif dan 3 antrean verifikasi", sub: "DEKOPINDA Kabupaten Bandung", actor: "Sistem", layer: "EIS" },
    { title: "Pengajuan Mediasi baru #MED-2026-02 menunggu disposisi", sub: `${koperasi[13].nama} - Tatang Permana`, actor: "Tatang Permana", layer: "TPS" },
    { title: "Disposisi Bantuan Hukum #MED-2026-04 ke BPKH", sub: "Instruksi penelaahan AD/ART Koperasi Rukun Mekar", actor: "Drs. Asep Rusmana, M.Si.", layer: "MIS" },
    { title: "Undangan RAT tercatat via Inking System / Fisik", sub: `${koperasi[6].nama} - Nomor 009/UND-RAT/XII/2026`, actor: "Pak Didi", layer: "TPS" },
    { title: "Laporan Neraca dan LRA tahun anggaran diperbarui", sub: "Status Neraca: Seimbang (Rp 485.000.000)", actor: "Pak Didi", layer: "MIS" },
    { title: "Pendaftaran online baru masuk antrean verifikasi", sub: "KSP Sinar Harapan Bojongsoang (KOP-286)", actor: "Registrasi Online", layer: "TPS" }
  ];

  return {
    koperasi: allKoperasi,
    users,
    ratSchedules,
    mediasiCases,
    diklatAgendas,
    diklatPeserta,
    jukListings,
    keuanganRecords,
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
  status_verifikasi ENUM('Aktif', 'Menunggu Verifikasi', 'Ditolak') NOT NULL DEFAULT 'Aktif',
  sumber_daftar ENUM('Sekretariat', 'Registrasi Online') NOT NULL DEFAULT 'Sekretariat',
  catatan_verifikasi VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_kop_kecamatan (kecamatan),
  INDEX idx_kop_status_rat (status_rat),
  INDEX idx_kop_verifikasi (status_verifikasi)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(20) PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  nama_lengkap VARCHAR(150) NOT NULL,
  jabatan VARCHAR(150) NOT NULL,
  role ENUM('admin_utama', 'admin_pendamping', 'sekretaris', 'bidang_bpkh', 'ketua', 'anggota') NOT NULL,
  koperasi_id VARCHAR(20) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS rat_schedules (
  id VARCHAR(20) PRIMARY KEY,
  koperasi_id VARCHAR(20) NOT NULL,
  nomor_surat VARCHAR(60) NOT NULL DEFAULT '-',
  sumber_berkas ENUM('Web Online', 'Inking System / Fisik', 'WhatsApp') NOT NULL DEFAULT 'Web Online',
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
  status ENUM('Diajukan ke Sekretaris', 'Disposisi Sekretaris ke BPKH', 'Diproses Tim BPKH', 'Selesai') NOT NULL DEFAULT 'Diajukan ke Sekretaris',
  catatan_disposisi TEXT NULL,
  disposisi_oleh VARCHAR(120) NULL,
  disposisi_at TIMESTAMP NULL,
  catatan_progres TEXT NULL,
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

  `CREATE TABLE IF NOT EXISTS keuangan_records (
  id VARCHAR(20) PRIMARY KEY,
  kelompok ENUM('Neraca', 'LRA') NOT NULL,
  jenis_catatan ENUM('Harta (Aktiva)', 'Utang (Kewajiban)', 'Modal Anggota', 'LRA - Realisasi Tahun Lalu', 'LRA - Rencana Tahun Depan') NOT NULL,
  nama_item VARCHAR(160) NOT NULL,
  nominal BIGINT NOT NULL DEFAULT 0,
  tanggal DATE NOT NULL,
  dicatat_oleh VARCHAR(120) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_keu_kelompok (kelompok),
  INDEX idx_keu_tanggal (tanggal)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS activity_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  sub VARCHAR(255) NOT NULL,
  actor VARCHAR(120) NOT NULL DEFAULT 'Sistem',
  layer ENUM('TPS', 'MIS', 'EIS', 'AUTH') NOT NULL DEFAULT 'TPS',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
];

async function seedDatabase(conn) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  await conn.query("DROP TABLE IF EXISTS activity_logs");
  await conn.query("DROP TABLE IF EXISTS keuangan_records");
  await conn.query("DROP TABLE IF EXISTS juk_listings");
  await conn.query("DROP TABLE IF EXISTS diklat_peserta");
  await conn.query("DROP TABLE IF EXISTS diklat_agendas");
  await conn.query("DROP TABLE IF EXISTS mediasi_cases");
  await conn.query("DROP TABLE IF EXISTS rat_schedules");
  await conn.query("DROP TABLE IF EXISTS users");
  await conn.query("DROP TABLE IF EXISTS koperasi");
  await conn.query("SET FOREIGN_KEY_CHECKS = 1");

  for (const ddl of DDL_STATEMENTS) {
    await conn.query(ddl);
  }

  const data = buildSeedData();

  await conn.query(
    `INSERT INTO koperasi (id, nama, badan_hukum, tahun_berdiri, kecamatan, jenis, ketua, telepon, jumlah_anggota, status_rat, alamat, status_verifikasi, sumber_daftar, catatan_verifikasi) VALUES ?`,
    [data.koperasi.map(k => [
      k.id, k.nama, k.badanHukum, k.tahunBerdiri, k.kecamatan, k.jenis, k.ketua,
      k.telepon, k.jumlahAnggota, k.statusRAT, k.alamat, k.statusVerifikasi, k.sumberDaftar, k.catatanVerifikasi
    ])]
  );

  await conn.query(
    `INSERT INTO users (id, username, password_hash, nama_lengkap, jabatan, role, koperasi_id) VALUES ?`,
    [data.users.map(u => [u.id, u.username, u.passwordHash, u.namaLengkap, u.jabatan, u.role, u.koperasiId])]
  );

  await conn.query(
    `INSERT INTO rat_schedules (id, koperasi_id, nomor_surat, sumber_berkas, tanggal, waktu, lokasi, pengurus_hadir, status) VALUES ?`,
    [data.ratSchedules.map(r => [r.id, r.koperasiId, r.nomorSurat, r.sumberBerkas, r.tanggal, r.waktu, r.lokasi, r.pengurusHadir, r.status])]
  );

  await conn.query(
    `INSERT INTO mediasi_cases (id, koperasi_id, jenis, pelapor, telepon, penanggung_jawab, tanggal, ringkasan, status, catatan_disposisi, disposisi_oleh, catatan_progres) VALUES ?`,
    [data.mediasiCases.map(m => [
      m.id, m.koperasiId, m.jenis, m.pelapor, m.telepon, m.penanggungJawab,
      m.tanggal, m.ringkasan, m.status, m.catatanDisposisi, m.disposisiOleh, m.catatanProgres
    ])]
  );

  await conn.query(
    `INSERT INTO diklat_agendas (id, judul, unit, tanggal, lokasi, pemateri, kuota) VALUES ?`,
    [data.diklatAgendas.map(d => [d.id, d.judul, d.unit, d.tanggal, d.lokasi, d.pemateri, d.kuota])]
  );

  await conn.query(
    `INSERT INTO diklat_peserta (diklat_id, nama, nik, telepon, asal_koperasi) VALUES ?`,
    [data.diklatPeserta.map(p => [p.diklatId, p.nama, p.nik, p.telepon, p.asalKoperasi])]
  );

  await conn.query(
    `INSERT INTO juk_listings (id, koperasi_id, produk, sektor, pic, telepon, nominal) VALUES ?`,
    [data.jukListings.map(j => [j.id, j.koperasiId, j.produk, j.sektor, j.pic, j.telepon, j.nominal])]
  );

  await conn.query(
    `INSERT INTO keuangan_records (id, kelompok, jenis_catatan, nama_item, nominal, tanggal, dicatat_oleh) VALUES ?`,
    [data.keuanganRecords.map(k => [k.id, k.kelompok, k.jenisCatatan, k.namaItem, k.nominal, k.tanggal, k.dicatatOleh])]
  );

  await conn.query(
    `INSERT INTO activity_logs (title, sub, actor, layer) VALUES ?`,
    [data.activityLogs.map(a => [a.title, a.sub, a.actor, a.layer])]
  );

  return data.koperasi.filter(k => k.statusVerifikasi === "Aktif").length;
}

function sqlVal(v) {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "number") return String(v);
  return "'" + String(v).replace(/\\/g, "\\\\").replace(/'/g, "''") + "'";
}

function makeInserts(table, cols, rows) {
  const values = rows.map(row => `  (${row.map(sqlVal).join(", ")})`).join(",\n");
  return `INSERT INTO ${table} (${cols.join(", ")}) VALUES\n${values};\n`;
}

function generateSqlDump() {
  const data = buildSeedData();
  const lines = [
    "-- =========================================================",
    "-- SIM-DEKOPINDA Kabupaten Bandung — Skema & Data Awal MySQL",
    "-- Arsitektur 1 Pintu Login Terpadu (RBAC TPS -> MIS -> EIS)",
    "-- 9 Tabel Relasional + 283 Koperasi Aktif + 3 Antrean Verifikasi",
    "-- =========================================================",
    "",
    "CREATE DATABASE IF NOT EXISTS sim_dekopinda CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;",
    "USE sim_dekopinda;",
    "",
    "SET FOREIGN_KEY_CHECKS = 0;",
    "DROP TABLE IF EXISTS activity_logs;",
    "DROP TABLE IF EXISTS keuangan_records;",
    "DROP TABLE IF EXISTS juk_listings;",
    "DROP TABLE IF EXISTS diklat_peserta;",
    "DROP TABLE IF EXISTS diklat_agendas;",
    "DROP TABLE IF EXISTS mediasi_cases;",
    "DROP TABLE IF EXISTS rat_schedules;",
    "DROP TABLE IF EXISTS users;",
    "DROP TABLE IF EXISTS koperasi;",
    "SET FOREIGN_KEY_CHECKS = 1;",
    ""
  ];

  DDL_STATEMENTS.forEach(ddl => lines.push(ddl, ""));

  lines.push(makeInserts(
    "koperasi",
    ["id", "nama", "badan_hukum", "tahun_berdiri", "kecamatan", "jenis", "ketua", "telepon", "jumlah_anggota", "status_rat", "alamat", "status_verifikasi", "sumber_daftar", "catatan_verifikasi"],
    data.koperasi.map(k => [
      k.id, k.nama, k.badanHukum, k.tahunBerdiri, k.kecamatan, k.jenis, k.ketua,
      k.telepon, k.jumlahAnggota, k.statusRAT, k.alamat, k.statusVerifikasi, k.sumberDaftar, k.catatanVerifikasi
    ])
  ));

  lines.push(makeInserts(
    "users",
    ["id", "username", "password_hash", "nama_lengkap", "jabatan", "role", "koperasi_id"],
    data.users.map(u => [u.id, u.username, u.passwordHash, u.namaLengkap, u.jabatan, u.role, u.koperasiId])
  ));

  lines.push(makeInserts(
    "rat_schedules",
    ["id", "koperasi_id", "nomor_surat", "sumber_berkas", "tanggal", "waktu", "lokasi", "pengurus_hadir", "status"],
    data.ratSchedules.map(r => [r.id, r.koperasiId, r.nomorSurat, r.sumberBerkas, r.tanggal, r.waktu, r.lokasi, r.pengurusHadir, r.status])
  ));

  lines.push(makeInserts(
    "mediasi_cases",
    ["id", "koperasi_id", "jenis", "pelapor", "telepon", "penanggung_jawab", "tanggal", "ringkasan", "status", "catatan_disposisi", "disposisi_oleh", "catatan_progres"],
    data.mediasiCases.map(m => [
      m.id, m.koperasiId, m.jenis, m.pelapor, m.telepon, m.penanggungJawab,
      m.tanggal, m.ringkasan, m.status, m.catatanDisposisi, m.disposisiOleh, m.catatanProgres
    ])
  ));

  lines.push(makeInserts(
    "diklat_agendas",
    ["id", "judul", "unit", "tanggal", "lokasi", "pemateri", "kuota"],
    data.diklatAgendas.map(d => [d.id, d.judul, d.unit, d.tanggal, d.lokasi, d.pemateri, d.kuota])
  ));

  lines.push(makeInserts(
    "diklat_peserta",
    ["diklat_id", "nama", "nik", "telepon", "asal_koperasi"],
    data.diklatPeserta.map(p => [p.diklatId, p.nama, p.nik, p.telepon, p.asalKoperasi])
  ));

  lines.push(makeInserts(
    "juk_listings",
    ["id", "koperasi_id", "produk", "sektor", "pic", "telepon", "nominal"],
    data.jukListings.map(j => [j.id, j.koperasiId, j.produk, j.sektor, j.pic, j.telepon, j.nominal])
  ));

  lines.push(makeInserts(
    "keuangan_records",
    ["id", "kelompok", "jenis_catatan", "nama_item", "nominal", "tanggal", "dicatat_oleh"],
    data.keuanganRecords.map(k => [k.id, k.kelompok, k.jenisCatatan, k.namaItem, k.nominal, k.tanggal, k.dicatatOleh])
  ));

  lines.push(makeInserts(
    "activity_logs",
    ["title", "sub", "actor", "layer"],
    data.activityLogs.map(a => [a.title, a.sub, a.actor, a.layer])
  ));

  return lines.join("\n");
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
    console.log(`Seed MySQL selesai: database '${dbName}' siap dengan ${total} koperasi aktif (+3 antrean verifikasi) dan 6 akun resmi (4 Unsur).`);
  } finally {
    await conn.end();
  }
}

if (require.main === module) {
  if (process.argv.includes("--write-sql")) {
    const outPath = path.join(__dirname, "..", "database", "sim_dekopinda.sql");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, generateSqlDump(), "utf8");
    console.log(`File SQL diperbarui: ${outPath}`);
  } else {
    runCliSeed().catch(err => {
      console.error("Gagal seed MySQL:", err.message);
      process.exit(1);
    });
  }
}

module.exports = {
  hashPassword,
  verifyPassword,
  buildSeedData,
  DDL_STATEMENTS,
  seedDatabase,
  generateSqlDump
};
