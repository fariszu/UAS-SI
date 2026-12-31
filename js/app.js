/**
 * app.js — 1 Pintu Login Terpadu, RBAC 4 Peran Utama (Struktur 2025–2030), Upload File & Alur Otomatis ke Ketua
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
  var localPreviewUrls = {};

  var EYE_OPEN_SVG = '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
  var EYE_OFF_SVG = '<path d="M3 3l18 18"/><path d="M10.6 10.6a2.8 2.8 0 0 0 3.8 3.8"/><path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1"/><path d="M6.6 6.6C4 8.3 2 12 2 12s3.5 7 10 7c1.6 0 3.1-.4 4.4-1.1"/>';

  var ROUTE_META = {
    dashboard: { title: "Dashboard Pimpinan", subtitle: "Ringkasan pembinaan koperasi, RAT, keuangan & kasus aktif", badge: "Pimpinan" },
    koperasi: { title: "Data & Verifikasi Koperasi", subtitle: "243 koperasi anggota terdaftar (UU No. 25/1992), antrean verifikasi & dokumen BH", badge: "Sekretariat" },
    rat: { title: "Monitoring RAT & Surat", subtitle: "Surat masuk otomatis ke Ketua → penunjukan Unsur Pimpinan → hasil LPJ lapangan", badge: "Kelembagaan" },
    mediasi: { title: "Mediasi & BPKH", subtitle: "Pengajuan otomatis ke Ketua → Mediasi Pimpinan / Eskalasi BPKH (Saefudin)", badge: "Advokasi & BPKH" },
    diklat: { title: "Diklat & Lembaga Teknis", subtitle: "LAPENKOPDA, BKWK & BKPK (Badan Komunikasi Pemuda Koperasi)", badge: "Lembaga Teknis" },
    juk: { title: "Direktori Usaha (JUK)", subtitle: "Fasilitasi kemitraan usaha antarkoperasi (non-transaksi)", badge: "Kemitraan JUK" },
    keuangan: { title: "Keuangan: Neraca, LRA & 3 Jenis Iuran", subtitle: "Neraca, LRA, verifikasi 3 jenis iuran & ekspor PDF/CSV", badge: "Keuangan" },
    "anggota-profil": { title: "Profil & Iuran Koperasi Saya", subtitle: "Pembaruan profil legalitas & unggah bukti transfer iuran koperasi", badge: "Pengurus Koperasi" },
    "anggota-rat": { title: "Undangan & Laporan RAT", subtitle: "Kirim undangan online (otomatis ke Ketua) & unggah Laporan Hasil RAT", badge: "Pengurus Koperasi" },
    "anggota-mediasi": { title: "Mediasi & Bantuan Hukum", subtitle: "Ajukan permohonan (otomatis ke Ketua) & pantau progres hingga Berita Acara", badge: "Pengurus Koperasi" },
    "anggota-diklat-juk": { title: "Diklat Anggota & Direktori JUK", subtitle: "Agenda dibuka Ketua & katalog usaha koperasi (non-transaksi)", badge: "Pengurus Koperasi" }
  };

  function $(id) { return document.getElementById(id); }

  function hasRole() {
    if (!currentUser) return false;
    for (var i = 0; i < arguments.length; i++) {
      if (currentUser.role === arguments[i]) return true;
    }
    return false;
  }

  function isKetua() { return hasRole("ketua"); }
  function isSekretariat() { return hasRole("sekretariat"); }
  function isBendahara() { return hasRole("bendahara"); }
  function isAnggota() { return hasRole("anggota"); }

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
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3800);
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

  function formatRupiah(num) { return "Rp " + Number(num || 0).toLocaleString("id-ID"); }

  function formatDateID(iso) {
    if (!iso) return "-";
    var parts = String(iso).slice(0, 10).split("-");
    if (parts.length !== 3) return iso;
    var months = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
    return parts[2] + " " + (months[parseInt(parts[1], 10) - 1] || parts[1]) + " " + parts[0];
  }

  function todayISO() { return new Date().toISOString().slice(0, 10); }
  function isImageFilename(name) { return /\.(png|jpg|jpeg|webp|gif)$/i.test(String(name || "")); }
  function isPdfFilename(name) { return /\.pdf$/i.test(String(name || "")); }

  function downloadCSV(filename, headers, rows) {
    function csvCell(v) {
      var s = String(v == null ? "" : v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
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

  function openModal(id) {
    var el = $(id);
    if (!el) return;
    el.hidden = false;
    var first = el.querySelector("input:not([type='hidden']):not([type='file']):not([disabled]), select:not([disabled]), textarea:not([disabled])");
    if (first) first.focus();
  }

  function closeModal(id) {
    var el = $(id);
    if (el) el.hidden = true;
    if (id === "modal-file-preview" && $("modal-preview-body")) {
      $("modal-preview-body").innerHTML = "";
    }
  }

  /* ==================== FILE PICKER & PRATINJAU DOKUMEN ==================== */
  function revokeLocalPreview(inputId) {
    if (localPreviewUrls[inputId]) {
      URL.revokeObjectURL(localPreviewUrls[inputId]);
      delete localPreviewUrls[inputId];
    }
  }

  function clearFilePicker(inputId, previewId) {
    var input = $(inputId);
    var preview = $(previewId);
    revokeLocalPreview(inputId);
    if (input) {
      input.value = "";
      input.removeAttribute("data-existing-file");
    }
    if (preview) {
      preview.innerHTML = "";
      preview.hidden = true;
    }
  }

  function setExistingFilePreview(inputId, previewId, fileName, fileKey) {
    var input = $(inputId);
    var preview = $(previewId);
    revokeLocalPreview(inputId);
    if (input) {
      input.value = "";
      if (fileName && fileName !== "-") input.setAttribute("data-existing-file", fileName);
      else input.removeAttribute("data-existing-file");
    }
    if (!preview) return;
    if (!fileName || fileName === "-") {
      preview.innerHTML = "";
      preview.hidden = true;
      return;
    }
    var effectiveKey = fileKey || ("demo/" + fileName);
    preview.innerHTML =
      '<div class="file-preview-meta">' +
        '<span class="file-preview-name">File tersimpan: ' + esc(fileName) + "</span>" +
        '<span class="file-preview-size">Klik Pratinjau/Unduh untuk memeriksa, atau pilih file baru untuk mengganti.</span>' +
      "</div>" +
      '<div class="file-chip-actions">' +
        '<button type="button" class="file-action-btn btn-preview-doc" data-file-name="' + esc(fileName) + '" data-file-key="' + esc(effectiveKey) + '">Pratinjau</button>' +
        '<a class="file-action-btn" href="' + esc(Data.getFileUrl(effectiveKey, true)) + '" download="' + esc(fileName) + '">Unduh</a>' +
      "</div>";
    preview.hidden = false;
  }

  function bindFilePicker(inputId, previewId, guardName) {
    var input = $(inputId);
    var preview = $(previewId);
    if (!input || !preview) return;

    input.addEventListener("change", function () {
      revokeLocalPreview(inputId);
      if (!input.files || !input.files.length) {
        if (!input.getAttribute("data-existing-file")) {
          preview.innerHTML = "";
          preview.hidden = true;
        }
        return;
      }
      var check = Guard.validateFileInput(input);
      if (!check.valid) {
        preview.innerHTML = "";
        preview.hidden = true;
        return;
      }
      var file = input.files[0];
      var blobUrl = URL.createObjectURL(file);
      localPreviewUrls[inputId] = blobUrl;

      preview.innerHTML =
        '<div class="file-preview-meta">' +
          '<span class="file-preview-name">' + esc(file.name) + "</span>" +
          '<span class="file-preview-size">' + esc(Guard.formatFileSize(file.size)) + " &bull; Siap diunggah</span>" +
        "</div>" +
        '<div class="file-chip-actions">' +
          '<button type="button" class="file-action-btn btn-preview-local" data-input-id="' + esc(inputId) + '" data-file-name="' + esc(file.name) + '">Pratinjau</button>' +
          '<a class="file-action-btn" href="' + esc(blobUrl) + '" download="' + esc(file.name) + '">Unduh</a>' +
          '<button type="button" class="file-action-btn btn-clear-file" data-input-id="' + esc(inputId) + '" data-preview-id="' + esc(previewId) + '" data-guard="' + esc(guardName || "") + '">Hapus</button>' +
        "</div>";
      preview.hidden = false;
    });
  }

  function openFilePreviewModal(fileName, viewUrl, downloadUrl) {
    $("modal-preview-title").textContent = fileName || "Pratinjau Dokumen";
    $("modal-preview-subtitle").textContent = "Lampiran digital SIM-DEKOPINDA Kabupaten Bandung";
    var dl = $("modal-preview-download");
    dl.href = downloadUrl || viewUrl || "#";
    dl.setAttribute("download", fileName || "dokumen.pdf");
    var nt = $("modal-preview-newtab");
    if (nt) nt.href = viewUrl || downloadUrl || "#";

    var body = $("modal-preview-body");
    var isDemoPdf = String(viewUrl || "").indexOf("/api/files/demo/") !== -1;
    if (isImageFilename(fileName) && !isDemoPdf) {
      body.innerHTML = '<img class="file-preview-img" src="' + esc(viewUrl) + '" alt="' + esc(fileName) + '" />';
    } else if (isPdfFilename(fileName) || isDemoPdf) {
      body.innerHTML = '<iframe class="file-preview-iframe" src="' + esc(viewUrl) + '" title="' + esc(fileName) + '"></iframe>';
    } else {
      body.innerHTML =
        '<div class="empty-state">' +
          '<p style="margin:0 0 8px;font-weight:600;color:#09090B;">' + esc(fileName) + "</p>" +
          "<p style=\"margin:0;\">Format Word/dokumen tidak dapat ditampilkan langsung di browser. Klik tombol <strong>Unduh File</strong> di bawah untuk membuka.</p>" +
        "</div>";
    }
    openModal("modal-file-preview");
  }

  function renderFileLinksInline(fileName, fileKey) {
    if (!fileName || fileName === "-") return '<span class="cell-sub">Tidak ada file</span>';
    var effectiveKey = fileKey || ("demo/" + fileName);
    var label = fileName.length > 26 ? fileName.slice(0, 24) + "…" : fileName;
    return (
      '<div class="file-link-group">' +
        '<button type="button" class="file-name-link btn-preview-doc" data-file-name="' + esc(fileName) + '" data-file-key="' + esc(effectiveKey) + '" title="Klik untuk pratinjau ' + esc(fileName) + '">' + esc(label) + "</button>" +
        '<button type="button" class="file-action-btn btn-preview-doc" data-file-name="' + esc(fileName) + '" data-file-key="' + esc(effectiveKey) + '">Pratinjau</button>' +
        '<a class="file-action-btn" href="' + esc(Data.getFileUrl(effectiveKey, true)) + '" download="' + esc(fileName) + '">Unduh</a>' +
      "</div>"
    );
  }

  function renderFileDocRow(label, fileName, fileKey) {
    if (!fileName || fileName === "-") return "";
    var effectiveKey = fileKey || ("demo/" + fileName);
    return (
      '<div class="file-doc-row">' +
        '<button type="button" class="file-name-link btn-preview-doc" data-file-name="' + esc(fileName) + '" data-file-key="' + esc(effectiveKey) + '" title="Klik untuk pratinjau ' + esc(fileName) + '">' + esc(label) + ": " + esc(fileName) + "</button>" +
        '<div class="file-chip-actions">' +
          '<button type="button" class="file-action-btn btn-preview-doc" data-file-name="' + esc(fileName) + '" data-file-key="' + esc(effectiveKey) + '">Pratinjau</button>' +
          '<a class="file-action-btn" href="' + esc(Data.getFileUrl(effectiveKey, true)) + '" download="' + esc(fileName) + '">Unduh</a>' +
        "</div>" +
      "</div>"
    );
  }

  function setFileFieldRequired(inputId, reqStarId, required) {
    var input = $(inputId);
    var star = reqStarId ? $(reqStarId) : null;
    if (input) {
      if (required) input.setAttribute("required", "required");
      else input.removeAttribute("required");
    }
    if (star) star.hidden = !required;
  }

  function updateDivisiNote(selectId, noteId) {
    var sel = $(selectId);
    var note = $(noteId);
    if (!sel || !note) return;
    var msg = Data.DIVISI_ANGGOTA_NOTES[sel.value] || "";
    note.textContent = msg;
    note.hidden = !msg;
  }

  /* ==================== SELECTS ==================== */
  function populateStaticSelects() {
    var kecHtml = ['<option value="">Pilih Kecamatan…</option>']
      .concat(Data.KECAMATAN_LIST.map(function (k) { return '<option value="' + esc(k) + '">' + esc(k) + "</option>"; }))
      .join("");
    ["pub-kecamatan", "kop-kecamatan"].forEach(function (id) {
      if ($(id)) $(id).innerHTML = kecHtml;
    });

    var jenisHtml = ['<option value="">Pilih Jenis…</option>']
      .concat(Data.JENIS_LIST.map(function (j) { return '<option value="' + esc(j) + '">' + esc(j) + "</option>"; }))
      .join("");
    ["pub-jenis", "kop-jenis", "juk-sektor"].forEach(function (id) {
      if ($(id)) $(id).innerHTML = jenisHtml;
    });

    if ($("iur-bulan")) {
      $("iur-bulan").innerHTML = Data.BULAN_LIST.map(function (b) { return '<option value="' + esc(b) + '">' + esc(b) + "</option>"; }).join("");
    }

    // Dropdown resmi RAT: 11 Unsur Pimpinan + Sekretaris (Darurat) + Seluruh Pimpinan Berhalangan
    if ($("assign-rat-pengurus")) {
      $("assign-rat-pengurus").innerHTML = ['<option value="">Pilih Unsur Pimpinan…</option>']
        .concat(Data.RAT_PENUGASAN_LIST.map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + "</option>"; }))
        .join("");
    }

    // Dropdown resmi Mediasi: 11 Unsur Pimpinan (termasuk Ketua)
    if ($("chair-med-pimpinan")) {
      $("chair-med-pimpinan").innerHTML = ['<option value="">Pilih Ketua / Unsur Pimpinan…</option>']
        .concat(Data.UNSUR_PIMPINAN_LIST.map(function (p) { return '<option value="' + esc(p) + '">' + esc(p) + "</option>"; }))
        .join("");
    }
  }

  function populateDynamicSelects() {
    var activeKops = state.koperasi.filter(function (k) { return k.statusVerifikasi !== "Tidak Aktif"; });
    var sourceList = activeKops.length ? activeKops : state.koperasi;
    var kopOptions = ['<option value="">Pilih Koperasi Binaan…</option>']
      .concat(sourceList.map(function (k) {
        return '<option value="' + esc(k.id) + '">' + esc(k.nama) + " (" + esc(k.kecamatan) + ")</option>";
      }))
      .join("");

    ["rat-koperasi-id", "med-koperasi-id", "juk-koperasi-id", "iur-koperasi-id"].forEach(function (id) {
      if ($(id)) $(id).innerHTML = kopOptions;
    });

    if ($("pes-koperasi")) {
      $("pes-koperasi").innerHTML = [
        '<option value="">Pilih Asal Koperasi / Instansi…</option>',
        '<option value="__eksternal__">Sekolah / Kampus / Instansi Eksternal</option>'
      ]
        .concat(sourceList.map(function (k) {
          return '<option value="' + esc(k.nama) + '">' + esc(k.nama) + "</option>";
        }))
        .join("");
    }
  }

  /* ==================== RBAC & NAVIGASI 4 PERAN UTAMA ==================== */
  function getDefaultRoute(role) {
    if (role === "anggota") return "anggota-profil";
    if (role === "bendahara") return "keuangan";
    if (role === "sekretariat") return "koperasi";
    return "dashboard";
  }

  function applyRoleUI() {
    if (!currentUser) return;
    $("sidebar-user-name").textContent = currentUser.namaLengkap;
    $("sidebar-user-role").textContent = currentUser.jabatan;

    var showOfficeGroups = !isAnggota();
    document.querySelectorAll(".nav-group-office").forEach(function (el) { el.hidden = !showOfficeGroups; });
    document.querySelectorAll(".nav-group-anggota").forEach(function (el) { el.hidden = !isAnggota(); });

    document.querySelectorAll(".nav-item").forEach(function (btn) {
      var roles = (btn.getAttribute("data-roles") || "").split(",");
      btn.hidden = roles.indexOf(currentUser.role) === -1;
    });

    if ($("nav-koperasi-label")) {
      $("nav-koperasi-label").textContent = isSekretariat() ? "Data & Verifikasi Koperasi" : "Data Koperasi";
    }

    $("readonly-badge").hidden = true;
    $("btn-reset-demo").hidden = !isSekretariat();

    // Sembunyikan KPI & grafik non-keuangan saat login sebagai Bendahara
    var hideForBendahara = isBendahara();
    if ($("kpi-card-pending")) $("kpi-card-pending").hidden = hideForBendahara;
    if ($("kpi-card-rat")) $("kpi-card-rat").hidden = hideForBendahara;
    if ($("kpi-card-mediasi")) $("kpi-card-mediasi").hidden = hideForBendahara;
    if ($("dashboard-charts-grid")) $("dashboard-charts-grid").hidden = hideForBendahara;

    // Tombol aksi terlarang disembunyikan per peran
    $("btn-open-add-koperasi").hidden = !isSekretariat();
    $("btn-open-add-rat").hidden = !isSekretariat();
    $("btn-open-add-mediasi").hidden = !isSekretariat();
    $("btn-open-add-diklat").hidden = !isSekretariat();
    $("btn-open-add-juk").hidden = !isSekretariat();
    $("btn-open-add-keuangan").hidden = !isBendahara();
    $("btn-open-add-iuran").hidden = !isBendahara();

    // Tombol shortcut dashboard sesuai peran (Bendahara hanya bisa ke Keuangan)
    document.querySelectorAll("[data-goto]").forEach(function (btn) {
      var target = btn.getAttribute("data-goto");
      if (isBendahara() && (target === "rat" || target === "mediasi")) {
        btn.hidden = true;
      } else {
        btn.hidden = false;
      }
    });

    var memberMode = isAnggota();
    $("rat-koperasi-wrap").hidden = memberMode;
    $("rat-sumber-wrap").hidden = memberMode;
    $("rat-koperasi-id").disabled = memberMode;
    $("rat-sumber").disabled = memberMode;

    $("med-koperasi-wrap").hidden = memberMode;
    $("med-koperasi-id").disabled = memberMode;
    $("med-sumber-wrap").hidden = memberMode;
    $("med-sumber").disabled = memberMode;

    $("juk-koperasi-wrap").hidden = memberMode;
    $("juk-koperasi-id").disabled = memberMode;
    $("juk-kemitraan-wrap").hidden = memberMode;

    $("iur-koperasi-wrap").hidden = memberMode;
    $("iur-koperasi-id").disabled = memberMode;

    $("pes-koperasi-wrap").hidden = memberMode;
    $("pes-koperasi").disabled = memberMode;
    $("pes-instansi-wrap").hidden = true;
    $("pes-instansi").disabled = true;

    $("kop-status-rat-wrap").hidden = memberMode;
    $("kop-status-rat").disabled = memberMode;
    $("kop-status-ver-wrap").hidden = memberMode;
    $("kop-status-verifikasi").disabled = memberMode;
    $("kop-sumber-wrap").hidden = memberMode;
    $("kop-sumber").disabled = memberMode;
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
    if ($("notif-dropdown")) $("notif-dropdown").hidden = true;
    if ($("btn-notif-toggle")) $("btn-notif-toggle").setAttribute("aria-expanded", "false");
    if ($("notif-badge-count")) { $("notif-badge-count").textContent = "0"; $("notif-badge-count").hidden = true; }
    [
      "nav-pending-badge", "nav-rat-badge", "nav-mediasi-badge", "nav-diklat-badge",
      "nav-keuangan-badge", "nav-juk-badge",
      "nav-anggota-iuran-badge", "nav-anggota-rat-badge", "nav-anggota-mediasi-badge"
    ].forEach(function (id) { setBadgeCount(id, 0); });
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

  function setRoute(route) {
    if (!ROUTE_META[route]) route = getDefaultRoute(currentUser ? currentUser.role : "ketua");
    if (isBendahara() && ["dashboard", "koperasi", "keuangan"].indexOf(route) === -1) {
      route = "keuangan";
    }
    currentRoute = route;

    document.querySelectorAll(".nav-item").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-route") === route);
    });
    document.querySelectorAll(".view-section").forEach(function (sec) {
      sec.classList.toggle("is-active", sec.id === "view-" + route);
    });

    var meta = ROUTE_META[route];
    var title = meta.title;
    if (route === "koperasi" && isSekretariat()) title = "Data & Verifikasi Koperasi";
    if (route === "koperasi" && !isSekretariat()) title = "Data Koperasi";
    $("page-title").textContent = title;
    $("page-subtitle").textContent = meta.subtitle;
    $("topbar-unit-badge").textContent = currentUser ? currentUser.jabatan : meta.badge;

    $("sidebar").classList.remove("is-open");
    $("sidebar-backdrop").classList.remove("is-open");

    renderCurrentView();
  }

  /* ==================== BADGE HELPERS ==================== */
  function kopStatusBadge(status) {
    if (status === "Tidak Aktif") return '<span class="status-badge status-danger">Tidak Aktif</span>';
    if (status === "Menunggu Verifikasi") return '<span class="status-badge status-warning">Menunggu Verifikasi</span>';
    if (status === "Ditolak") return '<span class="status-badge status-neutral">Ditolak</span>';
    return '<span class="status-badge status-success">Aktif</span>';
  }

  function ratStatusBadge(status) {
    var cls = status === "Sudah RAT" || status === "Selesai Hadir" ? "status-success"
      : (status === "Menunggu Penugasan Ketua" || status === "Terjadwal" ? "status-warning"
      : (status === "Ditugaskan" ? "status-info"
      : (status === "Berhalangan - Menunggu Laporan" ? "status-danger" : "status-neutral")));
    return '<span class="status-badge ' + cls + '">' + esc(status) + "</span>";
  }

  function lpjBadge(hasilLpj) {
    if (!hasilLpj) return "";
    var cls = hasilLpj === "LPJ Diterima" ? "status-success"
      : (hasilLpj === "LPJ Diterima dengan Catatan" ? "status-warning" : "status-danger");
    return '<span class="status-badge ' + cls + '" style="margin-top:4px;display:inline-block;">' + esc(hasilLpj) + "</span>";
  }

  function sumberBadge(sumber) {
    var cls = sumber === "Web Online" ? "status-info" : (sumber === "WhatsApp" ? "status-success" : "status-neutral");
    return '<span class="status-badge ' + cls + '">' + esc(sumber) + "</span>";
  }

  function mediasiStageBadge(status) {
    var map = {
      "Menunggu Keputusan Ketua": "status-warning",
      "Mediasi Pimpinan": "status-info",
      "Eskalasi BPKH": "status-danger",
      "Diproses BPKH": "status-info",
      "Selesai": "status-success"
    };
    return '<span class="status-badge ' + (map[status] || "status-neutral") + '">' + esc(status) + "</span>";
  }

  function diklatApprovalBadge(status) {
    if (status === "Disetujui / Dibuka") return '<span class="status-badge status-success">Disetujui / Dibuka</span>';
    if (status === "Perlu Revisi") return '<span class="status-badge status-danger">Perlu Revisi</span>';
    return '<span class="status-badge status-warning">Menunggu Persetujuan Ketua</span>';
  }

  function iuranStatusBadge(status) {
    if (status === "Menunggu Verifikasi") return '<span class="status-badge status-warning">Menunggu Verifikasi</span>';
    if (status === "Ditolak") return '<span class="status-badge status-danger">Ditolak</span>';
    return '<span class="status-badge status-success">Terverifikasi</span>';
  }

  function jukStatusBadge(status) {
    if (status === "Menunggu Tinjauan") return '<span class="status-badge status-warning">Menunggu Tinjauan</span>';
    if (status === "Ditolak") return '<span class="status-badge status-danger">Ditolak</span>';
    return '<span class="status-badge status-success">Dipublikasikan</span>';
  }

  function pesertaStatusBadge(status) {
    if (status === "Lulus") return '<span class="status-badge status-success">Lulus</span>';
    if (status === "Hadir") return '<span class="status-badge status-info">Hadir</span>';
    return '<span class="status-badge status-warning">Terdaftar</span>';
  }

  /* ==================== CARD BUILDERS ==================== */
  function buildMediasiCardHtml(c, allowActions) {
    var stepIdx = 0;
    if (c.status === "Selesai") stepIdx = 3;
    else if (c.status === "Eskalasi BPKH" || c.status === "Diproses BPKH") stepIdx = 2;
    else if (c.status === "Mediasi Pimpinan") stepIdx = 1;
    var labels = ["1. Menunggu Ketua", "2. Mediasi Pimpinan", "3. BPKH (Eskalasi)", "4. Selesai"];
    var stepper = labels.map(function (label, i) {
      return '<span class="step-pill' + (i <= stepIdx ? " is-done" : "") + '">' + esc(label) + "</span>";
    }).join("");

    var filesBlock =
      renderFileDocRow("Berkas Pengajuan", c.filePengajuan, c.filePengajuanUrl) +
      renderFileDocRow("Berita Acara Hasil", c.fileHasil, c.fileHasilUrl);

    var arahanBlock = c.arahanKetua
      ? '<div class="disposisi-note"><strong>Keputusan Ketua (' + esc(c.arahanKetuaOleh || "Ketua") + "):</strong>" + esc(c.arahanKetua) + "</div>"
      : "";
    var eskBlock = c.alasanEskalasi
      ? '<div class="disposisi-note"><strong>Alasan Eskalasi BPKH:</strong>' + esc(c.alasanEskalasi) + "</div>"
      : "";
    var progBlock = c.catatanProgres
      ? '<div class="progres-note"><strong>Catatan Progres:</strong> ' + esc(c.catatanProgres) + "</div>"
      : "";

    var actionsHtml = "";
    if (allowActions) {
      if (isKetua() && (c.status === "Menunggu Keputusan Ketua" || c.status === "Mediasi Pimpinan")) {
        actionsHtml = '<button type="button" class="btn-primary btn-open-chair-med" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-status="' + esc(c.status) + '">' +
          (c.status === "Menunggu Keputusan Ketua" ? "Putuskan / Tunjuk Petugas" : "Eskalasi / Ubah Keputusan") +
        "</button>";
      } else if (isSekretariat() && c.status === "Mediasi Pimpinan") {
        actionsHtml =
          '<div class="action-group">' +
            '<button type="button" class="btn-secondary-sm btn-open-sek-med" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-next="Mediasi Pimpinan">Catat Progres</button>' +
            '<button type="button" class="btn-primary btn-open-sek-med" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-next="Selesai">Upload BA &amp; Selesai</button>' +
          "</div>";
      } else if (isSekretariat() && c.status === "Eskalasi BPKH") {
        actionsHtml =
          '<div class="action-group">' +
            '<button type="button" class="btn-primary btn-open-sek-med" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-next="Diproses BPKH">Mulai Proses BPKH</button>' +
            '<button type="button" class="btn-secondary-sm btn-open-sek-med" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-next="Selesai">Upload BA &amp; Selesai</button>' +
          "</div>";
      } else if (isSekretariat() && c.status === "Diproses BPKH") {
        actionsHtml =
          '<div class="action-group">' +
            '<button type="button" class="btn-secondary-sm btn-open-sek-med" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-next="Diproses BPKH">Update Progres BPKH</button>' +
            '<button type="button" class="btn-primary btn-open-sek-med" data-id="' + esc(c.id) + '" data-kop="' + esc(c.namaKoperasi) + '" data-next="Selesai">Upload BA &amp; Selesai</button>' +
          "</div>";
      } else {
        actionsHtml = '<span class="cell-sub">' + esc(c.status === "Selesai" ? "Selesai ditangani" : "Menunggu keputusan Ketua") + "</span>";
      }
    }

    return (
      '<article class="case-card">' +
        '<div class="card-top-row"><span class="ticket-code tabular-nums">#' + esc(c.id) + "</span>" + '<div class="action-group">' + sumberBadge(c.sumberBerkas || "Web Online") + mediasiStageBadge(c.status) + "</div></div>" +
        '<h3 class="case-title">' + esc(c.namaKoperasi) + "</h3>" +
        '<p class="case-desc">' + esc(c.ringkasan) + "</p>" +
        '<div class="meta-list">' +
          '<div class="meta-item"><span>Layanan</span><strong>' + esc(c.jenis) + "</strong></div>" +
          '<div class="meta-item"><span>Tanggal</span><strong>' + esc(formatDateID(c.tanggal)) + "</strong></div>" +
          '<div class="meta-item"><span>Pelapor (Pengurus)</span><strong>' + esc(c.pelapor) + " (" + esc(c.jabatanPelapor || "Pengurus") + ")</strong></div>" +
          '<div class="meta-item"><span>Penanggung Jawab</span><strong>' + esc(c.penanggungJawab) + "</strong></div>" +
        "</div>" +
        '<div class="stepper-4">' + stepper + "</div>" +
        filesBlock + arahanBlock + eskBlock + progBlock +
        '<div class="card-actions-row"><span class="cell-sub tabular-nums">Telp: ' + esc(c.telepon) + "</span>" + actionsHtml + "</div>" +
      "</article>"
    );
  }

  function buildDiklatCardHtml(d) {
    var count = d.totalTerdaftar !== undefined ? d.totalTerdaftar : (d.peserta || []).length;
    var wait = d.totalMenungguVerifikasi || 0;
    var unitLabel = d.unit === "BKPK" ? "BKPK (Pemuda Koperasi)" : d.unit;
    var labelBtn = isSekretariat()
      ? (wait > 0 ? "Kelola Peserta (" + wait + " baru)" : "Kelola Peserta")
      : (isAnggota() ? "Rekomendasikan Peserta" : "Lihat Peserta");
    var materiRow = renderFileDocRow("Materi / Proposal", d.fileMateri, d.fileMateriUrl);
    var chairNote = d.catatanKetua
      ? '<div class="progres-note"><strong>Catatan Ketua:</strong> ' + esc(d.catatanKetua) + "</div>"
      : "";
    var approveBtn = (isKetua() && d.statusPersetujuan !== "Disetujui / Dibuka")
      ? '<button type="button" class="btn-primary btn-open-approve-dik" data-id="' + esc(d.id) + '" data-judul="' + esc(d.judul) + '">Persetujuan Ketua</button>'
      : "";

    return (
      '<article class="diklat-card">' +
        '<div class="card-top-row"><span class="layer-pill layer-mis">' + esc(unitLabel) + "</span>" + diklatApprovalBadge(d.statusPersetujuan || "Disetujui / Dibuka") + "</div>" +
        '<h3 class="case-title">' + esc(d.judul) + "</h3>" +
        '<div class="meta-list">' +
          '<div class="meta-item"><span>Tanggal</span><strong class="tabular-nums">' + esc(formatDateID(d.tanggal)) + "</strong></div>" +
          '<div class="meta-item"><span>Kuota</span><strong class="tabular-nums">' + count + " / " + d.kuota + " peserta</strong></div>" +
          '<div class="meta-item"><span>Pemateri</span><strong>' + esc(d.pemateri) + "</strong></div>" +
          '<div class="meta-item"><span>Sasaran</span><strong>' + esc(d.sasaran || "Pengurus & Anggota Koperasi") + "</strong></div>" +
          '<div class="meta-item" style="grid-column:span 2;"><span>Lokasi</span><strong>' + esc(d.lokasi) + "</strong></div>" +
        "</div>" +
        materiRow + chairNote +
        '<div class="card-actions-row">' +
          '<span class="cell-sub">' + esc(d.id) + "</span>" +
          '<div class="action-group">' + approveBtn + '<button type="button" class="btn-secondary-sm btn-open-peserta" data-id="' + esc(d.id) + '">' + esc(labelBtn) + "</button></div>" +
        "</div>" +
      "</article>"
    );
  }

  function buildJukCardHtml(j, allowReview) {
    var isImg = isImageFilename(j.fileKatalog) && j.fileKatalogUrl;
    var thumbHtml = isImg
      ? '<div class="juk-thumb-wrap"><img class="juk-thumb-img" src="' + esc(Data.getFileUrl(j.fileKatalogUrl, false)) + '" alt="' + esc(j.produk) + '" /></div>'
      : "";
    var descHtml = j.deskripsi ? '<p class="case-desc">' + esc(j.deskripsi) + "</p>" : "";
    var mitraHtml = j.catatanKemitraan
      ? '<div class="progres-note"><strong>Catatan Kemitraan (Non-Transaksi):</strong> ' + esc(j.catatanKemitraan) + "</div>"
      : "";
    var fileRow = renderFileDocRow("Katalog / Foto", j.fileKatalog, j.fileKatalogUrl);

    var rightActions = jukStatusBadge(j.statusPublikasi || "Dipublikasikan");
    var canNoteMitra = isSekretariat() || (isAnggota() && j.koperasiId === currentUser.koperasiId);
    var mitraBtn = canNoteMitra
      ? '<button type="button" class="btn-secondary-sm btn-open-juk-mitra" data-id="' + esc(j.id) + '" data-produk="' + esc(j.produk) + '" data-note="' + esc(j.catatanKemitraan || "") + '">Catat Mitra</button>'
      : "";

    if (allowReview && isSekretariat() && j.statusPublikasi === "Menunggu Tinjauan") {
      rightActions =
        '<div class="action-group">' +
          '<button type="button" class="btn-primary btn-juk-status" data-id="' + esc(j.id) + '" data-status="Dipublikasikan">Publikasikan</button>' +
          '<button type="button" class="btn-danger-sm btn-juk-status" data-id="' + esc(j.id) + '" data-status="Ditolak">Tolak</button>' +
        "</div>";
    } else if (mitraBtn) {
      rightActions = '<div class="action-group">' + jukStatusBadge(j.statusPublikasi || "Dipublikasikan") + mitraBtn + "</div>";
    }

    return (
      '<article class="juk-card">' +
        thumbHtml +
        '<div class="card-top-row"><span class="status-badge status-info">' + esc(j.sektor) + '</span><span class="ticket-code">' + esc(j.id) + " • Non-Transaksi</span></div>" +
        '<h3 class="case-title">' + esc(j.produk) + "</h3>" +
        descHtml +
        '<div class="meta-list">' +
          '<div class="meta-item"><span>Koperasi Pemilik</span><strong>' + esc(j.namaKoperasi) + "</strong></div>" +
          '<div class="meta-item"><span>Kecamatan</span><strong>' + esc(j.kecamatan) + "</strong></div>" +
          '<div class="meta-item"><span>PIC Kemitraan</span><strong>' + esc(j.pic) + "</strong></div>" +
          '<div class="meta-item"><span>Estimasi Harga</span><strong class="tabular-nums">' + esc(formatRupiah(j.nominal)) + "</strong></div>" +
        "</div>" +
        fileRow + mitraHtml +
        '<div class="card-actions-row"><span class="cell-sub tabular-nums">Kontak: ' + esc(j.telepon) + "</span>" + rightActions + "</div>" +
      "</article>"
    );
  }

  /* ==================== RENDERERS ==================== */
  function getActiveKoperasiList() {
    return state.koperasi.filter(function (k) { return k.statusVerifikasi !== "Tidak Aktif"; });
  }

  function renderDashboard() {
    var activeKops = getActiveKoperasiList();
    var totalKop = activeKops.length;
    var pendingCount = state.pendingKoperasi.length;
    var sudahRat = activeKops.filter(function (k) { return k.statusRAT === "Sudah RAT"; }).length;
    var pctRat = totalKop ? ((sudahRat / totalKop) * 100).toFixed(1) : "0.0";
    var medAktif = state.mediasiCases.filter(function (c) { return c.status !== "Selesai"; }).length;
    var medMenunggu = state.mediasiCases.filter(function (c) { return c.status === "Menunggu Keputusan Ketua"; }).length;

    $("sidebar-total-koperasi").textContent = String(totalKop);
    $("kpi-total-koperasi").textContent = String(totalKop);
    $("kpi-pending-count").textContent = String(pendingCount);
    $("kpi-rat-percent").textContent = pctRat + "%";
    $("kpi-rat-sub").textContent = sudahRat + " dari " + totalKop + " koperasi aktif sudah RAT";
    $("kpi-mediasi-aktif").textContent = String(medAktif);
    $("kpi-mediasi-sub").textContent = medMenunggu + " menunggu keputusan Ketua";

    Charts.renderRatKecamatanChart($("chart-rat-kecamatan"), activeKops);
    Charts.renderMediasiDonutChart($("chart-mediasi-status"), state.mediasiCases);
    Charts.renderLraComparisonChart($("chart-dashboard-lra"), state.keuanganRecords);

    var actUl = $("dashboard-activity-list");
    if (!state.activityLogs.length) {
      actUl.innerHTML = '<li class="empty-state">Belum ada log aktivitas.</li>';
      return;
    }
    actUl.innerHTML = state.activityLogs.slice(0, 7).map(function (l) {
      return (
        '<li class="activity-item">' +
          '<div><div class="activity-title">' + esc(l.title) + '</div><div class="activity-sub">' + esc(l.sub) + " (" + esc(l.actor || "Sistem") + ")</div></div>" +
          '<div class="activity-right"><span class="activity-time tabular-nums">' + esc(l.time) + "</span></div>" +
        "</li>"
      );
    }).join("");
  }

  function renderKoperasi() {
    var activeCount = getActiveKoperasiList().length;
    $("tab-kop-aktif-count").textContent = String(state.koperasi.length);
    $("tab-kop-pending-count").textContent = String(state.pendingKoperasi.length);
    $("sidebar-total-koperasi").textContent = String(activeCount);

    $("kop-panel-aktif").hidden = kopTab !== "aktif";
    $("kop-panel-pending").hidden = kopTab !== "pending";
    document.querySelectorAll("[data-kop-tab]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-kop-tab") === kopTab);
    });

    var q = ($("kop-search").value || "").trim().toLowerCase();
    var jenis = $("kop-filter-jenis").value;
    var statusRat = $("kop-filter-rat").value;
    var statusVer = $("kop-filter-verifikasi").value;

    var filtered = state.koperasi.filter(function (k) {
      var mq = !q ||
        k.nama.toLowerCase().includes(q) ||
        (k.noAnggota || "").toLowerCase().includes(q) ||
        k.badanHukum.includes(q) ||
        (k.desaKelurahan || "").toLowerCase().includes(q) ||
        k.ketua.toLowerCase().includes(q) ||
        k.kecamatan.toLowerCase().includes(q);
      var mj = jenis === "all" || k.jenis === jenis;
      var mr = statusRat === "all" || k.statusRAT === statusRat;
      var mv = statusVer === "all" || (k.statusVerifikasi || "Aktif") === statusVer;
      return mq && mj && mr && mv;
    });

    var totalPages = Math.max(1, Math.ceil(filtered.length / kopPageSize));
    if (kopPage > totalPages) kopPage = totalPages;
    if (kopPage < 1) kopPage = 1;
    var start = (kopPage - 1) * kopPageSize;
    var slice = filtered.slice(start, start + kopPageSize);

    var tbody = $("koperasi-tbody");
    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="empty-state">Tidak ada koperasi yang sesuai filter.</td></tr>';
    } else {
      tbody.innerHTML = slice.map(function (k) {
        var ver = k.statusVerifikasi || "Aktif";
        var actionHtml = isSekretariat()
          ? '<div class="action-group">' +
              '<button type="button" class="btn-secondary-sm btn-edit-kop" data-id="' + esc(k.id) + '">Edit</button>' +
              '<button type="button" class="btn-ghost-sm btn-toggle-kop" data-id="' + esc(k.id) + '" data-next="' + (ver === "Aktif" ? "Tidak Aktif" : "Aktif") + '">' + (ver === "Aktif" ? "Nonaktifkan" : "Aktifkan") + "</button>" +
            "</div>"
          : '<span class="cell-sub">Baca Saja</span>';
        return (
          "<tr>" +
            '<td class="tabular-nums">' + esc(k.id) + "</td>" +
            '<td><div class="cell-primary">' + esc(k.nama) + '</div><div class="cell-sub tabular-nums">No. Anggota: ' + esc(k.noAnggota || k.badanHukum) + "</div>" + renderFileLinksInline(k.buktiBadanHukum, k.buktiBadanHukumUrl) + "</td>" +
            '<td><div>Ds. ' + esc(k.desaKelurahan || "-") + '</div><div class="cell-sub">Kec. ' + esc(k.kecamatan) + "</div></td>" +
            "<td>" + esc(k.jenis) + "</td>" +
            '<td><div>' + esc(k.ketua) + '</div><div class="cell-sub tabular-nums">' + esc(k.telepon) + "</div></td>" +
            '<td class="num-col tabular-nums">' + k.jumlahAnggota.toLocaleString("id-ID") + "</td>" +
            "<td>" + kopStatusBadge(ver) + "</td>" +
            "<td>" + ratStatusBadge(k.statusRAT) + "</td>" +
            '<td class="action-col">' + actionHtml + "</td>" +
          "</tr>"
        );
      }).join("");
    }

    $("kop-pagination-info").textContent = filtered.length
      ? "Menampilkan " + (start + 1) + "-" + (start + slice.length) + " dari " + filtered.length + " koperasi (" + activeCount + " aktif)"
      : "Menampilkan 0 data";
    $("kop-page-indicator").textContent = "Hal " + kopPage + " / " + totalPages;
    $("kop-prev-page").disabled = kopPage <= 1;
    $("kop-next-page").disabled = kopPage >= totalPages;

    var pBody = $("pending-tbody");
    if (!state.pendingKoperasi.length) {
      pBody.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada pendaftaran baru yang menunggu verifikasi.</td></tr>';
    } else {
      pBody.innerHTML = state.pendingKoperasi.map(function (k) {
        var verActions = isSekretariat()
          ? '<div class="action-group"><button type="button" class="btn-primary btn-verify-kop" data-id="' + esc(k.id) + '" data-action="approve">Setujui</button><button type="button" class="btn-danger-sm btn-verify-kop" data-id="' + esc(k.id) + '" data-action="reject">Tolak</button></div>'
          : '<span class="cell-sub">Baca Saja</span>';
        return (
          "<tr>" +
            '<td class="tabular-nums">' + esc(k.id) + "</td>" +
            '<td><div class="cell-primary">' + esc(k.nama) + '</div><div class="cell-sub tabular-nums">BH: ' + esc(k.badanHukum) + "</div>" + renderFileLinksInline(k.buktiBadanHukum, k.buktiBadanHukumUrl) + "</td>" +
            '<td><div>Ds. ' + esc(k.desaKelurahan || "-") + ", Kec. " + esc(k.kecamatan) + '</div><div class="cell-sub">' + esc(k.jenis) + "</div></td>" +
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
    var activeKops = getActiveKoperasiList();
    var totalKop = activeKops.length;
    var sudah = activeKops.filter(function (k) { return k.statusRAT === "Sudah RAT"; }).length;
    var terjadwal = activeKops.filter(function (k) { return k.statusRAT === "Terjadwal"; }).length;
    var belum = activeKops.filter(function (k) { return k.statusRAT === "Belum RAT"; }).length;
    var pct = totalKop ? ((sudah / totalKop) * 100).toFixed(1) : "0.0";

    $("rat-count-sudah").textContent = String(sudah);
    $("rat-count-terjadwal").textContent = String(terjadwal);
    $("rat-count-belum").textContent = String(belum);
    $("rat-count-persen").textContent = pct + "%";

    var q = ($("rat-search").value || "").trim().toLowerCase();
    var sumber = $("rat-filter-sumber").value;
    var status = $("rat-filter-status").value;

    var rows = state.ratSchedules.filter(function (r) {
      return (!q || r.nomorSurat.toLowerCase().includes(q) || (r.namaKoperasi || "").toLowerCase().includes(q) || r.pengurusHadir.toLowerCase().includes(q)) &&
        (sumber === "all" || r.sumberBerkas === sumber) &&
        (status === "all" || r.status === status);
    });

    var tbody = $("rat-tbody");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Tidak ada jadwal atau surat RAT yang sesuai filter.</td></tr>';
      return;
    }

    tbody.innerHTML = rows.map(function (r) {
      var act = "";
      if (isKetua() && (r.status === "Menunggu Penugasan Ketua" || r.status === "Ditugaskan")) {
        act = '<button type="button" class="btn-primary btn-assign-rat" data-id="' + esc(r.id) + '">' +
          (r.status === "Menunggu Penugasan Ketua" ? "Tugaskan Pimpinan" : "Ubah Penugasan") +
        "</button>";
      } else if (isSekretariat() && r.status === "Ditugaskan") {
        act = '<button type="button" class="btn-primary btn-complete-rat" data-id="' + esc(r.id) + '" data-kop="' + esc(r.namaKoperasi) + '">Catat Selesai Hadir</button>';
      } else if (isSekretariat() && r.status === "Berhalangan - Menunggu Laporan") {
        act = '<button type="button" class="btn-secondary-sm btn-upload-rat-report" data-id="' + esc(r.id) + '" data-kop="' + esc(r.namaKoperasi) + '">Input Hasil RAT (Luar Web)</button>';
      } else {
        act = '<span class="cell-sub">' + esc(r.status === "Selesai Hadir" ? "Selesai" : "Menunggu Ketua") + "</span>";
      }
      var hasilLink = r.fileHasilRat ? '<div style="margin-top:4px;">' + renderFileLinksInline(r.fileHasilRat, r.fileHasilRatUrl) + "</div>" : "";
      var noteHtml = r.catatanPembinaan ? '<div class="cell-sub">' + esc(r.catatanPembinaan) + "</div>" : "";
      return (
        "<tr>" +
          '<td class="tabular-nums"><div class="cell-primary">' + esc(r.nomorSurat) + "</div>" + renderFileLinksInline(r.fileLaporan, r.fileLaporanUrl) + hasilLink + "</td>" +
          '<td class="tabular-nums"><div>' + esc(formatDateID(r.tanggal)) + '</div><div class="cell-sub">Pukul ' + esc(r.waktu) + " WIB</div></td>" +
          '<td><div class="cell-primary">' + esc(r.namaKoperasi) + '</div><div class="cell-sub">' + esc(r.lokasi) + "</div></td>" +
          "<td>" + sumberBadge(r.sumberBerkas) + "</td>" +
          "<td><div>" + esc(r.pengurusHadir) + "</div>" + noteHtml + "</td>" +
          "<td>" + ratStatusBadge(r.status) + lpjBadge(r.hasilLpj) + "</td>" +
          '<td class="action-col">' + act + "</td>" +
        "</tr>"
      );
    }).join("");
  }

  function renderMediasi() {
    var c1 = 0, c2 = 0, c3 = 0, c4 = 0;
    state.mediasiCases.forEach(function (c) {
      if (c.status === "Selesai") c4 += 1;
      else if (c.status === "Eskalasi BPKH" || c.status === "Diproses BPKH") c3 += 1;
      else if (c.status === "Mediasi Pimpinan") c2 += 1;
      else c1 += 1;
    });
    $("med-count-1").textContent = String(c1);
    $("med-count-2").textContent = String(c2);
    $("med-count-3").textContent = String(c3);
    $("med-count-4").textContent = String(c4);

    var q = ($("med-search").value || "").trim().toLowerCase();
    var jenis = $("med-filter-jenis").value;
    var status = $("med-filter-status").value;

    var list = state.mediasiCases.filter(function (c) {
      return (!q || c.id.toLowerCase().includes(q) || (c.namaKoperasi || "").toLowerCase().includes(q) || c.pelapor.toLowerCase().includes(q)) &&
        (jenis === "all" || c.jenis === jenis) &&
        (status === "all" || c.status === status);
    });

    var container = $("mediasi-list");
    container.innerHTML = list.length
      ? list.map(function (c) { return buildMediasiCardHtml(c, true); }).join("")
      : '<div class="card empty-state" style="grid-column:1/-1;">Belum ada kasus sesuai filter.</div>';
  }

  function renderDiklat() {
    var q = ($("diklat-search").value || "").trim().toLowerCase();
    var unit = $("diklat-filter-unit").value;
    var list = state.diklatAgendas.filter(function (d) {
      return (!q || d.judul.toLowerCase().includes(q) || d.pemateri.toLowerCase().includes(q)) && (unit === "all" || d.unit === unit);
    });
    var container = $("diklat-list");
    container.innerHTML = list.length
      ? list.map(buildDiklatCardHtml).join("")
      : '<div class="card empty-state" style="grid-column:1/-1;">Belum ada agenda sesuai filter.</div>';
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

    var iuranBody = $("iuran-tbody");
    iuranBody.innerHTML = state.iuranAnggota.length
      ? state.iuranAnggota.map(function (i) {
          var st = i.status || "Terverifikasi";
          var act = (st === "Menunggu Verifikasi" && isBendahara())
            ? '<div class="action-group">' +
                '<button type="button" class="btn-primary btn-verify-iuran" data-id="' + esc(i.id) + '" data-action="approve">Verifikasi</button>' +
                '<button type="button" class="btn-danger-sm btn-verify-iuran" data-id="' + esc(i.id) + '" data-action="reject">Tolak</button>' +
              "</div>"
            : '<span class="cell-sub">' + esc(i.diverifikasiOleh || i.dicatatOleh || "-") + "</span>";
          return (
            "<tr>" +
              '<td><div class="cell-primary">' + esc(i.namaKoperasi) + '</div><div class="cell-sub">' + esc(i.catatan || "-") + "</div></td>" +
              '<td><span class="status-badge status-info">' + esc(i.jenisIuran) + "</span></td>" +
              "<td>" + esc(i.bulan) + " " + esc(i.tahun) + "</td>" +
              '<td class="tabular-nums">' + esc(formatDateID(i.tanggalBayar)) + "</td>" +
              "<td>" + renderFileLinksInline(i.buktiTransfer, i.buktiTransferUrl) + "</td>" +
              "<td>" + iuranStatusBadge(st) + "</td>" +
              '<td class="num-col tabular-nums" style="font-weight:600;">' + esc(formatRupiah(i.nominal)) + "</td>" +
              '<td class="action-col">' + act + "</td>" +
            "</tr>"
          );
        }).join("")
      : '<tr><td colspan="8" class="empty-state">Belum ada setoran iuran anggota.</td></tr>';

    Charts.renderLraComparisonChart($("chart-lra-comparison"), state.keuanganRecords);

    document.querySelectorAll("[data-keu-filter]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-keu-filter") === keuFilter);
    });

    var rows = state.keuanganRecords.filter(function (r) { return keuFilter === "Semua" || r.kelompok === keuFilter; });
    $("keuangan-tbody").innerHTML = rows.length
      ? rows.map(function (r) {
          var kelBadge = r.kelompok === "Neraca" ? "status-info" : "status-warning";
          return (
            "<tr>" +
              '<td><span class="status-badge ' + kelBadge + '">' + esc(r.kelompok) + "</span></td>" +
              "<td>" + esc(r.jenisCatatan) + "</td>" +
              '<td class="cell-primary">' + esc(r.namaItem) + "</td>" +
              '<td class="cell-sub">' + esc(r.keterangan || "-") + "</td>" +
              '<td class="tabular-nums">' + esc(formatDateID(r.tanggal)) + "</td>" +
              '<td class="num-col tabular-nums" style="font-weight:600;">' + esc(formatRupiah(r.nominal)) + "</td>" +
            "</tr>"
          );
        }).join("")
      : '<tr><td colspan="6" class="empty-state">Belum ada catatan keuangan.</td></tr>';
  }

  function renderJuk() {
    var q = ($("juk-search").value || "").trim().toLowerCase();
    var sektor = $("juk-filter-sektor").value;
    var list = state.jukListings.filter(function (j) {
      return (!q || j.produk.toLowerCase().includes(q) || j.namaKoperasi.toLowerCase().includes(q)) && (sektor === "all" || j.sektor === sektor);
    });
    $("juk-list").innerHTML = list.length
      ? list.map(function (j) { return buildJukCardHtml(j, true); }).join("")
      : '<div class="card empty-state" style="grid-column:1/-1;">Belum ada listing usaha JUK.</div>';
  }

  function renderAnggotaProfil() {
    var kop = state.koperasi[0];
    $("sidebar-total-koperasi").textContent = kop ? "1" : "0";
    if (kop) {
      $("anggota-profil-nama").textContent = kop.nama;
      var badge = $("anggota-profil-status-rat");
      badge.textContent = kop.statusRAT;
      badge.className = "status-badge " + (kop.statusRAT === "Sudah RAT" ? "status-success" : (kop.statusRAT === "Terjadwal" ? "status-warning" : "status-neutral"));

      var items = [
        ["ID Koperasi", kop.id],
        ["No. Anggota", kop.noAnggota || kop.badanHukum],
        ["Status Keanggotaan", kop.statusVerifikasi || "Aktif"],
        ["Nomor Badan Hukum", kop.badanHukum],
        ["Jenis Koperasi", kop.jenis],
        ["Ketua Koperasi", kop.ketua],
        ["Nomor Telepon", kop.telepon],
        ["Desa / Kelurahan", kop.desaKelurahan || "-"],
        ["Kecamatan", kop.kecamatan],
        ["Jumlah Anggota Aktif", kop.jumlahAnggota.toLocaleString("id-ID") + " orang"],
        ["Alamat Kantor", kop.alamat, true]
      ];
      $("anggota-profil-dl").innerHTML = items.map(function (it) {
        return '<div class="profile-item' + (it[2] ? " profile-span-2" : "") + '"><dt>' + esc(it[0]) + "</dt><dd>" + esc(it[1]) + "</dd></div>";
      }).join("") +
        '<div class="profile-item profile-span-2"><dt>Dokumen Legalitas / Badan Hukum</dt><dd>' +
          renderFileLinksInline(kop.buktiBadanHukum, kop.buktiBadanHukumUrl) +
        "</dd></div>";
    }

    $("anggota-iuran-tbody").innerHTML = state.iuranAnggota.length
      ? state.iuranAnggota.map(function (i) {
          return (
            "<tr>" +
              '<td><span class="status-badge status-info">' + esc(i.jenisIuran) + "</span></td>" +
              "<td>" + esc(i.bulan) + " " + esc(i.tahun) + "</td>" +
              '<td class="tabular-nums">' + esc(formatDateID(i.tanggalBayar)) + "</td>" +
              "<td>" + renderFileLinksInline(i.buktiTransfer, i.buktiTransferUrl) + "</td>" +
              "<td>" + iuranStatusBadge(i.status || "Terverifikasi") + "</td>" +
              '<td class="num-col tabular-nums" style="font-weight:600;">' + esc(formatRupiah(i.nominal)) + "</td>" +
            "</tr>"
          );
        }).join("")
      : '<tr><td colspan="6" class="empty-state">Belum ada catatan setoran iuran koperasi Anda.</td></tr>';
  }

  function renderAnggotaRat() {
    $("anggota-rat-tbody").innerHTML = state.ratSchedules.length
      ? state.ratSchedules.map(function (r) {
          var uploadAction = (r.status === "Berhalangan - Menunggu Laporan" || r.status === "Ditugaskan")
            ? '<div style="margin-top:6px;"><button type="button" class="btn-primary btn-upload-rat-report" data-id="' + esc(r.id) + '" data-kop="' + esc(r.namaKoperasi) + '">Upload Laporan Hasil RAT</button></div>'
            : "";
          var hasilLink = r.fileHasilRat ? '<div style="margin-top:4px;">' + renderFileLinksInline(r.fileHasilRat, r.fileHasilRatUrl) + "</div>" : "";
          return (
            "<tr>" +
              '<td class="tabular-nums"><div class="cell-primary">' + esc(r.nomorSurat) + "</div>" + renderFileLinksInline(r.fileLaporan, r.fileLaporanUrl) + hasilLink + "</td>" +
              '<td class="tabular-nums"><div>' + esc(formatDateID(r.tanggal)) + '</div><div class="cell-sub">Pukul ' + esc(r.waktu) + " WIB</div></td>" +
              "<td>" + esc(r.lokasi) + "</td>" +
              "<td><div>" + esc(r.pengurusHadir) + "</div>" + (r.catatanPembinaan ? '<div class="cell-sub">' + esc(r.catatanPembinaan) + "</div>" : "") + "</td>" +
              "<td>" + ratStatusBadge(r.status) + lpjBadge(r.hasilLpj) + uploadAction + "</td>" +
            "</tr>"
          );
        }).join("")
      : '<tr><td colspan="5" class="empty-state">Anda belum mengirimkan undangan RAT.</td></tr>';
  }

  function renderAnggotaMediasi() {
    $("anggota-mediasi-list").innerHTML = state.mediasiCases.length
      ? state.mediasiCases.map(function (c) { return buildMediasiCardHtml(c, false); }).join("")
      : '<div class="card empty-state" style="grid-column:1/-1;">Belum ada pengajuan mediasi atau bantuan hukum.</div>';
  }

  function renderAnggotaDiklatJuk() {
    $("anggota-diklat-list").innerHTML = state.diklatAgendas.length
      ? state.diklatAgendas.map(buildDiklatCardHtml).join("")
      : '<div class="empty-state">Belum ada agenda diklat yang disetujui Ketua.</div>';

    $("anggota-juk-list").innerHTML = state.jukListings.length
      ? state.jukListings.map(function (j) { return buildJukCardHtml(j, false); }).join("")
      : '<div class="empty-state">Belum ada listing di direktori JUK.</div>';
  }

  function renderPesertaModal(diklatId) {
    var agenda = state.diklatAgendas.find(function (d) { return d.id === diklatId; });
    if (!agenda) return;
    $("peserta-diklat-id").value = agenda.id;
    $("modal-peserta-title").textContent = "Peserta: " + agenda.judul;
    var totalTerdaftar = agenda.totalTerdaftar !== undefined ? agenda.totalTerdaftar : agenda.peserta.length;
    $("modal-peserta-subtitle").textContent = agenda.unit + " • " + totalTerdaftar + " / " + agenda.kuota + " peserta" + (isAnggota() ? " (peserta koperasi lain dirahasiakan)" : "");

    var canAddPeserta = isSekretariat() || (isAnggota() && agenda.statusPersetujuan === "Disetujui / Dibuka");
    $("peserta-subform-title").textContent = isSekretariat() ? "+ Tambah Peserta (Input Kantor / WA)" : "Rekomendasikan Peserta dari Koperasi Saya";

    $("peserta-tbody").innerHTML = agenda.peserta.length
      ? agenda.peserta.map(function (p, i) {
          var st = p.statusKehadiran || "Terdaftar";
          var statusCell = isSekretariat() && p.id
            ? '<select class="status-select-inline select-peserta-status" data-diklat-id="' + esc(agenda.id) + '" data-peserta-id="' + esc(p.id) + '">' +
                '<option value="Terdaftar"' + (st === "Terdaftar" ? " selected" : "") + ">Terdaftar</option>" +
                '<option value="Hadir"' + (st === "Hadir" ? " selected" : "") + ">Hadir</option>" +
                '<option value="Lulus"' + (st === "Lulus" ? " selected" : "") + ">Lulus</option>" +
              "</select>"
            : pesertaStatusBadge(st);
          return (
            "<tr>" +
              '<td class="tabular-nums">' + (i + 1) + "</td>" +
              '<td class="cell-primary">' + esc(p.nama) + "</td>" +
              '<td class="tabular-nums">' + esc(p.nik) + "</td>" +
              '<td class="tabular-nums">' + esc(p.telepon) + "</td>" +
              "<td>" + esc(p.asalKoperasi) + "</td>" +
              "<td>" + statusCell + "</td>" +
            "</tr>"
          );
        }).join("")
      : '<tr><td colspan="6" class="empty-state">' + (isAnggota() ? "Belum ada peserta dari koperasi Anda." : "Belum ada peserta terdaftar.") + "</td></tr>";

    $("form-peserta").hidden = !canAddPeserta;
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

  /* ==================== BADGE SIDEBAR & NOTIFIKASI DINAMIS 4 PERAN ==================== */
  function setBadgeCount(id, count) {
    var el = $(id);
    if (!el) return;
    el.textContent = String(count);
    el.hidden = count <= 0;
  }

  function renderSidebarBadges() {
    if (!currentUser) return;
    var rat = state.ratSchedules || [];
    var med = state.mediasiCases || [];
    var dik = state.diklatAgendas || [];
    var juk = state.jukListings || [];
    var iur = state.iuranAnggota || [];
    var pendingKop = state.pendingKoperasi || [];

    if (isKetua()) {
      setBadgeCount("nav-pending-badge", 0);
      setBadgeCount("nav-rat-badge", rat.filter(function (r) { return r.status === "Menunggu Penugasan Ketua"; }).length);
      setBadgeCount("nav-mediasi-badge", med.filter(function (c) { return c.status === "Menunggu Keputusan Ketua"; }).length);
      setBadgeCount("nav-diklat-badge", dik.filter(function (d) { return d.statusPersetujuan === "Menunggu Persetujuan Ketua"; }).length);
      setBadgeCount("nav-juk-badge", 0);
      setBadgeCount("nav-keuangan-badge", 0);
    } else if (isSekretariat()) {
      setBadgeCount("nav-pending-badge", pendingKop.length);
      setBadgeCount("nav-rat-badge", rat.filter(function (r) { return r.status === "Ditugaskan"; }).length);
      setBadgeCount("nav-mediasi-badge", med.filter(function (c) { return ["Mediasi Pimpinan", "Eskalasi BPKH", "Diproses BPKH"].indexOf(c.status) !== -1; }).length);
      setBadgeCount("nav-diklat-badge", 0);
      setBadgeCount("nav-juk-badge", juk.filter(function (j) { return j.statusPublikasi === "Menunggu Tinjauan"; }).length);
      setBadgeCount("nav-keuangan-badge", 0);
    } else if (isBendahara()) {
      setBadgeCount("nav-pending-badge", 0);
      setBadgeCount("nav-rat-badge", 0);
      setBadgeCount("nav-mediasi-badge", 0);
      setBadgeCount("nav-diklat-badge", 0);
      setBadgeCount("nav-juk-badge", 0);
      setBadgeCount("nav-keuangan-badge", iur.filter(function (i) { return i.status === "Menunggu Verifikasi"; }).length);
    } else {
      setBadgeCount("nav-pending-badge", 0);
      setBadgeCount("nav-rat-badge", 0);
      setBadgeCount("nav-mediasi-badge", 0);
      setBadgeCount("nav-diklat-badge", 0);
      setBadgeCount("nav-juk-badge", 0);
      setBadgeCount("nav-keuangan-badge", 0);
      setBadgeCount("nav-anggota-iuran-badge", iur.filter(function (i) { return i.status === "Menunggu Verifikasi"; }).length);
      setBadgeCount("nav-anggota-rat-badge", rat.filter(function (r) { return r.status === "Berhalangan - Menunggu Laporan"; }).length);
      setBadgeCount("nav-anggota-mediasi-badge", med.filter(function (c) { return c.status !== "Selesai"; }).length);
    }
  }

  function renderNotifications() {
    var badge = $("notif-badge-count");
    var summary = $("notif-summary-text");
    var listEl = $("notif-list");
    if (!badge || !listEl || !summary) return;

    var items = [];
    if (isKetua()) {
      (state.ratSchedules || []).filter(function (r) { return r.status === "Menunggu Penugasan Ketua"; }).forEach(function (r) {
        items.push({ route: "rat", badge: "Tugaskan RAT", badgeClass: "status-warning", title: "RAT: " + r.namaKoperasi, sub: formatDateID(r.tanggal) + " • Tunjuk Unsur Pimpinan" });
      });
      (state.mediasiCases || []).filter(function (c) { return c.status === "Menunggu Keputusan Ketua"; }).forEach(function (c) {
        items.push({ route: "mediasi", badge: "Keputusan", badgeClass: "status-danger", title: "#" + c.id + " " + c.namaKoperasi, sub: "Pilih Unsur Pimpinan / Eskalasi BPKH" });
      });
      (state.diklatAgendas || []).filter(function (d) { return d.statusPersetujuan === "Menunggu Persetujuan Ketua"; }).forEach(function (d) {
        items.push({ route: "diklat", badge: "Persetujuan", badgeClass: "status-warning", title: d.judul, sub: d.unit + " • Menunggu persetujuan Ketua" });
      });
    } else if (isSekretariat()) {
      (state.pendingKoperasi || []).forEach(function (pk) {
        items.push({ route: "koperasi", tab: "pending", badge: "Verifikasi", badgeClass: "status-warning", title: "Pendaftaran: " + pk.nama, sub: "Periksa dokumen SK Badan Hukum" });
      });
      (state.ratSchedules || []).filter(function (r) { return r.status === "Ditugaskan"; }).forEach(function (r) {
        items.push({ route: "rat", badge: "Ditugaskan", badgeClass: "status-info", title: "RAT: " + r.namaKoperasi, sub: "Catat hasil kehadiran Unsur Pimpinan" });
      });
      (state.mediasiCases || []).filter(function (c) { return ["Mediasi Pimpinan", "Eskalasi BPKH", "Diproses BPKH"].indexOf(c.status) !== -1; }).forEach(function (c) {
        items.push({ route: "mediasi", badge: c.status, badgeClass: c.status === "Eskalasi BPKH" ? "status-danger" : "status-info", title: "#" + c.id + " " + c.namaKoperasi, sub: "Catat progres lapangan / Berita Acara" });
      });
      (state.jukListings || []).filter(function (j) { return j.statusPublikasi === "Menunggu Tinjauan"; }).forEach(function (j) {
        items.push({ route: "juk", badge: "Tinjau JUK", badgeClass: "status-info", title: j.produk, sub: j.namaKoperasi });
      });
    } else if (isBendahara()) {
      (state.iuranAnggota || []).filter(function (i) { return i.status === "Menunggu Verifikasi"; }).forEach(function (i) {
        items.push({ route: "keuangan", badge: "Bukti Iuran", badgeClass: "status-warning", title: i.namaKoperasi + " (" + i.bulan + ")", sub: formatRupiah(i.nominal) });
      });
    } else if (isAnggota()) {
      (state.ratSchedules || []).filter(function (r) { return r.status === "Berhalangan - Menunggu Laporan"; }).forEach(function (r) {
        items.push({ route: "anggota-rat", badge: "Upload Hasil", badgeClass: "status-danger", title: "RAT " + formatDateID(r.tanggal), sub: "Pimpinan berhalangan — unggah Laporan Hasil RAT" });
      });
      (state.mediasiCases || []).filter(function (c) { return c.status !== "Selesai"; }).forEach(function (c) {
        items.push({ route: "anggota-mediasi", badge: c.status, badgeClass: "status-info", title: "#" + c.id + " (" + c.jenis + ")", sub: "Pantau perkembangan kasus" });
      });
      (state.iuranAnggota || []).filter(function (i) { return i.status === "Menunggu Verifikasi"; }).forEach(function (i) {
        items.push({ route: "anggota-profil", badge: "Menunggu Cek", badgeClass: "status-warning", title: "Iuran " + i.jenisIuran, sub: "Menunggu verifikasi Bendahara" });
      });
    }

    badge.textContent = String(items.length);
    badge.hidden = items.length === 0;
    summary.textContent = items.length + " belum selesai";

    listEl.innerHTML = items.length
      ? items.map(function (it) {
          var tabAttr = it.tab ? ' data-notif-tab="' + esc(it.tab) + '"' : "";
          return (
            "<li>" +
              '<button type="button" class="notif-item" data-notif-route="' + esc(it.route) + '"' + tabAttr + ">" +
                '<div class="notif-item-top"><span class="notif-item-title">' + esc(it.title) + '</span><span class="status-badge ' + it.badgeClass + '">' + esc(it.badge) + "</span></div>" +
                '<div class="notif-item-sub">' + esc(it.sub) + "</div>" +
              "</button>" +
            "</li>"
          );
        }).join("")
      : '<li class="notif-empty">Semua tugas pada peran Anda sudah selesai.</li>';
  }

  function renderAll() {
    if (!currentUser) return;
    if (!isAnggota()) $("sidebar-total-koperasi").textContent = String(getActiveKoperasiList().length);
    renderSidebarBadges();
    renderNotifications();
    renderCurrentView();
  }

  /* ==================== FORMS ==================== */
  function setupForms() {
    bindFilePicker("pub-bukti-bh", "pub-bukti-bh-preview", "publicRegister");
    bindFilePicker("kop-bukti-bh", "kop-bukti-bh-preview", "koperasi");
    bindFilePicker("rat-file", "rat-file-preview", "rat");
    bindFilePicker("complete-rat-file", "complete-rat-file-preview", "completeRat");
    bindFilePicker("rat-report-file", "rat-report-file-preview", "ratReport");
    bindFilePicker("med-file", "med-file-preview", "mediasi");
    bindFilePicker("sek-med-file", "sek-med-file-preview", "sekMediasi");
    bindFilePicker("dik-file", "dik-file-preview", "diklat");
    bindFilePicker("iur-file", "iur-file-preview", "iuran");
    bindFilePicker("juk-file", "juk-file-preview", "juk");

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
        var bhFile = await Guard.readFileAsPayload($("pub-bukti-bh"));
        var res = await Data.registerKoperasiPublic({
          nama: $("pub-nama").value, badanHukum: $("pub-badan-hukum").value, buktiBadanHukumFile: bhFile,
          tahunBerdiri: $("pub-tahun").value, kecamatan: $("pub-kecamatan").value, desaKelurahan: $("pub-desa").value,
          jenis: $("pub-jenis").value, ketua: $("pub-ketua").value, telepon: $("pub-telepon").value,
          jumlahAnggota: $("pub-anggota").value, alamat: $("pub-alamat").value
        });
        closeModal("modal-public-register");
        clearFilePicker("pub-bukti-bh", "pub-bukti-bh-preview");
        showLoginAlert("Pendaftaran berhasil dikirim (ID " + res.id + "). Menunggu verifikasi Sekretariat DEKOPINDA.", true);
      } catch (err) { showToast(err.message, true); } finally { guards.publicRegister.setBusy(false); }
    });

    guards.koperasi = Guard.attachFormGuard($("form-koperasi"), async function () {
      guards.koperasi.setBusy(true);
      try {
        var editId = $("kop-edit-id").value;
        var bhFile = await Guard.readFileAsPayload($("kop-bukti-bh"));
        var payload = {
          nama: $("kop-nama").value, badanHukum: $("kop-badan-hukum").value, buktiBadanHukumFile: bhFile,
          tahunBerdiri: $("kop-tahun").value, kecamatan: $("kop-kecamatan").value, desaKelurahan: $("kop-desa").value,
          jenis: $("kop-jenis").value, ketua: $("kop-ketua").value, telepon: $("kop-telepon").value,
          jumlahAnggota: $("kop-anggota").value, statusRAT: $("kop-status-rat").value,
          statusVerifikasi: $("kop-status-verifikasi").value,
          sumberDaftar: $("kop-sumber").value || "Datang ke Kantor",
          alamat: $("kop-alamat").value
        };
        if (editId) { await Data.updateKoperasi(editId, payload); showToast("Profil koperasi diperbarui."); }
        else { await Data.createKoperasi(payload); showToast("Koperasi baru ditambahkan ke master data."); }
        closeModal("modal-koperasi");
        clearFilePicker("kop-bukti-bh", "kop-bukti-bh-preview");
        await refreshFromDatabase();
      } catch (err) { showToast(err.message, true); } finally { guards.koperasi.setBusy(false); }
    });

    guards.rat = Guard.attachFormGuard($("form-rat"), async function () {
      guards.rat.setBusy(true);
      try {
        var lapFile = await Guard.readFileAsPayload($("rat-file"));
        await Data.createRat({
          koperasiId: isAnggota() ? currentUser.koperasiId : $("rat-koperasi-id").value,
          nomorSurat: $("rat-nomor-surat").value,
          sumberBerkas: isAnggota() ? "Web Online" : $("rat-sumber").value,
          fileLaporanFile: lapFile, tanggal: $("rat-tanggal").value, waktu: $("rat-waktu").value, lokasi: $("rat-lokasi").value
        });
        closeModal("modal-rat");
        clearFilePicker("rat-file", "rat-file-preview");
        await refreshFromDatabase();
        showToast("Undangan RAT tercatat & otomatis masuk ke akun Ketua.");
      } catch (err) { showToast(err.message, true); } finally { guards.rat.setBusy(false); }
    });

    guards.assignRat = Guard.attachFormGuard($("form-assign-rat"), async function () {
      guards.assignRat.setBusy(true);
      try {
        var selected = $("assign-rat-pengurus").value;
        await Data.assignRatPengurus($("assign-rat-id").value, selected, $("assign-rat-catatan").value);
        closeModal("modal-assign-rat");
        await refreshFromDatabase();
        showToast(selected === Data.RAT_BERHALANGAN_OPTION
          ? "Ditandai Seluruh Pimpinan Berhalangan — Menunggu Laporan Hasil RAT."
          : "Unsur Pimpinan berhasil ditunjuk untuk RAT.");
      } catch (err) { showToast(err.message, true); } finally { guards.assignRat.setBusy(false); }
    });

    guards.completeRat = Guard.attachFormGuard($("form-complete-rat"), async function () {
      guards.completeRat.setBusy(true);
      try {
        var f = await Guard.readFileAsPayload($("complete-rat-file"));
        await Data.completeRat(
          $("complete-rat-id").value,
          $("complete-rat-lpj").value,
          $("complete-rat-catatan").value,
          f
        );
        closeModal("modal-complete-rat");
        clearFilePicker("complete-rat-file", "complete-rat-file-preview");
        await refreshFromDatabase();
        showToast("Hasil kehadiran RAT dicatat. Kepatuhan RAT otomatis diperbarui.");
      } catch (err) { showToast(err.message, true); } finally { guards.completeRat.setBusy(false); }
    });

    guards.ratReport = Guard.attachFormGuard($("form-upload-rat-report"), async function () {
      guards.ratReport.setBusy(true);
      try {
        var f = await Guard.readFileAsPayload($("rat-report-file"));
        await Data.uploadRatReport($("rat-report-id").value, f, $("rat-report-lpj").value, $("rat-report-catatan").value);
        closeModal("modal-upload-rat-report");
        clearFilePicker("rat-report-file", "rat-report-file-preview");
        await refreshFromDatabase();
        showToast("Laporan Hasil RAT berhasil disimpan.");
      } catch (err) { showToast(err.message, true); } finally { guards.ratReport.setBusy(false); }
    });

    guards.mediasi = Guard.attachFormGuard($("form-mediasi"), async function () {
      guards.mediasi.setBusy(true);
      try {
        var medFile = await Guard.readFileAsPayload($("med-file"));
        var res = await Data.createMediasi({
          koperasiId: isAnggota() ? currentUser.koperasiId : $("med-koperasi-id").value,
          jenis: $("med-jenis").value,
          sumberBerkas: isAnggota() ? "Web Online" : $("med-sumber").value,
          pelapor: $("med-pelapor").value, jabatanPelapor: $("med-jabatan").value,
          telepon: $("med-telepon").value, ringkasan: $("med-ringkasan").value, filePengajuanFile: medFile
        });
        closeModal("modal-mediasi");
        clearFilePicker("med-file", "med-file-preview");
        await refreshFromDatabase();
        showToast("Pengajuan #" + res.id + " otomatis masuk ke akun Ketua.");
      } catch (err) { showToast(err.message, true); } finally { guards.mediasi.setBusy(false); }
    });

    guards.chairMediasi = Guard.attachFormGuard($("form-chair-mediasi"), async function () {
      guards.chairMediasi.setBusy(true);
      try {
        await Data.chairActionMediasi($("chair-med-id").value, {
          action: $("chair-med-action").value,
          penanggungJawab: $("chair-med-pimpinan").value,
          arahanKetua: $("chair-med-arahan").value
        });
        closeModal("modal-chair-mediasi");
        await refreshFromDatabase();
        showToast("Keputusan Ketua tersimpan.");
      } catch (err) { showToast(err.message, true); } finally { guards.chairMediasi.setBusy(false); }
    });

    guards.sekMediasi = Guard.attachFormGuard($("form-sek-mediasi"), async function () {
      guards.sekMediasi.setBusy(true);
      try {
        var id = $("sek-med-id").value;
        var nextStatus = $("sek-med-next-status").value;
        var hasilFile = await Guard.readFileAsPayload($("sek-med-file"));
        await Data.sekretariatMediasiProgress(id, {
          status: nextStatus,
          catatanProgres: $("sek-med-catatan").value,
          fileHasilFile: hasilFile
        });
        closeModal("modal-sek-mediasi");
        clearFilePicker("sek-med-file", "sek-med-file-preview");
        await refreshFromDatabase();
        showToast("Progres kasus #" + id + " diperbarui ke " + nextStatus + ".");
      } catch (err) { showToast(err.message, true); } finally { guards.sekMediasi.setBusy(false); }
    });

    guards.diklat = Guard.attachFormGuard($("form-diklat"), async function () {
      guards.diklat.setBusy(true);
      try {
        var materiFile = await Guard.readFileAsPayload($("dik-file"));
        await Data.createDiklat({
          judul: $("dik-judul").value,
          unit: $("dik-unit").value,
          sasaran: $("dik-sasaran").value,
          tanggal: $("dik-tanggal").value, lokasi: $("dik-lokasi").value,
          pemateri: $("dik-pemateri").value, kuota: $("dik-kuota").value, fileMateriFile: materiFile
        });
        closeModal("modal-diklat");
        clearFilePicker("dik-file", "dik-file-preview");
        await refreshFromDatabase();
        showToast("Usulan agenda otomatis masuk ke Ketua untuk persetujuan.");
      } catch (err) { showToast(err.message, true); } finally { guards.diklat.setBusy(false); }
    });

    guards.approveDiklat = Guard.attachFormGuard($("form-approve-diklat"), async function () {
      guards.approveDiklat.setBusy(true);
      try {
        await Data.approveDiklat($("approve-dik-id").value, $("approve-dik-status").value, $("approve-dik-catatan").value);
        closeModal("modal-approve-diklat");
        await refreshFromDatabase();
        showToast("Keputusan Ketua untuk agenda tersimpan.");
      } catch (err) { showToast(err.message, true); } finally { guards.approveDiklat.setBusy(false); }
    });

    guards.peserta = Guard.attachFormGuard($("form-peserta"), async function () {
      guards.peserta.setBusy(true);
      try {
        var diklatId = $("peserta-diklat-id").value;
        var selAsal = $("pes-koperasi").value;
        var asal = isAnggota()
          ? currentUser.namaKoperasi
          : (selAsal === "__eksternal__" ? $("pes-instansi").value : selAsal);
        await Data.addPeserta(diklatId, {
          nama: $("pes-nama").value, nik: $("pes-nik").value, telepon: $("pes-hp").value,
          asalKoperasi: asal
        });
        $("form-peserta").reset();
        $("pes-instansi-wrap").hidden = true;
        $("pes-instansi").disabled = true;
        $("pes-instansi").removeAttribute("required");
        guards.peserta.reset();
        await refreshFromDatabase();
        renderPesertaModal(diklatId);
        showToast("Peserta berhasil didaftarkan.");
      } catch (err) { showToast(err.message, true); } finally { guards.peserta.setBusy(false); }
    });

    guards.keuangan = Guard.attachFormGuard($("form-keuangan"), async function () {
      guards.keuangan.setBusy(true);
      try {
        await Data.createKeuangan({
          jenisCatatan: $("keu-jenis").value, namaItem: $("keu-item").value,
          keterangan: $("keu-keterangan").value || "-", nominal: $("keu-nominal").value, tanggal: $("keu-tanggal").value
        });
        closeModal("modal-keuangan");
        await refreshFromDatabase();
        showToast("Catatan keuangan disimpan oleh Bendahara.");
      } catch (err) { showToast(err.message, true); } finally { guards.keuangan.setBusy(false); }
    });

    guards.iuran = Guard.attachFormGuard($("form-iuran"), async function () {
      guards.iuran.setBusy(true);
      try {
        var buktiFile = await Guard.readFileAsPayload($("iur-file"));
        await Data.createIuran({
          koperasiId: isAnggota() ? currentUser.koperasiId : $("iur-koperasi-id").value,
          jenisIuran: $("iur-jenis").value, bulan: $("iur-bulan").value,
          tanggalBayar: $("iur-tanggal").value, nominal: $("iur-nominal").value,
          catatan: $("iur-catatan").value || "", buktiTransferFile: buktiFile
        });
        closeModal("modal-iuran");
        clearFilePicker("iur-file", "iur-file-preview");
        await refreshFromDatabase();
        showToast(isAnggota() ? "Bukti iuran dikirim ke Bendahara." : "Setoran iuran dicatat Bendahara.");
      } catch (err) { showToast(err.message, true); } finally { guards.iuran.setBusy(false); }
    });

    guards.juk = Guard.attachFormGuard($("form-juk"), async function () {
      guards.juk.setBusy(true);
      try {
        var katFile = await Guard.readFileAsPayload($("juk-file"));
        await Data.createJuk({
          koperasiId: isAnggota() ? currentUser.koperasiId : $("juk-koperasi-id").value,
          produk: $("juk-produk").value, sektor: $("juk-sektor").value,
          pic: $("juk-pic").value, telepon: $("juk-hp").value, nominal: $("juk-nominal").value,
          deskripsi: $("juk-deskripsi").value || "",
          catatanKemitraan: isAnggota() ? "" : ($("juk-kemitraan").value || ""),
          fileKatalogFile: katFile
        });
        closeModal("modal-juk");
        clearFilePicker("juk-file", "juk-file-preview");
        await refreshFromDatabase();
        showToast(isAnggota() ? "Katalog dikirim untuk ditinjau Sekretariat." : "Katalog JUK dipublikasikan (non-transaksi).");
      } catch (err) { showToast(err.message, true); } finally { guards.juk.setBusy(false); }
    });

    guards.jukKemitraan = Guard.attachFormGuard($("form-juk-kemitraan"), async function () {
      guards.jukKemitraan.setBusy(true);
      try {
        await Data.updateJukKemitraan($("juk-mitra-id").value, $("juk-mitra-catatan").value);
        closeModal("modal-juk-kemitraan");
        await refreshFromDatabase();
        showToast("Catatan hasil kemitraan (non-transaksi) tersimpan.");
      } catch (err) { showToast(err.message, true); } finally { guards.jukKemitraan.setBusy(false); }
    });
  }

  /* ==================== EVENTS ==================== */
  function openKoperasiEditModal(kop) {
    $("kop-edit-id").value = kop.id;
    $("modal-kop-title").textContent = "Edit Profil: " + kop.nama;
    $("kop-nama").value = kop.nama; $("kop-badan-hukum").value = kop.badanHukum;
    $("kop-tahun").value = kop.tahunBerdiri; $("kop-kecamatan").value = kop.kecamatan;
    $("kop-desa").value = kop.desaKelurahan || ""; $("kop-jenis").value = kop.jenis;
    $("kop-ketua").value = kop.ketua; $("kop-telepon").value = kop.telepon;
    $("kop-anggota").value = String(kop.jumlahAnggota); $("kop-status-rat").value = kop.statusRAT;
    $("kop-status-verifikasi").value = kop.statusVerifikasi || "Aktif";
    $("kop-sumber").value = Data.SUMBER_KOPERASI_LIST.indexOf(kop.sumberDaftar) !== -1 ? kop.sumberDaftar : "Papan Anggota";
    $("kop-alamat").value = kop.alamat;
    setFileFieldRequired("kop-bukti-bh", "kop-bukti-req", false);
    setExistingFilePreview("kop-bukti-bh", "kop-bukti-bh-preview", kop.buktiBadanHukum, kop.buktiBadanHukumUrl);
    guards.koperasi.reset(); guards.koperasi.refresh();
    openModal("modal-koperasi");
  }

  function bindEvents() {
    document.addEventListener("click", function (e) {
      var previewDoc = e.target.closest(".btn-preview-doc");
      if (previewDoc) {
        var name = previewDoc.getAttribute("data-file-name") || "dokumen.pdf";
        var key = previewDoc.getAttribute("data-file-key");
        if (key) openFilePreviewModal(name, Data.getFileUrl(key, false), Data.getFileUrl(key, true));
        return;
      }
      var previewLocal = e.target.closest(".btn-preview-local");
      if (previewLocal) {
        var url = localPreviewUrls[previewLocal.getAttribute("data-input-id")];
        if (url) openFilePreviewModal(previewLocal.getAttribute("data-file-name") || "dokumen", url, url);
        return;
      }
      var clearBtn = e.target.closest(".btn-clear-file");
      if (clearBtn) {
        clearFilePicker(clearBtn.getAttribute("data-input-id"), clearBtn.getAttribute("data-preview-id"));
        var gname = clearBtn.getAttribute("data-guard");
        if (gname && guards[gname]) guards[gname].refresh();
        return;
      }
      var repBtn = e.target.closest(".btn-upload-rat-report");
      if (repBtn) {
        $("form-upload-rat-report").reset();
        clearFilePicker("rat-report-file", "rat-report-file-preview");
        $("rat-report-id").value = repBtn.getAttribute("data-id");
        $("modal-rat-report-subtitle").textContent = "Koperasi: " + (repBtn.getAttribute("data-kop") || "");
        guards.ratReport.reset();
        openModal("modal-upload-rat-report");
        return;
      }
      var mitraBtn = e.target.closest(".btn-open-juk-mitra");
      if (mitraBtn) {
        $("form-juk-kemitraan").reset();
        $("juk-mitra-id").value = mitraBtn.getAttribute("data-id");
        $("modal-juk-mitra-subtitle").textContent = mitraBtn.getAttribute("data-produk") || "";
        $("juk-mitra-catatan").value = mitraBtn.getAttribute("data-note") || "";
        guards.jukKemitraan.reset(); guards.jukKemitraan.refresh();
        openModal("modal-juk-kemitraan");
      }
    });

    $("assign-rat-pengurus").addEventListener("change", function () {
      updateDivisiNote("assign-rat-pengurus", "assign-rat-divisi-note");
    });
    $("chair-med-pimpinan").addEventListener("change", function () {
      updateDivisiNote("chair-med-pimpinan", "chair-med-divisi-note");
    });

    $("chair-med-action").addEventListener("change", function () {
      var isDel = this.value === "delegate_pimpinan";
      $("chair-pimpinan-wrap").hidden = !isDel;
      $("chair-med-pimpinan").disabled = !isDel;
      if (isDel) $("chair-med-pimpinan").setAttribute("required", "required");
      else $("chair-med-pimpinan").removeAttribute("required");
      updateDivisiNote("chair-med-pimpinan", "chair-med-divisi-note");
      guards.chairMediasi.refresh();
    });

    $("pes-koperasi").addEventListener("change", function () {
      var isExt = this.value === "__eksternal__";
      $("pes-instansi-wrap").hidden = !isExt;
      $("pes-instansi").disabled = !isExt;
      if (isExt) $("pes-instansi").setAttribute("required", "required");
      else {
        $("pes-instansi").removeAttribute("required");
        $("pes-instansi").value = "";
      }
      guards.peserta.refresh();
    });

    $("btn-toggle-password").addEventListener("click", function () {
      var pass = $("login-password");
      var showing = pass.type === "text";
      pass.type = showing ? "password" : "text";
      this.setAttribute("aria-pressed", showing ? "false" : "true");
      $("icon-password-eye").innerHTML = showing ? EYE_OPEN_SVG : EYE_OFF_SVG;
      pass.focus();
    });

    document.querySelectorAll("[data-demo-key]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var acc = Data.DEMO_ACCOUNTS.find(function (a) { return a.key === btn.getAttribute("data-demo-key"); });
        if (!acc) return;
        $("login-username").value = acc.username;
        $("login-password").value = acc.password;
        showLoginAlert("", false);
        document.querySelectorAll(".login-demo-btn").forEach(function (b) { b.classList.remove("is-selected"); });
        btn.classList.add("is-selected");
        guards.login.reset(); guards.login.refresh();
        $("btn-login-submit").focus();
      });
    });

    $("btn-open-public-register").addEventListener("click", function () {
      $("form-public-register").reset();
      clearFilePicker("pub-bukti-bh", "pub-bukti-bh-preview");
      guards.publicRegister.reset();
      openModal("modal-public-register");
    });

    $("btn-logo-logout").addEventListener("click", function () { openModal("modal-confirm-logout"); });
    $("btn-confirm-logout-yes").addEventListener("click", async function () {
      closeModal("modal-confirm-logout");
      try { await Data.logout(); } catch (_e) { /* Abaikan */ }
      exitToLogin("");
    });
    $("btn-logout").addEventListener("click", async function () {
      try { await Data.logout(); } catch (_e) { /* Abaikan */ }
      exitToLogin("");
    });
    if ($("btn-topbar-logout")) $("btn-topbar-logout").addEventListener("click", function () { openModal("modal-confirm-logout"); });

    if ($("btn-notif-toggle")) {
      $("btn-notif-toggle").addEventListener("click", function (e) {
        e.stopPropagation();
        var dd = $("notif-dropdown");
        if (!dd) return;
        dd.hidden = !dd.hidden;
        this.setAttribute("aria-expanded", String(!dd.hidden));
      });
    }
    if ($("notif-list")) {
      $("notif-list").addEventListener("click", function (e) {
        var btn = e.target.closest(".notif-item");
        if (!btn) return;
        $("notif-dropdown").hidden = true;
        $("btn-notif-toggle").setAttribute("aria-expanded", "false");
        if (btn.getAttribute("data-notif-tab") && btn.getAttribute("data-notif-route") === "koperasi") {
          kopTab = btn.getAttribute("data-notif-tab");
        }
        setRoute(btn.getAttribute("data-notif-route"));
      });
    }
    document.addEventListener("click", function (e) {
      var wrap = $("notif-wrapper"), dd = $("notif-dropdown");
      if (wrap && dd && !dd.hidden && !wrap.contains(e.target)) {
        dd.hidden = true;
        if ($("btn-notif-toggle")) $("btn-notif-toggle").setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (e) {
      var dd = $("notif-dropdown");
      if (e.key === "Escape" && dd && !dd.hidden) {
        dd.hidden = true;
        if ($("btn-notif-toggle")) { $("btn-notif-toggle").setAttribute("aria-expanded", "false"); $("btn-notif-toggle").focus(); }
      }
    });

    $("btn-reset-demo").addEventListener("click", async function () {
      try { await Data.resetState(); kopPage = 1; await refreshFromDatabase(); showToast("Database MySQL di-reset ke 243 koperasi resmi & 4 akun utama."); }
      catch (err) { showToast(err.message, true); }
    });

    document.querySelectorAll(".nav-item").forEach(function (btn) {
      btn.addEventListener("click", function () { setRoute(btn.getAttribute("data-route")); });
    });
    document.querySelectorAll("[data-goto]").forEach(function (btn) {
      btn.addEventListener("click", function () { setRoute(btn.getAttribute("data-goto")); });
    });

    $("btn-menu-toggle").addEventListener("click", function () { $("sidebar").classList.add("is-open"); $("sidebar-backdrop").classList.add("is-open"); });
    $("sidebar-backdrop").addEventListener("click", function () { $("sidebar").classList.remove("is-open"); $("sidebar-backdrop").classList.remove("is-open"); });

    ["kop-search", "rat-search", "med-search", "diklat-search", "juk-search"].forEach(function (id) { Guard.attachSearchSanitizer($(id)); });

    document.querySelectorAll("[data-kop-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () { kopTab = btn.getAttribute("data-kop-tab"); renderKoperasi(); });
    });
    $("kop-search").addEventListener("input", function () { kopPage = 1; renderKoperasi(); });
    $("kop-filter-jenis").addEventListener("change", function () { kopPage = 1; renderKoperasi(); });
    $("kop-filter-rat").addEventListener("change", function () { kopPage = 1; renderKoperasi(); });
    $("kop-filter-verifikasi").addEventListener("change", function () { kopPage = 1; renderKoperasi(); });
    $("kop-prev-page").addEventListener("click", function () { kopPage -= 1; renderKoperasi(); });
    $("kop-next-page").addEventListener("click", function () { kopPage += 1; renderKoperasi(); });

    $("rat-search").addEventListener("input", renderRat);
    $("rat-filter-sumber").addEventListener("change", renderRat);
    $("rat-filter-status").addEventListener("change", renderRat);
    $("med-search").addEventListener("input", renderMediasi);
    $("med-filter-jenis").addEventListener("change", renderMediasi);
    $("med-filter-status").addEventListener("change", renderMediasi);
    $("diklat-search").addEventListener("input", renderDiklat);
    $("diklat-filter-unit").addEventListener("change", renderDiklat);
    $("juk-search").addEventListener("input", renderJuk);
    $("juk-filter-sektor").addEventListener("change", renderJuk);

    document.querySelectorAll("[data-keu-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () { keuFilter = btn.getAttribute("data-keu-filter"); renderKeuangan(); });
    });

    $("btn-open-add-koperasi").addEventListener("click", function () {
      $("form-koperasi").reset(); $("kop-edit-id").value = "";
      $("modal-kop-title").textContent = "Tambah Koperasi Baru (Input Kantor)";
      $("kop-sumber").value = "Datang ke Kantor";
      setFileFieldRequired("kop-bukti-bh", "kop-bukti-req", false);
      clearFilePicker("kop-bukti-bh", "kop-bukti-bh-preview");
      guards.koperasi.reset(); openModal("modal-koperasi");
    });
    if ($("btn-anggota-edit-profil")) {
      $("btn-anggota-edit-profil").addEventListener("click", function () {
        if (state.koperasi[0]) openKoperasiEditModal(state.koperasi[0]);
      });
    }

    function openRatModal() {
      $("form-rat").reset(); $("rat-waktu").value = "09:00"; $("rat-tanggal").value = todayISO();
      if (!isAnggota()) $("rat-sumber").value = "Surat Fisik / Kantor";
      setFileFieldRequired("rat-file", "rat-file-req", isAnggota());
      clearFilePicker("rat-file", "rat-file-preview");
      guards.rat.reset(); openModal("modal-rat");
    }
    $("btn-open-add-rat").addEventListener("click", openRatModal);
    $("btn-anggota-add-rat").addEventListener("click", openRatModal);

    function openMediasiModal() {
      $("form-mediasi").reset();
      if (!isAnggota()) $("med-sumber").value = "Surat Fisik / Kantor";
      clearFilePicker("med-file", "med-file-preview");
      guards.mediasi.reset(); openModal("modal-mediasi");
    }
    $("btn-open-add-mediasi").addEventListener("click", openMediasiModal);
    $("btn-anggota-add-mediasi").addEventListener("click", openMediasiModal);

    $("btn-open-add-diklat").addEventListener("click", function () {
      $("form-diklat").reset(); $("dik-tanggal").value = todayISO(); clearFilePicker("dik-file", "dik-file-preview");
      guards.diklat.reset(); openModal("modal-diklat");
    });
    $("btn-open-add-keuangan").addEventListener("click", function () {
      $("form-keuangan").reset(); $("keu-tanggal").value = todayISO();
      guards.keuangan.reset(); openModal("modal-keuangan");
    });
    function openIuranModal() {
      $("form-iuran").reset(); $("iur-tanggal").value = todayISO();
      setFileFieldRequired("iur-file", "iur-file-req", isAnggota());
      clearFilePicker("iur-file", "iur-file-preview");
      guards.iuran.reset(); openModal("modal-iuran");
    }
    $("btn-open-add-iuran").addEventListener("click", openIuranModal);
    if ($("btn-anggota-add-iuran")) $("btn-anggota-add-iuran").addEventListener("click", openIuranModal);

    function openJukModal() {
      $("form-juk").reset(); clearFilePicker("juk-file", "juk-file-preview");
      guards.juk.reset(); openModal("modal-juk");
    }
    $("btn-open-add-juk").addEventListener("click", openJukModal);
    $("btn-anggota-add-juk").addEventListener("click", openJukModal);

    document.querySelectorAll("[data-close-modal]").forEach(function (btn) {
      btn.addEventListener("click", function () { closeModal(btn.getAttribute("data-close-modal")); });
    });
    document.querySelectorAll(".modal-overlay").forEach(function (overlay) {
      overlay.addEventListener("click", function (e) { if (e.target === overlay) closeModal(overlay.id); });
    });

    $("btn-export-koperasi").addEventListener("click", function () {
      downloadCSV("sim-dekopinda-koperasi.csv", ["ID", "No. Anggota", "Nama Koperasi", "Status", "Badan Hukum", "Bukti BH", "Tahun", "Desa/Kelurahan", "Kecamatan", "Jenis", "Ketua", "Telepon", "Anggota", "Status RAT", "Sumber", "Alamat"],
        state.koperasi.map(function (k) { return [k.id, k.noAnggota || k.badanHukum, k.nama, k.statusVerifikasi || "Aktif", k.badanHukum, k.buktiBadanHukum, k.tahunBerdiri, k.desaKelurahan, k.kecamatan, k.jenis, k.ketua, k.telepon, k.jumlahAnggota, k.statusRAT, k.sumberDaftar, k.alamat]; }));
      showToast("Data koperasi diekspor ke CSV.");
    });
    $("btn-export-rat").addEventListener("click", function () {
      downloadCSV("sim-dekopinda-rat-surat.csv", ["ID", "Nomor Surat", "File Laporan", "Hasil RAT", "Hasil LPJ", "Koperasi", "Sumber Berkas", "Tanggal", "Waktu", "Lokasi", "Penugasan", "Status"],
        state.ratSchedules.map(function (r) { return [r.id, r.nomorSurat, r.fileLaporan, r.fileHasilRat || "-", r.hasilLpj || "-", r.namaKoperasi, r.sumberBerkas, r.tanggal, r.waktu, r.lokasi, r.pengurusHadir, r.status]; }));
      showToast("Agenda surat & RAT diekspor ke CSV.");
    });
    $("btn-export-iuran").addEventListener("click", function () {
      downloadCSV("sim-dekopinda-iuran-anggota.csv", ["ID", "Koperasi", "Jenis Iuran", "Bulan", "Tahun", "Nominal Rp", "Tanggal Bayar", "Status", "Bukti Transfer", "Catatan"],
        state.iuranAnggota.map(function (i) { return [i.id, i.namaKoperasi, i.jenisIuran, i.bulan, i.tahun, i.nominal, i.tanggalBayar, i.status || "Terverifikasi", i.buktiTransfer || "-", i.catatan || "-"]; }));
      showToast("Data iuran anggota diekspor ke CSV.");
    });
    $("btn-export-keuangan").addEventListener("click", function () {
      downloadCSV("sim-dekopinda-neraca-lra.csv", ["ID", "Kelompok", "Jenis Catatan", "Nama Item", "Keterangan", "Nominal Rp", "Tanggal", "Dicatat Oleh"],
        state.keuanganRecords.map(function (r) { return [r.id, r.kelompok, r.jenisCatatan, r.namaItem, r.keterangan, r.nominal, r.tanggal, r.dicatatOleh]; }));
      showToast("Laporan Neraca & LRA diekspor ke CSV.");
    });
    $("btn-print-keuangan").addEventListener("click", function () { window.print(); });

    $("koperasi-tbody").addEventListener("click", async function (e) {
      var editBtn = e.target.closest(".btn-edit-kop");
      if (editBtn) {
        var kop = state.koperasi.find(function (k) { return k.id === editBtn.getAttribute("data-id"); });
        if (kop) openKoperasiEditModal(kop);
        return;
      }
      var toggleBtn = e.target.closest(".btn-toggle-kop");
      if (toggleBtn) {
        try {
          await Data.toggleKoperasiStatus(toggleBtn.getAttribute("data-id"), toggleBtn.getAttribute("data-next"));
          await refreshFromDatabase();
          showToast("Status koperasi diperbarui.");
        } catch (err) { showToast(err.message, true); }
      }
    });

    $("pending-tbody").addEventListener("click", async function (e) {
      var btn = e.target.closest(".btn-verify-kop");
      if (!btn) return;
      try {
        await Data.verifyKoperasi(btn.getAttribute("data-id"), btn.getAttribute("data-action"));
        await refreshFromDatabase();
        showToast(btn.getAttribute("data-action") === "approve" ? "Koperasi disetujui." : "Pendaftaran ditolak.");
      } catch (err) { showToast(err.message, true); }
    });

    $("rat-tbody").addEventListener("click", function (e) {
      var assignBtn = e.target.closest(".btn-assign-rat");
      if (assignBtn) {
        var rat = state.ratSchedules.find(function (r) { return r.id === assignBtn.getAttribute("data-id"); });
        if (!rat) return;
        $("form-assign-rat").reset();
        $("assign-rat-id").value = rat.id;
        $("assign-rat-locked-info").textContent = formatDateID(rat.tanggal) + " pukul " + rat.waktu + " WIB — " + rat.lokasi;
        if (Data.RAT_PENUGASAN_LIST.indexOf(rat.pengurusHadir) !== -1) $("assign-rat-pengurus").value = rat.pengurusHadir;
        updateDivisiNote("assign-rat-pengurus", "assign-rat-divisi-note");
        guards.assignRat.reset(); guards.assignRat.refresh();
        openModal("modal-assign-rat");
        return;
      }
      var compBtn = e.target.closest(".btn-complete-rat");
      if (compBtn) {
        $("form-complete-rat").reset();
        clearFilePicker("complete-rat-file", "complete-rat-file-preview");
        $("complete-rat-id").value = compBtn.getAttribute("data-id");
        $("modal-complete-rat-subtitle").textContent = "Koperasi: " + (compBtn.getAttribute("data-kop") || "");
        guards.completeRat.reset();
        openModal("modal-complete-rat");
      }
    });

    $("mediasi-list").addEventListener("click", function (e) {
      var chairBtn = e.target.closest(".btn-open-chair-med");
      if (chairBtn) {
        $("form-chair-mediasi").reset();
        $("chair-med-id").value = chairBtn.getAttribute("data-id");
        $("modal-chair-med-subtitle").textContent = "#" + chairBtn.getAttribute("data-id") + " — " + chairBtn.getAttribute("data-kop");
        var isAlreadyPimp = chairBtn.getAttribute("data-status") === "Mediasi Pimpinan";
        $("chair-med-action").value = isAlreadyPimp ? "escalate_bpkh" : "delegate_pimpinan";
        var isDel = $("chair-med-action").value === "delegate_pimpinan";
        $("chair-pimpinan-wrap").hidden = !isDel;
        $("chair-med-pimpinan").disabled = !isDel;
        if (isDel) $("chair-med-pimpinan").setAttribute("required", "required");
        else $("chair-med-pimpinan").removeAttribute("required");
        updateDivisiNote("chair-med-pimpinan", "chair-med-divisi-note");
        guards.chairMediasi.reset(); guards.chairMediasi.refresh();
        openModal("modal-chair-mediasi");
        return;
      }
      var sekBtn = e.target.closest(".btn-open-sek-med");
      if (sekBtn) {
        var id = sekBtn.getAttribute("data-id");
        var nextStatus = sekBtn.getAttribute("data-next");
        $("form-sek-mediasi").reset();
        clearFilePicker("sek-med-file", "sek-med-file-preview");
        $("sek-med-id").value = id;
        $("sek-med-next-status").value = nextStatus;
        var needFile = nextStatus === "Selesai";
        setFileFieldRequired("sek-med-file", null, needFile);
        $("sek-med-file-label").textContent = needFile
          ? "Upload Berita Acara Penyelesaian (PDF/Word/Gambar) *Wajib"
          : "Lampiran Progres Lapangan (Opsional)";
        $("modal-sek-med-title").textContent = needFile
          ? "Tutup Kasus (Berita Acara PDF)"
          : (nextStatus === "Diproses BPKH" ? "Catat Proses BPKH (Saefudin)" : "Catat Progres Lapangan");
        $("modal-sek-med-subtitle").textContent = "Kasus #" + id + " — " + (sekBtn.getAttribute("data-kop") || "");
        $("btn-sek-med-submit").textContent = needFile ? "Upload BA & Selesai" : "Simpan Progres";
        guards.sekMediasi.reset();
        openModal("modal-sek-mediasi");
      }
    });

    $("iuran-tbody").addEventListener("click", async function (e) {
      var btn = e.target.closest(".btn-verify-iuran");
      if (!btn) return;
      try {
        await Data.verifyIuran(btn.getAttribute("data-id"), btn.getAttribute("data-action"), "");
        await refreshFromDatabase();
        showToast(btn.getAttribute("data-action") === "approve" ? "Bukti transfer diverifikasi Bendahara." : "Setoran iuran ditolak.");
      } catch (err) { showToast(err.message, true); }
    });

    $("juk-list").addEventListener("click", async function (e) {
      var btn = e.target.closest(".btn-juk-status");
      if (!btn) return;
      try {
        var st = btn.getAttribute("data-status");
        await Data.updateJukStatus(btn.getAttribute("data-id"), st);
        await refreshFromDatabase();
        showToast(st === "Dipublikasikan" ? "Katalog JUK dipublikasikan (non-transaksi)." : "Katalog JUK ditolak.");
      } catch (err) { showToast(err.message, true); }
    });

    $("peserta-tbody").addEventListener("change", async function (e) {
      var sel = e.target.closest(".select-peserta-status");
      if (!sel) return;
      var diklatId = sel.getAttribute("data-diklat-id");
      try {
        await Data.updatePesertaStatus(diklatId, sel.getAttribute("data-peserta-id"), sel.value);
        await refreshFromDatabase(); renderPesertaModal(diklatId);
        showToast("Status peserta diperbarui ke " + sel.value + ".");
      } catch (err) { showToast(err.message, true); }
    });

    function handleOpenPesertaOrApprove(e) {
      var appBtn = e.target.closest(".btn-open-approve-dik");
      if (appBtn) {
        $("form-approve-diklat").reset();
        $("approve-dik-id").value = appBtn.getAttribute("data-id");
        $("modal-approve-dik-subtitle").textContent = appBtn.getAttribute("data-judul");
        guards.approveDiklat.reset(); openModal("modal-approve-diklat");
        return;
      }
      var btn = e.target.closest(".btn-open-peserta");
      if (!btn) return;
      $("form-peserta").reset();
      $("pes-instansi-wrap").hidden = true;
      $("pes-instansi").disabled = true;
      $("pes-instansi").removeAttribute("required");
      guards.peserta.reset();
      renderPesertaModal(btn.getAttribute("data-id"));
      openModal("modal-peserta");
    }
    $("diklat-list").addEventListener("click", handleOpenPesertaOrApprove);
    $("anggota-diklat-list").addEventListener("click", handleOpenPesertaOrApprove);
  }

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
      } catch (_e) { Data.setToken(null); }
    }
    exitToLogin("");
  });
})();
