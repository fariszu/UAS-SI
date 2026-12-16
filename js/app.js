/**
 * app.js — Pengelola State, Routing, dan Aliran TPS -> MIS -> EIS
 * Terhubung ke Backend Node.js + MySQL melalui DekopindaData (js/data.js)
 */
(function () {
  "use strict";

  var Data = window.DekopindaData;
  var Guard = window.FormGuard;
  var Charts = window.DekopindaCharts;
  var esc = Guard.escapeHTML;

  var state = Data.createEmptyState();
  var currentRoute = "dashboard";
  var kopPage = 1;
  var kopPageSize = 10;
  var guards = {};
  var dbOnline = false;

  var ROUTE_META = {
    dashboard: {
      title: "Dashboard Eksekutif Pimpinan",
      subtitle: "Ringkasan strategis pembinaan koperasi Kabupaten Bandung (Executive Information System)",
      badge: "EIS — Level Puncak",
      badgeClass: "layer-eis"
    },
    koperasi: {
      title: "Master Data & Pendaftaran Koperasi",
      subtitle: "Pengelolaan profil 283+ koperasi anggota dan registrasi anggota baru (Transaction Processing System)",
      badge: "TPS — Operasional",
      badgeClass: "layer-tps"
    },
    rat: {
      title: "Monitoring & Jadwal RAT",
      subtitle: "Input undangan RAT, penugasan pengurus DEKOPINDA, dan rekap kepatuhan tahunan",
      badge: "TPS + MIS — Bidang Kelembagaan",
      badgeClass: "layer-mis"
    },
    mediasi: {
      title: "Layanan Mediasi Konflik & Bantuan Hukum",
      subtitle: "Pengajuan pendampingan dan pelacakan status (Diajukan → Diproses → Selesai)",
      badge: "TPS + MIS — Bidang Advokasi & BPKH",
      badgeClass: "layer-mis"
    },
    diklat: {
      title: "Agenda Diklat & Sosialisasi",
      subtitle: "Jadwal pendidikan pelatihan (LAPENKOPDA), pemberdayaan perempuan (BKWK), & daftar peserta",
      badge: "TPS + MIS — Diklat & Sosialisasi",
      badgeClass: "layer-mis"
    },
    juk: {
      title: "Direktori Usaha (JUK) & Kemitraan",
      subtitle: "Katalog potensi usaha koperasi binaan untuk mendorong kemitraan antarkoperasi",
      badge: "MIS — Jaringan Usaha Koperasi",
      badgeClass: "layer-mis"
    }
  };

  function $(id) {
    return document.getElementById(id);
  }

  function setDbStatus(online, customLabel) {
    dbOnline = online;
    var el = $("db-status-badge");
    if (!el) return;
    el.className = "db-status " + (online ? "db-online" : "db-offline");
    el.textContent = customLabel || (online ? "MySQL Terhubung" : "MySQL Terputus");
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
    }, 3400);
  }

  async function refreshFromDatabase() {
    try {
      var fresh = await Data.loadState();
      state = fresh;
      setDbStatus(true, "MySQL Terhubung (" + state.koperasi.length + " data)");
      renderAll();
      return true;
    } catch (err) {
      setDbStatus(false, "MySQL Terputus — Jalankan npm start");
      showToast(err.message || "Gagal memuat data dari MySQL.", true);
      renderAll();
      return false;
    }
  }

  function formatRupiah(num) {
    return "Rp " + Number(num || 0).toLocaleString("id-ID");
  }

  function formatDateID(iso) {
    if (!iso) return "-";
    var parts = String(iso).slice(0, 10).split("-");
    if (parts.length !== 3) return iso;
    var months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    var mIdx = parseInt(parts[1], 10) - 1;
    return parts[2] + " " + (months[mIdx] || parts[1]) + " " + parts[0];
  }

  /* ==================== ROUTING & NAVIGATION ==================== */
  function setRoute(route) {
    if (!ROUTE_META[route]) route = "dashboard";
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

    closeMobileMenu();
    renderCurrentView();
  }

  function openMobileMenu() {
    $("sidebar").classList.add("is-open");
    $("sidebar-backdrop").classList.add("is-open");
  }

  function closeMobileMenu() {
    $("sidebar").classList.remove("is-open");
    $("sidebar-backdrop").classList.remove("is-open");
  }

  /* ==================== MODALS ==================== */
  function openModal(id) {
    var el = $(id);
    if (!el) return;
    el.hidden = false;
    var firstInput = el.querySelector("input:not([type='hidden']), select, textarea");
    if (firstInput) firstInput.focus();
  }

  function closeModal(id) {
    var el = $(id);
    if (el) el.hidden = true;
  }

  function populateKoperasiSelects() {
    var optionsHtml = ['<option value="">Pilih Koperasi Binaan...</option>']
      .concat(
        state.koperasi.map(function (k) {
          return '<option value="' + esc(k.id) + '">' + esc(k.nama) + " (" + esc(k.kecamatan) + ")</option>";
        })
      )
      .join("");

    ["rat-koperasi-id", "med-koperasi-id", "juk-koperasi-id"].forEach(function (selId) {
      var sel = $(selId);
      if (sel) sel.innerHTML = optionsHtml;
    });

    var pesKopSel = $("pes-koperasi");
    if (pesKopSel) {
      pesKopSel.innerHTML = ['<option value="">Pilih Koperasi Asal...</option>']
        .concat(
          state.koperasi.map(function (k) {
            return '<option value="' + esc(k.nama) + '">' + esc(k.nama) + "</option>";
          })
        )
        .join("");
    }

    var pengSel = $("rat-pengurus");
    if (pengSel) {
      pengSel.innerHTML = ['<option value="">Pilih Pengurus DEKOPINDA...</option>']
        .concat(
          Data.PENGURUS_DEKOPINDA.map(function (p) {
            return '<option value="' + esc(p) + '">' + esc(p) + "</option>";
          })
        )
        .join("");
    }
  }

  /* ==================== RENDERERS ==================== */
  function renderDashboard() {
    var totalKop = state.koperasi.length;
    var sudahRat = state.koperasi.filter(function (k) { return k.statusRAT === "Sudah RAT"; }).length;
    var pctRat = totalKop ? ((sudahRat / totalKop) * 100).toFixed(1) : "0.0";
    var medAktif = state.mediasiCases.filter(function (c) { return c.status !== "Selesai"; }).length;
    var totalAgendaJuk = state.diklatAgendas.length + state.jukListings.length;

    $("sidebar-total-koperasi").textContent = String(totalKop);
    $("kpi-total-koperasi").textContent = String(totalKop);
    $("kpi-rat-percent").textContent = pctRat + "%";
    $("kpi-rat-sub").textContent = sudahRat + " dari " + totalKop + " koperasi sudah melaksanakan RAT";
    $("kpi-mediasi-aktif").textContent = String(medAktif);
    $("kpi-agenda-juk").textContent = String(totalAgendaJuk);

    var totalTx = totalKop + state.ratSchedules.length + state.mediasiCases.length + state.diklatAgendas.length;
    $("flow-tps-count").textContent = totalTx + " entri MySQL";

    Charts.renderRatKecamatanChart($("chart-rat-kecamatan"), state.koperasi);
    Charts.renderMediasiDonutChart($("chart-mediasi-status"), state.mediasiCases);

    var actUl = $("dashboard-activity-list");
    if (state.activityLogs.length === 0) {
      actUl.innerHTML = '<li class="empty-state">' +
        (dbOnline ? "Belum ada aktivitas tercatat di MySQL." : "Server MySQL belum berjalan. Jalankan npm run seed lalu npm start.") +
        "</li>";
    } else {
      actUl.innerHTML = state.activityLogs.slice(0, 5).map(function (item) {
        return (
          '<li class="activity-item">' +
            '<div>' +
              '<div class="activity-title">' + esc(item.title) + "</div>" +
              '<div class="activity-sub">' + esc(item.sub) + "</div>" +
            "</div>" +
            '<span class="activity-time">' + esc(item.time) + "</span>" +
          "</li>"
        );
      }).join("");
    }

    var upcoming = [];
    state.ratSchedules.filter(function (r) { return r.status === "Terjadwal"; }).forEach(function (r) {
      upcoming.push({
        tanggal: String(r.tanggal).slice(0, 10),
        title: "RAT: " + r.namaKoperasi,
        sub: "Pendamping: " + r.pengurusHadir + " • " + r.lokasi
      });
    });
    state.diklatAgendas.forEach(function (d) {
      upcoming.push({
        tanggal: String(d.tanggal).slice(0, 10),
        title: "[" + d.unit + "] " + d.judul,
        sub: d.peserta.length + "/" + d.kuota + " peserta • " + d.lokasi
      });
    });
    upcoming.sort(function (a, b) { return a.tanggal.localeCompare(b.tanggal); });

    var upUl = $("dashboard-upcoming-list");
    if (upcoming.length === 0) {
      upUl.innerHTML = '<li class="empty-state">Tidak ada agenda terjadwal.</li>';
    } else {
      upUl.innerHTML = upcoming.slice(0, 5).map(function (u) {
        return (
          '<li class="activity-item">' +
            '<div>' +
              '<div class="activity-title">' + esc(u.title) + "</div>" +
              '<div class="activity-sub">' + esc(u.sub) + "</div>" +
            "</div>" +
            '<span class="activity-time">' + esc(formatDateID(u.tanggal)) + "</span>" +
          "</li>"
        );
      }).join("");
    }
  }

  function renderKoperasi() {
    var q = ($("kop-search").value || "").trim().toLowerCase();
    var jenis = $("kop-filter-jenis").value;
    var statusRat = $("kop-filter-rat").value;

    var filtered = state.koperasi.filter(function (k) {
      var matchQ = !q ||
        k.nama.toLowerCase().indexOf(q) !== -1 ||
        k.badanHukum.toLowerCase().indexOf(q) !== -1 ||
        k.ketua.toLowerCase().indexOf(q) !== -1 ||
        k.kecamatan.toLowerCase().indexOf(q) !== -1;
      var matchJenis = jenis === "all" || k.jenis === jenis;
      var matchRat = statusRat === "all" || k.statusRAT === statusRat;
      return matchQ && matchJenis && matchRat;
    });

    var totalPages = Math.max(1, Math.ceil(filtered.length / kopPageSize));
    if (kopPage > totalPages) kopPage = totalPages;
    if (kopPage < 1) kopPage = 1;

    var startIdx = (kopPage - 1) * kopPageSize;
    var slice = filtered.slice(startIdx, startIdx + kopPageSize);

    var tbody = $("koperasi-tbody");
    if (slice.length === 0) {
      tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;padding:28px;color:#71717A;">Tidak ada koperasi yang sesuai filter pencarian.</td></tr>';
    } else {
      tbody.innerHTML = slice.map(function (k) {
        var badgeClass = k.statusRAT === "Sudah RAT"
          ? "status-success"
          : (k.statusRAT === "Terjadwal" ? "status-info" : "status-warning");
        return (
          "<tr>" +
            '<td class="tabular-nums">' + esc(k.id) + "</td>" +
            "<td>" +
              '<div class="cell-primary">' + esc(k.nama) + "</div>" +
              '<div class="cell-sub">BH: ' + esc(k.badanHukum) + " • Berdiri " + esc(k.tahunBerdiri) + "</div>" +
            "</td>" +
            "<td>" + esc(k.kecamatan) + "</td>" +
            "<td>" + esc(k.jenis) + "</td>" +
            "<td>" +
              '<div class="cell-primary">' + esc(k.ketua) + "</div>" +
              '<div class="cell-sub tabular-nums">' + esc(k.telepon) + "</div>" +
            "</td>" +
            '<td class="num-col tabular-nums">' + esc(k.jumlahAnggota) + "</td>" +
            '<td><span class="status-badge ' + badgeClass + '">' + esc(k.statusRAT) + "</span></td>" +
            '<td class="action-col">' +
              '<button type="button" class="btn-secondary-sm btn-edit-kop" data-id="' + esc(k.id) + '">Edit</button>' +
            "</td>" +
          "</tr>"
        );
      }).join("");
    }

    var shownFrom = filtered.length === 0 ? 0 : startIdx + 1;
    var shownTo = startIdx + slice.length;
    $("kop-pagination-info").textContent = "Menampilkan " + shownFrom + "–" + shownTo + " dari " + filtered.length + " koperasi";
    $("kop-page-indicator").textContent = "Hal " + kopPage + " / " + totalPages;
    $("kop-prev-page").disabled = kopPage <= 1;
    $("kop-next-page").disabled = kopPage >= totalPages;
  }

  function renderRat() {
    var totalKop = state.koperasi.length;
    var sudah = state.koperasi.filter(function (k) { return k.statusRAT === "Sudah RAT"; }).length;
    var terjadwal = state.koperasi.filter(function (k) { return k.statusRAT === "Terjadwal"; }).length;
    var belum = state.koperasi.filter(function (k) { return k.statusRAT === "Belum RAT"; }).length;
    var persen = totalKop ? ((sudah / totalKop) * 100).toFixed(1) : "0.0";

    $("rat-count-sudah").textContent = String(sudah);
    $("rat-count-terjadwal").textContent = String(terjadwal);
    $("rat-count-belum").textContent = String(belum);
    $("rat-count-persen").textContent = persen + "%";

    var q = ($("rat-search").value || "").trim().toLowerCase();
    var statusFilter = $("rat-filter-status").value;

    var rows = state.ratSchedules.filter(function (r) {
      var matchQ = !q ||
        r.namaKoperasi.toLowerCase().indexOf(q) !== -1 ||
        r.pengurusHadir.toLowerCase().indexOf(q) !== -1 ||
        r.kecamatan.toLowerCase().indexOf(q) !== -1;
      var matchStatus = statusFilter === "all" || r.status === statusFilter;
      return matchQ && matchStatus;
    });

    var tbody = $("rat-tbody");
    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;padding:28px;color:#71717A;">Belum ada undangan RAT yang sesuai filter.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (r) {
      var isDone = r.status === "Selesai Hadir";
      var badgeClass = isDone ? "status-success" : "status-info";
      var actionBtn = isDone
        ? '<span class="cell-sub">Tercatat</span>'
        : '<button type="button" class="btn-secondary-sm btn-mark-rat" data-id="' + esc(r.id) + '">Tandai Sudah RAT</button>';
      return (
        "<tr>" +
          "<td>" +
            '<div class="cell-primary tabular-nums">' + esc(formatDateID(r.tanggal)) + "</div>" +
            '<div class="cell-sub tabular-nums">Pukul ' + esc(r.waktu) + " WIB</div>" +
          "</td>" +
          '<td class="cell-primary">' + esc(r.namaKoperasi) + "</td>" +
          "<td>" + esc(r.kecamatan) + "</td>" +
          "<td>" + esc(r.lokasi) + "</td>" +
          "<td>" + esc(r.pengurusHadir) + "</td>" +
          '<td><span class="status-badge ' + badgeClass + '">' + esc(r.status) + "</span></td>" +
          '<td class="action-col">' + actionBtn + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderMediasi() {
    var cases = state.mediasiCases;
    $("med-count-total").textContent = String(cases.length);
    $("med-count-diajukan").textContent = String(cases.filter(function (c) { return c.status === "Diajukan"; }).length);
    $("med-count-diproses").textContent = String(cases.filter(function (c) { return c.status === "Diproses"; }).length);
    $("med-count-selesai").textContent = String(cases.filter(function (c) { return c.status === "Selesai"; }).length);

    var q = ($("med-search").value || "").trim().toLowerCase();
    var jenisFilter = $("med-filter-jenis").value;
    var statusFilter = $("med-filter-status").value;

    var filtered = cases.filter(function (c) {
      var matchQ = !q ||
        c.id.toLowerCase().indexOf(q) !== -1 ||
        c.namaKoperasi.toLowerCase().indexOf(q) !== -1 ||
        c.pelapor.toLowerCase().indexOf(q) !== -1;
      var matchJenis = jenisFilter === "all" || c.jenis === jenisFilter;
      var matchStatus = statusFilter === "all" || c.status === statusFilter;
      return matchQ && matchJenis && matchStatus;
    });

    var listEl = $("mediasi-list");
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Tidak ada kasus mediasi atau bantuan hukum yang sesuai filter.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (c) {
      var badgeClass = c.status === "Selesai"
        ? "status-success"
        : (c.status === "Diproses" ? "status-info" : "status-warning");
      var stepDiajukan = "is-done";
      var stepDiproses = (c.status === "Diproses" || c.status === "Selesai") ? "is-done" : "";
      var stepSelesai = c.status === "Selesai" ? "is-done" : "";

      var nextBtn = "";
      if (c.status === "Diajukan") {
        nextBtn = '<button type="button" class="btn-secondary-sm btn-advance-mediasi" data-id="' + esc(c.id) + '" data-next="Diproses">Proses Kasus →</button>';
      } else if (c.status === "Diproses") {
        nextBtn = '<button type="button" class="btn-primary btn-advance-mediasi" style="padding:5px 10px;font-size:12px;" data-id="' + esc(c.id) + '" data-next="Selesai">Tandai Selesai ✓</button>';
      } else {
        nextBtn = '<span class="status-badge status-success">Tuntas</span>';
      }

      return (
        '<article class="case-card">' +
          '<div class="card-top-row">' +
            '<span class="ticket-code tabular-nums">' + esc(c.id) + " • " + esc(c.jenis) + "</span>" +
            '<span class="status-badge ' + badgeClass + '">' + esc(c.status) + "</span>" +
          "</div>" +
          '<h3 class="case-title">' + esc(c.namaKoperasi) + "</h3>" +
          '<p class="case-desc">' + esc(c.ringkasan) + "</p>" +
          '<div class="meta-list">' +
            '<div class="meta-item"><span>Pelapor &amp; Kontak</span><strong>' + esc(c.pelapor) + " (" + esc(c.telepon) + ")</strong></div>" +
            '<div class="meta-item"><span>Penanggung Jawab</span><strong>' + esc(c.penanggungJawab) + "</strong></div>" +
          "</div>" +
          '<div class="stepper">' +
            '<div class="step-pill ' + stepDiajukan + '">1. Diajukan</div>' +
            '<div class="step-pill ' + stepDiproses + '">2. Diproses</div>' +
            '<div class="step-pill ' + stepSelesai + '">3. Selesai</div>' +
          "</div>" +
          '<div class="card-actions-row">' +
            '<span class="cell-sub tabular-nums">Masuk: ' + esc(formatDateID(c.tanggal)) + "</span>" +
            nextBtn +
          "</div>" +
        "</article>"
      );
    }).join("");
  }

  function renderDiklat() {
    var q = ($("diklat-search").value || "").trim().toLowerCase();
    var unitFilter = $("diklat-filter-unit").value;

    var filtered = state.diklatAgendas.filter(function (d) {
      var matchQ = !q ||
        d.judul.toLowerCase().indexOf(q) !== -1 ||
        d.pemateri.toLowerCase().indexOf(q) !== -1 ||
        d.lokasi.toLowerCase().indexOf(q) !== -1;
      var matchUnit = unitFilter === "all" || d.unit === unitFilter;
      return matchQ && matchUnit;
    });

    var listEl = $("diklat-list");
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Tidak ada agenda diklat atau sosialisasi yang sesuai.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (d) {
      var unitClass = d.unit === "LAPENKOPDA" ? "status-info" : (d.unit === "BKWK" ? "status-success" : "status-warning");
      return (
        '<article class="agenda-card">' +
          '<div class="card-top-row">' +
            '<span class="status-badge ' + unitClass + '">' + esc(d.unit) + "</span>" +
            '<span class="ticket-code tabular-nums">' + esc(formatDateID(d.tanggal)) + "</span>" +
          "</div>" +
          '<h3 class="case-title">' + esc(d.judul) + "</h3>" +
          '<div class="meta-list">' +
            '<div class="meta-item"><span>Pemateri</span><strong>' + esc(d.pemateri) + "</strong></div>" +
            '<div class="meta-item"><span>Terdaftar / Kuota</span><strong class="tabular-nums">' + d.peserta.length + " / " + esc(d.kuota) + " orang</strong></div>" +
            '<div class="meta-item" style="grid-column:span 2;"><span>Lokasi</span><strong>' + esc(d.lokasi) + "</strong></div>" +
          "</div>" +
          '<div class="card-actions-row">' +
            '<span class="cell-sub">' + esc(d.id) + "</span>" +
            '<button type="button" class="btn-secondary-sm btn-open-peserta" data-id="' + esc(d.id) + '">Kelola Peserta (' + d.peserta.length + ")</button>" +
          "</div>" +
        "</article>"
      );
    }).join("");
  }

  function renderJuk() {
    var q = ($("juk-search").value || "").trim().toLowerCase();
    var sektorFilter = $("juk-filter-sektor").value;

    var filtered = state.jukListings.filter(function (j) {
      var matchQ = !q ||
        j.produk.toLowerCase().indexOf(q) !== -1 ||
        j.namaKoperasi.toLowerCase().indexOf(q) !== -1 ||
        j.kecamatan.toLowerCase().indexOf(q) !== -1;
      var matchSektor = sektorFilter === "all" || j.sektor === sektorFilter;
      return matchQ && matchSektor;
    });

    var listEl = $("juk-list");
    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="empty-state">Tidak ada katalog usaha JUK yang sesuai filter.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(function (j) {
      return (
        '<article class="juk-card">' +
          '<div class="card-top-row">' +
            '<span class="status-badge status-neutral">' + esc(j.sektor) + "</span>" +
            '<span class="ticket-code tabular-nums">' + esc(j.id) + "</span>" +
          "</div>" +
          '<h3 class="case-title">' + esc(j.produk) + "</h3>" +
          '<p class="case-desc">' + esc(j.namaKoperasi) + " • Kec. " + esc(j.kecamatan) + "</p>" +
          '<div class="meta-list">' +
            '<div class="meta-item"><span>PIC Kemitraan</span><strong>' + esc(j.pic) + "</strong></div>" +
            '<div class="meta-item"><span>Estimasi Harga</span><strong class="tabular-nums">' + esc(formatRupiah(j.nominal)) + "</strong></div>" +
            '<div class="meta-item" style="grid-column:span 2;"><span>Kontak Kemitraan</span><strong class="tabular-nums">' + esc(j.telepon) + "</strong></div>" +
          "</div>" +
        "</article>"
      );
    }).join("");
  }

  function renderPesertaModal(diklatId) {
    var agenda = state.diklatAgendas.find(function (d) { return d.id === diklatId; });
    if (!agenda) return;
    $("peserta-diklat-id").value = agenda.id;
    $("modal-peserta-title").textContent = "Peserta: " + agenda.judul;
    $("modal-peserta-subtitle").textContent = agenda.unit + " • " + formatDateID(agenda.tanggal) + " (" + agenda.peserta.length + "/" + agenda.kuota + " peserta)";

    var tbody = $("peserta-tbody");
    if (agenda.peserta.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;padding:18px;color:#71717A;">Belum ada peserta terdaftar.</td></tr>';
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
  }

  function renderCurrentView() {
    if (currentRoute === "dashboard") renderDashboard();
    else if (currentRoute === "koperasi") renderKoperasi();
    else if (currentRoute === "rat") renderRat();
    else if (currentRoute === "mediasi") renderMediasi();
    else if (currentRoute === "diklat") renderDiklat();
    else if (currentRoute === "juk") renderJuk();
  }

  function renderAll() {
    populateKoperasiSelects();
    renderDashboard();
    renderKoperasi();
    renderRat();
    renderMediasi();
    renderDiklat();
    renderJuk();
  }

  /* ==================== FORM SUBMISSION HANDLERS (MySQL API) ==================== */
  function setupForms() {
    guards.koperasi = Guard.attachFormGuard($("form-koperasi"), async function () {
      var editId = $("kop-edit-id").value;
      var payload = {
        nama: $("kop-nama").value,
        badanHukum: $("kop-badan-hukum").value,
        tahunBerdiri: $("kop-tahun").value,
        kecamatan: $("kop-kecamatan").value,
        jenis: $("kop-jenis").value,
        ketua: $("kop-ketua").value,
        telepon: $("kop-telepon").value,
        jumlahAnggota: parseInt($("kop-anggota").value, 10),
        statusRAT: $("kop-status-rat").value,
        alamat: $("kop-alamat").value
      };

      try {
        if (editId) {
          await Data.updateKoperasi(editId, payload);
          showToast("Profil koperasi berhasil diperbarui di MySQL.");
        } else {
          var created = await Data.createKoperasi(payload);
          showToast("Koperasi baru tersimpan ke MySQL (" + created.id + ").");
        }
        closeModal("modal-koperasi");
        await refreshFromDatabase();
      } catch (err) {
        showToast(err.message, true);
      }
    });

    guards.rat = Guard.attachFormGuard($("form-rat"), async function () {
      var payload = {
        koperasiId: $("rat-koperasi-id").value,
        tanggal: $("rat-tanggal").value,
        waktu: $("rat-waktu").value,
        lokasi: $("rat-lokasi").value,
        pengurusHadir: $("rat-pengurus").value
      };

      try {
        await Data.createRat(payload);
        closeModal("modal-rat");
        await refreshFromDatabase();
        showToast("Undangan & jadwal RAT berhasil disimpan ke MySQL.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    guards.mediasi = Guard.attachFormGuard($("form-mediasi"), async function () {
      var payload = {
        koperasiId: $("med-koperasi-id").value,
        jenis: $("med-jenis").value,
        pelapor: $("med-pelapor").value,
        telepon: $("med-telepon").value,
        penanggungJawab: $("med-pj").value,
        ringkasan: $("med-ringkasan").value
      };

      try {
        var res = await Data.createMediasi(payload);
        closeModal("modal-mediasi");
        await refreshFromDatabase();
        showToast("Pengajuan tersimpan ke MySQL (" + res.id + ").");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    guards.diklat = Guard.attachFormGuard($("form-diklat"), async function () {
      var payload = {
        judul: $("dik-judul").value,
        unit: $("dik-unit").value,
        tanggal: $("dik-tanggal").value,
        lokasi: $("dik-lokasi").value,
        pemateri: $("dik-pemateri").value,
        kuota: parseInt($("dik-kuota").value, 10)
      };

      try {
        await Data.createDiklat(payload);
        closeModal("modal-diklat");
        await refreshFromDatabase();
        showToast("Agenda diklat berhasil disimpan ke MySQL.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    guards.peserta = Guard.attachFormGuard($("form-peserta"), async function () {
      var dikId = $("peserta-diklat-id").value;
      var payload = {
        nama: $("pes-nama").value,
        nik: $("pes-nik").value,
        telepon: $("pes-hp").value,
        asalKoperasi: $("pes-koperasi").value
      };

      try {
        await Data.addPeserta(dikId, payload);
        $("form-peserta").reset();
        guards.peserta.reset();
        await refreshFromDatabase();
        renderPesertaModal(dikId);
        showToast("Peserta berhasil didaftarkan ke MySQL.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    guards.juk = Guard.attachFormGuard($("form-juk"), async function () {
      var payload = {
        koperasiId: $("juk-koperasi-id").value,
        produk: $("juk-produk").value,
        sektor: $("juk-sektor").value,
        pic: $("juk-pic").value,
        telepon: $("juk-hp").value,
        nominal: parseInt($("juk-nominal").value, 10)
      };

      try {
        await Data.createJuk(payload);
        closeModal("modal-juk");
        await refreshFromDatabase();
        showToast("Usaha berhasil disimpan ke Direktori JUK (MySQL).");
      } catch (err) {
        showToast(err.message, true);
      }
    });
  }

  /* ==================== EVENT BINDINGS ==================== */
  function bindEvents() {
    document.querySelectorAll(".nav-item").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setRoute(btn.getAttribute("data-route"));
      });
    });

    document.querySelectorAll("[data-goto]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setRoute(btn.getAttribute("data-goto"));
      });
    });

    $("btn-menu-toggle").addEventListener("click", openMobileMenu);
    $("sidebar-backdrop").addEventListener("click", closeMobileMenu);

    $("role-switcher").addEventListener("change", function (e) {
      var role = e.target.value;
      if (role === "ketua") {
        setRoute("dashboard");
        showToast("Tampilan aktif: Ketua DEKOPINDA (EIS)");
      } else if (role === "bidang") {
        setRoute("rat");
        showToast("Tampilan aktif: Pengurus Bidang (MIS)");
      } else {
        setRoute("koperasi");
        showToast("Tampilan aktif: Sekretariat / Bapak Didi (TPS)");
      }
    });

    $("btn-reset-demo").addEventListener("click", async function () {
      try {
        await Data.resetState();
        kopPage = 1;
        await refreshFromDatabase();
        showToast("Database MySQL berhasil di-reset ke 283 koperasi awal.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    ["kop-search", "rat-search", "med-search", "diklat-search", "juk-search"].forEach(function (id) {
      Guard.attachSearchSanitizer($(id));
    });

    $("kop-search").addEventListener("input", function () { kopPage = 1; renderKoperasi(); });
    $("kop-filter-jenis").addEventListener("change", function () { kopPage = 1; renderKoperasi(); });
    $("kop-filter-rat").addEventListener("change", function () { kopPage = 1; renderKoperasi(); });
    $("kop-prev-page").addEventListener("click", function () { kopPage -= 1; renderKoperasi(); });
    $("kop-next-page").addEventListener("click", function () { kopPage += 1; renderKoperasi(); });

    $("rat-search").addEventListener("input", renderRat);
    $("rat-filter-status").addEventListener("change", renderRat);

    $("med-search").addEventListener("input", renderMediasi);
    $("med-filter-jenis").addEventListener("change", renderMediasi);
    $("med-filter-status").addEventListener("change", renderMediasi);

    $("diklat-search").addEventListener("input", renderDiklat);
    $("diklat-filter-unit").addEventListener("change", renderDiklat);

    $("juk-search").addEventListener("input", renderJuk);
    $("juk-filter-sektor").addEventListener("change", renderJuk);

    $("btn-open-add-koperasi").addEventListener("click", function () {
      $("form-koperasi").reset();
      $("kop-edit-id").value = "";
      $("modal-kop-title").textContent = "Pendaftaran Koperasi Baru";
      guards.koperasi.reset();
      openModal("modal-koperasi");
    });

    $("btn-open-add-rat").addEventListener("click", function () {
      $("form-rat").reset();
      $("rat-waktu").value = "09:00";
      guards.rat.reset();
      openModal("modal-rat");
    });

    $("btn-open-add-mediasi").addEventListener("click", function () {
      $("form-mediasi").reset();
      guards.mediasi.reset();
      openModal("modal-mediasi");
    });

    $("btn-open-add-diklat").addEventListener("click", function () {
      $("form-diklat").reset();
      guards.diklat.reset();
      openModal("modal-diklat");
    });

    $("btn-open-add-juk").addEventListener("click", function () {
      $("form-juk").reset();
      guards.juk.reset();
      openModal("modal-juk");
    });

    document.querySelectorAll("[data-close-modal]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        closeModal(btn.getAttribute("data-close-modal"));
      });
    });

    document.querySelectorAll(".modal-overlay").forEach(function (overlay) {
      overlay.addEventListener("click", function (e) {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });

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

    $("rat-tbody").addEventListener("click", async function (e) {
      var btn = e.target.closest(".btn-mark-rat");
      if (!btn) return;
      try {
        await Data.completeRat(btn.getAttribute("data-id"));
        await refreshFromDatabase();
        showToast("Status RAT berhasil diperbarui ke Sudah RAT di MySQL.");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    $("mediasi-list").addEventListener("click", async function (e) {
      var btn = e.target.closest(".btn-advance-mediasi");
      if (!btn) return;
      var id = btn.getAttribute("data-id");
      var nextStatus = btn.getAttribute("data-next");
      try {
        await Data.updateMediasiStatus(id, nextStatus);
        await refreshFromDatabase();
        showToast("Status kasus #" + id + " diperbarui ke " + nextStatus + " (MySQL).");
      } catch (err) {
        showToast(err.message, true);
      }
    });

    $("diklat-list").addEventListener("click", function (e) {
      var btn = e.target.closest(".btn-open-peserta");
      if (!btn) return;
      var id = btn.getAttribute("data-id");
      $("form-peserta").reset();
      guards.peserta.reset();
      renderPesertaModal(id);
      openModal("modal-peserta");
    });
  }

  /* ==================== INIT ==================== */
  document.addEventListener("DOMContentLoaded", async function () {
    populateKoperasiSelects();
    setupForms();
    bindEvents();
    setRoute("dashboard");
    await refreshFromDatabase();
  });
})();
