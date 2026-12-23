/**
 * login.js — Logika Halaman Login Pengurus SIM-DEKOPINDA Kabupaten Bandung
 * Terisolasi penuh (window.DekopindaLogin) agar tidak mengganggu modul lain.
 * - Validasi real-time: keydown, paste, input, blur, submit
 * - Toggle tampilkan/sembunyikan password
 * - 4 tombol Isi Cepat Akun Demo resmi sesuai hasil wawancara
 * - Mendukung mode standalone (login.html) dan terintegrasi (index.html)
 */
(function (global) {
  "use strict";

  var SESSION_KEY = "sim_dekopinda_auth";

  var DEMO_ACCOUNTS = [
    {
      key: "didi",
      username: "didi",
      password: "Didi@2026",
      shortLabel: "Pak Didi",
      name: "Pak Didi",
      roleLabel: "Admin Utama — Bagian Umum",
      switcherRole: "sekretariat",
      defaultRoute: "koperasi"
    },
    {
      key: "ahmad",
      username: "ahmad",
      password: "Ahmad@2026",
      shortLabel: "Pak Ahmad",
      name: "Pak Ahmad",
      roleLabel: "Admin Pendamping",
      switcherRole: "bidang",
      defaultRoute: "rat"
    },
    {
      key: "sekretaris",
      username: "sekretaris",
      password: "Sekretaris@2026",
      shortLabel: "Sekretaris",
      name: "Drs. Asep Rusmana, M.Si.",
      roleLabel: "Sekretaris DEKOPINDA",
      switcherRole: "bidang",
      defaultRoute: "mediasi"
    },
    {
      key: "ketua",
      username: "ketua",
      password: "Ketua@2026",
      shortLabel: "Ketua",
      name: "H. Juanda, M.M.",
      roleLabel: "Ketua DEKOPINDA — EIS",
      switcherRole: "ketua",
      defaultRoute: "dashboard"
    }
  ];

  var CONTROL_KEYS = [
    "Backspace", "Delete", "Tab", "Escape", "Enter",
    "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"
  ];

  var USERNAME_CHAR_RE = /^[A-Za-z0-9._]$/;
  var USERNAME_STRIP_RE = /[^A-Za-z0-9._]/g;
  var USERNAME_FULL_RE = /^[A-Za-z0-9._]+$/;

  var UNSAFE_HTML_RE = /[<>&"']/;
  var UNSAFE_HTML_STRIP_RE = /[<>&"']/g;

  function sanitizeUsername(value) {
    return String(value == null ? "" : value).replace(USERNAME_STRIP_RE, "");
  }

  function sanitizePassword(value) {
    return String(value == null ? "" : value).replace(UNSAFE_HTML_STRIP_RE, "");
  }

  function validateUsername(rawValue) {
    var trimmed = String(rawValue == null ? "" : rawValue).trim();
    if (trimmed.length === 0) {
      return { valid: false, message: "Username wajib diisi." };
    }
    if (/\s/.test(trimmed)) {
      return { valid: false, message: "Username tidak boleh mengandung spasi." };
    }
    if (UNSAFE_HTML_RE.test(trimmed)) {
      return { valid: false, message: "Karakter berbahaya (<, >, &, \", ') tidak diizinkan." };
    }
    if (!USERNAME_FULL_RE.test(trimmed)) {
      return { valid: false, message: "Username hanya boleh berisi huruf, angka, titik (.), atau underscore (_)." };
    }
    if (trimmed.length < 3) {
      return { valid: false, message: "Username minimal terdiri dari 3 karakter." };
    }
    return { valid: true, message: "" };
  }

  function validatePassword(rawValue) {
    var value = String(rawValue == null ? "" : rawValue);
    if (value.trim().length === 0) {
      return { valid: false, message: "Password wajib diisi." };
    }
    if (UNSAFE_HTML_RE.test(value)) {
      return { valid: false, message: "Karakter berbahaya (<, >, &, \", ') tidak diizinkan pada password." };
    }
    if (value.length < 6) {
      return { valid: false, message: "Password minimal terdiri dari 6 karakter." };
    }
    return { valid: true, message: "" };
  }

  function findAccountByKey(key) {
    for (var i = 0; i < DEMO_ACCOUNTS.length; i++) {
      if (DEMO_ACCOUNTS[i].key === key) return DEMO_ACCOUNTS[i];
    }
    return null;
  }

  function authenticate(username, password) {
    var uname = String(username == null ? "" : username).trim().toLowerCase();
    var pwd = String(password == null ? "" : password);
    for (var i = 0; i < DEMO_ACCOUNTS.length; i++) {
      var acc = DEMO_ACCOUNTS[i];
      if (acc.username.toLowerCase() === uname && acc.password === pwd) {
        return {
          username: acc.username,
          name: acc.name,
          roleLabel: acc.roleLabel,
          switcherRole: acc.switcherRole,
          defaultRoute: acc.defaultRoute,
          loginAt: new Date().toISOString()
        };
      }
    }
    return null;
  }

  function getSession() {
    try {
      var raw = global.sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function saveSession(session) {
    try {
      global.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) {
      /* Abaikan jika sessionStorage tidak tersedia */
    }
  }

  function clearSession() {
    try {
      global.sessionStorage.removeItem(SESSION_KEY);
    } catch (e) {
      /* Abaikan jika sessionStorage tidak tersedia */
    }
  }

  function initDom() {
    var screen = document.getElementById("login-screen");
    if (!screen) return;

    var form = document.getElementById("form-login");
    var userInput = document.getElementById("login-username");
    var passInput = document.getElementById("login-password");
    var userErr = document.getElementById("login-username-error");
    var passErr = document.getElementById("login-password-error");
    var submitBtn = document.getElementById("btn-login-submit");
    var togglePwdBtn = document.getElementById("btn-toggle-password");
    var eyeIcon = document.getElementById("icon-password-eye");
    var alertBox = document.getElementById("login-alert");
    var demoHint = document.getElementById("login-demo-hint");
    var backLink = document.getElementById("link-back-public");
    var demoButtons = Array.prototype.slice.call(screen.querySelectorAll("[data-demo-user]"));

    var appShell = document.querySelector(".app-shell");
    var isIntegrated = Boolean(appShell);

    var EYE_OPEN_SVG =
      '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/>' +
      '<circle cx="12" cy="12" r="3"/>';
    var EYE_OFF_SVG =
      '<path d="M3 3l18 18"/>' +
      '<path d="M10.6 10.6a2.8 2.8 0 0 0 3.8 3.8"/>' +
      '<path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.1"/>' +
      '<path d="M6.6 6.6C4 8.3 2 12 2 12s3.5 7 10 7c1.6 0 3.1-.4 4.4-1.1"/>';

    function setFieldError(inputEl, errEl, message) {
      if (message) {
        inputEl.classList.add("is-invalid");
        inputEl.setAttribute("aria-invalid", "true");
        if (errEl) errEl.textContent = message;
      } else {
        inputEl.classList.remove("is-invalid");
        inputEl.removeAttribute("aria-invalid");
        if (errEl) errEl.textContent = "";
      }
    }

    function showAlert(message, isInfo) {
      if (!alertBox) return;
      if (!message) {
        alertBox.hidden = true;
        alertBox.textContent = "";
        alertBox.classList.remove("is-info");
        return;
      }
      alertBox.textContent = message;
      alertBox.classList.toggle("is-info", Boolean(isInfo));
      alertBox.hidden = false;
    }

    function clearDemoSelection() {
      demoButtons.forEach(function (btn) { btn.classList.remove("is-selected"); });
    }

    function updateSubmitState() {
      var uRes = validateUsername(userInput.value);
      var pRes = validatePassword(passInput.value);
      submitBtn.disabled = !(uRes.valid && pRes.valid);
      return uRes.valid && pRes.valid;
    }

    function validateUsernameField(showErr) {
      var res = validateUsername(userInput.value);
      if (showErr) setFieldError(userInput, userErr, res.message);
      return res.valid;
    }

    function validatePasswordField(showErr) {
      var res = validatePassword(passInput.value);
      if (showErr) setFieldError(passInput, passErr, res.message);
      return res.valid;
    }

    function renderSidebarUser(session) {
      if (!isIntegrated || !session) return;
      var footer = document.querySelector(".sidebar-footer");
      if (!footer) return;

      var existing = document.getElementById("sidebar-user-box");
      if (existing) existing.parentNode.removeChild(existing);

      var box = document.createElement("div");
      box.id = "sidebar-user-box";
      box.className = "sidebar-user-box";

      var meta = document.createElement("div");
      meta.className = "sidebar-user-meta";

      var nameEl = document.createElement("span");
      nameEl.className = "sidebar-user-name";
      nameEl.textContent = session.name;

      var roleEl = document.createElement("span");
      roleEl.className = "sidebar-user-role";
      roleEl.textContent = session.roleLabel;

      meta.appendChild(nameEl);
      meta.appendChild(roleEl);

      var logoutBtn = document.createElement("button");
      logoutBtn.type = "button";
      logoutBtn.id = "btn-logout";
      logoutBtn.className = "sidebar-logout-btn";
      logoutBtn.textContent = "Keluar";
      logoutBtn.addEventListener("click", function () {
        clearSession();
        showLoginScreen();
      });

      box.appendChild(meta);
      box.appendChild(logoutBtn);
      footer.insertBefore(box, footer.firstChild);
    }

    function applySessionToApp(session) {
      if (!isIntegrated || !session) return;
      document.body.classList.remove("login-active");
      screen.hidden = true;

      var roleSelect = document.getElementById("role-switcher");
      if (roleSelect && session.switcherRole) {
        roleSelect.value = session.switcherRole;
      }

      if (session.defaultRoute) {
        var navBtn = document.querySelector('.nav-item[data-route="' + session.defaultRoute + '"]');
        if (navBtn) navBtn.click();
      }

      renderSidebarUser(session);
    }

    function showLoginScreen() {
      document.body.classList.add("login-active");
      screen.hidden = false;
      form.reset();
      setFieldError(userInput, userErr, "");
      setFieldError(passInput, passErr, "");
      showAlert("", false);
      clearDemoSelection();
      if (demoHint) demoHint.textContent = "Pilih salah satu akun demo di atas untuk mengisi form secara otomatis.";
      if (passInput.type === "text") {
        passInput.type = "password";
        togglePwdBtn.setAttribute("aria-pressed", "false");
        togglePwdBtn.setAttribute("aria-label", "Tampilkan password");
        if (eyeIcon) eyeIcon.innerHTML = EYE_OPEN_SVG;
      }
      updateSubmitState();
      userInput.focus();
    }

    /* ==================== VALIDASI REAL-TIME USERNAME ==================== */
    userInput.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (CONTROL_KEYS.indexOf(e.key) !== -1 || e.key.length > 1) return;

      if (e.key === " ") {
        e.preventDefault();
        setFieldError(userInput, userErr, "Spasi tidak diizinkan pada username.");
        return;
      }
      if (UNSAFE_HTML_RE.test(e.key)) {
        e.preventDefault();
        setFieldError(userInput, userErr, "Karakter berbahaya (<, >, &, \", ') tidak diizinkan.");
        return;
      }
      if (!USERNAME_CHAR_RE.test(e.key)) {
        e.preventDefault();
        setFieldError(userInput, userErr, "Username hanya boleh huruf, angka, titik (.), atau underscore (_).");
      }
    });

    userInput.addEventListener("paste", function (e) {
      var clip = e.clipboardData || global.clipboardData;
      if (!clip) return;
      var pasted = clip.getData("text");
      var cleaned = sanitizeUsername(pasted);
      if (pasted !== cleaned) {
        e.preventDefault();
        var start = userInput.selectionStart || 0;
        var end = userInput.selectionEnd || 0;
        userInput.value = userInput.value.slice(0, start) + cleaned + userInput.value.slice(end);
        setFieldError(userInput, userErr, "Spasi atau karakter tidak diizinkan otomatis dihapus dari username.");
        updateSubmitState();
      }
    });

    userInput.addEventListener("input", function () {
      showAlert("", false);
      clearDemoSelection();
      var cleaned = sanitizeUsername(userInput.value);
      if (userInput.value !== cleaned) {
        userInput.value = cleaned;
        setFieldError(userInput, userErr, "Username hanya boleh huruf, angka, titik (.), atau underscore (_).");
      } else {
        validateUsernameField(true);
      }
      updateSubmitState();
    });

    userInput.addEventListener("blur", function () {
      userInput.value = userInput.value.trim();
      if (userInput.value.length > 0 || userErr.textContent) {
        validateUsernameField(true);
      }
      updateSubmitState();
    });

    /* ==================== VALIDASI REAL-TIME PASSWORD ==================== */
    passInput.addEventListener("keydown", function (e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (CONTROL_KEYS.indexOf(e.key) !== -1 || e.key.length > 1) return;

      if (UNSAFE_HTML_RE.test(e.key)) {
        e.preventDefault();
        setFieldError(passInput, passErr, "Karakter berbahaya (<, >, &, \", ') tidak diizinkan pada password.");
      }
    });

    passInput.addEventListener("paste", function (e) {
      var clip = e.clipboardData || global.clipboardData;
      if (!clip) return;
      var pasted = clip.getData("text");
      var cleaned = sanitizePassword(pasted);
      if (pasted !== cleaned) {
        e.preventDefault();
        var start = passInput.selectionStart || 0;
        var end = passInput.selectionEnd || 0;
        passInput.value = passInput.value.slice(0, start) + cleaned + passInput.value.slice(end);
        setFieldError(passInput, passErr, "Karakter berbahaya (<, >, &, \", ') otomatis dihapus dari password.");
        updateSubmitState();
      }
    });

    passInput.addEventListener("input", function () {
      showAlert("", false);
      clearDemoSelection();
      var cleaned = sanitizePassword(passInput.value);
      if (passInput.value !== cleaned) {
        passInput.value = cleaned;
        setFieldError(passInput, passErr, "Karakter berbahaya (<, >, &, \", ') tidak diizinkan pada password.");
      } else {
        validatePasswordField(true);
      }
      updateSubmitState();
    });

    passInput.addEventListener("blur", function () {
      if (passInput.value.length > 0 || passErr.textContent) {
        validatePasswordField(true);
      }
      updateSubmitState();
    });

    /* ==================== TOGGLE TAMPILKAN / SEMBUNYIKAN PASSWORD ==================== */
    togglePwdBtn.addEventListener("click", function () {
      var showing = passInput.type === "text";
      passInput.type = showing ? "password" : "text";
      togglePwdBtn.setAttribute("aria-pressed", showing ? "false" : "true");
      togglePwdBtn.setAttribute("aria-label", showing ? "Tampilkan password" : "Sembunyikan password");
      if (eyeIcon) eyeIcon.innerHTML = showing ? EYE_OPEN_SVG : EYE_OFF_SVG;
      passInput.focus();
    });

    /* ==================== ISI CEPAT AKUN DEMO ==================== */
    demoButtons.forEach(function (btn) {
      btn.addEventListener("click", function () {
        var account = findAccountByKey(btn.getAttribute("data-demo-user"));
        if (!account) return;

        userInput.value = account.username;
        passInput.value = account.password;
        setFieldError(userInput, userErr, "");
        setFieldError(passInput, passErr, "");
        showAlert("", false);
        clearDemoSelection();
        btn.classList.add("is-selected");

        if (demoHint) {
          demoHint.textContent = "Akun demo terisi: " + account.name + " (" + account.roleLabel + ")";
        }
        updateSubmitState();
        submitBtn.focus();
      });
    });

    /* ==================== SUBMIT LOGIN ==================== */
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      userInput.value = sanitizeUsername(userInput.value.trim());
      passInput.value = sanitizePassword(passInput.value);

      var uOk = validateUsernameField(true);
      var pOk = validatePasswordField(true);
      if (!uOk || !pOk) {
        updateSubmitState();
        (uOk ? passInput : userInput).focus();
        return;
      }

      var session = authenticate(userInput.value, passInput.value);
      if (!session) {
        showAlert("Username atau password tidak sesuai. Gunakan tombol akun demo di bawah untuk mencoba.", false);
        passInput.focus();
        return;
      }

      saveSession(session);
      showAlert("", false);

      if (isIntegrated) {
        applySessionToApp(session);
      } else {
        global.location.href = "index.html";
      }
    });

    /* ==================== LINK KEMBALI KE PORTAL PUBLIK ==================== */
    if (backLink) {
      backLink.addEventListener("click", function (e) {
        var href = backLink.getAttribute("href");
        if (!href || href === "#" || href.charAt(0) === "#") {
          e.preventDefault();
          showAlert("Portal Layanan Publik belum terpasang pada halaman ini. Gunakan akun demo di atas untuk masuk ke SIM-DEKOPINDA.", true);
        }
      });
    }

    /* ==================== INISIALISASI SESI ==================== */
    var activeSession = getSession();
    if (isIntegrated && activeSession && activeSession.username) {
      applySessionToApp(activeSession);
    } else if (isIntegrated) {
      document.body.classList.add("login-active");
      screen.hidden = false;
      updateSubmitState();
    } else {
      updateSubmitState();
    }
  }

  var api = {
    DEMO_ACCOUNTS: DEMO_ACCOUNTS,
    sanitizeUsername: sanitizeUsername,
    sanitizePassword: sanitizePassword,
    validateUsername: validateUsername,
    validatePassword: validatePassword,
    authenticate: authenticate,
    getSession: getSession,
    clearSession: clearSession
  };

  global.DekopindaLogin = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }

  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", initDom);
  }
})(typeof window !== "undefined" ? window : globalThis);
