/**
 * realisasiReportHelper.js
 * Agregator 3-Sheet Laporan Realisasi Pendapatan & Pengunjung TMR:
 *  - Sheet 1 (TH YYYY): Rekap Pengunjung, Kendaraan, & Pendapatan per Bulan (Jan–Des)
 *  - Sheet 2 (Rincian Bulanan): Realisasi vs Rencana (Target) per 43 pos + Breakdown Jan–Des
 *  - Sheet 3 (Ringkasan APBD): Ringkasan 7 Kode Rekening Utama (Retribusi Jasa Usaha + BLUD Lain-Lain)
 *
 * Aturan sumber data:
 *  - Tahun 2026:
 *      • Menggunakan Rencana/Target 2026 dari baseline Excel (atau target kustom jika sudah diedit Admin).
 *      • Bulan 2026 yang sudah memiliki data STSU harian di allReports (mis. Nov, Des, dst.)
 *        dihitung otomatis secara real-time sesuai rentang dateFrom..dateTo.
 *      • Bulan 2026 yang belum memiliki input harian di allReports (Jan–Okt 2026) otomatis
 *        melanjutkan dari baseline historis file Excel "REALISASI 01 S.D 7 DESEMBER 2026.xlsx".
 *  - Tahun 2027 dan seterusnya:
 *      • 100% dihitung dari data STSU harian di allReports tanpa baseline 2026.
 *      • Target/Rencana per tahun dapat diatur bebas oleh Admin.
 */

import { getActiveItemKey } from './formatters';
import { matchMasterRekapRow, parseFormKeyToIds } from './masterRekapOrder';
import {
  REALISASI_MONTH_NAMES,
  REALISASI_MONTH_SHORT,
  RETRIBUSI_GROUPS,
  BLUD_GROUPS,
  REALISASI_ITEMS_DEF,
  DEFAULT_TARGETS_2026,
  DEFAULT_SHEET3_BLUD_OVERRIDES_2026,
  BASELINE_2026_MONTHLY
} from '../data/realisasiBaseline2026';

// Peta balik masterRowId -> realisasiItemId
const MASTER_TO_REALISASI_ID = new Map();
REALISASI_ITEMS_DEF.forEach((item) => {
  (item.masterIds || []).forEach((mid) => {
    MASTER_TO_REALISASI_ID.set(mid, item.id);
  });
});

const BULAN_INDO_TITLE = [
  '',
  'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI',
  'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'
];

const BULAN_INDO_SHORT_LOWER = [
  '',
  'jan', 'feb', 'mar', 'apr', 'mei', 'jun',
  'jul', 'agt', 'sep', 'okt', 'nov', 'des'
];

const BULAN_INDO_PROPER = [
  '',
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

const safePct = (real, target) => {
  if (!target || target <= 0) return 0;
  return (real / target) * 100;
};

const calcVolume = (rp, tarif) => {
  if (!tarif || tarif <= 0 || !rp) return 0;
  return Math.round(rp / tarif);
};

const formatDateIndoUpper = (ymd = '') => {
  const parts = String(ymd || '').split('-');
  if (parts.length !== 3) return ymd;
  const d = String(parseInt(parts[2], 10)).padStart(2, '0');
  const m = BULAN_INDO_TITLE[parseInt(parts[1], 10)] || parts[1];
  return `${d} ${m} ${parts[0]}`;
};

const formatShortRangeLabel = (dateFrom = '', dateTo = '') => {
  const f = String(dateFrom || '').split('-');
  const t = String(dateTo || '').split('-');
  if (f.length !== 3 || t.length !== 3) return 'Realisasi';
  const fd = parseInt(f[2], 10);
  const fm = BULAN_INDO_SHORT_LOWER[parseInt(f[1], 10)] || f[1];
  const td = parseInt(t[2], 10);
  const tm = BULAN_INDO_SHORT_LOWER[parseInt(t[1], 10)] || t[1];
  return `${fd} ${fm} s.d. ${td} ${tm}`;
};

/**
 * Mengecek apakah sebuah dokumen harian di allReports memiliki minimal satu nominal transaksi > 0.
 * Mengabaikan field metadata non-nominal seperti *_buktiUrl, *_manualReconNote, dsb.
 */
const dayHasRecordedNominal = (dayData) => {
  if (!dayData || typeof dayData !== 'object') return false;
  const docKeys = Object.keys(dayData);
  for (let i = 0; i < docKeys.length; i++) {
    const docKey = docKeys[i];
    if (docKey !== 'utama' && docKey !== 'lain' && !docKey.startsWith('lain_')) continue;
    const docData = dayData[docKey];
    if (!docData || typeof docData !== 'object') continue;
    const formData = docData.formData;
    if (!formData || typeof formData !== 'object') continue;
    const fKeys = Object.keys(formData);
    for (let j = 0; j < fKeys.length; j++) {
      const fk = fKeys[j];
      if (fk.endsWith('_buktiUrl') || fk.endsWith('_manualReconNote') || fk.endsWith('_note')) continue;
      const raw = formData[fk];
      if (typeof raw === 'number' && raw > 0) return true;
      if (typeof raw === 'string' && raw.trim() !== '') {
        const cleaned = Number(raw.replace(/[^0-9.-]/g, ''));
        if (Number.isFinite(cleaned) && cleaned > 0) return true;
      }
    }
  }
  return false;
};

/**
 * Mengembalikan tanggal terakhir (YYYY-MM-DD) pada tahun terpilih yang benar-benar sudah memiliki data input STSU (> 0).
 * - Jika hari ini 16 Desember 2026 namun data baru diinput sampai 15 Desember 2026 -> mengembalikan '2026-12-15'.
 * - Begitu data tanggal 16 Desember 2026 masuk (> 0) -> otomatis berlanjut ke '2026-12-16', dan seterusnya.
 * - Khusus tahun 2026: karena Jan–30 Nov 2026 memakai baseline resmi, minimal fallback adalah '2026-11-30'.
 */
export const getLatestRealisasiDataDate = (allReports = {}, year = 2026, fallbackToday = '') => {
  const yNum = Number(year) || 2026;
  const prefix = `${yNum}-`;
  let latestYmd = '';

  if (allReports && typeof allReports === 'object') {
    const dates = Object.keys(allReports);
    for (let i = 0; i < dates.length; i++) {
      const ymd = dates[i];
      if (!ymd || !ymd.startsWith(prefix) || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) continue;
      if (ymd <= latestYmd) continue;
      if (dayHasRecordedNominal(allReports[ymd])) {
        latestYmd = ymd;
      }
    }
  }

  if (yNum === 2026) {
    if (latestYmd && latestYmd >= '2026-11-30') return latestYmd;
    return '2026-11-30';
  }

  if (latestYmd) return latestYmd;
  if (fallbackToday && fallbackToday.startsWith(prefix)) return fallbackToday;
  return `${yNum}-12-31`;
};

/**
 * Memetakan satu entri transaksi harian (dari allReports) ke salah satu dari 43 pos Realisasi.
 */
export const mapTransactionToRealisasiId = ({
  itemName = '',
  catName = '',
  catId = '',
  itemId = '',
  itemNote = '',
  typeKey = 'utama',
  dayOfWeek = null
}) => {
  // Khusus Denda Keterlambatan selalu masuk rekening 4.1.04.16.006.00006 (Pendapatan BLUD dari Pengembangan Usaha)
  if (/\bdenda\b/i.test(`${catName} ${itemName}`)) {
    return 'blud_pengembangan';
  }

  const matched = matchMasterRekapRow({
    itemName,
    catName,
    catId,
    itemId,
    itemNote,
    typeKey,
    dayOfWeek
  });

  if (MASTER_TO_REALISASI_ID.has(matched.rowId)) {
    return MASTER_TO_REALISASI_ID.get(matched.rowId);
  }

  // Klasifikasi baris dinamis pada seksi Lain-Lain / BLUD
  const combined = `${catName} ${itemName} ${itemNote}`.toLowerCase();
  if (matched.section === 'lain') {
    if (/jasa\s*giro|jagir/i.test(combined)) return 'blud_jasa_giro';
    if (/listrik|e-?car|ecar|golf\s*car|mobil\s*listrik|sampah|paket\s*wisata|wisata\s*edukasi|bus\s*ragunan|\bdenda\b/i.test(combined)) {
      return 'blud_pengembangan';
    }
    return 'blud_kerjasama';
  }

  // Fallback untuk retribusi tak terduga (jarang terjadi)
  if (/parkir/i.test(combined)) return 'parkir_gol3';
  if (/pedagang|\bpkl\b|tikar/i.test(combined)) return dayOfWeek === 0 ? 'dagang_libur' : 'dagang_biasa';
  if (/promo/i.test(combined)) return 'promo_produk';
  if (/jasa\s*foto|juru\s*foto|retribusi\s*foto|pengambilan\s*foto|ambil\s*foto/i.test(combined) && !/satwa|pre[\s-]*wed/i.test(combined)) {
    return 'juru_foto';
  }
  if (/pemandu|guide/i.test(combined)) {
    return /(?:inggris|\beng\b)/i.test(combined) ? 'pemandu_en' : 'pemandu_id';
  }
  if (/fasilitas|sewa|panggung|lahan|gedung|foto/i.test(combined)) return 'lahan_terbuka';
  return 'blud_pengembangan';
};

/**
 * Mengambil target default untuk tahun tertentu (2026 dari Excel; 2027+ dimulai dari customTargets atau 0).
 */
export const getEffectiveRealisasiTargets = (year, customTargetsForYear = null) => {
  const yr = Number(year);
  const base = {};
  REALISASI_ITEMS_DEF.forEach((it) => {
    base[it.id] = yr === 2026 ? Number(DEFAULT_TARGETS_2026[it.id] || 0) : 0;
  });
  if (customTargetsForYear && typeof customTargetsForYear === 'object') {
    Object.keys(customTargetsForYear).forEach((k) => {
      if (k in base && customTargetsForYear[k] !== undefined && customTargetsForYear[k] !== '') {
        base[k] = Number(customTargetsForYear[k]) || 0;
      }
    });
  }
  return base;
};

/**
 * Membangun data lengkap untuk ke-3 sheet Laporan Realisasi Pendapatan & Pengunjung.
 */
export const buildRealisasiReportData = ({
  allReports = {},
  categories = [],
  year = 2026,
  dateFrom = '',
  dateTo = '',
  customTargets = {},
  useBaseline2026 = true
} = {}) => {
  const targetYear = Number(year) || 2026;
  const effFrom = dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom) ? dateFrom : `${targetYear}-01-01`;
  const effTo = dateTo && /^\d{4}-\d{2}-\d{2}$/.test(dateTo) ? dateTo : `${targetYear}-12-31`;

  const startMonth = Math.max(1, Math.min(12, parseInt(effFrom.split('-')[1], 10) || 1));
  const endMonth = Math.max(startMonth, Math.min(12, parseInt(effTo.split('-')[1], 10) || 12));

  // 1. Agregasi real-time dari allReports dalam rentang effFrom..effTo untuk tahun targetYear
  const liveMonthlyByItem = {};
  REALISASI_ITEMS_DEF.forEach((it) => {
    liveMonthlyByItem[it.id] = Array(12).fill(0);
  });
  const liveMonthHasData = Array(12).fill(false);

  const catById = new Map();
  (categories || []).forEach((c) => {
    if (c && c.id) catById.set(c.id, c);
  });

  Object.keys(allReports || {}).forEach((dateStr) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;
    if (!dateStr.startsWith(`${targetYear}-`)) return;
    if (dateStr < effFrom || dateStr > effTo) return;

    const parts = dateStr.split('-');
    const mIdx = parseInt(parts[1], 10) - 1;
    if (mIdx < 0 || mIdx > 11) return;

    const dtObj = new Date(Number(parts[0]), mIdx, Number(parts[2]));
    const dayOfWeek = dtObj.getDay();
    const dayAll = allReports[dateStr];
    if (!dayAll || typeof dayAll !== 'object') return;

    Object.keys(dayAll).forEach((typeKey) => {
      const typeData = dayAll[typeKey];
      if (!typeData || !typeData.formData || typeof typeData.formData !== 'object') return;

      const activeItemByKey = new Map();
      if (Array.isArray(typeData.activeItems)) {
        typeData.activeItems.forEach((ai) => {
          if (!ai) return;
          const aItemId = ai.itemId || ai.id || 'direct';
          const aKey = getActiveItemKey(
            ai.catId,
            aItemId,
            ai.isSusulan,
            ai.validDate,
            ai.itemDate,
            ai.itemNote
          );
          activeItemByKey.set(aKey, ai);
        });
      }

      Object.keys(typeData.formData).forEach((formKey) => {
        const val = Number(typeData.formData[formKey]) || 0;
        if (val <= 0) return;

        const matchedActive = activeItemByKey.get(formKey);
        let catId = matchedActive?.catId || '';
        let itemId = matchedActive ? (matchedActive.itemId || matchedActive.id || 'direct') : '';

        if (!catId || !itemId) {
          const parsed = parseFormKeyToIds(formKey, categories);
          if (!catId) catId = parsed.catId;
          if (!itemId) itemId = parsed.itemId;
        }
        if (!catId) return;

        const cat = catById.get(catId);
        const catName = cat ? cat.name : 'Sumber Lain';
        let itemName = '';
        if (itemId === 'direct') {
          itemName = matchedActive?.name || catName;
        } else {
          const itemInfo = cat?.items?.find((i) => i.id === itemId);
          itemName = itemInfo ? itemInfo.name : (matchedActive?.name || '');
        }

        let itemNote = matchedActive?.itemNote || '';
        if (!itemNote && Array.isArray(matchedActive?.bankAllocations) && matchedActive.bankAllocations.length > 0) {
          itemNote = matchedActive.bankAllocations
            .map((ba) => ba.tenant || ba.desc)
            .filter(Boolean)
            .join(', ');
        }

        const realisasiId = mapTransactionToRealisasiId({
          itemName,
          catName,
          catId,
          itemId,
          itemNote,
          typeKey,
          dayOfWeek
        });

        if (liveMonthlyByItem[realisasiId]) {
          liveMonthlyByItem[realisasiId][mIdx] += val;
          liveMonthHasData[mIdx] = true;
        }
      });
    });
  });

  // 2. Tentukan sumber per bulan (Jan..Des):
  //    - Di luar rentang startMonth..endMonth => 0 (out_of_range)
  //    - Tahun 2026 bulan Jan–Nov (monthNo <= 11): terkunci persis mengikuti data resmi s.d. 30 November 2026
  //      dari file "realisasi s.d november 2026.xlsx" agar tidak terganggu input parsial/uji coba sebelumnya.
  //    - Tahun 2026 bulan Desember (monthNo === 12) & seluruh tahun 2027+:
  //      100% diambil secara otomatis & real-time dari data STSU harian di aplikasi (allReports).
  const finalMonthlyByItem = {};
  REALISASI_ITEMS_DEF.forEach((it) => {
    finalMonthlyByItem[it.id] = Array(12).fill(0);
  });

  const monthSources = Array(12).fill('empty');

  for (let m = 0; m < 12; m++) {
    const monthNo = m + 1;
    if (monthNo < startMonth || monthNo > endMonth) {
      monthSources[m] = 'out_of_range';
      continue;
    }

    if (targetYear === 2026 && useBaseline2026 && monthNo <= 11) {
      monthSources[m] = 'baseline2026';
      REALISASI_ITEMS_DEF.forEach((it) => {
        const arr = BASELINE_2026_MONTHLY[it.id];
        finalMonthlyByItem[it.id][m] = Array.isArray(arr) ? Number(arr[m] || 0) : 0;
      });
    } else if (liveMonthHasData[m]) {
      monthSources[m] = 'live';
      REALISASI_ITEMS_DEF.forEach((it) => {
        finalMonthlyByItem[it.id][m] = liveMonthlyByItem[it.id][m];
      });
    } else {
      monthSources[m] = 'empty';
    }
  }

  // 3. Resolusi Target / Rencana untuk tahun berjalan
  const yearCustomTargets = customTargets?.[String(targetYear)] || null;
  const effectiveTargets = getEffectiveRealisasiTargets(targetYear, yearCustomTargets);

  // 4. Susun SHEET 2 (Rincian per Pos + Breakdown Bulanan Jan–Des)
  const itemRowsMap = {};
  REALISASI_ITEMS_DEF.forEach((def) => {
    const monthlyRp = finalMonthlyByItem[def.id];
    const monthlyVol = monthlyRp.map((rp) => (def.tarif > 0 ? calcVolume(rp, def.tarif) : 0));
    const realisasiRp = monthlyRp.reduce((a, b) => a + b, 0);
    const realisasiVol = def.tarif > 0 ? calcVolume(realisasiRp, def.tarif) : 0;
    const rencanaRp = Number(effectiveTargets[def.id] || 0);
    const rencanaVol = def.tarif > 0 ? calcVolume(rencanaRp, def.tarif) : 0;
    const selisihRp = realisasiRp - rencanaRp;
    const selisihVol = def.tarif > 0 ? Math.round(realisasiVol - rencanaVol) : 0;
    const persen = safePct(realisasiRp, rencanaRp);

    itemRowsMap[def.id] = {
      ...def,
      rencanaRp,
      rencanaVol,
      realisasiRp,
      realisasiVol,
      selisihRp,
      selisihVol,
      persen,
      monthlyRp,
      monthlyVol
    };
  });

  const sumItems = (items) => {
    const monthlyRp = Array(12).fill(0);
    const monthlyVol = Array(12).fill(0);
    let rencanaRp = 0;
    let rencanaVol = 0;
    let realisasiRp = 0;
    let realisasiVol = 0;
    items.forEach((it) => {
      rencanaRp += it.rencanaRp;
      rencanaVol += it.rencanaVol;
      realisasiRp += it.realisasiRp;
      realisasiVol += it.realisasiVol;
      for (let m = 0; m < 12; m++) {
        monthlyRp[m] += it.monthlyRp[m];
        monthlyVol[m] += it.monthlyVol[m];
      }
    });
    return {
      rencanaRp,
      rencanaVol: Math.round(rencanaVol),
      realisasiRp,
      realisasiVol: Math.round(realisasiVol),
      selisihRp: realisasiRp - rencanaRp,
      selisihVol: Math.round(realisasiVol - rencanaVol),
      persen: safePct(realisasiRp, rencanaRp),
      monthlyRp,
      monthlyVol: monthlyVol.map((v) => Math.round(v))
    };
  };

  const retribusiGroupsData = RETRIBUSI_GROUPS.map((g) => {
    const items = REALISASI_ITEMS_DEF.filter((d) => d.group === g.id).map((d) => itemRowsMap[d.id]);
    return {
      ...g,
      items,
      ...sumItems(items)
    };
  });

  const retribusiTotal = sumItems(retribusiGroupsData);

  const bludGroupsData = BLUD_GROUPS.map((g) => {
    const it = itemRowsMap[g.id];
    return {
      ...g,
      ...it
    };
  });

  const bludTotal = sumItems(bludGroupsData);

  const grandTotal = {
    rencanaRp: retribusiTotal.rencanaRp + bludTotal.rencanaRp,
    realisasiRp: retribusiTotal.realisasiRp + bludTotal.realisasiRp,
    selisihRp: (retribusiTotal.realisasiRp + bludTotal.realisasiRp) - (retribusiTotal.rencanaRp + bludTotal.rencanaRp),
    persen: safePct(retribusiTotal.realisasiRp + bludTotal.realisasiRp, retribusiTotal.rencanaRp + bludTotal.rencanaRp),
    monthlyRp: Array.from({ length: 12 }, (_, m) => retribusiTotal.monthlyRp[m] + bludTotal.monthlyRp[m]),
    monthlyVol: Array.from({ length: 12 }, (_, m) => retribusiTotal.monthlyVol[m])
  };

  // 5. Susun SHEET 1 (TH YYYY — Rekap Pengunjung, Kendaraan, & Pendapatan Jan–Des)
  const sheet1Rows = REALISASI_MONTH_NAMES.map((bulanName, m) => {
    const dewasa = Math.round(itemRowsMap.dewasa.monthlyVol[m]);
    const anak = Math.round(itemRowsMap.anak.monthlyVol[m]);
    const rombDewasa = Math.round(itemRowsMap.romb_dewasa.monthlyVol[m]);
    const rombAnak = Math.round(itemRowsMap.romb_anak.monthlyVol[m]);
    const jmlPengunjung = dewasa + anak + rombDewasa + rombAnak;

    const gol1 = Math.round(itemRowsMap.parkir_gol1.monthlyVol[m]);
    const gol2 = Math.round(itemRowsMap.parkir_gol2.monthlyVol[m]);
    const gol3 = Math.round(itemRowsMap.parkir_gol3.monthlyVol[m]);
    const motor = Math.round(itemRowsMap.parkir_motor.monthlyVol[m]);
    const sepeda = Math.round(itemRowsMap.parkir_sepeda.monthlyVol[m]);
    const jmlKendaraan = gol1 + gol2 + gol3 + motor + sepeda;

    const pendapatanRetribusi = retribusiTotal.monthlyRp[m];
    const kerjasama = itemRowsMap.blud_kerjasama.monthlyRp[m];
    const jasaGiro = itemRowsMap.blud_jasa_giro.monthlyRp[m];
    const pengembanganUsaha = itemRowsMap.blud_pengembangan.monthlyRp[m];
    const totalPendapatan = pendapatanRetribusi + kerjasama + jasaGiro + pengembanganUsaha;

    return {
      no: m + 1,
      monthIndex: m,
      bulan: bulanName,
      shortMonth: REALISASI_MONTH_SHORT[m],
      source: monthSources[m],
      dewasa,
      anak,
      rombDewasa,
      rombAnak,
      jmlPengunjung,
      gol1,
      gol2,
      gol3,
      motor,
      sepeda,
      jmlKendaraan,
      pendapatanRetribusi,
      kerjasama,
      jasaGiro,
      pengembanganUsaha,
      totalPendapatan
    };
  });

  const sheet1Totals = sheet1Rows.reduce(
    (acc, r) => ({
      dewasa: acc.dewasa + r.dewasa,
      anak: acc.anak + r.anak,
      rombDewasa: acc.rombDewasa + r.rombDewasa,
      rombAnak: acc.rombAnak + r.rombAnak,
      jmlPengunjung: acc.jmlPengunjung + r.jmlPengunjung,
      gol1: acc.gol1 + r.gol1,
      gol2: acc.gol2 + r.gol2,
      gol3: acc.gol3 + r.gol3,
      motor: acc.motor + r.motor,
      sepeda: acc.sepeda + r.sepeda,
      jmlKendaraan: acc.jmlKendaraan + r.jmlKendaraan,
      pendapatanRetribusi: acc.pendapatanRetribusi + r.pendapatanRetribusi,
      kerjasama: acc.kerjasama + r.kerjasama,
      jasaGiro: acc.jasaGiro + r.jasaGiro,
      pengembanganUsaha: acc.pengembanganUsaha + r.pengembanganUsaha,
      totalPendapatan: acc.totalPendapatan + r.totalPendapatan
    }),
    {
      dewasa: 0, anak: 0, rombDewasa: 0, rombAnak: 0, jmlPengunjung: 0,
      gol1: 0, gol2: 0, gol3: 0, motor: 0, sepeda: 0, jmlKendaraan: 0,
      pendapatanRetribusi: 0, kerjasama: 0, jasaGiro: 0, pengembanganUsaha: 0, totalPendapatan: 0
    }
  );

  // 6. Susun SHEET 3 (Ringkasan Eksekutif APBD per Kode Rekening)
  // Untuk tahun 2026: jika Admin belum mengedit target BLUD, gunakan angka APBD resmi Sheet 3 (5M / 240Jt / 600Jt)
  // Jika Admin sudah mengedit target BLUD, gunakan angka kustom agar konsisten di semua sheet.
  const getSheet3BludTarget = (id) => {
    if (yearCustomTargets && yearCustomTargets[id] !== undefined && yearCustomTargets[id] !== '') {
      return Number(yearCustomTargets[id]) || 0;
    }
    if (targetYear === 2026 && DEFAULT_SHEET3_BLUD_OVERRIDES_2026[id] !== undefined) {
      return DEFAULT_SHEET3_BLUD_OVERRIDES_2026[id];
    }
    return Number(effectiveTargets[id] || 0);
  };

  const sheet3RetribusiRows = retribusiGroupsData.map((g) => ({
    no: g.no,
    kode: g.kode,
    name: g.name,
    apbd: g.rencanaRp,
    realisasi: g.realisasiRp,
    persen: safePct(g.realisasiRp, g.rencanaRp)
  }));

  const sheet3RetribusiSummary = {
    no: 'A',
    kode: '4.1.02.02',
    name: 'Pendapatan Retribusi Jasa Usaha',
    apbd: sheet3RetribusiRows.reduce((s, r) => s + r.apbd, 0),
    realisasi: sheet3RetribusiRows.reduce((s, r) => s + r.realisasi, 0)
  };
  sheet3RetribusiSummary.persen = safePct(sheet3RetribusiSummary.realisasi, sheet3RetribusiSummary.apbd);

  const sheet3BludRows = bludGroupsData.map((g) => {
    const apbd = getSheet3BludTarget(g.id);
    return {
      no: g.sheet3No,
      kode: g.kode,
      name: g.name,
      apbd,
      realisasi: g.realisasiRp,
      persen: safePct(g.realisasiRp, apbd)
    };
  });

  const sheet3BludSummary = {
    no: 'B',
    kode: '4.1.04.16',
    name: 'Lain-Lain Pendapatan Asli Daerah Yang Sah',
    apbd: sheet3BludRows.reduce((s, r) => s + r.apbd, 0),
    realisasi: sheet3BludRows.reduce((s, r) => s + r.realisasi, 0)
  };
  sheet3BludSummary.persen = safePct(sheet3BludSummary.realisasi, sheet3BludSummary.apbd);

  const sheet3Total = {
    apbd: sheet3RetribusiSummary.apbd + sheet3BludSummary.apbd,
    realisasi: sheet3RetribusiSummary.realisasi + sheet3BludSummary.realisasi
  };
  sheet3Total.persen = safePct(sheet3Total.realisasi, sheet3Total.apbd);

  // Metadata judul & nama sheet
  const endMonthProper = BULAN_INDO_PROPER[endMonth] || 'Desember';
  const shortYear = String(targetYear).slice(-2);
  const fromParts = effFrom.split('-');
  const toParts = effTo.split('-');
  const fromDay = String(parseInt(fromParts[2], 10)).padStart(2, '0');
  const fromMonthUpper = BULAN_INDO_TITLE[parseInt(fromParts[1], 10)] || '';
  const toDay = String(parseInt(toParts[2], 10)).padStart(2, '0');
  const toMonthUpper = BULAN_INDO_TITLE[parseInt(toParts[1], 10)] || '';

  return {
    meta: {
      year: targetYear,
      dateFrom: effFrom,
      dateTo: effTo,
      periodRangeText: `${fromDay} ${fromMonthUpper} S.D. ${toDay} ${toMonthUpper} ${targetYear}`,
      periodRangeSheet2: `${fromDay} ${fromMonthUpper} S.D. ${toDay} ${toMonthUpper} TAHUN ${targetYear}`,
      sheet1Name: `TH ${targetYear}`,
      sheet2Name: `${endMonthProper} ${shortYear}`,
      sheet3Name: formatShortRangeLabel(effFrom, effTo),
      monthSources,
      liveMonthCount: monthSources.filter((s) => s === 'live').length,
      baselineMonthCount: monthSources.filter((s) => s === 'baseline2026').length,
      dateToFormatted: formatDateIndoUpper(effTo)
    },
    sheet1: {
      rows: sheet1Rows,
      totals: sheet1Totals
    },
    sheet2: {
      retribusiGroups: retribusiGroupsData,
      retribusiTotal,
      bludGroups: bludGroupsData,
      bludTotal,
      grandTotal,
      itemsById: itemRowsMap
    },
    sheet3: {
      retribusiSummary: sheet3RetribusiSummary,
      retribusiRows: sheet3RetribusiRows,
      bludSummary: sheet3BludSummary,
      bludRows: sheet3BludRows,
      total: sheet3Total
    },
    effectiveTargets
  };
};
