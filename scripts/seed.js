/**
 * scripts/seed.js — Generator skema MySQL & data awal realistis
 * SIM-DEKOPINDA Kabupaten Bandung (4 Peran Utama, 243 Koperasi Resmi JSON, UU No. 25/1992)
 * Perintah:
 *   npm run seed                     -> buat database, tabel, dan isi data ke MySQL
 *   node scripts/seed.js --write-sql -> perbarui file database/sim_dekopinda.sql
 */
"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const KOPERASI_JSON_PATH = path.join(__dirname, "..", "..", "daftar_koperasi_terdaftar_dekopinda.json");

const KECAMATAN_MATCHERS = [
  ["Solokanjeruk", /solokan\s*jeruk/i],
  ["Pasirjambu", /pasir\s*jambu|p\.\s*jambu|gambung/i],
  ["Dayeuhkolot", /dayeuh\s*kolot|\bdk\b|suka\s*pura/i],
  ["Bojongsoang", /bojong\s*soang|ciganitri|lengkong/i],
  ["Rancaekek", /rancaekek|bojongloa|jelegong/i],
  ["Pameungpeuk", /pameungpeuk|bojongmanggu|langonsari|palasari|sukasari/i],
  ["Kutawaringin", /kutawaringin/i],
  ["Cicalengka", /cicalengka/i],
  ["Pangalengan", /pangalengan/i],
  ["Cilengkrang", /cilengkrang/i],
  ["Cikancung", /cikancung/i],
  ["Cangkuang", /cangkuang/i],
  ["Margaasih", /margaasih/i],
  ["Kertasari", /kertasari/i],
  ["Rancabali", /rancabali|rancabolang/i],
  ["Margahayu", /margahayu|sayati|sukamenak|terusan kopo/i],
  ["Baleendah", /baleendah|b\.\s*endah|jaksanaranata|jelekong|siliwangi/i],
  ["Cimenyan", /cimenyan|cibeunying/i],
  ["Banjaran", /banjaran/i],
  ["Majalaya", /majalaya|majasetra/i],
  ["Ciparay", /ciparay|pakutandang|ciheulang|madur\s*endah/i],
  ["Cileunyi", /cileunyi|cinunuk|cimekar/i],
  ["Katapang", /katapang|gandasari|sangkan hurip/i],
  ["Ciwidey", /ciwidey/i],
  ["Cimaung", /cimaung|lamajan|cikalong|campaka mulya/i],
  ["Arjasari", /arjasari|rancakole/i],
  ["Nagreg", /nagreg/i],
  ["Pacet", /pacet/i],
  ["Ibun", /ibun/i],
  ["Paseh", /paseh/i],
  ["Cibiru", /cibiru/i],
  ["Soreang", /soreang|komplek pemda|pamekaran|cipatik|gading selatan|gading tutuka|cingcin/i]
];

function extractKecamatan(alamat, namaKoperasi) {
  const s = String(alamat || "").trim();
  if (s && s !== "-") {
    for (const [label, re] of KECAMATAN_MATCHERS) {
      if (re.test(s)) return label;
    }
  }
  const n = String(namaKoperasi || "").trim();
  if (n) {
    for (const [label, re] of KECAMATAN_MATCHERS) {
      if (re.test(n)) return label;
    }
  }
  return "Kab. Bandung";
}

function extractDesa(alamat) {
  const s = String(alamat || "").trim();
  const m = s.match(/Ds\.?\s+([A-Za-z][A-Za-z\s'-]{1,28}?)(?=\s+(?:Kec|Jl|Rt|RT|RW|No|Km|KM|Dayeuhkolot|Bojongsoang|Pameungpeuk|Pasir|Cileunyi|Kertasari|Arjasari|Nagreg|Ibun|Pacet|Cangkuang|Katapang|Majalaya|Ciparay|Banjaran|Soreang|Baleendah|Cimenyan|Rancaekek)|,|$)/i);
  return m ? m[1].trim() : "-";
}

function inferJenisKoperasi(nama) {
  const n = String(nama || "");
  if (/^(KSP|KSPPS|KBMT|Kopdit|KPRI|KP-RI|KEPEG|Kopeg|KOPKARTA|PK-PRI|Puskoppontren|PKKB)/i.test(n)) return "Simpan Pinjam";
  if (/^(KUD|KPBS|Kopti|KOP\.\s*Gapoktan|KAU\s*Gapoktan|Koperasi\s*Argaberry)/i.test(n)) return "Produsen";
  if (/(Koppas|Kopkar|KOPKAR|KOWARI|Kopwan|KOPWAN|KOWADES|KOWAGA|Koppontren|Kopontren|Primkop|KOPAGA|KOPMA|KOPINKRA|KOBISMA|KOBINTAN|KOPPINDO|KOPERTA|KOCIMA|PKK|Mesjid|DKM|Majelis)/i.test(n)) return "Konsumen";
  return "Jasa";
}

function loadOfficialKoperasiJson() {
  if (!fs.existsSync(KOPERASI_JSON_PATH)) {
    throw new Error(`File data resmi tidak ditemukan: ${KOPERASI_JSON_PATH}`);
  }
  const rows = JSON.parse(fs.readFileSync(KOPERASI_JSON_PATH, "utf8"));
  if (!Array.isArray(rows) || rows.length !== 243) {
    throw new Error(`Jumlah data resmi harus tepat 243 koperasi (ditemukan: ${Array.isArray(rows) ? rows.length : "bukan array"}).`);
  }
  return rows;
}

const NAMA_KETUA_D = ["H. Asep", "Dedi", "Hendra", "Ujang", "Yayat", "Tatang", "Rina", "Siti", "Dewi", "Euis", "Agus", "Budi", "Drs. Iwan", "Cecep", "Nani"];
const NAMA_KETUA_B = ["Suryana", "Hidayat", "Kurniawan", "Setiawan", "Permana", "Nugraha", "Rohman", "Kartika", "Rahmawati", "Sutisna", "Supriadi", "Mulyana", "Hermawan"];

const KETUA_OVERRIDES = {
  11: "Ujang Rohman",
  21: "Drs. H. Dadang Hermawan",
  30: "H. Maman Sutisna",
  65: "Dra. Hj. Euis Kartika",
  80: "AKP Dedi Supriadi",
  109: "H. Aun Gunawan",
  133: "H. Endang Suryana",
  204: "H. Ahmad Hidayat",
  243: "Tatang Suhendar"
};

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
  const officialRows = loadOfficialKoperasiJson();

  // 243 Koperasi Anggota Terdaftar resmi dari daftar_koperasi_terdaftar_dekopinda.json
  const koperasi = officialRows.map((row) => {
    const no = Number(row.no);
    const noAnggota = String(row.noAnggota || "").trim();
    const nama = String(row.namaKoperasi || "").replace(/"/g, "").replace(/\s{2,}/g, " ").trim();
    const alamatRaw = String(row.alamat || "").trim();
    const alamat = (alamatRaw && alamatRaw !== "-") ? alamatRaw : "Belum tercantum di papan (Kab. Bandung)";

    const tahun = no === 133 ? 2012 : (1985 + ((no * 7) % 39));
    const anggota = no === 133 ? 214 : (35 + ((no * 23) % 360));
    const modRat = no % 10;
    const statusRAT = [11, 28, 36, 43, 80, 133, 155, 204].includes(no)
      ? "Terjadwal"
      : ([8, 16, 48, 52, 100, 109, 214, 234, 241, 243].includes(no) ? "Sudah RAT" : (modRat <= 5 ? "Sudah RAT" : (modRat <= 7 ? "Terjadwal" : "Belum RAT")));
    const phoneSuffix = String(10000000 + ((no * 7919) % 89999999));

    return {
      id: `KOP-${pad3(no)}`,
      noAnggota,
      nama,
      badanHukum: noAnggota,
      tahunBerdiri: String(tahun),
      kecamatan: extractKecamatan(alamatRaw, nama),
      desaKelurahan: extractDesa(alamat),
      jenis: inferJenisKoperasi(nama),
      ketua: KETUA_OVERRIDES[no] || `${NAMA_KETUA_D[(no * 7) % NAMA_KETUA_D.length]} ${NAMA_KETUA_B[(no * 11) % NAMA_KETUA_B.length]}`,
      telepon: `0812${phoneSuffix}`,
      jumlahAnggota: anggota,
      statusRAT,
      alamat,
      buktiBadanHukum: `SK-Anggota-${noAnggota}.pdf`,
      buktiBadanHukumUrl: `demo/SK-Anggota-${noAnggota}.pdf`,
      statusVerifikasi: "Aktif",
      sumberDaftar: "Papan Anggota",
      catatanVerifikasi: `Terdaftar resmi pada Papan Daftar Koperasi Anggota No. ${String(no).padStart(2, "0")}.`
    };
  });

  // 3 Antrean Pendaftaran Online baru (Menunggu Verifikasi Sekretariat)
  const pendingKoperasi = [
    {
      id: "KOP-244",
      noAnggota: "100400321",
      nama: "Koperasi Tani Sugih Ciwidey",
      badanHukum: "100400321",
      tahunBerdiri: "2026",
      kecamatan: "Ciwidey",
      desaKelurahan: "Lebakmuncang",
      jenis: "Produsen",
      ketua: "Ujang Kurnia",
      telepon: "081344556677",
      jumlahAnggota: 48,
      statusRAT: "Belum RAT",
      alamat: "Jl. Raya Ciwidey KM 28",
      buktiBadanHukum: "SK-BH-Tani-Sugih.pdf",
      buktiBadanHukumUrl: "demo/SK-BH-Tani-Sugih.pdf",
      statusVerifikasi: "Menunggu Verifikasi",
      sumberDaftar: "Registrasi Online",
      catatanVerifikasi: null
    },
    {
      id: "KOP-245",
      noAnggota: "100400322",
      nama: "Kopwan Berkah Mandiri Majalaya",
      badanHukum: "100400322",
      tahunBerdiri: "2025",
      kecamatan: "Majalaya",
      desaKelurahan: "Majakerta",
      jenis: "Konsumen",
      ketua: "Eulis Suminar",
      telepon: "085712349876",
      jumlahAnggota: 65,
      statusRAT: "Belum RAT",
      alamat: "Jl. Tengah Majalaya No. 42",
      buktiBadanHukum: "SK-BH-Berkah-Mandiri.pdf",
      buktiBadanHukumUrl: "demo/SK-BH-Berkah-Mandiri.pdf",
      statusVerifikasi: "Menunggu Verifikasi",
      sumberDaftar: "Registrasi Online",
      catatanVerifikasi: null
    },
    {
      id: "KOP-246",
      noAnggota: "100400323",
      nama: "KSP Karya Pemuda Rancaekek",
      badanHukum: "100400323",
      tahunBerdiri: "2026",
      kecamatan: "Rancaekek",
      desaKelurahan: "Rancaekek Wetan",
      jenis: "Simpan Pinjam",
      ketua: "Rizal Fauzi",
      telepon: "081987654321",
      jumlahAnggota: 42,
      statusRAT: "Belum RAT",
      alamat: "Jl. Raya Rancaekek KM 22",
      buktiBadanHukum: "SK-BH-Karya-Pemuda.pdf",
      buktiBadanHukumUrl: "demo/SK-BH-Karya-Pemuda.pdf",
      statusVerifikasi: "Menunggu Verifikasi",
      sumberDaftar: "Registrasi Online",
      catatanVerifikasi: null
    }
  ];

  const allKoperasi = koperasi.concat(pendingKoperasi);

  // 4 Peran Akun Login Utama
  const users = [
    { id: "USR-001", username: "ketua", passwordHash: hashPassword("Ketua@2026", "dekopinda_ktua"), namaLengkap: "H. Juanda, M.M.", jabatan: "Ketua DEKOPINDA", role: "ketua", koperasiId: null },
    { id: "USR-002", username: "sekretariat", passwordHash: hashPassword("Sekretariat@2026", "dekopinda_sekr"), namaLengkap: "Sekretaris & Bagian Umum DEKOPINDA", jabatan: "Sekretariat DEKOPINDA", role: "sekretariat", koperasiId: null },
    { id: "USR-003", username: "bendahara", passwordHash: hashPassword("Bendahara@2026", "dekopinda_bend"), namaLengkap: "Bendahara DEKOPINDA", jabatan: "Bendahara DEKOPINDA", role: "bendahara", koperasiId: null },
    { id: "USR-004", username: "rukunmekar", passwordHash: hashPassword("Anggota@2026", "dekopinda_angg"), namaLengkap: "H. Endang Suryana", jabatan: "Pengurus - KSP Rukun Mekar", role: "anggota", koperasiId: "KOP-133" }
  ];

  // Alur RAT otomatis sampai ke Ketua (4 status) + hasil LPJ
  const ratSchedules = [
    {
      id: "RAT-001",
      koperasiId: "KOP-109",
      nomorSurat: "004/KPBS/UND-RAT/II/2026",
      sumberBerkas: "Surat Fisik / Kantor",
      fileLaporan: "Laporan_RAT_KPBS_2026.pdf",
      fileLaporanUrl: "demo/Laporan_RAT_KPBS_2026.pdf",
      tanggal: "2026-02-21",
      waktu: "09:00",
      lokasi: "Aula KPBS Pangalengan",
      pengurusHadir: "H. Rois Arifin, S.Pd (Wakil Ketua)",
      status: "Selesai Hadir",
      hasilLpj: "LPJ Diterima",
      catatanPembinaan: "RAT berlangsung tertib dan laporan pertanggungjawaban diterima penuh.",
      fileHasilRat: "Notulen_RAT_KPBS_2026.pdf",
      fileHasilRatUrl: "demo/Notulen_RAT_KPBS_2026.pdf",
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-002",
      koperasiId: "KOP-243",
      nomorSurat: "009/KAU-P/UND-RAT/III/2026",
      sumberBerkas: "Web Online",
      fileLaporan: "Laporan_RAT_Puspa_2026.pdf",
      fileLaporanUrl: "demo/Laporan_RAT_Puspa_2026.pdf",
      tanggal: "2026-03-18",
      waktu: "09:30",
      lokasi: "Balai Desa Cibeunying Cimenyan",
      pengurusHadir: "H. Wawan Ruswandi, S.Pd (Ketua Bidang Organisasi & Keanggotaan)",
      status: "Selesai Hadir",
      hasilLpj: "LPJ Diterima dengan Catatan",
      catatanPembinaan: "Disarankan memperkuat pencatatan simpanan anggota secara digital.",
      fileHasilRat: "Notulen_RAT_Puspa_2026.pdf",
      fileHasilRatUrl: "demo/Notulen_RAT_Puspa_2026.pdf",
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-003",
      koperasiId: "KOP-133",
      nomorSurat: "014/KRM/UND-RAT/IV/2026",
      sumberBerkas: "Web Online",
      fileLaporan: "Draft_RAT_RukunMekar_2026.pdf",
      fileLaporanUrl: "demo/Draft_RAT_RukunMekar_2026.pdf",
      tanggal: "2026-04-22",
      waktu: "09:00",
      lokasi: "Jl. Ciganitri Bojongsoang",
      pengurusHadir: "Menunggu Penugasan Ketua",
      status: "Menunggu Penugasan Ketua",
      hasilLpj: null,
      catatanPembinaan: null,
      fileHasilRat: null,
      fileHasilRatUrl: null,
      ditugaskanOleh: null
    },
    {
      id: "RAT-004",
      koperasiId: "KOP-080",
      nomorSurat: "022/PRIM/UND-RAT/VI/2026",
      sumberBerkas: "WhatsApp",
      fileLaporan: "LPJ_Primkoppabri_2026.pdf",
      fileLaporanUrl: "demo/LPJ_Primkoppabri_2026.pdf",
      tanggal: "2026-06-12",
      waktu: "10:00",
      lokasi: "Jl. Terusan Kopo No. 453",
      pengurusHadir: "Menunggu Penugasan Ketua",
      status: "Menunggu Penugasan Ketua",
      hasilLpj: null,
      catatanPembinaan: null,
      fileHasilRat: null,
      fileHasilRatUrl: null,
      ditugaskanOleh: null
    },
    {
      id: "RAT-005",
      koperasiId: "KOP-204",
      nomorSurat: "029/KOPTI/UND-RAT/VII/2026",
      sumberBerkas: "Web Online",
      fileLaporan: "LPJ_KOPTI_2026.pdf",
      fileLaporanUrl: "demo/LPJ_KOPTI_2026.pdf",
      tanggal: "2026-07-15",
      waktu: "09:00",
      lokasi: "Baleendah Komplek Pasar",
      pengurusHadir: "Drs. Dedi Kurniadi (Ketua Divisi Kelembagaan)",
      status: "Ditugaskan",
      hasilLpj: null,
      catatanPembinaan: "Harap membawa laporan pembinaan setelah rapat selesai.",
      fileHasilRat: null,
      fileHasilRatUrl: null,
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-006",
      koperasiId: "KOP-011",
      nomorSurat: "031/SS/UND-RAT/VIII/2026",
      sumberBerkas: "Surat Fisik / Kantor",
      fileLaporan: "Draft_RAT_SinarSejahtera.pdf",
      fileLaporanUrl: "demo/Draft_RAT_SinarSejahtera.pdf",
      tanggal: "2026-08-20",
      waktu: "10:00",
      lokasi: "Maruyung Pacet",
      pengurusHadir: "Seluruh Pimpinan Berhalangan (Minta Laporan Hasil RAT)",
      status: "Berhalangan - Menunggu Laporan",
      hasilLpj: null,
      catatanPembinaan: "Seluruh unsur pimpinan memiliki agenda bersamaan; koperasi diminta mengirim laporan hasil RAT.",
      fileHasilRat: null,
      fileHasilRatUrl: null,
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-007",
      koperasiId: "KOP-008",
      nomorSurat: "002/RRKR/UND-RAT/I/2026",
      sumberBerkas: "Surat Fisik / Kantor",
      fileLaporan: "Laporan_RAT_RepehRapih_2026.pdf",
      fileLaporanUrl: "demo/Laporan_RAT_RepehRapih_2026.pdf",
      tanggal: "2026-01-24",
      waktu: "09:00",
      lokasi: "Gedung Komplek Pemda Soreang",
      pengurusHadir: "H. Juanda, M.M. (Ketua)",
      status: "Selesai Hadir",
      hasilLpj: "LPJ Diterima",
      catatanPembinaan: "SHU telah dibagikan tepat waktu dan buku administrasi sangat tertib.",
      fileHasilRat: "Notulen_RAT_RepehRapih_2026.pdf",
      fileHasilRatUrl: "demo/Notulen_RAT_RepehRapih_2026.pdf",
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-008",
      koperasiId: "KOP-241",
      nomorSurat: "007/ALIT/UND-RAT/II/2026",
      sumberBerkas: "Web Online",
      fileLaporan: "Laporan_RAT_AlIttifaq_2026.pdf",
      fileLaporanUrl: "demo/Laporan_RAT_AlIttifaq_2026.pdf",
      tanggal: "2026-02-14",
      waktu: "09:30",
      lokasi: "Aula Koppontren Al-Ittifaq Rancabali",
      pengurusHadir: "Lina Marlina Susana, S.Pd., ME.sy (Ketua Bidang Pendidikan, Pelatihan & Kelembagaan)",
      status: "Selesai Hadir",
      hasilLpj: "LPJ Diterima",
      catatanPembinaan: "Model kemitraan agrobisnis pesantren direkomendasikan sebagai percontohan.",
      fileHasilRat: "Notulen_RAT_AlIttifaq_2026.pdf",
      fileHasilRatUrl: "demo/Notulen_RAT_AlIttifaq_2026.pdf",
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-009",
      koperasiId: "KOP-052",
      nomorSurat: "011/WAL/UND-RAT/III/2026",
      sumberBerkas: "WhatsApp",
      fileLaporan: "Laporan_RAT_Walatra_2026.pdf",
      fileLaporanUrl: "demo/Laporan_RAT_Walatra_2026.pdf",
      tanggal: "2026-03-08",
      waktu: "09:00",
      lokasi: "Kantor KUD Walatra Pangalengan",
      pengurusHadir: "Lili Romli, S.Pd (Ketua Divisi Keanggotaan)",
      status: "Selesai Hadir",
      hasilLpj: "LPJ Diterima dengan Catatan",
      catatanPembinaan: "Perlu pemutakhiran daftar anggota aktif pada buku induk.",
      fileHasilRat: "Notulen_RAT_Walatra_2026.pdf",
      fileHasilRatUrl: "demo/Notulen_RAT_Walatra_2026.pdf",
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-010",
      koperasiId: "KOP-016",
      nomorSurat: "018/KBI/UND-RAT/IV/2026",
      sumberBerkas: "Web Online",
      fileLaporan: "Laporan_RAT_BudiIstri_2026.pdf",
      fileLaporanUrl: "demo/Laporan_RAT_BudiIstri_2026.pdf",
      tanggal: "2026-04-11",
      waktu: "10:00",
      lokasi: "Balai Desa Citeureup Dayeuhkolot",
      pengurusHadir: "Fachrina Fahny (Ketua Divisi Sosialisasi)",
      status: "Selesai Hadir",
      hasilLpj: "LPJ Diterima",
      catatanPembinaan: "Partisipasi anggota perempuan sangat tinggi mencapai 86%.",
      fileHasilRat: "Notulen_RAT_BudiIstri_2026.pdf",
      fileHasilRatUrl: "demo/Notulen_RAT_BudiIstri_2026.pdf",
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-011",
      koperasiId: "KOP-100",
      nomorSurat: "025/KPC/UND-RAT/V/2026",
      sumberBerkas: "Surat Fisik / Kantor",
      fileLaporan: "Laporan_RAT_KoppasCiparay_2026.pdf",
      fileLaporanUrl: "demo/Laporan_RAT_KoppasCiparay_2026.pdf",
      tanggal: "2026-05-19",
      waktu: "09:00",
      lokasi: "Komplek Pasar Ciparay",
      pengurusHadir: "H. Wawan Karnawan, SE (Ketua Divisi Organisasi)",
      status: "Selesai Hadir",
      hasilLpj: "LPJ Tidak Diterima",
      catatanPembinaan: "Anggota meminta audit ulang piutang pedagang pasar dan penjadwalan RAT lanjutan.",
      fileHasilRat: "Notulen_RAT_KoppasCiparay_2026.pdf",
      fileHasilRatUrl: "demo/Notulen_RAT_KoppasCiparay_2026.pdf",
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-012",
      koperasiId: "KOP-028",
      nomorSurat: "034/DI/UND-RAT/IX/2026",
      sumberBerkas: "Web Online",
      fileLaporan: "Draft_RAT_DewaIndra_2026.pdf",
      fileLaporanUrl: "demo/Draft_RAT_DewaIndra_2026.pdf",
      tanggal: "2026-09-12",
      waktu: "09:00",
      lokasi: "Jl. Ciganitri II Bojongsoang",
      pengurusHadir: "Ishak Fauzi, S.Pd., M.M (Ketua Divisi Pendidikan & Pelatihan)",
      status: "Ditugaskan",
      hasilLpj: null,
      catatanPembinaan: "Koordinasikan konfirmasi kehadiran H-2 bersama sekretariat.",
      fileHasilRat: null,
      fileHasilRatUrl: null,
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-013",
      koperasiId: "KOP-036",
      nomorSurat: "038/SAB/UND-RAT/X/2026",
      sumberBerkas: "WhatsApp",
      fileLaporan: "Draft_RAT_Sabilulungan_2026.pdf",
      fileLaporanUrl: "demo/Draft_RAT_Sabilulungan_2026.pdf",
      tanggal: "2026-10-17",
      waktu: "09:30",
      lokasi: "Desa Cileunyi Kulon",
      pengurusHadir: "Menunggu Penugasan Ketua",
      status: "Menunggu Penugasan Ketua",
      hasilLpj: null,
      catatanPembinaan: null,
      fileHasilRat: null,
      fileHasilRatUrl: null,
      ditugaskanOleh: null
    },
    {
      id: "RAT-014",
      koperasiId: "KOP-155",
      nomorSurat: "042/DCN/UND-RAT/XI/2026",
      sumberBerkas: "Web Online",
      fileLaporan: "Draft_RAT_CahayaNararay_2026.pdf",
      fileLaporanUrl: "demo/Draft_RAT_CahayaNararay_2026.pdf",
      tanggal: "2026-11-14",
      waktu: "10:00",
      lokasi: "Jl. Marga Sari Cibiru",
      pengurusHadir: "Seluruh Pimpinan Berhalangan (Minta Laporan Hasil RAT)",
      status: "Berhalangan - Menunggu Laporan",
      hasilLpj: null,
      catatanPembinaan: "Jadwal bentrok dengan Rakerda; mohon koperasi mengunggah Laporan Hasil RAT.",
      fileHasilRat: null,
      fileHasilRatUrl: null,
      ditugaskanOleh: "H. Juanda, M.M."
    },
    {
      id: "RAT-015",
      koperasiId: "KOP-043",
      nomorSurat: "046/KPB/UND-RAT/XII/2026",
      sumberBerkas: "Surat Fisik / Kantor",
      fileLaporan: "Draft_RAT_KoppasBanjaran_2026.pdf",
      fileLaporanUrl: "demo/Draft_RAT_KoppasBanjaran_2026.pdf",
      tanggal: "2026-12-22",
      waktu: "09:00",
      lokasi: "Aula Koppas Banjaran",
      pengurusHadir: "Enceng Sutisna, SE (Ketua Divisi Advokasi)",
      status: "Ditugaskan",
      hasilLpj: null,
      catatanPembinaan: "Pastikan laporan keuangan neraca tahun berjalan sudah dilampirkan.",
      fileHasilRat: null,
      fileHasilRatUrl: null,
      ditugaskanOleh: "H. Juanda, M.M."
    }
  ];

  // Alur Mediasi otomatis sampai ke Ketua (5 status)
  const mediasiCases = [
    {
      id: "MED-2026-01",
      koperasiId: "KOP-204",
      jenis: "Bantuan Hukum",
      sumberBerkas: "Surat Fisik / Kantor",
      pelapor: "H. Ahmad Hidayat",
      jabatanPelapor: "Ketua Kopti Kab. Bandung",
      telepon: "085722334411",
      penanggungJawab: "Menunggu Keputusan Ketua",
      tanggal: "2026-12-18",
      ringkasan: "Permohonan pendampingan hukum terkait verifikasi legalitas aset gudang kedelai koperasi.",
      filePengajuan: "Surat_Permohonan_KOPTI.pdf",
      filePengajuanUrl: "demo/Surat_Permohonan_KOPTI.pdf",
      fileHasil: null,
      fileHasilUrl: null,
      status: "Menunggu Keputusan Ketua",
      arahanKetua: null,
      arahanKetuaOleh: null,
      alasanEskalasi: null,
      catatanProgres: null
    },
    {
      id: "MED-2026-02",
      koperasiId: "KOP-030",
      jenis: "Mediasi Konflik",
      sumberBerkas: "WhatsApp",
      pelapor: "H. Maman Sutisna",
      jabatanPelapor: "Ketua Primkopabri Majalaya",
      telepon: "082199887766",
      penanggungJawab: "Menunggu Keputusan Ketua",
      tanggal: "2026-12-19",
      ringkasan: "Perbedaan tafsir pengurus dan pengawas mengenai jadwal pergantian kepengurusan tahun buku.",
      filePengajuan: "Kronologi_Majalaya_2026.pdf",
      filePengajuanUrl: "demo/Kronologi_Majalaya_2026.pdf",
      fileHasil: null,
      fileHasilUrl: null,
      status: "Menunggu Keputusan Ketua",
      arahanKetua: null,
      arahanKetuaOleh: null,
      alasanEskalasi: null,
      catatanProgres: null
    },
    {
      id: "MED-2026-03",
      koperasiId: "KOP-065",
      jenis: "Mediasi Konflik",
      sumberBerkas: "Web Online",
      pelapor: "Dra. Hj. Euis Kartika",
      jabatanPelapor: "Ketua KPRI Bina Sejahtera",
      telepon: "081321456789",
      penanggungJawab: "Andri Novandi, S.Pt (Ketua Bidang Advokasi & Sosialisasi)",
      tanggal: "2026-12-14",
      ringkasan: "Klarifikasi jadwal pembagian Sisa Hasil Usaha (SHU) antara pengurus dan perwakilan anggota.",
      filePengajuan: "Permohonan_Mediasi_BinaSejahtera.pdf",
      filePengajuanUrl: "demo/Permohonan_Mediasi_BinaSejahtera.pdf",
      fileHasil: null,
      fileHasilUrl: null,
      status: "Mediasi Pimpinan",
      arahanKetua: "Mohon Ketua Bidang Advokasi & Sosialisasi memfasilitasi musyawarah awal bersama pengurus.",
      arahanKetuaOleh: "H. Juanda, M.M.",
      alasanEskalasi: null,
      catatanProgres: "Pertemuan klarifikasi pertama telah dijadwalkan di Sekretariat."
    },
    {
      id: "MED-2026-04",
      koperasiId: "KOP-133",
      jenis: "Bantuan Hukum",
      sumberBerkas: "Web Online",
      pelapor: "H. Endang Suryana",
      jabatanPelapor: "Ketua KSP Rukun Mekar",
      telepon: "081211889900",
      penanggungJawab: "Saefudin — BPKH",
      tanggal: "2026-12-11",
      ringkasan: "Konsultasi penyesuaian Anggaran Dasar dan pembaruan perizinan unit simpan pinjam.",
      filePengajuan: "Draft_AD_ART_RukunMekar.pdf",
      filePengajuanUrl: "demo/Draft_AD_ART_RukunMekar.pdf",
      fileHasil: null,
      fileHasilUrl: null,
      status: "Eskalasi BPKH",
      arahanKetua: "Eskalasi ke BPKH (Saefudin) karena memerlukan telaah hukum AD/ART.",
      arahanKetuaOleh: "H. Juanda, M.M.",
      alasanEskalasi: "Diperlukan pendampingan legalitas formal oleh Tim BPKH.",
      catatanProgres: "Menunggu jadwal telaah bersama Tim BPKH."
    },
    {
      id: "MED-2026-05",
      koperasiId: "KOP-243",
      jenis: "Mediasi Konflik",
      sumberBerkas: "Surat Fisik / Kantor",
      pelapor: "Tatang Suhendar",
      jabatanPelapor: "Ketua KAU Puspa",
      telepon: "081223344556",
      penanggungJawab: "Saefudin — BPKH",
      tanggal: "2026-11-28",
      ringkasan: "Klarifikasi hak suara anggota menjelang Rapat Anggota Luar Biasa telah disepakati bersama.",
      filePengajuan: "Pengajuan_Mediasi_KAUPuspa.pdf",
      filePengajuanUrl: "demo/Pengajuan_Mediasi_KAUPuspa.pdf",
      fileHasil: "Berita_Acara_Mediasi_KAUPuspa.pdf",
      fileHasilUrl: "demo/Berita_Acara_Mediasi_KAUPuspa.pdf",
      status: "Selesai",
      arahanKetua: "Eskalasi ke BPKH untuk penyusunan berita acara hukum.",
      arahanKetuaOleh: "H. Juanda, M.M.",
      alasanEskalasi: "Kesepakatan dituangkan dalam berita acara resmi.",
      catatanProgres: "Berita acara kesepakatan telah ditandatangani kedua belah pihak."
    },
    {
      id: "MED-2026-06",
      koperasiId: "KOP-070",
      jenis: "Bantuan Hukum",
      sumberBerkas: "Surat Fisik / Kantor",
      pelapor: "Rina Rahmawati",
      jabatanPelapor: "Sekretaris KSP Melati",
      telepon: "081377889911",
      penanggungJawab: "Saefudin — BPKH",
      tanggal: "2026-12-05",
      ringkasan: "Pendampingan somasi penagihan pinjaman macet anggota skala besar yang berpotensi ke pengadilan.",
      filePengajuan: "Surat_Kuasa_KSP_Melati.pdf",
      filePengajuanUrl: "demo/Surat_Kuasa_KSP_Melati.pdf",
      fileHasil: null,
      fileHasilUrl: null,
      status: "Diproses BPKH",
      arahanKetua: "Segera didampingi BPKH karena masuk tahap somasi kedua.",
      arahanKetuaOleh: "H. Juanda, M.M.",
      alasanEskalasi: "Mediasi awal pimpinan belum menemukan kesepakatan pelunasan.",
      catatanProgres: "Tim BPKH telah mengirim surat undangan klarifikasi resmi terakhir."
    },
    {
      id: "MED-2026-07",
      koperasiId: "KOP-009",
      jenis: "Mediasi Konflik",
      sumberBerkas: "WhatsApp",
      pelapor: "Cecep Mulyana",
      jabatanPelapor: "Pengurus KUD Tani Mukti Ciwidey",
      telepon: "085266554433",
      penanggungJawab: "H. Rois Arifin, S.Pd (Wakil Ketua)",
      tanggal: "2026-12-16",
      ringkasan: "Koordinasi pembagian jadwal distribusi pupuk bersubsidi antar kelompok tani anggota KUD.",
      filePengajuan: "Surat_Mediasi_TaniMukti.pdf",
      filePengajuanUrl: "demo/Surat_Mediasi_TaniMukti.pdf",
      fileHasil: null,
      fileHasilUrl: null,
      status: "Mediasi Pimpinan",
      arahanKetua: "Lakukan musyawarah lapangan bersama ketua kelompok tani.",
      arahanKetuaOleh: "H. Juanda, M.M.",
      alasanEskalasi: null,
      catatanProgres: "Pertemuan direncanakan di kantor KUD Ciwidey minggu depan."
    },
    {
      id: "MED-2026-08",
      koperasiId: "KOP-130",
      jenis: "Bantuan Hukum",
      sumberBerkas: "Web Online",
      pelapor: "Budi Permana",
      jabatanPelapor: "Ketua Kopkar PT. Ceres",
      telepon: "081244332211",
      penanggungJawab: "Menunggu Keputusan Ketua",
      tanggal: "2026-12-21",
      ringkasan: "Konsultasi draf perjanjian kerja sama pengelolaan kantin karyawan dengan pihak manajemen perusahaan.",
      filePengajuan: "Draft_PKS_Kopkar_Ceres.pdf",
      filePengajuanUrl: "demo/Draft_PKS_Kopkar_Ceres.pdf",
      fileHasil: null,
      fileHasilUrl: null,
      status: "Menunggu Keputusan Ketua",
      arahanKetua: null,
      arahanKetuaOleh: null,
      alasanEskalasi: null,
      catatanProgres: null
    },
    {
      id: "MED-2026-09",
      koperasiId: "KOP-241",
      jenis: "Bantuan Hukum",
      sumberBerkas: "Surat Fisik / Kantor",
      pelapor: "Agus Nugraha",
      jabatanPelapor: "Bendahara Koppontren Al-Ittifaq",
      telepon: "081322446688",
      penanggungJawab: "Saefudin — BPKH",
      tanggal: "2026-10-19",
      ringkasan: "Penelaahan klausul kontrak kemitraan rantai pasok sayuran organik dengan jaringan ritel modern.",
      filePengajuan: "Draft_Kontrak_AlIttifaq.pdf",
      filePengajuanUrl: "demo/Draft_Kontrak_AlIttifaq.pdf",
      fileHasil: "Berita_Acara_Telaah_AlIttifaq.pdf",
      fileHasilUrl: "demo/Berita_Acara_Telaah_AlIttifaq.pdf",
      status: "Selesai",
      arahanKetua: "Eskalasi ke BPKH untuk review klausul kontrak hukum.",
      arahanKetuaOleh: "H. Juanda, M.M.",
      alasanEskalasi: "Diperlukan telaah hukum perdata pada klausul pembayaran.",
      catatanProgres: "Klausul pembayaran diperbaiki dan perjanjian telah ditandatangani."
    },
    {
      id: "MED-2026-10",
      koperasiId: "KOP-179",
      jenis: "Mediasi Konflik",
      sumberBerkas: "Web Online",
      pelapor: "Nani Kartika",
      jabatanPelapor: "Ketua KOPMA STT Telkom",
      telepon: "085788990022",
      penanggungJawab: "H. Wawan Ruswandi, S.Pd (Ketua Bidang Organisasi & Keanggotaan)",
      tanggal: "2026-11-09",
      ringkasan: "Penyelarasan mekanisme serah terima pengurus koperasi mahasiswa lintas angkatan.",
      filePengajuan: "Surat_KOPMA_STT_Telkom.pdf",
      filePengajuanUrl: "demo/Surat_KOPMA_STT_Telkom.pdf",
      fileHasil: "Berita_Acara_Sertijab_KOPMA.pdf",
      fileHasilUrl: "demo/Berita_Acara_Sertijab_KOPMA.pdf",
      status: "Selesai",
      arahanKetua: "Tugaskan Bidang Organisasi & Keanggotaan untuk memfasilitasi sertijab.",
      arahanKetuaOleh: "H. Juanda, M.M.",
      alasanEskalasi: null,
      catatanProgres: "Serah terima jabatan selesai disaksikan pembina kampus."
    }
  ];

  // Diklat & Lembaga Teknis (LAPENKOPDA, BKWK, BKPK = Badan Komunikasi Pemuda Koperasi)
  const diklatAgendas = [
    {
      id: "DIK-001",
      judul: "Pelatihan Tata Kelola Keuangan dan Pelaporan RAT",
      unit: "LAPENKOPDA",
      sasaran: "Pengurus & Anggota Koperasi (Hasil Rakerda)",
      tanggal: "2026-12-27",
      lokasi: "Aula Sekretariat DEKOPINDA Kab. Bandung",
      pemateri: "Ahmad Fadhila",
      kuota: 40,
      fileMateri: "Modul_Tata_Kelola_RAT_2026.pdf",
      fileMateriUrl: "demo/Modul_Tata_Kelola_RAT_2026.pdf",
      statusPersetujuan: "Disetujui / Dibuka",
      catatanKetua: "Disetujui sesuai hasil Rapat Pimpinan.",
      disetujuiOleh: "H. Juanda, M.M."
    },
    {
      id: "DIK-002",
      judul: "Sosialisasi Kewirausahaan Perempuan Berkoperasi",
      unit: "BKWK",
      sasaran: "Anggota Wanita & Pengurus Koperasi",
      tanggal: "2026-12-30",
      lokasi: "Gedung Serbaguna Baleendah",
      pemateri: "Eulis Rostikawati",
      kuota: 50,
      fileMateri: "Materi_Kewirausahaan_BKWK.pdf",
      fileMateriUrl: "demo/Materi_Kewirausahaan_BKWK.pdf",
      statusPersetujuan: "Disetujui / Dibuka",
      catatanKetua: "Prioritaskan keterwakilan koperasi binaan wilayah selatan.",
      disetujuiOleh: "H. Juanda, M.M."
    },
    {
      id: "DIK-003",
      judul: "Edukasi Perkoperasian Pemuda, Siswa SMA & Mahasiswa",
      unit: "BKPK",
      sasaran: "Badan Komunikasi Pemuda Koperasi — Siswa SMA, Mahasiswa & Kampus (Surat Eksternal)",
      tanggal: "2027-01-05",
      lokasi: "SMAN 1 Soreang & Kampus Baleendah",
      pemateri: "Teguh Tata Atmaja",
      kuota: 60,
      fileMateri: "Panduan_Edukasi_BKPK.pdf",
      fileMateriUrl: "demo/Panduan_Edukasi_BKPK.pdf",
      statusPersetujuan: "Menunggu Persetujuan Ketua",
      catatanKetua: null,
      disetujuiOleh: null
    },
    {
      id: "DIK-004",
      judul: "Bimtek Pembukuan Digital & Laporan Keuangan Koperasi",
      unit: "LAPENKOPDA",
      sasaran: "Bendahara & Pengawas Koperasi Anggota",
      tanggal: "2027-01-14",
      lokasi: "Ruang Pelatihan Soreang",
      pemateri: "Asep Muhammad Yusuf",
      kuota: 35,
      fileMateri: "Modul_Pembukuan_Digital_2027.pdf",
      fileMateriUrl: "demo/Modul_Pembukuan_Digital_2027.pdf",
      statusPersetujuan: "Disetujui / Dibuka",
      catatanKetua: "Prioritaskan koperasi simpan pinjam dan produsen.",
      disetujuiOleh: "H. Juanda, M.M."
    },
    {
      id: "DIK-005",
      judul: "Pelatihan Kemasan & Pemasaran Produk Olahan Wanita Koperasi",
      unit: "BKWK",
      sasaran: "Kelompok Usaha Kopwan & KOWADES (Usulan Rakerda)",
      tanggal: "2027-01-22",
      lokasi: "Aula Kecamatan Majalaya",
      pemateri: "Lina Marlina Susana",
      kuota: 45,
      fileMateri: "Proposal_BKWK_Kemasan_2027.pdf",
      fileMateriUrl: "demo/Proposal_BKWK_Kemasan_2027.pdf",
      statusPersetujuan: "Menunggu Persetujuan Ketua",
      catatanKetua: null,
      disetujuiOleh: null
    },
    {
      id: "DIK-006",
      judul: "Workshop Koperasi Kampus & Kepemimpinan Pemuda",
      unit: "BKPK",
      sasaran: "Badan Komunikasi Pemuda Koperasi — Mahasiswa & Pengurus KOPMA Kampus",
      tanggal: "2027-01-28",
      lokasi: "Aula STT Telkom Dayeuhkolot",
      pemateri: "Ishak Fauzi",
      kuota: 80,
      fileMateri: "Silabus_Koperasi_Kampus_BKPK.pdf",
      fileMateriUrl: "demo/Silabus_Koperasi_Kampus_BKPK.pdf",
      statusPersetujuan: "Disetujui / Dibuka",
      catatanKetua: "Akomodasi perwakilan KOPMA dari Dayeuhkolot dan Bojongsoang.",
      disetujuiOleh: "H. Juanda, M.M."
    }
  ];

  // Nama asal_koperasi cocok persis dengan tabel koperasi untuk isolasi privasi anggota
  const diklatPeserta = [
    { diklatId: "DIK-001", nama: "Asep Suryana", nik: "3204011203850001", telepon: "081211223344", asalKoperasi: "KSP Rukun Mekar", statusKehadiran: "Terdaftar" },
    { diklatId: "DIK-001", nama: "Dewi Rahmawati", nik: "3204024506880002", telepon: "081355667788", asalKoperasi: "KPBS Pangalengan", statusKehadiran: "Hadir" },
    { diklatId: "DIK-001", nama: "Yayat Hidayat", nik: "3204031902820003", telepon: "081299001122", asalKoperasi: "KUD Walatra", statusKehadiran: "Lulus" },
    { diklatId: "DIK-001", nama: "Rina Sutisna", nik: "3204042307900004", telepon: "081522334455", asalKoperasi: "KSP Melati", statusKehadiran: "Hadir" },
    { diklatId: "DIK-002", nama: "Siti Rahmawati", nik: "3204055104920005", telepon: "081933445566", asalKoperasi: "KPRI K3S Soreang", statusKehadiran: "Lulus" },
    { diklatId: "DIK-002", nama: "Euis Kartika", nik: "3204064809870006", telepon: "081244556677", asalKoperasi: "Kopwan Budi Istri", statusKehadiran: "Hadir" },
    { diklatId: "DIK-002", nama: "Nani Supriadi", nik: "3204075512910007", telepon: "085711223399", asalKoperasi: "KOPWAN Bhakti", statusKehadiran: "Terdaftar" },
    { diklatId: "DIK-003", nama: "Hendra Kurniawan", nik: "3204081407840008", telepon: "081266778899", asalKoperasi: "SMAN 1 Soreang", statusKehadiran: "Terdaftar" },
    { diklatId: "DIK-003", nama: "Dimas Pratama", nik: "3204090503080009", telepon: "089612345678", asalKoperasi: "SMAN 1 Soreang", statusKehadiran: "Terdaftar" },
    { diklatId: "DIK-004", nama: "Endang Suryana", nik: "3204101201800010", telepon: "081211889900", asalKoperasi: "KSP Rukun Mekar", statusKehadiran: "Terdaftar" },
    { diklatId: "DIK-004", nama: "Tatang Suhendar", nik: "3204111808790011", telepon: "081223344556", asalKoperasi: "KAU Puspa", statusKehadiran: "Hadir" },
    { diklatId: "DIK-004", nama: "Ahmad Hidayat", nik: "3204122205810012", telepon: "085722334411", asalKoperasi: "Kopti Kab. Bandung", statusKehadiran: "Terdaftar" },
    { diklatId: "DIK-005", nama: "Sri Mulyani", nik: "3204136106890013", telepon: "081388776655", asalKoperasi: "Kopwan Budi Istri", statusKehadiran: "Terdaftar" },
    { diklatId: "DIK-006", nama: "Fajar Nugraha", nik: "3204141111040014", telepon: "081233449900", asalKoperasi: "KOPMA STT Telkom", statusKehadiran: "Hadir" },
    { diklatId: "DIK-006", nama: "Putri Maharani", nik: "3204155209050015", telepon: "085799887711", asalKoperasi: "KOPMA STT Telkom", statusKehadiran: "Terdaftar" },
    { diklatId: "DIK-006", nama: "Ilham Ramadhan", nik: "3204160804030016", telepon: "081312349876", asalKoperasi: "KSP Rukun Mekar", statusKehadiran: "Terdaftar" }
  ];

  // Direktori Usaha JUK (Fasilitasi Kemitraan Non-Transaksi)
  const jukListings = [
    {
      id: "JUK-001",
      koperasiId: "KOP-133",
      produk: "Pembiayaan Mikro UMKM Anggota",
      sektor: "Jasa",
      pic: "Endang Suryana",
      telepon: "081211889900",
      nominal: 5000000,
      deskripsi: "Layanan pembiayaan modal kerja bagi anggota koperasi dan pelaku UMKM binaan di Bojongsoang.",
      catatanKemitraan: "Siap dijadwalkan temu mitra dengan koperasi konsumen sekitar Bojongsoang.",
      fileKatalog: "Katalog_Pembiayaan_RukunMekar.pdf",
      fileKatalogUrl: "demo/Katalog_Pembiayaan_RukunMekar.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-002",
      koperasiId: "KOP-109",
      produk: "Susu Segar dan Olahan Pasteurisasi KPBS",
      sektor: "Produsen",
      pic: "Aun Gunawan",
      telepon: "081290001122",
      nominal: 14500,
      deskripsi: "Produk susu segar peternak binaan Pangalengan dengan standar distribusi rantai dingin (non-transaksi).",
      catatanKemitraan: "Mitra eksternal (Dummy): Dipertemukan dengan koperasi konsumen lintas DEKOPINDA Kabupaten Garut.",
      fileKatalog: "Katalog_Produk_KPBS.pdf",
      fileKatalogUrl: "demo/Katalog_Produk_KPBS.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-003",
      koperasiId: "KOP-204",
      produk: "Tempe dan Kedelai Bersubsidi KOPTI",
      sektor: "Produsen",
      pic: "Ahmad Hidayat",
      telepon: "085790003344",
      nominal: 18000,
      deskripsi: "Pasokan kedelai pilihan dan olahan tempe higienis untuk kemitraan koperasi konsumen dan pasar rakyat.",
      catatanKemitraan: "Koordinasi pasokan rutin tanpa transaksi di platform DEKOPINDA.",
      fileKatalog: "Brochure_KOPTI_2026.pdf",
      fileKatalogUrl: "demo/Brochure_KOPTI_2026.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-004",
      koperasiId: "KOP-030",
      produk: "Pengadaan Barang & Seragam Anggota",
      sektor: "Konsumen",
      pic: "Maman Sutisna",
      telepon: "081390005566",
      nominal: 85000,
      deskripsi: "Fasilitasi pengadaan kebutuhan seragam dan perlengkapan anggota untuk kemitraan toko koperasi.",
      catatanKemitraan: null,
      fileKatalog: "Katalog_Pengadaan_Majalaya.pdf",
      fileKatalogUrl: "demo/Katalog_Pengadaan_Majalaya.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-005",
      koperasiId: "KOP-133",
      produk: "Paket Sembako Bulanan Koperasi",
      sektor: "Konsumen",
      pic: "Endang Suryana",
      telepon: "081211889900",
      nominal: 150000,
      deskripsi: "Paket kebutuhan pokok bulanan anggota koperasi dengan skema distribusi antarkoperasi.",
      catatanKemitraan: null,
      fileKatalog: "Daftar_Harga_Sembako_RukunMekar.pdf",
      fileKatalogUrl: "demo/Daftar_Harga_Sembako_RukunMekar.pdf",
      statusPublikasi: "Menunggu Tinjauan"
    },
    {
      id: "JUK-006",
      koperasiId: "KOP-241",
      produk: "Sayuran Organik & Paket Agrobisnis Pesantren",
      sektor: "Produsen",
      pic: "Agus Nugraha",
      telepon: "081322446688",
      nominal: 28000,
      deskripsi: "Sayuran segar hasil budidaya Koppontren Al-Ittifaq dengan standar sortir ritel modern.",
      catatanKemitraan: "Temu mitra difasilitasi dengan koperasi konsumen karyawan (non-transaksi).",
      fileKatalog: "Katalog_Agrobisnis_AlIttifaq.pdf",
      fileKatalogUrl: "demo/Katalog_Agrobisnis_AlIttifaq.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-007",
      koperasiId: "KOP-138",
      produk: "Kain Tekstil & Seragam Kerja Koperasi",
      sektor: "Produsen",
      pic: "Hendra Setiawan",
      telepon: "081277665544",
      nominal: 95000,
      deskripsi: "Pasokan bahan seragam kantor dan seragam RAT anggota koperasi produksi Majalaya.",
      catatanKemitraan: "Terhubung dengan 4 KPRI untuk kebutuhan seragam tahunan.",
      fileKatalog: "Katalog_Tekstil_Sipatex.pdf",
      fileKatalogUrl: "demo/Katalog_Tekstil_Sipatex.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-008",
      koperasiId: "KOP-130",
      produk: "Paket Konsumsi & Olahan Cokelat Karyawan",
      sektor: "Konsumen",
      pic: "Budi Permana",
      telepon: "081244332211",
      nominal: 45000,
      deskripsi: "Paket produk olahan cokelat dan konsumsi rapat bagi koperasi perusahaan di Dayeuhkolot.",
      catatanKemitraan: null,
      fileKatalog: "Brochure_Kopkar_Ceres.pdf",
      fileKatalogUrl: "demo/Brochure_Kopkar_Ceres.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-009",
      koperasiId: "KOP-052",
      produk: "Kopi Arabika Pangalengan (Green Bean & Roast)",
      sektor: "Produsen",
      pic: "Yayat Hidayat",
      telepon: "081299001122",
      nominal: 120000,
      deskripsi: "Biji kopi pilihan petani binaan KUD Walatra dataran tinggi Pangalengan.",
      catatanKemitraan: "Minat kemitraan eksternal dari DEKOPINDA Kota Bandung (Dummy, non-transaksi).",
      fileKatalog: "Katalog_Kopi_Walatra.pdf",
      fileKatalogUrl: "demo/Katalog_Kopi_Walatra.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-010",
      koperasiId: "KOP-234",
      produk: "Layanan Simpan Pinjam Modal Usaha Mikro",
      sektor: "Simpan Pinjam",
      pic: "Cecep Hermawan",
      telepon: "085211335577",
      nominal: 3000000,
      deskripsi: "Informasi skema pinjaman produktif bagi anggota koperasi dan pedagang lokal Cileunyi.",
      catatanKemitraan: null,
      fileKatalog: "Profil_KSP_SugihMekar.pdf",
      fileKatalogUrl: "demo/Profil_KSP_SugihMekar.pdf",
      statusPublikasi: "Menunggu Tinjauan"
    },
    {
      id: "JUK-011",
      koperasiId: "KOP-088",
      produk: "Aneka Olahan Pangan & Kue Basah Kopwan",
      sektor: "Konsumen",
      pic: "Nani Supriadi",
      telepon: "085711223399",
      nominal: 35000,
      deskripsi: "Paket snack box untuk kegiatan RAT, diklat, dan rapat dinas di wilayah Bojongsoang.",
      catatanKemitraan: "Sering dipesan langsung untuk acara pembinaan (kontak langsung PIC).",
      fileKatalog: "Menu_Snack_KopwanBhakti.pdf",
      fileKatalogUrl: "demo/Menu_Snack_KopwanBhakti.pdf",
      statusPublikasi: "Dipublikasikan"
    },
    {
      id: "JUK-012",
      koperasiId: "KOP-179",
      produk: "Jasa Desain Grafis, Cetak & Merchandise RAT",
      sektor: "Jasa",
      pic: "Fajar Nugraha",
      telepon: "081233449900",
      nominal: 75000,
      deskripsi: "Percetakan buku laporan RAT, spanduk, dan merchandise kegiatan koperasi kampus.",
      catatanKemitraan: null,
      fileKatalog: "Portofolio_KOPMA_Telkom.pdf",
      fileKatalogUrl: "demo/Portofolio_KOPMA_Telkom.pdf",
      statusPublikasi: "Menunggu Tinjauan"
    }
  ];

  // Keuangan Neraca (seimbang 585jt = 95jt + 490jt) & LRA (5 pasangan + pemasukan/belanja)
  const keuanganRecords = [
    { id: "KEU-001", kelompok: "Neraca", jenisCatatan: "Harta (Aktiva)", namaItem: "Kas dan Setara Kas Sekretariat", keterangan: "Saldo rekening giro & kas kecil sekretariat", nominal: 175000000, tanggal: "2026-12-01", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-002", kelompok: "Neraca", jenisCatatan: "Harta (Aktiva)", namaItem: "Piutang Iuran Anggota Koperasi", keterangan: "Tagihan iuran berjalan triwulan IV", nominal: 65000000, tanggal: "2026-12-05", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-003", kelompok: "Neraca", jenisCatatan: "Harta (Aktiva)", namaItem: "Deposito Dana Pendidikan & Cadangan", keterangan: "Simpanan berjangka Bank BJB untuk program diklat", nominal: 55000000, tanggal: "2026-12-05", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-004", kelompok: "Neraca", jenisCatatan: "Harta (Aktiva)", namaItem: "Inventaris Gedung dan Peralatan", keterangan: "Aset kantor sekretariat Soreang", nominal: 290000000, tanggal: "2026-12-05", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-005", kelompok: "Neraca", jenisCatatan: "Utang (Kewajiban)", namaItem: "Utang Operasional & Jasa Pihak Ketiga", keterangan: "Tagihan listrik, internet, dan percetakan belum terbayar", nominal: 35000000, tanggal: "2026-12-06", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-006", kelompok: "Neraca", jenisCatatan: "Utang (Kewajiban)", namaItem: "Kewajiban Dana Kegiatan Diklat", keterangan: "Dana titipan pelatihan yang dijadwalkan Januari", nominal: 50000000, tanggal: "2026-12-08", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-007", kelompok: "Neraca", jenisCatatan: "Utang (Kewajiban)", namaItem: "Titipan Dana Sosial & Advokasi", keterangan: "Dana cadangan kegiatan sosial & pendampingan darurat", nominal: 10000000, tanggal: "2026-12-09", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-008", kelompok: "Neraca", jenisCatatan: "Modal Anggota", namaItem: "Akumulasi Simpanan & Iuran Anggota", keterangan: "Setoran iuran wajib, pendidikan, dan DPDK", nominal: 365000000, tanggal: "2026-12-10", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-009", kelompok: "Neraca", jenisCatatan: "Modal Anggota", namaItem: "Cadangan Umum Organisasi", keterangan: "Akumulasi surplus tahun buku sebelumnya", nominal: 125000000, tanggal: "2026-12-10", dicatatOleh: "Bendahara DEKOPINDA" },

    { id: "KEU-010", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Iuran dan Hibah Pembinaan", keterangan: "Realisasi penerimaan tahun anggaran 2025", nominal: 215000000, tanggal: "2025-12-20", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-011", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Iuran dan Hibah Pembinaan", keterangan: "Proyeksi target penerimaan tahun 2027", nominal: 260000000, tanggal: "2026-12-12", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-012", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Program Diklat LAPENKOPDA", keterangan: "Realisasi biaya diklat 2025", nominal: 95000000, tanggal: "2025-12-20", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-013", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Program Diklat LAPENKOPDA", keterangan: "Rencana anggaran diklat 2027", nominal: 120000000, tanggal: "2026-12-12", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-014", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Advokasi dan Operasional BPKH", keterangan: "Realisasi pendampingan hukum 2025", nominal: 52000000, tanggal: "2025-12-22", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-015", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Advokasi dan Operasional BPKH", keterangan: "Rencana anggaran BPKH 2027", nominal: 75000000, tanggal: "2026-12-14", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-016", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Pemberdayaan BKWK & Edukasi BKPK", keterangan: "Realisasi sosialisasi wanita dan pemuda 2025", nominal: 38000000, tanggal: "2025-12-23", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-017", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Pemberdayaan BKWK & Edukasi BKPK", keterangan: "Rencana kegiatan SMA/kampus & Kopwan 2027", nominal: 55000000, tanggal: "2026-12-15", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-018", kelompok: "LRA", jenisCatatan: "LRA - Realisasi Tahun Lalu", namaItem: "Fasilitasi Kemitraan JUK & Rakerda", keterangan: "Realisasi temu mitra & rapat kerja 2025", nominal: 44000000, tanggal: "2025-12-24", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-019", kelompok: "LRA", jenisCatatan: "LRA - Rencana Tahun Depan", namaItem: "Fasilitasi Kemitraan JUK & Rakerda", keterangan: "Rencana temu mitra lintas daerah & Rakerda 2027", nominal: 60000000, tanggal: "2026-12-15", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-020", kelompok: "LRA", jenisCatatan: "Pemasukan Pembinaan", namaItem: "Pemasukan Pembinaan Semester II", keterangan: "Setoran iuran wajib dan dana pendidikan terverifikasi", nominal: 48000000, tanggal: "2026-12-16", dicatatOleh: "Bendahara DEKOPINDA" },
    { id: "KEU-021", kelompok: "LRA", jenisCatatan: "Belanja Pembinaan", namaItem: "Belanja Pembinaan & Pendampingan RAT", keterangan: "Biaya cetak modul, transportasi, dan rapat pembinaan", nominal: 22500000, tanggal: "2026-12-17", dicatatOleh: "Bendahara DEKOPINDA" }
  ];

  // 3 Jenis Iuran Anggota — 24 transaksi mencakup seluruh bulan Januari s.d. Desember 2026
  const iuranAnggota = [
    { id: "IUR-001", koperasiId: "KOP-133", jenisIuran: "Iuran Wajib", bulan: "Januari", tahun: 2026, nominal: 500000, tanggalBayar: "2026-01-15", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_Jan_RukunMekar.pdf", buktiTransferUrl: "demo/Bukti_Iuran_Jan_RukunMekar.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-002", koperasiId: "KOP-133", jenisIuran: "Dana Pendidikan", bulan: "Maret", tahun: 2026, nominal: 350000, tanggalBayar: "2026-03-10", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPend_Mar_RukunMekar.pdf", buktiTransferUrl: "demo/Bukti_DPend_Mar_RukunMekar.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-003", koperasiId: "KOP-133", jenisIuran: "Dana Pembangunan Daerah Kerja (DPDK)", bulan: "Juni", tahun: 2026, nominal: 400000, tanggalBayar: "2026-06-12", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPDK_Jun_RukunMekar.pdf", buktiTransferUrl: "demo/Bukti_DPDK_Jun_RukunMekar.pdf", catatan: "Setoran tunai kantor", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-004", koperasiId: "KOP-109", jenisIuran: "Iuran Wajib", bulan: "Februari", tahun: 2026, nominal: 1200000, tanggalBayar: "2026-02-14", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_KPBS.pdf", buktiTransferUrl: "demo/Bukti_Iuran_KPBS.pdf", catatan: "Transfer virtual account", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-005", koperasiId: "KOP-109", jenisIuran: "Dana Pendidikan", bulan: "April", tahun: 2026, nominal: 800000, tanggalBayar: "2026-04-08", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPend_KPBS.pdf", buktiTransferUrl: "demo/Bukti_DPend_KPBS.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-006", koperasiId: "KOP-243", jenisIuran: "Dana Pembangunan Daerah Kerja (DPDK)", bulan: "Agustus", tahun: 2026, nominal: 600000, tanggalBayar: "2026-08-19", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPDK_KAUPuspa.pdf", buktiTransferUrl: "demo/Bukti_DPDK_KAUPuspa.pdf", catatan: "Setoran langsung", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-007", koperasiId: "KOP-080", jenisIuran: "Iuran Wajib", bulan: "Oktober", tahun: 2026, nominal: 750000, tanggalBayar: "2026-10-11", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_Primkoppabri.pdf", buktiTransferUrl: "demo/Bukti_Iuran_Primkoppabri.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-008", koperasiId: "KOP-021", jenisIuran: "Dana Pendidikan", bulan: "Desember", tahun: 2026, nominal: 500000, tanggalBayar: "2026-12-05", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPend_KPRI.pdf", buktiTransferUrl: "demo/Bukti_DPend_KPRI.pdf", catatan: "Setoran akhir tahun", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-009", koperasiId: "KOP-133", jenisIuran: "Iuran Wajib", bulan: "Desember", tahun: 2026, nominal: 500000, tanggalBayar: "2026-12-20", dicatatOleh: "H. Endang Suryana", buktiTransfer: "Slip_Transfer_Des2026_RukunMekar.pdf", buktiTransferUrl: "demo/Slip_Transfer_Des2026_RukunMekar.pdf", catatan: "Mohon diverifikasi Bendahara", status: "Menunggu Verifikasi", diverifikasiOleh: null },
    { id: "IUR-010", koperasiId: "KOP-008", jenisIuran: "Iuran Wajib", bulan: "Januari", tahun: 2026, nominal: 1000000, tanggalBayar: "2026-01-20", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_RepehRapih.pdf", buktiTransferUrl: "demo/Bukti_Iuran_RepehRapih.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-011", koperasiId: "KOP-241", jenisIuran: "Iuran Wajib", bulan: "Februari", tahun: 2026, nominal: 900000, tanggalBayar: "2026-02-18", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_AlIttifaq.pdf", buktiTransferUrl: "demo/Bukti_Iuran_AlIttifaq.pdf", catatan: "Setoran kantor", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-012", koperasiId: "KOP-204", jenisIuran: "Dana Pembangunan Daerah Kerja (DPDK)", bulan: "Maret", tahun: 2026, nominal: 650000, tanggalBayar: "2026-03-22", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPDK_KOPTI.pdf", buktiTransferUrl: "demo/Bukti_DPDK_KOPTI.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-013", koperasiId: "KOP-052", jenisIuran: "Iuran Wajib", bulan: "April", tahun: 2026, nominal: 700000, tanggalBayar: "2026-04-16", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_Walatra.pdf", buktiTransferUrl: "demo/Bukti_Iuran_Walatra.pdf", catatan: "Transfer via WA dikonfirmasi", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-014", koperasiId: "KOP-016", jenisIuran: "Iuran Wajib", bulan: "Mei", tahun: 2026, nominal: 450000, tanggalBayar: "2026-05-12", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_BudiIstri.pdf", buktiTransferUrl: "demo/Bukti_Iuran_BudiIstri.pdf", catatan: "Setoran tunai kantor", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-015", koperasiId: "KOP-130", jenisIuran: "Dana Pendidikan", bulan: "Mei", tahun: 2026, nominal: 850000, tanggalBayar: "2026-05-21", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPend_Ceres.pdf", buktiTransferUrl: "demo/Bukti_DPend_Ceres.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-016", koperasiId: "KOP-138", jenisIuran: "Iuran Wajib", bulan: "Juni", tahun: 2026, nominal: 800000, tanggalBayar: "2026-06-19", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_Sipatex.pdf", buktiTransferUrl: "demo/Bukti_Iuran_Sipatex.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-017", koperasiId: "KOP-036", jenisIuran: "Dana Pendidikan", bulan: "Juli", tahun: 2026, nominal: 400000, tanggalBayar: "2026-07-14", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPend_Sabilulungan.pdf", buktiTransferUrl: "demo/Bukti_DPend_Sabilulungan.pdf", catatan: "Setoran tunai kantor", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-018", koperasiId: "KOP-048", jenisIuran: "Dana Pembangunan Daerah Kerja (DPDK)", bulan: "Juli", tahun: 2026, nominal: 550000, tanggalBayar: "2026-07-24", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPDK_Plengan.pdf", buktiTransferUrl: "demo/Bukti_DPDK_Plengan.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-019", koperasiId: "KOP-065", jenisIuran: "Iuran Wajib", bulan: "Agustus", tahun: 2026, nominal: 600000, tanggalBayar: "2026-08-11", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_BinaSejahtera.pdf", buktiTransferUrl: "demo/Bukti_Iuran_BinaSejahtera.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-020", koperasiId: "KOP-214", jenisIuran: "Dana Pendidikan", bulan: "September", tahun: 2026, nominal: 450000, tanggalBayar: "2026-09-15", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPend_SMAN1BE.pdf", buktiTransferUrl: "demo/Bukti_DPend_SMAN1BE.pdf", catatan: "Setoran kantor", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-021", koperasiId: "KOP-234", jenisIuran: "Iuran Wajib", bulan: "September", tahun: 2026, nominal: 500000, tanggalBayar: "2026-09-25", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_Iuran_SugihMekar.pdf", buktiTransferUrl: "demo/Bukti_Iuran_SugihMekar.pdf", catatan: "Transfer Bank BJB", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-022", koperasiId: "KOP-088", jenisIuran: "Dana Pembangunan Daerah Kerja (DPDK)", bulan: "Oktober", tahun: 2026, nominal: 350000, tanggalBayar: "2026-10-18", dicatatOleh: "Bendahara DEKOPINDA", buktiTransfer: "Bukti_DPDK_KopwanBhakti.pdf", buktiTransferUrl: "demo/Bukti_DPDK_KopwanBhakti.pdf", catatan: "Transfer via WA", status: "Terverifikasi", diverifikasiOleh: "Bendahara DEKOPINDA" },
    { id: "IUR-023", koperasiId: "KOP-179", jenisIuran: "Dana Pendidikan", bulan: "November", tahun: 2026, nominal: 400000, tanggalBayar: "2026-11-16", dicatatOleh: "Pengurus KOPMA", buktiTransfer: "Slip_DPend_Nov2026_KOPMA.pdf", buktiTransferUrl: "demo/Slip_DPend_Nov2026_KOPMA.pdf", catatan: "Mohon diverifikasi Bendahara", status: "Menunggu Verifikasi", diverifikasiOleh: null },
    { id: "IUR-024", koperasiId: "KOP-241", jenisIuran: "Dana Pembangunan Daerah Kerja (DPDK)", bulan: "Desember", tahun: 2026, nominal: 750000, tanggalBayar: "2026-12-19", dicatatOleh: "Pengurus Al-Ittifaq", buktiTransfer: "Slip_DPDK_Des2026_AlIttifaq.pdf", buktiTransferUrl: "demo/Slip_DPDK_Des2026_AlIttifaq.pdf", catatan: "Bukti transfer terlampir", status: "Menunggu Verifikasi", diverifikasiOleh: null }
  ];

  const activityLogs = [
    { title: "Database anggota dimuat dari papan resmi DEKOPINDA Kab. Bandung", sub: "243 koperasi anggota terdaftar (No. 01 s.d. 243) + 3 antrean registrasi online", actor: "Sistem" },
    { title: "Arsip Musda 5 Tahunan (Dummy)", sub: "Pembentukan struktur kepengurusan DEKOPINDA Masa Bhakti 2025–2030", actor: "H. Juanda, M.M." },
    { title: "Arsip Rakerda Tahunan (Dummy)", sub: "Pembahasan LPJ, rencana kerja, anggaran & program diklat", actor: "Sekretariat DEKOPINDA" },
    { title: "Rapat Pimpinan / Rapim Triwulan IV (Dummy)", sub: "Laporan berkala ekspor PDF/CSV untuk Penasehat & Majelis Pakar", actor: "H. Juanda, M.M." },
    { title: "Surat eksternal BKPK diinput Sekretariat (Dummy)", sub: "Permohonan edukasi perkoperasian SMAN 1 Soreang & kampus Baleendah", actor: "Sekretariat DEKOPINDA" },
    { title: "Workshop BKPK KOPMA STT Telkom disetujui Ketua", sub: "Agenda dibuka untuk pendaftaran mahasiswa & pemuda koperasi", actor: "H. Juanda, M.M." },
    { title: "Fasilitasi temu bisnis JUK lintas DEKOPINDA (Dummy)", sub: "KPBS Pangalengan & KUD Walatra dipertemukan dengan mitra konsumen (non-transaksi)", actor: "Sekretariat DEKOPINDA" },
    { title: "Pendaftaran online baru: KSP Karya Pemuda Rancaekek", sub: "KOP-246 masuk antrean verifikasi Sekretariat", actor: "Rizal Fauzi" },
    { title: "Undangan RAT otomatis masuk ke Ketua", sub: "KSP Rukun Mekar, Primkoppabri Margahayu & KPRI Sabilulungan menunggu penugasan", actor: "Sistem" },
    { title: "Pengajuan bantuan hukum #MED-2026-08 masuk ke Ketua", sub: "Kopkar PT. Ceres — telaah PKS pengelolaan kantin karyawan", actor: "Budi Permana" },
    { title: "Eskalasi BPKH diproses: #MED-2026-06 KSP Melati", sub: "Tim BPKH (Saefudin) mengirim surat klarifikasi resmi terakhir", actor: "Sekretariat DEKOPINDA" },
    { title: "Laporan hasil RAT KOP-100 tercatat (LPJ Tidak Diterima)", sub: "Koppas Ciparay dijadwalkan audit ulang piutang pasar", actor: "Sekretariat DEKOPINDA" },
    { title: "Listing JUK baru menunggu tinjauan Sekretariat", sub: "Paket Sembako, KSP Sugih Mekar & Percetakan KOPMA STT Telkom", actor: "Sistem" },
    { title: "Neraca & LRA tahun 2026–2027 diperbarui", sub: "Total Harta Rp 585.000.000 seimbang dengan Utang + Modal", actor: "Bendahara DEKOPINDA" },
    { title: "3 bukti setoran iuran menunggu verifikasi Bendahara", sub: "KSP Rukun Mekar, KOPMA STT Telkom & Koppontren Al-Ittifaq", actor: "Sistem" }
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
    iuranAnggota,
    activityLogs
  };
}

const DDL_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS koperasi (
  id VARCHAR(20) PRIMARY KEY,
  no_anggota VARCHAR(30) NULL,
  nama VARCHAR(150) NOT NULL,
  badan_hukum VARCHAR(30) NOT NULL,
  tahun_berdiri CHAR(4) NOT NULL,
  kecamatan VARCHAR(80) NOT NULL,
  desa_kelurahan VARCHAR(80) NOT NULL DEFAULT '-',
  jenis ENUM('Simpan Pinjam', 'Konsumen', 'Produsen', 'Jasa') NOT NULL,
  ketua VARCHAR(120) NOT NULL,
  telepon VARCHAR(20) NOT NULL,
  jumlah_anggota INT NOT NULL DEFAULT 1,
  status_rat ENUM('Sudah RAT', 'Terjadwal', 'Belum RAT') NOT NULL DEFAULT 'Belum RAT',
  alamat VARCHAR(255) NOT NULL,
  bukti_badan_hukum VARCHAR(200) NOT NULL DEFAULT '-',
  bukti_badan_hukum_url VARCHAR(255) NULL,
  status_verifikasi ENUM('Aktif', 'Tidak Aktif', 'Menunggu Verifikasi', 'Ditolak') NOT NULL DEFAULT 'Aktif',
  sumber_daftar ENUM('Sekretariat', 'Registrasi Online', 'Datang ke Kantor', 'WhatsApp', 'Papan Anggota') NOT NULL DEFAULT 'Papan Anggota',
  catatan_verifikasi VARCHAR(255) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_kop_kecamatan (kecamatan),
  INDEX idx_kop_verifikasi (status_verifikasi),
  INDEX idx_kop_no_anggota (no_anggota)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(20) PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(200) NOT NULL,
  nama_lengkap VARCHAR(150) NOT NULL,
  jabatan VARCHAR(150) NOT NULL,
  role ENUM('ketua', 'sekretariat', 'bendahara', 'anggota') NOT NULL,
  koperasi_id VARCHAR(20) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS rat_schedules (
  id VARCHAR(20) PRIMARY KEY,
  koperasi_id VARCHAR(20) NOT NULL,
  nomor_surat VARCHAR(60) NOT NULL DEFAULT '-',
  sumber_berkas ENUM('Web Online', 'Surat Fisik / Kantor', 'WhatsApp', 'Inking System / Fisik') NOT NULL DEFAULT 'Web Online',
  file_laporan VARCHAR(200) NULL,
  file_laporan_url VARCHAR(255) NULL,
  tanggal DATE NOT NULL,
  waktu VARCHAR(10) NOT NULL,
  lokasi VARCHAR(200) NOT NULL,
  pengurus_hadir VARCHAR(200) NOT NULL,
  status ENUM('Menunggu Penugasan Ketua', 'Ditugaskan', 'Berhalangan - Menunggu Laporan', 'Selesai Hadir') NOT NULL DEFAULT 'Menunggu Penugasan Ketua',
  hasil_lpj ENUM('LPJ Diterima', 'LPJ Diterima dengan Catatan', 'LPJ Tidak Diterima') NULL,
  catatan_pembinaan TEXT NULL,
  file_hasil_rat VARCHAR(200) NULL,
  file_hasil_rat_url VARCHAR(255) NULL,
  ditugaskan_ketua_oleh VARCHAR(120) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rat_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS mediasi_cases (
  id VARCHAR(30) PRIMARY KEY,
  koperasi_id VARCHAR(20) NOT NULL,
  jenis ENUM('Mediasi Konflik', 'Bantuan Hukum') NOT NULL,
  sumber_berkas ENUM('Web Online', 'Surat Fisik / Kantor', 'WhatsApp') NOT NULL DEFAULT 'Web Online',
  pelapor VARCHAR(120) NOT NULL,
  jabatan_pelapor VARCHAR(120) NOT NULL DEFAULT 'Pengurus Koperasi',
  telepon VARCHAR(20) NOT NULL,
  penanggung_jawab VARCHAR(180) NOT NULL,
  tanggal DATE NOT NULL,
  ringkasan TEXT NOT NULL,
  file_pengajuan VARCHAR(200) NULL,
  file_pengajuan_url VARCHAR(255) NULL,
  file_hasil VARCHAR(200) NULL,
  file_hasil_url VARCHAR(255) NULL,
  status ENUM('Menunggu Keputusan Ketua', 'Mediasi Pimpinan', 'Eskalasi BPKH', 'Diproses BPKH', 'Selesai') NOT NULL DEFAULT 'Menunggu Keputusan Ketua',
  arahan_ketua TEXT NULL,
  arahan_ketua_oleh VARCHAR(120) NULL,
  alasan_eskalasi TEXT NULL,
  catatan_progres TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_mediasi_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS diklat_agendas (
  id VARCHAR(20) PRIMARY KEY,
  judul VARCHAR(200) NOT NULL,
  unit ENUM('LAPENKOPDA', 'BKWK', 'BKPK') NOT NULL,
  sasaran VARCHAR(200) NULL,
  tanggal DATE NOT NULL,
  lokasi VARCHAR(200) NOT NULL,
  pemateri VARCHAR(120) NOT NULL,
  kuota INT NOT NULL DEFAULT 30,
  file_materi VARCHAR(200) NULL,
  file_materi_url VARCHAR(255) NULL,
  status_persetujuan ENUM('Menunggu Persetujuan Ketua', 'Perlu Revisi', 'Disetujui / Dibuka') NOT NULL DEFAULT 'Menunggu Persetujuan Ketua',
  catatan_ketua TEXT NULL,
  disetujui_oleh VARCHAR(120) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS diklat_peserta (
  id INT AUTO_INCREMENT PRIMARY KEY,
  diklat_id VARCHAR(20) NOT NULL,
  nama VARCHAR(120) NOT NULL,
  nik CHAR(16) NOT NULL,
  telepon VARCHAR(20) NOT NULL,
  asal_koperasi VARCHAR(150) NOT NULL,
  status_kehadiran ENUM('Terdaftar', 'Hadir', 'Lulus') NOT NULL DEFAULT 'Terdaftar',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_peserta_diklat FOREIGN KEY (diklat_id) REFERENCES diklat_agendas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS juk_listings (
  id VARCHAR(20) PRIMARY KEY,
  koperasi_id VARCHAR(20) NOT NULL,
  produk VARCHAR(150) NOT NULL,
  sektor ENUM('Simpan Pinjam', 'Konsumen', 'Produsen', 'Jasa') NOT NULL,
  pic VARCHAR(120) NOT NULL,
  telepon VARCHAR(20) NOT NULL,
  nominal BIGINT NOT NULL DEFAULT 0,
  deskripsi TEXT NULL,
  catatan_kemitraan TEXT NULL,
  file_katalog VARCHAR(200) NULL,
  file_katalog_url VARCHAR(255) NULL,
  status_publikasi ENUM('Menunggu Tinjauan', 'Dipublikasikan', 'Ditolak') NOT NULL DEFAULT 'Dipublikasikan',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_juk_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS keuangan_records (
  id VARCHAR(20) PRIMARY KEY,
  kelompok ENUM('Neraca', 'LRA') NOT NULL,
  jenis_catatan ENUM('Harta (Aktiva)', 'Utang (Kewajiban)', 'Modal Anggota', 'Pemasukan Pembinaan', 'Belanja Pembinaan', 'LRA - Realisasi Tahun Lalu', 'LRA - Rencana Tahun Depan') NOT NULL,
  nama_item VARCHAR(160) NOT NULL,
  keterangan VARCHAR(255) NULL,
  nominal BIGINT NOT NULL DEFAULT 0,
  tanggal DATE NOT NULL,
  dicatat_oleh VARCHAR(120) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS iuran_anggota (
  id VARCHAR(20) PRIMARY KEY,
  koperasi_id VARCHAR(20) NOT NULL,
  jenis_iuran ENUM('Iuran Wajib', 'Dana Pendidikan', 'Dana Pembangunan Daerah Kerja (DPDK)') NOT NULL,
  bulan VARCHAR(20) NOT NULL,
  tahun INT NOT NULL DEFAULT 2026,
  nominal BIGINT NOT NULL DEFAULT 0,
  tanggal_bayar DATE NOT NULL,
  dicatat_oleh VARCHAR(120) NOT NULL,
  bukti_transfer VARCHAR(200) NULL,
  bukti_transfer_url VARCHAR(255) NULL,
  catatan VARCHAR(255) NULL,
  status ENUM('Menunggu Verifikasi', 'Terverifikasi', 'Ditolak') NOT NULL DEFAULT 'Terverifikasi',
  diverifikasi_oleh VARCHAR(120) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_iuran_koperasi FOREIGN KEY (koperasi_id) REFERENCES koperasi(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`,

  `CREATE TABLE IF NOT EXISTS activity_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  sub VARCHAR(255) NOT NULL,
  actor VARCHAR(120) NOT NULL DEFAULT 'Sistem',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`
];

async function seedDatabase(conn) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  for (const tbl of [
    "activity_logs", "saran_penasehat", "iuran_anggota", "keuangan_records",
    "juk_listings", "diklat_peserta", "diklat_agendas", "mediasi_cases",
    "rat_schedules", "users", "koperasi"
  ]) {
    await conn.query(`DROP TABLE IF EXISTS ${tbl}`);
  }
  await conn.query("SET FOREIGN_KEY_CHECKS = 1");

  for (const ddl of DDL_STATEMENTS) {
    await conn.query(ddl);
  }

  const data = buildSeedData();

  await conn.query(
    `INSERT INTO koperasi (id, no_anggota, nama, badan_hukum, tahun_berdiri, kecamatan, desa_kelurahan, jenis, ketua, telepon, jumlah_anggota, status_rat, alamat, bukti_badan_hukum, bukti_badan_hukum_url, status_verifikasi, sumber_daftar, catatan_verifikasi) VALUES ?`,
    [data.koperasi.map(k => [
      k.id, k.noAnggota, k.nama, k.badanHukum, k.tahunBerdiri, k.kecamatan, k.desaKelurahan, k.jenis, k.ketua,
      k.telepon, k.jumlahAnggota, k.statusRAT, k.alamat, k.buktiBadanHukum, k.buktiBadanHukumUrl, k.statusVerifikasi, k.sumberDaftar, k.catatanVerifikasi
    ])]
  );

  await conn.query(
    `INSERT INTO users (id, username, password_hash, nama_lengkap, jabatan, role, koperasi_id) VALUES ?`,
    [data.users.map(u => [u.id, u.username, u.passwordHash, u.namaLengkap, u.jabatan, u.role, u.koperasiId])]
  );

  await conn.query(
    `INSERT INTO rat_schedules (id, koperasi_id, nomor_surat, sumber_berkas, file_laporan, file_laporan_url, tanggal, waktu, lokasi, pengurus_hadir, status, hasil_lpj, catatan_pembinaan, file_hasil_rat, file_hasil_rat_url, ditugaskan_ketua_oleh) VALUES ?`,
    [data.ratSchedules.map(r => [r.id, r.koperasiId, r.nomorSurat, r.sumberBerkas, r.fileLaporan, r.fileLaporanUrl, r.tanggal, r.waktu, r.lokasi, r.pengurusHadir, r.status, r.hasilLpj, r.catatanPembinaan, r.fileHasilRat, r.fileHasilRatUrl, r.ditugaskanOleh])]
  );

  await conn.query(
    `INSERT INTO mediasi_cases (id, koperasi_id, jenis, sumber_berkas, pelapor, jabatan_pelapor, telepon, penanggung_jawab, tanggal, ringkasan, file_pengajuan, file_pengajuan_url, file_hasil, file_hasil_url, status, arahan_ketua, arahan_ketua_oleh, alasan_eskalasi, catatan_progres) VALUES ?`,
    [data.mediasiCases.map(m => [
      m.id, m.koperasiId, m.jenis, m.sumberBerkas || "Web Online", m.pelapor, m.jabatanPelapor, m.telepon, m.penanggungJawab,
      m.tanggal, m.ringkasan, m.filePengajuan, m.filePengajuanUrl, m.fileHasil, m.fileHasilUrl,
      m.status, m.arahanKetua, m.arahanKetuaOleh, m.alasanEskalasi, m.catatanProgres
    ])]
  );

  await conn.query(
    `INSERT INTO diklat_agendas (id, judul, unit, sasaran, tanggal, lokasi, pemateri, kuota, file_materi, file_materi_url, status_persetujuan, catatan_ketua, disetujui_oleh) VALUES ?`,
    [data.diklatAgendas.map(d => [d.id, d.judul, d.unit, d.sasaran, d.tanggal, d.lokasi, d.pemateri, d.kuota, d.fileMateri, d.fileMateriUrl, d.statusPersetujuan, d.catatanKetua, d.disetujuiOleh])]
  );

  await conn.query(
    `INSERT INTO diklat_peserta (diklat_id, nama, nik, telepon, asal_koperasi, status_kehadiran) VALUES ?`,
    [data.diklatPeserta.map(p => [p.diklatId, p.nama, p.nik, p.telepon, p.asalKoperasi, p.statusKehadiran])]
  );

  await conn.query(
    `INSERT INTO juk_listings (id, koperasi_id, produk, sektor, pic, telepon, nominal, deskripsi, catatan_kemitraan, file_katalog, file_katalog_url, status_publikasi) VALUES ?`,
    [data.jukListings.map(j => [j.id, j.koperasiId, j.produk, j.sektor, j.pic, j.telepon, j.nominal, j.deskripsi, j.catatanKemitraan, j.fileKatalog, j.fileKatalogUrl, j.statusPublikasi])]
  );

  await conn.query(
    `INSERT INTO keuangan_records (id, kelompok, jenis_catatan, nama_item, keterangan, nominal, tanggal, dicatat_oleh) VALUES ?`,
    [data.keuanganRecords.map(k => [k.id, k.kelompok, k.jenisCatatan, k.namaItem, k.keterangan, k.nominal, k.tanggal, k.dicatatOleh])]
  );

  await conn.query(
    `INSERT INTO iuran_anggota (id, koperasi_id, jenis_iuran, bulan, tahun, nominal, tanggal_bayar, dicatat_oleh, bukti_transfer, bukti_transfer_url, catatan, status, diverifikasi_oleh) VALUES ?`,
    [data.iuranAnggota.map(i => [i.id, i.koperasiId, i.jenisIuran, i.bulan, i.tahun, i.nominal, i.tanggalBayar, i.dicatatOleh, i.buktiTransfer, i.buktiTransferUrl, i.catatan, i.status, i.diverifikasiOleh])]
  );

  await conn.query(
    `INSERT INTO activity_logs (title, sub, actor) VALUES ?`,
    [data.activityLogs.map(a => [a.title, a.sub, a.actor])]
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
    "-- 10 Tabel Relasional + 243 Koperasi Resmi JSON + 4 Peran Utama",
    "-- =========================================================",
    "",
    "CREATE DATABASE IF NOT EXISTS sim_dekopinda CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;",
    "USE sim_dekopinda;",
    "",
    "SET FOREIGN_KEY_CHECKS = 0;",
    "DROP TABLE IF EXISTS activity_logs;",
    "DROP TABLE IF EXISTS saran_penasehat;",
    "DROP TABLE IF EXISTS iuran_anggota;",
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
    ["id", "no_anggota", "nama", "badan_hukum", "tahun_berdiri", "kecamatan", "desa_kelurahan", "jenis", "ketua", "telepon", "jumlah_anggota", "status_rat", "alamat", "bukti_badan_hukum", "bukti_badan_hukum_url", "status_verifikasi", "sumber_daftar", "catatan_verifikasi"],
    data.koperasi.map(k => [
      k.id, k.noAnggota, k.nama, k.badanHukum, k.tahunBerdiri, k.kecamatan, k.desaKelurahan, k.jenis, k.ketua,
      k.telepon, k.jumlahAnggota, k.statusRAT, k.alamat, k.buktiBadanHukum, k.buktiBadanHukumUrl, k.statusVerifikasi, k.sumberDaftar, k.catatanVerifikasi
    ])
  ));

  lines.push(makeInserts(
    "users",
    ["id", "username", "password_hash", "nama_lengkap", "jabatan", "role", "koperasi_id"],
    data.users.map(u => [u.id, u.username, u.passwordHash, u.namaLengkap, u.jabatan, u.role, u.koperasiId])
  ));

  lines.push(makeInserts(
    "rat_schedules",
    ["id", "koperasi_id", "nomor_surat", "sumber_berkas", "file_laporan", "file_laporan_url", "tanggal", "waktu", "lokasi", "pengurus_hadir", "status", "hasil_lpj", "catatan_pembinaan", "file_hasil_rat", "file_hasil_rat_url", "ditugaskan_ketua_oleh"],
    data.ratSchedules.map(r => [r.id, r.koperasiId, r.nomorSurat, r.sumberBerkas, r.fileLaporan, r.fileLaporanUrl, r.tanggal, r.waktu, r.lokasi, r.pengurusHadir, r.status, r.hasilLpj, r.catatanPembinaan, r.fileHasilRat, r.fileHasilRatUrl, r.ditugaskanOleh])
  ));

  lines.push(makeInserts(
    "mediasi_cases",
    ["id", "koperasi_id", "jenis", "sumber_berkas", "pelapor", "jabatan_pelapor", "telepon", "penanggung_jawab", "tanggal", "ringkasan", "file_pengajuan", "file_pengajuan_url", "file_hasil", "file_hasil_url", "status", "arahan_ketua", "arahan_ketua_oleh", "alasan_eskalasi", "catatan_progres"],
    data.mediasiCases.map(m => [
      m.id, m.koperasiId, m.jenis, m.sumberBerkas || "Web Online", m.pelapor, m.jabatanPelapor, m.telepon, m.penanggungJawab,
      m.tanggal, m.ringkasan, m.filePengajuan, m.filePengajuanUrl, m.fileHasil, m.fileHasilUrl,
      m.status, m.arahanKetua, m.arahanKetuaOleh, m.alasanEskalasi, m.catatanProgres
    ])
  ));

  lines.push(makeInserts(
    "diklat_agendas",
    ["id", "judul", "unit", "sasaran", "tanggal", "lokasi", "pemateri", "kuota", "file_materi", "file_materi_url", "status_persetujuan", "catatan_ketua", "disetujui_oleh"],
    data.diklatAgendas.map(d => [d.id, d.judul, d.unit, d.sasaran, d.tanggal, d.lokasi, d.pemateri, d.kuota, d.fileMateri, d.fileMateriUrl, d.statusPersetujuan, d.catatanKetua, d.disetujuiOleh])
  ));

  lines.push(makeInserts(
    "diklat_peserta",
    ["diklat_id", "nama", "nik", "telepon", "asal_koperasi", "status_kehadiran"],
    data.diklatPeserta.map(p => [p.diklatId, p.nama, p.nik, p.telepon, p.asalKoperasi, p.statusKehadiran])
  ));

  lines.push(makeInserts(
    "juk_listings",
    ["id", "koperasi_id", "produk", "sektor", "pic", "telepon", "nominal", "deskripsi", "catatan_kemitraan", "file_katalog", "file_katalog_url", "status_publikasi"],
    data.jukListings.map(j => [j.id, j.koperasiId, j.produk, j.sektor, j.pic, j.telepon, j.nominal, j.deskripsi, j.catatanKemitraan, j.fileKatalog, j.fileKatalogUrl, j.statusPublikasi])
  ));

  lines.push(makeInserts(
    "keuangan_records",
    ["id", "kelompok", "jenis_catatan", "nama_item", "keterangan", "nominal", "tanggal", "dicatat_oleh"],
    data.keuanganRecords.map(k => [k.id, k.kelompok, k.jenisCatatan, k.namaItem, k.keterangan, k.nominal, k.tanggal, k.dicatatOleh])
  ));

  lines.push(makeInserts(
    "iuran_anggota",
    ["id", "koperasi_id", "jenis_iuran", "bulan", "tahun", "nominal", "tanggal_bayar", "dicatat_oleh", "bukti_transfer", "bukti_transfer_url", "catatan", "status", "diverifikasi_oleh"],
    data.iuranAnggota.map(i => [i.id, i.koperasiId, i.jenisIuran, i.bulan, i.tahun, i.nominal, i.tanggalBayar, i.dicatatOleh, i.buktiTransfer, i.buktiTransferUrl, i.catatan, i.status, i.diverifikasiOleh])
  ));

  lines.push(makeInserts(
    "activity_logs",
    ["title", "sub", "actor"],
    data.activityLogs.map(a => [a.title, a.sub, a.actor])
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
    console.log(`Seed MySQL selesai: database '${dbName}' siap dengan ${total} koperasi aktif (JSON resmi) + 3 antrean online dan 4 akun peran utama.`);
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
