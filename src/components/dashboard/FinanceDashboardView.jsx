import React, { useMemo } from 'react';
import {
  Building2,
  Cloud,
  CloudOff,
  RefreshCw,
  LogOut,
  ShieldCheck,
  TrendingUp,
  Target,
  Users,
  CalendarDays
} from 'lucide-react';
import RekapExcelTab from './RekapExcelTab';
import ErrorBoundary from '../common/ErrorBoundary';
import { formatRp, getLocalYMD } from '../../utils/formatters';
import { buildRealisasiReportData, getLatestRealisasiDataDate } from '../../utils/realisasiReportHelper';

/**
 * Portal Khusus Bagian Keuangan (Read-Only)
 * Akses eksklusif untuk akun monitoring keuangan (usertmr@ragunanzoo.com):
 *  1. Master Rekapitulasi Harian (Format INPUT 2026.xls + Download Excel)
 *  2. Realisasi Pendapatan (3 Sheet — TH, Rincian vs Rencana, Ringkasan APBD + Download Excel/XLSX/PDF)
 *
 * Seluruh data disinkronkan real-time dari hasil rekap Seksi Pelayanan & Informasi tanpa hak ubah/hapus.
 */
export default function FinanceDashboardView({
  user,
  syncStatus = 'synced',
  onRefreshCloud,
  onLogout,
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
  realisasiTargetLocks = {}
}) {
  const todayYMD = getLocalYMD();
  const activeMonth =
    excelReportMonth && /^\d{4}-\d{2}$/.test(excelReportMonth)
      ? excelReportMonth
      : todayYMD.substring(0, 7);
  const activeYear = parseInt(activeMonth.split('-')[0], 10) || 2026;

  // Ringkasan progres cepat tahun berjalan & bulan aktif
  const quickProgress = useMemo(() => {
    const dateTo = getLatestRealisasiDataDate(allReports, activeYear, todayYMD);
    const rData = buildRealisasiReportData({
      allReports,
      categories,
      year: activeYear,
      dateFrom: `${activeYear}-01-01`,
      dateTo,
      customTargets: realisasiTargets,
      useBaseline2026: true
    });

    const mIdx = Math.max(0, Math.min(11, (parseInt(activeMonth.split('-')[1], 10) || 1) - 1));
    const activeMonthRow = rData?.sheet1?.rows?.[mIdx] || null;
    const recordedDaysInMonth = Object.keys(allReports || {}).filter(
      (d) => d.startsWith(`${activeMonth}-`) && allReports[d] && Object.keys(allReports[d]).length > 0
    ).length;

    return {
      totalRealisasi: rData?.sheet3?.total?.realisasi || 0,
      totalTarget: rData?.sheet3?.total?.apbd || 0,
      capaianPct: rData?.sheet3?.total?.persen || 0,
      totalPengunjung: rData?.sheet1?.totals?.jmlPengunjung || 0,
      monthRevenue: activeMonthRow?.totalPendapatan || 0,
      monthName: activeMonthRow?.bulan || activeMonth,
      recordedDaysInMonth,
      periodRangeText: rData?.meta?.periodRangeText || ''
    };
  }, [allReports, categories, activeYear, activeMonth, todayYMD, realisasiTargets]);

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* HEADER PORTAL BAGIAN KEUANGAN */}
      <header className="bg-gradient-to-r from-slate-900 via-blue-950 to-emerald-950 text-white shadow-md sticky top-0 z-50 no-print">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Building2 size={22} className="text-emerald-300" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-black tracking-tight truncate">
                  Dashboard Monitoring Pendapatan — Bagian Keuangan
                </h1>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
                  <ShieldCheck size={11} /> Mode Pantau (Read-Only)
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                Progres pendapatan real-time hasil rekap Seksi Pelayanan &amp; Informasi • UP Taman Margasatwa Ragunan
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-white/10 border border-white/15 select-none"
              title="Status koneksi database Cloud real-time"
            >
              {syncStatus === 'syncing' ? (
                <>
                  <RefreshCw size={13} className="animate-spin text-amber-300" />
                  <span className="text-amber-200">Menyinkronkan...</span>
                </>
              ) : syncStatus === 'synced' ? (
                <>
                  <Cloud size={13} className="text-emerald-300" />
                  <span className="text-emerald-100">Live Cloud</span>
                </>
              ) : (
                <>
                  <CloudOff size={13} className="text-rose-300" />
                  <span className="text-rose-200">Offline</span>
                </>
              )}
            </div>

            {typeof onRefreshCloud === 'function' && (
              <button
                type="button"
                onClick={onRefreshCloud}
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center gap-1.5 transition-colors"
                title="Muat ulang data terbaru dari Cloud"
              >
                <RefreshCw size={13} /> Refresh
              </button>
            )}

            <div className="hidden md:flex items-center gap-1.5 text-[11px] font-semibold bg-white/10 px-2.5 py-1.5 rounded-lg text-slate-200">
              <span>{user?.email || 'usertmr@ragunanzoo.com'}</span>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600/90 hover:bg-rose-600 text-white flex items-center gap-1.5 transition-colors"
              title="Keluar dari akun"
            >
              <LogOut size={14} /> Keluar
            </button>
          </div>
        </div>
      </header>

      {/* KONTEN UTAMA */}
      <main className="max-w-7xl mx-auto px-4 py-5 w-full flex-1 space-y-4">
        {/* RINGKASAN PROGRES CEPAT PENDAPATAN */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-bold text-emerald-700 uppercase">
              <span>Total Realisasi {activeYear}</span>
              <TrendingUp size={15} />
            </div>
            <div className="text-lg sm:text-xl font-black text-emerald-950 mt-1 font-mono">
              Rp {formatRp(quickProgress.totalRealisasi)}
            </div>
            <div className="text-[10px] text-slate-500 mt-1 truncate">
              Periode {quickProgress.periodRangeText}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-blue-200 p-4 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-bold text-blue-700 uppercase">
              <span>Progres vs Target APBD {activeYear}</span>
              <Target size={15} />
            </div>
            <div className="flex items-baseline justify-between mt-1">
              <span className="text-lg sm:text-xl font-black text-blue-950 font-mono">
                {quickProgress.capaianPct.toFixed(2)}%
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                Rp {formatRp(quickProgress.totalTarget)}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-blue-600 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, Math.max(0, quickProgress.capaianPct))}%` }}
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-bold text-amber-700 uppercase">
              <span>Realisasi Bulan {quickProgress.monthName}</span>
              <CalendarDays size={15} />
            </div>
            <div className="text-lg sm:text-xl font-black text-amber-950 mt-1 font-mono">
              Rp {formatRp(quickProgress.monthRevenue)}
            </div>
            <div className="text-[10px] text-slate-500 mt-1">
              {quickProgress.recordedDaysInMonth > 0
                ? `${quickProgress.recordedDaysInMonth} hari rekap STSU tercatat di bulan ini`
                : 'Mengikuti data realisasi bulan berjalan'}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-2xs">
            <div className="flex items-center justify-between text-[11px] font-bold text-indigo-700 uppercase">
              <span>Total Pengunjung {activeYear}</span>
              <Users size={15} />
            </div>
            <div className="text-lg sm:text-xl font-black text-indigo-950 mt-1 font-mono">
              {Number(quickProgress.totalPengunjung || 0).toLocaleString('id-ID')} org
            </div>
            <div className="text-[10px] text-slate-500 mt-1">
              Teragregasi otomatis dari input STSU harian
            </div>
          </div>
        </div>

        {/* 2 LAPORAN UTAMA: 1. MASTER REKAPITULASI HARIAN & 2. REALISASI PENDAPATAN (3 SHEET) */}
        <ErrorBoundary>
          <RekapExcelTab
            dashboardTab="rekap"
            excelReportMonth={excelReportMonth}
            setExcelReportMonth={setExcelReportMonth}
            selectedReportType={selectedReportType}
            setSelectedReportType={setSelectedReportType}
            reportCategories={reportCategories}
            allReports={allReports}
            categories={categories}
            bankRows={bankRows}
            rekonOfficerName={rekonOfficerName}
            currentReport={currentReport}
            signatures={signatures}
            closedMonths={closedMonths}
            realisasiTargets={realisasiTargets}
            realisasiTargetLocks={realisasiTargetLocks}
            financeViewerMode={true}
          />
        </ErrorBoundary>
      </main>
    </div>
  );
}
