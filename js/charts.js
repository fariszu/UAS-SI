/**
 * charts.js — Renderer grafik SVG murni tanpa library eksternal
 * Untuk Dashboard Eksekutif (EIS) SIM-DEKOPINDA Kabupaten Bandung
 */
(function (global) {
  "use strict";

  function escapeText(v) {
    if (global.FormGuard && typeof global.FormGuard.escapeHTML === "function") {
      return global.FormGuard.escapeHTML(v);
    }
    return String(v);
  }

  /**
   * Grafik Batang Horizontal: Kepatuhan RAT per Kecamatan (Top 8)
   */
  function renderRatKecamatanChart(container, koperasiList) {
    if (!container) return;

    var map = {};
    koperasiList.forEach(function (k) {
      if (!map[k.kecamatan]) {
        map[k.kecamatan] = { kecamatan: k.kecamatan, total: 0, sudah: 0 };
      }
      map[k.kecamatan].total += 1;
      if (k.statusRAT === "Sudah RAT") {
        map[k.kecamatan].sudah += 1;
      }
    });

    var rows = Object.keys(map)
      .map(function (key) { return map[key]; })
      .sort(function (a, b) {
        if (b.total !== a.total) return b.total - a.total;
        return b.sudah - a.sudah;
      })
      .slice(0, 8);

    if (rows.length === 0) {
      container.innerHTML = '<div class="empty-state">Belum ada data kecamatan.</div>';
      return;
    }

    var rowH = 30;
    var topPad = 12;
    var leftLabelW = 104;
    var rightStatW = 72;
    var barMaxW = 310;
    var svgW = leftLabelW + barMaxW + rightStatW;
    var svgH = topPad + rows.length * rowH + 16;
    var maxTotal = Math.max.apply(null, rows.map(function (r) { return r.total; })) || 1;

    var parts = [
      '<svg class="svg-chart" viewBox="0 0 ' + svgW + " " + svgH + '" role="img" aria-label="Grafik kepatuhan RAT per kecamatan">'
    ];

    rows.forEach(function (r, idx) {
      var y = topPad + idx * rowH;
      var totalW = Math.max(8, Math.round((r.total / maxTotal) * barMaxW));
      var sudahW = Math.round((r.sudah / maxTotal) * barMaxW);
      var pct = Math.round((r.sudah / r.total) * 100);

      parts.push(
        '<text x="0" y="' + (y + 15) + '" font-size="11.5" fill="var(--color-ink-2)" font-family="var(--font-body)">' +
          escapeText(r.kecamatan) +
        "</text>" +
        '<rect x="' + leftLabelW + '" y="' + (y + 4) + '" width="' + totalW + '" height="14" rx="4" fill="var(--color-rule)" />' +
        '<rect x="' + leftLabelW + '" y="' + (y + 4) + '" width="' + sudahW + '" height="14" rx="4" fill="var(--color-paid)" />' +
        '<text x="' + (leftLabelW + barMaxW + 10) + '" y="' + (y + 15) + '" font-size="11.5" font-weight="500" fill="var(--color-ink)" font-family="var(--font-outlier)">' +
          r.sudah + "/" + r.total + " (" + pct + "%)" +
        "</text>"
      );
    });

    parts.push("</svg>");
    parts.push(
      '<div style="display:flex;gap:16px;font-size:12px;color:var(--color-muted);margin-top:8px;">' +
        '<span style="display:inline-flex;align-items:center;gap:6px;"><i style="width:10px;height:10px;border-radius:2px;background:var(--color-paid);display:inline-block;"></i> Sudah RAT</span>' +
        '<span style="display:inline-flex;align-items:center;gap:6px;"><i style="width:10px;height:10px;border-radius:2px;background:var(--color-rule);display:inline-block;"></i> Total Koperasi Binaan</span>' +
      "</div>"
    );

    container.innerHTML = parts.join("");
  }

  /**
   * Grafik Donat: Distribusi Status Mediasi Konflik & Bantuan Hukum
   */
  function renderMediasiDonutChart(container, mediasiCases) {
    if (!container) return;

    var counts = { Diajukan: 0, Diproses: 0, Selesai: 0 };
    mediasiCases.forEach(function (c) {
      if (counts[c.status] !== undefined) counts[c.status] += 1;
    });

    var total = mediasiCases.length;
    if (total === 0) {
      container.innerHTML = '<div class="empty-state">Belum ada pengajuan mediasi atau bantuan hukum.</div>';
      return;
    }

    var segments = [
      { label: "Diajukan", value: counts.Diajukan, color: "var(--color-accent)" },
      { label: "Diproses", value: counts.Diproses, color: "var(--color-ink-2)" },
      { label: "Selesai", value: counts.Selesai, color: "var(--color-paid)" }
    ];

    var radius = 64;
    var circumference = 2 * Math.PI * radius;
    var offset = 0;

    var circles = segments.map(function (seg) {
      var dash = (seg.value / total) * circumference;
      var circle =
        '<circle cx="90" cy="90" r="' + radius + '" fill="transparent" ' +
        'stroke="' + seg.color + '" stroke-width="22" ' +
        'stroke-dasharray="' + dash.toFixed(2) + " " + circumference.toFixed(2) + '" ' +
        'stroke-dashoffset="' + (-offset).toFixed(2) + '" ' +
        'transform="rotate(-90 90 90)" />';
      offset += dash;
      return circle;
    }).join("");

    var legend = segments.map(function (seg) {
      var pct = Math.round((seg.value / total) * 100);
      return (
        '<div class="legend-row">' +
          '<div class="legend-left">' +
            '<span class="legend-dot" style="background:' + seg.color + '"></span>' +
            "<span>" + escapeText(seg.label) + "</span>" +
          "</div>" +
          '<strong class="tabular-nums">' + seg.value + " (" + pct + "%)</strong>" +
        "</div>"
      );
    }).join("");

    container.innerHTML =
      '<div class="donut-wrap">' +
        '<svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="Status mediasi dan bantuan hukum">' +
          '<circle cx="90" cy="90" r="' + radius + '" fill="transparent" stroke="var(--color-paper-2)" stroke-width="22" />' +
          circles +
          '<text x="90" y="86" text-anchor="middle" font-size="24" font-weight="600" fill="var(--color-ink)" font-family="var(--font-outlier)">' + total + "</text>" +
          '<text x="90" y="105" text-anchor="middle" font-size="11.5" fill="var(--color-muted)" font-family="var(--font-body)">Total Kasus</text>' +
        "</svg>" +
        '<div class="donut-legend">' + legend + "</div>" +
      "</div>";
  }

  global.DekopindaCharts = {
    renderRatKecamatanChart: renderRatKecamatanChart,
    renderMediasiDonutChart: renderMediasiDonutChart
  };
})(typeof window !== "undefined" ? window : globalThis);
