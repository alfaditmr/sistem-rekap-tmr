import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Lock, CheckCircle2, AlertTriangle } from 'lucide-react';
import { safeString, formatRp, getLocalYMD } from '../../utils/formatters';
import { evaluateDayBankConnection } from '../../utils/bankConnectionStatus';

/**
 * Komponen Tab Kalender Status STSU
 * Menampilkan matriks hari dalam bulan dengan indikator kelengkapan STSU Utama, Lain-lain,
 * status koneksi mutasi Rekon Bank (Pink = belum lengkap, Hijau = lengkap), dan Status Tutup Buku
 */
export default function KalenderTab({
  activeTab,
  allReports = {},
  categories = [],
  reportDate,
  onSelectDay,
  closedMonths = {},
  isMonthClosed
}) {
  const [calendarMonth, setCalendarMonth] = useState(new Date());
  const [bankFilter, setBankFilter] = useState('all'); // 'all' | 'incomplete' | 'complete'

  const nextMonth = () =>
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1));
  const prevMonth = () =>
    setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1));

  const { blanks, days, monthBankSummary } = useMemo(() => {
    if (activeTab !== 'kalender') {
      return { blanks: [], days: [], monthBankSummary: { incompleteDays: 0, completeDays: 0 } };
    }
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const blanksArr = Array.from({ length: firstDayIndex }, (_, i) => i);

    let incompleteDays = 0;
    let completeDays = 0;

    const daysArr = Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dayData = allReports[dateStr] || {};
      const utamaItems = Array.isArray(dayData.utama?.activeItems) ? dayData.utama.activeItems : [];
      const hasUtama = utamaItems.length > 0;
      const utamaSequence = dayData.utama?.sequence || '';
      const utamaTotal =
        hasUtama && dayData.utama?.formData
          ? Object.values(dayData.utama.formData).reduce((sum, val) => sum + (Number(val) || 0), 0)
          : 0;

      const lainDocs = [];
      Object.keys(dayData).forEach((k) => {
        if (
          (k === 'lain' || k.startsWith('lain_')) &&
          Array.isArray(dayData[k].activeItems) &&
          dayData[k].activeItems.length > 0
        ) {
          lainDocs.push({
            key: k,
            sequence: dayData[k].sequence || '',
            total: dayData[k].formData
              ? Object.values(dayData[k].formData).reduce((sum, val) => sum + (Number(val) || 0), 0)
              : 0
          });
        }
      });

      const isDayLocked = typeof isMonthClosed === 'function' && isMonthClosed(dateStr);
      const bankStatus = isDayLocked ? null : evaluateDayBankConnection(dayData, categories);

      if (!isDayLocked && bankStatus) {
        if (bankStatus.overallStatus === 'incomplete') incompleteDays++;
        else if (bankStatus.overallStatus === 'complete') completeDays++;
      }

      return {
        day: d,
        dateStr,
        hasUtama,
        utamaSequence,
        utamaTotal,
        lainDocs,
        hasLain: lainDocs.length > 0,
        isDayLocked,
        bankStatus
      };
    });

    return {
      blanks: blanksArr,
      days: daysArr,
      monthBankSummary: { incompleteDays, completeDays }
    };
  }, [activeTab, calendarMonth, allReports, categories, isMonthClosed]);

  if (activeTab !== 'kalender') return null;

  const activeMonthKey = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}`;
  const isActiveMonthClosed = Boolean(closedMonths && closedMonths[activeMonthKey]);

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 mt-4">
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <div className="bg-gradient-to-r from-blue-600 to-blue-800 p-6 text-center text-white">
          <h2 className="text-2xl font-black mb-1 drop-shadow-sm">Kalender Status STSU</h2>
          <p className="text-blue-100 text-sm opacity-90">
            Pantau kelengkapan STSU Pendapatan, STSU Lain-lain, dan status koneksi mutasi Rekon Bank.
          </p>
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex justify-between items-center mb-4 bg-gray-50 p-2 rounded-xl border border-gray-100">
            <button
              onClick={prevMonth}
              className="p-2 bg-white rounded-lg shadow-sm border border-gray-200 hover:bg-gray-100 transition-colors"
            >
              <ChevronLeft size={20} className="text-gray-600" />
            </button>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-gray-800 uppercase tracking-wide">
                {calendarMonth.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
              </h3>
              {isActiveMonthClosed && (
                <span className="inline-flex items-center gap-1 text-[11px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 rounded-full shadow-2xs">
                  <Lock size={12} className="text-indigo-600" /> Tutup Buku
                </span>
              )}
            </div>
            <button
              onClick={nextMonth}
              className="p-2 bg-white rounded-lg shadow-sm border border-gray-200 hover:bg-gray-100 transition-colors"
            >
              <ChevronRight size={20} className="text-gray-600" />
            </button>
          </div>

          {/* LEGENDA & FILTER STATUS KONEKSI MUTASI REKON BANK */}
          {!isActiveMonthClosed ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5 px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-bold text-slate-600">Status Mutasi Bank (SU + SU/L):</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700">
                  <span className="w-3.5 h-3.5 rounded bg-rose-500 inline-block shadow-sm"></span>
                  Belum Terkoneksi / Ket. ({monthBankSummary.incompleteDays} hari)
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                  <span className="w-3.5 h-3.5 rounded bg-emerald-500 inline-block shadow-sm"></span>
                  Sudah Terkoneksi / Lengkap ({monthBankSummary.completeDays} hari)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setBankFilter('all')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors border ${
                    bankFilter === 'all'
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Semua
                </button>
                <button
                  type="button"
                  onClick={() => setBankFilter('incomplete')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors border flex items-center gap-1 ${
                    bankFilter === 'incomplete'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
                  }`}
                >
                  <AlertTriangle size={12} /> Belum ({monthBankSummary.incompleteDays})
                </button>
                <button
                  type="button"
                  onClick={() => setBankFilter('complete')}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors border flex items-center gap-1 ${
                    bankFilter === 'complete'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
                  }`}
                >
                  <CheckCircle2 size={12} /> Lengkap ({monthBankSummary.completeDays})
                </button>
              </div>
            </div>
          ) : (
            <div className="mb-5 px-3 py-2 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-800 font-semibold flex items-center gap-2">
              <Lock size={14} className="text-indigo-600 shrink-0" />
              <span>Bulan ini telah Tutup Buku — dikecualikan dari indikator pemeriksaan mutasi Rekon Bank.</span>
            </div>
          )}

          <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2 text-center">
            {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((day) => (
              <div
                key={day}
                className="text-[10px] sm:text-xs font-bold text-gray-400 uppercase tracking-wider"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {blanks.map((b) => (
              <div key={`blank-${b}`} className="h-28 sm:h-36 bg-gray-50/50 rounded-lg sm:rounded-xl"></div>
            ))}

            {days.map((d) => {
              const isToday = d.dateStr === getLocalYMD();
              const isActive = d.dateStr === reportDate;
              const isDayLocked = d.isDayLocked;
              const bStatus = d.bankStatus;

              const isIncomplete = !isDayLocked && bStatus?.overallStatus === 'incomplete';
              const isComplete = !isDayLocked && bStatus?.overallStatus === 'complete';

              const isDimmedByFilter =
                !isDayLocked &&
                ((bankFilter === 'incomplete' && !isIncomplete) ||
                  (bankFilter === 'complete' && !isComplete));

              const dayNumberClass = isIncomplete
                ? `bg-rose-500 text-white px-2.5 py-0.5 rounded-lg shadow-sm ${isToday ? 'ring-2 ring-blue-500' : ''}`
                : isComplete
                  ? `bg-emerald-500 text-white px-2.5 py-0.5 rounded-lg shadow-sm ${isToday ? 'ring-2 ring-blue-500' : ''}`
                  : isToday
                    ? 'text-blue-600 bg-blue-100 px-2 rounded-full'
                    : 'text-gray-700';

              const bankTooltip = isIncomplete
                ? `Masih ada ${bStatus.unconnectedCount} dari ${bStatus.totalCount} item (SU + SU/L) belum terkoneksi mutasi bank / keterangan manual`
                : isComplete
                  ? `Lengkap: ${bStatus.bankCount} Mutasi Bank, ${bStatus.manualCount} Keterangan Manual (SU + SU/L)`
                  : undefined;

              return (
                <button
                  key={d.day}
                  onClick={() => onSelectDay({ dateStr: d.dateStr })}
                  title={bankTooltip}
                  className={`relative h-28 sm:h-36 rounded-lg sm:rounded-xl flex flex-col justify-start items-center pt-1.5 sm:pt-2 border transition-all overflow-hidden ${
                    d.hasUtama || d.hasLain
                      ? 'bg-blue-50/30 hover:bg-blue-50 border-blue-200 shadow-sm'
                      : 'bg-white hover:bg-gray-50 border-gray-200'
                  } ${isActive ? 'ring-2 ring-blue-500 transform scale-105 z-10 bg-blue-50' : ''} ${
                    isDimmedByFilter ? 'opacity-35' : ''
                  }`}
                >
                  {isDayLocked ? (
                    <span className="absolute top-1.5 right-1.5 text-indigo-600/70" title="Periode Bulan Ini Telah Ditutup Buku (Terkunci)">
                      <Lock size={12} />
                    </span>
                  ) : isIncomplete ? (
                    <span
                      className="absolute top-1.5 right-1.5 bg-rose-100 text-rose-700 border border-rose-300 text-[9px] font-black px-1.5 py-0.5 rounded-full leading-none shadow-sm"
                      title={bankTooltip}
                    >
                      {bStatus.unconnectedCount}
                    </span>
                  ) : isComplete ? (
                    <span
                      className="absolute top-1.5 right-1.5 bg-emerald-100 text-emerald-700 border border-emerald-300 text-[9px] font-black px-1.5 py-0.5 rounded-full leading-none shadow-sm"
                      title={bankTooltip}
                    >
                      ✓
                    </span>
                  ) : null}
                  <span className={`text-sm sm:text-lg font-bold ${dayNumberClass}`}>
                    {d.day}
                  </span>

                  <div className="mt-1 w-full px-1 flex flex-col gap-1 items-center overflow-y-auto no-scrollbar pb-1">
                    {d.hasUtama && (
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectDay({ dateStr: d.dateStr, type: 'utama' });
                        }}
                        className="w-full bg-green-50 border border-green-200 rounded shadow-sm flex flex-col overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-green-400 transition-all"
                        title="Klik untuk membuka dokumen STSU Utama (SU)"
                      >
                        <div className="bg-green-500 text-white flex justify-between items-center px-1.5 py-0.5">
                          <span className="text-[9px] font-bold">SU</span>
                          {d.utamaSequence && d.utamaSequence !== '...' && (
                            <span className="text-[9px] font-bold">{safeString(d.utamaSequence)}</span>
                          )}
                        </div>
                        <div
                          className="text-[9px] sm:text-[10px] font-black text-green-800 text-right px-1.5 py-0.5 truncate"
                          title={`Rp ${formatRp(d.utamaTotal)}`}
                        >
                          Rp {formatRp(d.utamaTotal)}
                        </div>
                      </div>
                    )}

                    {d.lainDocs.map((lainDoc, index) => {
                      const docNum =
                        lainDoc.key === 'lain'
                          ? 1
                          : parseInt(lainDoc.key.split('_')[1], 10) || index + 1;
                      return (
                        <div
                          key={index}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDay({ dateStr: d.dateStr, type: 'lain', lainIndex: docNum });
                          }}
                          className="w-full bg-purple-50 border border-purple-200 rounded shadow-sm flex flex-col overflow-hidden shrink-0 cursor-pointer hover:ring-2 hover:ring-purple-400 transition-all"
                          title={`Klik untuk membuka Dokumen Lain-lain (SU/L) Ke-${docNum}`}
                        >
                          <div className="bg-purple-500 text-white flex justify-between items-center px-1.5 py-0.5">
                            <span className="text-[9px] font-bold">
                              SU/L {docNum > 1 ? `Ke-${docNum}` : ''}
                            </span>
                            {lainDoc.sequence && lainDoc.sequence !== '...' && (
                              <span className="text-[9px] font-bold">{safeString(lainDoc.sequence)}</span>
                            )}
                          </div>
                          <div
                            className="text-[9px] sm:text-[10px] font-black text-purple-800 text-right px-1.5 py-0.5 truncate"
                            title={`Rp ${formatRp(lainDoc.total)}`}
                          >
                            Rp {formatRp(lainDoc.total)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
