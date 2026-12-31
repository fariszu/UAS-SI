/**
 * validation.js — Mesin Proteksi Form & Validasi Input Berlapis (FormGuard)
 * Digunakan bersama oleh frontend (window.FormGuard) dan backend Express (require).
 * Mode data-validate:
 *   letters  : hanya huruf, spasi, titik (.), tanda petik tunggal ('); blokir angka & simbol.
 *   orgname  : nama koperasi/organisasi; izinkan huruf, angka, spasi, . - ( ) ' ; blokir < > & ".
 *   numeric  : hanya digit 0-9 (pakai inputmode="numeric"); blokir huruf & simbol.
 *   username : hanya huruf, angka, titik (.), underscore (_); blokir spasi & < > & " '.
 *   password : wajib min 6 karakter; blokir karakter berbahaya < > & " '.
 *   text     : teks bebas; blokir karakter berbahaya < > & " ' dan rapikan spasi.
 */
(function (global) {
  "use strict";

  var CONTROL_KEYS = [
    "Backspace", "Delete", "Tab", "Escape", "Enter",
    "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
    "Home", "End"
  ];

  var LETTERS_CHAR_RE = /^[A-Za-zÀ-ÿ\s.']$/;
  var LETTERS_STRIP_RE = /[^A-Za-zÀ-ÿ\s.']/g;
  var LETTERS_FULL_RE = /^[A-Za-zÀ-ÿ\s.']+$/;

  var ORGNAME_CHAR_RE = /^[A-Za-zÀ-ÿ0-9\s.\-()']$/;
  var ORGNAME_STRIP_RE = /[^A-Za-zÀ-ÿ0-9\s.\-()']/g;
  var ORGNAME_FULL_RE = /^[A-Za-zÀ-ÿ0-9\s.\-()']+$/;
  var ORGNAME_UNSAFE_RE = /[<>&"]/;

  var NUMERIC_CHAR_RE = /^[0-9]$/;
  var NUMERIC_STRIP_RE = /[^0-9]/g;
  var NUMERIC_FULL_RE = /^[0-9]+$/;

  var USERNAME_CHAR_RE = /^[A-Za-z0-9._]$/;
  var USERNAME_STRIP_RE = /[^A-Za-z0-9._]/g;
  var USERNAME_FULL_RE = /^[A-Za-z0-9._]+$/;

  var UNSAFE_TEXT_CHARS_RE = /[<>&"']/;
  var UNSAFE_TEXT_STRIP_RE = /[<>&"']/g;

  function escapeHTML(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function collapseSpaces(value) {
    return String(value == null ? "" : value).replace(/\s{2,}/g, " ");
  }

  function sanitizeByMode(value, mode) {
    var str = String(value == null ? "" : value);
    if (mode === "letters") {
      return collapseSpaces(str.replace(LETTERS_STRIP_RE, ""));
    }
    if (mode === "orgname") {
      return collapseSpaces(str.replace(ORGNAME_STRIP_RE, ""));
    }
    if (mode === "numeric") {
      return str.replace(NUMERIC_STRIP_RE, "");
    }
    if (mode === "username") {
      return str.replace(USERNAME_STRIP_RE, "");
    }
    if (mode === "password" || mode === "text") {
      return str.replace(UNSAFE_TEXT_STRIP_RE, "");
    }
    return str;
  }

  function validateFieldValue(rawValue, rules) {
    var opts = rules || {};
    var mode = opts.mode || "";
    var required = Boolean(opts.required);
    var minLen = opts.minLen ? Number(opts.minLen) : 0;
    var maxLen = opts.maxLen ? Number(opts.maxLen) : 0;
    var minVal = opts.minVal !== undefined && opts.minVal !== null && opts.minVal !== "" ? Number(opts.minVal) : null;
    var maxVal = opts.maxVal !== undefined && opts.maxVal !== null && opts.maxVal !== "" ? Number(opts.maxVal) : null;

    var value = mode === "password"
      ? String(rawValue == null ? "" : rawValue)
      : String(rawValue == null ? "" : rawValue).trim();

    if (required && value.trim().length === 0) {
      return { valid: false, message: "Kolom ini wajib diisi dan tidak boleh kosong." };
    }
    if (value.trim().length === 0) {
      return { valid: true, message: "" };
    }

    if (mode === "letters") {
      if (!LETTERS_FULL_RE.test(value)) {
        return { valid: false, message: "Hanya huruf, spasi, titik (.), atau tanda petik tunggal (') yang diizinkan." };
      }
      if (value.replace(/[^A-Za-zÀ-ÿ]/g, "").length < 2) {
        return { valid: false, message: "Masukkan minimal 2 huruf yang valid." };
      }
    } else if (mode === "orgname") {
      if (ORGNAME_UNSAFE_RE.test(value)) {
        return { valid: false, message: "Karakter berbahaya (<, >, &, \") tidak diizinkan." };
      }
      if (!ORGNAME_FULL_RE.test(value)) {
        return { valid: false, message: "Hanya huruf, angka, spasi, titik (.), tanda hubung (-), kurung ( ), atau petik tunggal (') yang diizinkan." };
      }
      if (value.replace(/[^A-Za-zÀ-ÿ]/g, "").length < 2) {
        return { valid: false, message: "Masukkan minimal 2 huruf yang valid." };
      }
    } else if (mode === "numeric") {
      if (!NUMERIC_FULL_RE.test(value)) {
        return { valid: false, message: "Kolom ini hanya boleh berisi angka (0-9)." };
      }
    } else if (mode === "username") {
      if (/\s/.test(value)) {
        return { valid: false, message: "Username tidak boleh mengandung spasi." };
      }
      if (UNSAFE_TEXT_CHARS_RE.test(value)) {
        return { valid: false, message: "Karakter berbahaya (<, >, &, \", ') tidak diizinkan." };
      }
      if (!USERNAME_FULL_RE.test(value)) {
        return { valid: false, message: "Username hanya boleh berisi huruf, angka, titik (.), atau underscore (_)." };
      }
    } else if (mode === "password") {
      if (UNSAFE_TEXT_CHARS_RE.test(value)) {
        return { valid: false, message: "Karakter berbahaya (<, >, &, \", ') tidak diizinkan pada password." };
      }
    } else if (mode === "text") {
      if (UNSAFE_TEXT_CHARS_RE.test(value)) {
        return { valid: false, message: "Karakter <, >, &, \", atau ' tidak diizinkan demi keamanan." };
      }
    }

    if (minLen > 0 && maxLen > 0 && minLen === maxLen && value.length !== minLen) {
      return {
        valid: false,
        message: "Harus tepat " + minLen + (mode === "numeric" ? " digit angka." : " karakter.")
      };
    }
    if (minLen > 0 && value.length < minLen) {
      return {
        valid: false,
        message: "Minimal terdiri dari " + minLen + (mode === "numeric" ? " digit angka." : " karakter.")
      };
    }
    if (maxLen > 0 && value.length > maxLen) {
      return {
        valid: false,
        message: "Maksimal terdiri dari " + maxLen + (mode === "numeric" ? " digit angka." : " karakter.")
      };
    }

    if (mode === "numeric" && (minVal !== null || maxVal !== null)) {
      var num = Number(value);
      if (isNaN(num)) {
        return { valid: false, message: "Nilai angka tidak valid." };
      }
      if (minVal !== null && num < minVal) {
        return { valid: false, message: "Nilai minimal adalah " + minVal.toLocaleString("id-ID") + "." };
      }
      if (maxVal !== null && num > maxVal) {
        return { valid: false, message: "Nilai maksimal adalah " + maxVal.toLocaleString("id-ID") + "." };
      }
    }

    return { valid: true, message: "" };
  }

  function getFieldRules(el) {
    return {
      mode: el.getAttribute("data-validate") || "",
      required: el.hasAttribute("required"),
      minLen: el.getAttribute("data-minlen") || 0,
      maxLen: el.getAttribute("data-maxlen") || 0,
      minVal: el.getAttribute("data-minval") || "",
      maxVal: el.getAttribute("data-maxval") || ""
    };
  }

  function getBlockMessage(key, mode) {
    if (mode === "letters" && !LETTERS_CHAR_RE.test(key)) {
      return "Angka dan simbol tidak diizinkan pada kolom huruf.";
    }
    if (mode === "orgname" && !ORGNAME_CHAR_RE.test(key)) {
      return "Hanya huruf, angka, spasi, titik (.), tanda hubung (-), kurung ( ), atau petik tunggal (') yang diizinkan.";
    }
    if (mode === "numeric" && !NUMERIC_CHAR_RE.test(key)) {
      return "Huruf dan simbol tidak diizinkan; gunakan angka (0-9) saja.";
    }
    if (mode === "username") {
      if (key === " ") return "Spasi tidak diizinkan pada username.";
      if (UNSAFE_TEXT_CHARS_RE.test(key)) return "Karakter berbahaya (<, >, &, \", ') tidak diizinkan.";
      if (!USERNAME_CHAR_RE.test(key)) return "Username hanya boleh huruf, angka, titik (.), atau underscore (_).";
    }
    if (mode === "password" && UNSAFE_TEXT_CHARS_RE.test(key)) {
      return "Karakter berbahaya (<, >, &, \", ') tidak diizinkan pada password.";
    }
    if (mode === "text" && UNSAFE_TEXT_CHARS_RE.test(key)) {
      return "Karakter <, >, &, \", atau ' dilarang demi keamanan.";
    }
    return "";
  }

  function getPasteMessage(mode) {
    if (mode === "letters") return "Angka atau simbol pada teks yang ditempel otomatis dihapus.";
    if (mode === "orgname") return "Karakter berbahaya atau simbol tidak valid pada nama koperasi otomatis dihapus.";
    if (mode === "numeric") return "Karakter non-angka pada teks yang ditempel otomatis dihapus.";
    if (mode === "username") return "Spasi atau karakter tidak valid pada username otomatis dihapus.";
    return "Karakter berbahaya (<, >, &, \", ') pada teks yang ditempel otomatis dihapus.";
  }

  function setFieldVisualError(el, message, showError) {
    var wrap = el.closest(".form-field, .login-field");
    var errEl = wrap ? wrap.querySelector(".field-error, .login-field-error") : null;
    if (showError && message) {
      el.classList.add("is-invalid");
      el.setAttribute("aria-invalid", "true");
      if (errEl) errEl.textContent = message;
    } else {
      el.classList.remove("is-invalid");
      el.removeAttribute("aria-invalid");
      if (errEl) errEl.textContent = "";
    }
  }

  var ALLOWED_FILE_EXTS = [".pdf", ".doc", ".docx", ".png", ".jpg", ".jpeg", ".webp", ".gif"];
  var MAX_FILE_BYTES = 5 * 1024 * 1024;

  function formatFileSize(bytes) {
    var b = Number(bytes || 0);
    if (b >= 1024 * 1024) return (b / (1024 * 1024)).toFixed(2) + " MB";
    if (b >= 1024) return Math.round(b / 1024) + " KB";
    return b + " B";
  }

  function validateFileInput(el) {
    var files = el.files;
    var required = el.hasAttribute("required");
    var hasExisting = Boolean(el.getAttribute("data-existing-file"));
    if (!files || files.length === 0) {
      if (required && !hasExisting) {
        return { valid: false, message: "Wajib memilih file dokumen (PDF, Word, atau gambar)." };
      }
      return { valid: true, message: "" };
    }
    var file = files[0];
    var name = String(file.name || "");
    var dotIdx = name.lastIndexOf(".");
    var ext = dotIdx >= 0 ? name.slice(dotIdx).toLowerCase() : "";
    if (ALLOWED_FILE_EXTS.indexOf(ext) === -1) {
      return { valid: false, message: "Format file tidak didukung. Gunakan PDF, DOC, DOCX, atau gambar (PNG/JPG/WEBP)." };
    }
    if (file.size > MAX_FILE_BYTES) {
      return { valid: false, message: "Ukuran file terlalu besar (maksimal 5 MB)." };
    }
    if (file.size === 0) {
      return { valid: false, message: "File kosong dan tidak dapat diunggah." };
    }
    return { valid: true, message: "" };
  }

  function readFileAsPayload(fileInputEl) {
    return new Promise(function (resolve, reject) {
      if (!fileInputEl || !fileInputEl.files || !fileInputEl.files.length) {
        resolve(null);
        return;
      }
      var file = fileInputEl.files[0];
      var check = validateFileInput(fileInputEl);
      if (!check.valid) {
        reject(new Error(check.message));
        return;
      }
      var reader = new FileReader();
      reader.onload = function () {
        resolve({
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          data: String(reader.result || "")
        });
      };
      reader.onerror = function () {
        reject(new Error("Gagal membaca file " + file.name + "."));
      };
      reader.readAsDataURL(file);
    });
  }

  function isTrimmable(el) {
    return el.tagName !== "SELECT" && el.type !== "date" && el.type !== "time" && el.type !== "password" && el.type !== "file";
  }

  function attachFormGuard(form, onValidSubmit) {
    if (!form) return null;
    var submitBtn = form.querySelector('button[type="submit"]');

    function getControls() {
      return Array.prototype.slice.call(
        form.querySelectorAll("input:not([type='hidden']), select, textarea")
      ).filter(function (el) {
        return !el.disabled;
      });
    }

    function validateControl(el, showError) {
      var res = el.type === "file"
        ? validateFileInput(el)
        : validateFieldValue(el.value, getFieldRules(el));
      setFieldVisualError(el, res.message, showError);
      return res.valid;
    }

    function updateSubmitState() {
      var allValid = getControls().every(function (el) {
        var res = el.type === "file"
          ? validateFileInput(el)
          : validateFieldValue(el.value, getFieldRules(el));
        return res.valid;
      });
      if (submitBtn && !form.hasAttribute("data-busy")) {
        submitBtn.disabled = !allValid;
      }
      return allValid;
    }

    var boundControls = Array.prototype.slice.call(
      form.querySelectorAll("input:not([type='hidden']), select, textarea")
    );

    boundControls.forEach(function (el) {
      if (el.type === "file") {
        el.addEventListener("change", function () {
          el.dataset.touched = "1";
          validateControl(el, true);
          updateSubmitState();
        });
        return;
      }

      var mode = el.getAttribute("data-validate") || "";

      el.addEventListener("keydown", function (e) {
        if (!mode || e.ctrlKey || e.metaKey || e.altKey) return;
        if (CONTROL_KEYS.indexOf(e.key) !== -1 || e.key.length > 1) return;
        var blockedMsg = getBlockMessage(e.key, mode);
        if (blockedMsg) {
          e.preventDefault();
          el.dataset.touched = "1";
          setFieldVisualError(el, blockedMsg, true);
        }
      });

      el.addEventListener("beforeinput", function (e) {
        if (!mode || !e.data || e.inputType === "insertFromPaste") return;
        var cleaned = sanitizeByMode(e.data, mode);
        if (e.data !== cleaned) {
          e.preventDefault();
          el.dataset.touched = "1";
          setFieldVisualError(el, getBlockMessage(e.data.charAt(0), mode) || getPasteMessage(mode), true);
        }
      });

      el.addEventListener("paste", function (e) {
        if (!mode) return;
        var clip = e.clipboardData || global.clipboardData;
        if (!clip) return;
        var pasted = clip.getData("text");
        var cleaned = sanitizeByMode(pasted, mode);
        if (pasted !== cleaned) {
          e.preventDefault();
          var start = el.selectionStart || 0;
          var end = el.selectionEnd || 0;
          var nextVal = el.value.slice(0, start) + cleaned + el.value.slice(end);
          var maxLen = Number(el.getAttribute("data-maxlen") || 0);
          if (maxLen > 0 && (mode === "numeric" || mode === "username")) {
            nextVal = nextVal.slice(0, maxLen);
          }
          el.value = nextVal;
          el.dataset.touched = "1";
          setFieldVisualError(el, getPasteMessage(mode), true);
          updateSubmitState();
        }
      });

      el.addEventListener("input", function () {
        if (mode) {
          var cleaned = sanitizeByMode(el.value, mode);
          var maxLen = Number(el.getAttribute("data-maxlen") || 0);
          if (maxLen > 0 && (mode === "numeric" || mode === "username") && cleaned.length > maxLen) {
            cleaned = cleaned.slice(0, maxLen);
          }
          if (el.value !== cleaned) el.value = cleaned;
        }
        el.dataset.touched = "1";
        validateControl(el, true);
        updateSubmitState();
      });

      el.addEventListener("blur", function () {
        if (isTrimmable(el)) {
          el.value = mode === "username"
            ? el.value.trim()
            : collapseSpaces(el.value.trim());
        }
        if (el.value.length > 0 || el.dataset.touched) {
          validateControl(el, true);
        }
        updateSubmitState();
      });

      if (el.tagName === "SELECT" || el.type === "date" || el.type === "time") {
        el.addEventListener("change", function () {
          el.dataset.touched = "1";
          validateControl(el, true);
          updateSubmitState();
        });
      }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (form.hasAttribute("data-busy")) return;
      var firstInvalid = null;
      getControls().forEach(function (el) {
        if (el.type !== "file") {
          var mode = el.getAttribute("data-validate") || "";
          if (isTrimmable(el)) {
            el.value = mode === "username"
              ? el.value.trim()
              : collapseSpaces(el.value.trim());
          }
          if (mode) {
            el.value = sanitizeByMode(el.value, mode);
          }
        }
        el.dataset.touched = "1";
        if (!validateControl(el, true) && !firstInvalid) {
          firstInvalid = el;
        }
      });

      if (!updateSubmitState() || firstInvalid) {
        if (firstInvalid) firstInvalid.focus();
        return;
      }

      if (typeof onValidSubmit === "function") {
        onValidSubmit(form);
      }
    });

    function resetValidationState() {
      boundControls.forEach(function (el) {
        delete el.dataset.touched;
        setFieldVisualError(el, "", false);
      });
      updateSubmitState();
    }

    function setBusy(busy) {
      if (busy) {
        form.setAttribute("data-busy", "");
        if (submitBtn) submitBtn.disabled = true;
      } else {
        form.removeAttribute("data-busy");
        updateSubmitState();
      }
    }

    updateSubmitState();

    return {
      refresh: updateSubmitState,
      reset: resetValidationState,
      setBusy: setBusy
    };
  }

  function attachSearchSanitizer(inputEl) {
    if (!inputEl) return;
    inputEl.addEventListener("keydown", function (e) {
      if (!e.ctrlKey && !e.metaKey && e.key.length === 1 && UNSAFE_TEXT_CHARS_RE.test(e.key)) {
        e.preventDefault();
      }
    });
    inputEl.addEventListener("input", function () {
      var cleaned = sanitizeByMode(inputEl.value, "text");
      if (inputEl.value !== cleaned) inputEl.value = cleaned;
    });
  }

  var api = {
    escapeHTML: escapeHTML,
    sanitizeByMode: sanitizeByMode,
    validateFieldValue: validateFieldValue,
    validateFileInput: validateFileInput,
    readFileAsPayload: readFileAsPayload,
    formatFileSize: formatFileSize,
    attachFormGuard: attachFormGuard,
    attachSearchSanitizer: attachSearchSanitizer,
    setFieldVisualError: setFieldVisualError
  };

  global.FormGuard = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
