/**
 * realisasiSingleExporter.js
 * Ekspor individual (per laporan) untuk ke-3 sheet Laporan Realisasi Pendapatan & Pengunjung TMR:
 *  - Sheet 1: TH YYYY (Pengunjung, Kendaraan, & Pendapatan Bulanan Jan–Des)
 *  - Sheet 2: Rincian Realisasi vs Rencana (44 Pos + opsional Breakdown Jan–Des)
 *  - Sheet 3: Ringkasan Eksekutif APBD vs Realisasi per Kode Rekening
 *
 * Mendukung 2 format ekspor resmi untuk masing-masing laporan:
 *  1. XLSX asli (.xlsx / Office Open XML) — langsung terbuka rapi di Excel tanpa peringatan format
 *  2. PDF siap cetak (.pdf) — otomatis Portrait/Landscape sesuai lebar tabel + blok TTD pejabat
 */

import { formatRp, formatTanggalTtd, getLocalYMD, safeString } from './formatters';
import { REALISASI_MONTH_SHORT } from '../data/realisasiBaseline2026';
import { buildXlsxBytes, colIndexToLetter, XLSX_STYLES } from './xlsxZipBuilder';

const S = XLSX_STYLES;

const escHtml = (val = '') =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const fmtNum = (v) => (Number(v) || 0).toLocaleString('id-ID');
const fmtVol = (v) => {
  const n = Number(v) || 0;
  if (Number.isInteger(n)) return n.toLocaleString('id-ID');
  return n.toLocaleString('id-ID', { maximumFractionDigits: 2 });
};
const fmtPct = (v) => `${(Number(v) || 0).toFixed(2)}%`;

const sanitizeFilename = (str = '') =>
  String(str || 'Laporan')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();

const resolveSignature = (signatures = {}) => ({
  location: safeString(signatures?.location || 'Jakarta'),
  dateText: formatTanggalTtd(getLocalYMD()),
  role: safeString(signatures?.leftRole || 'Kepala Seksi Pelayanan dan Informasi'),
  name: safeString(signatures?.leftName || 'Afriana Pulungan, S.Si., M.AP.'),
  nip: safeString(signatures?.leftNip || '197304212007012021')
});

// Helper mengisi sel border kosong pada area yang di-merge agar garis border Excel rapi penuh
const fillMergedCells = (rowCells, startCol, endCol, style) => {
  for (let c = startCol; c <= endCol; c++) {
    rowCells.push({ col: c, type: 's', value: '', style });
  }
};

// ============================================================================
// 1. PEMBANGUN WORKSHEET XLSX ASLI (.xlsx) PER SHEET
// ============================================================================

const buildSheet1XlsxDef = (reportData, sig) => {
  const { meta, sheet1 } = reportData;
  const rows = [];
  const merges = [];

  const pushMergeRow = (text, style, height, startCol = 1, endCol = 18) => {
    const r = rows.length + 1;
    const cells = [{ col: startCol, type: 's', value: text, style }];
    if (style !== S.TITLE && style !== S.SUBTITLE && style !== S.SIGN && style !== S.SIGN_BOLD) {
      fillMergedCells(cells, startCol + 1, endCol, style);
    }
    rows.push({ height, cells });
    if (endCol > startCol) merges.push(`${colIndexToLetter(startCol)}${r}:${colIndexToLetter(endCol)}${r}`);
  };

  pushMergeRow(`DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${meta.periodRangeText}`, S.TITLE, 24);
  pushMergeRow('UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN', S.SUBTITLE, 18);
  pushMergeRow('DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA', S.SUBTITLE, 18);
  rows.push({ height: 10, cells: [] });

  // Header baris 5 & 6
  const hdrRow1 = rows.length + 1;
  const hdrRow2 = hdrRow1 + 1;
  rows.push({
    height: 24,
    cells: [
      { col: 1, type: 's', value: 'NO.', style: S.HDR_BLUE },
      { col: 2, type: 's', value: 'BULAN', style: S.HDR_BLUE },
      { col: 3, type: 's', value: 'DEWASA', style: S.HDR_BLUE },
      { col: 4, type: 's', value: 'ANAK', style: S.HDR_BLUE },
      { col: 5, type: 's', value: 'ROMBONGAN', style: S.HDR_BLUE },
      { col: 6, type: 's', value: '', style: S.HDR_BLUE },
      { col: 7, type: 's', value: 'JML PENGUNJUNG', style: S.HDR_BLUE },
      { col: 8, type: 's', value: 'KENDARAAN', style: S.HDR_BLUE },
      { col: 9, type: 's', value: '', style: S.HDR_BLUE },
      { col: 10, type: 's', value: '', style: S.HDR_BLUE },
      { col: 11, type: 's', value: '', style: S.HDR_BLUE },
      { col: 12, type: 's', value: '', style: S.HDR_BLUE },
      { col: 13, type: 's', value: 'JML KENDARAAN', style: S.HDR_BLUE },
      { col: 14, type: 's', value: 'PENDAPATAN RETRIBUSI (Rp.)', style: S.HDR_YELLOW },
      { col: 15, type: 's', value: 'KERJA SAMA PIHAK KETIGA (Rp.)', style: S.HDR_YELLOW },
      { col: 16, type: 's', value: 'JASA GIRO (Rp.)', style: S.HDR_YELLOW },
      { col: 17, type: 's', value: 'PENGEMBANGAN USAHA (Rp.)', style: S.HDR_YELLOW },
      { col: 18, type: 's', value: 'TOTAL PENDAPATAN (Rp.)', style: S.HDR_GREEN }
    ]
  });

  rows.push({
    height: 20,
    cells: [
      { col: 1, type: 's', value: '', style: S.HDR_BLUE },
      { col: 2, type: 's', value: '', style: S.HDR_BLUE },
      { col: 3, type: 's', value: '', style: S.HDR_BLUE },
      { col: 4, type: 's', value: '', style: S.HDR_BLUE },
      { col: 5, type: 's', value: 'DEWASA', style: S.HDR_BLUE },
      { col: 6, type: 's', value: 'ANAK', style: S.HDR_BLUE },
      { col: 7, type: 's', value: '', style: S.HDR_BLUE },
      { col: 8, type: 's', value: 'GOL I', style: S.HDR_BLUE },
      { col: 9, type: 's', value: 'GOL II', style: S.HDR_BLUE },
      { col: 10, type: 's', value: 'GOL III', style: S.HDR_BLUE },
      { col: 11, type: 's', value: 'MOTOR', style: S.HDR_BLUE },
      { col: 12, type: 's', value: 'SEPEDA', style: S.HDR_BLUE },
      { col: 13, type: 's', value: '', style: S.HDR_BLUE },
      { col: 14, type: 's', value: '', style: S.HDR_YELLOW },
      { col: 15, type: 's', value: '', style: S.HDR_YELLOW },
      { col: 16, type: 's', value: '', style: S.HDR_YELLOW },
      { col: 17, type: 's', value: '', style: S.HDR_YELLOW },
      { col: 18, type: 's', value: '', style: S.HDR_GREEN }
    ]
  });

  [1, 2, 3, 4, 7, 13, 14, 15, 16, 17, 18].forEach((c) => {
    const colL = colIndexToLetter(c);
    merges.push(`${colL}${hdrRow1}:${colL}${hdrRow2}`);
  });
  merges.push(`E${hdrRow1}:F${hdrRow1}`);
  merges.push(`H${hdrRow1}:L${hdrRow1}`);

  sheet1.rows.forEach((r) => {
    rows.push({
      height: 19,
      cells: [
        { col: 1, type: 'n', value: r.no, style: S.TEXT_CENTER },
        { col: 2, type: 's', value: r.bulan, style: S.TEXT },
        { col: 3, type: 'n', value: r.dewasa, style: S.NUM },
        { col: 4, type: 'n', value: r.anak, style: S.NUM },
        { col: 5, type: 'n', value: r.rombDewasa, style: S.NUM },
        { col: 6, type: 'n', value: r.rombAnak, style: S.NUM },
        { col: 7, type: 'n', value: r.jmlPengunjung, style: S.NUM_BOLD },
        { col: 8, type: 'n', value: r.gol1, style: S.NUM },
        { col: 9, type: 'n', value: r.gol2, style: S.NUM },
        { col: 10, type: 'n', value: r.gol3, style: S.NUM },
        { col: 11, type: 'n', value: r.motor, style: S.NUM },
        { col: 12, type: 'n', value: r.sepeda, style: S.NUM },
        { col: 13, type: 'n', value: r.jmlKendaraan, style: S.NUM_BOLD },
        { col: 14, type: 'n', value: r.pendapatanRetribusi, style: S.NUM },
        { col: 15, type: 'n', value: r.kerjasama, style: S.NUM },
        { col: 16, type: 'n', value: r.jasaGiro, style: S.NUM },
        { col: 17, type: 'n', value: r.pengembanganUsaha, style: S.NUM },
        { col: 18, type: 'n', value: r.totalPendapatan, style: S.NUM_BOLD }
      ]
    });
  });

  const t = sheet1.totals;
  const totRow = rows.length + 1;
  rows.push({
    height: 22,
    cells: [
      { col: 1, type: 's', value: 'JUMLAH', style: S.TOTAL_TEXT },
      { col: 2, type: 's', value: '', style: S.TOTAL_TEXT },
      { col: 3, type: 'n', value: t.dewasa, style: S.TOTAL_NUM },
      { col: 4, type: 'n', value: t.anak, style: S.TOTAL_NUM },
      { col: 5, type: 'n', value: t.rombDewasa, style: S.TOTAL_NUM },
      { col: 6, type: 'n', value: t.rombAnak, style: S.TOTAL_NUM },
      { col: 7, type: 'n', value: t.jmlPengunjung, style: S.TOTAL_NUM },
      { col: 8, type: 'n', value: t.gol1, style: S.TOTAL_NUM },
      { col: 9, type: 'n', value: t.gol2, style: S.TOTAL_NUM },
      { col: 10, type: 'n', value: t.gol3, style: S.TOTAL_NUM },
      { col: 11, type: 'n', value: t.motor, style: S.TOTAL_NUM },
      { col: 12, type: 'n', value: t.sepeda, style: S.TOTAL_NUM },
      { col: 13, type: 'n', value: t.jmlKendaraan, style: S.TOTAL_NUM },
      { col: 14, type: 'n', value: t.pendapatanRetribusi, style: S.TOTAL_NUM },
      { col: 15, type: 'n', value: t.kerjasama, style: S.TOTAL_NUM },
      { col: 16, type: 'n', value: t.jasaGiro, style: S.TOTAL_NUM },
      { col: 17, type: 'n', value: t.pengembanganUsaha, style: S.TOTAL_NUM },
      { col: 18, type: 'n', value: t.totalPendapatan, style: S.TOTAL_NUM }
    ]
  });
  merges.push(`A${totRow}:B${totRow}`);

  rows.push({ height: 14, cells: [] });
  pushMergeRow(`${sig.location}, ${sig.dateText}`, S.SIGN, 17, 14, 18);
  pushMergeRow(sig.role, S.SIGN, 17, 14, 18);
  pushMergeRow('Unit Pengelola Taman Margasatwa Ragunan', S.SIGN, 17, 14, 18);
  pushMergeRow('Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,', S.SIGN, 17, 14, 18);
  rows.push({ height: 42, cells: [] });
  pushMergeRow(sig.name, S.SIGN_BOLD, 17, 14, 18);
  pushMergeRow(`NIP ${sig.nip}`, S.SIGN, 17, 14, 18);

  return {
    name: meta.sheet1Name,
    orientation: 'landscape',
    colWidths: [5, 14, 11, 11, 10, 10, 14, 9, 9, 11, 11, 10, 14, 18, 18, 15, 18, 20],
    rows,
    merges
  };
};

const buildSheet2XlsxDef = (reportData, sig, { includeMonthlyCols = true } = {}) => {
  const { meta, sheet2 } = reportData;
  const rows = [];
  const merges = [];
  const totalCols = includeMonthlyCols ? 22 : 10;

  const pushMergeRow = (text, style, height, startCol = 1, endCol = totalCols) => {
    const r = rows.length + 1;
    const cells = [{ col: startCol, type: 's', value: text, style }];
    if (style !== S.TITLE && style !== S.SUBTITLE && style !== S.SIGN && style !== S.SIGN_BOLD) {
      fillMergedCells(cells, startCol + 1, endCol, style);
    }
    rows.push({ height, cells });
    if (endCol > startCol) merges.push(`${colIndexToLetter(startCol)}${r}:${colIndexToLetter(endCol)}${r}`);
  };

  pushMergeRow(`DATA REALISASI PENDAPATAN DARI ${meta.periodRangeSheet2}`, S.TITLE, 24, 1, 10);
  pushMergeRow('UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA', S.SUBTITLE, 18, 1, 10);
  pushMergeRow('DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA', S.SUBTITLE, 18, 1, 10);
  rows.push({ height: 10, cells: [] });

  const hdrRow1 = rows.length + 1;
  const hdrRow2 = hdrRow1 + 1;

  const h1Cells = [
    { col: 1, type: 's', value: 'KODE REKENING', style: S.HDR_BLUE },
    { col: 2, type: 's', value: 'NO', style: S.HDR_BLUE },
    { col: 3, type: 's', value: 'URAIAN', style: S.HDR_BLUE },
    { col: 4, type: 's', value: 'RENCANA', style: S.HDR_BLUE },
    { col: 5, type: 's', value: '', style: S.HDR_BLUE },
    { col: 6, type: 's', value: 'REALISASI', style: S.HDR_YELLOW },
    { col: 7, type: 's', value: '', style: S.HDR_YELLOW },
    { col: 8, type: 's', value: 'KURANG / LEBIH', style: S.HDR_BLUE },
    { col: 9, type: 's', value: '', style: S.HDR_BLUE },
    { col: 10, type: 's', value: '%', style: S.HDR_YELLOW }
  ];
  const h2Cells = [
    { col: 1, type: 's', value: '', style: S.HDR_BLUE },
    { col: 2, type: 's', value: '', style: S.HDR_BLUE },
    { col: 3, type: 's', value: '', style: S.HDR_BLUE },
    { col: 4, type: 's', value: '( Rp. )', style: S.HDR_BLUE },
    { col: 5, type: 's', value: 'Volume', style: S.HDR_BLUE },
    { col: 6, type: 's', value: '( Rp. )', style: S.HDR_YELLOW },
    { col: 7, type: 's', value: 'Volume', style: S.HDR_YELLOW },
    { col: 8, type: 's', value: '( Rp. )', style: S.HDR_BLUE },
    { col: 9, type: 's', value: 'Volume', style: S.HDR_BLUE },
    { col: 10, type: 's', value: '', style: S.HDR_YELLOW }
  ];

  if (includeMonthlyCols) {
    REALISASI_MONTH_SHORT.forEach((m, idx) => {
      h1Cells.push({ col: 11 + idx, type: 's', value: m.toUpperCase(), style: S.HDR_BLUE });
      h2Cells.push({ col: 11 + idx, type: 's', value: '( Rp. )', style: S.HDR_BLUE });
    });
  }

  rows.push({ height: 22, cells: h1Cells });
  rows.push({ height: 18, cells: h2Cells });

  [1, 2, 3, 10].forEach((c) => {
    const colL = colIndexToLetter(c);
    merges.push(`${colL}${hdrRow1}:${colL}${hdrRow2}`);
  });
  merges.push(`D${hdrRow1}:E${hdrRow1}`);
  merges.push(`F${hdrRow1}:G${hdrRow1}`);
  merges.push(`H${hdrRow1}:I${hdrRow1}`);

  const pushSummaryOrItemRow = ({
    kode,
    no,
    name,
    rencanaRp,
    rencanaVol,
    realisasiRp,
    realisasiVol,
    selisihRp,
    selisihVol,
    persen,
    monthlyRp,
    hasVol = true,
    variant = 'item'
  }) => {
    const isGroup = variant === 'group';
    const cStyle = isGroup ? S.GROUP_TEXT : S.TEXT;
    const ccStyle = isGroup ? S.GROUP_CENTER : S.TEXT_CENTER;
    const nStyle = isGroup ? S.GROUP_NUM : S.NUM;
    const vStyle = isGroup ? S.GROUP_VOL : S.VOL;
    const pStyle = isGroup ? S.GROUP_PCT : S.PCT;
    const diffStyle = isGroup ? S.GROUP_NUM : selisihRp < 0 ? S.NUM_NEG : S.NUM_POS;

    const cells = [
      { col: 1, type: 's', value: kode || '', style: cStyle },
      { col: 2, type: 's', value: no || '', style: ccStyle },
      { col: 3, type: 's', value: name || '', style: cStyle },
      { col: 4, type: 'n', value: rencanaRp || 0, style: nStyle },
      hasVol
        ? { col: 5, type: 'n', value: rencanaVol || 0, style: vStyle }
        : { col: 5, type: 's', value: '-', style: ccStyle },
      { col: 6, type: 'n', value: realisasiRp || 0, style: nStyle },
      hasVol
        ? { col: 7, type: 'n', value: realisasiVol || 0, style: vStyle }
        : { col: 7, type: 's', value: '-', style: ccStyle },
      { col: 8, type: 'n', value: selisihRp || 0, style: diffStyle },
      hasVol
        ? { col: 9, type: 'n', value: selisihVol || 0, style: vStyle }
        : { col: 9, type: 's', value: '-', style: ccStyle },
      { col: 10, type: 'n', value: Number((persen || 0).toFixed(2)), style: pStyle }
    ];

    if (includeMonthlyCols) {
      (monthlyRp || Array(12).fill(0)).forEach((mVal, idx) => {
        cells.push({ col: 11 + idx, type: 'n', value: mVal || 0, style: nStyle });
      });
    }
    rows.push({ height: isGroup ? 21 : 19, cells });
  };

  // A. Pendapatan Retribusi Jasa Usaha
  pushSummaryOrItemRow({
    kode: '4.1.02.02',
    no: 'A',
    name: 'Pendapatan Retribusi Jasa Usaha',
    ...sheet2.retribusiTotal,
    hasVol: true,
    variant: 'group'
  });

  sheet2.retribusiGroups.forEach((grp) => {
    pushSummaryOrItemRow({
      kode: grp.kode,
      no: grp.no,
      name: grp.name,
      ...grp,
      hasVol: true,
      variant: 'group'
    });

    grp.items.forEach((it) => {
      if (it.sectionLabel) {
        const r = rows.length + 1;
        const cells = [
          { col: 1, type: 's', value: '', style: S.SUB_HDR },
          { col: 2, type: 's', value: '', style: S.SUB_HDR },
          { col: 3, type: 's', value: it.sectionLabel, style: S.SUB_HDR }
        ];
        fillMergedCells(cells, 4, totalCols, S.SUB_HDR);
        rows.push({ height: 18, cells });
        merges.push(`C${r}:${colIndexToLetter(totalCols)}${r}`);
      }
      if (it.subGroupLabel) {
        const r = rows.length + 1;
        const cells = [
          { col: 1, type: 's', value: '', style: S.SUB_HDR },
          { col: 2, type: 's', value: '', style: S.SUB_HDR },
          { col: 3, type: 's', value: it.subGroupLabel, style: S.SUB_HDR }
        ];
        fillMergedCells(cells, 4, totalCols, S.SUB_HDR);
        rows.push({ height: 18, cells });
        merges.push(`C${r}:${colIndexToLetter(totalCols)}${r}`);
      }

      pushSummaryOrItemRow({
        kode: it.subKode,
        no: it.no,
        name: it.name,
        ...it,
        hasVol: it.tarif > 0,
        variant: 'item'
      });
    });
  });

  // B, C, D. BLUD Lain-Lain
  sheet2.bludGroups.forEach((bg) => {
    pushSummaryOrItemRow({
      kode: bg.kode,
      no: bg.letter,
      name: bg.name,
      ...bg,
      hasVol: false,
      variant: 'group'
    });
  });

  // JUMLAH PENDAPATAN BLUD
  const gt = sheet2.grandTotal;
  const gtRow = rows.length + 1;
  const gtCells = [
    { col: 1, type: 's', value: 'JUMLAH PENDAPATAN BLUD', style: S.TOTAL_TEXT },
    { col: 2, type: 's', value: '', style: S.TOTAL_TEXT },
    { col: 3, type: 's', value: '', style: S.TOTAL_TEXT },
    { col: 4, type: 'n', value: gt.rencanaRp, style: S.TOTAL_NUM },
    { col: 5, type: 's', value: '', style: S.TOTAL_TEXT },
    { col: 6, type: 'n', value: gt.realisasiRp, style: S.TOTAL_NUM },
    { col: 7, type: 's', value: '', style: S.TOTAL_TEXT },
    { col: 8, type: 'n', value: gt.selisihRp, style: S.TOTAL_NUM },
    { col: 9, type: 's', value: '', style: S.TOTAL_TEXT },
    { col: 10, type: 'n', value: Number((gt.persen || 0).toFixed(2)), style: S.TOTAL_PCT }
  ];
  if (includeMonthlyCols) {
    gt.monthlyRp.forEach((mVal, idx) => {
      gtCells.push({ col: 11 + idx, type: 'n', value: mVal || 0, style: S.TOTAL_NUM });
    });
  }
  rows.push({ height: 24, cells: gtCells });
  merges.push(`A${gtRow}:C${gtRow}`);

  rows.push({ height: 14, cells: [] });
  pushMergeRow(`${sig.location}, ${sig.dateText}`, S.SIGN, 17, 6, 10);
  pushMergeRow(sig.role, S.SIGN, 17, 6, 10);
  pushMergeRow('Unit Pengelola Taman Margasatwa Ragunan', S.SIGN, 17, 6, 10);
  pushMergeRow('Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,', S.SIGN, 17, 6, 10);
  rows.push({ height: 42, cells: [] });
  pushMergeRow(sig.name, S.SIGN_BOLD, 17, 6, 10);
  pushMergeRow(`NIP ${sig.nip}`, S.SIGN, 17, 6, 10);

  const baseWidths = [18, 5, 42, 18, 12, 18, 12, 18, 12, 9];
  const monthWidths = includeMonthlyCols ? Array(12).fill(15) : [];

  return {
    name: meta.sheet2Name,
    orientation: 'landscape',
    colWidths: [...baseWidths, ...monthWidths],
    rows,
    merges
  };
};

const buildSheet3XlsxDef = (reportData, sig) => {
  const { meta, sheet3 } = reportData;
  const rows = [];
  const merges = [];

  const pushMergeRow = (text, style, height, startCol = 1, endCol = 6) => {
    const r = rows.length + 1;
    const cells = [{ col: startCol, type: 's', value: text, style }];
    if (style !== S.TITLE && style !== S.SUBTITLE && style !== S.SIGN && style !== S.SIGN_BOLD) {
      fillMergedCells(cells, startCol + 1, endCol, style);
    }
    rows.push({ height, cells });
    if (endCol > startCol) merges.push(`${colIndexToLetter(startCol)}${r}:${colIndexToLetter(endCol)}${r}`);
  };

  pushMergeRow('UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN', S.TITLE, 22);
  pushMergeRow(`REALISASI PENDAPATAN ${meta.periodRangeText}`, S.SUBTITLE, 18);
  rows.push({ height: 10, cells: [] });

  rows.push({
    height: 24,
    cells: [
      { col: 1, type: 's', value: 'NO', style: S.HDR_BLUE },
      { col: 2, type: 's', value: 'KODE REKENING', style: S.HDR_BLUE },
      { col: 3, type: 's', value: 'URAIAN', style: S.HDR_BLUE },
      { col: 4, type: 's', value: `APBD ${meta.year} (Rp.)`, style: S.HDR_BLUE },
      { col: 5, type: 's', value: 'REALISASI (Rp.)', style: S.HDR_YELLOW },
      { col: 6, type: 's', value: '%', style: S.HDR_YELLOW }
    ]
  });

  const rs = sheet3.retribusiSummary;
  rows.push({
    height: 21,
    cells: [
      { col: 1, type: 's', value: rs.no, style: S.GROUP_CENTER },
      { col: 2, type: 's', value: rs.kode, style: S.GROUP_TEXT },
      { col: 3, type: 's', value: rs.name, style: S.GROUP_TEXT },
      { col: 4, type: 'n', value: rs.apbd, style: S.GROUP_NUM },
      { col: 5, type: 'n', value: rs.realisasi, style: S.GROUP_NUM },
      { col: 6, type: 'n', value: Number((rs.persen || 0).toFixed(2)), style: S.GROUP_PCT }
    ]
  });

  sheet3.retribusiRows.forEach((r) => {
    rows.push({
      height: 22,
      cells: [
        { col: 1, type: 's', value: r.no, style: S.TEXT_CENTER },
        { col: 2, type: 's', value: r.kode, style: S.TEXT },
        { col: 3, type: 's', value: r.name, style: S.TEXT },
        { col: 4, type: 'n', value: r.apbd, style: S.NUM },
        { col: 5, type: 'n', value: r.realisasi, style: S.NUM },
        { col: 6, type: 'n', value: Number((r.persen || 0).toFixed(2)), style: S.PCT }
      ]
    });
  });

  const bs = sheet3.bludSummary;
  rows.push({
    height: 21,
    cells: [
      { col: 1, type: 's', value: bs.no, style: S.GROUP_CENTER },
      { col: 2, type: 's', value: bs.kode, style: S.GROUP_TEXT },
      { col: 3, type: 's', value: bs.name, style: S.GROUP_TEXT },
      { col: 4, type: 'n', value: bs.apbd, style: S.GROUP_NUM },
      { col: 5, type: 'n', value: bs.realisasi, style: S.GROUP_NUM },
      { col: 6, type: 'n', value: Number((bs.persen || 0).toFixed(2)), style: S.GROUP_PCT }
    ]
  });

  sheet3.bludRows.forEach((r) => {
    rows.push({
      height: 21,
      cells: [
        { col: 1, type: 's', value: r.no, style: S.TEXT_CENTER },
        { col: 2, type: 's', value: r.kode, style: S.TEXT },
        { col: 3, type: 's', value: r.name, style: S.TEXT },
        { col: 4, type: 'n', value: r.apbd, style: S.NUM },
        { col: 5, type: 'n', value: r.realisasi, style: S.NUM },
        { col: 6, type: 'n', value: Number((r.persen || 0).toFixed(2)), style: S.PCT }
      ]
    });
  });

  const tot = sheet3.total;
  const totRow = rows.length + 1;
  rows.push({
    height: 24,
    cells: [
      { col: 1, type: 's', value: 'TOTAL', style: S.TOTAL_TEXT },
      { col: 2, type: 's', value: '', style: S.TOTAL_TEXT },
      { col: 3, type: 's', value: '', style: S.TOTAL_TEXT },
      { col: 4, type: 'n', value: tot.apbd, style: S.TOTAL_NUM },
      { col: 5, type: 'n', value: tot.realisasi, style: S.TOTAL_NUM },
      { col: 6, type: 'n', value: Number((tot.persen || 0).toFixed(2)), style: S.TOTAL_PCT }
    ]
  });
  merges.push(`A${totRow}:C${totRow}`);

  rows.push({ height: 16, cells: [] });
  pushMergeRow(`${sig.location}, ${sig.dateText}`, S.SIGN, 17, 4, 6);
  pushMergeRow(sig.role, S.SIGN, 17, 4, 6);
  pushMergeRow('Unit Pengelola Taman Margasatwa Ragunan', S.SIGN, 17, 4, 6);
  rows.push({ height: 42, cells: [] });
  pushMergeRow(sig.name, S.SIGN_BOLD, 17, 4, 6);
  pushMergeRow(`NIP ${sig.nip}`, S.SIGN, 17, 4, 6);

  return {
    name: meta.sheet3Name,
    orientation: 'portrait',
    colWidths: [6, 22, 48, 20, 20, 10],
    rows,
    merges
  };
};

export const getSingleSheetFileBaseName = (sheetKey, reportData) => {
  const meta = reportData?.meta || {};
  const range = meta.periodRangeText || meta.year || '2026';
  if (sheetKey === 'sheet1') return sanitizeFilename(`REALISASI Sheet1 ${meta.sheet1Name || 'TH'} (${range})`);
  if (sheetKey === 'sheet2') return sanitizeFilename(`REALISASI Sheet2 ${meta.sheet2Name || 'Rincian'} (${range})`);
  return sanitizeFilename(`REALISASI Sheet3 Ringkasan APBD (${range})`);
};

/**
 * Menghasilkan bytes file .xlsx asli (Uint8Array) untuk salah satu sheet (sheet1 | sheet2 | sheet3).
 */
export const buildRealisasiSingleSheetXlsxBytes = (
  sheetKey,
  reportData,
  signatures = {},
  { includeMonthlyCols = true } = {}
) => {
  if (!reportData) return null;
  const sig = resolveSignature(signatures);
  let sheetDef = null;
  if (sheetKey === 'sheet1') sheetDef = buildSheet1XlsxDef(reportData, sig);
  else if (sheetKey === 'sheet2') sheetDef = buildSheet2XlsxDef(reportData, sig, { includeMonthlyCols });
  else sheetDef = buildSheet3XlsxDef(reportData, sig);
  return buildXlsxBytes([sheetDef]);
};

/**
 * Mengunduh file .xlsx asli untuk satu laporan terpilih (Sheet 1, Sheet 2, atau Sheet 3).
 */
export const exportRealisasiSingleSheetXlsx = (
  sheetKey,
  reportData,
  signatures = {},
  options = { includeMonthlyCols: true }
) => {
  const bytes = buildRealisasiSingleSheetXlsxBytes(sheetKey, reportData, signatures, options);
  if (!bytes) return;
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${getSingleSheetFileBaseName(sheetKey, reportData)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ============================================================================
// 2. PEMBANGUN HTML & EKSPOR PDF SIAP CETAK PER SHEET
// ============================================================================

const buildSignatureBlockHtml = (sig, { showDinas = true } = {}) => `
  <div style="display:flex;justify-content:flex-end;margin-top:20px;padding-right:12px;padding-bottom:10px;page-break-inside:avoid;">
    <div style="text-align:center;min-width:250px;font-size:10px;line-height:1.5;color:#0f172a;">
      <div>${escHtml(sig.location)}, ${escHtml(sig.dateText)}</div>
      <div style="font-weight:700;">${escHtml(sig.role)}</div>
      <div>Unit Pengelola Taman Margasatwa Ragunan</div>
      ${showDinas ? '<div>Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,</div>' : ''}
      <div style="height:52px;"></div>
      <div>
        <span style="font-weight:700;display:inline-block;border-bottom:1px solid #0f172a;padding-bottom:2px;margin-bottom:4px;">${escHtml(sig.name)}</span>
      </div>
      <div style="font-size:9.5px;">NIP ${escHtml(sig.nip)}</div>
    </div>
  </div>
`;

export const buildRealisasiSingleSheetPdfHtml = (
  sheetKey,
  reportData,
  signatures = {},
  { includeMonthlyCols = false } = {}
) => {
  const { meta, sheet1, sheet2, sheet3 } = reportData;
  const sig = resolveSignature(signatures);

  const baseCss = `
    font-family: Arial, Helvetica, sans-serif;
    color: #0f172a;
    background: #ffffff;
    box-sizing: border-box;
  `;

  if (sheetKey === 'sheet1') {
    const t = sheet1.totals;
    const bodyRows = sheet1.rows
      .map(
        (r) => `
      <tr>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:center;">${r.no}</td>
        <td style="border:1px solid #94a3b8;padding:3px 5px;font-weight:600;">${escHtml(r.bulan)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.dewasa)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.anak)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.rombDewasa)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.rombAnak)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;font-weight:700;background:#eff6ff;">${fmtNum(r.jmlPengunjung)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.gol1)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.gol2)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.gol3)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.motor)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${fmtNum(r.sepeda)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;font-weight:700;background:#eff6ff;">${fmtNum(r.jmlKendaraan)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${formatRp(r.pendapatanRetribusi)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${formatRp(r.kerjasama)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${formatRp(r.jasaGiro)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${formatRp(r.pengembanganUsaha)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 5px;text-align:right;font-weight:700;background:#ecfdf5;">${formatRp(r.totalPendapatan)}</td>
      </tr>`
      )
      .join('');

    return `
      <div style="${baseCss}width:1020px;padding:12px 14px 16px 14px;">
        <div style="text-align:center;margin-bottom:12px;line-height:1.45;">
          <div style="font-size:12.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.2px;">DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${escHtml(meta.periodRangeText)}</div>
          <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
          <div style="font-size:10px;font-weight:600;text-transform:uppercase;color:#334155;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:7.8px;line-height:1.3;">
          <thead>
            <tr style="background:#dce6f1;font-weight:700;">
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 2px 1px 2px;text-align:center;vertical-align:bottom;">NO.</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 4px 1px 4px;text-align:left;vertical-align:bottom;">BULAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;vertical-align:bottom;">DEWASA</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;vertical-align:bottom;">ANAK</th>
              <th colspan="2" style="border:1px solid #64748b;padding:4px 3px;text-align:center;">ROMBONGAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#bfdbfe;vertical-align:bottom;">JML</th>
              <th colspan="5" style="border:1px solid #64748b;padding:4px 3px;text-align:center;">KENDARAAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#bfdbfe;vertical-align:bottom;">JML</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#fef3c7;vertical-align:bottom;">PENDAPATAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#fef3c7;vertical-align:bottom;">KERJA SAMA</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#fef3c7;vertical-align:bottom;">JASA</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#fef3c7;vertical-align:bottom;">PENGEMBANGAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#d1fae5;vertical-align:bottom;">TOTAL</th>
            </tr>
            <tr style="background:#dce6f1;font-weight:700;">
              <th style="border:1px solid #64748b;border-top:none;padding:1px 2px 5px 2px;">&nbsp;</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 4px 5px 4px;">&nbsp;</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;">&nbsp;</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;">&nbsp;</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">DEWASA</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">ANAK</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#bfdbfe;text-align:center;vertical-align:top;">PENGUNJUNG</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">GOL I</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">GOL II</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">GOL III</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">MOTOR</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">SEPEDA</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#bfdbfe;text-align:center;vertical-align:top;">KENDARAAN</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#fef3c7;text-align:center;vertical-align:top;">RETRIBUSI (Rp.)</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#fef3c7;text-align:center;vertical-align:top;">PIHAK KETIGA</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#fef3c7;text-align:center;vertical-align:top;">GIRO</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#fef3c7;text-align:center;vertical-align:top;">USAHA</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#d1fae5;text-align:center;vertical-align:top;">PENDAPATAN (Rp.)</th>
            </tr>
          </thead>
          <tbody>
            ${bodyRows}
            <tr style="background:#d1fae5;font-weight:800;">
              <td colspan="2" style="border:1px solid #64748b;padding:4px;text-align:center;">JUMLAH</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.dewasa)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.anak)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.rombDewasa)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.rombAnak)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.jmlPengunjung)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.gol1)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.gol2)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.gol3)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.motor)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.sepeda)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtNum(t.jmlKendaraan)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${formatRp(t.pendapatanRetribusi)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${formatRp(t.kerjasama)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${formatRp(t.jasaGiro)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${formatRp(t.pengembanganUsaha)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${formatRp(t.totalPendapatan)}</td>
            </tr>
          </tbody>
        </table>
        ${buildSignatureBlockHtml(sig, { showDinas: true })}
      </div>
    `;
  }

  if (sheetKey === 'sheet2') {
    const colCount = includeMonthlyCols ? 22 : 10;
    const containerWidth = includeMonthlyCols ? '1440px' : '1020px';
    const tableFont = includeMonthlyCols ? '7.2px' : '8.5px';

    const renderRow = (row, { kode, no, name, hasVol = true, isGroup = false }) => {
      const bg = isGroup ? 'background:#e8f0fe;font-weight:700;' : '';
      const diffColor = isGroup ? '' : row.selisihRp < 0 ? 'color:#b91c1c;' : 'color:#047857;';
      const monthCells = includeMonthlyCols
        ? (row.monthlyRp || Array(12).fill(0))
            .map((mv) => `<td style="border:1px solid #94a3b8;padding:2.5px 3px;text-align:right;${bg}">${formatRp(mv)}</td>`)
            .join('')
        : '';

      return `
        <tr style="page-break-inside:avoid;">
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;${bg}">${escHtml(kode || '')}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 3px;text-align:center;${bg}">${escHtml(no || '')}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;${bg}">${escHtml(name || '')}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${bg}">${formatRp(row.rencanaRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${bg}">${hasVol ? fmtVol(row.rencanaVol) : '-'}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${bg}">${formatRp(row.realisasiRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${bg}">${hasVol ? fmtVol(row.realisasiVol) : '-'}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${bg}${diffColor}">${formatRp(row.selisihRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${bg}">${hasVol ? fmtVol(row.selisihVol) : '-'}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${bg}">${fmtPct(row.persen)}</td>
          ${monthCells}
        </tr>`;
    };

    const parts = [];
    parts.push(
      renderRow(sheet2.retribusiTotal, {
        kode: '4.1.02.02',
        no: 'A',
        name: 'Pendapatan Retribusi Jasa Usaha',
        hasVol: true,
        isGroup: true
      })
    );

    sheet2.retribusiGroups.forEach((grp) => {
      parts.push(
        renderRow(grp, {
          kode: grp.kode,
          no: grp.no,
          name: grp.name,
          hasVol: true,
          isGroup: true
        })
      );
      grp.items.forEach((it) => {
        if (it.sectionLabel) {
          parts.push(
            `<tr><td colspan="2" style="border:1px solid #94a3b8;background:#f8fafc;"></td><td colspan="${colCount - 2}" style="border:1px solid #94a3b8;padding:2.5px 4px;font-weight:700;font-style:italic;background:#f8fafc;">${escHtml(it.sectionLabel)}</td></tr>`
          );
        }
        if (it.subGroupLabel) {
          parts.push(
            `<tr><td colspan="2" style="border:1px solid #94a3b8;background:#f8fafc;"></td><td colspan="${colCount - 2}" style="border:1px solid #94a3b8;padding:2.5px 4px;font-style:italic;background:#f8fafc;">${escHtml(it.subGroupLabel)}</td></tr>`
          );
        }
        parts.push(
          renderRow(it, {
            kode: it.subKode,
            no: it.no,
            name: it.name,
            hasVol: it.tarif > 0,
            isGroup: false
          })
        );
      });
    });

    sheet2.bludGroups.forEach((bg) => {
      parts.push(
        renderRow(bg, {
          kode: bg.kode,
          no: bg.letter,
          name: bg.name,
          hasVol: false,
          isGroup: true
        })
      );
    });

    const gt = sheet2.grandTotal;
    const gtMonthCells = includeMonthlyCols
      ? gt.monthlyRp
          .map((mv) => `<td style="border:1px solid #64748b;padding:3.5px 3px;text-align:right;">${formatRp(mv)}</td>`)
          .join('')
      : '';

    const monthHeaders1 = includeMonthlyCols
      ? REALISASI_MONTH_SHORT.map(
          (m) => `<th style="border:1px solid #64748b;border-bottom:none;padding:4px 3px 1px 3px;background:#dce6f1;text-align:center;">${m.toUpperCase()}</th>`
        ).join('')
      : '';
    const monthHeaders2 = includeMonthlyCols
      ? REALISASI_MONTH_SHORT.map(
          () => `<th style="border:1px solid #64748b;border-top:none;padding:1px 3px 4px 3px;background:#dce6f1;text-align:center;font-weight:600;">(Rp.)</th>`
        ).join('')
      : '';

    return `
      <div style="${baseCss}width:${containerWidth};padding:10px 14px 16px 14px;">
        <div style="text-align:center;margin-bottom:10px;line-height:1.45;">
          <div style="font-size:12.5px;font-weight:800;text-transform:uppercase;">DATA REALISASI PENDAPATAN DARI ${escHtml(meta.periodRangeSheet2)}</div>
          <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA</div>
          <div style="font-size:10px;font-weight:600;text-transform:uppercase;color:#334155;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:${tableFont};line-height:1.3;">
          <thead>
            <tr style="background:#dce6f1;font-weight:700;">
              <th style="border:1px solid #64748b;border-bottom:none;padding:4px 3px 1px 3px;width:96px;text-align:center;vertical-align:bottom;">KODE</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:4px 2px 1px 2px;width:24px;text-align:center;vertical-align:bottom;">NO</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:4px 5px 1px 5px;text-align:left;vertical-align:bottom;">URAIAN</th>
              <th colspan="2" style="border:1px solid #64748b;padding:4px 3px;text-align:center;">RENCANA</th>
              <th colspan="2" style="border:1px solid #64748b;padding:4px 3px;background:#fef3c7;text-align:center;">REALISASI</th>
              <th colspan="2" style="border:1px solid #64748b;padding:4px 3px;text-align:center;">KURANG / LEBIH</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:4px 3px 1px 3px;background:#fef3c7;width:46px;text-align:center;vertical-align:bottom;">%</th>
              ${monthHeaders1}
            </tr>
            <tr style="background:#dce6f1;font-weight:700;">
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 4px 3px;text-align:center;vertical-align:top;">REKENING</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 2px 4px 2px;">&nbsp;</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 5px 4px 5px;">&nbsp;</th>
              <th style="border:1px solid #64748b;padding:3px;background:#eff6ff;text-align:center;">( Rp. )</th>
              <th style="border:1px solid #64748b;padding:3px;background:#eff6ff;text-align:center;">Volume</th>
              <th style="border:1px solid #64748b;padding:3px;background:#fef9c3;text-align:center;">( Rp. )</th>
              <th style="border:1px solid #64748b;padding:3px;background:#fef9c3;text-align:center;">Volume</th>
              <th style="border:1px solid #64748b;padding:3px;background:#eff6ff;text-align:center;">( Rp. )</th>
              <th style="border:1px solid #64748b;padding:3px;background:#eff6ff;text-align:center;">Volume</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 4px 3px;background:#fef3c7;">&nbsp;</th>
              ${monthHeaders2}
            </tr>
          </thead>
          <tbody>
            ${parts.join('')}
            <tr style="background:#d1fae5;font-weight:800;">
              <td colspan="3" style="border:1px solid #64748b;padding:4px;text-align:center;">JUMLAH PENDAPATAN BLUD</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${formatRp(gt.rencanaRp)}</td>
              <td style="border:1px solid #64748b;padding:4px;"></td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${formatRp(gt.realisasiRp)}</td>
              <td style="border:1px solid #64748b;padding:4px;"></td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${formatRp(gt.selisihRp)}</td>
              <td style="border:1px solid #64748b;padding:4px;"></td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${fmtPct(gt.persen)}</td>
              ${gtMonthCells}
            </tr>
          </tbody>
        </table>
        ${buildSignatureBlockHtml(sig, { showDinas: true })}
      </div>
    `;
  }

  // SHEET 3: Ringkasan APBD (A4 Portrait)
  const rs = sheet3.retribusiSummary;
  const bs = sheet3.bludSummary;
  const tot = sheet3.total;

  const rRows = sheet3.retribusiRows
    .map(
      (r) => `
    <tr>
      <td style="border:1px solid #94a3b8;padding:6px 5px;text-align:center;">${escHtml(r.no)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;font-family:monospace;">${escHtml(r.kode)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;">${escHtml(r.name)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;">${formatRp(r.apbd)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:600;">${formatRp(r.realisasi)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:700;">${fmtPct(r.persen)}</td>
    </tr>`
    )
    .join('');

  const bRows = sheet3.bludRows
    .map(
      (r) => `
    <tr>
      <td style="border:1px solid #94a3b8;padding:6px 5px;text-align:center;">${escHtml(r.no)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;font-family:monospace;">${escHtml(r.kode)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;">${escHtml(r.name)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;">${formatRp(r.apbd)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:600;">${formatRp(r.realisasi)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:700;">${fmtPct(r.persen)}</td>
    </tr>`
    )
    .join('');

  return `
    <div style="${baseCss}width:690px;padding:12px 14px 18px 14px;">
      <div style="text-align:center;margin-bottom:14px;line-height:1.45;">
        <div style="font-size:13px;font-weight:800;text-transform:uppercase;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#1e293b;">REALISASI PENDAPATAN ${escHtml(meta.periodRangeText)}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:9.5px;line-height:1.35;">
        <thead>
          <tr style="background:#dce6f1;font-weight:700;">
            <th style="border:1px solid #64748b;padding:7px 4px;width:28px;text-align:center;">NO</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:116px;text-align:left;">KODE REKENING</th>
            <th style="border:1px solid #64748b;padding:7px 6px;text-align:left;">URAIAN</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:100px;text-align:right;">APBD ${meta.year}</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:100px;text-align:right;background:#fef3c7;">REALISASI</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:52px;text-align:right;background:#fef3c7;">%</th>
          </tr>
        </thead>
        <tbody>
          <tr style="background:#e8f0fe;font-weight:700;">
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:center;">${escHtml(rs.no)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;font-family:monospace;">${escHtml(rs.kode)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;">${escHtml(rs.name)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${formatRp(rs.apbd)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${formatRp(rs.realisasi)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${fmtPct(rs.persen)}</td>
          </tr>
          ${rRows}
          <tr style="background:#e8f0fe;font-weight:700;">
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:center;">${escHtml(bs.no)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;font-family:monospace;">${escHtml(bs.kode)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;">${escHtml(bs.name)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${formatRp(bs.apbd)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${formatRp(bs.realisasi)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${fmtPct(bs.persen)}</td>
          </tr>
          ${bRows}
          <tr style="background:#d1fae5;font-weight:800;">
            <td colspan="3" style="border:1px solid #64748b;padding:7px 6px;text-align:center;">TOTAL</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${formatRp(tot.apbd)}</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${formatRp(tot.realisasi)}</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${fmtPct(tot.persen)}</td>
          </tr>
        </tbody>
      </table>
      ${buildSignatureBlockHtml(sig, { showDinas: false })}
    </div>
  `;
};

/**
 * Mengunduh PDF siap cetak untuk salah satu dari 3 laporan Realisasi (Sheet 1, Sheet 2, atau Sheet 3).
 */
export const exportRealisasiSingleSheetPdf = async (
  sheetKey,
  reportData,
  signatures = {},
  { includeMonthlyCols = false } = {}
) => {
  if (!reportData || typeof document === 'undefined') return;
  const html = buildRealisasiSingleSheetPdfHtml(sheetKey, reportData, signatures, { includeMonthlyCols });
  const filename = `${getSingleSheetFileBaseName(sheetKey, reportData)}.pdf`;
  const isPortrait = sheetKey === 'sheet3';
  const paperFormat = sheetKey === 'sheet2' && includeMonthlyCols ? 'a3' : 'a4';
  const captureWidthPx = isPortrait ? 690 : sheetKey === 'sheet2' && includeMonthlyCols ? 1440 : 1020;

  // Gunakan html2pdf.js pada stage in-flow di (0, 0) langsung di bawah document.body
  // (tanpa position:fixed / overflow:auto / left:-10000px) agar html2canvas selalu
  // menangkap seluruh isi tabel dengan presisi dan tidak pernah menghasilkan halaman putih kosong.
  if (typeof window !== 'undefined' && typeof window.html2pdf === 'function') {
    const prevScrollX = window.scrollX || window.pageXOffset || 0;
    const prevScrollY = window.scrollY || window.pageYOffset || 0;

    const veil = document.createElement('div');
    veil.id = 'tmr-pdf-veil';
    veil.setAttribute('data-html2canvas-ignore', 'true');
    veil.style.cssText =
      'position:fixed;inset:0;z-index:999998;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;pointer-events:auto;';
    const badge = document.createElement('div');
    badge.style.cssText =
      'background:#0f172a;color:#ffffff;font-family:Arial,sans-serif;font-size:13px;font-weight:700;padding:12px 20px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,0.35);';
    badge.textContent = 'Sedang membuat dokumen PDF, mohon tunggu...';
    veil.appendChild(badge);

    const stage = document.createElement('div');
    stage.style.cssText = `position:absolute;top:0;left:0;z-index:999997;background:#ffffff;width:${captureWidthPx}px;margin:0;padding:0;box-sizing:border-box;`;
    stage.innerHTML = html;

    document.body.appendChild(stage);
    document.body.appendChild(veil);

    try {
      window.scrollTo(0, 0);
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 100)))
      );

      const targetEl = stage.firstElementChild || stage;
      const rect = targetEl.getBoundingClientRect();
      const targetW = Math.ceil(rect.width || captureWidthPx);
      const targetH = Math.ceil(rect.height || targetEl.scrollHeight || 800);

      await window
        .html2pdf()
        .set({
          margin: [8, 8, 8, 8],
          filename,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            backgroundColor: '#ffffff',
            scrollX: 0,
            scrollY: 0,
            x: 0,
            y: 0,
            width: targetW,
            height: targetH,
            windowWidth: targetW + 40,
            windowHeight: targetH + 40,
            onclone: (clonedDoc) => {
              const v = clonedDoc.getElementById('tmr-pdf-veil');
              if (v) v.remove();
            }
          },
          jsPDF: {
            unit: 'mm',
            format: paperFormat,
            orientation: isPortrait ? 'portrait' : 'landscape'
          },
          pagebreak: { mode: ['css', 'legacy'] }
        })
        .from(targetEl)
        .save();
    } finally {
      if (veil.parentNode) veil.parentNode.removeChild(veil);
      if (stage.parentNode) stage.parentNode.removeChild(stage);
      window.scrollTo(prevScrollX, prevScrollY);
    }
    return;
  }

  // Fallback elegan: buka dialog Print-to-PDF browser secara aman
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) {
    alert('Popup diblokir browser. Izinkan popup atau tunggu pustaka PDF selesai dimuat.');
    return;
  }
  win.opener = null;
  const doc = win.document;
  doc.title = filename;
  const style = doc.createElement('style');
  style.textContent = `@page { size: ${paperFormat.toUpperCase()} ${isPortrait ? 'portrait' : 'landscape'}; margin: 8mm; } body { margin: 0; font-family: Arial, sans-serif; }`;
  doc.head.appendChild(style);
  const wrapper = doc.createElement('div');
  wrapper.innerHTML = html;
  doc.body.appendChild(wrapper);
  setTimeout(() => {
    win.focus();
    win.print();
  }, 250);
};
