/**
 * data.js — Klien REST API MySQL & Konstanta Bersama
 * SIM-DEKOPINDA Kabupaten Bandung (1 Pintu Login Terpadu, RBAC TPS -> MIS -> EIS)
 */
(function (global) {
  "use strict";

  var TOKEN_KEY = "sim_dekopinda_token";

  var KECAMATAN_LIST = [
    "Soreang", "Baleendah", "Banjaran", "Majalaya", "Ciparay",
    "Cileunyi", "Bojongsoang", "Dayeuhkolot", "Katapang", "Ciwidey",
    "Pangalengan", "Rancaekek", "Margahayu", "Cicalengka", "Paseh",
    "Solokanjeruk", "Cangkuang", "Pameungpeuk", "Kutawaringin", "Cimenyan"
  ];

  var JENIS_LIST = ["Simpan Pinjam", "Konsumen", "Produsen", "Jasa", "Pemasaran"];

  var SUMBER_BERKAS_LIST = ["Web Online", "Inking System / Fisik", "WhatsApp"];

  var MEDIASI_STAGES = [
    "Diajukan ke Sekretaris",
    "Disposisi Sekretaris ke BPKH",
    "Diproses Tim BPKH",
    "Selesai"
  ];

  var JENIS_KEUANGAN_LIST = [
    "Harta (Aktiva)",
    "Utang (Kewajiban)",
    "Modal Anggota",
    "LRA - Realisasi Tahun Lalu",
    "LRA - Rencana Tahun Depan"
  ];

  var PENGURUS_DEKOPINDA = [
    "H. Juanda, M.M. (Ketua)",
    "H. Rois Arifin, S.Pd. (Wakil Ketua)",
    "Drs. Asep Rusmana, M.Si. (Sekretaris)",
    "Didi (Bagian Umum)",
    "Ahmad (Admin Pendamping)",
    "H. Wawan Ruswandi, S.Pd. (Bid. Organisasi)",
    "Lina Marlina Susana, S.Pd., ME.Sy. (Bid. Diklat)",
    "Andri Novandi, S.Pt. (Bid. Advokasi)",
    "Drs. Dedi Kurniadi (Div. Kelembagaan)",
    "Enceng Sutisna, SE (Div. Advokasi)",
    "Ahmad Fadhila, SE (LAPENKOPDA)",
    "Tri Herlambang S., A.Md. (JUK)",
    "Eulis Rostikawati (BKWK)",
    "Saefudin (BPKH)"
  ];

  var DEMO_ACCOUNTS = [
    {
      key: "didi",
      username: "didi",
      password: "Didi@2026",
      shortLabel: "Pak Didi",
      fullLabel: "Unsur Sekretariat — Pak Didi (Bagian Umum)"
    },
    {
      key: "ahmad",
      username: "ahmad",
      password: "Ahmad@2026",
      shortLabel: "Pak Ahmad",
      fullLabel: "Unsur Sekretariat — Pak Ahmad (Bendahara & Admin)"
    },
    {
      key: "sekretaris",
      username: "sekretaris",
      password: "Sekretaris@2026",
      shortLabel: "Sekretaris",
      fullLabel: "Unsur Sekretariat — Drs. Asep Rusmana, M.Si. (Disposisi BPKH)"
    },
    {
      key: "bpkh",
      username: "bpkh",
      password: "Bpkh@2026",
      shortLabel: "Bidang / BPKH",
      fullLabel: "Unsur Bidang & Badan Khusus — Saefudin (BPKH / Diklat / JUK)"
    },
    {
      key: "ketua",
      username: "ketua",
      password: "Ketua@2026",
      shortLabel: "Pimpinan / Ketua",
      fullLabel: "Unsur Pimpinan & Konsultatif — H. Juanda, M.M. (EIS Read-Only)"
    },
    {
      key: "anggota",
      username: "rukunmekar",
      password: "Anggota@2026",
      shortLabel: "Anggota Koperasi",
      fullLabel: "Anggota Koperasi — Koperasi Rukun Mekar (Portal Anggota)"
    }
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
      activityLogs: []
    };
  }

  function getToken() {
    try {
      return global.sessionStorage ? global.sessionStorage.getItem(TOKEN_KEY) : null;
    } catch (_e) {
      return null;
    }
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
    try {
      body = await res.json();
    } catch (_e) {
      body = null;
    }

    if (!res.ok) {
      var err = new Error((body && body.error) ? body.error : ("Gagal terhubung ke server MySQL (HTTP " + res.status + ")."));
      err.status = res.status;
      throw err;
    }
    return body;
  }

  var api = {
    KECAMATAN_LIST: KECAMATAN_LIST,
    JENIS_LIST: JENIS_LIST,
    SUMBER_BERKAS_LIST: SUMBER_BERKAS_LIST,
    MEDIASI_STAGES: MEDIASI_STAGES,
    JENIS_KEUANGAN_LIST: JENIS_KEUANGAN_LIST,
    PENGURUS_DEKOPINDA: PENGURUS_DEKOPINDA,
    DEMO_ACCOUNTS: DEMO_ACCOUNTS,
    createEmptyState: createEmptyState,
    getToken: getToken,
    setToken: setToken,

    // Health & Auth
    checkHealth: function () { return apiRequest("/api/health"); },
    login: function (username, password) {
      return apiRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ username: username, password: password }) });
    },
    me: function () { return apiRequest("/api/auth/me"); },
    logout: function () { return apiRequest("/api/auth/logout", { method: "POST" }); },

    // Publik
    registerKoperasiPublic: function (payload) {
      return apiRequest("/api/public/register-koperasi", { method: "POST", body: JSON.stringify(payload) });
    },

    // State
    loadState: function () { return apiRequest("/api/state"); },

    // Koperasi & Verifikasi
    createKoperasi: function (payload) {
      return apiRequest("/api/koperasi", { method: "POST", body: JSON.stringify(payload) });
    },
    updateKoperasi: function (id, payload) {
      return apiRequest("/api/koperasi/" + encodeURIComponent(id), { method: "PUT", body: JSON.stringify(payload) });
    },
    verifyKoperasi: function (id, action, catatan) {
      return apiRequest("/api/koperasi/" + encodeURIComponent(id) + "/verify", {
        method: "PATCH",
        body: JSON.stringify({ action: action, catatan: catatan || "" })
      });
    },

    // RAT & Buku Agenda Surat
    createRat: function (payload) {
      return apiRequest("/api/rat", { method: "POST", body: JSON.stringify(payload) });
    },
    completeRat: function (id) {
      return apiRequest("/api/rat/" + encodeURIComponent(id) + "/complete", { method: "PATCH" });
    },

    // Mediasi & BPKH (4 Tahap + Disposisi)
    createMediasi: function (payload) {
      return apiRequest("/api/mediasi", { method: "POST", body: JSON.stringify(payload) });
    },
    disposisiMediasi: function (id, catatanDisposisi) {
      return apiRequest("/api/mediasi/" + encodeURIComponent(id) + "/disposisi", {
        method: "PATCH",
        body: JSON.stringify({ catatanDisposisi: catatanDisposisi })
      });
    },
    updateMediasiStatus: function (id, status, catatanProgres) {
      return apiRequest("/api/mediasi/" + encodeURIComponent(id) + "/status", {
        method: "PATCH",
        body: JSON.stringify({ status: status, catatanProgres: catatanProgres || "" })
      });
    },

    // Diklat & Peserta
    createDiklat: function (payload) {
      return apiRequest("/api/diklat", { method: "POST", body: JSON.stringify(payload) });
    },
    addPeserta: function (diklatId, payload) {
      return apiRequest("/api/diklat/" + encodeURIComponent(diklatId) + "/peserta", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    },

    // JUK
    createJuk: function (payload) {
      return apiRequest("/api/juk", { method: "POST", body: JSON.stringify(payload) });
    },

    // Keuangan Sederhana (Neraca & LRA)
    createKeuangan: function (payload) {
      return apiRequest("/api/keuangan", { method: "POST", body: JSON.stringify(payload) });
    },

    // Reset Demo (Admin Utama)
    resetState: function () {
      return apiRequest("/api/reset", { method: "POST" });
    }
  };

  global.DekopindaData = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
