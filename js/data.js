/**
 * data.js — Klien REST API MySQL & Konstanta Bersama (4 Peran Utama, Struktur 2025–2030)
 * SIM-DEKOPINDA Kabupaten Bandung
 */
(function (global) {
  "use strict";

  var TOKEN_KEY = "sim_dekopinda_token";

  var KECAMATAN_LIST = [
    "Soreang", "Baleendah", "Banjaran", "Majalaya", "Ciparay",
    "Cileunyi", "Bojongsoang", "Dayeuhkolot", "Katapang", "Ciwidey",
    "Pangalengan", "Rancaekek", "Margahayu", "Cicalengka", "Paseh",
    "Solokanjeruk", "Cangkuang", "Pameungpeuk", "Kutawaringin", "Cimenyan",
    "Arjasari", "Cikancung", "Cilengkrang", "Cimaung", "Ibun",
    "Kertasari", "Margaasih", "Nagreg", "Pacet", "Pasirjambu",
    "Rancabali", "Cibiru", "Kab. Bandung"
  ];

  var JENIS_LIST = ["Simpan Pinjam", "Konsumen", "Produsen", "Jasa"];
  var SUMBER_KOPERASI_LIST = ["Datang ke Kantor", "WhatsApp", "Papan Anggota"];
  var SUMBER_RAT_LIST = ["Web Online", "Surat Fisik / Kantor", "WhatsApp"];
  var LPJ_OUTCOMES = [
    "LPJ Diterima",
    "LPJ Diterima dengan Catatan",
    "LPJ Tidak Diterima"
  ];

  var RAT_STAGES = [
    "Menunggu Penugasan Ketua",
    "Ditugaskan",
    "Berhalangan - Menunggu Laporan",
    "Selesai Hadir"
  ];

  var MEDIASI_STAGES = [
    "Menunggu Keputusan Ketua",
    "Mediasi Pimpinan",
    "Eskalasi BPKH",
    "Diproses BPKH",
    "Selesai"
  ];

  var JENIS_IURAN_LIST = [
    "Iuran Wajib",
    "Dana Pendidikan",
    "Dana Pembangunan Daerah Kerja (DPDK)"
  ];

  var BULAN_LIST = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember"
  ];

  var JENIS_KEUANGAN_LIST = [
    "Harta (Aktiva)",
    "Utang (Kewajiban)",
    "Modal Anggota",
    "Pemasukan Pembinaan",
    "Belanja Pembinaan",
    "LRA - Realisasi Tahun Lalu",
    "LRA - Rencana Tahun Depan"
  ];

  // Unsur Pimpinan resmi Bagan Struktur Organisasi 2025–2030 (11 posisi)
  var UNSUR_PIMPINAN_LIST = [
    "H. Juanda, M.M. (Ketua)",
    "H. Rois Arifin, S.Pd (Wakil Ketua)",
    "H. Wawan Ruswandi, S.Pd (Ketua Bidang Organisasi & Keanggotaan)",
    "H. Wawan Karnawan, SE (Ketua Divisi Organisasi)",
    "Lili Romli, S.Pd (Ketua Divisi Keanggotaan)",
    "Lina Marlina Susana, S.Pd., ME.sy (Ketua Bidang Pendidikan, Pelatihan & Kelembagaan)",
    "Ishak Fauzi, S.Pd., M.M (Ketua Divisi Pendidikan & Pelatihan)",
    "Drs. Dedi Kurniadi (Ketua Divisi Kelembagaan)",
    "Andri Novandi, S.Pt (Ketua Bidang Advokasi & Sosialisasi)",
    "Enceng Sutisna, SE (Ketua Divisi Advokasi)",
    "Fachrina Fahny (Ketua Divisi Sosialisasi)"
  ];

  var DIVISI_ANGGOTA_NOTES = {
    "H. Wawan Karnawan, SE (Ketua Divisi Organisasi)": "Anggota Divisi: Tasdik Saeful Zaman",
    "Lili Romli, S.Pd (Ketua Divisi Keanggotaan)": "Anggota Divisi: Drs. Firmansyah Mujahid",
    "Ishak Fauzi, S.Pd., M.M (Ketua Divisi Pendidikan & Pelatihan)": "Anggota Divisi: Asep Muhammad Yusuf, SE; Acep Muhammad Dahlan, SE",
    "Drs. Dedi Kurniadi (Ketua Divisi Kelembagaan)": "Anggota Divisi: H. Aceng Suhud, SE",
    "Enceng Sutisna, SE (Ketua Divisi Advokasi)": "Anggota Divisi: Anora S. Situmorang, SH",
    "Fachrina Fahny (Ketua Divisi Sosialisasi)": "Anggota Divisi: Herman Al Anshori, S.Ag"
  };

  var RAT_BERHALANGAN_OPTION = "Seluruh Pimpinan Berhalangan (Minta Laporan Hasil RAT)";

  var RAT_PENUGASAN_LIST = UNSUR_PIMPINAN_LIST.concat([
    "Drs. Asep Rusmana, M.Si (Sekretaris — Darurat / Jadwal Bentrok)",
    RAT_BERHALANGAN_OPTION
  ]);

  // 4 Akun Demo Utama (label tombol pakai nama jabatan saja, tanpa nama orang)
  var DEMO_ACCOUNTS = [
    { key: "ketua", username: "ketua", password: "Ketua@2026", label: "Ketua" },
    { key: "sekretariat", username: "sekretariat", password: "Sekretariat@2026", label: "Sekretariat" },
    { key: "bendahara", username: "bendahara", password: "Bendahara@2026", label: "Bendahara" },
    { key: "anggota", username: "rukunmekar", password: "Anggota@2026", label: "Pengurus Koperasi" }
  ];

  function createEmptyState() {
    return {
      user: null,
      koperasi: [],
      pendingKoperasi: [],
      ratSchedules: [],
      mediasiCases: [],
      diklatAgendas: [],
      jukListings: [],
      keuanganRecords: [],
      iuranAnggota: [],
      activityLogs: []
    };
  }

  function getToken() {
    try { return global.sessionStorage ? global.sessionStorage.getItem(TOKEN_KEY) : null; } catch (_e) { return null; }
  }

  function setToken(token) {
    try {
      if (!global.sessionStorage) return;
      if (token) global.sessionStorage.setItem(TOKEN_KEY, token);
      else global.sessionStorage.removeItem(TOKEN_KEY);
    } catch (_e) { /* Abaikan */ }
  }

  async function apiRequest(url, options) {
    var headers = { "Content-Type": "application/json", "Accept": "application/json" };
    var token = getToken();
    if (token) headers.Authorization = "Bearer " + token;

    var opts = Object.assign({ method: "GET" }, options || {}, {
      headers: Object.assign(headers, (options && options.headers) || {})
    });

    var res = await fetch(url, opts);
    var body = null;
    try { body = await res.json(); } catch (_e) { body = null; }

    if (!res.ok) {
      var fallbackMsg = res.status === 404
        ? "Endpoint API tidak ditemukan (HTTP 404). Hentikan server (Ctrl+C) lalu jalankan ulang 'npm start'."
        : ("Gagal memproses permintaan ke server MySQL (HTTP " + res.status + ").");
      var err = new Error((body && body.error) ? body.error : fallbackMsg);
      err.status = res.status;
      throw err;
    }
    return body;
  }

  var api = {
    KECAMATAN_LIST: KECAMATAN_LIST,
    JENIS_LIST: JENIS_LIST,
    SUMBER_KOPERASI_LIST: SUMBER_KOPERASI_LIST,
    SUMBER_RAT_LIST: SUMBER_RAT_LIST,
    LPJ_OUTCOMES: LPJ_OUTCOMES,
    RAT_STAGES: RAT_STAGES,
    MEDIASI_STAGES: MEDIASI_STAGES,
    JENIS_IURAN_LIST: JENIS_IURAN_LIST,
    BULAN_LIST: BULAN_LIST,
    JENIS_KEUANGAN_LIST: JENIS_KEUANGAN_LIST,
    UNSUR_PIMPINAN_LIST: UNSUR_PIMPINAN_LIST,
    DIVISI_ANGGOTA_NOTES: DIVISI_ANGGOTA_NOTES,
    RAT_BERHALANGAN_OPTION: RAT_BERHALANGAN_OPTION,
    RAT_PENUGASAN_LIST: RAT_PENUGASAN_LIST,
    DEMO_ACCOUNTS: DEMO_ACCOUNTS,
    createEmptyState: createEmptyState,
    getToken: getToken,
    setToken: setToken,

    checkHealth: function () { return apiRequest("/api/health"); },
    login: function (username, password) {
      return apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ username: username, password: password }) });
    },
    me: function () { return apiRequest("/api/auth/me"); },
    logout: function () { return apiRequest("/api/auth/logout", { method: "POST" }); },
    registerKoperasiPublic: function (payload) {
      return apiRequest("/api/public/register-koperasi", { method: "POST", body: JSON.stringify(payload) });
    },
    loadState: function () { return apiRequest("/api/state"); },

    // Master Koperasi
    createKoperasi: function (payload) {
      return apiRequest("/api/koperasi", { method: "POST", body: JSON.stringify(payload) });
    },
    updateKoperasi: function (id, payload) {
      return apiRequest("/api/koperasi/" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify(payload) });
    },
    verifyKoperasi: function (id, action) {
      return apiRequest("/api/koperasi/" + encodeURIComponent(id) + "/verify", {
        method: "PATCH",
        body: JSON.stringify({ action: action })
      });
    },
    toggleKoperasiStatus: function (id, statusVerifikasi) {
      return apiRequest("/api/koperasi/" + encodeURIComponent(id) + "/status", {
        method: "PATCH",
        body: JSON.stringify({ statusVerifikasi: statusVerifikasi })
      });
    },

    // RAT (otomatis sampai Ketua)
    createRat: function (payload) {
      return apiRequest("/api/rat", { method: "POST", body: JSON.stringify(payload) });
    },
    assignRatPengurus: function (id, pengurusHadir, catatanPembinaan) {
      return apiRequest("/api/rat/" + encodeURIComponent(id) + "/assign", {
        method: "PATCH",
        body: JSON.stringify({ pengurusHadir: pengurusHadir || "", catatanPembinaan: catatanPembinaan || "" })
      });
    },
    completeRat: function (id, hasilLpj, catatanPembinaan, fileHasilRatFile) {
      return apiRequest("/api/rat/" + encodeURIComponent(id) + "/complete", {
        method: "PATCH",
        body: JSON.stringify({
          hasilLpj: hasilLpj || "LPJ Diterima",
          catatanPembinaan: catatanPembinaan || "",
          fileHasilRatFile: fileHasilRatFile || null
        })
      });
    },
    uploadRatReport: function (id, fileHasilRatFile, hasilLpj, catatanPembinaan) {
      return apiRequest("/api/rat/" + encodeURIComponent(id) + "/report", {
        method: "PATCH",
        body: JSON.stringify({
          fileHasilRatFile: fileHasilRatFile,
          hasilLpj: hasilLpj || "LPJ Diterima",
          catatanPembinaan: catatanPembinaan || ""
        })
      });
    },

    // Mediasi & BPKH (otomatis sampai Ketua)
    createMediasi: function (payload) {
      return apiRequest("/api/mediasi", { method: "POST", body: JSON.stringify(payload) });
    },
    chairActionMediasi: function (id, payload) {
      return apiRequest("/api/mediasi/" + encodeURIComponent(id) + "/chair-action", {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
    },
    sekretariatMediasiProgress: function (id, payload) {
      return apiRequest("/api/mediasi/" + encodeURIComponent(id) + "/progress", {
        method: "PATCH",
        body: JSON.stringify(payload)
      });
    },

    // Diklat & Lembaga Teknis (LAPENKOPDA, BKWK, BKPK)
    createDiklat: function (payload) {
      return apiRequest("/api/diklat", { method: "POST", body: JSON.stringify(payload) });
    },
    approveDiklat: function (id, statusPersetujuan, catatanKetua) {
      return apiRequest("/api/diklat/" + encodeURIComponent(id) + "/approve", {
        method: "PATCH",
        body: JSON.stringify({ statusPersetujuan: statusPersetujuan, catatanKetua: catatanKetua || "" })
      });
    },
    addPeserta: function (diklatId, payload) {
      return apiRequest("/api/diklat/" + encodeURIComponent(diklatId) + "/peserta", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    },
    updatePesertaStatus: function (diklatId, pesertaId, statusKehadiran) {
      return apiRequest("/api/diklat/" + encodeURIComponent(diklatId) + "/peserta/" + encodeURIComponent(pesertaId) + "/status", {
        method: "PATCH",
        body: JSON.stringify({ statusKehadiran: statusKehadiran })
      });
    },

    // JUK (Non-Transaksi)
    createJuk: function (payload) {
      return apiRequest("/api/juk", { method: "POST", body: JSON.stringify(payload) });
    },
    updateJukStatus: function (id, statusPublikasi) {
      return apiRequest("/api/juk/" + encodeURIComponent(id) + "/status", {
        method: "PATCH",
        body: JSON.stringify({ statusPublikasi: statusPublikasi })
      });
    },
    updateJukKemitraan: function (id, catatanKemitraan) {
      return apiRequest("/api/juk/" + encodeURIComponent(id) + "/kemitraan", {
        method: "PATCH",
        body: JSON.stringify({ catatanKemitraan: catatanKemitraan || "" })
      });
    },

    // Keuangan & Iuran (Bendahara)
    createKeuangan: function (payload) {
      return apiRequest("/api/keuangan", { method: "POST", body: JSON.stringify(payload) });
    },
    createIuran: function (payload) {
      return apiRequest("/api/iuran", { method: "POST", body: JSON.stringify(payload) });
    },
    verifyIuran: function (id, action, catatan) {
      return apiRequest("/api/iuran/" + encodeURIComponent(id) + "/verify", {
        method: "PATCH",
        body: JSON.stringify({ action: action, catatan: catatan || "" })
      });
    },

    getFileUrl: function (fileKey, download) {
      if (!fileKey) return "";
      var token = getToken() || "";
      var qs = "token=" + encodeURIComponent(token) + (download ? "&download=1" : "");
      if (String(fileKey).indexOf("demo/") === 0) {
        return "/api/files/demo/" + encodeURIComponent(String(fileKey).slice(5)) + "?" + qs;
      }
      return "/api/files/" + encodeURIComponent(String(fileKey)) + "?" + qs;
    },
    resetState: function () {
      return apiRequest("/api/reset", { method: "POST" });
    }
  };

  global.DekopindaData = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
