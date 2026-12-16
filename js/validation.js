/**
 * validation.js — Mesin Proteksi Form & Validasi Input Ketat (FormGuard)
 * Melindungi seluruh input form secara real-time (keydown, paste, input, blur, submit):
 * 1. data-validate="letters" : Blokir total angka (0-9) & simbol aneh; hanya huruf, spasi, titik, dan petik tunggal.
 * 2. data-validate="numeric" : Blokir total huruf (a-z/A-Z) & simbol; hanya digit 0-9.
 * 3. data-validate="text"    : Cegah injeksi HTML/script (<, >, &, ", '); trim spasi berlebih.
 * 4. escapeHTML()            : Sanitasi aman untuk seluruh output DOM dinamis.
 */
(function (global) {
  "use strict";

  var CONTROL_KEYS = [
    "Backspace", "Delete", "Tab", "Escape", "Enter",
    "ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown",
    "Home", "End"
  ];

  // Hanya huruf (termasuk aksen Latin), spasi, titik, dan tanda petik tunggal
  var LETTERS_CHAR_RE = /^[A-Za-zÀ-ÿ\s.']$/;
  var LETTERS_STRIP_RE = /[^A-Za-zÀ-ÿ\s.']/g;
  var LETTERS_FULL_RE = /^[A-Za-zÀ-ÿ\s.']+$/;

  // Hanya digit 0-9
  var NUMERIC_CHAR_RE = /^[0-9]$/;
  var NUMERIC_STRIP_RE = /[^0-9]/g;
  var NUMERIC_FULL_RE = /^[0-9]+$/;

  // Karakter HTML/script berbahaya yang dilarang pada input teks bebas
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

  function sanitizeByMode(value, mode) {
    var str = String(value == null ? "" : value);
    if (mode === "letters") {
      return str.replace(LETTERS_STRIP_RE, "").replace(/\s{2,}/g, " ");
    }
    if (mode === "numeric") {
      return str.replace(NUMERIC_STRIP_RE, "");
    }
    if (mode === "text") {
      return str.replace(UNSAFE_TEXT_STRIP_RE, "");
    }
    return str;
  }

  function validateFieldValue(rawValue, rules) {
    var mode = rules.mode || "";
    var required = Boolean(rules.required);
    var minLen = rules.minLen ? Number(rules.minLen) : 0;
    var maxLen = rules.maxLen ? Number(rules.maxLen) : 0;
    var minVal = rules.minVal !== undefined && rules.minVal !== "" ? Number(rules.minVal) : null;
    var maxVal = rules.maxVal !== undefined && rules.maxVal !== "" ? Number(rules.maxVal) : null;

    var trimmed = String(rawValue == null ? "" : rawValue).trim();

    if (required && trimmed.length === 0) {
      return { valid: false, message: "Kolom ini wajib diisi dan tidak boleh kosong." };
    }
    if (trimmed.length === 0) {
      return { valid: true, message: "" };
    }

    if (mode === "letters") {
      if (!LETTERS_FULL_RE.test(trimmed)) {
        return { valid: false, message: "Hanya diperbolehkan huruf, spasi, titik, atau tanda petik tunggal." };
      }
      var onlyLettersCount = trimmed.replace(/[^A-Za-zÀ-ÿ]/g, "").length;
      if (onlyLettersCount < 2) {
        return { valid: false, message: "Masukkan minimal 2 huruf yang valid." };
      }
    } else if (mode === "numeric") {
      if (!NUMERIC_FULL_RE.test(trimmed)) {
        return { valid: false, message: "Kolom ini hanya boleh berisi angka (0–9)." };
      }
    } else if (mode === "text") {
      if (UNSAFE_TEXT_CHARS_RE.test(trimmed)) {
        return { valid: false, message: "Karakter <, >, &, \", atau ' tidak diizinkan demi keamanan." };
      }
    }

    if (minLen > 0 && trimmed.length < minLen) {
      return {
        valid: false,
        message: "Minimal terdiri dari " + minLen + (mode === "numeric" ? " digit angka." : " karakter.")
      };
    }

    if (maxLen > 0 && trimmed.length > maxLen) {
      return {
        valid: false,
        message: "Maksimal terdiri dari " + maxLen + (mode === "numeric" ? " digit angka." : " karakter.")
      };
    }

    if (mode === "numeric" && (minVal !== null || maxVal !== null)) {
      var num = Number(trimmed);
      if (minVal !== null && num < minVal) {
        return { valid: false, message: "Nilai minimal adalah " + minVal + "." };
      }
      if (maxVal !== null && num > maxVal) {
        return { valid: false, message: "Nilai maksimal adalah " + maxVal + "." };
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

  function setFieldVisualError(el, message, showError) {
    var fieldWrap = el.closest(".form-field");
    var errEl = fieldWrap ? fieldWrap.querySelector(".field-error") : null;
    if (showError && message) {
      el.classList.add("is-invalid");
      if (errEl) errEl.textContent = message;
    } else {
      el.classList.remove("is-invalid");
      if (errEl) errEl.textContent = "";
    }
  }

  function attachFormGuard(form, onValidSubmit) {
    if (!form) return null;
    var submitBtn = form.querySelector('button[type="submit"]');
    var controls = Array.prototype.slice.call(
      form.querySelectorAll("input:not([type='hidden']), select, textarea")
    );

    function validateControl(el, showError) {
      var rules = getFieldRules(el);
      var res = validateFieldValue(el.value, rules);
      setFieldVisualError(el, res.message, showError);
      return res.valid;
    }

    function updateSubmitState() {
      var allValid = controls.every(function (el) {
        var rules = getFieldRules(el);
        return validateFieldValue(el.value, rules).valid;
      });
      if (submitBtn) submitBtn.disabled = !allValid;
      return allValid;
    }

    controls.forEach(function (el) {
      var mode = el.getAttribute("data-validate") || "";

      // Proteksi 1: Blokir karakter terlarang saat keydown
      el.addEventListener("keydown", function (e) {
        if (!mode) return;
        if (e.ctrlKey || e.metaKey || e.altKey) return;
        if (CONTROL_KEYS.indexOf(e.key) !== -1) return;
        if (e.key.length > 1) return;

        var blockedMsg = "";
        if (mode === "letters" && !LETTERS_CHAR_RE.test(e.key)) {
          blockedMsg = "Angka dan simbol tidak diizinkan pada kolom huruf.";
        } else if (mode === "numeric" && !NUMERIC_CHAR_RE.test(e.key)) {
          blockedMsg = "Huruf dan simbol tidak diizinkan; gunakan angka (0–9) saja.";
        } else if (mode === "text" && UNSAFE_TEXT_CHARS_RE.test(e.key)) {
          blockedMsg = "Karakter <, >, &, \", atau ' dilarang demi keamanan.";
        }

        if (blockedMsg) {
          e.preventDefault();
          el.dataset.touched = "1";
          setFieldVisualError(el, blockedMsg, true);
        }
      });

      // Proteksi 2: Sanitasi tempelan teks saat paste
      el.addEventListener("paste", function (e) {
        if (!mode) return;
        var clipboard = e.clipboardData || global.clipboardData;
        if (!clipboard) return;
        var pasted = clipboard.getData("text");
        var cleaned = sanitizeByMode(pasted, mode);
        if (pasted !== cleaned) {
          e.preventDefault();
          var start = el.selectionStart || 0;
          var end = el.selectionEnd || 0;
          var current = el.value;
          var nextVal = current.slice(0, start) + cleaned + current.slice(end);
          var maxLen = Number(el.getAttribute("data-maxlen") || 0);
          if (maxLen > 0 && mode === "numeric") {
            nextVal = nextVal.slice(0, maxLen);
          }
          el.value = nextVal;
          el.dataset.touched = "1";
          setFieldVisualError(
            el,
            mode === "letters"
              ? "Karakter angka/simbol pada teks yang ditempel otomatis dihapus."
              : mode === "numeric"
                ? "Karakter non-angka pada teks yang ditempel otomatis dihapus."
                : "Karakter HTML berbahaya pada teks yang ditempel otomatis dihapus.",
            true
          );
          updateSubmitState();
        }
      });

      // Proteksi 3: Bersihkan & validasi real-time saat input
      el.addEventListener("input", function () {
        if (mode) {
          var cleaned = sanitizeByMode(el.value, mode);
          var maxLen = Number(el.getAttribute("data-maxlen") || 0);
          if (maxLen > 0 && mode === "numeric" && cleaned.length > maxLen) {
            cleaned = cleaned.slice(0, maxLen);
          }
          if (el.value !== cleaned) {
            el.value = cleaned;
          }
        }
        el.dataset.touched = "1";
        validateControl(el, true);
        updateSubmitState();
      });

      // Proteksi 4: Trimming spasi berlebih saat blur & validasi
      el.addEventListener("blur", function () {
        if (el.tagName !== "SELECT" && el.type !== "date" && el.type !== "time") {
          el.value = el.value.trim().replace(/\s{2,}/g, " ");
        }
        el.dataset.touched = "1";
        validateControl(el, true);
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

    // Proteksi 5: Validasi final saat submit + trim seluruh field
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var firstInvalid = null;
      controls.forEach(function (el) {
        if (el.tagName !== "SELECT" && el.type !== "date" && el.type !== "time") {
          el.value = el.value.trim().replace(/\s{2,}/g, " ");
          if (el.getAttribute("data-validate")) {
            el.value = sanitizeByMode(el.value, el.getAttribute("data-validate"));
          }
        }
        el.dataset.touched = "1";
        var ok = validateControl(el, true);
        if (!ok && !firstInvalid) firstInvalid = el;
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
      controls.forEach(function (el) {
        delete el.dataset.touched;
        setFieldVisualError(el, "", false);
      });
      updateSubmitState();
    }

    updateSubmitState();

    return {
      refresh: updateSubmitState,
      reset: resetValidationState
    };
  }

  // Pasang proteksi sanitasi ringan pada kolom search bar luar modal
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
    attachFormGuard: attachFormGuard,
    attachSearchSanitizer: attachSearchSanitizer
  };

  global.FormGuard = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
