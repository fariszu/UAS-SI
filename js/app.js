/**
 * app.js — Pengelola 1 Pintu Login, RBAC 5 Peran, & Aliran TPS -> MIS -> EIS
 * SIM-DEKOPINDA Kabupaten Bandung (Node.js + Express + MySQL)
 */
(function () {
  "use strict";

  var Data = window.DekopindaData;
  var Guard = window.FormGuard;
  var Charts = window.DekopindaCharts;
  var esc = Guard.escapeHTML;

  var state = Data.createEmptyState();
  var currentUser = null;
  var currentRoute = "dashboard";
  var kopTab = "aktif";
  var kopPage = 1;
  var kopPageSize = 10;
  var keuFilter = "Semua";
  var guards = {};

  var EYE_OPEN_SVG = '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
  var EYE_OFF_SVG = '<path d="M3 3l18 18"/><path d="M10.6 10.6a2.8 2.8 0 0 0 3.8 3.8"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1"/><path d="M6.6 6.6C4 8.3 2 12 2 12s3.5 7 10 7c1.6 0 3.1-.4 4.4-1.1"/>';

  var ROUTE_META = {
    dashboard: {
      title: "Dashboard Eksekutif Pimpinan",
      subtitle: "Ringkasan strategis pembinaan koperasi Kabupaten Bandung (EIS)",
      badge: "EIS — Level Puncak",
      badgeClass: "layer-eis"
    },
    koperasi: {
      title: "Master Data & Verifikasi Koperasi",
      subtitle: "Database induk 283+ koperasi aktif dan antrean pendaftaran baru",
      badge: "TPS — Operasional",
      badgeClass: "layer-tps"
    },
    rat: {
      title: "Monitoring RAT & Buku Agenda Surat",
      subtitle: "Pencatatan sumber berkas (Web Online, Inking System, WhatsApp) & kepatuhan tahunan",
      badge: "TPS + MIS — Kelembagaan",
      badgeClass: "layer-mis"
    },
    mediasi: {
      title: "Mediasi Konflik & Bantuan Hukum BPKH",
      subtitle: "Alur 4 tahap dari pengajuan hingga disposisi Sekretaris dan penyelesaian BPKH",
      badge: "TPS + MIS — Advokasi & BPKH",
      badgeClass: "layer-mis"
    },
    diklat: {
      title: "Agenda Diklat & Sosialisasi",
      subtitle: "Program LAPENKOPDA, BKWK, Advokasi & Kebijakan beserta peserta",
      badge: "TPS + MIS — Diklat",
      badgeClass: "layer-mis"
    },
    keuangan: {
      title: "Keuangan Sederhana: Neraca & LRA",
      subtitle: "Ringkasan Neraca seimbang, perbandingan LRA tahun lalu vs rencana, export CSV & cetak",
      badge: "TPS + MIS — Keuangan",
      badgeClass: "layer-mis"
    },
    juk: {
      title: "Direktori Usaha JUK & Kemitraan",
      subtitle: "Katalog potensi produk dan layanan koperasi binaan Kabupaten Bandung",
      badge: "MIS — JUK",
      badgeClass: "layer-mis"
    },
    "anggota-profil": {
      title: "Profil Koperasi Saya",
      subtitle: "Informasi resmi keanggotaan yang terdaftar pada DEKOPINDA Kabupaten Bandung",
      badge: "Portal Anggota — TPS",
      badgeClass: "layer-tps"
    },
    "anggota-rat": {
      title: "Kirim Undangan RAT",
      subtitle: "Pengiriman undangan Rapat Anggota Tahunan secara online",
      badge: "Portal Anggota — TPS",
      badgeClass: "layer-tps"
    },
    "anggota-mediasi": {
      title: "Mediasi & Bantuan Hukum",
      subtitle: "Ajukan permohonan pendampingan dan pantau progres 4 tahap kasus Anda",
      badge: "Portal Anggota — 4 Tahap",
      badgeClass: "layer-mis"
    },
    "anggota-diklat-juk": {
      title: "Diklat Anggota & Direktori JUK",
      subtitle: "Daftar pelatihan yang tersedia dan katalog kemitraan antarkoperasi",
      badge: "Portal Anggota — MIS",
      badgeClass: "layer-mis"
    }
  };

  function $(id) {
    return document.getElementById(id);
  }

  function hasRole() {
    if (!currentUser) return false;
    for (var i = 0; i < arguments.length; i++) {
      if (currentUser.role === arguments[i]) return true;
    }
    return false;
  }

  function isAdmin() {
    return hasRole("admin_utama", "admin_pendamping");
  }

  function isSekretaris() {
    return hasRole("sekretaris");
  }

  function isBidangBpkh() {
    return hasRole("bidang_bpkh");
  }

  function isKetua() {
    return hasRole("ketua");
  }

  function isAnggota() {
    return hasRole("anggota");
  }

  function setDbStatus(online, label) {
    var el = $("db-status-badge");
    if (!el) return;
    el.className = "db-status " + (online ? "db-online" : "db-offline");
    el.textContent = label || (online ? "MySQL Terhubung" : "MySQL Terputus");
  }

  function showToast(message, isError) {
    var container = $("toast-container");
    if (!container) return;
    var el = document.createElement("div");
    el.className = "toast" + (isError ? " toast-error" : "");
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 3600);
  }

  function showLoginAlert(message, isInfo) {
    var box = $("login-alert");
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = "";
      box.classList.remove("is-info");
      return;
    }
    box.textContent = message;
    box.classList.toggle("is-info", Boolean(isInfo));
    box.hidden = false;
  }

  function formatRupiah(num) {
    return "Rp " + Number(num || 0).toLocaleString("id-ID");
  }

  function formatDateID(iso) {
    if (!iso) return "-";
    var parts = String(iso).slice(0, 10).split("-");
    if (parts.length !== 3) return iso;
    var months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return parts[2] + " " + (months[parseInt(parts[1], 10) - 1] || parts[1]) + " " + parts[0];
  }

  function todayISO() {
    return new Date().toISOString().slice(0, 10);
  }

  function downloadCSV(filename, headers, rows) {
    function csvCell(v) {
      var s = String(v == null ? "" : v);
      if (/[",\n\r]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
      return s;
    }
    var content = "\uFEFF" + [headers.map(csvCell).join(",")]
      .concat(rows.map(function (r) { return r.map(csvCell).join(","); }))
      .join("\r\n");
    var blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  /* ==================== MODALS ==================== */
  function openModal(id) {
    var el = $(id);
    if (!el) return;
    el.hidden = false;
    var first = el.querySelector("input:not([type='hidden']):not([disabled]), select:not([disabled]), textarea:not([disabled])");
    if (first) first.focus();
  }

  function closeModal(id) {
    var el = $(id);
    if (el) el.hidden = true;
  }

  function populateStaticSelects() {
    var kecHtml = ['<option value="">Pilih Kecamatan…</option>']
      .concat(Data.KECAMATAN_LIST.map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + "</option>"; }))
      .join("");
    ["pub-kecamatan", "kop-kecamatan"].forEach(function (id) {
      var el = $(id);
      if (el) el.innerHTML = kecHtml;
    });

    var jenisHtml = ['<option value="">Pilih Jenis…</option>']
      .concat(Data.JENIS_LIST.map(function (j) { return '<option value="' + esc(j) + '">' + esc(j) + "</option>"; }))
      .join("");
    ["pub-jenis", "kop-jenis"].forEach(function (id) {
      var el = $(id);
      if (el) el.innerHTML = jenisHtml;
    });

    var pengEl = $("rat-pengurus");
    if (pengEl) {
      pengEl.innerHTML = ['<option value="">Pilih Pengurus DEKOPINDA…</option>']
        .concat(Data.PENGURUS_DEKOPINDA.map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + "</option>"; }))
        .join("");
    }
  }

  function populateDynamicSelects() {
    var kopOptions = ['<option value="">Pilih Koperasi Binaan…</option>']
      .concat(state.koperasi.map(function (k) {
        return '<option value="' + esc(k.id) + '">' + esc(k.nama) + " (" + esc(k.kecamatan) + ")</option>";
      }))
      .join("");

    ["rat-koperasi-id", "med-koperasi-id", "juk-koperasi-id"].forEach(function (id) {
      var sel = $(id);
      if (sel) sel.innerHTML = kopOptions;
    });

    var pesSel = $("pes-koperasi");
    if (pesSel) {
      pesSel.innerHTML = ['<option value="">Pilih Koperasi Asal…</option>']
        .concat(state.koperasi.map(function (k) {
          return '<option value="' + esc(k.nama) + '">' + esc(k.nama) + "</option>";
        }))
        .join("");
    }
  }

  /* ==================== AUTH & RBAC ==================== */
  function getDefaultRoute(role) {
    if (role === "anggota") return "anggota-profil";
    if (role === "bidang_bpkh") return "mediasi";
    if (role === "ketua") return "dashboard";
    if (role === "sekretaris") return "mediasi";
    if (role === "admin_pendamping") return "rat";
    return "dashboard";
  }

  function applyRoleUI() {
    if (!currentUser) return;

    $("sidebar-user-name").textContent = currentUser.namaLengkap;
    $("sidebar-user-role").textContent = currentUser.jabatan;

    var showPengurusGroups = !isAnggota() && !isBidangBpkh();
    document.querySelectorAll(".nav-group-pengurus").forEach(function (el) { el.hidden = !showPengurusGroups; });
    document.querySelectorAll(".nav-group-bidang").forEach(function (el) { el.hidden = !isBidangBpkh(); });
    document.querySelectorAll(".nav-group-anggota").forEach(function (el) { el.hidden = !isAnggota(); });

    document.querySelectorAll(".nav-item").forEach(function (btn) {
      var roles = (btn.getAttribute("data-roles") || "").split(",");
      btn.hidden = roles.indexOf(currentUser.role) === -1;
    });

    // Kontrol hak akses tombol aksi per 4 Unsur
    $("readonly-badge").hidden = !isKetua();
    $("btn-reset-demo").hidden = !hasRole("admin_utama");

    var canSekretariatWrite = isAdmin();
    var canFieldWrite = isAdmin() || isBidangBpkh();

    $("btn-open-add-koperasi").hidden = !canSekretariatWrite;
    $("btn-open-add-rat").hidden = !canSekretariatWrite;
    $("btn-open-add-mediasi").hidden = !canSekretariatWrite;
    $("btn-open-add-keuangan").hidden = !canSekretariatWrite;
    $("btn-open-add-diklat").hidden = !canFieldWrite;
    $("btn-open-add-juk").hidden = !canFieldWrite;

    // Sesuaikan field modal untuk Anggota vs Admin
    var memberMode = isAnggota();
    $("rat-koperasi-wrap").hidden = memberMode;
    $("rat-sumber-wrap").hidden = memberMode;
    $("rat-pengurus-wrap").hidden = memberMode;
    $("rat-koperasi-id").disabled = memberMode;
    $("rat-sumber").disabled = memberMode;
    $("rat-pengurus").disabled = memberMode;

    $("med-koperasi-wrap").hidden = memberMode;
    $("med-koperasi-id").disabled = memberMode;

    $("juk-koperasi-wrap").hidden = memberMode;
    $("juk-koperasi-id").disabled = memberMode;

    $("pes-koperasi-wrap").hidden = memberMode;
    $("pes-koperasi").disabled = memberMode;
  }

  function enterApp(user) {
    currentUser = user;
    document.body.classList.remove("login-active");
    $("login-screen").hidden = true;
    applyRoleUI();
    setRoute(getDefaultRoute(user.role));
  }

  function exitToLogin(message) {
    Data.setToken(null);
    currentUser = null;
    state = Data.createEmptyState();
    document.body.classList.add("login-active");
    $("login-screen").hidden = false;
    $("form-login").reset();
    document.querySelectorAll(".login-demo-btn").forEach(function (b) { b.classList.remove("is-selected"); });
    $("login-demo-hint").textContent = "Pilih salah satu akun demo di atas untuk mengisi form secara otomatis.";
    if (guards.login) guards.login.reset();
    showLoginAlert(message || "", false);
  }

  async function refreshFromDatabase() {
    if (!currentUser) return false;
    try {
      var fresh = await Data.loadState();
      state = fresh;
      setDbStatus(true, "MySQL Terhubung");
      populateDynamicSelects();
      renderAll();
      return true;
    } catch (err) {
      if (err.status === 401) {
        exitToLogin("Sesi berakhir. Silakan login kembali.");
        return false;
      }
      setDbStatus(false, "MySQL Terputus");
      showToast(err.message || "Gagal memuat data dari MySQL.", true);
      renderAll();
      return false;
    }
  }

  /* ==================== ROUTING ==================== */
  function setRoute(route) {
    if (!ROUTE_META[route]) route = getDefaultRoute(currentUser ? currentUser.role : "ketua");
    currentRoute = route;

    document.querySelectorAll(".nav-item").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-route") === route);
    });
    document.querySelectorAll(".view-section").forEach(function (sec) {
      sec.classList.toggle("is-active", sec.id === "view-" + route);
    });

    var meta = ROUTE_META[route];
    $("page-title").textContent = meta.title;
    $("page-subtitle").textContent = meta.subtitle;
    var badge = $("topbar-layer-badge");
    badge.textContent = meta.badge;
    badge.className = "layer-badge " + meta.badgeClass;

    $("sidebar").classList.remove("is-open");
    $("sidebar-backdrop").classList.remove("is-open");

    renderCurrentView();
  }

  /* ==================== HELPER KOMPONEN ==================== */
  function ratStatusBadge(status) {
    var cls = status === "Sudah RAT" ? "status-success" : (status === "Terjadwal" ? "status-warning" : "status-neutral");
    return '<span class="status-badge ' + cls + '">' + esc(status) + "</span>";
  }

  function sumberBadge(sumber) {
    var cls = sumber === "Web Online" ? "status-info" : (sumber === "WhatsApp" ? "status-success" : "status-neutral");
    return '<span class="status-badge ' + cls + '">' + esc(sumber) + "</span>";
  }

  function mediasiStageBadge(status) {
    var map = {
      "Diajukan ke Sekretaris": "status-neutral",
      "Disposisi Sekretaris ke BPKH": "status-warning",
      "Diproses Tim BPKH": "status-info",
      "Selesai": "status-success"
    };
    return '<span class="status-badge ' + (map[status] || "status-neutral") + '">' + esc(status) + "</span>";
  }

  function buildMediasiCardHtml(c, allowActions) {
    var stages = Data.MEDIASI_STAGES;
    var idx = stages.indexOf(c.status);
    var shortNames = ["1. Diajukan", "2. Disposisi", "3. Diproses", "4. Selesai"];
    var stepper = shortNames.map(function (label, i) {
      return '<span class="step-pill' + (i <= idx ? " is-done" : "") + '">' + esc(label) + "</span>";
    }).join("");

    var dispBlock = c.catatanDisposisi
      ? '<div class="disposisi-note"><strong>Disposisi Sekretaris (' + esc(c.disposisiOleh || "Sekretaris") + "):</strong>" + esc(c.catatanDisposisi) + "</div>"
      : "";

    var progBlock = c.catatanProgres
      ? '<div class="progres-note"><strong>Catatan BPKH:</strong> ' + esc(c.catatanProgres) + "</div>"
      : "";

    var actionsHtml = "";
    if (allowActions) {
      if (isSekretaris() && c.status === "Diajukan ke Sekretaris") {
        actionsHtml = '<button type="button" class="btn-primary btn-open-disposisi" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '">Disposisi ke BPKH (Pak Saefudin)</button>';
      } else if (isBidangBpkh() && c.status === "Disposisi Sekretaris ke BPKH") {
        actionsHtml = '<button type="button" class="btn-primary btn-open-progres" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-next="Diproses Tim BPKH">Mulai Proses Tim BPKH</button>';
      } else if (isBidangBpkh() && c.status === "Diproses Tim BPKH") {
        actionsHtml = '<button type="button" class="btn-primary btn-open-progres" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-next="Selesai">Tandai Selesai (BPKH)</button>';
      } else if (c.status === "Diajukan ke Sekretaris" && !isSekretaris()) {
        actionsHtml = '<span class="status-badge status-neutral">Menunggu Disposisi Sekretaris</span>';
      } else if ((c.status === "Disposisi Sekretaris ke BPKH" || c.status === "Diproses Tim BPKH") && !isBidangBpkh()) {
        actionsHtml = '<span class="status-badge status-info">Ditangani Unsur Bidang / BPKH</span>';
      }
    }

    return (
      '<article class="case-card">' +
        '<div class="card-top-row">' +
          '<span class="ticket-code tabular-nums">#' + esc(c.id) + "</span>" +
          mediasiStageBadge(c.status) +
        "</div>" +
        '<h3 class="case-title">' + esc(c.namaKoperasi) + "</h3>" +
        '<p class="case-desc">' + esc(c.ringkasan) + "</p>" +
        '<div class="meta-list">' +
          '<div class="meta-item"><span>Layanan</span><strong>' + esc(c.jenis) + "</strong></div>" +
          '<div class="meta-item"><span>Tanggal</span><strong>' + esc(formatDateID(c.tanggal)) + "</strong></div>" +
          '<div class="meta-item"><span>Pelapor</span><strong>' + esc(c.pelapor) + "</strong></div>" +
          '<div class="meta-item"><span>Penanggung Jawab</span><strong>' + esc(c.penanggungJawab) + "</strong></div>" +
        "</div>" +
        '<div class="stepper-4">' + stepper + "</div>" +
        dispBlock +
        progBlock +
        '<div class="card-actions-row">' +
          '<span class="cell-sub tabular-nums">Telp: ' + esc(c.telepon) + "</span>" +
          actionsHtml +
        "</div>" +
      "</article>"
    );
  }

  function buildDiklatCardHtml(d) {
    var count = (d.peserta || []).length;
    var labelBtn = isKetua() || isSekretaris() ? "Lihat Peserta" : "Kelola / Daftar Peserta";
    return (
      '<article class="diklat-card">' +
        '<div class="card-top-row">' +
          '<span class="layer-pill layer-mis">' + esc(d.unit) + "</span>" +
          '<span class="ticket-code tabular-nums">' + esc(formatDateID(d.tanggal)) + "</span>" +
        "</div>" +
        '<h3 class="case-title">' + esc(d.judul) + "</h3>" +
        '<div class="meta-list">' +
          '<div class="meta-item"><span>Pemateri</span><strong>' + esc(d.pemateri) + "</strong></div>" +
          '<div class="meta-item"><span>Kuota</span><strong class="tabular-nums">' + count + " / " + d.kuota + " peserta</strong></div>" +
          '<div class="meta-item" style="grid-column:span 2;"><span>Lokasi</span><strong>' + esc(d.lokasi) + "</strong></div>" +
        "</div>" +
        '<div class="card-actions-row">' +
          '<span class="cell-sub">' + esc(d.id) + "</span>" +
          '<button type="button" class="btn-secondary-sm btn-open-peserta" data-id="' + esc(d.id) + '">' + labelBtn + "</button>" +
        "</div>" +
      "</article>"
    );
  }

  function buildJukCardHtml(j) {
    return (
      '<article class="juk-card">' +
        '<div class="card-top-row">' +
          '<span class="status-badge status-info">' + esc(j.sektor) + "</span>" +
          '<span class="ticket-code">' + esc(j.id) + "</span>" +
        "</div>" +
        '<h3 class="case-title">' + esc(j.produk) + "</h3>" +
        '<div class="meta-list">' +
          '<div class="meta-item"><span>Koperasi</span><strong>' + esc(j.namaKoperasi) + "</strong></div>" +
          '<div class="meta-item"><span>Kecamatan</span><strong>' + esc(j.kecamatan) + "</strong></div>" +
          '<div class="meta-item"><span>PIC</span><strong>' + esc(j.pic) + "</strong></div>" +
          '<div class="meta-item"><span>Estimasi Nilai</span><strong class="tabular-nums">' + esc(formatRupiah(j.nominal)) + "</strong></div>" +
        "</div>" +
        '<div class="card-actions-row">' +
          '<span class="cell-sub tabular-nums">Kontak: ' + esc(j.telepon) + "</span>" +
          '<span class="status-badge status-success">Siap Bermitra</span>' +
        "</div>" +
      "</article>"
    );
  }

  /* ==================== RENDERER PENGURUS ==================== */
  function renderDashboard() {
    var totalKop = state.koperasi.length;
    var pendingCount = state.pendingKoperasi.length;
    var sudahRat = state.koperasi.filter(function (k) { return k.statusRAT === "Sudah RAT"; }).length;
    var pctRat = totalKop ? ((sudahRat / totalKop) * 100).toFixed(1) : "0.0";
    var medAktif = state.mediasiCases.filter(function (c) { return c.status !== "Selesai"; }).length;
    var medMenunggu = state.mediasiCases.filter(function (c) { return c.status === "Diajukan ke Sekretaris"; }).length;

    var modalTotal = state.keuanganRecords
      .filter(function (r) { return r.jenisCatatan === "Modal Anggota"; })
      .reduce(function (acc, r) { return acc + Number(r.nominal || 0); }, 0);

    $("sidebar-total-koperasi").textContent = String(totalKop);
    $("kpi-total-koperasi").textContent = String(totalKop);
    $("kpi-pending-count").textContent = String(pendingCount);
    $("kpi-rat-percent").textContent = pctRat + "%";
    $("kpi-rat-sub").textContent = sudahRat + " dari " + totalKop + " koperasi sudah RAT";
    $("kpi-mediasi-aktif").textContent = String(medAktif);
    $("kpi-mediasi-sub").textContent = medMenunggu + " menunggu disposisi Sekretaris";

    var pendingBadge = $("nav-pending-badge");
    if (pendingBadge) {
      pendingBadge.textContent = String(pendingCount);
      pendingBadge.hidden = pendingCount === 0;
    }

    var totalTx = totalKop + state.ratSchedules.length + state.mediasiCases.length + state.keuanganRecords.length;
    $("flow-tps-count").textContent = totalTx + " entri MySQL";
    $("flow-mis-modal").textContent = "Modal " + formatRupiah(modalTotal);

    Charts.renderRatKecamatanChart($("chart-rat-kecamatan"), state.koperasi);
    Charts.renderMediasiDonutChart($("chart-mediasi-status"), state.mediasiCases);
    Charts.renderLraComparisonChart($("chart-dashboard-lra"), state.keuanganRecords);

    var actUl = $("dashboard-activity-list");
    if (!state.activityLogs.length) {
      actUl.innerHTML = '<li class="empty-state">Belum ada log aktivitas.</li>';
      return;
    }
    actUl.innerHTML = state.activityLogs.slice(0, 7).map(function (l) {
      var pillCls = l.layer === "EIS" ? "layer-eis" : (l.layer === "MIS" ? "layer-mis" : "layer-tps");
      return (
        '<li class="activity-item">' +
          "<div>" +
            '<div class="activity-title">' + esc(l.title) + "</div>" +
            '<div class="activity-sub">' + esc(l.sub) + " (" + esc(l.actor || "Sistem") + ")</div>" +
          "</div>" +
          '<div class="activity-right">' +
            '<span class="layer-pill ' + pillCls + '">' + esc(l.layer || "TPS") + "</span>" +
            '<span class="activity-time tabular-nums">' + esc(l.time) + "</span>" +
          "</div>" +
        "</li>"
      );
    }).join("");
  }

  function renderKoperasi() {
    $("tab-kop-aktif-count").textContent = String(state.koperasi.length);
    $("tab-kop-pending-count").textContent = String(state.pendingKoperasi.length);
    $("sidebar-total-koperasi").textContent = String(state.koperasi.length);

    var pendingBadge = $("nav-pending-badge");
    if (pendingBadge) {
      pendingBadge.textContent = String(state.pendingKoperasi.length);
      pendingBadge.hidden = state.pendingKoperasi.length === 0;
    }

    $("kop-panel-aktif").hidden = kopTab !== "aktif";
    $("kop-panel-pending").hidden = kopTab !== "pending";
    document.querySelectorAll("[data-kop-tab]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-kop-tab") === kopTab);
    });

    // Tab 1: Aktif
    var q = ($("kop-search").value || "").trim().toLowerCase();
    var jenis = $("kop-filter-jenis").value;
    var statusRat = $("kop-filter-rat").value;

    var filtered = state.koperasi.filter(function (k) {
      var matchQ = !q || k.nama.toLowerCase().includes(q) || k.badanHukum.includes(q) || k.ketua.toLowerCase().includes(q) || k.kecamatan.toLowerCase().includes(q);
      var matchJ = jenis === "all" || k.jenis === jenis;
      var matchR = statusRat === "all" || k.statusRAT === statusRat;
      return matchQ && matchJ && matchR;
    });

    var totalPages = Math.max(1, Math.ceil(filtered.length / kopPageSize));
    if (kopPage > totalPages) kopPage = totalPages;
    if (kopPage < 1) kopPage = 1;
    var start = (kopPage - 1) * kopPageSize;
    var slice = filtered.slice(start, start + kopPageSize);

    var tbody = $("koperasi-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="empty-state">Tidak ada koperasi yang sesuai filter.</td></tr>';
    } else {
      tbody.innerHTML = slice.map(function (k) {
        var actionHtml = isAdmin()
          ? '<button type="button" class="btn-secondary-sm btn-edit-kop" data-id="' + esc(k.id) + '">Edit</button>'
          : '<span class="cell-sub">Pantau</span>';
        return (
          "<tr>" +
            '<td class="tabular-nums">' + esc(k.id) + "</td>" +
            '<td><div class="cell-primary">' + esc(k.nama) + '</div><div class="cell-sub tabular-nums">BH: ' + esc(k.badanHukum) + " (" + esc(k.tahunBerdiri) + ")</div></td>" +
            "<td>" + esc(k.kecamatan) + "</td>" +
            "<td>" + esc(k.jenis) + "</td>" +
            '<td><div>' + esc(k.ketua) + '</div><div class="cell-sub tabular-nums">' + esc(k.telepon) + "</div></td>" +
            '<td class="num-col tabular-nums">' + k.jumlahAnggota.toLocaleString("id-ID") + "</td>" +
            "<td>" + ratStatusBadge(k.statusRAT) + "</td>" +
            '<td class="action-col">' + actionHtml + "</td>" +
          "</tr>"
        );
      }).join("");
    }

    $("kop-pagination-info").textContent = filtered.length
      ? "Menampilkan " + (start + 1) + "-" + (start + slice.length) + " dari " + filtered.length + " koperasi"
      : "Menampilkan 0 data";
    $("kop-page-indicator").textContent = "Hal " + kopPage + " / " + totalPages;
    $("kop-prev-page").disabled = kopPage <= 1;
    $("kop-next-page").disabled = kopPage >= totalPages;

    // Tab 2: Antrean Verifikasi
    var pBody = $("pending-tbody");
    if (!state.pendingKoperasi.length) {
      pBody.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada pendaftaran baru yang menunggu verifikasi.</td></tr>';
    } else {
      var canVerify = isAdmin() || isSekretaris();
      pBody.innerHTML = state.pendingKoperasi.map(function (k) {
        var verActions = canVerify
          ? '<div class="action-group">' +
              '<button type="button" class="btn-primary btn-verify-kop" data-id="' + esc(k.id) + '" data-action="approve">Setujui</button>' +
              '<button type="button" class="btn-danger-sm btn-verify-kop" data-id="' + esc(k.id) + '" data-action="reject">Tolak</button>' +
            "</div>"
          : '<span class="cell-sub">Menunggu Admin</span>';
        return (
          "<tr>" +
            '<td class="tabular-nums">' + esc(k.id) + "</td>" +
            '<td><div class="cell-primary">' + esc(k.nama) + '</div><div class="cell-sub tabular-nums">BH: ' + esc(k.badanHukum) + "</div></td>" +
            '<td><div>' + esc(k.kecamatan) + '</div><div class="cell-sub">' + esc(k.jenis) + "</div></td>" +
            '<td><div>' + esc(k.ketua) + '</div><div class="cell-sub tabular-nums">' + esc(k.telepon) + "</div></td>" +
            '<td class="num-col tabular-nums">' + k.jumlahAnggota.toLocaleString("id-ID") + "</td>" +
            '<td><span class="status-badge status-warning">' + esc(k.sumberDaftar) + "</span></td>" +
            '<td class="action-col">' + verActions + "</td>" +
          "</tr>"
        );
      }).join("");
    }
  }

  function renderRat() {
    var totalKop = state.koperasi.length;
    var sudah = state.koperasi.filter(function (k) { return k.statusRAT === "Sudah RAT"; }).length;
    var terjadwal = state.koperasi.filter(function (k) { return k.statusRAT === "Terjadwal"; }).length;
    var belum = state.koperasi.filter(function (k) { return k.statusRAT === "Belum RAT"; }).length;
    var pct = totalKop ? ((sudah / totalKop) * 100).toFixed(1) : "0.0";

    $("rat-count-sudah").textContent = String(sudah);
    $("rat-count-terjadwal").textContent = String(terjadwal);
    $("rat-count-belum").textContent = String(belum);
    $("rat-count-persen").textContent = pct + "%";

    var q = ($("rat-search").value || "").trim().toLowerCase();
    var sumber = $("rat-filter-sumber").value;
    var status = $("rat-filter-status").value;

    var rows = state.ratSchedules.filter(function (r) {
      var mq = !q || r.nomorSurat.toLowerCase().includes(q) || r.namaKoperasi.toLowerCase().includes(q) || r.pengurusHadir.toLowerCase().includes(q);
      var ms = sumber === "all" || r.sumberBerkas === sumber;
      var mt = status === "all" || r.status === status;
      return mq && ms && mt;
    });

    var tbody = $("rat-tbody");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada jadwal atau surat RAT yang sesuai filter.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (r) {
      var act = r.status === "Terjadwal" && isAdmin()
        ? '<button type="button" class="btn-secondary-sm btn-mark-rat" data-id="' + esc(r.id) + '">Tandai Sudah RAT</button>'
        : '<span class="cell-sub">' + esc(r.status === "Selesai Hadir" ? "Selesai" : "Pantau") + "</span>";
      return (
        "<tr>" +
          '<td class="tabular-nums"><div class="cell-primary">' + esc(r.nomorSurat) + '</div><div class="cell-sub">' + esc(r.id) + "</div></td>" +
          '<td class="tabular-nums"><div>' + esc(formatDateID(r.tanggal)) + '</div><div class="cell-sub">' + esc(r.waktu) + " WIB</div></td>" +
          '<td><div class="cell-primary">' + esc(r.namaKoperasi) + '</div><div class="cell-sub">' + esc(r.lokasi) + "</div></td>" +
          "<td>" + sumberBadge(r.sumberBerkas) + "</td>" +
          "<td>" + esc(r.pengurusHadir) + "</td>" +
          '<td><span class="status-badge ' + (r.status === "Selesai Hadir" ? "status-success" : "status-warning") + '">' + esc(r.status) + "</span></td>" +
          '<td class="action-col">' + act + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderMediasi() {
    var counts = [0, 0, 0, 0];
    state.mediasiCases.forEach(function (c) {
      var i = Data.MEDIASI_STAGES.indexOf(c.status);
      if (i >= 0) counts[i] += 1;
    });
    $("med-count-1").textContent = String(counts[0]);
    $("med-count-2").textContent = String(counts[1]);
    $("med-count-3").textContent = String(counts[2]);
    $("med-count-4").textContent = String(counts[3]);

    var q = ($("med-search").value || "").trim().toLowerCase();
    var jenis = $("med-filter-jenis").value;
    var status = $("med-filter-status").value;

    var list = state.mediasiCases.filter(function (c) {
      var mq = !q || c.id.toLowerCase().includes(q) || c.namaKoperasi.toLowerCase().includes(q) || c.pelapor.toLowerCase().includes(q);
      var mj = jenis === "all" || c.jenis === jenis;
      var ms = status === "all" || c.status === status;
      return mq && mj && ms;
    });

    var container = $("mediasi-list");
    if (!list.length) {
      container.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;">Belum ada kasus sesuai filter.</div>';
      return;
    }
    container.innerHTML = list.map(function (c) { return buildMediasiCardHtml(c, true); }).join("");
  }

  function renderDiklat() {
    var q = ($("diklat-search").value || "").trim().toLowerCase();
    var unit = $("diklat-filter-unit").value;
    var list = state.diklatAgendas.filter(function (d) {
      return (!q || d.judul.toLowerCase().includes(q) || d.pemateri.toLowerCase().includes(q)) && (unit === "all" || d.unit === unit);
    });
    var container = $("diklat-list");
    if (!list.length) {
      container.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;">Belum ada agenda diklat sesuai filter.</div>';
      return;
    }
    container.innerHTML = list.map(buildDiklatCardHtml).join("");
  }

  function renderKeuangan() {
    var harta = 0, utang = 0, modal = 0;
    state.keuanganRecords.forEach(function (r) {
      if (r.jenisCatatan === "Harta (Aktiva)") harta += Number(r.nominal || 0);
      if (r.jenisCatatan === "Utang (Kewajiban)") utang += Number(r.nominal || 0);
      if (r.jenisCatatan === "Modal Anggota") modal += Number(r.nominal || 0);
    });

    $("keu-total-harta").textContent = formatRupiah(harta);
    $("keu-total-utang").textContent = formatRupiah(utang);
    $("keu-total-modal").textContent = formatRupiah(modal);
    $("keu-balance-formula").textContent = "Harta " + formatRupiah(harta) + " = Utang " + formatRupiah(utang) + " + Modal " + formatRupiah(modal);

    var balanced = harta === (utang + modal);
    var bEl = $("keu-balance-badge");
    bEl.textContent = balanced ? "Seimbang (Balance)" : "Selisih " + formatRupiah(harta - (utang + modal));
    bEl.className = "status-badge " + (balanced ? "status-success" : "status-danger");

    var printSub = $("print-date-subtitle");
    if (printSub) {
      printSub.textContent = "Dicetak pada " + formatDateID(todayISO()) + " oleh " + (currentUser ? currentUser.namaLengkap : "-");
    }

    Charts.renderLraComparisonChart($("chart-lra-comparison"), state.keuanganRecords);

    document.querySelectorAll("[data-keu-filter]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-keu-filter") === keuFilter);
    });

    var rows = state.keuanganRecords.filter(function (r) {
      return keuFilter === "Semua" || r.kelompok === keuFilter;
    });

    var tbody = $("keuangan-tbody");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Belum ada catatan keuangan.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (r) {
      var kelBadge = r.kelompok === "Neraca" ? "status-info" : "status-warning";
      return (
        "<tr>" +
          '<td><span class="status-badge ' + kelBadge + '">' + esc(r.kelompok) + "</span></td>" +
          "<td>" + esc(r.jenisCatatan) + "</td>" +
          '<td class="cell-primary">' + esc(r.namaItem) + "</td>" +
          '<td class="tabular-nums">' + esc(formatDateID(r.tanggal)) + "</td>" +
          "<td>" + esc(r.dicatatOleh) + "</td>" +
          '<td class="num-col tabular-nums" style="font-weight:600;">' + esc(formatRupiah(r.nominal)) + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderJuk() {
    var q = ($("juk-search").value || "").trim().toLowerCase();
    var sektor = $("juk-filter-sektor").value;
    var list = state.jukListings.filter(function (j) {
      return (!q || j.produk.toLowerCase().includes(q) || j.namaKoperasi.toLowerCase().includes(q)) && (sektor === "all" || j.sektor === sektor);
    });
    var container = $("juk-list");
    if (!list.length) {
      container.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;">Belum ada listing usaha JUK sesuai filter.</div>';
      return;
    }
    container.innerHTML = list.map(buildJukCardHtml).join("");
  }

  /* ==================== RENDERER ANGGOTA KOPERASI ==================== */
  function renderAnggotaProfil() {
    var kop = state.koperasi[0];
    $("sidebar-total-koperasi").textContent = kop ? "1" : "0";
    if (!kop) {
      $("anggota-profil-nama").textContent = "Data koperasi belum tersedia";
      $("anggota-profil-dl").innerHTML = "";
      return;
    }
    $("anggota-profil-nama").textContent = kop.nama;
    var badge = $("anggota-profil-status-rat");
    badge.textContent = kop.statusRAT;
    badge.className = "status-badge " + (kop.statusRAT === "Sudah RAT" ? "status-success" : (kop.statusRAT === "Terjadwal" ? "status-warning" : "status-neutral"));

    var items = [
      ["ID Koperasi", kop.id],
      ["Nomor Badan Hukum", kop.badanHukum],
      ["Jenis Koperasi", kop.jenis],
      ["Tahun Berdiri", kop.tahunBerdiri],
      ["Ketua Koperasi", kop.ketua],
      ["Nomor Telepon", kop.telepon],
      ["Kecamatan", kop.kecamatan],
      ["Jumlah Anggota Aktif", kop.jumlahAnggota.toLocaleString("id-ID") + " orang"],
      ["Alamat Kantor", kop.alamat, true]
    ];

    $("anggota-profil-dl").innerHTML = items.map(function (it) {
      return '<div class="profile-item' + (it[2] ? " profile-span-2" : "") + '"><dt>' + esc(it[0]) + "</dt><dd>" + esc(it[1]) + "</dd></div>";
    }).join("");
  }

  function renderAnggotaRat() {
    var tbody = $("anggota-rat-tbody");
    if (!state.ratSchedules.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Anda belum mengirimkan undangan RAT.</td></tr>';
      return;
    }
    tbody.innerHTML = state.ratSchedules.map(function (r) {
      return (
        "<tr>" +
          '<td class="tabular-nums cell-primary">' + esc(r.nomorSurat) + "</td>" +
          '<td class="tabular-nums">' + esc(formatDateID(r.tanggal)) + " " + esc(r.waktu) + " WIB</td>" +
          "<td>" + esc(r.lokasi) + "</td>" +
          "<td>" + esc(r.pengurusHadir) + "</td>" +
          '<td><span class="status-badge ' + (r.status === "Selesai Hadir" ? "status-success" : "status-warning") + '">' + esc(r.status) + "</span></td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderAnggotaMediasi() {
    var container = $("anggota-mediasi-list");
    if (!state.mediasiCases.length) {
      container.innerHTML = '<div class="card empty-state" style="grid-column:1/-1;">Belum ada pengajuan mediasi atau bantuan hukum dari koperasi Anda.</div>';
      return;
    }
    container.innerHTML = state.mediasiCases.map(function (c) { return buildMediasiCardHtml(c, false); }).join("");
  }

  function renderAnggotaDiklatJuk() {
    var dEl = $("anggota-diklat-list");
    dEl.innerHTML = state.diklatAgendas.length
      ? state.diklatAgendas.map(buildDiklatCardHtml).join("")
      : '<div class="empty-state">Belum ada agenda diklat terbuka.</div>';

    var jEl = $("anggota-juk-list");
    jEl.innerHTML = state.jukListings.length
      ? state.jukListings.map(buildJukCardHtml).join("")
      : '<div class="empty-state">Belum ada listing di direktori JUK.</div>';
  }

  function renderPesertaModal(diklatId) {
    var agenda = state.diklatAgendas.find(function (d) { return d.id === diklatId; });
    if (!agenda) return;
    $("peserta-diklat-id").value = agenda.id;
    $("modal-peserta-title").textContent = "Peserta: " + agenda.judul;
    $("modal-peserta-subtitle").textContent = agenda.unit + " • " + agenda.peserta.length + " / " + agenda.kuota + " peserta terdaftar";

    var tbody = $("peserta-tbody");
    if (!agenda.peserta.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-state">Belum ada peserta terdaftar.</td></tr>';
    } else {
      tbody.innerHTML = agenda.peserta.map(function (p, i) {
        return (
          "<tr>" +
            '<td class="tabular-nums">' + (i + 1) + "</td>" +
            '<td class="cell-primary">' + esc(p.nama) + "</td>" +
            '<td class="tabular-nums">' + esc(p.nik) + "</td>" +
            '<td class="tabular-nums">' + esc(p.telepon) + "</td>" +
            "<td>" + esc(p.asalKoperasi) + "</td>" +
          "</tr>"
        );
      }).join("");
    }

    var canRegister = isAdmin() || isBidangBpkh() || isAnggota();
    $("form-peserta").hidden = !canRegister;
  }

  function renderCurrentView() {
    if (!currentUser) return;
    if (currentRoute === "dashboard") renderDashboard();
    else if (currentRoute === "koperasi") renderKoperasi();
    else if (currentRoute === "rat") renderRat();
    else if (currentRoute === "mediasi") renderMediasi();
    else if (currentRoute === "diklat") renderDiklat();
    else if (currentRoute === "keuangan") renderKeuangan();
    else if (currentRoute === "juk") renderJuk();
    else if (currentRoute === "anggota-profil") renderAnggotaProfil();
    else if (currentRoute === "anggota-rat") renderAnggotaRat();
    else if (currentRoute === "anggota-mediasi") renderAnggotaMediasi();
    else if (currentRoute === "anggota-diklat-juk") renderAnggotaDiklatJuk();
  }

  function renderAll() {
    if (!currentUser) return;
    if (!isAnggota()) {
      var pendingBadge = $("nav-pending-badge");
      if (pendingBadge) {
        pendingBadge.textContent = String(state.pendingKoperasi.length);
        pendingBadge.hidden = state.pendingKoperasi.length === 0;
      }
      $("sidebar-total-koperasi").textContent = String(state.koperasi.length);
    }
    renderCurrentView();
  }

  /* ==================== SETUP FORM & VALIDATION ==================== */
  function setupForms() {
    guards.login = Guard.attachFormGuard($("form-login"), async function () {
      showLoginAlert("", false);
      guards.login.setBusy(true);
      try {
        var res = await Data.login($("login-username").value.trim(), $("login-password").value);
        Data.setToken(res.token);
        enterApp(res.user);
        await refreshFromDatabase();
        showToast("Selamat datang, " + res.user.namaLengkap + ".");
      } catch (err) {
        showLoginAlert(err.message, false);
      } finally {
        guards.login.setBusy(false);
      }
    });

    guards.publicRegister = Guard.attachFormGuard($("form-public-register"), async function () {
      guards.publicRegister.setBusy(true);
      try {
        var payload = {
          nama: $("pub-nama").value,
          badanHukum: $("pub-badan-hukum").value,
          tahunBerdiri: $("pub-tahun").value,
          kecamatan: $("pub-kecamatan").value,
          jenis: $("pub-jenis").value,
          ketua: $("pub-ketua").value,
          telepon: $("pub-telepon").value,
          jumlahAnggota: $("pub-anggota").value,
          alamat: $("pub-alamat").value
        };
        var res = await Data.registerKoperasiPublic(payload);
        closeModal("modal-public-register");
        showLoginAlert("Pendaftaran berhasil dikirim (ID " + res.id + "). Status: Menunggu Verifikasi Admin DEKOPINDA.", true);
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.publicRegister.setBusy(false);
      }
    });

    guards.koperasi = Guard.attachFormGuard($("form-koperasi"), async function () {
      guards.koperasi.setBusy(true);
      try {
        var editId = $("kop-edit-id").value;
        var payload = {
          nama: $("kop-nama").value,
          badanHukum: $("kop-badan-hukum").value,
          tahunBerdiri: $("kop-tahun").value,
          kecamatan: $("kop-kecamatan").value,
          jenis: $("kop-jenis").value,
          ketua: $("kop-ketua").value,
          telepon: $("kop-telepon").value,
          jumlahAnggota: $("kop-anggota").value,
          statusRAT: $("kop-status-rat").value,
          alamat: $("kop-alamat").value
        };
        if (editId) {
          await Data.updateKoperasi(editId, payload);
          showToast("Profil koperasi berhasil diperbarui.");
        } else {
          await Data.createKoperasi(payload);
          showToast("Koperasi baru berhasil ditambahkan.");
        }
        closeModal("modal-koperasi");
        await refreshFromDatabase();
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.koperasi.setBusy(false);
      }
    });

    guards.rat = Guard.attachFormGuard($("form-rat"), async function () {
      guards.rat.setBusy(true);
      try {
        var payload = {
          koperasiId: isAnggota() ? currentUser.koperasiId : $("rat-koperasi-id").value,
          nomorSurat: $("rat-nomor-surat").value,
          sumberBerkas: isAnggota() ? "Web Online" : $("rat-sumber").value,
          tanggal: $("rat-tanggal").value,
          waktu: $("rat-waktu").value,
          lokasi: $("rat-lokasi").value,
          pengurusHadir: isAnggota() ? "Menunggu Penugasan Sekretariat" : $("rat-pengurus").value
        };
        await Data.createRat(payload);
        closeModal("modal-rat");
        await refreshFromDatabase();
        showToast("Undangan RAT berhasil dicatat di MySQL.");
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.rat.setBusy(false);
      }
    });

    guards.mediasi = Guard.attachFormGuard($("form-mediasi"), async function () {
      guards.mediasi.setBusy(true);
      try {
        var payload = {
          koperasiId: isAnggota() ? currentUser.koperasiId : $("med-koperasi-id").value,
          jenis: $("med-jenis").value,
          pelapor: $("med-pelapor").value,
          telepon: $("med-telepon").value,
          ringkasan: $("med-ringkasan").value
        };
        var res = await Data.createMediasi(payload);
        closeModal("modal-mediasi");
        await refreshFromDatabase();
        showToast("Pengajuan #" + res.id + " masuk ke meja Sekretaris.");
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.mediasi.setBusy(false);
      }
    });

    guards.disposisi = Guard.attachFormGuard($("form-disposisi"), async function () {
      guards.disposisi.setBusy(true);
      try {
        var id = $("disp-case-id").value;
        await Data.disposisiMediasi(id, $("disp-catatan").value);
        closeModal("modal-disposisi");
        await refreshFromDatabase();
        showToast("Disposisi kasus #" + id + " dikirim ke Pak Saefudin (BPKH).");
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.disposisi.setBusy(false);
      }
    });

    guards.progresBpkh = Guard.attachFormGuard($("form-progres-bpkh"), async function () {
      guards.progresBpkh.setBusy(true);
      try {
        var id = $("prog-case-id").value;
        var nextStatus = $("prog-next-status").value;
        await Data.updateMediasiStatus(id, nextStatus, $("prog-catatan").value);
        closeModal("modal-progres-bpkh");
        await refreshFromDatabase();
        showToast("Status BPKH #" + id + " diperbarui ke " + nextStatus + ".");
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.progresBpkh.setBusy(false);
      }
    });

    guards.diklat = Guard.attachFormGuard($("form-diklat"), async function () {
      guards.diklat.setBusy(true);
      try {
        await Data.createDiklat({
          judul: $("dik-judul").value,
          unit: $("dik-unit").value,
          tanggal: $("dik-tanggal").value,
          lokasi: $("dik-lokasi").value,
          pemateri: $("dik-pemateri").value,
          kuota: $("dik-kuota").value
        });
        closeModal("modal-diklat");
        await refreshFromDatabase();
        showToast("Agenda diklat berhasil ditambahkan.");
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.diklat.setBusy(false);
      }
    });

    guards.peserta = Guard.attachFormGuard($("form-peserta"), async function () {
      guards.peserta.setBusy(true);
      try {
        var diklatId = $("peserta-diklat-id").value;
        await Data.addPeserta(diklatId, {
          nama: $("pes-nama").value,
          nik: $("pes-nik").value,
          telepon: $("pes-hp").value,
          asalKoperasi: isAnggota() ? currentUser.namaKoperasi : $("pes-koperasi").value
        });
        $("form-peserta").reset();
        guards.peserta.reset();
        await refreshFromDatabase();
        renderPesertaModal(diklatId);
        showToast("Peserta diklat berhasil didaftarkan.");
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.peserta.setBusy(false);
      }
    });

    guards.keuangan = Guard.attachFormGuard($("form-keuangan"), async function () {
      guards.keuangan.setBusy(true);
      try {
        await Data.createKeuangan({
          jenisCatatan: $("keu-jenis").value,
          namaItem: $("keu-item").value,
          nominal: $("keu-nominal").value,
          tanggal: $("keu-tanggal").value
        });
        closeModal("modal-keuangan");
        await refreshFromDatabase();
        showToast("Catatan keuangan berhasil disimpan ke MySQL.");
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.keuangan.setBusy(false);
      }
    });

    guards.juk = Guard.attachFormGuard($("form-juk"), async function () {
      guards.juk.setBusy(true);
      try {
        await Data.createJuk({
          koperasiId: isAnggota() ? currentUser.koperasiId : $("juk-koperasi-id").value,
          produk: $("juk-produk").value,
          sektor: $("juk-sektor").value,
          pic: $("juk-pic").value,
          telepon: $("juk-hp").value,
          nominal: $("juk-nominal").value
        });
        closeModal("modal-juk");
        await refreshFromDatabase();
        showToast("Listing usaha berhasil ditambahkan ke Direktori JUK.");
      } catch (err) {
        showToast(err.message, true);
      } finally {
        guards.juk.setBusy(false);
      }
    });
  }

  /* ==================== EVENT BINDING ==================== */
  function bindEvents() {
    // Password toggle
    $("btn-toggle-password").addEventListener("click", function () {
      var pass = $("login-password");
      var showing = pass.type === "text";
      pass.type = showing ? "password" : "text";
      this.setAttribute("aria-pressed", showing ? "false" : "true");
      this.setAttribute("aria-label", showing ? "Tampilkan password" : "Sembunyikan password");
      $("icon-password-eye").innerHTML = showing ? EYE_OPEN_SVG : EYE_OFF_SVG;
      pass.focus();
    });

    // 5 Demo quick-fill buttons
    document.querySelectorAll("[data-demo-key]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var key = btn.getAttribute("data-demo-key");
        var acc = Data.DEMO_ACCOUNTS.find(function (a) { return a.key === key; });
        if (!acc) return;
        $("login-username").value = acc.username;
        $("login-password").value = acc.password;
        showLoginAlert("", false);
        document.querySelectorAll(".login-demo-btn").forEach(function (b) { b.classList.remove("is-selected"); });
        btn.classList.add("is-selected");
        $("login-demo-hint").textContent = "Akun terisi: " + acc.fullLabel;
        guards.login.reset();
        guards.login.refresh();
        $("btn-login-submit").focus();
      });
    });

    // Open public register modal from login screen
    $("btn-open-public-register").addEventListener("click", function () {
      $("form-public-register").reset();
      guards.publicRegister.reset();
      openModal("modal-public-register");
    });

    // Logout
    $("btn-logout").addEventListener("click", async function () {
      try { await Data.logout(); } catch (_e) { /* Abaikan */ }
      exitToLogin("");
    });

    // Reset Demo (Admin Utama)
    $("btn-reset-demo").addEventListener("click", async function () {
      try {
        await Data.resetState();
        kopPage = 1;
        await refreshFromDatabase();
        showToast("Database MySQL berhasil di-reset ke data awal demo.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Sidebar nav & goto buttons
    document.querySelectorAll(".nav-item").forEach(function (btn) {
      btn.addEventListener("click", function () { setRoute(btn.getAttribute("data-route")); });
    });
    document.querySelectorAll("[data-goto]").forEach(function (btn) {
      btn.addEventListener("click", function () { setRoute(btn.getAttribute("data-goto")); });
    });

    // Mobile drawer
    $("btn-menu-toggle").addEventListener("click", function () {
      $("sidebar").classList.add("is-open");
      $("sidebar-backdrop").classList.add("is-open");
    });
    $("sidebar-backdrop").addEventListener("click", function () {
      $("sidebar").classList.remove("is-open");
      $("sidebar-backdrop").classList.remove("is-open");
    });

    // Search sanitizers
    ["kop-search", "rat-search", "med-search", "diklat-search", "juk-search"].forEach(function (id) {
      Guard.attachSearchSanitizer($(id));
    });

    // Koperasi tabs & filters
    document.querySelectorAll("[data-kop-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        kopTab = btn.getAttribute("data-kop-tab");
        renderKoperasi();
      });
    });
    $("kop-search").addEventListener("input", function () { kopPage = 1; renderKoperasi(); });
    $("kop-filter-jenis").addEventListener("change", function () { kopPage = 1; renderKoperasi(); });
    $("kop-filter-rat").addEventListener("change", function () { kopPage = 1; renderKoperasi(); });
    $("kop-prev-page").addEventListener("click", function () { kopPage -= 1; renderKoperasi(); });
    $("kop-next-page").addEventListener("click", function () { kopPage += 1; renderKoperasi(); });

    // RAT filters
    $("rat-search").addEventListener("input", renderRat);
    $("rat-filter-sumber").addEventListener("change", renderRat);
    $("rat-filter-status").addEventListener("change", renderRat);

    // Mediasi filters
    $("med-search").addEventListener("input", renderMediasi);
    $("med-filter-jenis").addEventListener("change", renderMediasi);
    $("med-filter-status").addEventListener("change", renderMediasi);

    // Diklat & JUK filters
    $("diklat-search").addEventListener("input", renderDiklat);
    $("diklat-filter-unit").addEventListener("change", renderDiklat);
    $("juk-search").addEventListener("input", renderJuk);
    $("juk-filter-sektor").addEventListener("change", renderJuk);

    // Keuangan filter tabs
    document.querySelectorAll("[data-keu-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        keuFilter = btn.getAttribute("data-keu-filter");
        renderKeuangan();
      });
    });

    // Open modals
    $("btn-open-add-koperasi").addEventListener("click", function () {
      $("form-koperasi").reset();
      $("kop-edit-id").value = "";
      $("modal-kop-title").textContent = "Tambah Koperasi Baru";
      guards.koperasi.reset();
      openModal("modal-koperasi");
    });

    function openRatModal() {
      $("form-rat").reset();
      $("rat-waktu").value = "09:00";
      $("rat-tanggal").value = todayISO();
      guards.rat.reset();
      openModal("modal-rat");
    }
    $("btn-open-add-rat").addEventListener("click", openRatModal);
    $("btn-anggota-add-rat").addEventListener("click", openRatModal);

    function openMediasiModal() {
      $("form-mediasi").reset();
      guards.mediasi.reset();
      openModal("modal-mediasi");
    }
    $("btn-open-add-mediasi").addEventListener("click", openMediasiModal);
    $("btn-anggota-add-mediasi").addEventListener("click", openMediasiModal);

    $("btn-open-add-diklat").addEventListener("click", function () {
      $("form-diklat").reset();
      $("dik-tanggal").value = todayISO();
      guards.diklat.reset();
      openModal("modal-diklat");
    });

    $("btn-open-add-keuangan").addEventListener("click", function () {
      $("form-keuangan").reset();
      $("keu-tanggal").value = todayISO();
      guards.keuangan.reset();
      openModal("modal-keuangan");
    });

    function openJukModal() {
      $("form-juk").reset();
      guards.juk.reset();
      openModal("modal-juk");
    }
    $("btn-open-add-juk").addEventListener("click", openJukModal);
    $("btn-anggota-add-juk").addEventListener("click", openJukModal);

    // Close modals
    document.querySelectorAll("[data-close-modal]").forEach(function (btn) {
      btn.addEventListener("click", function () { closeModal(btn.getAttribute("data-close-modal")); });
    });
    document.querySelectorAll(".modal-overlay").forEach(function (overlay) {
      overlay.addEventListener("click", function (e) {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });

    // Export CSV & Cetak Laporan
    $("btn-export-koperasi").addEventListener("click", function () {
      downloadCSV(
        "sim-dekopinda-koperasi.csv",
        ["ID", "Nama Koperasi", "Badan Hukum", "Tahun Berdiri", "Kecamatan", "Jenis", "Ketua", "Telepon", "Anggota", "Status RAT", "Alamat"],
        state.koperasi.map(function (k) {
          return [k.id, k.nama, k.badanHukum, k.tahunBerdiri, k.kecamatan, k.jenis, k.ketua, k.telepon, k.jumlahAnggota, k.statusRAT, k.alamat];
        })
      );
      showToast("Data koperasi berhasil diekspor ke CSV.");
    });

    $("btn-export-rat").addEventListener("click", function () {
      downloadCSV(
        "sim-dekopinda-rat-surat.csv",
        ["ID", "Nomor Surat", "Koperasi", "Kecamatan", "Sumber Berkas", "Tanggal", "Waktu", "Lokasi", "Pengurus Hadir", "Status"],
        state.ratSchedules.map(function (r) {
          return [r.id, r.nomorSurat, r.namaKoperasi, r.kecamatan, r.sumberBerkas, r.tanggal, r.waktu, r.lokasi, r.pengurusHadir, r.status];
        })
      );
      showToast("Buku agenda surat & jadwal RAT diekspor ke CSV.");
    });

    $("btn-export-keuangan").addEventListener("click", function () {
      downloadCSV(
        "sim-dekopinda-neraca-lra.csv",
        ["ID", "Kelompok", "Jenis Catatan", "Nama Item", "Nominal Rp", "Tanggal", "Dicatat Oleh"],
        state.keuanganRecords.map(function (r) {
          return [r.id, r.kelompok, r.jenisCatatan, r.namaItem, r.nominal, r.tanggal, r.dicatatOleh];
        })
      );
      showToast("Laporan Neraca & LRA diekspor ke CSV.");
    });

    $("btn-print-keuangan").addEventListener("click", function () {
      window.print();
    });

    // Delegated actions: edit koperasi
    $("koperasi-tbody").addEventListener("click", function (e) {
      var btn = e.target.closest(".btn-edit-kop");
      if (!btn) return;
      var kop = state.koperasi.find(function (k) { return k.id === btn.getAttribute("data-id"); });
      if (!kop) return;
      $("kop-edit-id").value = kop.id;
      $("modal-kop-title").textContent = "Edit Profil: " + kop.nama;
      $("kop-nama").value = kop.nama;
      $("kop-badan-hukum").value = kop.badanHukum;
      $("kop-tahun").value = kop.tahunBerdiri;
      $("kop-kecamatan").value = kop.kecamatan;
      $("kop-jenis").value = kop.jenis;
      $("kop-ketua").value = kop.ketua;
      $("kop-telepon").value = kop.telepon;
      $("kop-anggota").value = String(kop.jumlahAnggota);
      $("kop-status-rat").value = kop.statusRAT;
      $("kop-alamat").value = kop.alamat;
      guards.koperasi.reset();
      guards.koperasi.refresh();
      openModal("modal-koperasi");
    });

    // Delegated actions: verifikasi antrean koperasi
    $("pending-tbody").addEventListener("click", async function (e) {
      var btn = e.target.closest(".btn-verify-kop");
      if (!btn) return;
      var id = btn.getAttribute("data-id");
      var action = btn.getAttribute("data-action");
      try {
        await Data.verifyKoperasi(id, action);
        await refreshFromDatabase();
        showToast(action === "approve" ? "Koperasi disetujui dan aktif di Master Data." : "Pendaftaran koperasi ditolak.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Delegated actions: tandai RAT selesai
    $("rat-tbody").addEventListener("click", async function (e) {
      var btn = e.target.closest(".btn-mark-rat");
      if (!btn) return;
      try {
        await Data.completeRat(btn.getAttribute("data-id"));
        await refreshFromDatabase();
        showToast("RAT ditandai Sudah RAT di MySQL.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    // Delegated actions: disposisi Sekretaris & tindak lanjut BPKH
    $("mediasi-list").addEventListener("click", function (e) {
      var dispBtn = e.target.closest(".btn-open-disposisi");
      if (dispBtn) {
        $("form-disposisi").reset();
        $("disp-case-id").value = dispBtn.getAttribute("data-id");
        $("modal-disp-subtitle").textContent = "Kasus #" + dispBtn.getAttribute("data-id") + " — " + dispBtn.getAttribute("data-kop");
        guards.disposisi.reset();
        openModal("modal-disposisi");
        return;
      }
      var progBtn = e.target.closest(".btn-open-progres");
      if (progBtn) {
        var id = progBtn.getAttribute("data-id");
        var nextStatus = progBtn.getAttribute("data-next");
        $("form-progres-bpkh").reset();
        $("prog-case-id").value = id;
        $("prog-next-status").value = nextStatus;
        $("modal-prog-title").textContent = nextStatus === "Selesai" ? "Selesaikan Kasus BPKH" : "Mulai Proses Tim BPKH";
        $("modal-prog-subtitle").textContent = "Kasus #" + id + " — " + progBtn.getAttribute("data-kop");
        $("btn-prog-submit").textContent = nextStatus === "Selesai" ? "Tandai Selesai" : "Simpan & Mulai Proses";
        guards.progresBpkh.reset();
        openModal("modal-progres-bpkh");
      }
    });

    // Delegated actions: peserta diklat (Pengurus & Anggota)
    function handleOpenPeserta(e) {
      var btn = e.target.closest(".btn-open-peserta");
      if (!btn) return;
      var id = btn.getAttribute("data-id");
      $("form-peserta").reset();
      guards.peserta.reset();
      renderPesertaModal(id);
      openModal("modal-peserta");
    }
    $("diklat-list").addEventListener("click", handleOpenPeserta);
    $("anggota-diklat-list").addEventListener("click", handleOpenPeserta);
  }

  /* ==================== INIT ==================== */
  document.addEventListener("DOMContentLoaded", async function () {
    populateStaticSelects();
    setupForms();
    bindEvents();

    var token = Data.getToken();
    if (token) {
      try {
        var meRes = await Data.me();
        enterApp(meRes.user);
        await refreshFromDatabase();
        return;
      } catch (_e) {
        Data.setToken(null);
      }
    }
    exitToLogin("");
  });
})();
