import React, { useState, useMemo } from 'react';
import {
  Calendar,
  Download,
  Edit3,
  RotateCcw,
  Save,
  X,
  TrendingUp,
  Users,
  Car,
  Target,
  FileSpreadsheet,
  FileText,
  Copy,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Loader2
} from 'lucide-react';
import { formatRp, formatTanggalTtd, getLocalYMD, safeString } from '../../../utils/formatters';
import {
  REALISASI_MONTH_SHORT,
  RETRIBUSI_GROUPS,
  BLUD_GROUPS,
  REALISASI_ITEMS_DEF,
  DEFAULT_TARGETS_2026
} from '../../../data/realisasiBaseline2026';
import { getEffectiveRealisasiTargets } from '../../../utils/realisasiReportHelper';
import {
  exportRealisasiSingleSheetXlsx,
  exportRealisasiSingleSheetPdf
} from '../../../utils/realisasiSingleExporter';

const fmtPct = (v) => `${(Number(v) || 0).toFixed(2)}%`;
const fmtNum = (v) => (Number(v) || 0).toLocaleString('id-ID');
const fmtVol = (v) => Math.round(Number(v) || 0).toLocaleString('id-ID');

/**
 * Komponen Laporan Realisasi Pendapatan & Pengunjung (3 Sheet)
 * Mengikuti format resmi "REALISASI 01 S.D 7 DESEMBER 2026.xlsx":
 *   - Sheet 1: TH YYYY (Rekap Pengunjung, Kendaraan, & Realisasi Bulanan Jan–Des)
 *   - Sheet 2: Rincian Realisasi vs Rencana + Breakdown Bulanan Jan–Des
 *   - Sheet 3: Ringkasan Eksekutif APBD vs Realisasi per Kode Rekening
 */
export default function RealisasiPendapatanReport({
  reportData,
  year,
  setYear,
  onSelectYear,
  dateFrom,
  setDateFrom,
  dateTo,
  setDateTo,
  signatures = {},
  customTargets = {},
  targetLocks = {},
  onSaveRealisasiTargets,
  onUpdateRealisasiTargetLock,
  onDownloadExcel,
  readOnly = false
}) {
  const [activeSheet, setActiveSheet] = useState('sheet1'); // 'sheet1' | 'sheet2' | 'sheet3'
  const [showMonthlyCols, setShowMonthlyCols] = useState(false);
  const [showTargetEditor, setShowTargetEditor] = useState(false);
  const [draftTargets, setDraftTargets] = useState({});
  const [revisionTypeDraft, setRevisionTypeDraft] = useState('APBD');
  const [exportingPdfKey, setExportingPdfKey] = useState(null);

  const currentYearLock = useMemo(() => {
    const raw = targetLocks?.[String(year)];
    if (!raw || typeof raw !== 'object') {
      return { locked: false, revisionType: 'APBD', note: '', updatedAt: '' };
    }
    return {
      locked: Boolean(raw.locked),
      revisionType: raw.revisionType === 'APBD-P' ? 'APBD-P' : 'APBD',
      note: String(raw.note || ''),
      updatedAt: String(raw.updatedAt || '')
    };
  }, [targetLocks, year]);

  const isTargetLocked = currentYearLock.locked;

  const availableYears = useMemo(() => {
    const base = [2026, 2027, 2028];
    const currentYr = new Date().getFullYear();
    if (!base.includes(currentYr)) base.push(currentYr);
    if (year && !base.includes(Number(year))) base.push(Number(year));
    return base.sort((a, b) => a - b);
  }, [year]);

  const openTargetEditor = () => {
    const cur = getEffectiveRealisasiTargets(year, customTargets?.[String(year)]);
    setDraftTargets(cur);
    setRevisionTypeDraft(currentYearLock.revisionType || 'APBD');
    setShowTargetEditor(true);
  };

  const handleSaveTargets = (e, lockAfterSave = false) => {
    if (e && typeof e.preventDefault === 'function') e.preventDefault();
    if (isTargetLocked) return;
    if (typeof onSaveRealisasiTargets === 'function') {
      const cleaned = {};
      REALISASI_ITEMS_DEF.forEach((it) => {
        cleaned[it.id] = Number(draftTargets[it.id]) || 0;
      });
      onSaveRealisasiTargets(String(year), cleaned, {
        ...currentYearLock,
        locked: lockAfterSave,
        revisionType: revisionTypeDraft === 'APBD-P' ? 'APBD-P' : 'APBD',
        updatedAt: new Date().toISOString()
      });
    }
    setShowTargetEditor(false);
  };

  const handleToggleModalLock = () => {
    if (isTargetLocked) {
      if (!window.confirm(`Buka kunci target pendapatan Tahun ${year} untuk revisi APBD-P?`)) return;
      if (typeof onUpdateRealisasiTargetLock === 'function') {
        onUpdateRealisasiTargetLock(String(year), {
          ...currentYearLock,
          locked: false,
          updatedAt: new Date().toISOString()
        });
      }
    } else {
      handleSaveTargets(null, true);
    }
  };

  const handleCopyFrom2026 = () => {
    if (isTargetLocked) return;
    setDraftTargets({ ...DEFAULT_TARGETS_2026 });
  };

  const handleResetYearTargets = () => {
    if (isTargetLocked) return;
    if (Number(year) === 2026) {
      setDraftTargets({ ...DEFAULT_TARGETS_2026 });
    } else {
      const zeros = {};
      REALISASI_ITEMS_DEF.forEach((it) => {
        zeros[it.id] = 0;
      });
      setDraftTargets(zeros);
    }
  };

  const handleYearSwitch = (newYr) => {
    const yNum = Number(newYr);
    if (typeof onSelectYear === 'function') {
      onSelectYear(yNum);
      return;
    }
    setYear(yNum);
    setDateFrom(`${yNum}-01-01`);
    const today = getLocalYMD();
    if (today.startsWith(`${yNum}-`)) {
      setDateTo(today);
    } else {
      setDateTo(`${yNum}-12-31`);
    }
  };

  if (!reportData) return null;

  const { meta, sheet1, sheet2, sheet3 } = reportData;
  const sigRole = safeString(signatures?.leftRole || 'Kepala Seksi Pelayanan dan Informasi');
  const sigName = safeString(signatures?.leftName || 'Afriana Pulungan, S.Si., M.AP.');
  const sigNip = safeString(signatures?.leftNip || '197304212007012021');
  const sigLoc = safeString(signatures?.location || 'Jakarta');
  const sigDateText = formatTanggalTtd(getLocalYMD());

  const handleDownloadSheetXlsx = (sheetKey) => {
    exportRealisasiSingleSheetXlsx(sheetKey, reportData, signatures, {
      includeMonthlyCols: sheetKey === 'sheet2' ? true : false
    });
  };

  const handleDownloadSheetPdf = async (sheetKey) => {
    if (exportingPdfKey) return;
    setExportingPdfKey(sheetKey);
    try {
      await exportRealisasiSingleSheetPdf(sheetKey, reportData, signatures, {
        includeMonthlyCols: sheetKey === 'sheet2' ? showMonthlyCols : false
      });
    } catch (err) {
      console.error('Gagal mengekspor PDF:', err);
      alert('Gagal membuat PDF. Silakan coba lagi.');
    } finally {
      setExportingPdfKey(null);
    }
  };

  const sheetConfigs = [
    { key: 'sheet1', title: `Sheet 1: ${meta.sheet1Name} (Pengunjung & Bulanan)`, shortTitle: `Sheet 1 (${meta.sheet1Name})` },
    { key: 'sheet2', title: `Sheet 2: ${meta.sheet2Name} (Rincian vs Rencana)`, shortTitle: `Sheet 2 (${meta.sheet2Name})` },
    { key: 'sheet3', title: `Sheet 3: ${meta.sheet3Name} (Ringkasan APBD)`, shortTitle: `Sheet 3 (${meta.sheet3Name})` }
  ];
  const activeSheetConfig = sheetConfigs.find((s) => s.key === activeSheet) || sheetConfigs[0];

  return (
    <div className="p-4 sm:p-5 space-y-4">
      {/* 1. KONTROL PERIODE, TARGET APBD, & DOWNLOAD 3 SHEET */}
      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 py-1.5">
            <Calendar size={14} className="text-blue-600" />
            <span className="text-xs font-bold text-gray-600">Tahun:</span>
            <select
              value={year}
              onChange={(e) => handleYearSwitch(e.target.value)}
              className="text-xs font-black text-blue-800 bg-transparent outline-none cursor-pointer"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 py-1.5">
            <span className="text-xs font-bold text-gray-500">Dari:</span>
            <input
              type="date"
              value={dateFrom}
              min={`${year}-01-01`}
              max={`${year}-12-31`}
              onChange={(e) => setDateFrom(e.target.value)}
              className="text-xs font-bold text-gray-800 outline-none bg-transparent cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-white border border-gray-300 rounded-lg px-2.5 py-1.5">
            <span className="text-xs font-bold text-gray-500">s.d.</span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || `${year}-01-01`}
              max={`${year}-12-31`}
              onChange={(e) => setDateTo(e.target.value)}
              className="text-xs font-bold text-gray-800 outline-none bg-transparent cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setDateFrom(`${year}-01-01`);
              setDateTo(`${year}-12-31`);
            }}
            className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-blue-50 hover:text-blue-700 transition-colors"
          >
            Full {year}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!readOnly ? (
            <button
              type="button"
              onClick={openTargetEditor}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                isTargetLocked
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-300'
              }`}
            >
              {isTargetLocked ? <Lock size={14} /> : <Edit3 size={14} />}
              {isTargetLocked ? `Target ${currentYearLock.revisionType} ${year} (Terkunci)` : `Atur Rencana / ${currentYearLock.revisionType} ${year}`}
            </button>
          ) : (
            <span className="px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200 flex items-center gap-1.5">
              <Lock size={13} className="text-slate-500" />
              Target {currentYearLock.revisionType} {year} • Mode Pantau
            </span>
          )}
          <button
            type="button"
            onClick={() => onDownloadExcel && onDownloadExcel()}
            className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs flex items-center gap-1.5 transition-colors"
          >
            <Download size={14} /> Download Excel (3 Sheet)
          </button>
        </div>
      </div>

      {/* INFO SUMBER DATA TAHUN 2026 VS 2027+ */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-blue-50/70 border border-blue-200 rounded-xl px-3.5 py-2 text-blue-900">
        <div className="flex items-center gap-2">
          <CheckCircle2 size={15} className="text-blue-600 shrink-0" />
          {Number(year) === 2026 ? (
            <span>
              Periode <strong>{meta.periodRangeText}</strong> —{' '}
              <strong>Januari s.d. 30 November 2026</strong> sesuai data resmi realisasi s.d. November 2026 &amp;{' '}
              <strong>Desember 2026</strong> otomatis real-time dari data STSU harian aplikasi.
            </span>
          ) : (
            <span>
              Periode <strong>{meta.periodRangeText}</strong> — 100% dihitung otomatis dari data STSU harian tahun {year}. Target APBD dapat diisi melalui tombol <strong>Atur Rencana / APBD {year}</strong>.
            </span>
          )}
        </div>
      </div>

      {/* 2. KPI RINGKASAN EKSEKUTIF */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-emerald-200 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 uppercase">
            <span>Total Realisasi BLUD</span>
            <TrendingUp size={15} />
          </div>
          <div className="text-lg font-black text-emerald-900 mt-1 font-mono">
            Rp {formatRp(sheet2.grandTotal.realisasiRp)}
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            Retribusi: Rp {formatRp(sheet2.retribusiTotal.realisasiRp)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-blue-700 uppercase">
            <span className="flex items-center gap-1.5">
              Target {currentYearLock.revisionType} {year}
              {isTargetLocked && (
                <span className="inline-flex items-center gap-0.5 text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 normal-case">
                  <Lock size={9} /> Terkunci
                </span>
              )}
            </span>
            <Target size={15} />
          </div>
          <div className="text-lg font-black text-blue-900 mt-1 font-mono">
            Rp {formatRp(sheet3.total.apbd)}
          </div>
          <div className="text-[11px] text-blue-700 font-bold mt-0.5">
            Capaian: {fmtPct(sheet3.total.persen)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-indigo-200 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-indigo-700 uppercase">
            <span>Total Pengunjung</span>
            <Users size={15} />
          </div>
          <div className="text-lg font-black text-indigo-900 mt-1 font-mono">
            {fmtNum(sheet1.totals.jmlPengunjung)} org
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            Dws: {fmtNum(sheet1.totals.dewasa)} • Ank: {fmtNum(sheet1.totals.anak)} • Romb: {fmtNum(sheet1.totals.rombDewasa + sheet1.totals.rombAnak)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-purple-200 p-3.5 shadow-2xs">
          <div className="flex items-center justify-between text-[11px] font-bold text-purple-700 uppercase">
            <span>Total Kendaraan</span>
            <Car size={15} />
          </div>
          <div className="text-lg font-black text-purple-900 mt-1 font-mono">
            {fmtNum(sheet1.totals.jmlKendaraan)} unit
          </div>
          <div className="text-[11px] text-gray-500 mt-0.5">
            Mobil: {fmtNum(sheet1.totals.gol3)} • Motor: {fmtNum(sheet1.totals.motor)} • Bus: {fmtNum(sheet1.totals.gol1 + sheet1.totals.gol2)}
          </div>
        </div>
      </div>

      {/* 3. NAVIGASI 3 SHEET + DOWNLOAD PDF / XLSX PER LAPORAN */}
      <div className="space-y-2.5 border-b border-gray-200 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {sheetConfigs.map((sc) => {
            const isActive = activeSheet === sc.key;
            const isPdfBusy = exportingPdfKey === sc.key;
            return (
              <div
                key={sc.key}
                className={`inline-flex items-center rounded-xl border transition-all overflow-hidden ${
                  isActive
                    ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                    : 'bg-gray-100 border-gray-200 text-gray-700 hover:border-blue-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveSheet(sc.key)}
                  className={`px-3 py-2 text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    isActive ? 'text-white' : 'text-gray-700 hover:bg-blue-50 hover:text-blue-700'
                  }`}
                >
                  <FileSpreadsheet size={14} /> {sc.title}
                </button>
                <div
                  className={`flex items-center gap-1 px-1.5 py-1 border-l ${
                    isActive ? 'border-blue-500/70 bg-blue-700/40' : 'border-gray-200 bg-white/80'
                  }`}
                >
                  <button
                    type="button"
                    disabled={Boolean(exportingPdfKey)}
                    onClick={() => handleDownloadSheetPdf(sc.key)}
                    title={`Download PDF — ${sc.title}`}
                    className={`px-2 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 transition-colors disabled:opacity-50 ${
                      isActive
                        ? 'bg-rose-500 hover:bg-rose-400 text-white'
                        : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200'
                    }`}
                  >
                    {isPdfBusy ? <Loader2 size={11} className="animate-spin" /> : <FileText size={11} />}
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadSheetXlsx(sc.key)}
                    title={`Download XLSX — ${sc.title}`}
                    className={`px-2 py-1 rounded-lg text-[10px] font-black flex items-center gap-1 transition-colors ${
                      isActive
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-white'
                        : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    <FileSpreadsheet size={11} />
                    XLSX
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bar Aksi Laporan Aktif */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-bold text-slate-600">
              Sedang dibuka: <strong className="text-slate-900">{activeSheetConfig.title}</strong>
            </span>
            {activeSheet === 'sheet2' && (
              <button
                type="button"
                onClick={() => setShowMonthlyCols((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 transition-colors ${
                  showMonthlyCols
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50'
                }`}
              >
                {showMonthlyCols ? <EyeOff size={12} /> : <Eye size={12} />}
                {showMonthlyCols ? 'Sembunyikan Rincian Jan–Des' : 'Tampilkan Rincian Jan–Des'}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={Boolean(exportingPdfKey)}
              onClick={() => handleDownloadSheetPdf(activeSheet)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 text-white flex items-center gap-1.5 shadow-2xs transition-colors"
            >
              {exportingPdfKey === activeSheet ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <FileText size={13} />
              )}
              {exportingPdfKey === activeSheet ? 'Membuat PDF...' : `Download PDF — ${activeSheetConfig.shortTitle}`}
            </button>
            <button
              type="button"
              onClick={() => handleDownloadSheetXlsx(activeSheet)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-2xs transition-colors"
            >
              <Download size={13} />
              Download XLSX — {activeSheetConfig.shortTitle}
            </button>
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SHEET 1: TH YYYY (REKAP PENGUNJUNG, KENDARAAN, & PENDAPATAN)      */}
      {/* ================================================================= */}
      {activeSheet === 'sheet1' && (
        <div className="space-y-4">
          <div className="text-center space-y-0.5 py-1">
            <h4 className="font-extrabold text-sm text-gray-900 uppercase">
              DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI {meta.periodRangeText}
            </h4>
            <div className="text-xs font-bold text-gray-700 uppercase">
              UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN
            </div>
            <div className="text-xs font-semibold text-gray-600 uppercase">
              DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-300 rounded-lg">
            <table className="w-full border-collapse text-[11px] whitespace-nowrap">
              <thead>
                <tr className="bg-blue-100/90 text-gray-900 font-bold">
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-center">NO.</th>
                  <th rowSpan={2} className="border border-gray-300 px-3 py-2 text-left">BULAN</th>
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-right">DEWASA</th>
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-right">ANAK</th>
                  <th colSpan={2} className="border border-gray-300 px-2 py-1.5 text-center">ROMBONGAN</th>
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-right bg-blue-200/60">JML PENGUNJUNG</th>
                  <th colSpan={5} className="border border-gray-300 px-2 py-1.5 text-center">KENDARAAN</th>
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-right bg-blue-200/60">JML KENDARAAN</th>
                  <th rowSpan={2} className="border border-gray-300 px-2.5 py-2 text-right bg-amber-100/80">PENDAPATAN RETRIBUSI (Rp.)</th>
                  <th rowSpan={2} className="border border-gray-300 px-2.5 py-2 text-right bg-amber-100/80">KERJA SAMA PIHAK KETIGA</th>
                  <th rowSpan={2} className="border border-gray-300 px-2.5 py-2 text-right bg-amber-100/80">JASA GIRO</th>
                  <th rowSpan={2} className="border border-gray-300 px-2.5 py-2 text-right bg-amber-100/80">PENGEMBANGAN USAHA</th>
                  <th rowSpan={2} className="border border-gray-300 px-3 py-2 text-right bg-emerald-100">TOTAL PENDAPATAN (Rp.)</th>
                </tr>
                <tr className="bg-blue-50 text-gray-800 font-bold">
                  <th className="border border-gray-300 px-2 py-1 text-right">DEWASA</th>
                  <th className="border border-gray-300 px-2 py-1 text-right">ANAK</th>
                  <th className="border border-gray-300 px-2 py-1 text-right">GOL I</th>
                  <th className="border border-gray-300 px-2 py-1 text-right">GOL II</th>
                  <th className="border border-gray-300 px-2 py-1 text-right">GOL III</th>
                  <th className="border border-gray-300 px-2 py-1 text-right">MOTOR</th>
                  <th className="border border-gray-300 px-2 py-1 text-right">SEPEDA</th>
                </tr>
              </thead>
              <tbody>
                {sheet1.rows.map((r) => (
                  <tr key={r.no} className="hover:bg-blue-50/40">
                    <td className="border border-gray-300 px-2 py-1.5 text-center">{r.no}</td>
                    <td className="border border-gray-300 px-3 py-1.5 font-semibold text-gray-800">
                      <div className="flex items-center justify-between gap-2">
                        <span>{r.bulan}</span>
                        {r.source === 'live' && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">Live</span>
                        )}
                        {r.source === 'baseline2026' && (
                          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">Excel 26</span>
                        )}
                      </div>
                    </td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.dewasa)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.anak)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.rombDewasa)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.rombAnak)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono font-bold bg-blue-50/50">{fmtNum(r.jmlPengunjung)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.gol1)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.gol2)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.gol3)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.motor)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtNum(r.sepeda)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono font-bold bg-blue-50/50">{fmtNum(r.jmlKendaraan)}</td>
                    <td className="border border-gray-300 px-2.5 py-1.5 text-right font-mono">{formatRp(r.pendapatanRetribusi)}</td>
                    <td className="border border-gray-300 px-2.5 py-1.5 text-right font-mono">{r.kerjasama > 0 ? formatRp(r.kerjasama) : '-'}</td>
                    <td className="border border-gray-300 px-2.5 py-1.5 text-right font-mono">{r.jasaGiro > 0 ? formatRp(r.jasaGiro) : '-'}</td>
                    <td className="border border-gray-300 px-2.5 py-1.5 text-right font-mono">{r.pengembanganUsaha > 0 ? formatRp(r.pengembanganUsaha) : '-'}</td>
                    <td className="border border-gray-300 px-3 py-1.5 text-right font-mono font-bold bg-emerald-50/50 text-emerald-950">{formatRp(r.totalPendapatan)}</td>
                  </tr>
                ))}
                <tr className="bg-emerald-100 font-black text-gray-900 border-t-2 border-emerald-400">
                  <td colSpan={2} className="border border-gray-300 px-3 py-2 text-center">J U M L A H</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.dewasa)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.anak)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.rombDewasa)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.rombAnak)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.jmlPengunjung)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.gol1)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.gol2)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.gol3)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.motor)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.sepeda)}</td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtNum(sheet1.totals.jmlKendaraan)}</td>
                  <td className="border border-gray-300 px-2.5 py-2 text-right font-mono">{formatRp(sheet1.totals.pendapatanRetribusi)}</td>
                  <td className="border border-gray-300 px-2.5 py-2 text-right font-mono">{formatRp(sheet1.totals.kerjasama)}</td>
                  <td className="border border-gray-300 px-2.5 py-2 text-right font-mono">{formatRp(sheet1.totals.jasaGiro)}</td>
                  <td className="border border-gray-300 px-2.5 py-2 text-right font-mono">{formatRp(sheet1.totals.pengembanganUsaha)}</td>
                  <td className="border border-gray-300 px-3 py-2 text-right font-mono text-emerald-950">{formatRp(sheet1.totals.totalPendapatan)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SHEET 2: RINCIAN REALISASI VS RENCANA (+ OPSIONAL JAN–DES)        */}
      {/* ================================================================= */}
      {activeSheet === 'sheet2' && (
        <div className="space-y-4">
          <div className="text-center space-y-0.5 py-1">
            <h4 className="font-extrabold text-sm text-gray-900 uppercase">
              DATA REALISASI PENDAPATAN DARI {meta.periodRangeSheet2}
            </h4>
            <div className="text-xs font-bold text-gray-700 uppercase">
              UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA
            </div>
            <div className="text-xs font-semibold text-gray-600 uppercase">
              DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA
            </div>
          </div>

          <div className="overflow-x-auto border border-gray-300 rounded-lg">
            <table className="w-full border-collapse text-[11px]">
              <thead>
                <tr className="bg-blue-100/90 text-gray-900 font-bold">
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-left whitespace-nowrap">KODE REKENING</th>
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-center w-9">NO</th>
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-left min-w-[240px]">URAIAN</th>
                  <th colSpan={2} className="border border-gray-300 px-2 py-1.5 text-center">RENCANA</th>
                  <th colSpan={2} className="border border-gray-300 px-2 py-1.5 text-center bg-amber-100/80">REALISASI</th>
                  <th colSpan={2} className="border border-gray-300 px-2 py-1.5 text-center">KURANG / LEBIH</th>
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-right bg-amber-100/80">%</th>
                  <th rowSpan={2} className="border border-gray-300 px-2 py-2 text-right whitespace-nowrap">TARIF</th>
                  {showMonthlyCols &&
                    REALISASI_MONTH_SHORT.map((mLabel) => (
                      <th key={mLabel} colSpan={2} className="border border-gray-300 px-2 py-1.5 text-center bg-indigo-50 whitespace-nowrap">
                        {mLabel} {String(year).slice(-2)}
                      </th>
                    ))}
                </tr>
                <tr className="bg-blue-50 text-gray-800 font-bold">
                  <th className="border border-gray-300 px-2 py-1 text-right whitespace-nowrap">( Rp. )</th>
                  <th className="border border-gray-300 px-2 py-1 text-right">Volume</th>
                  <th className="border border-gray-300 px-2 py-1 text-right bg-amber-50 whitespace-nowrap">( Rp. )</th>
                  <th className="border border-gray-300 px-2 py-1 text-right bg-amber-50">Volume</th>
                  <th className="border border-gray-300 px-2 py-1 text-right whitespace-nowrap">( Rp. )</th>
                  <th className="border border-gray-300 px-2 py-1 text-right">Volume</th>
                  {showMonthlyCols &&
                    REALISASI_MONTH_SHORT.map((mLabel) => (
                      <React.Fragment key={mLabel}>
                        <th className="border border-gray-300 px-2 py-1 text-right bg-indigo-50/60 whitespace-nowrap">Rp.</th>
                        <th className="border border-gray-300 px-2 py-1 text-right bg-indigo-50/60">Vol</th>
                      </React.Fragment>
                    ))}
                </tr>
              </thead>
              <tbody>
                {/* Grup A: Retribusi Jasa Usaha */}
                <tr className="bg-blue-100/70 font-black text-gray-900">
                  <td className="border border-gray-300 px-2 py-1.5 font-mono whitespace-nowrap">4.1.02.02</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-center">A</td>
                  <td className="border border-gray-300 px-2 py-1.5">Pendapatan Retribusi Jasa Usaha</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatRp(sheet2.retribusiTotal.rencanaRp)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtVol(sheet2.retribusiTotal.rencanaVol)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatRp(sheet2.retribusiTotal.realisasiRp)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtVol(sheet2.retribusiTotal.realisasiVol)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatRp(sheet2.retribusiTotal.selisihRp)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtVol(sheet2.retribusiTotal.selisihVol)}</td>
                  <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtPct(sheet2.retribusiTotal.persen)}</td>
                  <td className="border border-gray-300 px-2 py-1.5"></td>
                  {showMonthlyCols &&
                    sheet2.retribusiTotal.monthlyRp.map((rp, idx) => (
                      <React.Fragment key={idx}>
                        <td className="border border-gray-300 px-2 py-1.5 text-right font-mono whitespace-nowrap">{formatRp(rp)}</td>
                        <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtVol(sheet2.retribusiTotal.monthlyVol[idx])}</td>
                      </React.Fragment>
                    ))}
                </tr>

                {sheet2.retribusiGroups.map((grp) => (
                  <React.Fragment key={grp.id}>
                    <tr className="bg-gray-100 font-bold text-gray-900">
                      <td className="border border-gray-300 px-2 py-1.5 font-mono whitespace-nowrap">{grp.kode}</td>
                      <td className="border border-gray-300 px-2 py-1.5 text-center">{grp.no}</td>
                      <td className="border border-gray-300 px-2 py-1.5">{grp.name}</td>
                      <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatRp(grp.rencanaRp)}</td>
                      <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtVol(grp.rencanaVol)}</td>
                      <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatRp(grp.realisasiRp)}</td>
                      <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtVol(grp.realisasiVol)}</td>
                      <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatRp(grp.selisihRp)}</td>
                      <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtVol(grp.selisihVol)}</td>
                      <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtPct(grp.persen)}</td>
                      <td className="border border-gray-300 px-2 py-1.5"></td>
                      {showMonthlyCols &&
                        grp.monthlyRp.map((rp, idx) => (
                          <React.Fragment key={idx}>
                            <td className="border border-gray-300 px-2 py-1.5 text-right font-mono whitespace-nowrap">{formatRp(rp)}</td>
                            <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtVol(grp.monthlyVol[idx])}</td>
                          </React.Fragment>
                        ))}
                    </tr>

                    {grp.items.map((it) => (
                      <React.Fragment key={it.id}>
                        {it.sectionLabel && (
                          <tr className="bg-slate-50/70 italic text-gray-700 font-semibold">
                            <td className="border border-gray-300 px-2 py-1"></td>
                            <td className="border border-gray-300 px-2 py-1"></td>
                            <td colSpan={showMonthlyCols ? 33 : 9} className="border border-gray-300 px-2 py-1">
                              {it.sectionLabel}
                            </td>
                          </tr>
                        )}
                        {it.subGroupLabel && (
                          <tr className="bg-slate-50/40 italic text-gray-600">
                            <td className="border border-gray-300 px-2 py-1"></td>
                            <td className="border border-gray-300 px-2 py-1"></td>
                            <td colSpan={showMonthlyCols ? 33 : 9} className="border border-gray-300 px-2 py-1 pl-4">
                              {it.subGroupLabel}
                            </td>
                          </tr>
                        )}
                        <tr className="hover:bg-blue-50/30">
                          <td className="border border-gray-300 px-2 py-1 text-gray-500 font-mono text-[10px]">{it.subKode}</td>
                          <td className="border border-gray-300 px-2 py-1 text-center text-gray-600">{it.no}</td>
                          <td className="border border-gray-300 px-2 py-1 text-gray-800">{it.name}</td>
                          <td className="border border-gray-300 px-2 py-1 text-right font-mono">{formatRp(it.rencanaRp)}</td>
                          <td className="border border-gray-300 px-2 py-1 text-right font-mono">{fmtVol(it.rencanaVol)}</td>
                          <td className="border border-gray-300 px-2 py-1 text-right font-mono font-semibold text-gray-900">{formatRp(it.realisasiRp)}</td>
                          <td className="border border-gray-300 px-2 py-1 text-right font-mono">{fmtVol(it.realisasiVol)}</td>
                          <td className={`border border-gray-300 px-2 py-1 text-right font-mono ${it.selisihRp >= 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {formatRp(it.selisihRp)}
                          </td>
                          <td className="border border-gray-300 px-2 py-1 text-right font-mono">{fmtVol(it.selisihVol)}</td>
                          <td className="border border-gray-300 px-2 py-1 text-right font-mono">{fmtPct(it.persen)}</td>
                          <td className="border border-gray-300 px-2 py-1 text-right font-mono text-gray-600">{formatRp(it.tarif)}</td>
                          {showMonthlyCols &&
                            it.monthlyRp.map((rp, idx) => (
                              <React.Fragment key={idx}>
                                <td className="border border-gray-300 px-2 py-1 text-right font-mono whitespace-nowrap">{rp > 0 ? formatRp(rp) : '0'}</td>
                                <td className="border border-gray-300 px-2 py-1 text-right font-mono">{fmtVol(it.monthlyVol[idx])}</td>
                              </React.Fragment>
                            ))}
                        </tr>
                      </React.Fragment>
                    ))}
                  </React.Fragment>
                ))}

                {/* Grup B, C, D: Pendapatan BLUD Lain-Lain */}
                {sheet2.bludGroups.map((bg) => (
                  <tr key={bg.id} className="bg-blue-100/70 font-bold text-gray-900">
                    <td className="border border-gray-300 px-2 py-1.5 font-mono whitespace-nowrap">{bg.kode}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-center">{bg.letter}</td>
                    <td className="border border-gray-300 px-2 py-1.5">{bg.name}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatRp(bg.rencanaRp)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-center">-</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{formatRp(bg.realisasiRp)}</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-center">-</td>
                    <td className={`border border-gray-300 px-2 py-1.5 text-right font-mono ${bg.selisihRp >= 0 ? 'text-emerald-800' : 'text-rose-800'}`}>
                      {formatRp(bg.selisihRp)}
                    </td>
                    <td className="border border-gray-300 px-2 py-1.5 text-center">-</td>
                    <td className="border border-gray-300 px-2 py-1.5 text-right font-mono">{fmtPct(bg.persen)}</td>
                    <td className="border border-gray-300 px-2 py-1.5"></td>
                    {showMonthlyCols &&
                      bg.monthlyRp.map((rp, idx) => (
                        <React.Fragment key={idx}>
                          <td className="border border-gray-300 px-2 py-1.5 text-right font-mono whitespace-nowrap">{rp > 0 ? formatRp(rp) : '0'}</td>
                          <td className="border border-gray-300 px-2 py-1.5 text-center">-</td>
                        </React.Fragment>
                      ))}
                  </tr>
                ))}

                {/* Grand Total */}
                <tr className="bg-emerald-100 font-black text-gray-950 border-t-2 border-emerald-500">
                  <td colSpan={3} className="border border-gray-300 px-3 py-2 text-center uppercase">
                    JUMLAH PENDAPATAN BLUD
                  </td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{formatRp(sheet2.grandTotal.rencanaRp)}</td>
                  <td className="border border-gray-300 px-2 py-2"></td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{formatRp(sheet2.grandTotal.realisasiRp)}</td>
                  <td className="border border-gray-300 px-2 py-2"></td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{formatRp(sheet2.grandTotal.selisihRp)}</td>
                  <td className="border border-gray-300 px-2 py-2"></td>
                  <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtPct(sheet2.grandTotal.persen)}</td>
                  <td className="border border-gray-300 px-2 py-2"></td>
                  {showMonthlyCols &&
                    sheet2.grandTotal.monthlyRp.map((rp, idx) => (
                      <React.Fragment key={idx}>
                        <td className="border border-gray-300 px-2 py-2 text-right font-mono whitespace-nowrap">{formatRp(rp)}</td>
                        <td className="border border-gray-300 px-2 py-2 text-right font-mono">{fmtVol(sheet2.grandTotal.monthlyVol[idx])}</td>
                      </React.Fragment>
                    ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SHEET 3: RINGKASAN EKSEKUTIF APBD PER KODE REKENING               */}
      {/* ================================================================= */}
      {activeSheet === 'sheet3' && (
        <div className="space-y-4">
          <div className="text-center space-y-0.5 py-1">
            <h4 className="font-extrabold text-sm text-gray-900 uppercase">DATA REALISASI PENDAPATAN</h4>
            <div className="text-xs font-bold text-gray-700 uppercase">
              UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN
            </div>
            <div className="text-xs font-semibold text-gray-600 uppercase">
              DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA
            </div>
            <div className="text-xs font-bold text-blue-800 uppercase">{meta.periodRangeSheet2}</div>
          </div>

          <div className="overflow-x-auto border border-gray-300 rounded-lg max-w-5xl mx-auto">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-blue-100 text-gray-900 font-bold">
                  <th className="border border-gray-300 px-3 py-2.5 text-center w-12">NO</th>
                  <th className="border border-gray-300 px-3 py-2.5 text-left w-44">KODE REKENING</th>
                  <th className="border border-gray-300 px-3 py-2.5 text-left">JENIS RETRIBUSI</th>
                  <th className="border border-gray-300 px-3 py-2.5 text-right w-40">APBD {year}</th>
                  <th className="border border-gray-300 px-3 py-2.5 text-right w-40 bg-amber-100/80">REALISASI</th>
                  <th className="border border-gray-300 px-3 py-2.5 text-right w-24 bg-amber-100/80">%</th>
                </tr>
              </thead>
              <tbody>
                {/* Grup A */}
                <tr className="bg-blue-50 font-black text-gray-900">
                  <td className="border border-gray-300 px-3 py-2 text-center">{sheet3.retribusiSummary.no}</td>
                  <td className="border border-gray-300 px-3 py-2 font-mono">{sheet3.retribusiSummary.kode}</td>
                  <td className="border border-gray-300 px-3 py-2">{sheet3.retribusiSummary.name}</td>
                  <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatRp(sheet3.retribusiSummary.apbd)}</td>
                  <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatRp(sheet3.retribusiSummary.realisasi)}</td>
                  <td className="border border-gray-300 px-3 py-2 text-right font-mono">{fmtPct(sheet3.retribusiSummary.persen)}</td>
                </tr>
                {sheet3.retribusiRows.map((r) => (
                  <tr key={r.kode} className="hover:bg-blue-50/40">
                    <td className="border border-gray-300 px-3 py-2 text-center">{r.no}</td>
                    <td className="border border-gray-300 px-3 py-2 font-mono">{r.kode}</td>
                    <td className="border border-gray-300 px-3 py-2">{r.name}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatRp(r.apbd)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono font-semibold">{formatRp(r.realisasi)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{fmtPct(r.persen)}</td>
                  </tr>
                ))}

                {/* Grup B */}
                <tr className="bg-blue-50 font-black text-gray-900">
                  <td className="border border-gray-300 px-3 py-2 text-center">{sheet3.bludSummary.no}</td>
                  <td className="border border-gray-300 px-3 py-2 font-mono">{sheet3.bludSummary.kode}</td>
                  <td className="border border-gray-300 px-3 py-2">{sheet3.bludSummary.name}</td>
                  <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatRp(sheet3.bludSummary.apbd)}</td>
                  <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatRp(sheet3.bludSummary.realisasi)}</td>
                  <td className="border border-gray-300 px-3 py-2 text-right font-mono">{fmtPct(sheet3.bludSummary.persen)}</td>
                </tr>
                {sheet3.bludRows.map((r) => (
                  <tr key={r.kode} className="hover:bg-blue-50/40">
                    <td className="border border-gray-300 px-3 py-2 text-center">{r.no}</td>
                    <td className="border border-gray-300 px-3 py-2 font-mono">{r.kode}</td>
                    <td className="border border-gray-300 px-3 py-2">{r.name}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{formatRp(r.apbd)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono font-semibold">{formatRp(r.realisasi)}</td>
                    <td className="border border-gray-300 px-3 py-2 text-right font-mono">{fmtPct(r.persen)}</td>
                  </tr>
                ))}

                {/* TOTAL */}
                <tr className="bg-emerald-100 font-black text-gray-950 border-t-2 border-emerald-500">
                  <td colSpan={3} className="border border-gray-300 px-3 py-2.5 text-center">TOTAL</td>
                  <td className="border border-gray-300 px-3 py-2.5 text-right font-mono">{formatRp(sheet3.total.apbd)}</td>
                  <td className="border border-gray-300 px-3 py-2.5 text-right font-mono">{formatRp(sheet3.total.realisasi)}</td>
                  <td className="border border-gray-300 px-3 py-2.5 text-right font-mono">{fmtPct(sheet3.total.persen)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* BLOK TANDA TANGAN BAWAH (OTOMATIS IKUT JADWAL PLH.) */}
      <div className="mt-6 flex justify-end px-6 pb-4 text-xs text-gray-800">
        <div className="text-center min-w-[260px]">
          <div>{sigLoc}, {sigDateText}</div>
          <div className="font-semibold mt-0.5">{sigRole}</div>
          <div>Unit Pengelola Taman Margasatwa Ragunan</div>
          <div>Dinas Pertamanan dan Hutan Kota</div>
          <div>Provinsi DKI Jakarta,</div>
          <div className="h-16"></div>
          <div className="font-bold underline">{sigName}</div>
          <div>NIP {sigNip}</div>
        </div>
      </div>

      {/* MODAL EDITOR TARGET / RENCANA APBD PER TAHUN */}
      {!readOnly && showTargetEditor && (
        <div className="fixed inset-0 z-[9998] bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveTargets}
            className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 bg-gradient-to-r from-blue-700 to-indigo-800 text-white flex items-center justify-between">
              <div>
                <h4 className="font-black text-base">Atur Rencana / Target APBD Tahun {year}</h4>
                <p className="text-xs text-blue-100 mt-0.5">
                  Tersimpan otomatis per tahun — siapkan target 2027 atau sesuaikan target 2026 kapan saja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTargetEditor(false)}
                className="p-1.5 rounded-lg hover:bg-white/20 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-5 py-2.5 bg-slate-50 border-b border-gray-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-700">
                <span>
                  Total Target Draft:{' '}
                  <span className="text-emerald-700 font-mono font-black">
                    Rp {formatRp(Object.values(draftTargets).reduce((s, v) => s + (Number(v) || 0), 0))}
                  </span>
                </span>
                {!isTargetLocked && (
                  <select
                    value={revisionTypeDraft}
                    onChange={(e) => setRevisionTypeDraft(e.target.value)}
                    className="bg-white border border-gray-300 rounded-lg px-2 py-1 text-xs font-bold text-slate-800 outline-none"
                  >
                    <option value="APBD">APBD Murni</option>
                    <option value="APBD-P">APBD-P (Perubahan)</option>
                  </select>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isTargetLocked ? (
                  <button
                    type="button"
                    onClick={handleToggleModalLock}
                    className="px-3 py-1 rounded-lg text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white flex items-center gap-1.5"
                  >
                    <Unlock size={13} /> Buka Kunci (Revisi APBD-P)
                  </button>
                ) : (
                  <>
                    {Number(year) !== 2026 && (
                      <button
                        type="button"
                        onClick={handleCopyFrom2026}
                        className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 flex items-center gap-1"
                      >
                        <Copy size={12} /> Salin Target 2026
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetYearTargets}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white text-gray-600 border border-gray-300 hover:bg-gray-100 flex items-center gap-1"
                    >
                      <RotateCcw size={12} /> {Number(year) === 2026 ? 'Reset Default 2026' : 'Kosongkan (0)'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {isTargetLocked && (
              <div className="px-5 py-2 bg-emerald-50 border-b border-emerald-200 text-xs text-emerald-900 flex items-center gap-2 font-medium">
                <Lock size={14} className="text-emerald-700 shrink-0" />
                Target {currentYearLock.revisionType} Tahun {year} sedang terkunci (Read-Only). Klik tombol <strong>Buka Kunci (Revisi APBD-P)</strong> di atas jika ada perubahan tengah tahun.
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {RETRIBUSI_GROUPS.map((grp) => (
                <div key={grp.id} className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="bg-blue-50 px-3.5 py-2 font-bold text-xs text-blue-900 flex items-center justify-between">
                    <span>{grp.kode} — {grp.name}</span>
                    <span className="font-mono">
                      Rp {formatRp(REALISASI_ITEMS_DEF.filter((d) => d.group === grp.id).reduce((s, d) => s + (Number(draftTargets[d.id]) || 0), 0))}
                    </span>
                  </div>
                  <div className="divide-y divide-gray-100">
                    {REALISASI_ITEMS_DEF.filter((d) => d.group === grp.id).map((it) => (
                      <div key={it.id} className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div className="text-gray-800">
                          <span className="font-medium">{it.name}</span>
                          {it.tarif > 0 && (
                            <span className="ml-2 text-[10px] text-gray-400">(Tarif Rp {formatRp(it.tarif)})</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-gray-400 font-semibold">Rp</span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            disabled={isTargetLocked}
                            value={draftTargets[it.id] ?? 0}
                            onChange={(e) =>
                              setDraftTargets((prev) => ({
                                ...prev,
                                [it.id]: Number(e.target.value) || 0
                              }))
                            }
                            className="w-44 border border-gray-300 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg px-2.5 py-1 text-right font-mono font-bold text-gray-900 focus:border-blue-500 outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <div className="border border-emerald-200 rounded-xl overflow-hidden">
                <div className="bg-emerald-50 px-3.5 py-2 font-bold text-xs text-emerald-900 flex items-center justify-between">
                  <span>4.1.04.16 — Lain-Lain PAD Yang Sah (BLUD)</span>
                  <span className="font-mono">
                    Rp {formatRp(BLUD_GROUPS.reduce((s, g) => s + (Number(draftTargets[g.id]) || 0), 0))}
                  </span>
                </div>
                <div className="divide-y divide-gray-100">
                  {BLUD_GROUPS.map((bg) => (
                    <div key={bg.id} className="px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div className="text-gray-800 font-medium">
                        {bg.kode} — {bg.name}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-gray-400 font-semibold">Rp</span>
                        <input
                          type="number"
                          min="0"
                          step="1"
                          disabled={isTargetLocked}
                          value={draftTargets[bg.id] ?? 0}
                          onChange={(e) =>
                            setDraftTargets((prev) => ({
                              ...prev,
                              [bg.id]: Number(e.target.value) || 0
                            }))
                          }
                          className="w-44 border border-gray-300 disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed rounded-lg px-2.5 py-1 text-right font-mono font-bold text-gray-900 focus:border-emerald-500 outline-none"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-5 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowTargetEditor(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:bg-gray-100"
              >
                {isTargetLocked ? 'Tutup' : 'Batal'}
              </button>
              {!isTargetLocked && (
                <>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-sm flex items-center gap-1.5"
                  >
                    <Save size={14} /> Simpan Target {year}
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleModalLock}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5"
                  >
                    <Lock size={14} /> Simpan &amp; Kunci
                  </button>
                </>
              )}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
