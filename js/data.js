/**
 * data.js — Klien REST API MySQL untuk SIM-DEKOPINDA Kabupaten Bandung
 * Menggantikan penyimpanan localStorage dengan komunikasi langsung ke backend Node.js + MySQL.
 */
(function (global) {
  "use strict";

  var KECAMATAN_LIST = [
    "Soreang", "Baleendah", "Banjaran", "Majalaya", "Ciparay",
    "Cileunyi", "Bojongsoang", "Dayeuhkolot", "Katapang", "Ciwidey",
    "Pangalengan", "Rancaekek", "Margahayu", "Cicalengka", "Paseh",
    "Solokanjeruk", "Cangkuang", "Pameungpeuk", "Kutawaringin", "Cimenyan"
  ];

  var JENIS_LIST = ["Simpan Pinjam", "Konsumen", "Produsen", "Jasa", "Pemasaran"];

  var PENGURUS_DEKOPINDA = [
    "H. Juanda, M.M. (Ketua)",
    "H. Rois Arifin, S.Pd. (Wakil Ketua)",
    "Drs. Asep Rusmana, M.Si. (Sekretaris)",
    "Didi (Bagian Umum)",
    "Ahmad H.K., SIP. (Bendahara)",
    "H. Wawan Ruswandi, S.Pd. (Bid. Organisasi)",
    "Lina Marlina Susana, S.Pd., ME.Sy. (Bid. Diklat)",
    "Andri Novandi, S.Pt. (Bid. Advokasi)",
    "Drs. Dedi Kurniadi (Div. Kelembagaan)",
    "Ishak Fauzi, S.Pd., M.M. (Div. Diklat)",
    "Enceng Sutisna, SE (Div. Advokasi)",
    "Ahmad Fadhila, SE (LAPENKOPDA)",
    "Tri Herlambang S., A.Md. (JUK)",
    "Eulis Rostikawati (BKWK)",
    "Saefudin (BPKH)"
  ];

  function createEmptyState() {
    return {
      koperasi: [],
      ratSchedules: [],
      mediasiCases: [],
      diklatAgendas: [],
      jukListings: [],
      activityLogs: []
    };
  }

  async function apiRequest(url, options) {
    var opts = Object.assign({
      headers: { "Content-Type": "application/json" }
    }, options || {});

    var res = await fetch(url, opts);
    var body = null;
    try {
      body = await res.json();
    } catch (e) {
      body = null;
    }

    if (!res.ok) {
      var msg = (body && body.error) ? body.error : ("Gagal terhubung ke server MySQL (HTTP " + res.status + ").");
      throw new Error(msg);
    }
    return body;
  }

  function checkHealth() {
    return apiRequest("/api/health");
  }

  function loadState() {
    return apiRequest("/api/state");
  }

  function createKoperasi(payload) {
    return apiRequest("/api/koperasi", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  function updateKoperasi(id, payload) {
    return apiRequest("/api/koperasi/" + encodeURIComponent(id), {
      method: "PUT",
      body: JSON.stringify(payload)
    });
  }

  function createRat(payload) {
    return apiRequest("/api/rat", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  function completeRat(id) {
    return apiRequest("/api/rat/" + encodeURIComponent(id) + "/complete", {
      method: "PATCH"
    });
  }

  function createMediasi(payload) {
    return apiRequest("/api/mediasi", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  function updateMediasiStatus(id, status) {
    return apiRequest("/api/mediasi/" + encodeURIComponent(id) + "/status", {
      method: "PATCH",
      body: JSON.stringify({ status: status })
    });
  }

  function createDiklat(payload) {
    return apiRequest("/api/diklat", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  function addPeserta(diklatId, payload) {
    return apiRequest("/api/diklat/" + encodeURIComponent(diklatId) + "/peserta", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  function createJuk(payload) {
    return apiRequest("/api/juk", {
      method: "POST",
      body: JSON.stringify(payload)
    });
  }

  function resetState() {
    return apiRequest("/api/reset", {
      method: "POST"
    });
  }

  var api = {
    KECAMATAN_LIST: KECAMATAN_LIST,
    JENIS_LIST: JENIS_LIST,
    PENGURUS_DEKOPINDA: PENGURUS_DEKOPINDA,
    createEmptyState: createEmptyState,
    checkHealth: checkHealth,
    loadState: loadState,
    createKoperasi: createKoperasi,
    updateKoperasi: updateKoperasi,
    createRat: createRat,
    completeRat: completeRat,
    createMediasi: createMediasi,
    updateMediasiStatus: updateMediasiStatus,
    createDiklat: createDiklat,
    addPeserta: addPeserta,
    createJuk: createJuk,
    resetState: resetState
  };

  global.DekopindaData = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
