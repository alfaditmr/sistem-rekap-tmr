import React, { useState, useMemo, useEffect } from 'react';
import {
  Sparkles,
  Save,
  Trash2,
  TrendingUp,
  Target,
  Users,
  Car,
  Calendar,
  BarChart3,
  Sliders,
  Table2,
  CheckCircle2,
  AlertTriangle,
  Award,
  ArrowUpRight,
  Copy,
  RotateCcw,
  Search,
  FileSpreadsheet,
  Clock,
  Activity,
  Lock,
  Unlock,
  ShieldCheck
} from 'lucide-react';
import { formatRp, getLocalYMD } from './utils/formatters';
import { buildRealisasiReportData, getEffectiveRealisasiTargets, getLatestRealisasiDataDate } from './utils/realisasiReportHelper';
import {
  buildTargetDashboardMetrics,
  generateSmartRealisasiTargets,
  getOfficialApbd2026Targets
} from './utils/targetAnalyticsHelper';
import {
  REALISASI_ITEMS_DEF,
  RETRIBUSI_GROUPS,
  BLUD_GROUPS,
  REALISASI_MONTH_SHORT
} from './data/realisasiBaseline2026';

const fmtPct = (v) => `${(Number(v) || 0).toFixed(2)}%`;
const fmtNum = (v) => (Number(v) || 0).toLocaleString('id-ID');
const fmtVol = (v) => Math.round(Number(v) || 0).toLocaleString('id-ID');
const fmtShortRp = (val) => {
  const n = Number(val) || 0;
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}Rp ${(abs / 1e9).toFixed(2).replace('.', ',')} M`;
  if (abs >= 1e6) return `${sign}Rp ${(abs / 1e6).toFixed(1).replace('.', ',')} Jt`;
  if (abs >= 1e3) return `${sign}Rp ${(abs / 1e3).toFixed(0)} Rb`;
  return `${sign}Rp ${formatRp(abs)}`;
};

const getProgressBarColor = (pct) => {
  const p = Number(pct) || 0;
  if (p >= 100) return 'bg-emerald-500';
  if (p >= 80) return 'bg-blue-500';
  if (p >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
};

const getPctBadgeClass = (pct, hasTarget = true) => {
  if (!hasTarget) return 'bg-slate-100 text-slate-500';
  const p = Number(pct) || 0;
  if (p >= 100) return 'bg-emerald-100 text-emerald-800 border border-emerald-200';
  if (p >= 80) return 'bg-blue-100 text-blue-800 border border-blue-200';
  if (p >= 50) return 'bg-amber-100 text-amber-800 border border-amber-200';
  return 'bg-rose-100 text-rose-800 border border-rose-200';
};

const STATUS_BADGE_STYLES = {
  emerald: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  blue: 'bg-blue-100 text-blue-800 border-blue-200',
  amber: 'bg-amber-100 text-amber-800 border-amber-200',
  rose: 'bg-rose-100 text-rose-800 border-rose-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200'
};

/**
 * Grafik SVG Interaktif: Realisasi vs Target Bulanan / Kumulatif (Jan–Des)
 */
function MonthlyPerformanceChart({ monthlySeries, chartMode, year, monthlyMode }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const values = useMemo(() => {
    return (monthlySeries || []).map((m) => ({
      ...m,
      plotReal: chartMode === 'cumulative' ? m.cumRealisasi : m.realisasi,
      plotTarget: chartMode === 'cumulative' ? m.cumTarget : m.targetBulan,
      plotPct: chartMode === 'cumulative' ? m.cumPct : m.pctBulan
    }));
  }, [monthlySeries, chartMode]);

  const maxVal = useMemo(() => {
    let mx = 0;
    values.forEach((v) => {
      if (v.plotReal > mx) mx = v.plotReal;
      if (v.plotTarget > mx) mx = v.plotTarget;
    });
    return mx > 0 ? mx * 1.12 : 1000000;
  }, [values]);

  const width = 760;
  const height = 250;
  const pad = { top: 20, right: 16, bottom: 32, left: 68 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const colW = plotW / 12;

  const yPos = (val) => pad.top + plotH - (Math.max(0, val) / maxVal) * plotH;
  const gridTicks = [0, 0.25, 0.5, 0.75, 1];

  const targetLinePoints = values
    .map((v, idx) => `${(pad.left + idx * colW + colW / 2).toFixed(1)},${yPos(v.plotTarget).toFixed(1)}`)
    .join(' ');

  const hoveredItem = hoveredIdx !== null ? values[hoveredIdx] : null;

  return (
    <div className="relative">
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[560px] h-auto select-none"
          role="img"
          aria-label={`Grafik Realisasi vs Target ${year}`}
        >
          {/* Grid lines & Y labels */}
          {gridTicks.map((t, i) => {
            const val = maxVal * t;
            const y = yPos(val);
            return (
              <g key={i}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={y}
                  y2={y}
                  stroke={i === 0 ? '#cbd5e1' : '#e2e8f0'}
                  strokeDasharray={i === 0 ? '' : '3 3'}
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-medium"
                >
                  {fmtShortRp(val).replace('Rp ', '')}
                </text>
              </g>
            );
          })}

          {/* Grouped Bars per Month */}
          {values.map((v, idx) => {
            const cx = pad.left + idx * colW;
            const barW = Math.min(20, colW * 0.34);
            const targetBarX = cx + colW / 2 - barW - 1.5;
            const realBarX = cx + colW / 2 + 1.5;
            const targetY = yPos(v.plotTarget);
            const realY = yPos(v.plotReal);
            const targetH = Math.max(0, pad.top + plotH - targetY);
            const realH = Math.max(0, pad.top + plotH - realY);
            const isHovered = hoveredIdx === idx;

            const realFill =
              v.source === 'live'
                ? '#10b981'
                : v.source === 'baseline2026'
                  ? '#2563eb'
                  : '#94a3b8';

            return (
              <g
                key={v.monthIndex}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                {/* Hover highlight column */}
                <rect
                  x={cx + 2}
                  y={pad.top}
                  width={colW - 4}
                  height={plotH}
                  rx={6}
                  fill={isHovered ? '#f1f5f9' : 'transparent'}
                />

                {/* Target bar (soft amber) */}
                <rect
                  x={targetBarX}
                  y={targetY}
                  width={barW}
                  height={targetH}
                  rx={3}
                  fill="#fde68a"
                  stroke="#f59e0b"
                  strokeWidth={0.8}
                />

                {/* Realisasi bar */}
                <rect
                  x={realBarX}
                  y={realY}
                  width={barW}
                  height={realH}
                  rx={3}
                  fill={realFill}
                  opacity={v.isActive || chartMode === 'cumulative' ? 0.95 : 0.35}
                />

                {/* X Month label */}
                <text
                  x={cx + colW / 2}
                  y={height - 12}
                  textAnchor="middle"
                  className={`text-[11px] font-bold ${isHovered ? 'fill-slate-900' : 'fill-slate-500'}`}
                >
                  {v.shortMonth}
                </text>

                {/* Live indicator dot */}
                {v.source === 'live' && (
                  <circle cx={cx + colW / 2} cy={height - 3} r={2.5} fill="#10b981" />
                )}
              </g>
            );
          })}

          {/* Target trend polyline */}
          {chartMode === 'cumulative' && (
            <polyline
              fill="none"
              stroke="#d97706"
              strokeWidth={2}
              strokeDasharray="5 4"
              points={targetLinePoints}
              pointerEvents="none"
            />
          )}
        </svg>
      </div>

      {/* Interactive Detail Bar / Tooltip */}
      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 min-h-[46px]">
        {hoveredItem ? (
          <>
            <div className="flex items-center gap-2 font-bold text-slate-800">
              <span className="px-2 py-0.5 rounded-md bg-slate-800 text-white text-[11px]">
                {hoveredItem.bulan} {year}
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                {hoveredItem.source === 'live'
                  ? '● Live STSU Aplikasi'
                  : hoveredItem.source === 'baseline2026'
                    ? '● Resmi s.d. Nov 2026'
                    : '● Belum ada realisasi'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px]">
              <span>
                <span className="text-slate-500">Realisasi:</span>{' '}
                <strong className="text-emerald-700 font-mono">Rp {formatRp(hoveredItem.plotReal)}</strong>
              </span>
              <span>
                <span className="text-slate-500">Target ({monthlyMode === 'seasonal' ? 'Musiman' : '1/12'}):</span>{' '}
                <strong className="text-amber-700 font-mono">Rp {formatRp(hoveredItem.plotTarget)}</strong>
              </span>
              <span>
                <span className="text-slate-500">Capaian:</span>{' '}
                <strong className="text-blue-700">{fmtPct(hoveredItem.plotPct)}</strong>
              </span>
              {chartMode === 'monthly' && hoveredItem.pengunjung > 0 && (
                <span>
                  <span className="text-slate-500">Pengunjung:</span>{' '}
                  <strong className="text-indigo-700">{fmtNum(hoveredItem.pengunjung)} org</strong>
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="w-full flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <div className="flex flex-wrap items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-blue-600 inline-block" /> Realisasi Baseline Resmi
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" /> Realisasi Live STSU
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-sm bg-amber-200 border border-amber-500 inline-block" /> Target ({monthlyMode === 'seasonal' ? 'Musiman' : 'Rata-rata 1/12'})
              </span>
            </div>
            <span className="italic">Arahkan kursor ke batang bulan untuk melihat rincian angka.</span>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Menu Utama: Target Pendapatan — Dashboard Eksekutif + Manajemen Target APBD Tersinkron
 */
export default function TargetManager({
  categories = [],
  allReports = {},
  targets = {},
  realisasiTargets = {},
  realisasiTargetLocks = {},
  onSaveRealisasiTargets,
  onUpdateRealisasiTargetLock,
  onOpenRealisasiReport,
  formatRp: formatRpProp
}) {
  const fmtRp = formatRpProp || formatRp;
  const todayYMD = getLocalYMD();
  const defaultYear = todayYMD.startsWith('2026') ? 2026 : Number(todayYMD.slice(0, 4)) || 2026;

  const [year, setYear] = useState(defaultYear);
  const [dateFrom, setDateFrom] = useState(`${defaultYear}-01-01`);
  const [isCustomDateTo, setIsCustomDateTo] = useState(false);
  const [dateTo, setDateTo] = useState(() => getLatestRealisasiDataDate(allReports, defaultYear, todayYMD));

  // Otomatis selaraskan tanggal akhir Dashboard Target dengan tanggal terakhir data STSU yang sudah diinput
  useEffect(() => {
    if (isCustomDateTo) return;
    const latest = getLatestRealisasiDataDate(allReports, year, getLocalYMD());
    setDateTo((prev) => (prev === latest ? prev : latest));
  }, [allReports, year, isCustomDateTo]);
  const [activeSubTab, setActiveSubTab] = useState('dashboard'); // 'dashboard' | 'editor' | 'monthly'
  const [chartMode, setChartMode] = useState('monthly'); // 'monthly' | 'cumulative'
  const [monthlyMode, setMonthlyMode] = useState('seasonal'); // 'seasonal' | 'even'

  // Filter & Sort untuk Tabel Rincian Dashboard
  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [sortBy, setSortBy] = useState('default'); // 'default' | 'realisasi' | 'target' | 'persen' | 'gap'

  // State Editor Target & Smart Breakdown
  const [draftTargets, setDraftTargets] = useState({});
  const [isDirty, setIsDirty] = useState(false);
  const [globalTargetInput, setGlobalTargetInput] = useState('');
  const [smartMode, setSmartMode] = useState('apbd2026'); // 'apbd2026' | 'realisasi2026'
  const [isGenerating, setIsGenerating] = useState(false);
  const [editorSearch, setEditorSearch] = useState('');
  const [editorNotice, setEditorNotice] = useState('');
  const [revisionTypeDraft, setRevisionTypeDraft] = useState('APBD'); // 'APBD' | 'APBD-P'
  const [revisionNoteDraft, setRevisionNoteDraft] = useState('');

  const effectiveRealisasiTargetsMap = useMemo(() => {
    if (realisasiTargets && Object.keys(realisasiTargets).length > 0) return realisasiTargets;
    return targets?._realisasiByYear || {};
  }, [realisasiTargets, targets]);

  const effectiveTargetLocksMap = useMemo(() => {
    if (realisasiTargetLocks && Object.keys(realisasiTargetLocks).length > 0) return realisasiTargetLocks;
    return targets?._realisasiLockByYear || {};
  }, [realisasiTargetLocks, targets]);

  const currentYearLock = useMemo(() => {
    const raw = effectiveTargetLocksMap?.[String(year)];
    if (!raw || typeof raw !== 'object') {
      return { locked: false, revisionType: 'APBD', note: '', updatedAt: '' };
    }
    return {
      locked: Boolean(raw.locked),
      revisionType: raw.revisionType === 'APBD-P' ? 'APBD-P' : 'APBD',
      note: String(raw.note || ''),
      updatedAt: String(raw.updatedAt || '')
    };
  }, [effectiveTargetLocksMap, year]);

  const isTargetLocked = currentYearLock.locked;

  const availableYears = useMemo(() => {
    const base = [2026, 2027, 2028, 2029, 2030];
    const cur = new Date().getFullYear();
    if (!base.includes(cur)) base.push(cur);
    if (!base.includes(Number(year))) base.push(Number(year));
    return base.sort((a, b) => a - b);
  }, [year]);

  // Sinkronkan draft editor tiap kali tahun atau data tersimpan berubah
  useEffect(() => {
    const curCustom = effectiveRealisasiTargetsMap?.[String(year)];
    if (Number(year) === 2026 && !curCustom) {
      // Gunakan komposisi APBD 2026 resmi (Total Rp 103.230.000.000) saat belum dikustomisasi
      setDraftTargets(getOfficialApbd2026Targets());
    } else {
      setDraftTargets(getEffectiveRealisasiTargets(year, curCustom));
    }
    setRevisionTypeDraft(currentYearLock.revisionType || 'APBD');
    setRevisionNoteDraft(currentYearLock.note || '');
    setIsDirty(false);
    setEditorNotice('');
  }, [year, effectiveRealisasiTargetsMap, currentYearLock.revisionType, currentYearLock.note]);

  const handleYearSwitch = (newYr) => {
    const yNum = Number(newYr);
    setIsCustomDateTo(false);
    setYear(yNum);
    setDateFrom(`${yNum}-01-01`);
    setDateTo(getLatestRealisasiDataDate(allReports, yNum, getLocalYMD()));
  };

  // Bangun data Realisasi Pendapatan menggunakan engine yang 100% identik dengan Laporan Realisasi 3 Sheet
  const reportData = useMemo(() => {
    return buildRealisasiReportData({
      allReports,
      categories,
      year,
      dateFrom,
      dateTo,
      customTargets: effectiveRealisasiTargetsMap,
      useBaseline2026: true
    });
  }, [allReports, categories, year, dateFrom, dateTo, effectiveRealisasiTargetsMap]);

  const metrics = useMemo(() => {
    return buildTargetDashboardMetrics(reportData, { monthlyMode });
  }, [reportData, monthlyMode]);

  // Filter & sortir tabel 43 pos di dashboard
  const filteredDashboardItems = useMemo(() => {
    if (!metrics) return [];
    const q = searchQuery.trim().toLowerCase();
    let list = metrics.allItems.filter((it) => {
      if (groupFilter !== 'all') {
        if (groupFilter === 'retribusi' && it.categoryType !== 'Retribusi') return false;
        if (groupFilter === 'blud' && it.categoryType !== 'BLUD') return false;
        if (groupFilter !== 'retribusi' && groupFilter !== 'blud' && it.group !== groupFilter) return false;
      }
      if (q) {
        const hay = `${it.name} ${it.groupLabel} ${it.subKode || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'realisasi') list = [...list].sort((a, b) => b.realisasiRp - a.realisasiRp);
    else if (sortBy === 'target') list = [...list].sort((a, b) => b.rencanaRp - a.rencanaRp);
    else if (sortBy === 'persen') list = [...list].sort((a, b) => b.persen - a.persen);
    else if (sortBy === 'gap') list = [...list].sort((a, b) => a.selisihRp - b.selisihRp);

    return list;
  }, [metrics, searchQuery, groupFilter, sortBy]);

  // Kalkulasi total live dari draftTargets di tab Editor
  const draftTotals = useMemo(() => {
    let retribusi = 0;
    let blud = 0;
    const byGroup = {};
    REALISASI_ITEMS_DEF.forEach((it) => {
      const val = Number(draftTargets[it.id]) || 0;
      if (it.group === 'blud') {
        blud += val;
      } else {
        retribusi += val;
      }
      byGroup[it.group] = (byGroup[it.group] || 0) + val;
    });
    return { retribusi, blud, grand: retribusi + blud, byGroup };
  }, [draftTargets]);

  const handleDraftChange = (itemId, rawValue) => {
    if (isTargetLocked) return;
    const num = parseInt(String(rawValue || '').replace(/[^0-9]/g, ''), 10) || 0;
    setDraftTargets((prev) => ({ ...prev, [itemId]: num }));
    setIsDirty(true);
    setEditorNotice('');
  };

  const handleSmartBreakdown = () => {
    if (isTargetLocked) return;
    const globalVal = parseInt(String(globalTargetInput || '').replace(/[^0-9]/g, ''), 10) || 0;
    if (globalVal <= 0) {
      setEditorNotice('Masukkan nominal Target Global yang valid (misal: 105.000.000.000).');
      return;
    }
    setIsGenerating(true);
    setTimeout(() => {
      const distributed = generateSmartRealisasiTargets(globalVal, smartMode);
      setDraftTargets(distributed);
      setIsDirty(true);
      setIsGenerating(false);
      setEditorNotice(
        `Smart Breakdown berhasil membagi Rp ${fmtRp(globalVal)} ke ${REALISASI_ITEMS_DEF.length} pos sesuai pola ${
          smartMode === 'realisasi2026' ? 'Realisasi Historis 2026' : 'APBD 2026'
        }. Klik "Simpan Target ke Cloud" untuk menerapkan.`
      );
    }, 350);
  };

  const handleCopyApbd2026 = () => {
    if (isTargetLocked) return;
    setDraftTargets(getOfficialApbd2026Targets());
    setIsDirty(true);
    setEditorNotice('Target APBD 2026 (Rp 103.230.000.000) berhasil disalin ke draf. Klik "Simpan Target ke Cloud" untuk menerapkan.');
  };

  const handleResetDraft = () => {
    if (isTargetLocked) return;
    const msg =
      Number(year) === 2026
        ? 'Kembalikan seluruh target tahun 2026 ke angka APBD 2026 resmi (Rp 103.230.000.000)?'
        : `Kosongkan seluruh target pendapatan tahun ${year} menjadi Rp 0?`;
    if (!window.confirm(msg)) return;

    if (Number(year) === 2026) {
      setDraftTargets(getOfficialApbd2026Targets());
    } else {
      const zeros = {};
      REALISASI_ITEMS_DEF.forEach((it) => {
        zeros[it.id] = 0;
      });
      setDraftTargets(zeros);
    }
    setIsDirty(true);
    setEditorNotice('Draf telah direset. Klik "Simpan Target ke Cloud" untuk menyimpan perubahan.');
  };

  const handleSaveTargets = ({ lockAfterSave = false } = {}) => {
    if (isTargetLocked) return;
    const cleaned = {};
    REALISASI_ITEMS_DEF.forEach((it) => {
      cleaned[it.id] = Math.max(0, Number(draftTargets[it.id]) || 0);
    });
    const lockPayload = {
      locked: lockAfterSave ? true : false,
      revisionType: revisionTypeDraft === 'APBD-P' ? 'APBD-P' : 'APBD',
      note: String(revisionNoteDraft || '').trim(),
      updatedAt: new Date().toISOString()
    };
    if (typeof onSaveRealisasiTargets === 'function') {
      onSaveRealisasiTargets(String(year), cleaned, lockPayload);
    }
    setIsDirty(false);
    setEditorNotice(
      lockAfterSave
        ? `Target ${lockPayload.revisionType} Tahun ${year} (Rp ${fmtRp(draftTotals.grand)}) berhasil disimpan & DIKUNCI di Cloud.`
        : `Target ${lockPayload.revisionType} Tahun ${year} (Rp ${fmtRp(draftTotals.grand)}) tersimpan & tersinkron ke Laporan Realisasi 3 Sheet.`
    );
  };

  const handleToggleLock = () => {
    if (isTargetLocked) {
      if (
        !window.confirm(
          `Buka kunci target pendapatan Tahun ${year}?\n\nGunakan fitur ini jika ada penyesuaian / revisi APBD-P tengah tahun. Setelah selesai diedit, jangan lupa kunci kembali target.`
        )
      ) {
        return;
      }
      if (typeof onUpdateRealisasiTargetLock === 'function') {
        onUpdateRealisasiTargetLock(String(year), {
          ...currentYearLock,
          locked: false,
          updatedAt: new Date().toISOString()
        });
      }
      setEditorNotice(`Kunci target Tahun ${year} dibuka. Anda dapat melakukan revisi APBD / APBD-P lalu klik "Simpan & Kunci Target".`);
    } else {
      if (isDirty) {
        handleSaveTargets({ lockAfterSave: true });
        return;
      }
      if (
        !window.confirm(
          `Kunci target pendapatan Tahun ${year} (${revisionTypeDraft} — Rp ${fmtRp(draftTotals.grand)}) agar aman dari perubahan tidak sengaja?`
        )
      ) {
        return;
      }
      if (typeof onUpdateRealisasiTargetLock === 'function') {
        onUpdateRealisasiTargetLock(String(year), {
          locked: true,
          revisionType: revisionTypeDraft === 'APBD-P' ? 'APBD-P' : 'APBD',
          note: String(revisionNoteDraft || '').trim(),
          updatedAt: new Date().toISOString()
        });
      }
      setEditorNotice(`Target ${revisionTypeDraft} Tahun ${year} berhasil DIKUNCI.`);
    }
  };

  if (!reportData || !metrics) return null;

  const { meta } = reportData;
  const retribusiShare = metrics.totalRealisasi > 0 ? (metrics.retribusiRealisasi / metrics.totalRealisasi) * 100 : 0;
  const bludShare = metrics.totalRealisasi > 0 ? (metrics.bludRealisasi / metrics.totalRealisasi) * 100 : 0;

  return (
    <div className="space-y-5">
      {/* ================================================================= */}
      {/* 1. HEADER BANNER & KONTROL PERIODE                                */}
      {/* ================================================================= */}
      <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-500 rounded-2xl p-5 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 backdrop-blur-xs px-2.5 py-1 rounded-full mb-2">
              <Sparkles size={13} /> Tersinkron Real-Time dengan Laporan Realisasi (3 Sheet)
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Dashboard &amp; Target Pendapatan {year}
            </h1>
            <p className="text-amber-50 text-xs sm:text-sm mt-1">
              Monitoring capaian APBD, tren bulanan, kontribusi per kode rekening, dan manajemen target {REALISASI_ITEMS_DEF.length} pos BLUD TMR.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {typeof onOpenRealisasiReport === 'function' && (
              <button
                type="button"
                onClick={onOpenRealisasiReport}
                className="px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 text-white text-xs font-bold flex items-center gap-1.5 transition-colors backdrop-blur-xs"
              >
                <FileSpreadsheet size={15} /> Buka Laporan Realisasi (3 Sheet)
                <ArrowUpRight size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* BAR KONTROL TAHUN, RENTANG TANGGAL, & NAVIGASI SUB-TAB */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-3.5 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setActiveSubTab('dashboard')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeSubTab === 'dashboard'
                ? 'bg-white text-amber-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BarChart3 size={15} /> Dashboard Capaian
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('editor')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeSubTab === 'editor'
                ? 'bg-white text-amber-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders size={15} /> Atur Target &amp; Smart Breakdown
            {isDirty && (
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" title="Perubahan belum disimpan" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('monthly')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
              activeSubTab === 'monthly'
                ? 'bg-white text-amber-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table2 size={15} /> Matriks Bulanan (Jan–Des)
          </button>
        </div>

        {/* Kontrol Tahun & Tanggal */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <Calendar size={14} className="text-amber-600" />
            <span className="text-xs font-bold text-slate-500">Tahun:</span>
            <select
              value={year}
              onChange={(e) => handleYearSwitch(e.target.value)}
              className="text-xs font-black text-slate-900 bg-transparent outline-none cursor-pointer"
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <span className="text-xs font-bold text-slate-500">Dari:</span>
            <input
              type="date"
              value={dateFrom}
              min={`${year}-01-01`}
              max={`${year}-12-31`}
              onChange={(e) => setDateFrom(e.target.value)}
              className="text-xs font-bold text-slate-800 outline-none bg-transparent cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <span className="text-xs font-bold text-slate-500">s.d.</span>
            <input
              type="date"
              value={dateTo}
              min={dateFrom || `${year}-01-01`}
              max={`${year}-12-31`}
              onChange={(e) => {
                setIsCustomDateTo(true);
                setDateTo(e.target.value);
              }}
              className="text-xs font-bold text-slate-800 outline-none bg-transparent cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setIsCustomDateTo(true);
              setDateFrom(`${year}-01-01`);
              setDateTo(`${year}-12-31`);
            }}
            className="text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300 transition-colors"
          >
            Full {year}
          </button>
        </div>
      </div>

      {/* INFO SUMBER DATA */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-blue-50/80 border border-blue-200 rounded-xl px-3.5 py-2 text-blue-900">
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
              Periode <strong>{meta.periodRangeText}</strong> — 100% dihitung real-time dari data STSU harian tahun {year}. Atur target melalui tab <strong>Atur Target &amp; Smart Breakdown</strong>.
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
              isTargetLocked
                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                : 'bg-amber-100 text-amber-800 border-amber-300'
            }`}
            title={currentYearLock.note || (isTargetLocked ? 'Target terkunci aman dari perubahan tidak sengaja' : 'Target dalam mode edit')}
          >
            {isTargetLocked ? <Lock size={11} /> : <Unlock size={11} />}
            {currentYearLock.revisionType} • {isTargetLocked ? 'Terkunci' : 'Bisa Diedit'}
          </span>
          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_BADGE_STYLES[metrics.statusBadge.tone]}`}>
            {metrics.statusBadge.label}
          </span>
        </div>
      </div>

      {/* ================================================================= */}
      {/* TAB 1: DASHBOARD CAPAIAN TARGET PENDAPATAN                        */}
      {/* ================================================================= */}
      {activeSubTab === 'dashboard' && (
        <div className="space-y-5">
          {/* 1A. KARTU KPI EKSEKUTIF (4 KARTU UTAMA) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {/* Card 1: Realisasi BLUD */}
            <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                  Total Realisasi BLUD
                </span>
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <TrendingUp size={17} />
                </div>
              </div>
              <div className="mt-2">
                <div className="text-xl sm:text-2xl font-black text-emerald-950 font-mono tracking-tight">
                  Rp {fmtRp(metrics.totalRealisasi)}
                </div>
                <div className="mt-2 flex flex-col gap-0.5 text-[11px] text-slate-600">
                  <div className="flex justify-between">
                    <span>Retribusi ({retribusiShare.toFixed(1)}%):</span>
                    <strong className="font-mono text-slate-800">Rp {fmtRp(metrics.retribusiRealisasi)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>BLUD Lain ({bludShare.toFixed(1)}%):</span>
                    <strong className="font-mono text-slate-800">Rp {fmtRp(metrics.bludRealisasi)}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 2: Target APBD & Capaian */}
            <div className="bg-white rounded-2xl border border-blue-200 p-4 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-blue-700">
                    Target {currentYearLock.revisionType} {year}
                  </span>
                  {isTargetLocked && (
                    <span className="inline-flex items-center gap-0.5 text-[9px] font-black px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                      <Lock size={9} /> Terkunci
                    </span>
                  )}
                </div>
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                  <Target size={17} />
                </div>
              </div>
              <div className="mt-2">
                <div className="text-xl sm:text-2xl font-black text-blue-950 font-mono tracking-tight">
                  Rp {fmtRp(metrics.totalTarget)}
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-blue-700">
                    Capaian: {fmtPct(metrics.capaianPct)}
                  </span>
                  <span className="text-slate-500 font-semibold">
                    {metrics.achievedCount}/{metrics.targetCountActive} pos ≥100%
                  </span>
                </div>
                <div className="mt-1.5 w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${getProgressBarColor(metrics.capaianPct)}`}
                    style={{ width: `${Math.min(100, Math.max(0, metrics.capaianPct))}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Card 3: Sisa Target & Kebutuhan Harian */}
            <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
                  {metrics.selisih >= 0 ? 'Surplus Melampaui Target' : 'Sisa Target (Gap)'}
                </span>
                <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Clock size={17} />
                </div>
              </div>
              <div className="mt-2">
                <div
                  className={`text-xl sm:text-2xl font-black font-mono tracking-tight ${
                    metrics.selisih >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {metrics.selisih >= 0 ? '+' : '-'}Rp {fmtRp(Math.abs(metrics.selisih))}
                </div>
                <div className="mt-2 flex flex-col gap-0.5 text-[11px] text-slate-600">
                  <div className="flex justify-between">
                    <span>Rata-rata / hari ({metrics.daysElapsed} hr):</span>
                    <strong className="font-mono text-slate-800">{fmtShortRp(metrics.avgDailyRealisasi)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Sisa waktu ({metrics.daysRemaining} hr):</span>
                    <strong className="font-mono text-amber-800">
                      {metrics.daysRemaining > 0 && metrics.sisaTarget > 0
                        ? `Butuh ${fmtShortRp(metrics.requiredDailyToHitTarget)}/hr`
                        : metrics.sisaTarget <= 0
                          ? 'Target Tercapai!'
                          : 'Akhir Tahun'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Card 4: Pengunjung & Kendaraan */}
            <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-2xs flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                  Pengunjung &amp; Kendaraan
                </span>
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Users size={17} />
                </div>
              </div>
              <div className="mt-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-xl sm:text-2xl font-black text-indigo-950 font-mono">
                    {fmtNum(metrics.totalPengunjung)}
                  </span>
                  <span className="text-xs font-bold text-indigo-600">pengunjung</span>
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600 border-t border-slate-100 pt-1.5">
                  <span className="flex items-center gap-1 font-semibold text-violet-700">
                    <Car size={13} /> {fmtNum(metrics.totalKendaraan)} kendaraan
                  </span>
                  <span className="text-slate-400">
                    Dws {fmtNum(metrics.pengunjungBreakdown.dewasa)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 1B. HERO PACING BAR: CAPAIAN REALISASI VS PROGRES WAKTU BERJALAN */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                  <Activity size={16} className="text-amber-600" />
                  Posisi Capaian vs Progres Waktu Tahun {year}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{metrics.statusBadge.desc}</p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1">
                  <span className="text-slate-500">Progres Waktu:</span>{' '}
                  <strong className="text-slate-800">{fmtPct(metrics.timeProgressPct)}</strong>{' '}
                  <span className="text-slate-400">({metrics.daysElapsed}/{metrics.totalDaysInYear} hr)</span>
                </div>
                <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1">
                  <span className="text-emerald-700">Proyeksi Akhir Tahun:</span>{' '}
                  <strong className="text-emerald-900 font-mono">{fmtShortRp(metrics.projectedYearEnd)}</strong>{' '}
                  <span className="text-emerald-700 font-bold">({fmtPct(metrics.projectedPct)})</span>
                </div>
              </div>
            </div>

            {/* Dual Progress Bar */}
            <div className="relative pt-1">
              <div className="w-full h-5 bg-slate-100 rounded-full overflow-hidden border border-slate-200 relative">
                <div
                  className={`h-full rounded-full transition-all duration-500 flex items-center justify-end pr-2 ${getProgressBarColor(metrics.capaianPct)}`}
                  style={{ width: `${Math.min(100, Math.max(2, metrics.capaianPct))}%` }}
                >
                  {metrics.capaianPct >= 14 && (
                    <span className="text-[10px] font-black text-white drop-shadow-xs">
                      {fmtPct(metrics.capaianPct)}
                    </span>
                  )}
                </div>
                {/* Time Progress Marker Line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-900 z-10"
                  style={{ left: `${Math.min(99.5, Math.max(0.5, metrics.timeProgressPct))}%` }}
                  title={`Waktu berjalan: ${fmtPct(metrics.timeProgressPct)}`}
                />
              </div>
              <div className="flex justify-between items-center text-[11px] text-slate-500 mt-1.5">
                <span>0%</span>
                <span className="font-semibold text-slate-700">
                  Garis hitam = patokan waktu berjalan ({fmtPct(metrics.timeProgressPct)})
                </span>
                <span className="font-bold text-slate-800">100% ({fmtShortRp(metrics.totalTarget)})</span>
              </div>
            </div>
          </div>

          {/* 1C. GRAFIK TREN BULANAN & BREAKDOWN 7 KODE REKENING APBD */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
            {/* Grafik Bulanan (7 kolom) */}
            <div className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 flex flex-col justify-between">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                  <div>
                    <h2 className="text-sm font-black text-slate-800">
                      Tren Realisasi vs Target ({chartMode === 'cumulative' ? 'Kumulatif YTD' : 'Per Bulan'})
                    </h2>
                    <p className="text-[11px] text-slate-500">
                      Perbandingan capaian pendapatan bulanan Jan–Des {year}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setChartMode('monthly')}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                          chartMode === 'monthly' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                        }`}
                      >
                        Bulanan
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartMode('cumulative')}
                        className={`px-2.5 py-1 rounded-md transition-colors ${
                          chartMode === 'cumulative' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                        }`}
                      >
                        Kumulatif
                      </button>
                    </div>
                    <div className="inline-flex bg-amber-50 border border-amber-200 p-0.5 rounded-lg text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => setMonthlyMode('seasonal')}
                        className={`px-2 py-1 rounded-md transition-colors ${
                          monthlyMode === 'seasonal' ? 'bg-amber-500 text-white shadow-2xs' : 'text-amber-700'
                        }`}
                        title="Target bulanan disesuaikan musim liburan & Lebaran"
                      >
                        Musiman
                      </button>
                      <button
                        type="button"
                        onClick={() => setMonthlyMode('even')}
                        className={`px-2 py-1 rounded-md transition-colors ${
                          monthlyMode === 'even' ? 'bg-amber-500 text-white shadow-2xs' : 'text-amber-700'
                        }`}
                        title="Target bulanan dibagi merata 1/12 setiap bulan"
                      >
                        1/12
                      </button>
                    </div>
                  </div>
                </div>

                <MonthlyPerformanceChart
                  monthlySeries={metrics.monthlySeries}
                  chartMode={chartMode}
                  year={year}
                  monthlyMode={monthlyMode}
                />
              </div>

              {/* Strip Ringkasan Peak & Rata-rata */}
              <div className="grid grid-cols-3 gap-2.5 mt-4 pt-3.5 border-t border-slate-100">
                <div className="bg-emerald-50/70 border border-emerald-100 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Bulan Tertinggi</div>
                  <div className="text-xs sm:text-sm font-black text-emerald-950 mt-0.5">
                    {metrics.peakMonth ? metrics.peakMonth.bulan : '-'}
                  </div>
                  <div className="text-[11px] font-mono text-emerald-800">
                    {metrics.peakMonth ? fmtShortRp(metrics.peakMonth.realisasi) : 'Rp 0'}
                  </div>
                </div>
                <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold uppercase text-blue-700">Rata-Rata / Bulan</div>
                  <div className="text-xs sm:text-sm font-black text-blue-950 mt-0.5 font-mono">
                    {fmtShortRp(metrics.avgMonthlyRealisasi)}
                  </div>
                  <div className="text-[11px] text-blue-700">
                    {metrics.activeMonthCount} bulan berjalan
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5">
                  <div className="text-[10px] font-bold uppercase text-slate-600">Bulan Terendah</div>
                  <div className="text-xs sm:text-sm font-black text-slate-900 mt-0.5">
                    {metrics.lowestActiveMonth ? metrics.lowestActiveMonth.bulan : '-'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-700">
                    {metrics.lowestActiveMonth ? fmtShortRp(metrics.lowestActiveMonth.realisasi) : 'Rp 0'}
                  </div>
                </div>
              </div>
            </div>

            {/* 7 Kode Rekening APBD Breakdown (5 kolom) */}
            <div className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 sm:p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-black text-slate-800">Capaian 7 Kode Rekening APBD</h2>
                  <p className="text-[11px] text-slate-500">Retribusi Jasa Usaha &amp; Lain-Lain PAD (BLUD)</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('editor')}
                  className="text-[11px] font-bold text-amber-700 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-lg transition-colors"
                >
                  Edit Target
                </button>
              </div>

              {/* Stacked Composition Bar Retribusi vs BLUD */}
              <div className="mb-4 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex justify-between text-[11px] font-bold mb-1">
                  <span className="text-blue-700">Retribusi Jasa Usaha ({retribusiShare.toFixed(1)}%)</span>
                  <span className="text-emerald-700">BLUD Lain-Lain ({bludShare.toFixed(1)}%)</span>
                </div>
                <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-slate-200">
                  <div className="bg-blue-600 h-full" style={{ width: `${retribusiShare}%` }} />
                  <div className="bg-emerald-500 h-full" style={{ width: `${bludShare}%` }} />
                </div>
                <div className="flex justify-between text-[10px] text-slate-500 mt-1">
                  <span>Capaian Retribusi: <strong>{fmtPct(metrics.retribusiPct)}</strong></span>
                  <span>Capaian BLUD: <strong>{fmtPct(metrics.bludPct)}</strong></span>
                </div>
              </div>

              <div className="space-y-3 flex-1 overflow-y-auto pr-0.5">
                {metrics.apbdChannels.map((ch) => (
                  <div key={ch.kode} className="p-2.5 rounded-xl border border-slate-100 hover:border-slate-200 bg-slate-50/50 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[9px] font-black uppercase px-1.5 py-0.5 rounded ${
                              ch.category === 'BLUD'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {ch.category}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">{ch.kode}</span>
                        </div>
                        <div className="text-xs font-bold text-slate-800 truncate mt-0.5" title={ch.name}>
                          {ch.shortName}
                        </div>
                      </div>
                      <span className={`shrink-0 text-[11px] font-black px-2 py-0.5 rounded-full ${getPctBadgeClass(ch.persen, ch.apbd > 0)}`}>
                        {fmtPct(ch.persen)}
                      </span>
                    </div>

                    <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden mt-2">
                      <div
                        className={`h-full rounded-full ${getProgressBarColor(ch.persen)}`}
                        style={{ width: `${Math.min(100, Math.max(0, ch.persen))}%` }}
                      />
                    </div>

                    <div className="flex justify-between items-center text-[10px] text-slate-500 mt-1.5 font-mono">
                      <span>Real: <strong className="text-slate-800">Rp {fmtRp(ch.realisasi)}</strong></span>
                      <span>Target: <strong>Rp {fmtRp(ch.apbd)}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 1D. ACTIONABLE INSIGHTS: TOP KONTRIBUTOR, POS UNGGULAN, & GAP TERBESAR */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Top 5 Kontributor */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                  <TrendingUp size={15} />
                </div>
                <div>
                  <h3 className="text-xs font-black text-slate-800 uppercase">Top 5 Kontributor Pendapatan</h3>
                  <p className="text-[11px] text-slate-500">Pos penyumbang realisasi terbesar</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {metrics.topContributors.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-4 text-center">Belum ada data realisasi.</p>
                ) : (
                  metrics.topContributors.map((item, idx) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 font-black text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800 truncate" title={item.name}>
                            {item.name}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate">{item.groupLabel}</div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-slate-900">{fmtShortRp(item.realisasiRp)}</div>
                        <div className="text-[10px] text-blue-600 font-semibold">
                          {item.shareOfRealisasi.toFixed(1)}% total
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Pos Unggulan (>= 80% Target) */}
            <div className="bg-white rounded-2xl border border-emerald-200 shadow-2xs p-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Award size={15} />
                </div>
                <div>
                  <h3 className="text-xs font-black text-emerald-900 uppercase">Pos Unggulan (Capaian ≥ 80%)</h3>
                  <p className="text-[11px] text-slate-500">Melampaui atau mendekati target APBD</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {metrics.overAchievers.length === 0 ? (
                  <p className="text-xs text-slate-400 italic py-4 text-center">Belum ada pos mencapai ≥ 80%.</p>
                ) : (
                  metrics.overAchievers.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate" title={item.name}>
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {fmtShortRp(item.realisasiRp)} / {fmtShortRp(item.rencanaRp)}
                        </div>
                      </div>
                      <span className="shrink-0 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200 font-black text-[11px]">
                        {fmtPct(item.persen)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Top 5 Gap Terbesar */}
            <div className="bg-white rounded-2xl border border-rose-200 shadow-2xs p-4">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-7 h-7 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertTriangle size={15} />
                </div>
                <div>
                  <h3 className="text-xs font-black text-rose-900 uppercase">Top 5 Gap Target Terbesar</h3>
                  <p className="text-[11px] text-slate-500">Pos dengan sisa target terbesar (perlu perhatian)</p>
                </div>
              </div>
              <div className="space-y-2.5">
                {metrics.largestGaps.length === 0 ? (
                  <p className="text-xs text-emerald-600 font-semibold py-4 text-center">
                    Semua pos bertarget telah tercapai!
                  </p>
                ) : (
                  metrics.largestGaps.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-800 truncate" title={item.name}>
                          {item.name}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Capaian {fmtPct(item.persen)} dari {fmtShortRp(item.rencanaRp)}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold text-rose-700">{fmtShortRp(item.selisihRp)}</div>
                        <div className="text-[10px] text-slate-400">sisa target</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* 1E. TABEL RINCIAN 43 POS REALISASI VS TARGET */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-800">
                  Rincian Pencapaian Target per Pos ({filteredDashboardItems.length} Pos)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Struktur {REALISASI_ITEMS_DEF.length} pos identik dengan Laporan Realisasi Pendapatan (Sheet 2 &amp; Sheet 3)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama pos..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-amber-500 w-44"
                  />
                </div>
                <select
                  value={groupFilter}
                  onChange={(e) => setGroupFilter(e.target.value)}
                  className="text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white outline-none focus:border-amber-500"
                >
                  <option value="all">Semua Kelompok ({REALISASI_ITEMS_DEF.length} Pos)</option>
                  <option value="retribusi">Semua Retribusi Jasa Usaha</option>
                  <option value="rekreasi">1. Rekreasi &amp; Olahraga</option>
                  <option value="tempat_usaha">2. Tempat Kegiatan Usaha</option>
                  <option value="parkir">3. Parkir</option>
                  <option value="aset">4. Pemanfaatan Aset Daerah</option>
                  <option value="blud">BLUD Lain-Lain (B–D)</option>
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="text-xs font-semibold border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white outline-none focus:border-amber-500"
                >
                  <option value="default">Urutan Baku APBD</option>
                  <option value="realisasi">Realisasi Tertinggi</option>
                  <option value="target">Target Tertinggi</option>
                  <option value="persen">Capaian % Tertinggi</option>
                  <option value="gap">Gap Terbesar</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[780px]">
                <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-3.5 py-2.5 text-left">Uraian Pos &amp; Kelompok</th>
                    <th className="px-3 py-2.5 text-right">Rencana / Target (Rp)</th>
                    <th className="px-3 py-2.5 text-right">Realisasi (Rp)</th>
                    <th className="px-3 py-2.5 text-right">Kurang / Lebih (Rp)</th>
                    <th className="px-3 py-2.5 text-center w-44">Progress Capaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDashboardItems.map((item) => (
                    <tr key={item.id} className="hover:bg-amber-50/30 transition-colors">
                      <td className="px-3.5 py-2.5">
                        <div className="font-bold text-slate-800">{item.name}</div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`px-1.5 py-0.2 rounded font-bold ${
                              item.categoryType === 'BLUD'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {item.groupLabel}
                          </span>
                          {item.tarif > 0 && <span>• Tarif Rp {fmtRp(item.tarif)}</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold text-slate-700">
                        {item.rencanaRp > 0 ? `Rp ${fmtRp(item.rencanaRp)}` : <span className="text-slate-300">-</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-slate-900">
                        Rp {fmtRp(item.realisasiRp)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono font-semibold ${
                          item.selisihRp >= 0 ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {item.selisihRp > 0 ? '+' : ''}
                        Rp {fmtRp(item.selisihRp)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${getProgressBarColor(item.persen)}`}
                              style={{ width: `${Math.min(100, Math.max(0, item.persen))}%` }}
                            />
                          </div>
                          <span
                            className={`text-[10px] font-black px-1.5 py-0.5 rounded-md min-w-[54px] text-center ${getPctBadgeClass(
                              item.persen,
                              item.rencanaRp > 0
                            )}`}
                          >
                            {item.rencanaRp > 0 ? fmtPct(item.persen) : 'N/A'}
                          </span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: EDITOR TARGET APBD 43 POS & SMART BREAKDOWN (AI)           */}
      {/* ================================================================= */}
      {activeSubTab === 'editor' && (
        <div className="space-y-4">
          {/* Status Kunci & Jenis Dokumen APBD / APBD-P */}
          <div
            className={`rounded-2xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
              isTargetLocked
                ? 'bg-emerald-50/80 border-emerald-300'
                : 'bg-blue-50/70 border-blue-200'
            }`}
          >
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  isTargetLocked ? 'bg-emerald-600 text-white' : 'bg-blue-600 text-white'
                }`}
              >
                {isTargetLocked ? <ShieldCheck size={20} /> : <Unlock size={20} />}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-sm font-black text-slate-900">
                    {isTargetLocked
                      ? `Target ${currentYearLock.revisionType} Tahun ${year} Terkunci`
                      : `Mode Edit Target Tahun ${year} (${revisionTypeDraft})`}
                  </h3>
                  <span
                    className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                      isTargetLocked
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                        : 'bg-amber-100 text-amber-800 border-amber-300'
                    }`}
                  >
                    {isTargetLocked ? 'Read-Only / Aman' : 'Dapat Diedit'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-0.5">
                  {isTargetLocked
                    ? 'Seluruh angka target dikunci agar tidak berubah secara tidak sengaja. Buka kunci jika ada perubahan / revisi APBD-P tengah tahun.'
                    : 'Anda dapat mengubah angka target tiap pos atau memakai Smart Breakdown. Setelah sesuai, klik "Simpan & Kunci Target" agar aman.'}
                </p>
                {currentYearLock.note && isTargetLocked && (
                  <p className="text-[11px] font-semibold text-emerald-800 mt-1">
                    Catatan: {currentYearLock.note}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!isTargetLocked && (
                <>
                  <select
                    value={revisionTypeDraft}
                    onChange={(e) => {
                      setRevisionTypeDraft(e.target.value);
                      setIsDirty(true);
                    }}
                    className="bg-white border border-blue-300 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-800 outline-none focus:border-blue-500"
                    title="Jenis dokumen target"
                  >
                    <option value="APBD">APBD Murni</option>
                    <option value="APBD-P">APBD-P (Perubahan)</option>
                  </select>
                  <input
                    type="text"
                    value={revisionNoteDraft}
                    onChange={(e) => {
                      setRevisionNoteDraft(e.target.value);
                      setIsDirty(true);
                    }}
                    placeholder="Catatan (misal: APBD-P Okt)"
                    className="bg-white border border-blue-300 rounded-xl px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 w-48"
                  />
                </>
              )}
              <button
                type="button"
                onClick={handleToggleLock}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors ${
                  isTargetLocked
                    ? 'bg-amber-500 hover:bg-amber-600 text-white'
                    : 'bg-emerald-700 hover:bg-emerald-800 text-white'
                }`}
              >
                {isTargetLocked ? (
                  <>
                    <Unlock size={14} /> Buka Kunci (Revisi APBD-P)
                  </>
                ) : (
                  <>
                    <Lock size={14} /> {isDirty ? 'Simpan & Kunci Target' : 'Kunci Target'}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Smart Breakdown Box */}
          <div
            className={`bg-amber-50/70 border border-amber-200 rounded-2xl p-4 sm:p-5 transition-opacity ${
              isTargetLocked ? 'opacity-60' : ''
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-amber-900 uppercase mb-1 block">
                    Target Global Setahun ({year})
                  </label>
                  <input
                    type="text"
                    disabled={isTargetLocked}
                    value={globalTargetInput}
                    onChange={(e) => {
                      const v = e.target.value.replace(/[^0-9]/g, '');
                      setGlobalTargetInput(v ? fmtRp(v) : '');
                    }}
                    placeholder="Misal: 103.230.000.000"
                    className="w-full bg-white disabled:bg-slate-100 disabled:cursor-not-allowed border border-amber-300 rounded-xl px-3 py-2 text-sm font-black text-slate-900 outline-none focus:border-amber-600 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-amber-900 uppercase mb-1 block">
                    Pola Pembagian Otomatis ({REALISASI_ITEMS_DEF.length} Pos)
                  </label>
                  <select
                    disabled={isTargetLocked}
                    value={smartMode}
                    onChange={(e) => setSmartMode(e.target.value)}
                    className="w-full bg-white disabled:bg-slate-100 disabled:cursor-not-allowed border border-amber-300 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-amber-600"
                  >
                    <option value="apbd2026">Proporsional Struktur APBD 2026 (Resmi)</option>
                    <option value="realisasi2026">Proporsional Realisasi Aktual 2026 (Historis)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSmartBreakdown}
                  disabled={isTargetLocked || isGenerating || !globalTargetInput}
                  className="bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 disabled:cursor-not-allowed text-white font-bold py-2 px-4 rounded-xl flex items-center gap-1.5 text-xs shadow-xs transition-colors"
                >
                  <Sparkles size={15} />
                  {isGenerating ? 'Membagi Target...' : 'Smart Breakdown (AI)'}
                </button>
                <button
                  type="button"
                  disabled={isTargetLocked}
                  onClick={handleCopyApbd2026}
                  className="bg-white hover:bg-blue-50 disabled:opacity-50 disabled:cursor-not-allowed text-blue-700 border border-blue-200 font-bold py-2 px-3 rounded-xl flex items-center gap-1.5 text-xs transition-colors"
                  title="Salin seluruh rincian target APBD 2026 (Rp 103.230.000.000)"
                >
                  <Copy size={14} /> Salin APBD 2026
                </button>
                <button
                  type="button"
                  disabled={isTargetLocked}
                  onClick={handleResetDraft}
                  className="bg-white hover:bg-rose-50 disabled:opacity-50 disabled:cursor-not-allowed text-rose-600 border border-rose-200 font-bold py-2 px-3 rounded-xl flex items-center gap-1.5 text-xs transition-colors"
                >
                  {Number(year) === 2026 ? <RotateCcw size={14} /> : <Trash2 size={14} />}
                  {Number(year) === 2026 ? 'Reset Default 2026' : 'Kosongkan'}
                </button>
              </div>
            </div>

            {editorNotice && (
              <div className="mt-3 text-xs font-semibold text-amber-900 bg-white/90 border border-amber-200 rounded-xl px-3 py-2">
                {editorNotice}
              </div>
            )}
          </div>

          {/* Sticky Summary & Save Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 sticky top-[68px] z-30">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Total Target {revisionTypeDraft} {year}
                </div>
                <div className="text-lg font-black text-indigo-800 font-mono">Rp {fmtRp(draftTotals.grand)}</div>
              </div>
              <div className="h-8 w-px bg-slate-200 hidden sm:block" />
              <div className="text-[11px] text-slate-600 space-y-0.5">
                <div>Retribusi Jasa Usaha: <strong className="font-mono text-slate-900">Rp {fmtRp(draftTotals.retribusi)}</strong></div>
                <div>BLUD Lain-Lain (B–D): <strong className="font-mono text-slate-900">Rp {fmtRp(draftTotals.blud)}</strong></div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={editorSearch}
                  onChange={(e) => setEditorSearch(e.target.value)}
                  placeholder="Filter pos..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg outline-none focus:border-amber-500 w-40"
                />
              </div>
              {isTargetLocked ? (
                <span className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1.5">
                  <Lock size={14} /> Target Terkunci
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleSaveTargets({ lockAfterSave: false })}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors ${
                      isDirty
                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                        : 'bg-slate-800 hover:bg-slate-900 text-white'
                    }`}
                  >
                    <Save size={14} />
                    {isDirty ? 'Simpan ke Cloud *' : 'Simpan ke Cloud'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveTargets({ lockAfterSave: true })}
                    className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <Lock size={14} /> Simpan &amp; Kunci
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Tabel Editor 43 Pos */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse min-w-[760px]">
                <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
                  <tr>
                    <th className="px-3.5 py-2.5 text-left">Uraian Pos Pendapatan</th>
                    <th className="px-3 py-2.5 text-right w-28">Tarif (Rp)</th>
                    <th className="px-3 py-2.5 text-right w-48">Target / Rencana {year} (Rp)</th>
                    <th className="px-3 py-2.5 text-right w-28">Vol. Target</th>
                    <th className="px-3 py-2.5 text-right w-36">Realisasi Saat Ini</th>
                    <th className="px-3 py-2.5 text-center w-24">Capaian</th>
                  </tr>
                </thead>
                <tbody>
                  {RETRIBUSI_GROUPS.map((grp) => {
                    const q = editorSearch.trim().toLowerCase();
                    const groupItems = REALISASI_ITEMS_DEF.filter((it) => {
                      if (it.group !== grp.id) return false;
                      if (!q) return true;
                      return `${it.name} ${grp.name}`.toLowerCase().includes(q);
                    });
                    if (groupItems.length === 0) return null;

                    return (
                      <React.Fragment key={grp.id}>
                        <tr className="bg-blue-50/70 border-y border-blue-200">
                          <td colSpan={2} className="px-3.5 py-2 font-black text-blue-950">
                            <span className="font-mono text-[10px] text-blue-600 mr-2">{grp.kode}</span>
                            {grp.no}. {grp.name}
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-black text-blue-900">
                            Rp {fmtRp(draftTotals.byGroup[grp.id] || 0)}
                          </td>
                          <td colSpan={3} className="px-3 py-2 text-right text-[10px] font-bold text-blue-700">
                            Subtotal Kelompok
                          </td>
                        </tr>
                        {groupItems.map((it) => {
                          const targetVal = Number(draftTargets[it.id]) || 0;
                          const realVal = Number(reportData.sheet2.itemsById?.[it.id]?.realisasiRp || 0);
                          const volTarget = it.tarif > 0 ? targetVal / it.tarif : 0;
                          const pct = targetVal > 0 ? (realVal / targetVal) * 100 : 0;

                          return (
                            <tr key={it.id} className="border-b border-slate-100 hover:bg-amber-50/30">
                              <td className="px-3.5 py-2 text-slate-700 font-medium">
                                {it.subKode && (
                                  <span className="text-[10px] font-mono text-slate-400 mr-1.5">{it.subKode}</span>
                                )}
                                {it.name}
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-slate-500">
                                {it.tarif > 0 ? fmtRp(it.tarif) : '-'}
                              </td>
                              <td className="px-3 py-1.5">
                                <input
                                  type="text"
                                  disabled={isTargetLocked}
                                  value={targetVal > 0 ? fmtRp(targetVal) : ''}
                                  onChange={(e) => handleDraftChange(it.id, e.target.value)}
                                  placeholder="0"
                                  className="w-full text-right font-mono font-bold text-slate-900 bg-slate-50 hover:bg-white focus:bg-white disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed border border-slate-200 focus:border-amber-500 focus:ring-1 focus:ring-amber-400 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                                />
                              </td>
                              <td className="px-3 py-2 text-right font-mono text-slate-500">
                                {it.tarif > 0 ? fmtVol(volTarget) : '-'}
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-semibold text-slate-700">
                                Rp {fmtRp(realVal)}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getPctBadgeClass(pct, targetVal > 0)}`}>
                                  {targetVal > 0 ? fmtPct(pct) : '-'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}

                  {/* Kelompok BLUD Lain-Lain (B, C, D) */}
                  {(() => {
                    const q = editorSearch.trim().toLowerCase();
                    const bludItems = REALISASI_ITEMS_DEF.filter((it) => {
                      if (it.group !== 'blud') return false;
                      if (!q) return true;
                      return `${it.name} blud kerjasama giro pengembangan`.toLowerCase().includes(q);
                    });
                    if (bludItems.length === 0) return null;

                    return (
                      <>
                        <tr className="bg-emerald-50/80 border-y border-emerald-200">
                          <td colSpan={2} className="px-3.5 py-2 font-black text-emerald-950">
                            <span className="font-mono text-[10px] text-emerald-700 mr-2">4.1.04.16</span>
                            B–D. Lain-Lain Pendapatan Asli Daerah Yang Sah (BLUD)
                          </td>
                          <td className="px-3 py-2 text-right font-mono font-black text-emerald-900">
                            Rp {fmtRp(draftTotals.blud)}
                          </td>
                          <td colSpan={3} className="px-3 py-2 text-right text-[10px] font-bold text-emerald-700">
                            Subtotal BLUD Lain-Lain
                          </td>
                        </tr>
                        {bludItems.map((it) => {
                          const grpInfo = BLUD_GROUPS.find((g) => g.id === it.id);
                          const targetVal = Number(draftTargets[it.id]) || 0;
                          const realVal = Number(reportData.sheet2.itemsById?.[it.id]?.realisasiRp || 0);
                          const pct = targetVal > 0 ? (realVal / targetVal) * 100 : 0;

                          return (
                            <tr key={it.id} className="border-b border-slate-100 hover:bg-emerald-50/30">
                              <td className="px-3.5 py-2 text-slate-800 font-semibold">
                                <span className="text-[10px] font-mono text-emerald-700 mr-1.5">{grpInfo?.kode}</span>
                                {it.name}
                              </td>
                              <td className="px-3 py-2 text-right text-slate-400">-</td>
                              <td className="px-3 py-1.5">
                                <input
                                  type="text"
                                  disabled={isTargetLocked}
                                  value={targetVal > 0 ? fmtRp(targetVal) : ''}
                                  onChange={(e) => handleDraftChange(it.id, e.target.value)}
                                  placeholder="0"
                                  className="w-full text-right font-mono font-bold text-slate-900 bg-slate-50 hover:bg-white focus:bg-white disabled:bg-slate-100 disabled:text-slate-600 disabled:cursor-not-allowed border border-slate-200 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-400 rounded-lg px-2.5 py-1.5 text-xs outline-none"
                                />
                              </td>
                              <td className="px-3 py-2 text-right text-slate-400">-</td>
                              <td className="px-3 py-2 text-right font-mono font-semibold text-slate-700">
                                Rp {fmtRp(realVal)}
                              </td>
                              <td className="px-3 py-2 text-center">
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${getPctBadgeClass(pct, targetVal > 0)}`}>
                                  {targetVal > 0 ? fmtPct(pct) : '-'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </>
                    );
                  })()}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: MATRIKS TARGET VS REALISASI BULANAN (JAN–DES)              */}
      {/* ================================================================= */}
      {activeSubTab === 'monthly' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-800">
                Matriks Realisasi vs Target Bulanan Tahun {year}
              </h2>
              <p className="text-[11px] text-slate-500">
                Baris atas = Realisasi aktual • Baris bawah = Target bulanan ({monthlyMode === 'seasonal' ? 'pola musiman' : 'rata-rata 1/12'})
              </p>
            </div>
            <div className="inline-flex bg-amber-50 border border-amber-200 p-0.5 rounded-lg text-[11px] font-bold self-start">
              <button
                type="button"
                onClick={() => setMonthlyMode('seasonal')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  monthlyMode === 'seasonal' ? 'bg-amber-500 text-white' : 'text-amber-700'
                }`}
              >
                Target Musiman
              </button>
              <button
                type="button"
                onClick={() => setMonthlyMode('even')}
                className={`px-3 py-1 rounded-md transition-colors ${
                  monthlyMode === 'even' ? 'bg-amber-500 text-white' : 'text-amber-700'
                }`}
              >
                Target Rata-rata (1/12)
              </button>
            </div>
          </div>

          {/* Tabel Ringkasan 12 Bulan */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse min-w-[960px]">
              <thead className="bg-slate-100 text-slate-700 uppercase text-[10px] font-bold border-b border-slate-200">
                <tr>
                  <th className="px-3 py-2.5 text-left sticky left-0 bg-slate-100 z-10 w-52 shadow-[1px_0_0_#e2e8f0]">
                    Pos / Bulan
                  </th>
                  {REALISASI_MONTH_SHORT.map((m, idx) => (
                    <th key={m} className="px-2 py-2.5 text-right border-l border-slate-200 min-w-[92px]">
                      <div>{m}</div>
                      <div className="text-[9px] font-normal text-slate-400">
                        {metrics.monthlySeries[idx]?.source === 'live'
                          ? 'Live'
                          : metrics.monthlySeries[idx]?.source === 'baseline2026'
                            ? 'Resmi'
                            : '-'}
                      </div>
                    </th>
                  ))}
                  <th className="px-3 py-2.5 text-right border-l border-slate-300 bg-slate-200/60 min-w-[110px]">
                    Total {year}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono">
                {/* Baris Total Keseluruhan */}
                <tr className="bg-indigo-50/70 font-bold">
                  <td className="px-3 py-2.5 font-sans font-black text-indigo-950 sticky left-0 bg-indigo-50 z-10 shadow-[1px_0_0_#c7d2fe]">
                    TOTAL BLUD
                    <div className="text-[10px] font-normal text-indigo-700">Realisasi vs Target</div>
                  </td>
                  {metrics.monthlySeries.map((m) => (
                    <td key={m.monthIndex} className="px-2 py-2 text-right border-l border-indigo-100">
                      <div className="text-indigo-950 font-black">{fmtShortRp(m.realisasi).replace('Rp ', '')}</div>
                      <div className="text-[10px] text-amber-700 font-normal">
                        {fmtShortRp(m.targetBulan).replace('Rp ', '')}
                      </div>
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right border-l border-indigo-200 bg-indigo-100/60">
                    <div className="text-indigo-950 font-black">{fmtShortRp(metrics.totalRealisasi)}</div>
                    <div className="text-[10px] text-amber-800">{fmtShortRp(metrics.totalTarget)}</div>
                  </td>
                </tr>

                {/* 43 Pos */}
                {metrics.allItems.map((it) => (
                  <tr key={it.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-sans text-slate-700 sticky left-0 bg-white z-10 shadow-[1px_0_0_#e2e8f0]">
                      <div className="font-semibold text-slate-800 truncate max-w-[195px]" title={it.name}>
                        {it.name}
                      </div>
                      <div className="text-[9px] text-slate-400 truncate max-w-[195px]">{it.groupLabel}</div>
                    </td>
                    {it.monthlyRp.map((val, mIdx) => {
                      const tVal = it.monthlyTargetRp[mIdx] || 0;
                      return (
                        <td key={mIdx} className="px-2 py-1.5 text-right border-l border-slate-100">
                          <div className={val > 0 ? 'text-slate-900 font-semibold' : 'text-slate-300'}>
                            {val > 0 ? fmtRp(val) : '-'}
                          </div>
                          {tVal > 0 && (
                            <div className="text-[9px] text-amber-600/90">
                              T: {fmtShortRp(tVal).replace('Rp ', '')}
                            </div>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-1.5 text-right border-l border-slate-200 bg-slate-50/70">
                      <div className="font-bold text-slate-900">{fmtRp(it.realisasiRp)}</div>
                      <div className="text-[9px] text-amber-700">T: {fmtRp(it.rencanaRp)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
