/**
 * charts.js — Renderer grafik SVG murni tanpa library eksternal
 * SIM-DEKOPINDA Kabupaten Bandung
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

  function renderRatKecamatanChart(container, koperasiList) {
    if (!container) return;

    var map = {};
    (koperasiList || []).forEach(function (k) {
      if (!map[k.kecamatan]) map[k.kecamatan] = { kecamatan: k.kecamatan, total: 0, sudah: 0 };
      map[k.kecamatan].total += 1;
      if (k.statusRAT === "Sudah RAT") map[k.kecamatan].sudah += 1;
    });

    var rows = Object.keys(map)
      .map(function (key) { return map[key]; })
      .sort(function (a, b) { return (b.total - a.total) || (b.sudah - a.sudah); })
      .slice(0, 8);

    if (rows.length === 0) {
      container.innerHTML = '<div class="empty-state">Belum ada data kecamatan.</div>';
      return;
    }

    var rowH = 30, topPad = 8, leftLabelW = 108, rightStatW = 84, barMaxW = 300;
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
        '<text x="0" y="' + (y + 15) + '" font-size="11.5" fill="#475569" font-family="Inter, sans-serif">' + escapeText(r.kecamatan) + "</text>" +
        '<rect x="' + leftLabelW + '" y="' + (y + 4) + '" width="' + totalW + '" height="14" rx="4" fill="#E2E8F0" />' +
        '<rect x="' + leftLabelW + '" y="' + (y + 4) + '" width="' + sudahW + '" height="14" rx="4" fill="#0F766E" />' +
        '<text x="' + (leftLabelW + barMaxW + 10) + '" y="' + (y + 15) + '" font-size="11.5" font-weight="600" fill="#0F172A" font-family="Inter, sans-serif">' +
          r.sudah + "/" + r.total + " (" + pct + "%)" +
        "</text>"
      );
    });

    parts.push("</svg>");
    parts.push(
      '<div class="chart-legend">' +
        '<span class="chart-legend-item"><i class="legend-swatch" style="background:#0F766E;"></i>Sudah RAT</span>' +
        '<span class="chart-legend-item"><i class="legend-swatch" style="background:#E2E8F0;"></i>Total Koperasi Aktif</span>' +
      "</div>"
    );

    container.innerHTML = parts.join("");
  }

  function renderMediasiDonutChart(container, mediasiCases) {
    if (!container) return;

    var stages = [
      { key: "ketua", label: "Menunggu Keputusan Ketua", color: "#94A3B8" },
      { key: "pimpinan", label: "Mediasi Pimpinan", color: "#D97706" },
      { key: "bpkh", label: "Eskalasi & Diproses BPKH", color: "#2563EB" },
      { key: "selesai", label: "Selesai", color: "#0F766E" }
    ];

    var counts = { ketua: 0, pimpinan: 0, bpkh: 0, selesai: 0 };
    (mediasiCases || []).forEach(function (c) {
      if (c.status === "Selesai") counts.selesai += 1;
      else if (c.status === "Eskalasi BPKH" || c.status === "Diproses BPKH") counts.bpkh += 1;
      else if (c.status === "Mediasi Pimpinan") counts.pimpinan += 1;
      else counts.ketua += 1;
    });

    var total = (mediasiCases || []).length;
    if (total === 0) {
      container.innerHTML = '<div class="empty-state">Belum ada pengajuan mediasi atau bantuan hukum.</div>';
      return;
    }

    var radius = 64, circumference = 2 * Math.PI * radius, offset = 0;

    var circles = stages.map(function (seg) {
      var val = counts[seg.key];
      if (!val) return "";
      var dash = (val / total) * circumference;
      var circle =
        '<circle cx="90" cy="90" r="' + radius + '" fill="transparent" stroke="' + seg.color + '" stroke-width="22" ' +
        'stroke-dasharray="' + dash.toFixed(2) + " " + circumference.toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" transform="rotate(-90 90 90)" />';
      offset += dash;
      return circle;
    }).join("");

    var legend = stages.map(function (seg) {
      var val = counts[seg.key];
      var pct = Math.round((val / total) * 100);
      return (
        '<div class="legend-row">' +
          '<div class="legend-left"><span class="legend-dot" style="background:' + seg.color + '"></span><span>' + escapeText(seg.label) + "</span></div>" +
          '<strong class="tabular-nums">' + val + " (" + pct + "%)</strong>" +
        "</div>"
      );
    }).join("");

    container.innerHTML =
      '<div class="donut-wrap">' +
        '<svg width="180" height="180" viewBox="0 0 180 180" role="img" aria-label="Status 4 tahap kasus mediasi dan BPKH">' +
          '<circle cx="90" cy="90" r="' + radius + '" fill="transparent" stroke="#F1F5F9" stroke-width="22" />' +
          circles +
          '<text x="90" y="86" text-anchor="middle" font-size="24" font-weight="700" fill="#0F172A" font-family="Inter, sans-serif">' + total + "</text>" +
          '<text x="90" y="105" text-anchor="middle" font-size="11.5" fill="#64748B" font-family="Inter, sans-serif">Total Kasus</text>' +
        "</svg>" +
        '<div class="donut-legend">' + legend + "</div>" +
      "</div>";
  }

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

    var rowH = 52, leftW = 190, barMaxW = 300, rightW = 86;
    var svgW = leftW + barMaxW + rightW;
    var svgH = rows.length * rowH + 16;

    var parts = ['<svg class="svg-chart" viewBox="0 0 ' + svgW + " " + svgH + '" role="img" aria-label="Perbandingan LRA">'];

    rows.forEach(function (r, idx) {
      var y = 10 + idx * rowH;
      var label = r.name.length > 27 ? r.name.slice(0, 26) + "…" : r.name;
      var wReal = Math.max(4, Math.round((r.realisasi / maxVal) * barMaxW));
      var wRenc = Math.max(4, Math.round((r.rencana / maxVal) * barMaxW));

      parts.push(
        '<text x="0" y="' + (y + 18) + '" font-size="11.5" font-weight="500" fill="#0F172A" font-family="Inter, sans-serif">' + escapeText(label) + "</text>" +
        '<rect x="' + leftW + '" y="' + y + '" width="' + wReal + '" height="12" rx="3" fill="#94A3B8" />' +
        '<text x="' + (leftW + wReal + 8) + '" y="' + (y + 10) + '" font-size="10.5" fill="#475569" font-family="Inter, sans-serif">' + escapeText(formatCompactRp(r.realisasi)) + "</text>" +
        '<rect x="' + leftW + '" y="' + (y + 16) + '" width="' + wRenc + '" height="12" rx="3" fill="#0F766E" />' +
        '<text x="' + (leftW + wRenc + 8) + '" y="' + (y + 26) + '" font-size="10.5" font-weight="600" fill="#0F766E" font-family="Inter, sans-serif">' + escapeText(formatCompactRp(r.rencana)) + "</text>" +
        '<line x1="0" y1="' + (y + 40) + '" x2="' + svgW + '" y2="' + (y + 40) + '" stroke="#F1F5F9" stroke-width="1" />'
      );
    });

    parts.push("</svg>");
    parts.push(
      '<div class="chart-legend">' +
        '<span class="chart-legend-item"><i class="legend-swatch" style="background:#94A3B8;"></i>Realisasi Tahun Lalu</span>' +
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
