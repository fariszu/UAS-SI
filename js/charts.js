/**
 * charts.js — Renderer grafik SVG murni tanpa library eksternal
 * Untuk Dashboard Eksekutif (EIS) & Keuangan (LRA) SIM-DEKOPINDA Kabupaten Bandung
 */
(function (global) {
  "use strict";

  function escapeText(v) {
    if (global.FormGuard && typeof global.FormGuard.escapeHTML === "function") {
      return global.FormGuard.escapeHTML(v);
    }
    return String(v);
  }

  function formatCompactRp(value) {
    var num = Number(value || 0);
    if (num >= 1000000000) return "Rp " + (num / 1000000000).toFixed(1).replace(".", ",") + " M";
    if (num >= 1000000) return "Rp " + (num / 1000000).toFixed(0) + " jt";
    if (num >= 1000) return "Rp " + Math.round(num / 1000) + " rb";
    return "Rp " + num;
  }

  /**
   * 1. Grafik Batang Horizontal: Kepatuhan RAT per Kecamatan (Top 8)
   */
  function renderRatKecamatanChart(container, koperasiList) {
    if (!container) return;

    var map = {};
    (koperasiList || []).forEach(function (k) {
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
    var topPad = 8;
    var leftLabelW = 108;
    var rightStatW = 84;
    var barMaxW = 300;
    var svgW = leftLabelW + barMaxW + rightStatW;
    var svgH = topPad + rows.length * rowH + 8;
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
        '<text x="0" y="' + (y + 15) + '" font-size="11.5" fill="#52525B" font-family="Inter, sans-serif">' +
          escapeText(r.kecamatan) +
        "</text>" +
        '<rect x="' + leftLabelW + '" y="' + (y + 4) + '" width="' + totalW + '" height="14" rx="4" fill="#E4E4E7" />' +
        '<rect x="' + leftLabelW + '" y="' + (y + 4) + '" width="' + sudahW + '" height="14" rx="4" fill="#0F766E" />' +
        '<text x="' + (leftLabelW + barMaxW + 10) + '" y="' + (y + 15) + '" font-size="11.5" font-weight="600" fill="#09090B" font-family="Inter, sans-serif">' +
          r.sudah + "/" + r.total + " (" + pct + "%)" +
        "</text>"
      );
    });

    parts.push("</svg>");
    parts.push(
      '<div class="chart-legend">' +
        '<span class="chart-legend-item"><i class="legend-swatch" style="background:#0F766E;"></i>Sudah RAT</span>' +
        '<span class="chart-legend-item"><i class="legend-swatch" style="background:#E4E4E7;"></i>Total Koperasi Aktif</span>' +
      "</div>"
    );

    container.innerHTML = parts.join("");
  }

  /**
   * 2. Grafik Donat: Distribusi 4 Tahap Kasus Mediasi & Bantuan Hukum BPKH
   */
  function renderMediasiDonutChart(container, mediasiCases) {
    if (!container) return;

    var stages = [
      { key: "Diajukan ke Sekretaris", label: "Diajukan ke Sekretaris", color: "#A1A1AA" },
      { key: "Disposisi Sekretaris ke BPKH", label: "Disposisi ke BPKH", color: "#D97706" },
      { key: "Diproses Tim BPKH", label: "Diproses Tim BPKH", color: "#2563EB" },
      { key: "Selesai", label: "Selesai", color: "#0F766E" }
    ];

    var counts = {};
    stages.forEach(function (s) { counts[s.key] = 0; });
    (mediasiCases || []).forEach(function (c) {
      if (counts[c.status] !== undefined) counts[c.status] += 1;
    });

    var total = (mediasiCases || []).length;
    if (total === 0) {
      container.innerHTML = '<div class="empty-state">Belum ada pengajuan mediasi atau bantuan hukum.</div>';
      return;
    }

    var radius = 64;
    var circumference = 2 * Math.PI * radius;
    var offset = 0;

    var circles = stages.map(function (seg) {
      var val = counts[seg.key];
      if (!val) return "";
      var dash = (val / total) * circumference;
      var circle =
        '<circle cx="90" cy="90" r="' + radius + '" fill="transparent" ' +
        'stroke="' + seg.color + '" stroke-width="22" ' +
        'stroke-dasharray="' + dash.toFixed(2) + " " + circumference.toFixed(2) + '" ' +
        'stroke-dashoffset="' + (-offset).toFixed(2) + '" ' +
        'transform="rotate(-90 90 90)" />';
      offset += dash;
      return circle;
    }).join("");

    var legend = stages.map(function (seg) {
      var val = counts[seg.key];
      var pct = Math.round((val / total) * 100);
      return (
        '<div class="legend-row">' +
          '<div class="legend-left">' +
            '<span class="legend-dot" style="background:' + seg.color + '"></span>' +
            "<span>" + escapeText(seg.label) + "</span>" +
          "</div>" +
          '<strong class="tabular-nums">' + val + " (" + pct + "%)</strong>" +
        "</div>"
      );
    }).join("");

    container.innerHTML =
      '<div class="donut-wrap">' +
        '<svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="Status 4 tahap kasus mediasi dan BPKH">' +
          '<circle cx="90" cy="90" r="' + radius + '" fill="transparent" stroke="#F4F4F5" stroke-width="22" />' +
          circles +
          '<text x="90" y="86" text-anchor="middle" font-size="24" font-weight="700" fill="#09090B" font-family="Inter, sans-serif">' + total + "</text>" +
          '<text x="90" y="105" text-anchor="middle" font-size="11.5" fill="#71717A" font-family="Inter, sans-serif">Total Kasus</text>' +
        "</svg>" +
        '<div class="donut-legend">' + legend + "</div>" +
      "</div>";
  }

  /**
   * 3. Grafik Batang Berkelompok: Perbandingan LRA (Realisasi Tahun Lalu vs Rencana Tahun Depan)
   */
  function renderLraComparisonChart(container, keuanganRecords) {
    if (!container) return;

    var grouped = {};
    (keuanganRecords || []).forEach(function (rec) {
      if (rec.kelompok !== "LRA") return;
      var key = rec.namaItem;
      if (!grouped[key]) grouped[key] = { name: key, realisasi: 0, rencana: 0 };
      if (rec.jenisCatatan === "LRA - Realisasi Tahun Lalu") grouped[key].realisasi += Number(rec.nominal || 0);
      if (rec.jenisCatatan === "LRA - Rencana Tahun Depan") grouped[key].rencana += Number(rec.nominal || 0);
    });

    var rows = Object.keys(grouped).map(function (k) { return grouped[k]; });
    if (rows.length === 0) {
      container.innerHTML = '<div class="empty-state">Belum ada data Laporan Realisasi Anggaran (LRA).</div>';
      return;
    }

    var maxVal = 1;
    rows.forEach(function (r) {
      if (r.realisasi > maxVal) maxVal = r.realisasi;
      if (r.rencana > maxVal) maxVal = r.rencana;
    });

    var rowH = 52;
    var leftW = 190;
    var barMaxW = 300;
    var rightW = 86;
    var svgW = leftW + barMaxW + rightW;
    var svgH = rows.length * rowH + 16;

    var parts = [
      '<svg class="svg-chart" viewBox="0 0 ' + svgW + " " + svgH + '" role="img" aria-label="Grafik perbandingan LRA realisasi tahun lalu dan rencana tahun depan">'
    ];

    rows.forEach(function (r, idx) {
      var y = 10 + idx * rowH;
      var label = r.name.length > 27 ? r.name.slice(0, 26) + "…" : r.name;
      var wReal = Math.max(4, Math.round((r.realisasi / maxVal) * barMaxW));
      var wRenc = Math.max(4, Math.round((r.rencana / maxVal) * barMaxW));

      parts.push(
        '<text x="0" y="' + (y + 18) + '" font-size="11.5" font-weight="500" fill="#09090B" font-family="Inter, sans-serif">' +
          escapeText(label) +
        "</text>" +
        '<rect x="' + leftW + '" y="' + y + '" width="' + wReal + '" height="12" rx="3" fill="#A1A1AA" />' +
        '<text x="' + (leftW + wReal + 8) + '" y="' + (y + 10) + '" font-size="10.5" fill="#52525B" font-family="Inter, sans-serif">' +
          escapeText(formatCompactRp(r.realisasi)) +
        "</text>" +
        '<rect x="' + leftW + '" y="' + (y + 16) + '" width="' + wRenc + '" height="12" rx="3" fill="#0F766E" />' +
        '<text x="' + (leftW + wRenc + 8) + '" y="' + (y + 26) + '" font-size="10.5" font-weight="600" fill="#0F766E" font-family="Inter, sans-serif">' +
          escapeText(formatCompactRp(r.rencana)) +
        "</text>" +
        '<line x1="0" y1="' + (y + 40) + '" x2="' + svgW + '" y2="' + (y + 40) + '" stroke="#F4F4F5" stroke-width="1" />'
      );
    });

    parts.push("</svg>");
    parts.push(
      '<div class="chart-legend">' +
        '<span class="chart-legend-item"><i class="legend-swatch" style="background:#A1A1AA;"></i>Realisasi Tahun Lalu</span>' +
        '<span class="chart-legend-item"><i class="legend-swatch" style="background:#0F766E;"></i>Rencana Anggaran Tahun Depan</span>' +
      "</div>"
    );

    container.innerHTML = parts.join("");
  }

  global.DekopindaCharts = {
    renderRatKecamatanChart: renderRatKecamatanChart,
    renderMediasiDonutChart: renderMediasiDonutChart,
    renderLraComparisonChart: renderLraComparisonChart
  };
})(typeof window !== "undefined" ? window : globalThis);
