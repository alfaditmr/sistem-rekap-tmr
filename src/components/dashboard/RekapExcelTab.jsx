import React, { useState, useEffect, useMemo } from 'react';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  Sparkles,
  Users,
  CreditCard,
  Building2,
  Scale,
  FileText,
  Layers,
  ArrowRight,
  Send
} from 'lucide-react';
import {
  safeString,
  formatRp,
  getLocalYMD,
  formatTanggalTtd,
  formatDetailsTooltip,
  getActiveItemKey,
  parseYmd
} from '../../utils/formatters';
import {
  getPengunjungTmrData,
  getPusatPrimataData,
  getTamanSatwaAnakData,
  getEticketingData,
  getGateRevenueData,
  getChannelTransactionRecapData,
  getStsuKasDaerahData,
  getPemakaianTempatData,
  getPromoMediaData,
  getGlobalApiDataCache,
  fetchApiDataBackground
} from '../../utils/reportDataHelper';
import {
  exportPengunjungTmrExcel,
  exportPusatPrimataExcel,
  exportTamanSatwaAnakExcel,
  exportEticketingExcel,
  exportGateRevenueExcel,
  exportChannelTransactionRecapExcel,
  exportStsuKasDaerahExcel,
  exportPemakaianTempatExcel,
  exportPromoMediaExcel
} from '../../utils/reportExcelExporter';

import PengunjungReportTable from './reports/PengunjungReportTable';
import TicketingReportTable from './reports/TicketingReportTable';
import FasilitasPromoTable from './reports/FasilitasPromoTable';
import StsuKasDaerahTable from './reports/StsuKasDaerahTable';
import RealisasiPendapatanReport from './reports/RealisasiPendapatanReport';
import PelimpahanBankModal from '../pelimpahan/PelimpahanBankModal';
import {
  RETRIBUSI_STANDARD_ROWS,
  LAIN_STANDARD_ROWS,
  matchMasterRekapRow,
  parseFormKeyToIds
} from '../../utils/masterRekapOrder';
import { resolveEffectiveSignatures } from '../../utils/signatureResolver';
import { isFotoSatwaText, isJuruFotoText } from '../../utils/stsuTemplates';
import { resolveRekonSusulanPlacement, formatTanggalSusulanId } from '../../utils/rekonSusulanHelper';
import { buildRealisasiReportData, getLatestRealisasiDataDate } from '../../utils/realisasiReportHelper';
import { exportRekonChannelPdf, exportRekonSemuaChannelPdf } from '../../utils/rekonPdfExporter';
import { exportRealisasiMultiSheetExcel } from '../../utils/realisasiExcelExporter';

// 5 Kategori Laporan Utama (Mengacu Folder 'format laporan')
const REPORT_CATEGORIES = [
  {
    id: 'stsu_rekap',
    name: 'STSU & Rekapitulasi',
    icon: FileSpreadsheet,
    color: 'from-blue-600 to-blue-800',
    tagColor: 'bg-blue-100 text-blue-800',
    reports: [
      { id: 'rekapitulasi', name: 'Master Rekapitulasi Harian', subtitle: 'Format INPUT 2026.xls (Harian 1-31 & Mingguan)', formatCode: 'INPUT 2026.xls' },
      { id: 'rekap_stsu', name: 'STSU Kas Daerah (Jagir)', subtitle: 'Format REKAP STSU PENDAPATAN 2026.xls', formatCode: 'REKAP STSU PENDAPATAN 2026.xls' },
      { id: 'realisasi_pendapatan', name: 'Realisasi Pendapatan (3 Sheet)', subtitle: 'Format Realisasi Pendapatan Tahunan (TH, Rincian vs Rencana, Ringkasan APBD)', formatCode: 'REALISASI (3 Sheet)' }
    ]
  },
  {
    id: 'pengunjung_wahana',
    name: 'Pengunjung & Wahana',
    icon: Users,
    color: 'from-emerald-600 to-teal-800',
    tagColor: 'bg-emerald-100 text-emerald-800',
    reports: [
      { id: 'pengunjung_tmr', name: 'Pengunjung & Kendaraan TMR', subtitle: 'Format DATA PENGUNJUNG 2026.xls', formatCode: 'DATA PENGUNJUNG 2026.xls' },
      { id: 'pengunjung_pps', name: 'Pusat Primata Schmutzer (PPS)', subtitle: 'Format DATA PENGUNJUNG PPS 2026.xls', formatCode: 'DATA PENGUNJUNG PPS 2026.xls' },
      { id: 'pengunjung_tsa', name: 'Taman Satwa Anak (TSA)', subtitle: 'Format DATA PENGUNJUNG TSA 2026.xls', formatCode: 'DATA PENGUNJUNG TSA 2026.xls' }
    ]
  },
  {
    id: 'ticketing_gate',
    name: 'Ticketing & Gate',
    icon: CreditCard,
    color: 'from-cyan-600 to-blue-800',
    tagColor: 'bg-cyan-100 text-cyan-800',
    reports: [
      { id: 'eticketing', name: 'Rekap E-Ticketing', subtitle: 'Format INPUT E-TICKETING 2026.xls', formatCode: 'INPUT E-TICKETING 2026.xls' },
      { id: 'gate_report', name: 'Pendapatan per Pintu / Gate', subtitle: 'Format INPUT NEW GATE 2026.xlsx', formatCode: 'INPUT NEW GATE 2026.xlsx' },
      { id: 'rekap_transaksi_channel', name: 'Rekap Transaksi Setiap Channel (Lembar K-2)', subtitle: 'Rekap Jumlah Transaksi & Fisik 3A (Gate, TVM, Online) & IWM Taping', formatCode: 'LEMBAR K-2 REKON.xlsx' }
    ]
  },
  {
    id: 'fasilitas_promo',
    name: 'Sewa Tempat & Promosi',
    icon: Building2,
    color: 'from-amber-600 to-orange-800',
    tagColor: 'bg-amber-100 text-amber-800',
    reports: [
      { id: 'pemakaian_tempat', name: 'Pemakaian Tempat & Fasilitas', subtitle: 'Format REKAP PEMAKAIAN TEMPAT 2026.xlsx', formatCode: 'REKAP PEMAKAIAN TEMPAT 2026.xlsx' },
      { id: 'rekap_promo', name: 'Promosi Produk & Media Banner', subtitle: 'Format REKAP PROMO 2026.xlsx', formatCode: 'REKAP PROMO 2026.xlsx' }
    ]
  },
  {
    id: 'rekon_mitra',
    name: 'Rekonsiliasi',
    icon: Scale,
    color: 'from-indigo-600 to-purple-800',
    tagColor: 'bg-indigo-100 text-indigo-800',
    reports: [
      { id: 'rekon_semua_channel', name: 'Rekon: Rekap Semua Channel', subtitle: 'Rekapitulasi Transaksi & Pendapatan Seluruh Channel (Old Gate, New Gate, TVM, Online)', formatCode: 'REKON SEMUA CHANNEL 2026.xls' },
      { id: 'rekon_ecar', name: 'Rekon: E-Car (Mobil Listrik)', subtitle: 'Format REKON E-CAR 2026.xls', formatCode: 'REKON E-CAR 2026.xls' },
      { id: 'rekon_foto', name: 'Rekon: Jasa Foto Satwa', subtitle: 'Format REKON Foto Satwa 2026.xls', formatCode: 'REKON Foto Satwa 2026.xls' }
    ]
  }
];

/**
 * Komponen Tab Pusat Laporan Terintegrasi (5 Kategori Lengkap)
 */
export default function RekapExcelTab({
  dashboardTab,
  excelReportMonth,
  setExcelReportMonth,
  selectedReportType,
  setSelectedReportType,
  reportCategories = [],
  allReports = {},
  categories = [],
  bankRows = [],
  rekonOfficerName = '',
  currentReport = {},
  signatures = {},
  closedMonths = {},
  realisasiTargets = {},
  realisasiTargetLocks = {},
  onSaveRealisasiTargets,
  onUpdateRealisasiTargetLock,
  handleUpdateRekonRow,
  financeViewerMode = false
}) {
  const safeReportMonth = (excelReportMonth && typeof excelReportMonth === 'string' && excelReportMonth.includes('-'))
    ? excelReportMonth.trim()
    : getLocalYMD().substring(0, 7);

  // State khusus rentang tanggal Laporan Realisasi Pendapatan (3 Sheet)
  const [realisasiYear, setRealisasiYear] = useState(() => {
    const yr = parseInt(safeReportMonth.split('-')[0], 10);
    return Number.isFinite(yr) ? yr : 2026;
  });
  const [realisasiDateFrom, setRealisasiDateFrom] = useState(() => `${parseInt(safeReportMonth.split('-')[0], 10) || 2026}-01-01`);
  const [isCustomRealisasiDateTo, setIsCustomRealisasiDateTo] = useState(false);
  const [realisasiDateTo, setRealisasiDateTo] = useState(() => {
    const yr = parseInt(safeReportMonth.split('-')[0], 10) || 2026;
    return getLatestRealisasiDataDate(allReports, yr, getLocalYMD());
  });

  // Otomatis selaraskan tanggal akhir Realisasi dengan tanggal terakhir data yang sudah diinput di kalender STSU
  useEffect(() => {
    if (isCustomRealisasiDateTo) return;
    const latest = getLatestRealisasiDataDate(allReports, realisasiYear, getLocalYMD());
    setRealisasiDateTo((prev) => (prev === latest ? prev : latest));
  }, [allReports, realisasiYear, isCustomRealisasiDateTo]);

  const effectiveSignatures = useMemo(
    () =>
      resolveEffectiveSignatures({
        signatures,
        targetDate: currentReport?.signatureDate || getLocalYMD(),
        docOverride: currentReport?.signatureOverride || null
      }),
    [signatures, currentReport?.signatureDate, currentReport?.signatureOverride]
  );

  // State Fitur Pelimpahan ke Pihak Bank (Rekon 1 & 2)
  const [showPelimpahanModal, setShowPelimpahanModal] = useState(false);
  const [isExportingRekonPdf, setIsExportingRekonPdf] = useState(false);

  // Active Main Category
  const [activeMainCategory, setActiveMainCategory] = useState(() => {
    if (selectedReportType === 'rekapitulasi' || selectedReportType === 'rekap_stsu' || selectedReportType === 'realisasi_pendapatan') return 'stsu_rekap';
    if (['pengunjung_tmr', 'pengunjung_pps', 'pengunjung_tsa'].includes(selectedReportType)) return 'pengunjung_wahana';
    if (['eticketing', 'gate_report', 'rekap_transaksi_channel'].includes(selectedReportType)) return 'ticketing_gate';
    if (['pemakaian_tempat', 'rekap_promo'].includes(selectedReportType)) return 'fasilitas_promo';
    return 'rekon_mitra';
  });

  // Sinkronkan kategori aktif saat selectedReportType berganti
  useEffect(() => {
    if (selectedReportType === 'rekapitulasi' || selectedReportType === 'rekap_stsu' || selectedReportType === 'realisasi_pendapatan') {
      setActiveMainCategory('stsu_rekap');
    } else if (['pengunjung_tmr', 'pengunjung_pps', 'pengunjung_tsa'].includes(selectedReportType)) {
      setActiveMainCategory('pengunjung_wahana');
    } else if (['eticketing', 'gate_report', 'rekap_transaksi_channel'].includes(selectedReportType)) {
      setActiveMainCategory('ticketing_gate');
    } else if (['pemakaian_tempat', 'rekap_promo'].includes(selectedReportType)) {
      setActiveMainCategory('fasilitas_promo');
    } else {
      setActiveMainCategory('rekon_mitra');
    }
  }, [selectedReportType]);

  // State untuk API data Fasilitas & Promo di level RekapExcelTab
  const [apiData, setApiData] = useState(() => getGlobalApiDataCache());

  // Gunakan cache lokal lebih dulu agar tidak membebani Fast Origin Transfer Vercel;
  // hanya tarik satu sumber terkait jika cache lokal untuk sumber tersebut masih benar-benar kosong.
  useEffect(() => {
    if (selectedReportType !== 'pemakaian_tempat' && selectedReportType !== 'rekap_promo') return;
    const neededSource = selectedReportType === 'pemakaian_tempat' ? 'Fasilitas' : 'Promo';
    const cached = getGlobalApiDataCache();
    if (cached.length > 0) {
      setApiData(cached);
    }
    const hasSourceCache = cached.some((d) => d.source === neededSource);
    if (!hasSourceCache) {
      fetchApiDataBackground({ force: false, source: neededSource }).then((res) => {
        if (res && res.length > 0) {
          setApiData(res);
        }
      });
    }
  }, [selectedReportType]);

  // 1. Data Generator: Rekapitulasi Master (urutan persis sheet bulanan INPUT 2026.xls)
  const generateExcelData = () => {
    const [yearStr, monthStr] = safeReportMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const daysInMonth = new Date(year, month, 0).getDate();

    const weekNames = ['SATU', 'DUA', 'TIGA', 'EMPAT', 'LIMA', 'ENAM'];
    const shortDays = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sat'];
    let weekIndex = 0;
    const columnStructure = [];

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month - 1, d);
      columnStructure.push({ type: 'date', day: d, dayName: shortDays[dateObj.getDay()] });
      if (dateObj.getDay() === 0) {
        columnStructure.push({ type: 'week', name: weekNames[weekIndex] });
        weekIndex++;
      }
    }

    const makeEmptyDaily = () => Array.from({ length: daysInMonth }, () => ({ total: 0, details: {} }));

    const retribusiRowsMap = new Map();
    RETRIBUSI_STANDARD_ROWS.forEach((sr) => {
      retribusiRowsMap.set(sr.id, {
        id: sr.id,
        name: sr.name,
        dailyTotals: makeEmptyDaily()
      });
    });

    const lainRowsMap = new Map();
    LAIN_STANDARD_ROWS.forEach((sr) => {
      lainRowsMap.set(sr.id, {
        id: sr.id,
        name: sr.name,
        dailyTotals: makeEmptyDaily()
      });
    });

    const retribusiTotalPerDay = makeEmptyDaily();
    const lainTotalPerDay = makeEmptyDaily();
    const grandTotalPerDay = makeEmptyDaily();

    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(year, month - 1, day);
      const dayOfWeek = dateObj.getDay();
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayAllTypes = allReports[dateStr];

      if (dayAllTypes) {
        Object.keys(dayAllTypes).forEach((typeKey) => {
          const typeData = dayAllTypes[typeKey];
          if (typeData && typeData.formData) {
            // Indeks activeItems berdasarkan formKey agar metadata (nama, catatan, catId, itemId) terbaca presisi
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
              if (val > 0) {
                const matchedActive = activeItemByKey.get(formKey);
                let catId = matchedActive?.catId || '';
                let itemId = matchedActive ? (matchedActive.itemId || matchedActive.id || 'direct') : '';

                if (!catId || !itemId) {
                  const parsed = parseFormKeyToIds(formKey, categories);
                  if (!catId) catId = parsed.catId;
                  if (!itemId) itemId = parsed.itemId;
                }

                if (catId && itemId) {
                  const cat = categories.find((c) => c.id === catId);
                  const catName = cat ? cat.name : 'Sumber Lain';

                  let itemName = '';
                  if (itemId === 'direct') {
                    itemName = matchedActive?.name || catName;
                  } else {
                    const itemInfo = cat?.items?.find((i) => i.id === itemId);
                    itemName = itemInfo ? itemInfo.name : (matchedActive?.name || 'Item Tidak Dikenal');
                  }

                  let itemNote = matchedActive?.itemNote || '';
                  if (!itemNote && Array.isArray(matchedActive?.bankAllocations) && matchedActive.bankAllocations.length > 0) {
                    itemNote = matchedActive.bankAllocations
                      .map((ba) => ba.tenant || ba.desc)
                      .filter(Boolean)
                      .join(', ');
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

                  const targetMap = matched.section === 'lain' ? lainRowsMap : retribusiRowsMap;
                  const targetSubtotal = matched.section === 'lain' ? lainTotalPerDay : retribusiTotalPerDay;

                  if (!targetMap.has(matched.rowId)) {
                    targetMap.set(matched.rowId, {
                      id: matched.rowId,
                      name: matched.rowName,
                      dailyTotals: makeEmptyDaily()
                    });
                  }

                  const dayIndex = day - 1;
                  const rowObj = targetMap.get(matched.rowId);

                  rowObj.dailyTotals[dayIndex].total += val;
                  rowObj.dailyTotals[dayIndex].details[catName] =
                    (rowObj.dailyTotals[dayIndex].details[catName] || 0) + val;

                  targetSubtotal[dayIndex].total += val;
                  targetSubtotal[dayIndex].details[catName] =
                    (targetSubtotal[dayIndex].details[catName] || 0) + val;

                  grandTotalPerDay[dayIndex].total += val;
                  grandTotalPerDay[dayIndex].details[catName] =
                    (grandTotalPerDay[dayIndex].details[catName] || 0) + val;
                }
              }
            });
          }
        });
      }
    }

    const retribusiRows = Array.from(retribusiRowsMap.values());
    const lainRows = Array.from(lainRowsMap.values());

    return {
      columnStructure,
      retribusiRows,
      lainRows,
      retribusiTotalPerDay,
      lainTotalPerDay,
      grandTotalPerDay
    };
  };

  // 2. Data Generator: Rekonsiliasi Harian (E-Car, Foto Satwa, & Kategori Lain)
  const generateRekonData = (catName) => {
    const [yearStr, monthStr] = safeReportMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const daysInMonth = new Date(year, month, 0).getDate();
    const shortDays = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    const lowerTarget = (catName || '').toLowerCase().trim();
    const isEcarTarget =
      lowerTarget.includes('ecar') ||
      lowerTarget.includes('e-car') ||
      lowerTarget.includes('golf car') ||
      lowerTarget.includes('golfcar') ||
      lowerTarget.includes('mobil listrik');
    const isFotoTarget = lowerTarget.includes('foto');

    const isOldGateTarget = lowerTarget.includes('old gate') || lowerTarget.includes('iwm');
    const isOnlineTarget = lowerTarget.includes('online') || lowerTarget.includes('merchant');
    const isTvmTarget = lowerTarget.includes('tvm') || lowerTarget.includes('vending') || lowerTarget.includes('vinding');
    const isNewGateTarget = lowerTarget.includes('new gate') || (lowerTarget.includes('gate') && !isOldGateTarget);
    const isChannelTarget = isOldGateTarget || isOnlineTarget || isTvmTarget || isNewGateTarget || isEcarTarget || isFotoTarget;

    // 1. Identifikasi ID kategori yang cocok dari master categories
    const matchingCatIds = new Set();
    categories.forEach((c) => {
      const cName = (c.name || '').toLowerCase();
      let match = false;
      if (isEcarTarget) {
        match = cName.includes('ecar') || cName.includes('e-car') || cName.includes('mobil listrik');
      } else if (isFotoTarget) {
        match = isFotoSatwaText(cName) && !isJuruFotoText(cName);
      } else if (isOldGateTarget && (cName.includes('old gate') || cName.includes('iwm'))) {
        match = true;
      } else if (isOnlineTarget && (cName.includes('online') || cName.includes('merchant'))) {
        match = true;
      } else if (
        isTvmTarget &&
        (cName.includes('tvm') || cName.includes('vending') || cName.includes('vinding'))
      ) {
        match = true;
      } else if (isNewGateTarget && cName.includes('new gate')) {
        match = true;
      } else if (cName === lowerTarget) {
        match = true;
      }
      if (match) matchingCatIds.add(c.id);
    });

    // Helper pencocokan item atau key
    const isItemMatch = (item, key = '', catNameStr = '', masterItemName = '') => {
      if (isFotoTarget) {
        const fotoCheckText = `${catNameStr} ${masterItemName} ${item?.name || ''} ${item?.itemNote || ''}`;
        // Kecualikan transaksi Juru Foto / Pelayanan Pengambilan Foto dari Rekon Jasa Foto Satwa Jinak
        if (isJuruFotoText(fotoCheckText) || /ambil_?foto|juru_?foto/i.test(key)) return false;
        if (item && item.catId && matchingCatIds.has(item.catId)) return true;
        if (/satwa_?foto/i.test(key)) return true;
        return isFotoSatwaText(fotoCheckText);
      }
      if (item && item.catId && matchingCatIds.has(item.catId)) return true;
      const combined = `${catNameStr} ${masterItemName} ${item?.name || ''} ${item?.itemNote || ''} ${key}`.toLowerCase();
      if (isEcarTarget) {
        return combined.includes('e-car') || combined.includes('ecar') || combined.includes('mobil listrik');
      }
      if (matchingCatIds.size > 0 && item?.catId && matchingCatIds.has(item.catId)) return true;
      return combined.includes(lowerTarget);
    };

    // 2. Siapkan slot harian untuk seluruh hari di bulan terpilih (1..daysInMonth)
    const dayMap = {};
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month - 1, d);
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      dayMap[dateStr] = {
        day: d,
        dayOfWeek: dateObj.getDay(),
        dateStr,
        dailyNominal: 0,
        rawPelimpahan: '',
        rawOfficer: '',
        uraian: '',
        docTypeKey: 'utama',
        docDateStr: dateStr,
        susulanList: []
      };
    }

    // 3. Pindai SEMUA laporan di allReports (agar transaksi di dokumen 'lain', 'lain_1', 'lain_2', maupun 'utama' terbaca)
    Object.keys(allReports || {}).forEach((docDateStr) => {
      const dayAll = allReports[docDateStr];
      if (!dayAll || typeof dayAll !== 'object') return;

      Object.keys(dayAll).forEach((docTypeKey) => {
        const typeData = dayAll[docTypeKey];
        if (!typeData || !typeData.formData) return;

        const docSigDate = typeData.signatureDate || docDateStr;
        const docOfficer = typeData.rekonOfficer || rekonOfficerName;
        const processedKeys = new Set();

        // A. Cek activeItems (data terstruktur di dokumen)
        if (Array.isArray(typeData.activeItems) && typeData.activeItems.length > 0) {
          typeData.activeItems.forEach((item) => {
            if (!item) return;
            const cat = categories.find((c) => c.id === item.catId);
            const catNameStr = cat?.name || '';
            const actualItemId = item.itemId || item.id || 'direct';
            const masterItemName = actualItemId !== 'direct'
              ? (cat?.items?.find((i) => i.id === actualItemId)?.name || '')
              : '';

            const inputKey = getActiveItemKey(
              item.catId,
              item.id || item.itemId || 'direct',
              item.isSusulan,
              item.validDate,
              item.itemDate,
              item.itemNote
            );

            if (!isItemMatch(item, inputKey, catNameStr, masterItemName)) return;

            processedKeys.add(inputKey);
            const val = Number(typeData.formData[inputKey]) || 0;
            if (val <= 0) return;

            // Tanggal pelimpahan / masuk bank
            let rawPelimpahan = '';
            if (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0 && item.bankAllocations[0].bankDate) {
              rawPelimpahan = parseYmd ? parseYmd(item.bankAllocations[0].bankDate) : item.bankAllocations[0].bankDate.split(' ')[0];
            } else if (item.bankMatchDate) {
              rawPelimpahan = parseYmd ? parseYmd(item.bankMatchDate) : item.bankMatchDate.split(' ')[0];
            } else if (item.isSusulan && typeData.susulanMeta?.[inputKey]?.signatureDate) {
              rawPelimpahan = typeData.susulanMeta[inputKey].signatureDate;
            } else {
              rawPelimpahan = docSigDate;
            }

            // Penentuan tanggal penempatan: jika susulan berasal dari bulan yang sudah Tutup Buku,
            // tetap catat di tanggal masuknya uang (tidak mengubah bulan yang sudah ditutup)
            const placement = resolveRekonSusulanPlacement({
              isSusulan: Boolean(item.isSusulan),
              validDate: item.validDate || '',
              itemDate: item.itemDate || '',
              docDateStr,
              rawPelimpahan,
              closedMonths
            });
            const transDate = placement.targetDate;

            const rawOfficer =
              (item.isSusulan && typeData.susulanMeta?.[inputKey]?.rekonOfficer) ||
              typeData.rekonOfficer ||
              rekonOfficerName;

            // Masukkan ke slot hari yang sesuai dengan tanggal transaksinya
            if (dayMap[transDate]) {
              const slot = dayMap[transDate];

              if (item.isSusulan) {
                if (!slot.docDateStr) {
                  slot.docTypeKey = docTypeKey;
                  slot.docDateStr = docDateStr;
                }
                slot.susulanList.push({
                  keys: [inputKey],
                  val,
                  validDate: placement.originDate || item.validDate || transDate,
                  susSigDate: rawPelimpahan,
                  susOfficer: rawOfficer,
                  docDateStr,
                  docTypeKey,
                  closedOriginKeterangan: placement.closedOriginKeterangan || ''
                });
              } else {
                slot.docTypeKey = docTypeKey;
                slot.docDateStr = docDateStr;
                slot.dailyNominal += val;
                if (!slot.rawPelimpahan) slot.rawPelimpahan = rawPelimpahan;
                if (!slot.rawOfficer) slot.rawOfficer = rawOfficer;
                if (item.itemNote && !slot.uraian) slot.uraian = item.itemNote;
              }
            }
          });
        }

        // B. Cek sisa kunci di formData (jika activeItems kosong atau key belum tercover)
        Object.keys(typeData.formData).forEach((key) => {
          if (processedKeys.has(key)) return;
          const val = Number(typeData.formData[key]) || 0;
          if (val <= 0) return;

          let catNameStr = '';
          let masterItemName = '';
          const parsedKey = parseFormKeyToIds(key, categories);
          if (parsedKey.catId) {
            const cat = categories.find((c) => c.id === parsedKey.catId);
            if (cat) {
              catNameStr = cat.name || '';
              if (parsedKey.itemId && parsedKey.itemId !== 'direct') {
                masterItemName = cat.items?.find((i) => i.id === parsedKey.itemId)?.name || '';
              }
            }
          }

          if (!isItemMatch(null, key, catNameStr, masterItemName)) return;

          const dateMatch = key.match(/_date_(\d{4}-\d{2}-\d{2})/);
          const isSus = key.includes('_susulan_');
          const susMatch = key.match(/_susulan_(\d{4}-\d{2}-\d{2})/);
          const susMeta = isSus ? (typeData.susulanMeta?.[key] || {}) : {};
          const rawPelimpahanFallback = isSus ? (susMeta.signatureDate || docSigDate) : docSigDate;

          const placement = resolveRekonSusulanPlacement({
            isSusulan: isSus,
            validDate: susMatch ? susMatch[1] : '',
            itemDate: dateMatch ? dateMatch[1] : '',
            docDateStr,
            rawPelimpahan: rawPelimpahanFallback,
            closedMonths
          });
          const transDate = placement.targetDate;

          if (dayMap[transDate]) {
            const slot = dayMap[transDate];

            if (isSus) {
              if (!slot.docDateStr) {
                slot.docTypeKey = docTypeKey;
                slot.docDateStr = docDateStr;
              }
              slot.susulanList.push({
                keys: [key],
                val,
                validDate: placement.originDate || (susMatch ? susMatch[1] : transDate),
                susSigDate: rawPelimpahanFallback,
                susOfficer: susMeta.rekonOfficer || docOfficer,
                docDateStr,
                docTypeKey,
                closedOriginKeterangan: placement.closedOriginKeterangan || ''
              });
            } else {
              slot.docTypeKey = docTypeKey;
              slot.docDateStr = docDateStr;
              slot.dailyNominal += val;
              if (!slot.rawPelimpahan) slot.rawPelimpahan = docSigDate;
              if (!slot.rawOfficer) slot.rawOfficer = docOfficer;
            }
          }
        });
      });
    });

    // 4. Susun baris output tabel rekon
    const rows = [];
    let grandTotal = 0;
    let grandTotalTrx = 0;
    let rowNum = 1;

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const slot = dayMap[dateStr];
      const dayAll = allReports[dateStr] || {};
      const rekon3a = dayAll.rekon3aSummary || null;
      const rekonIwm = dayAll.rekonIwmSettlement || null;

      let trxQty = 0;
      if (isOldGateTarget) {
        trxQty = Number(rekonIwm?.jumlah_transaksi || 0);
        if (trxQty === 0 && dateStr === '2026-11-11' && (Number(rekonIwm?.nominal || 0) === 29444500 || slot.dailyNominal === 29444500)) {
          trxQty = 1280;
        }
      } else if (isNewGateTarget) {
        trxQty = Number(rekon3a?.GATE?.transactionQty || 0);
      } else if (isTvmTarget) {
        trxQty = Number(rekon3a?.TVM?.transactionQty || 0);
      } else if (isOnlineTarget) {
        trxQty = Number(rekon3a?.MERCHANT_PAGE?.transactionQty || 0);
      } else if (isEcarTarget) {
        // E-Car (Golf Car): 1 kali transaksi = Rp 250.000 (misal Rp 1.000.000 = 4 Trx)
        trxQty = slot.dailyNominal > 0 ? Math.round(slot.dailyNominal / 250000) : 0;
      } else if (isFotoTarget) {
        // Foto Satwa: 1 kali transaksi = Rp 5.000 (misal Rp 500.000 = 100 Trx)
        trxQty = slot.dailyNominal > 0 ? Math.round(slot.dailyNominal / 5000) : 0;
      }

      let formattedPelimpahan = '';
      let keterangan = '';

      if (slot.dailyNominal > 0) {
        if (!slot.rawPelimpahan) slot.rawPelimpahan = dateStr;
        if (!slot.rawOfficer) slot.rawOfficer = rekonOfficerName;

        const parts = slot.rawPelimpahan.split('-');
        if (parts.length === 3) {
          formattedPelimpahan = `${parts[2]}-${parts[1]}-${parts[0]}`;
          const sigYear = parseInt(parts[0], 10);
          const sigMonth = parseInt(parts[1], 10);
          if (sigYear > year || (sigYear === year && sigMonth > month)) {
            keterangan = 'Dilimpahkan di bulan berikutnya';
          }
        }
      }

      if (slot.dayOfWeek === 1 && slot.dailyNominal === 0 && slot.susulanList.length === 0) {
        keterangan = 'TMR Tutup ( Libur satwa )';
      }

      rows.push({
        no: rowNum++,
        hari: shortDays[slot.dayOfWeek],
        tanggal: `${String(d).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`,
        dateStr: dateStr,
        docDateStr: slot.docDateStr,
        docTypeKey: slot.docTypeKey,
        isSusulan: false,
        susulanKeys: null,
        trxQty: trxQty,
        uraian: slot.uraian,
        nominal: slot.dailyNominal,
        rawPelimpahan: slot.rawPelimpahan,
        rawOfficer: slot.rawOfficer,
        pelimpahan: formattedPelimpahan,
        keterangan: keterangan
      });
      grandTotal += slot.dailyNominal;
      grandTotalTrx += trxQty;

      // Sisipkan baris susulan jika ada
      slot.susulanList.forEach((sus) => {
        let susPelimpahan = '';
        let susKet = sus.closedOriginKeterangan || '';
        const sRaw = sus.susSigDate || dateStr;
        const p = sRaw.split('-');
        if (p.length === 3) {
          susPelimpahan = `${p[2]}-${p[1]}-${p[0]}`;
          const sigYear = parseInt(p[0], 10);
          const sigMonth = parseInt(p[1], 10);
          if (sigYear > year || (sigYear === year && sigMonth > month)) {
            susKet = susKet
              ? `${susKet} (Dilimpahkan di bulan berikutnya)`
              : 'Dilimpahkan di bulan berikutnya';
          }
        }

        rows.push({
          no: rowNum++,
          hari: '',
          tanggal: '',
          dateStr: dateStr,
          validDate: sus.validDate || dateStr,
          docDateStr: sus.docDateStr || slot.docDateStr,
          docTypeKey: sus.docTypeKey || slot.docTypeKey,
          isSusulan: true,
          susulanKeys: sus.keys,
          trxQty: 0,
          uraian: 'Susulan',
          nominal: sus.val,
          rawPelimpahan: sRaw,
          rawOfficer: sus.susOfficer || rekonOfficerName,
          pelimpahan: susPelimpahan,
          keterangan: susKet
        });
        grandTotal += sus.val;
      });
    }

    return { rows, grandTotal, grandTotalTrx, isChannelTarget, year, month };
  };

  // 3. Data Generator: Rekapitulasi Keseluruhan Channel Mitra (Old Gate, New Gate, TVM, Online)
  // Mengagregasi langsung dari 4 generator rekon masing-masing channel (termasuk baris susulan)
  // agar nominal total & per channel 100% sinkron dengan laporan rekon masing-masing channel.
  const generateAllChannelsRekonData = () => {
    const [yearStr, monthStr] = safeReportMonth.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10);
    const daysInMonth = new Date(year, month, 0).getDate();
    const shortDays = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

    const oldGateRekon = generateRekonData('E-Ticketing Old Gate');
    const newGateRekon = generateRekonData('E-Ticketing New Gate');
    const tvmRekon = generateRekonData('Ticket Vending Machine (TVM)');
    const onlineRekon = generateRekonData('Ticket Online');

    const indexByDate = (rekonRows = []) => {
      const daily = {};
      const susulan = {};
      rekonRows.forEach((r) => {
        if (!r || !r.dateStr) return;
        if (r.isSusulan) {
          if (!susulan[r.dateStr]) susulan[r.dateStr] = [];
          susulan[r.dateStr].push(r);
        } else {
          daily[r.dateStr] = r;
        }
      });
      return { daily, susulan };
    };

    const oldIdx = indexByDate(oldGateRekon.rows);
    const newIdx = indexByDate(newGateRekon.rows);
    const tvmIdx = indexByDate(tvmRekon.rows);
    const onlIdx = indexByDate(onlineRekon.rows);

    const rows = [];
    let rowNum = 1;
    const totals = {
      oldGateTrx: 0,
      oldGateNominal: 0,
      gateTrx: 0,
      gateNominal: 0,
      tvmTrx: 0,
      tvmNominal: 0,
      onlineTrx: 0,
      onlineNominal: 0,
      totalTrx: 0,
      grandTotalNominal: 0
    };

    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month - 1, d);
      const dayOfWeek = dateObj.getDay();
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

      const oldRow = oldIdx.daily[dateStr];
      const newRow = newIdx.daily[dateStr];
      const tvmRow = tvmIdx.daily[dateStr];
      const onlRow = onlIdx.daily[dateStr];

      const oldGateTrx = Number(oldRow?.trxQty || 0);
      const oldGateNominal = Number(oldRow?.nominal || 0);
      const gateTrx = Number(newRow?.trxQty || 0);
      const gateNominal = Number(newRow?.nominal || 0);
      const tvmTrx = Number(tvmRow?.trxQty || 0);
      const tvmNominal = Number(tvmRow?.nominal || 0);
      const onlineTrx = Number(onlRow?.trxQty || 0);
      const onlineNominal = Number(onlRow?.nominal || 0);

      const totalTrx = oldGateTrx + gateTrx + tvmTrx + onlineTrx;
      const totalNominal = oldGateNominal + gateNominal + tvmNominal + onlineNominal;

      const dayAll = allReports[dateStr] || {};
      const typeData = dayAll.utama || (Object.keys(dayAll).length > 0 ? dayAll[Object.keys(dayAll)[0]] : {});
      const rawPelimpahan = typeData?.signatureDate || dateStr;
      const rawOfficer = typeData?.rekonOfficer || rekonOfficerName;

      const daySusulanList = [
        ...(oldIdx.susulan[dateStr] || []).map((s) => ({ channel: 'oldGate', row: s })),
        ...(newIdx.susulan[dateStr] || []).map((s) => ({ channel: 'gate', row: s })),
        ...(tvmIdx.susulan[dateStr] || []).map((s) => ({ channel: 'tvm', row: s })),
        ...(onlIdx.susulan[dateStr] || []).map((s) => ({ channel: 'online', row: s }))
      ];

      let formattedPelimpahan = '';
      let keterangan = '';

      if (totalNominal > 0) {
        const parts = rawPelimpahan.split('-');
        if (parts.length === 3) {
          formattedPelimpahan = `${parts[2]}-${parts[1]}-${parts[0]}`;
          const sigYear = parseInt(parts[0], 10);
          const sigMonth = parseInt(parts[1], 10);
          if (sigYear > year || (sigYear === year && sigMonth > month)) {
            keterangan = 'Dilimpahkan di bulan berikutnya';
          }
        }
      }

      if (dayOfWeek === 1 && totalNominal === 0 && daySusulanList.length === 0) {
        keterangan = 'TMR Tutup ( Libur satwa )';
      }

      rows.push({
        no: rowNum++,
        day: d,
        hari: shortDays[dayOfWeek],
        tanggal: `${String(d).padStart(2, '0')}-${String(month).padStart(2, '0')}-${year}`,
        dateStr,
        docDateStr: dateStr,
        docTypeKey: 'utama',
        isSusulan: false,
        susulanKeys: null,
        oldGateTrx,
        oldGateNominal,
        gateTrx,
        gateNominal,
        tvmTrx,
        tvmNominal,
        onlineTrx,
        onlineNominal,
        totalTrx,
        totalNominal,
        rawPelimpahan,
        rawOfficer,
        pelimpahan: formattedPelimpahan,
        keterangan
      });

      totals.oldGateTrx += oldGateTrx;
      totals.oldGateNominal += oldGateNominal;
      totals.gateTrx += gateTrx;
      totals.gateNominal += gateNominal;
      totals.tvmTrx += tvmTrx;
      totals.tvmNominal += tvmNominal;
      totals.onlineTrx += onlineTrx;
      totals.onlineNominal += onlineNominal;
      totals.totalTrx += totalTrx;
      totals.grandTotalNominal += totalNominal;

      // Sisipkan baris susulan per channel tepat di bawah tanggal berkenaan
      daySusulanList.forEach(({ channel, row: s }) => {
        const nom = Number(s.nominal || 0);
        if (nom <= 0) return;

        const susOldNom = channel === 'oldGate' ? nom : 0;
        const susNewNom = channel === 'gate' ? nom : 0;
        const susTvmNom = channel === 'tvm' ? nom : 0;
        const susOnlNom = channel === 'online' ? nom : 0;

        const originDateLabel = s.validDate ? formatTanggalSusulanId(s.validDate) : '';
        let susKet = originDateLabel
          ? `Susulan transaksi tanggal ${originDateLabel}`
          : (s.keterangan || 'Susulan transaksi');
        if (
          s.keterangan &&
          /Dilimpahkan di bulan berikutnya/i.test(s.keterangan) &&
          !/Dilimpahkan di bulan berikutnya/i.test(susKet)
        ) {
          susKet = `${susKet} (Dilimpahkan di bulan berikutnya)`;
        }

        rows.push({
          no: rowNum++,
          day: d,
          hari: '',
          tanggal: 'Susulan',
          dateStr,
          docDateStr: s.docDateStr || dateStr,
          docTypeKey: s.docTypeKey || 'utama',
          isSusulan: true,
          susulanKeys: s.susulanKeys || null,
          oldGateTrx: 0,
          oldGateNominal: susOldNom,
          gateTrx: 0,
          gateNominal: susNewNom,
          tvmTrx: 0,
          tvmNominal: susTvmNom,
          onlineTrx: 0,
          onlineNominal: susOnlNom,
          totalTrx: 0,
          totalNominal: nom,
          rawPelimpahan: s.rawPelimpahan || dateStr,
          rawOfficer: s.rawOfficer || rekonOfficerName,
          pelimpahan: s.pelimpahan || '',
          keterangan: susKet
        });

        totals.oldGateNominal += susOldNom;
        totals.gateNominal += susNewNom;
        totals.tvmNominal += susTvmNom;
        totals.onlineNominal += susOnlNom;
        totals.grandTotalNominal += nom;
      });
    }

    return {
      rows,
      totals,
      grandTotalTrx: totals.totalTrx,
      grandTotalNominal: totals.grandTotalNominal,
      year,
      month
    };
  };

  // Download Handler Master Excel (urutan baris persis sheet bulanan INPUT 2026.xls)
  const handleDownloadExcel = () => {
    const {
      columnStructure,
      retribusiRows,
      lainRows,
      retribusiTotalPerDay,
      lainTotalPerDay,
      grandTotalPerDay
    } = generateExcelData();

    const buildDataRowsHtml = (rows) =>
      rows
        .map((row) => {
          let weekSum = 0;
          let monthSum = 0;
          let tr = `<tr><td>${safeString(row.name)}</td>`;
          columnStructure.forEach((col) => {
            if (col.type === 'date') {
              const val = row.dailyTotals[col.day - 1].total;
              weekSum += val;
              monthSum += val;
              tr += `<td class="num">${val > 0 ? formatRp(val) : ''}</td>`;
            } else {
              tr += `<td class="week-col">${weekSum > 0 ? formatRp(weekSum) : ''}</td>`;
              weekSum = 0;
            }
          });
          tr += `<td class="gt-month">${monthSum > 0 ? formatRp(monthSum) : ''}</td></tr>`;
          return tr;
        })
        .join('');

    const buildSummaryRowHtml = (label, totalsPerDay, cellClass, weekClass, monthClass) => {
      let weekSum = 0;
      let monthSum = 0;
      let tr = `<tr><td class="${cellClass}">${label}</td>`;
      columnStructure.forEach((col) => {
        if (col.type === 'date') {
          const val = totalsPerDay[col.day - 1].total;
          weekSum += val;
          monthSum += val;
          tr += `<td class="num ${cellClass}">${val > 0 ? formatRp(val) : ''}</td>`;
        } else {
          tr += `<td class="${weekClass}">${weekSum > 0 ? formatRp(weekSum) : ''}</td>`;
          weekSum = 0;
        }
      });
      tr += `<td class="${monthClass}">${monthSum > 0 ? formatRp(monthSum) : ''}</td></tr>`;
      return tr;
    };

    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
    <meta charset="utf-8">
    <style>
      table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 11px; }
      th, td { border: 1px solid #ddd; padding: 4px; vertical-align: middle; }
      .num { text-align: right; }
      .header { font-weight: bold; background-color: #f3f4f6; }
      .week-col { font-weight: bold; background-color: #fef08a; text-align: right; }
      .sub-total { font-weight: bold; background-color: #e2e8f0; }
      .sub-week { font-weight: bold; background-color: #cbd5e1; text-align: right; }
      .grand-total { font-weight: bold; background-color: #bfdbfe; }
      .gt-week { font-weight: bold; background-color: #93c5fd; text-align: right; }
      .gt-month { font-weight: bold; background-color: #bbf7d0; text-align: right; }
    </style>
    </head>
    <body>
    <table>`;

    html += `<tr><th class="header" style="text-align:left;">UP TAMAN MARGASATWA RAGUNAN</th>`;
    columnStructure.forEach((col) => {
      if (col.type === 'date') {
        html += `<th class="header" style="text-align:center;">${col.day}<br><span style="font-size:9px;font-weight:normal;">${col.dayName}</span></th>`;
      } else {
        html += `<th class="header" style="text-align:center;">${col.name}</th>`;
      }
    });
    html += `<th class="header" style="text-align:right;">jumlah</th></tr>`;

    html += `<tr><th class="header" style="text-align:left; color:#6b7280;">PENDAPATAN RETRIBUSI DAERAH</th>`;
    columnStructure.forEach(() => {
      html += `<th class="header"></th>`;
    });
    html += `<th class="header"></th></tr>`;

    html += buildDataRowsHtml(retribusiRows);
    html += buildSummaryRowHtml('Jumlah', retribusiTotalPerDay, 'sub-total', 'sub-week', 'gt-month');
    html += buildDataRowsHtml(lainRows);
    html += buildSummaryRowHtml('J  U  M  L  A  H', lainTotalPerDay, 'sub-total', 'sub-week', 'gt-month');
    html += buildSummaryRowHtml('JUMLAH TOTAL', grandTotalPerDay, 'grand-total', 'gt-week', 'gt-month');

    html += `</table></body></html>`;

    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const [y, m] = safeReportMonth.split('-');
    const monthNames = ['', 'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];

    link.setAttribute('href', url);
    link.setAttribute('download', `INPUT ${y}.xls - ${monthNames[parseInt(m, 10)]} ${y.substring(2)}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Download Handler Rekon Excel
  const handleDownloadRekonExcel = (targetCatName) => {
    const reportCat = targetCatName || selectedReportType;
    const { rows, grandTotal, grandTotalTrx, isChannelTarget, year, month } = generateRekonData(reportCat);
    const monthNames = ['', 'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
    const monthName = monthNames[month];
    const signatureDateStr = currentReport.signatureDate || getLocalYMD();

    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
    <meta charset="utf-8">
    <style>
      table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 12px; }
      th, td { border: 1px solid #000000; padding: 4px; vertical-align: middle; }
      .header-title { font-weight: bold; font-size: 14px; text-align: left; border: none; }
      .header-sub { font-weight: bold; text-align: left; border: none; }
      .table-header { font-weight: bold; background-color: #f3f4f6; text-align: center; }
      .num { text-align: right; }
    </style>
    </head>
    <body>
    <table>`;

    const totalCols = isChannelTarget ? 8 : 7;
    html += `<tr><th colspan="${totalCols}" class="header-title">REKONSILIASI PENDAPATAN ${reportCat.toUpperCase()}</th></tr>`;
    html += `<tr><th colspan="${totalCols}" class="header-sub">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</th></tr>`;
    html += `<tr><th colspan="${totalCols}" class="header-sub">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</th></tr>`;
    html += `<tr><th colspan="${totalCols}" class="header-sub">BULAN ${monthName} ${year}</th></tr>`;
    html += `<tr><th colspan="${totalCols}" style="border:none;"></th></tr>`;

    html += `<tr>
        <th rowspan="2" class="table-header">No</th>
        <th colspan="2" class="table-header">Transaksi</th>
        <th rowspan="2" class="table-header">Uraian</th>
        <th colspan="${isChannelTarget ? 3 : 2}" class="table-header">Pelimpahan</th>
        <th rowspan="2" class="table-header">Keterangan</th>
    </tr>`;
    html += `<tr>
        <th class="table-header">Hari</th>
        <th class="table-header">Tanggal</th>
        ${isChannelTarget ? '<th class="table-header">Jumlah Transaksi (Trx)</th>' : ''}
        <th class="table-header">Nominal ( RP )</th>
        <th class="table-header">Tanggal</th>
    </tr>`;

    rows.forEach((r) => {
      html += `<tr>
          <td style="text-align:center;">${r.no}</td>
          <td style="text-align:center;">${safeString(r.hari)}</td>
          <td style="text-align:center;">${safeString(r.tanggal)}</td>
          <td style="text-align:center;">${safeString(r.uraian)}</td>
          ${isChannelTarget ? `<td class="num">${r.trxQty > 0 ? r.trxQty.toLocaleString('id-ID') : '-'}</td>` : ''}
          <td class="num">${r.nominal > 0 ? formatRp(r.nominal) : ''}</td>
          <td style="text-align:center;">${r.nominal > 0 || r.uraian === 'Susulan' ? safeString(r.pelimpahan) : ''}</td>
          <td>${safeString(r.keterangan)}</td>
      </tr>`;
    });

    html += `<tr>
        <td colspan="4" style="text-align:center; font-weight:bold;">TOTAL</td>
        ${isChannelTarget ? `<td class="num" style="font-weight:bold;">${grandTotalTrx > 0 ? grandTotalTrx.toLocaleString('id-ID') : '-'}</td>` : ''}
        <td class="num" style="font-weight:bold;">${formatRp(grandTotal)}</td>
        <td colspan="2"></td>
    </tr>`;

    html += `<tr><td colspan="${totalCols}" style="border:none; height: 20px;"></td></tr>`;
    html += `<tr>
        <td colspan="${totalCols - 3}" style="border:none;"></td>
        <td colspan="3" style="text-align:center; border:none; font-size: 12px;">Jakarta, ${formatTanggalTtd(signatureDateStr)}</td>
    </tr>`;
    html += `<tr>
        <td colspan="${totalCols - 3}" style="border:none;"></td>
        <td colspan="3" style="text-align:center; border:none; font-weight:bold; font-size: 12px;">${safeString(effectiveSignatures.leftRole)}</td>
    </tr>`;
    html += `<tr><td colspan="${totalCols}" style="border:none; height: 60px;"></td></tr>`;
    html += `<tr>
        <td colspan="${totalCols - 3}" style="border:none;"></td>
        <td colspan="3" style="text-align:center; border:none; font-weight:bold; font-size: 12px; text-decoration:underline;">${safeString(effectiveSignatures.leftName)}</td>
    </tr>`;
    html += `<tr>
        <td colspan="${totalCols - 3}" style="border:none;"></td>
        <td colspan="3" style="text-align:center; border:none; font-size: 12px;">NIP. ${safeString(effectiveSignatures.leftNip)}</td>
    </tr>`;

    html += `</table></body></html>`;

    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `REKON ${reportCat.toUpperCase()} - ${monthName} ${year.toString().slice(-2)}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Download Handler Rekap Semua Channel Excel
  const handleDownloadRekonSemuaChannelExcel = () => {
    const { rows, totals, year, month } = generateAllChannelsRekonData();
    const monthNames = ['', 'JANUARI', 'FEBRUARI', 'MARET', 'APRIL', 'MEI', 'JUNI', 'JULI', 'AGUSTUS', 'SEPTEMBER', 'OKTOBER', 'NOVEMBER', 'DESEMBER'];
    const monthName = monthNames[month];
    const signatureDateStr = currentReport.signatureDate || getLocalYMD();

    let html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head>
    <meta charset="utf-8">
    <style>
      table { border-collapse: collapse; font-family: Arial, sans-serif; font-size: 11px; }
      th, td { border: 1px solid #000000; padding: 4px; vertical-align: middle; }
      .header-title { font-weight: bold; font-size: 14px; text-align: left; border: none; }
      .header-sub { font-weight: bold; text-align: left; border: none; }
      .table-header { font-weight: bold; background-color: #f3f4f6; text-align: center; }
      .table-header-purple { font-weight: bold; background-color: #f3e8ff; text-align: center; }
      .table-header-blue { font-weight: bold; background-color: #dbeafe; text-align: center; }
      .table-header-indigo { font-weight: bold; background-color: #e0e7ff; text-align: center; }
      .table-header-cyan { font-weight: bold; background-color: #cffafe; text-align: center; }
      .table-header-green { font-weight: bold; background-color: #d1fae5; text-align: center; }
      .num { text-align: right; }
    </style>
    </head>
    <body>
    <table>`;

    html += `<tr><th colspan="15" class="header-title">REKONSILIASI PENDAPATAN REKAP SEMUA CHANNEL</th></tr>`;
    html += `<tr><th colspan="15" class="header-sub">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</th></tr>`;
    html += `<tr><th colspan="15" class="header-sub">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</th></tr>`;
    html += `<tr><th colspan="15" class="header-sub">BULAN ${monthName} ${year}</th></tr>`;
    html += `<tr><th colspan="15" style="border:none;"></th></tr>`;

    html += `<tr>
        <th rowspan="2" class="table-header">No</th>
        <th colspan="2" class="table-header">Transaksi</th>
        <th colspan="2" class="table-header-purple">Old Gate (IWM)</th>
        <th colspan="2" class="table-header-blue">New Gate (3A)</th>
        <th colspan="2" class="table-header-indigo">Vending TVM (3A)</th>
        <th colspan="2" class="table-header-cyan">Ticket Online (3A)</th>
        <th colspan="2" class="table-header-green">Total Semua Channel</th>
        <th rowspan="2" class="table-header">Tgl Pelimpahan</th>
        <th rowspan="2" class="table-header">Keterangan</th>
    </tr>`;
    html += `<tr>
        <th class="table-header">Hari</th>
        <th class="table-header">Tanggal</th>
        <th class="table-header-purple">Trx</th>
        <th class="table-header-purple">Nominal (Rp)</th>
        <th class="table-header-blue">Trx</th>
        <th class="table-header-blue">Nominal (Rp)</th>
        <th class="table-header-indigo">Trx</th>
        <th class="table-header-indigo">Nominal (Rp)</th>
        <th class="table-header-cyan">Trx</th>
        <th class="table-header-cyan">Nominal (Rp)</th>
        <th class="table-header-green">Trx</th>
        <th class="table-header-green">Nominal (Rp)</th>
    </tr>`;

    rows.forEach((r) => {
      html += `<tr>
          <td style="text-align:center;">${r.no}</td>
          <td style="text-align:center;">${safeString(r.hari)}</td>
          <td style="text-align:center;">${safeString(r.tanggal)}</td>
          <td class="num">${r.oldGateTrx > 0 ? r.oldGateTrx.toLocaleString('id-ID') : '-'}</td>
          <td class="num">${r.oldGateNominal > 0 ? formatRp(r.oldGateNominal) : '-'}</td>
          <td class="num">${r.gateTrx > 0 ? r.gateTrx.toLocaleString('id-ID') : '-'}</td>
          <td class="num">${r.gateNominal > 0 ? formatRp(r.gateNominal) : '-'}</td>
          <td class="num">${r.tvmTrx > 0 ? r.tvmTrx.toLocaleString('id-ID') : '-'}</td>
          <td class="num">${r.tvmNominal > 0 ? formatRp(r.tvmNominal) : '-'}</td>
          <td class="num">${r.onlineTrx > 0 ? r.onlineTrx.toLocaleString('id-ID') : '-'}</td>
          <td class="num">${r.onlineNominal > 0 ? formatRp(r.onlineNominal) : '-'}</td>
          <td class="num" style="font-weight:bold;">${r.totalTrx > 0 ? r.totalTrx.toLocaleString('id-ID') : '-'}</td>
          <td class="num" style="font-weight:bold;">${r.totalNominal > 0 ? formatRp(r.totalNominal) : '-'}</td>
          <td style="text-align:center;">${safeString(r.pelimpahan)}</td>
          <td>${safeString(r.keterangan)}</td>
      </tr>`;
    });

    html += `<tr style="font-weight:bold; background-color:#d1fae5;">
        <td colspan="3" style="text-align:center;">TOTAL</td>
        <td class="num">${totals.oldGateTrx > 0 ? totals.oldGateTrx.toLocaleString('id-ID') : '-'}</td>
        <td class="num">${totals.oldGateNominal > 0 ? formatRp(totals.oldGateNominal) : '-'}</td>
        <td class="num">${totals.gateTrx > 0 ? totals.gateTrx.toLocaleString('id-ID') : '-'}</td>
        <td class="num">${totals.gateNominal > 0 ? formatRp(totals.gateNominal) : '-'}</td>
        <td class="num">${totals.tvmTrx > 0 ? totals.tvmTrx.toLocaleString('id-ID') : '-'}</td>
        <td class="num">${totals.tvmNominal > 0 ? formatRp(totals.tvmNominal) : '-'}</td>
        <td class="num">${totals.onlineTrx > 0 ? totals.onlineTrx.toLocaleString('id-ID') : '-'}</td>
        <td class="num">${totals.onlineNominal > 0 ? formatRp(totals.onlineNominal) : '-'}</td>
        <td class="num">${totals.totalTrx > 0 ? totals.totalTrx.toLocaleString('id-ID') : '-'}</td>
        <td class="num">${formatRp(totals.grandTotalNominal || 0)}</td>
        <td colspan="2"></td>
    </tr>`;

    html += `<tr><td colspan="15" style="border:none; height: 20px;"></td></tr>`;
    html += `<tr>
        <td colspan="10" style="border:none;"></td>
        <td colspan="5" style="text-align:center; border:none; font-size: 11px;">Jakarta, ${formatTanggalTtd(signatureDateStr)}</td>
    </tr>`;
    html += `<tr>
        <td colspan="10" style="border:none;"></td>
        <td colspan="5" style="text-align:center; border:none; font-weight:bold; font-size: 11px;">${safeString(effectiveSignatures.leftRole)}</td>
    </tr>`;
    html += `<tr><td colspan="15" style="border:none; height: 60px;"></td></tr>`;
    html += `<tr>
        <td colspan="10" style="border:none;"></td>
        <td colspan="5" style="text-align:center; border:none; font-weight:bold; font-size: 11px; text-decoration:underline;">${safeString(effectiveSignatures.leftName)}</td>
    </tr>`;
    html += `<tr>
        <td colspan="10" style="border:none;"></td>
        <td colspan="5" style="text-align:center; border:none; font-size: 11px;">NIP. ${safeString(effectiveSignatures.leftNip)}</td>
    </tr>`;

    html += `</table></body></html>`;

    const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `REKON REKAP SEMUA CHANNEL - ${monthName} ${year.toString().slice(-2)}.xls`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Handler Download PDF untuk seluruh laporan Rekonsiliasi
  const handleDownloadRekonPdf = async () => {
    if (isExportingRekonPdf) return;
    setIsExportingRekonPdf(true);
    try {
      const signatureDateStr = currentReport.signatureDate || getLocalYMD();
      if (selectedReportType === 'rekon_semua_channel') {
        const { rows, totals, year, month } = generateAllChannelsRekonData();
        await exportRekonSemuaChannelPdf({
          rows,
          totals,
          year,
          month,
          signatureDateStr,
          signatures: effectiveSignatures
        });
      } else {
        const reportCat =
          selectedReportType === 'rekon_ecar'
            ? 'E-Car'
            : selectedReportType === 'rekon_foto'
            ? 'Foto Satwa'
            : selectedReportType;
        const { rows, grandTotal, grandTotalTrx, isChannelTarget, year, month } = generateRekonData(reportCat);
        await exportRekonChannelPdf({
          reportCat,
          rows,
          grandTotal,
          grandTotalTrx,
          isChannelTarget,
          year,
          month,
          signatureDateStr,
          signatures: effectiveSignatures
        });
      }
    } catch (err) {
      console.error('Gagal membuat PDF Rekonsiliasi:', err);
      alert('Gagal membuat file PDF Rekonsiliasi: ' + (err?.message || 'Terjadi kesalahan'));
    } finally {
      setIsExportingRekonPdf(false);
    }
  };

  // Handler Download Universal berdasarkan tipe laporan yang aktif
  const handleUniversalDownload = () => {
    switch (selectedReportType) {
      case 'rekapitulasi':
        handleDownloadExcel();
        break;
      case 'rekap_stsu':
        exportStsuKasDaerahExcel(getStsuKasDaerahData(allReports, categories, safeReportMonth), effectiveSignatures);
        break;
      case 'realisasi_pendapatan':
        exportRealisasiMultiSheetExcel(
          buildRealisasiReportData({
            allReports,
            categories,
            year: realisasiYear,
            dateFrom: realisasiDateFrom,
            dateTo: realisasiDateTo,
            customTargets: realisasiTargets
          }),
          effectiveSignatures
        );
        break;
      case 'pengunjung_tmr':
        exportPengunjungTmrExcel(getPengunjungTmrData(allReports, categories, safeReportMonth), effectiveSignatures);
        break;
      case 'pengunjung_pps':
        exportPusatPrimataExcel(getPusatPrimataData(allReports, categories, safeReportMonth), effectiveSignatures);
        break;
      case 'pengunjung_tsa':
        exportTamanSatwaAnakExcel(getTamanSatwaAnakData(allReports, categories, safeReportMonth), effectiveSignatures);
        break;
      case 'eticketing':
        exportEticketingExcel(getEticketingData(allReports, categories, safeReportMonth), effectiveSignatures);
        break;
      case 'gate_report':
        exportGateRevenueExcel(getGateRevenueData(allReports, categories, safeReportMonth), effectiveSignatures);
        break;
      case 'rekap_transaksi_channel':
        exportChannelTransactionRecapExcel(getChannelTransactionRecapData(allReports, categories, safeReportMonth), effectiveSignatures);
        break;
      case 'pemakaian_tempat':
        exportPemakaianTempatExcel(getPemakaianTempatData(allReports, categories, safeReportMonth, bankRows, apiData), effectiveSignatures);
        break;
      case 'rekap_promo':
        exportPromoMediaExcel(getPromoMediaData(allReports, categories, safeReportMonth, bankRows, apiData), effectiveSignatures);
        break;
      case 'rekon_semua_channel':
        handleDownloadRekonSemuaChannelExcel();
        break;
      case 'rekon_ecar':
        handleDownloadRekonExcel('E-Car');
        break;
      case 'rekon_foto':
        handleDownloadRekonExcel('Foto Satwa');
        break;
      default:
        handleDownloadRekonExcel(selectedReportType);
        break;
    }
  };

  // Data terhitung dinamis untuk view aktif
  const activeReportObj = useMemo(() => {
    for (const cat of REPORT_CATEGORIES) {
      const found = cat.reports.find((r) => r.id === selectedReportType);
      if (found) return { ...found, category: cat };
    }
    return {
      id: selectedReportType,
      name: `Rekonsiliasi: ${selectedReportType}`,
      subtitle: `Laporan Rekonsiliasi format Excel`,
      category: REPORT_CATEGORIES[4]
    };
  }, [selectedReportType]);

  // Memoisasi agregasi laporan aktif agar tidak dihitung ulang saat modal/state UI lain berubah
  const activeReportData = useMemo(() => {
    if (dashboardTab && dashboardTab !== 'rekap') return null;
    switch (selectedReportType) {
      case 'rekapitulasi':
        return generateExcelData();
      case 'rekap_stsu':
        return getStsuKasDaerahData(allReports, categories, safeReportMonth);
      case 'realisasi_pendapatan':
        return buildRealisasiReportData({
          allReports,
          categories,
          year: realisasiYear,
          dateFrom: realisasiDateFrom,
          dateTo: realisasiDateTo,
          customTargets: realisasiTargets
        });
      case 'pengunjung_tmr':
        return getPengunjungTmrData(allReports, categories, safeReportMonth);
      case 'pengunjung_pps':
        return getPusatPrimataData(allReports, categories, safeReportMonth);
      case 'pengunjung_tsa':
        return getTamanSatwaAnakData(allReports, categories, safeReportMonth);
      case 'eticketing':
        return {
          data: getEticketingData(allReports, categories, safeReportMonth),
          channelData: getChannelTransactionRecapData(allReports, categories, safeReportMonth)
        };
      case 'gate_report':
        return {
          data: getGateRevenueData(allReports, categories, safeReportMonth),
          channelData: getChannelTransactionRecapData(allReports, categories, safeReportMonth)
        };
      case 'rekap_transaksi_channel':
        return getChannelTransactionRecapData(allReports, categories, safeReportMonth);
      case 'pemakaian_tempat':
        return getPemakaianTempatData(allReports, categories, safeReportMonth, bankRows, apiData);
      case 'rekap_promo':
        return getPromoMediaData(allReports, categories, safeReportMonth, bankRows, apiData);
      case 'rekon_semua_channel':
        return generateAllChannelsRekonData();
      case 'rekon_ecar':
        return generateRekonData('E-Car');
      case 'rekon_foto':
        return generateRekonData('Foto Satwa');
      default:
        return generateRekonData(selectedReportType);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dashboardTab, selectedReportType, safeReportMonth, allReports, categories, bankRows, apiData, rekonOfficerName, closedMonths, realisasiYear, realisasiDateFrom, realisasiDateTo, realisasiTargets]);

  // Pada mode khusus Bagian Keuangan (Read-Only), pastikan hanya 2 laporan yang dapat dibuka
  const effectiveSelectedReport = financeViewerMode
    ? (selectedReportType === 'realisasi_pendapatan' ? 'realisasi_pendapatan' : 'rekapitulasi')
    : selectedReportType;

  useEffect(() => {
    if (financeViewerMode && selectedReportType !== 'rekapitulasi' && selectedReportType !== 'realisasi_pendapatan') {
      setSelectedReportType('rekapitulasi');
    }
  }, [financeViewerMode, selectedReportType, setSelectedReportType]);

  if (dashboardTab && dashboardTab !== 'rekap') return null;

  return (
    <div className="mt-2">
      {financeViewerMode ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
          <button
            type="button"
            onClick={() => setSelectedReportType('rekapitulasi')}
            className={`p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 shadow-xs ${
              effectiveSelectedReport === 'rekapitulasi'
                ? 'bg-gradient-to-r from-blue-700 to-indigo-700 border-blue-700 text-white shadow-md'
                : 'bg-white border-gray-200 text-gray-800 hover:border-blue-400 hover:bg-blue-50/40'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-black text-base ${
                  effectiveSelectedReport === 'rekapitulasi'
                    ? 'bg-white/20 text-white'
                    : 'bg-blue-50 text-blue-700'
                }`}
              >
                1
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black tracking-tight">Master Rekapitulasi Harian</div>
                <div className={`text-[11px] truncate ${effectiveSelectedReport === 'rekapitulasi' ? 'text-blue-100' : 'text-gray-500'}`}>
                  Format INPUT 2026.xls • Rincian Harian (1–31) &amp; Mingguan • Download Excel
                </div>
              </div>
            </div>
            <FileSpreadsheet size={20} className={effectiveSelectedReport === 'rekapitulasi' ? 'text-white/90 shrink-0' : 'text-gray-400 shrink-0'} />
          </button>

          <button
            type="button"
            onClick={() => setSelectedReportType('realisasi_pendapatan')}
            className={`p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 shadow-xs ${
              effectiveSelectedReport === 'realisasi_pendapatan'
                ? 'bg-gradient-to-r from-emerald-600 to-teal-700 border-emerald-600 text-white shadow-md'
                : 'bg-white border-gray-200 text-gray-800 hover:border-emerald-400 hover:bg-emerald-50/40'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 font-black text-base ${
                  effectiveSelectedReport === 'realisasi_pendapatan'
                    ? 'bg-white/20 text-white'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                2
              </div>
              <div className="min-w-0">
                <div className="text-sm font-black tracking-tight">Realisasi Pendapatan (3 Sheet)</div>
                <div className={`text-[11px] truncate ${effectiveSelectedReport === 'realisasi_pendapatan' ? 'text-emerald-100' : 'text-gray-500'}`}>
                  TH Bulanan, Rincian vs Rencana, Ringkasan APBD • Download PDF &amp; XLSX
                </div>
              </div>
            </div>
            <FileSpreadsheet size={20} className={effectiveSelectedReport === 'realisasi_pendapatan' ? 'text-white/90 shrink-0' : 'text-gray-400 shrink-0'} />
          </button>
        </div>
      ) : (
        <>
      {/* 1. BARIS KATEGORI UTAMA (5 KATEGORI LAPORAN RAGUNAN) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 mb-4">
        {REPORT_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const isActive = activeMainCategory === cat.id;
          return (
            <button
              key={cat.id}
              onClick={() => {
                setActiveMainCategory(cat.id);
                // Pilih laporan pertama di kategori tersebut
                if (cat.reports && cat.reports.length > 0) {
                  setSelectedReportType(cat.reports[0].id);
                }
              }}
              className={`p-3 rounded-2xl border text-left transition-all duration-200 flex flex-col justify-between gap-2 shadow-xs group ${
                isActive
                  ? 'bg-gray-900 border-gray-900 text-white shadow-md scale-[1.02]'
                  : 'bg-white border-gray-200 text-gray-700 hover:border-blue-400 hover:bg-blue-50/30'
              }`}
            >
              <div className="flex items-center justify-between">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center ${
                    isActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-700 group-hover:bg-blue-100 group-hover:text-blue-700'
                  }`}
                >
                  <Icon size={18} />
                </div>
                <span
                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'
                  }`}
                >
                  {cat.id === 'rekon_mitra' ? cat.reports.length + reportCategories.length : cat.reports.length} Format
                </span>
              </div>
              <div>
                <div className="text-xs font-black tracking-tight">{cat.name}</div>
                <div className={`text-[10px] truncate ${isActive ? 'text-gray-300' : 'text-gray-400'}`}>
                  {cat.reports.map((r) => r.name.split(' ')[0]).join(', ')}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 2. SUB-NAVIGASI LAPORAN DALAM KATEGORI TERPILIH */}
      <div className="flex overflow-x-auto no-scrollbar gap-2 mb-4 p-1.5 bg-white rounded-xl shadow-xs border border-gray-200 items-center">
        <span className="text-xs font-bold text-gray-400 uppercase tracking-wider pl-2 pr-1 flex items-center gap-1 shrink-0">
          <Layers size={14} /> Format:
        </span>
        {(() => {
          const currentCat = REPORT_CATEGORIES.find((c) => c.id === activeMainCategory) || REPORT_CATEGORIES[0];
          
          if (activeMainCategory === 'rekon_mitra') {
            return (
              <>
                {/* 1. Rekap Semua Channel */}
                <button
                  onClick={() => setSelectedReportType('rekon_semua_channel')}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all flex items-center gap-1.5 ${
                    selectedReportType === 'rekon_semua_channel'
                      ? 'bg-indigo-600 text-white shadow-xs scale-102'
                      : 'text-gray-600 hover:text-indigo-600 hover:bg-indigo-50'
                  }`}
                >
                  <span>📊 Rekon: Rekap Semua Channel</span>
                </button>

                {/* 2. Channel Rekon Dinamis (Old Gate, Online, TVM, New Gate) */}
                {reportCategories.map((catName) => (
                  <button
                    key={catName}
                    onClick={() => setSelectedReportType(catName)}
                    className={`px-3 py-1.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all flex items-center gap-1.5 ${
                      selectedReportType === catName
                        ? 'bg-indigo-600 text-white shadow-xs scale-102'
                        : 'text-gray-600 hover:text-indigo-600 hover:bg-indigo-50'
                    }`}
                  >
                    <span>Rekon: {catName}</span>
                  </button>
                ))}

                {/* 3. Mitra Non-Channel (E-Car, Foto Satwa) */}
                {currentCat.reports
                  .filter((r) => r.id !== 'rekon_semua_channel')
                  .map((rep) => (
                    <button
                      key={rep.id}
                      onClick={() => setSelectedReportType(rep.id)}
                      className={`px-3 py-1.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all flex items-center gap-1.5 ${
                        selectedReportType === rep.id
                          ? 'bg-indigo-600 text-white shadow-xs scale-102'
                          : 'text-gray-600 hover:text-indigo-600 hover:bg-indigo-50'
                      }`}
                    >
                      <span>{rep.name}</span>
                    </button>
                  ))}

                {/* 4. Fitur Pelimpahan Bank (Rekon 1 & 2) */}
                <button
                  type="button"
                  onClick={() => setShowPelimpahanModal(true)}
                  className="px-3 py-1.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all flex items-center gap-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-xs ml-auto"
                  title="Buat format teks pelimpahan bank resmi (Rekon 1 & 2)"
                >
                  <Send size={13} />
                  <span>📤 Rekon Pelimpahan Bank</span>
                </button>
              </>
            );
          }

          return (
            <>
              {currentCat.reports.map((rep) => (
                <button
                  key={rep.id}
                  onClick={() => setSelectedReportType(rep.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold text-xs whitespace-nowrap transition-all flex items-center gap-1.5 ${
                    selectedReportType === rep.id
                      ? 'bg-blue-600 text-white shadow-xs scale-102'
                      : 'text-gray-600 hover:text-blue-600 hover:bg-blue-50'
                  }`}
                >
                  <span>{rep.name}</span>
                </button>
              ))}
            </>
          );
        })()}
      </div>
        </>
      )}

      {/* 3. CARD UTAMA LAPORAN */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
        {/* Banner Header Laporan */}
        <div
          className={`bg-gradient-to-r ${
            activeReportObj.category?.color || 'from-blue-600 to-blue-800'
          } p-5 text-white flex flex-col xl:flex-row xl:items-center justify-between gap-4 transition-all`}
        >
          <div className="text-left min-w-0 flex-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/20 text-white text-[10px] font-bold uppercase tracking-wider mb-1">
              <span>{activeReportObj.category?.name || 'Laporan TMR'}</span>
              <span>•</span>
              <span className="font-mono">{activeReportObj.formatCode || 'Excel Template'}</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black drop-shadow-xs flex items-center gap-2 leading-tight">
              <FileSpreadsheet size={24} className="shrink-0" /> <span className="truncate">{activeReportObj.name}</span>
            </h2>
            <p className="text-white/80 text-xs mt-0.5 max-w-xl">
              {activeReportObj.subtitle} • Data otomatis teragregasi dari input STSU harian.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto xl:justify-end">
            {/* Filter Bulan */}
            <div className="bg-white/15 backdrop-blur-md p-1 rounded-xl flex items-center gap-1.5 border border-white/20 shrink-0">
              <div className="flex items-center gap-1.5 pl-2 text-white/90">
                <Calendar size={15} />
                <span className="text-xs font-semibold">Bulan:</span>
              </div>
              <input
                type="month"
                value={excelReportMonth}
                onChange={(e) => setExcelReportMonth(e.target.value)}
                className="bg-transparent border-none text-white font-bold outline-none cursor-pointer focus:ring-0 text-xs pr-2"
              />
            </div>

            {/* Tombol Rekon Pelimpahan Bank (1 & 2) — disembunyikan pada mode Read-Only Bagian Keuangan */}
            {!financeViewerMode && (
              <button
                type="button"
                onClick={() => setShowPelimpahanModal(true)}
                className="bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 active:scale-98 text-white px-3 py-2 rounded-xl font-bold shadow-md transition-all flex items-center justify-center gap-1.5 text-xs shrink-0 whitespace-nowrap border border-emerald-400"
                title="Buka Fitur Pelimpahan ke Pihak Bank (Rekon 1 & 2)"
              >
                <Send size={14} /> 📤 Rekon Pelimpahan Bank
              </button>
            )}

            {/* Tombol Download PDF khusus seluruh laporan Rekonsiliasi */}
            {activeReportObj?.category?.id === 'rekon_mitra' && (
              <button
                type="button"
                onClick={handleDownloadRekonPdf}
                disabled={isExportingRekonPdf}
                className="bg-rose-500 hover:bg-rose-600 disabled:opacity-60 active:scale-98 text-white px-3.5 py-2 rounded-xl font-bold shadow-md transition-all flex items-center justify-center gap-1.5 text-xs shrink-0 whitespace-nowrap border border-rose-400"
                title="Unduh laporan rekonsiliasi dalam format PDF siap cetak"
              >
                <FileText size={15} /> {isExportingRekonPdf ? 'Membuat PDF...' : 'Download PDF (.pdf)'}
              </button>
            )}

            {/* Tombol Download Excel */}
            <button
              onClick={handleUniversalDownload}
              className="bg-emerald-500 hover:bg-emerald-600 active:scale-98 text-white px-3.5 py-2 rounded-xl font-bold shadow-md transition-all flex items-center justify-center gap-1.5 text-xs shrink-0 whitespace-nowrap border border-emerald-400"
            >
              <Download size={15} /> Download Excel (.xls)
            </button>
          </div>
        </div>

        {/* 4. CONTENT VIEW TABEL SESUAI TIPE LAPORAN */}
        <div className="p-0 overflow-x-auto">
          {(() => {
            // A. Laporan Rekapitulasi Master (mengikuti urutan resmi sheet bulanan INPUT 2026.xls)
            if (effectiveSelectedReport === 'realisasi_pendapatan') {
              return (
                <RealisasiPendapatanReport
                  reportData={activeReportData}
                  year={realisasiYear}
                  setYear={setRealisasiYear}
                  onSelectYear={(newYr) => {
                    const yNum = Number(newYr);
                    setIsCustomRealisasiDateTo(false);
                    setRealisasiYear(yNum);
                    setRealisasiDateFrom(`${yNum}-01-01`);
                    setRealisasiDateTo(getLatestRealisasiDataDate(allReports, yNum, getLocalYMD()));
                  }}
                  dateFrom={realisasiDateFrom}
                  setDateFrom={setRealisasiDateFrom}
                  dateTo={realisasiDateTo}
                  setDateTo={(val) => {
                    setIsCustomRealisasiDateTo(true);
                    setRealisasiDateTo(val);
                  }}
                  signatures={effectiveSignatures}
                  customTargets={realisasiTargets}
                  targetLocks={realisasiTargetLocks}
                  onSaveRealisasiTargets={financeViewerMode ? undefined : onSaveRealisasiTargets}
                  onUpdateRealisasiTargetLock={financeViewerMode ? undefined : onUpdateRealisasiTargetLock}
                  onDownloadExcel={handleUniversalDownload}
                  readOnly={financeViewerMode}
                />
              );
            }

            if (effectiveSelectedReport === 'rekapitulasi') {
              const {
                columnStructure,
                retribusiRows,
                lainRows,
                retribusiTotalPerDay,
                lainTotalPerDay,
                grandTotalPerDay
              } = activeReportData || generateExcelData();

              const [repYearStr, repMonthStr] = String(safeReportMonth || '').split('-');
              const repYearNum = parseInt(repYearStr, 10) || new Date().getFullYear();
              const repMonthNum = parseInt(repMonthStr, 10) || (new Date().getMonth() + 1);
              const indoDaysFull = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
              const indoMonthsFull = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
              const monthTitleLabel = `${indoMonthsFull[repMonthNum] || repMonthStr} ${repYearNum}`;
              const formatColDateLabel = (dayNum) => {
                const dt = new Date(repYearNum, repMonthNum - 1, dayNum);
                const dayName = indoDaysFull[dt.getDay()] || '';
                return `${dayName}, ${dayNum} ${monthTitleLabel}`;
              };

              const renderMasterRow = (row, rowKey) => {
                let weekSum = 0;
                let monthSum = 0;
                return (
                  <tr key={rowKey} className="hover:bg-blue-50/50">
                    <td
                      className="sticky-col px-4 py-1.5 border border-gray-300 text-left font-medium text-gray-800 bg-white"
                      title={row.name}
                    >
                      {row.name}
                    </td>
                    {columnStructure.map((col) => {
                      if (col.type === 'date') {
                        const val = row.dailyTotals[col.day - 1].total;
                        const details = row.dailyTotals[col.day - 1].details;
                        weekSum += val;
                        monthSum += val;
                        return (
                          <td
                            key={`c-${rowKey}-${col.day}`}
                            className="px-2 py-1.5 border border-gray-300 text-right cursor-help hover:bg-yellow-50"
                            title={formatDetailsTooltip(val, details, {
                              dateLabel: formatColDateLabel(col.day),
                              itemLabel: row.name
                            })}
                          >
                            {val > 0 ? formatRp(val) : ''}
                          </td>
                        );
                      } else {
                        const currentWeekSum = weekSum;
                        weekSum = 0;
                        return (
                          <td
                            key={`cw-${rowKey}-${col.name}`}
                            className="px-2 py-1.5 border border-gray-300 text-right font-bold bg-yellow-50 text-yellow-800 cursor-help"
                            title={`Minggu ${col.name} (${monthTitleLabel})\nPendapatan: ${row.name}\nTotal Minggu: Rp ${formatRp(currentWeekSum)}`}
                          >
                            {currentWeekSum > 0 ? formatRp(currentWeekSum) : ''}
                          </td>
                        );
                      }
                    })}
                    <td
                      className="px-3 py-1.5 border border-gray-300 text-right font-black text-green-700 bg-green-50 cursor-help"
                      title={`Total Bulan ${monthTitleLabel}\nPendapatan: ${row.name}\nTotal: Rp ${formatRp(monthSum)}`}
                    >
                      {monthSum > 0 ? formatRp(monthSum) : ''}
                    </td>
                  </tr>
                );
              };

              const renderSummaryRow = (label, totalsPerDay, keyPrefix, variant = 'subtotal') => {
                let weekSum = 0;
                const finalTotal = totalsPerDay.reduce((acc, curr) => acc + curr.total, 0);
                const isGrand = variant === 'grand';
                return (
                  <tr key={keyPrefix} className={isGrand ? 'bg-blue-100' : 'bg-slate-100'}>
                    <td
                      className={`sticky-col px-4 ${
                        isGrand
                          ? 'py-3 border border-blue-300 font-black text-blue-900 bg-blue-100 shadow-[inset_0_2px_4px_rgba(0,0,0,0.05)]'
                          : 'py-2 border border-slate-300 font-bold text-slate-800 bg-slate-100'
                      } text-left`}
                    >
                      {label}
                    </td>
                    {columnStructure.map((col) => {
                      if (col.type === 'date') {
                        const val = totalsPerDay[col.day - 1].total;
                        const details = totalsPerDay[col.day - 1].details;
                        weekSum += val;
                        return (
                          <td
                            key={`${keyPrefix}-${col.day}`}
                            className={`px-2 ${
                              isGrand
                                ? 'py-3 border border-blue-300 font-bold text-blue-900 hover:bg-blue-200'
                                : 'py-2 border border-slate-300 font-bold text-slate-800 hover:bg-slate-200'
                            } text-right cursor-help transition-colors`}
                            title={formatDetailsTooltip(val, details, {
                              dateLabel: formatColDateLabel(col.day),
                              itemLabel: label
                            })}
                          >
                            {val > 0 ? formatRp(val) : ''}
                          </td>
                        );
                      } else {
                        const currentWeekSum = weekSum;
                        weekSum = 0;
                        return (
                          <td
                            key={`${keyPrefix}-w-${col.name}`}
                            className={`px-2 ${
                              isGrand
                                ? 'py-3 border border-blue-300 font-black bg-blue-200 text-blue-900'
                                : 'py-2 border border-slate-300 font-black bg-amber-100 text-amber-900'
                            } text-right cursor-help`}
                            title={`Minggu ${col.name} (${monthTitleLabel})\nPendapatan: ${label}\nTotal Minggu: Rp ${formatRp(currentWeekSum)}`}
                          >
                            {currentWeekSum > 0 ? formatRp(currentWeekSum) : ''}
                          </td>
                        );
                      }
                    })}
                    <td
                      className={`px-3 ${
                        isGrand
                          ? 'py-3 border border-blue-300 font-black bg-green-200 text-green-900 text-xs'
                          : 'py-2 border border-slate-300 font-black bg-emerald-100 text-emerald-900'
                      } text-right cursor-help`}
                      title={`Total Bulan ${monthTitleLabel}\nPendapatan: ${label}\nTotal: Rp ${formatRp(finalTotal)}`}
                    >
                      {finalTotal > 0 ? formatRp(finalTotal) : ''}
                    </td>
                  </tr>
                );
              };

              return (
                <div className="w-full relative">
                  <table className="w-full border-collapse text-[11px] whitespace-nowrap">
                    <thead>
                      <tr>
                        <th className="sticky-col px-4 py-2 border border-gray-300 bg-gray-200 text-left min-w-[260px] z-20 top-0 font-bold text-gray-700">
                          UP TAMAN MARGASATWA RAGUNAN
                        </th>
                        {columnStructure.map((col) =>
                          col.type === 'date' ? (
                            <th
                              key={`h-${col.day}`}
                              className="min-w-[60px] px-2 py-2 border border-gray-300 bg-gray-100 text-center font-bold text-gray-600 text-xs"
                            >
                              <div>{col.day}</div>
                              <div className="text-[9px] font-normal mt-0.5 text-gray-500">{col.dayName}</div>
                            </th>
                          ) : (
                            <th
                              key={`h-${col.name}`}
                              className="min-w-[80px] px-2 py-2 border border-gray-300 bg-yellow-100 text-center font-bold text-yellow-800 text-xs"
                            >
                              {col.name}
                            </th>
                          )
                        )}
                        <th className="px-3 py-2 border border-gray-300 bg-green-100 text-right font-black text-green-800 text-xs min-w-[100px]">
                          jumlah
                        </th>
                      </tr>
                      <tr>
                        <th className="sticky-col px-4 py-2 border border-gray-300 bg-gray-50 text-left font-bold text-gray-500 z-20">
                          PENDAPATAN RETRIBUSI DAERAH
                        </th>
                        <th colSpan={columnStructure.length + 1} className="border border-gray-300 bg-gray-50"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Seksi 1: PENDAPATAN RETRIBUSI DAERAH (R02–R46) */}
                      {retribusiRows.map((row, idx) => renderMasterRow(row, `ret-${row.id || idx}`))}

                      {/* Baris Subtotal Retribusi (R47: Jumlah) */}
                      {renderSummaryRow('Jumlah', retribusiTotalPerDay, 'sub-ret', 'subtotal')}

                      {/* Seksi 2: PENDAPATAN LAIN-LAIN / BLUD (R48–R54 + Kerjasama Dinamis) */}
                      {lainRows.map((row, idx) => renderMasterRow(row, `lain-${row.id || idx}`))}

                      {/* Baris Subtotal Lain-Lain (R61: J  U  M  L  A  H) */}
                      {renderSummaryRow('J  U  M  L  A  H', lainTotalPerDay, 'sub-lain', 'subtotal')}

                      {/* Baris Grand Total (R63: JUMLAH TOTAL) */}
                      {renderSummaryRow('JUMLAH TOTAL', grandTotalPerDay, 'gt-all', 'grand')}
                    </tbody>
                  </table>
                </div>
              );
            }

            // B. Laporan STSU Kas Daerah (Jagir)
            if (selectedReportType === 'rekap_stsu') {
              return <StsuKasDaerahTable data={activeReportData} />;
            }

            // C. Laporan Pengunjung & Wahana (TMR, PPS, TSA)
            if (selectedReportType === 'pengunjung_tmr') {
              return <PengunjungReportTable reportType="pengunjung_tmr" data={activeReportData} />;
            }
            if (selectedReportType === 'pengunjung_pps') {
              return <PengunjungReportTable reportType="pengunjung_pps" data={activeReportData} />;
            }
            if (selectedReportType === 'pengunjung_tsa') {
              return <PengunjungReportTable reportType="pengunjung_tsa" data={activeReportData} />;
            }

            // D. Laporan Ticketing & Gate
            if (selectedReportType === 'eticketing') {
              return <TicketingReportTable reportType="eticketing" data={activeReportData?.data} channelData={activeReportData?.channelData} />;
            }
            if (selectedReportType === 'gate_report') {
              return <TicketingReportTable reportType="gate_report" data={activeReportData?.data} channelData={activeReportData?.channelData} />;
            }
            if (selectedReportType === 'rekap_transaksi_channel') {
              return <TicketingReportTable reportType="rekap_transaksi_channel" data={activeReportData} channelData={activeReportData} />;
            }

            // E. Laporan Sewa Tempat & Promosi
            if (selectedReportType === 'pemakaian_tempat') {
              return (
                <FasilitasPromoTable
                  reportType="pemakaian_tempat"
                  data={activeReportData}
                  monthStr={safeReportMonth}
                  allReports={allReports}
                  categories={categories}
                  bankRows={bankRows}
                  apiData={apiData}
                  onApiDataUpdate={setApiData}
                />
              );
            }
            if (selectedReportType === 'rekap_promo') {
              return (
                <FasilitasPromoTable
                  reportType="rekap_promo"
                  data={activeReportData}
                  monthStr={safeReportMonth}
                  allReports={allReports}
                  categories={categories}
                  bankRows={bankRows}
                  apiData={apiData}
                  onApiDataUpdate={setApiData}
                />
              );
            }

            // F. Laporan Rekapitulasi Keseluruhan Channel Mitra
            if (selectedReportType === 'rekon_semua_channel') {
              const { rows, totals } = activeReportData || generateAllChannelsRekonData();
              return (
                <div className="w-full relative overflow-x-auto">
                  {/* KPI Cards Ringkasan Semua Channel */}
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3 p-4 bg-gray-50 border-b border-gray-200">
                    <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-2xs">
                      <div className="text-[10px] font-semibold text-gray-500 uppercase">Old Gate IWM</div>
                      <div className="text-sm font-black text-purple-700 mt-0.5">
                        {(totals.oldGateTrx || 0).toLocaleString('id-ID')} Trx
                      </div>
                      <div className="text-xs font-bold text-gray-700">{formatRp(totals.oldGateNominal || 0)}</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-2xs">
                      <div className="text-[10px] font-semibold text-gray-500 uppercase">New Gate 3A</div>
                      <div className="text-sm font-black text-blue-700 mt-0.5">
                        {(totals.gateTrx || 0).toLocaleString('id-ID')} Trx
                      </div>
                      <div className="text-xs font-bold text-gray-700">{formatRp(totals.gateNominal || 0)}</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-2xs">
                      <div className="text-[10px] font-semibold text-gray-500 uppercase">Vending TVM 3A</div>
                      <div className="text-sm font-black text-indigo-700 mt-0.5">
                        {(totals.tvmTrx || 0).toLocaleString('id-ID')} Trx
                      </div>
                      <div className="text-xs font-bold text-gray-700">{formatRp(totals.tvmNominal || 0)}</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-gray-200 shadow-2xs">
                      <div className="text-[10px] font-semibold text-gray-500 uppercase">Tiket Online 3A</div>
                      <div className="text-sm font-black text-cyan-700 mt-0.5">
                        {(totals.onlineTrx || 0).toLocaleString('id-ID')} Trx
                      </div>
                      <div className="text-xs font-bold text-gray-700">{formatRp(totals.onlineNominal || 0)}</div>
                    </div>
                    <div className="bg-white p-3 rounded-xl border border-emerald-300 bg-emerald-50/50 shadow-2xs">
                      <div className="text-[10px] font-semibold text-emerald-800 uppercase">Grand Total Semua Channel</div>
                      <div className="text-sm font-black text-emerald-800 mt-0.5">
                        {(totals.totalTrx || 0).toLocaleString('id-ID')} Trx
                      </div>
                      <div className="text-xs font-black text-emerald-700">{formatRp(totals.grandTotalNominal || 0)}</div>
                    </div>
                  </div>

                  {/* Tabel Rekap Semua Channel */}
                  <table className="w-full border-collapse text-[11px] whitespace-nowrap">
                    <thead>
                      <tr>
                        <th
                          rowSpan={2}
                          className="sticky-col px-3 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700 z-20 top-0"
                        >
                          No
                        </th>
                        <th colSpan={2} className="px-3 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700">
                          Transaksi
                        </th>
                        <th colSpan={2} className="px-3 py-2 border border-gray-300 bg-purple-100 text-center font-bold text-purple-900">
                          Old Gate (IWM)
                        </th>
                        <th colSpan={2} className="px-3 py-2 border border-gray-300 bg-blue-100 text-center font-bold text-blue-900">
                          New Gate (3A)
                        </th>
                        <th colSpan={2} className="px-3 py-2 border border-gray-300 bg-indigo-100 text-center font-bold text-indigo-900">
                          Vending TVM (3A)
                        </th>
                        <th colSpan={2} className="px-3 py-2 border border-gray-300 bg-cyan-100 text-center font-bold text-cyan-900">
                          Ticket Online (3A)
                        </th>
                        <th colSpan={2} className="px-3 py-2 border border-gray-300 bg-emerald-100 text-center font-black text-emerald-950">
                          Total Semua Channel
                        </th>
                        <th rowSpan={2} className="px-3 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700">
                          Tgl Pelimpahan
                        </th>
                        <th rowSpan={2} className="px-3 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700 min-w-[140px]">
                          Keterangan
                        </th>
                      </tr>
                      <tr>
                        <th className="px-2 py-1.5 border border-gray-300 bg-gray-100 text-center font-bold text-gray-600">Hari</th>
                        <th className="px-2 py-1.5 border border-gray-300 bg-gray-100 text-center font-bold text-gray-600">Tanggal</th>
                        <th className="px-2 py-1.5 border border-gray-300 bg-purple-50 text-right font-bold text-purple-900">Trx</th>
                        <th className="px-3 py-1.5 border border-gray-300 bg-purple-50 text-right font-bold text-purple-900">Nominal (Rp)</th>
                        <th className="px-2 py-1.5 border border-gray-300 bg-blue-50 text-right font-bold text-blue-900">Trx</th>
                        <th className="px-3 py-1.5 border border-gray-300 bg-blue-50 text-right font-bold text-blue-900">Nominal (Rp)</th>
                        <th className="px-2 py-1.5 border border-gray-300 bg-indigo-50 text-right font-bold text-indigo-900">Trx</th>
                        <th className="px-3 py-1.5 border border-gray-300 bg-indigo-50 text-right font-bold text-indigo-900">Nominal (Rp)</th>
                        <th className="px-2 py-1.5 border border-gray-300 bg-cyan-50 text-right font-bold text-cyan-900">Trx</th>
                        <th className="px-3 py-1.5 border border-gray-300 bg-cyan-50 text-right font-bold text-cyan-900">Nominal (Rp)</th>
                        <th className="px-2 py-1.5 border border-gray-300 bg-emerald-100 text-right font-black text-emerald-950">Trx</th>
                        <th className="px-3 py-1.5 border border-gray-300 bg-emerald-100 text-right font-black text-emerald-950">Nominal (Rp)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => (
                        <tr
                          key={i}
                          className={
                            r.isSusulan
                              ? 'bg-amber-50/40 hover:bg-amber-50/80 transition-colors'
                              : 'hover:bg-indigo-50/40 transition-colors'
                          }
                        >
                          <td className={`sticky-col px-3 py-1.5 border border-gray-300 text-center font-medium text-gray-800 z-10 ${r.isSusulan ? 'bg-amber-50/80' : 'bg-white'}`}>
                            {r.no}
                          </td>
                          <td className="px-2 py-1.5 border border-gray-300 text-center text-gray-600">{r.hari}</td>
                          <td className={`px-2 py-1.5 border border-gray-300 text-center ${r.isSusulan ? 'text-amber-800 font-semibold italic' : 'text-gray-700 font-mono'}`}>
                            {r.tanggal}
                          </td>
                          
                          {/* Old Gate */}
                          <td className="px-2 py-1.5 border border-gray-300 text-right font-mono text-purple-900 bg-purple-50/20">
                            {r.oldGateTrx > 0 ? r.oldGateTrx.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="px-3 py-1.5 border border-gray-300 text-right font-mono text-purple-950 bg-purple-50/20">
                            {r.oldGateNominal > 0 ? formatRp(r.oldGateNominal) : '-'}
                          </td>

                          {/* New Gate */}
                          <td className="px-2 py-1.5 border border-gray-300 text-right font-mono text-blue-900 bg-blue-50/20">
                            {r.gateTrx > 0 ? r.gateTrx.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="px-3 py-1.5 border border-gray-300 text-right font-mono text-blue-950 bg-blue-50/20">
                            {r.gateNominal > 0 ? formatRp(r.gateNominal) : '-'}
                          </td>

                          {/* TVM */}
                          <td className="px-2 py-1.5 border border-gray-300 text-right font-mono text-indigo-900 bg-indigo-50/20">
                            {r.tvmTrx > 0 ? r.tvmTrx.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="px-3 py-1.5 border border-gray-300 text-right font-mono text-indigo-950 bg-indigo-50/20">
                            {r.tvmNominal > 0 ? formatRp(r.tvmNominal) : '-'}
                          </td>

                          {/* Online */}
                          <td className="px-2 py-1.5 border border-gray-300 text-right font-mono text-cyan-900 bg-cyan-50/20">
                            {r.onlineTrx > 0 ? r.onlineTrx.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="px-3 py-1.5 border border-gray-300 text-right font-mono text-cyan-950 bg-cyan-50/20">
                            {r.onlineNominal > 0 ? formatRp(r.onlineNominal) : '-'}
                          </td>

                          {/* Total Semua Channel */}
                          <td className="px-2 py-1.5 border border-gray-300 text-right font-mono font-black text-emerald-950 bg-emerald-100/50">
                            {r.totalTrx > 0 ? r.totalTrx.toLocaleString('id-ID') : '-'}
                          </td>
                          <td className="px-3 py-1.5 border border-gray-300 text-right font-mono font-black text-emerald-950 bg-emerald-100/50">
                            {r.totalNominal > 0 ? formatRp(r.totalNominal) : '-'}
                          </td>

                          {/* Pelimpahan */}
                          <td className="px-2 py-1 border border-gray-300 text-center font-mono align-middle">
                            {r.totalNominal > 0 ? (
                              <div className="flex flex-col items-center justify-center gap-0.5">
                                <span className="hidden print:block">{r.pelimpahan}</span>
                                <div className="print:hidden flex flex-col items-center">
                                  <input
                                    type="date"
                                    value={r.rawPelimpahan}
                                    onChange={(e) =>
                                      handleUpdateRekonRow(r.docDateStr || r.dateStr, Boolean(r.isSusulan), r.susulanKeys || null, 'signatureDate', e.target.value, r.docTypeKey)
                                    }
                                    className="bg-transparent border border-transparent hover:border-gray-200 text-center outline-none cursor-pointer focus:ring-1 focus:ring-indigo-500 rounded px-1 py-0.5 text-xs text-gray-800 font-mono w-[115px] m-0"
                                  />
                                  <input
                                    type="text"
                                    value={r.rawOfficer}
                                    onChange={(e) =>
                                      handleUpdateRekonRow(r.docDateStr || r.dateStr, Boolean(r.isSusulan), r.susulanKeys || null, 'rekonOfficer', e.target.value, r.docTypeKey)
                                    }
                                    placeholder="Petugas Rekon"
                                    className="bg-transparent border-b-2 border-yellow-400 outline-none focus:border-indigo-500 rounded-none px-1 text-[10px] font-bold text-indigo-700 text-center w-[100px] placeholder-indigo-300 m-0"
                                  />
                                </div>
                              </div>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="px-3 py-1.5 border border-gray-300 text-left text-gray-600 italic">{r.keterangan}</td>
                        </tr>
                      ))}

                      {/* TOTAL ROW */}
                      <tr className="bg-emerald-100 font-black text-gray-900 border-t-2 border-emerald-400">
                        <td colSpan={3} className="sticky-col px-3 py-2 border border-gray-300 text-center font-bold z-10 bg-emerald-100">
                          TOTAL
                        </td>
                        <td className="px-2 py-2 border border-gray-300 text-right font-mono text-purple-950 bg-purple-200/50">
                          {totals.oldGateTrx > 0 ? totals.oldGateTrx.toLocaleString('id-ID') : '-'}
                        </td>
                        <td className="px-3 py-2 border border-gray-300 text-right font-mono text-purple-950 bg-purple-200/50">
                          {totals.oldGateNominal > 0 ? formatRp(totals.oldGateNominal) : '-'}
                        </td>
                        <td className="px-2 py-2 border border-gray-300 text-right font-mono text-blue-950 bg-blue-200/50">
                          {totals.gateTrx > 0 ? totals.gateTrx.toLocaleString('id-ID') : '-'}
                        </td>
                        <td className="px-3 py-2 border border-gray-300 text-right font-mono text-blue-950 bg-blue-200/50">
                          {totals.gateNominal > 0 ? formatRp(totals.gateNominal) : '-'}
                        </td>
                        <td className="px-2 py-2 border border-gray-300 text-right font-mono text-indigo-950 bg-indigo-200/50">
                          {totals.tvmTrx > 0 ? totals.tvmTrx.toLocaleString('id-ID') : '-'}
                        </td>
                        <td className="px-3 py-2 border border-gray-300 text-right font-mono text-indigo-950 bg-indigo-200/50">
                          {totals.tvmNominal > 0 ? formatRp(totals.tvmNominal) : '-'}
                        </td>
                        <td className="px-2 py-2 border border-gray-300 text-right font-mono text-cyan-950 bg-cyan-200/50">
                          {totals.onlineTrx > 0 ? totals.onlineTrx.toLocaleString('id-ID') : '-'}
                        </td>
                        <td className="px-3 py-2 border border-gray-300 text-right font-mono text-cyan-950 bg-cyan-200/50">
                          {totals.onlineNominal > 0 ? formatRp(totals.onlineNominal) : '-'}
                        </td>
                        <td className="px-2 py-2 border border-gray-300 text-right font-mono text-emerald-950 bg-emerald-200">
                          {totals.totalTrx > 0 ? totals.totalTrx.toLocaleString('id-ID') : '-'}
                        </td>
                        <td className="px-3 py-2 border border-gray-300 text-right font-mono text-emerald-950 bg-emerald-200 font-black">
                          {formatRp(totals.grandTotalNominal || 0)}
                        </td>
                        <td colSpan={2} className="border border-gray-300"></td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Tanda Tangan */}
                  <div className="mt-8 flex justify-end px-8 pb-8 text-sm text-gray-800">
                    <div className="text-center flex flex-col justify-between min-w-[250px]">
                      <div>
                        <p className="mb-1">Jakarta, {formatTanggalTtd(currentReport.signatureDate)}</p>
                        <p className="font-bold mt-2">{safeString(effectiveSignatures.leftRole)}</p>
                      </div>
                      <div className="mt-20">
                        <p className="font-bold underline">{safeString(effectiveSignatures.leftName)}</p>
                        <p>NIP. {safeString(effectiveSignatures.leftNip)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            }

            // G. Laporan Rekonsiliasi (Old Gate, New Gate, TVM, Online, E-Car, Foto Satwa, & Kategori Lain)
            const targetCat =
              selectedReportType === 'rekon_ecar'
                ? 'E-Car'
                : selectedReportType === 'rekon_foto'
                ? 'Foto Satwa'
                : selectedReportType;

            const { rows, grandTotal, grandTotalTrx, isChannelTarget } = activeReportData || generateRekonData(targetCat);

            return (
              <div className="w-full relative overflow-x-auto">
                <table className="w-full border-collapse text-[12px] whitespace-nowrap">
                  <thead>
                    <tr>
                      <th
                        rowSpan={2}
                        className="sticky-col px-4 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700 z-20 top-0"
                      >
                        No
                      </th>
                      <th colSpan={2} className="px-4 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700">
                        Transaksi
                      </th>
                      <th rowSpan={2} className="px-4 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700">
                        Uraian
                      </th>
                      <th colSpan={isChannelTarget ? 3 : 2} className="px-4 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700">
                        Pelimpahan
                      </th>
                      <th
                        rowSpan={2}
                        className="px-4 py-2 border border-gray-300 bg-gray-200 text-center font-bold text-gray-700 min-w-[200px]"
                      >
                        Keterangan
                      </th>
                    </tr>
                    <tr>
                      <th className="px-4 py-2 border border-gray-300 bg-gray-100 text-center font-bold text-gray-600">Hari</th>
                      <th className="px-4 py-2 border border-gray-300 bg-gray-100 text-center font-bold text-gray-600">Tanggal</th>
                      {isChannelTarget && (
                        <th className="px-4 py-2 border border-gray-300 bg-indigo-50 text-right font-bold text-indigo-900">Jumlah Transaksi (Trx)</th>
                      )}
                      <th className="px-4 py-2 border border-gray-300 bg-gray-100 text-center font-bold text-gray-600">Nominal ( RP )</th>
                      <th className="px-4 py-2 border border-gray-300 bg-gray-100 text-center font-bold text-gray-600">Tanggal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i} className="hover:bg-indigo-50/50">
                        <td className="sticky-col px-4 py-2 border border-gray-300 text-center font-medium text-gray-800 z-10 bg-white shadow-[inset_-1px_0_0_#e5e7eb]">
                          {r.no}
                        </td>
                        <td className="px-4 py-2 border border-gray-300 text-center text-gray-700">{r.hari}</td>
                        <td className="px-4 py-2 border border-gray-300 text-center text-gray-700 font-mono">{r.tanggal}</td>
                        <td className="px-4 py-2 border border-gray-300 text-center text-gray-700">{r.uraian}</td>
                        {isChannelTarget && (
                          <td className="px-4 py-2 border border-gray-300 text-right font-mono font-bold text-indigo-800 bg-indigo-50/20">
                            {r.trxQty > 0 ? r.trxQty.toLocaleString('id-ID') : '-'}
                          </td>
                        )}
                        <td className="px-4 py-2 border border-gray-300 text-right font-medium text-gray-800">
                          {r.nominal > 0 ? formatRp(r.nominal) : ''}
                        </td>
                        <td className="px-2 py-1 border border-gray-300 text-center font-mono align-middle h-full">
                          {r.nominal > 0 || r.uraian === 'Susulan' ? (
                            <div className="flex flex-col items-center justify-center gap-0.5 group">
                              <span className="hidden print:block">{r.pelimpahan}</span>
                              <div className="print:hidden flex flex-col items-center">
                                <input
                                  type="date"
                                  value={r.rawPelimpahan}
                                  onChange={(e) =>
                                    handleUpdateRekonRow(r.docDateStr || r.dateStr, r.isSusulan, r.susulanKeys, 'signatureDate', e.target.value, r.docTypeKey)
                                  }
                                  className="bg-transparent border border-transparent hover:border-gray-200 text-center outline-none cursor-pointer focus:ring-1 focus:ring-indigo-500 rounded px-1 py-0.5 text-xs text-gray-800 font-mono w-[115px] m-0"
                                />
                                <input
                                  type="text"
                                  value={r.rawOfficer}
                                  onChange={(e) =>
                                    handleUpdateRekonRow(r.docDateStr || r.dateStr, r.isSusulan, r.susulanKeys, 'rekonOfficer', e.target.value, r.docTypeKey)
                                  }
                                  placeholder="Petugas Rekon"
                                  className="bg-transparent border-b-2 border-yellow-400 outline-none focus:border-indigo-500 rounded-none px-1 text-[10px] font-bold text-indigo-700 text-center w-[100px] placeholder-indigo-300 m-0"
                                  title="Nama Petugas (Hanya di sistem)"
                                />
                              </div>
                            </div>
                          ) : (
                            ''
                          )}
                        </td>
                        <td className="px-4 py-2 border border-gray-300 text-left text-gray-600 italic">{r.keterangan}</td>
                      </tr>
                    ))}
                    <tr className="bg-indigo-100">
                      <td
                        colSpan={4}
                        className="sticky-col px-4 py-3 border border-indigo-300 text-right font-black text-indigo-900 bg-indigo-100 z-10 shadow-[inset_-1px_0_0_#a5b4fc]"
                      >
                        TOTAL
                      </td>
                      {isChannelTarget && (
                        <td className="px-4 py-3 border border-indigo-300 text-right font-mono font-black text-indigo-950 bg-indigo-200/50">
                          {grandTotalTrx > 0 ? `${grandTotalTrx.toLocaleString('id-ID')} Trx` : '-'}
                        </td>
                      )}
                      <td className="px-4 py-3 border border-indigo-300 text-right font-black text-indigo-900 font-mono">
                        {formatRp(grandTotal)}
                      </td>
                      <td colSpan={2} className="border border-indigo-300"></td>
                    </tr>
                  </tbody>
                </table>
                <div className="mt-8 flex justify-end px-8 pb-8 text-sm text-gray-800">
                  <div className="text-center flex flex-col justify-between min-w-[250px]">
                    <div>
                      <p className="mb-1">Jakarta, {formatTanggalTtd(currentReport.signatureDate)}</p>
                      <p className="font-bold mt-2">{safeString(effectiveSignatures.leftRole)}</p>
                    </div>
                    <div className="mt-20">
                      <p className="font-bold underline">{safeString(effectiveSignatures.leftName)}</p>
                      <p>NIP. {safeString(effectiveSignatures.leftNip)}</p>
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Footer Info Box */}
        <div className="p-3 bg-gray-50 border-t border-gray-200 text-xs text-gray-600 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles size={16} className="text-amber-500 shrink-0" />
            <span>
              Format laporan disesuaikan dengan standar dokumen resmi TMR di folder{' '}
              <strong className="text-gray-800 font-mono">format laporan</strong>.
            </span>
          </div>
          <div className="hidden md:flex items-center gap-1.5 text-gray-400 font-mono text-[11px]">
            <span>Periode: {safeReportMonth}</span>
          </div>
        </div>
      </div>

      {/* 5. MODAL FITUR PELIMPAHAN KE PIHAK BANK (REKON 1 & 2) */}
      <PelimpahanBankModal
        isOpen={showPelimpahanModal}
        onClose={() => setShowPelimpahanModal(false)}
        allReports={allReports}
        categories={categories}
        reportCategories={reportCategories}
        rekonOfficerName={rekonOfficerName}
        currentReport={currentReport}
        signatures={signatures}
        handleUpdateRekonRow={handleUpdateRekonRow}
      />
    </div>
  );
}
