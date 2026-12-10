/**
 * targetAnalyticsHelper.js
 * Analitik eksekutif, proyeksi pacing, target bulanan (musiman / rata-rata),
 * dan Smart Breakdown 43 pos yang tersinkronisasi 100% dengan Laporan Realisasi Pendapatan (3 Sheet).
 */

import {
  REALISASI_ITEMS_DEF,
  REALISASI_MONTH_NAMES,
  REALISASI_MONTH_SHORT,
  DEFAULT_TARGETS_2026,
  DEFAULT_SHEET3_BLUD_OVERRIDES_2026,
  BASELINE_2026_MONTHLY,
  RETRIBUSI_GROUPS,
  BLUD_GROUPS
} from '../data/realisasiBaseline2026';

// Estimasi bulan puncak Idul Fitri untuk pembobotan musiman (Jan=0 .. Des=11)
const getIdulFitriMonthIndex = (year) => {
  const y = Number(year) || 2026;
  if (y === 2024) return 3; // April
  if (y === 2025 || y === 2026 || y === 2027) return 2; // Maret
  if (y === 2028 || y === 2029) return 1; // Februari
  if (y === 2030) return 0; // Januari
  return 2;
};

/**
 * Menghasilkan 12 bobot bulanan (jumlah = 1.0) untuk memecah target tahunan ke target bulanan.
 * mode:
 *  - 'seasonal': bobot musiman TMR (Libur Sekolah Jun-Jul, Libur Akhir Tahun Des, & Lebaran)
 *  - 'even': rata-rata merata 1/12 setiap bulan
 */
export const getMonthlySeasonalityWeights = (year = 2026, mode = 'seasonal') => {
  if (mode === 'even') {
    return Array(12).fill(1 / 12);
  }
  const lebaranIdx = getIdulFitriMonthIndex(year);
  const raw = Array.from({ length: 12 }, (_, m) => {
    let w = 1.0;
    if (m === 0) w += 0.15; // Tahun baru Januari
    if (m === 5 || m === 6) w += 0.35; // Libur sekolah Juni-Juli
    if (m === 11) w += 0.45; // Libur Natal & Akhir Tahun Desember
    if (m === lebaranIdx) w += 0.65; // Puncak Libur Lebaran
    return w;
  });
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((w) => w / total);
};

/**
 * Memecah nominal target tahunan ke 12 bulan dengan total persis sama (sisa pembulatan di Des).
 */
export const distributeAnnualToMonthly = (annualAmount, weights) => {
  const total = Math.max(0, Math.round(Number(annualAmount) || 0));
  if (total === 0) return Array(12).fill(0);
  const wArr = Array.isArray(weights) && weights.length === 12 ? weights : Array(12).fill(1 / 12);
  const result = Array(12).fill(0);
  let acc = 0;
  for (let m = 0; m < 11; m++) {
    const val = Math.round(total * wArr[m]);
    result[m] = val;
    acc += val;
  }
  result[11] = Math.max(0, total - acc);
  return result;
};

/**
 * Smart Breakdown (AI): membagi Target Global Setahun ke seluruh 43 pos Realisasi Pendapatan
 * secara proporsional mengikuti struktur APBD 2026 atau komposisi realisasi historis 2026.
 * Total 43 pos dijamin persis sama dengan globalTarget hingga ke satuan rupiah.
 */
export const generateSmartRealisasiTargets = (globalTarget, mode = 'apbd2026') => {
  const targetNum = Math.max(0, Math.round(Number(globalTarget) || 0));
  const result = {};
  REALISASI_ITEMS_DEF.forEach((it) => {
    result[it.id] = 0;
  });
  if (targetNum <= 0) return result;

  // Hitung bobot masing-masing dari 43 pos
  const weights = {};
  let totalWeight = 0;

  if (mode === 'realisasi2026') {
    REALISASI_ITEMS_DEF.forEach((it) => {
      const arr = BASELINE_2026_MONTHLY[it.id];
      const w = Array.isArray(arr) ? arr.reduce((a, b) => a + Number(b || 0), 0) : 0;
      weights[it.id] = w;
      totalWeight += w;
    });
  } else {
    // Default: komposisi APBD 2026 resmi (Sheet 3 BLUD + Sheet 2 Retribusi = 102,32 M)
    REALISASI_ITEMS_DEF.forEach((it) => {
      const w =
        DEFAULT_SHEET3_BLUD_OVERRIDES_2026[it.id] !== undefined
          ? Number(DEFAULT_SHEET3_BLUD_OVERRIDES_2026[it.id])
          : Number(DEFAULT_TARGETS_2026[it.id] || 0);
      weights[it.id] = w;
      totalWeight += w;
    });
  }

  if (totalWeight <= 0) {
    result.dewasa = targetNum;
    return result;
  }

  let allocated = 0;
  let largestId = 'dewasa';
  let largestVal = -1;

  REALISASI_ITEMS_DEF.forEach((it) => {
    const w = weights[it.id] || 0;
    if (w <= 0) {
      result[it.id] = 0;
      return;
    }
    const exact = (w / totalWeight) * targetNum;
    // Bulatkan ke kelipatan 1.000 agar rapi dan bersih di laporan APBD
    const rounded = Math.round(exact / 1000) * 1000;
    result[it.id] = rounded;
    allocated += rounded;
    if (rounded > largestVal) {
      largestVal = rounded;
      largestId = it.id;
    }
  });

  // Koreksi selisih pembulatan pada pos kontributor terbesar agar total 100% presisi
  const diff = targetNum - allocated;
  result[largestId] = Math.max(0, (result[largestId] || 0) + diff);

  return result;
};

/**
 * Mengembalikan salinan Target APBD 2026 resmi (konsisten dengan Sheet 3 = Rp 102.320.000.000).
 */
export const getOfficialApbd2026Targets = () => {
  const res = {};
  REALISASI_ITEMS_DEF.forEach((it) => {
    res[it.id] =
      DEFAULT_SHEET3_BLUD_OVERRIDES_2026[it.id] !== undefined
        ? Number(DEFAULT_SHEET3_BLUD_OVERRIDES_2026[it.id])
        : Number(DEFAULT_TARGETS_2026[it.id] || 0);
  });
  return res;
};

const SHORT_CHANNEL_LABELS = {
  '4.1.02.02.009.00001': 'Tempat Rekreasi & Olahraga',
  '4.1.02.02.012.00001': 'Tempat Kegiatan Usaha / Promo',
  '4.1.02.02.014.00001': 'Tempat Khusus Parkir',
  '4.1.02.02.020.00001': 'Pemanfaatan Aset Daerah',
  '4.1.04.16.004.00001': 'BLUD Kerjasama Pihak Lain',
  '4.1.04.16.006.00001': 'BLUD Jasa Giro',
  '4.1.04.16.006.00006': 'BLUD Pengembangan Usaha'
};

const isLeapYear = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

const parseYMD = (ymd) => {
  const p = String(ymd || '').split('-').map((n) => parseInt(n, 10));
  if (p.length !== 3 || p.some(Number.isNaN)) return null;
  return new Date(p[0], p[1] - 1, p[2]);
};

const diffDaysInclusive = (d1, d2) => {
  if (!d1 || !d2) return 0;
  const ms = d2.getTime() - d1.getTime();
  return Math.max(0, Math.floor(ms / 86400000) + 1);
};

/**
 * Membangun seluruh metrik Dashboard Target & Realisasi Pendapatan
 * langsung dari output `buildRealisasiReportData()` agar 100% sinkron dengan Laporan 3 Sheet.
 */
export const buildTargetDashboardMetrics = (
  reportData,
  { monthlyMode = 'seasonal', customMonthlyTargets = null } = {}
) => {
  if (!reportData) return null;

  const { meta, sheet1, sheet2, sheet3 } = reportData;
  const year = Number(meta?.year) || 2026;
  const totalDaysInYear = isLeapYear(year) ? 366 : 365;

  const startDt = parseYMD(meta.dateFrom) || new Date(year, 0, 1);
  const endDt = parseYMD(meta.dateTo) || new Date(year, 11, 31);
  const yearEndDt = new Date(year, 11, 31);

  const daysElapsed = Math.min(totalDaysInYear, Math.max(1, diffDaysInclusive(startDt, endDt)));
  const daysRemaining = Math.max(0, Math.floor((yearEndDt.getTime() - endDt.getTime()) / 86400000));
  const timeProgressPct = (daysElapsed / totalDaysInYear) * 100;

  const totalRealisasi = Number(sheet3.total.realisasi || 0);
  const totalTarget = Number(sheet3.total.apbd || 0);
  const capaianPct = Number(sheet3.total.persen || 0);
  const selisih = totalRealisasi - totalTarget;
  const sisaTarget = Math.max(0, totalTarget - totalRealisasi);

  const avgDailyRealisasi = daysElapsed > 0 ? totalRealisasi / daysElapsed : 0;
  const requiredDailyToHitTarget = daysRemaining > 0 ? sisaTarget / daysRemaining : 0;
  const projectedYearEnd = daysElapsed > 0 ? avgDailyRealisasi * totalDaysInYear : 0;
  const projectedPct = totalTarget > 0 ? (projectedYearEnd / totalTarget) * 100 : 0;

  let statusBadge = { label: 'Target Belum Diatur', tone: 'slate', desc: 'Atur target APBD tahun ini untuk mulai memantau capaian.' };
  if (totalTarget > 0) {
    if (capaianPct >= 100) {
      statusBadge = { label: 'Target Tercapai', tone: 'emerald', desc: 'Realisasi telah melampaui target APBD tahun berjalan.' };
    } else if (capaianPct >= timeProgressPct * 0.9) {
      statusBadge = { label: 'On Track', tone: 'blue', desc: 'Laju realisasi berada di jalur pencapaian target.' };
    } else if (capaianPct >= timeProgressPct * 0.65) {
      statusBadge = { label: 'Perlu Akselerasi', tone: 'amber', desc: 'Capaian tertinggal dari proporsi waktu berjalan.' };
    } else {
      statusBadge = { label: 'Di Bawah Jalur Target', tone: 'rose', desc: 'Diperlukan dorongan signifikan untuk mengejar target APBD.' };
    }
  }

  // Hitung target bulanan total (12 bulan) berdasarkan mode musiman / rata-rata atau custom
  const weights = getMonthlySeasonalityWeights(year, monthlyMode);
  const monthlyTargetTotal =
    Array.isArray(customMonthlyTargets) && customMonthlyTargets.length === 12
      ? customMonthlyTargets.map((n) => Number(n) || 0)
      : distributeAnnualToMonthly(totalTarget, weights);

  let cumReal = 0;
  let cumTgt = 0;
  const monthlySeries = (sheet1.rows || []).map((row, m) => {
    const real = Number(row.totalPendapatan || 0);
    const tgt = Number(monthlyTargetTotal[m] || 0);
    cumReal += real;
    cumTgt += tgt;
    const isActive = row.source === 'baseline2026' || row.source === 'live';
    return {
      monthIndex: m,
      bulan: REALISASI_MONTH_NAMES[m],
      shortMonth: REALISASI_MONTH_SHORT[m],
      source: row.source,
      isActive,
      realisasi: real,
      retribusi: Number(row.pendapatanRetribusi || 0),
      blud: Number(row.kerjasama || 0) + Number(row.jasaGiro || 0) + Number(row.pengembanganUsaha || 0),
      targetBulan: tgt,
      selisihBulan: real - tgt,
      pctBulan: tgt > 0 ? (real / tgt) * 100 : 0,
      cumRealisasi: cumReal,
      cumTarget: cumTgt,
      cumPct: cumTgt > 0 ? (cumReal / cumTgt) * 100 : 0,
      pengunjung: Number(row.jmlPengunjung || 0),
      kendaraan: Number(row.jmlKendaraan || 0)
    };
  });

  const activeMonths = monthlySeries.filter((m) => m.isActive && m.realisasi > 0);
  const peakMonth =
    activeMonths.length > 0
      ? activeMonths.reduce((best, cur) => (cur.realisasi > best.realisasi ? cur : best), activeMonths[0])
      : null;
  const lowestActiveMonth =
    activeMonths.length > 0
      ? activeMonths.reduce((low, cur) => (cur.realisasi < low.realisasi ? cur : low), activeMonths[0])
      : null;
  const avgMonthlyRealisasi =
    activeMonths.length > 0
      ? activeMonths.reduce((s, m) => s + m.realisasi, 0) / activeMonths.length
      : 0;

  // 7 Kode Rekening APBD (4 Retribusi + 3 BLUD)
  const apbdChannels = [
    ...(sheet3.retribusiRows || []).map((r) => ({
      ...r,
      category: 'Retribusi',
      shortName: SHORT_CHANNEL_LABELS[r.kode] || r.name,
      selisih: Number(r.realisasi || 0) - Number(r.apbd || 0),
      shareOfRealisasi: totalRealisasi > 0 ? (Number(r.realisasi || 0) / totalRealisasi) * 100 : 0,
      shareOfTarget: totalTarget > 0 ? (Number(r.apbd || 0) / totalTarget) * 100 : 0
    })),
    ...(sheet3.bludRows || []).map((r) => ({
      ...r,
      category: 'BLUD',
      shortName: SHORT_CHANNEL_LABELS[r.kode] || r.name,
      selisih: Number(r.realisasi || 0) - Number(r.apbd || 0),
      shareOfRealisasi: totalRealisasi > 0 ? (Number(r.realisasi || 0) / totalRealisasi) * 100 : 0,
      shareOfTarget: totalTarget > 0 ? (Number(r.apbd || 0) / totalTarget) * 100 : 0
    }))
  ];

  // Rincian 43 pos dengan metadata kelompok + target efektif APBD (Sheet 3 untuk BLUD agar 100% cocok dengan KPI)
  const groupNameMap = {};
  RETRIBUSI_GROUPS.forEach((g) => {
    groupNameMap[g.id] = SHORT_CHANNEL_LABELS[g.kode] || g.name;
  });
  BLUD_GROUPS.forEach((g) => {
    groupNameMap[g.id] = SHORT_CHANNEL_LABELS[g.kode] || g.name;
  });
  const bludApbdById = {};
  (sheet3.bludRows || []).forEach((r) => {
    const matched = BLUD_GROUPS.find((g) => g.kode === r.kode);
    if (matched) bludApbdById[matched.id] = Number(r.apbd || 0);
  });

  const allItems = REALISASI_ITEMS_DEF.map((def) => {
    const row = sheet2.itemsById?.[def.id];
    const realisasiRp = Number(row?.realisasiRp || 0);
    const rencanaRp =
      def.group === 'blud' && bludApbdById[def.id] !== undefined
        ? bludApbdById[def.id]
        : Number(row?.rencanaRp || 0);
    const selisihRp = realisasiRp - rencanaRp;
    const persen = rencanaRp > 0 ? (realisasiRp / rencanaRp) * 100 : 0;
    const monthlyRp = row?.monthlyRp || Array(12).fill(0);
    const monthlyTargetRp = distributeAnnualToMonthly(rencanaRp, weights);

    return {
      ...def,
      groupLabel: def.group === 'blud' ? (groupNameMap[def.id] || 'Pendapatan BLUD') : (groupNameMap[def.group] || def.group),
      categoryType: def.group === 'blud' ? 'BLUD' : 'Retribusi',
      rencanaRp,
      rencanaVol: def.tarif > 0 ? Math.round((rencanaRp / def.tarif) * 100) / 100 : 0,
      realisasiRp,
      realisasiVol: Number(row?.realisasiVol || 0),
      selisihRp,
      persen,
      shareOfRealisasi: totalRealisasi > 0 ? (realisasiRp / totalRealisasi) * 100 : 0,
      monthlyRp,
      monthlyTargetRp
    };
  });

  const topContributors = [...allItems]
    .filter((i) => i.realisasiRp > 0)
    .sort((a, b) => b.realisasiRp - a.realisasiRp)
    .slice(0, 5);

  const overAchievers = [...allItems]
    .filter((i) => i.rencanaRp > 0 && i.persen >= 80)
    .sort((a, b) => b.persen - a.persen)
    .slice(0, 6);

  const largestGaps = [...allItems]
    .filter((i) => i.rencanaRp > 0 && i.selisihRp < 0)
    .sort((a, b) => a.selisihRp - b.selisihRp)
    .slice(0, 5);

  const targetCountActive = allItems.filter((i) => i.rencanaRp > 0).length;
  const achievedCount = allItems.filter((i) => i.rencanaRp > 0 && i.persen >= 100).length;

  return {
    year,
    totalRealisasi,
    totalTarget,
    retribusiRealisasi: Number(sheet3.retribusiSummary.realisasi || 0),
    retribusiTarget: Number(sheet3.retribusiSummary.apbd || 0),
    retribusiPct: Number(sheet3.retribusiSummary.persen || 0),
    bludRealisasi: Number(sheet3.bludSummary.realisasi || 0),
    bludTarget: Number(sheet3.bludSummary.apbd || 0),
    bludPct: Number(sheet3.bludSummary.persen || 0),
    capaianPct,
    selisih,
    sisaTarget,
    daysElapsed,
    daysRemaining,
    totalDaysInYear,
    timeProgressPct,
    avgDailyRealisasi,
    requiredDailyToHitTarget,
    projectedYearEnd,
    projectedPct,
    statusBadge,
    monthlySeries,
    peakMonth,
    lowestActiveMonth,
    avgMonthlyRealisasi,
    activeMonthCount: activeMonths.length,
    apbdChannels,
    allItems,
    topContributors,
    overAchievers,
    largestGaps,
    targetCountActive,
    achievedCount,
    totalPengunjung: Number(sheet1.totals.jmlPengunjung || 0),
    totalKendaraan: Number(sheet1.totals.jmlKendaraan || 0),
    pengunjungBreakdown: {
      dewasa: Number(sheet1.totals.dewasa || 0),
      anak: Number(sheet1.totals.anak || 0),
      rombongan: Number(sheet1.totals.rombDewasa || 0) + Number(sheet1.totals.rombAnak || 0)
    },
    kendaraanBreakdown: {
      mobil: Number(sheet1.totals.gol3 || 0),
      motor: Number(sheet1.totals.motor || 0),
      bus: Number(sheet1.totals.gol1 || 0) + Number(sheet1.totals.gol2 || 0),
      sepeda: Number(sheet1.totals.sepeda || 0)
    }
  };
};
