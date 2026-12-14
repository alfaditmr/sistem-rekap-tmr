import React, { useState, useMemo, useEffect } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  FileEdit,
  ArrowLeftRight,
  Minimize2,
  Maximize2,
  ChevronDown,
  ChevronRight,
  Lock,
  Landmark,
  Trash2,
  X,
  Database
} from 'lucide-react';
import { safeString, formatRp, formatTanggalTtd } from '../../utils/formatters';
import { evaluateDayBankConnection } from '../../utils/bankConnectionStatus';

/**
 * Panel melayang (Floating Sidebar) untuk memantau status koneksi Rekon Bank (SU + SU/L)
 * secara real-time pada tanggal laporan yang sedang dibuka.
 * - Default di posisi Kiri (dapat dipindah Kiri <-> Kanan atau di-minimize).
 * - Memisahkan tampilan SU (Hijau) & SU/L (Ungu) secara jelas.
 */
export default function FloatingBankStatusPanel({
  reportDate,
  dayData = {},
  categories = [],
  activeType = 'utama',
  activeLainIndex = 1,
  isMonthClosed = false,
  onNavigateToItem,
  onGoToRekonBank,
  onOpenManualNoteModal,
  onDeleteManualNote
}) {
  const [position, setPosition] = useState(() => {
    try {
      const saved = window.localStorage.getItem('tmr_bank_status_pos');
      return saved === 'right' ? 'right' : 'left';
    } catch {
      return 'left';
    }
  });

  const [isOpen, setIsOpen] = useState(() => {
    try {
      const saved = window.localStorage.getItem('tmr_bank_status_open');
      if (saved === 'true') return true;
      if (saved === 'false') return false;
      return typeof window !== 'undefined' ? window.innerWidth >= 1280 : true;
    } catch {
      return true;
    }
  });

  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'unconnected' | 'connected'
  // Default seluruh kategori SU tertutup (collapsed); baru ter-expand saat diklik
  const [expandedCats, setExpandedCats] = useState({});

  const togglePosition = () => {
    const next = position === 'left' ? 'right' : 'left';
    setPosition(next);
    try {
      window.localStorage.setItem('tmr_bank_status_pos', next);
    } catch {}
  };

  const toggleOpen = (val) => {
    const next = typeof val === 'boolean' ? val : !isOpen;
    setIsOpen(next);
    try {
      window.localStorage.setItem('tmr_bank_status_open', String(next));
    } catch {}
  };

  useEffect(() => {
    setExpandedCats({});
  }, [reportDate]);

  const daySummary = useMemo(
    () => evaluateDayBankConnection(dayData, categories),
    [dayData, categories]
  );

  const filterList = (items) => {
    if (statusFilter === 'unconnected') return items.filter((i) => i.status === 'unconnected');
    if (statusFilter === 'connected') return items.filter((i) => i.status !== 'unconnected');
    return items;
  };

  const filteredSuItems = useMemo(() => filterList(daySummary.suSummary.items), [daySummary.suSummary.items, statusFilter]);
  const filteredSulItems = useMemo(() => filterList(daySummary.sulSummary.items), [daySummary.sulSummary.items, statusFilter]);

  // Kelompokkan SU per grup (kategori + susulan) agar rapi & mendukung ket. grup
  const groupedSu = useMemo(() => {
    const map = {};
    const order = [];
    filteredSuItems.forEach((it) => {
      const key = it.groupKey;
      if (!map[key]) {
        map[key] = {
          groupKey: key,
          catId: it.catId,
          catName: it.catName,
          isSusulan: it.isSusulan,
          validDate: it.validDate,
          items: []
        };
        order.push(map[key]);
      }
      map[key].items.push(it);
    });
    return order;
  }, [filteredSuItems]);

  const dateDisplay = reportDate ? formatTanggalTtd(reportDate) : '-';
  const sideClass = position === 'left'
    ? 'left-3 bottom-24 xl:bottom-auto'
    : 'right-3 bottom-44 xl:bottom-auto';

  // Pill Ringkas saat panel di-minimize
  if (!isOpen) {
    const pillTone = isMonthClosed
      ? 'bg-indigo-700 hover:bg-indigo-800 border-indigo-200'
      : daySummary.unconnectedCount > 0
        ? 'bg-rose-600 hover:bg-rose-700 border-rose-200'
        : daySummary.hasItems
          ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-200'
          : 'bg-slate-700 hover:bg-slate-800 border-slate-300';

    return (
      <div className={`fixed ${sideClass} xl:top-[136px] z-40 no-print`}>
        <button
          type="button"
          onClick={() => toggleOpen(true)}
          className={`${pillTone} text-white px-3.5 py-2.5 rounded-2xl shadow-xl border-2 flex items-center gap-2 text-xs font-extrabold transition-all hover:scale-105`}
          title="Buka Panel Status Koneksi Rekon Bank (SU + SU/L)"
        >
          <Database size={15} />
          {isMonthClosed ? (
            <span>Status Bank (Tutup Buku)</span>
          ) : daySummary.unconnectedCount > 0 ? (
            <span>{daySummary.unconnectedCount} Belum Rekon Bank</span>
          ) : daySummary.hasItems ? (
            <span>Semua Rekon OK ({daySummary.confirmedCount})</span>
          ) : (
            <span>Status Rekon Bank</span>
          )}
          <Maximize2 size={13} className="opacity-85 ml-0.5" />
        </button>
      </div>
    );
  }

  const renderStatusPill = (entry) => {
    if (entry.status === 'bank') {
      const dateStr = entry.bankDates?.[0] ? formatTanggalTtd(entry.bankDates[0].split(' ')[0]) : '';
      return (
        <span
          className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md shrink-0"
          title={dateStr ? `Terkoneksi mutasi bank (${dateStr})` : 'Terkoneksi mutasi bank'}
        >
          <Landmark size={10} className="shrink-0" />
          <span>Mutasi Bank</span>
        </span>
      );
    }
    if (entry.status === 'manual') {
      return (
        <span
          className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-md shrink-0"
          title={`Keterangan Manual: ${entry.manualReconNote}`}
        >
          <FileEdit size={10} className="shrink-0" />
          <span>Ket. Manual</span>
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-300 px-1.5 py-0.5 rounded-md shrink-0"
        title="Belum terpasang mutasi Rekon Bank & belum diberi keterangan"
      >
        <AlertTriangle size={10} className="shrink-0" />
        <span>Belum Bank</span>
      </span>
    );
  };

  return (
    <aside
      className={`fixed ${sideClass} xl:top-[132px] z-40 w-[290px] sm:w-[300px] xl:w-[244px] 2xl:w-[282px] max-h-[calc(100vh-225px)] bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden no-print animate-in fade-in duration-150`}
      aria-label="Panel Status Koneksi Rekon Bank"
    >
      {/* HEADER PANEL */}
      <div className="bg-gradient-to-r from-slate-800 to-slate-900 text-white px-3 py-2.5 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-black tracking-wide truncate">
            <Database size={13} className="text-emerald-400 shrink-0" />
            <span className="truncate">Cek Rekon Bank</span>
          </div>
          <div className="text-[10px] text-slate-300 font-medium truncate">
            Tgl: {dateDisplay}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={togglePosition}
            className="px-1.5 py-1 rounded-lg bg-slate-700/80 hover:bg-slate-600 text-[10px] font-bold text-slate-100 flex items-center gap-1 transition-colors"
            title={position === 'left' ? 'Pindahkan panel ke sebelah Kanan' : 'Pindahkan panel ke sebelah Kiri'}
          >
            <ArrowLeftRight size={11} />
            <span className="hidden 2xl:inline">{position === 'left' ? 'Kanan' : 'Kiri'}</span>
          </button>
          <button
            type="button"
            onClick={() => toggleOpen(false)}
            className="p-1 rounded-lg bg-slate-700/80 hover:bg-slate-600 text-slate-200 transition-colors"
            title="Perkecil Panel"
          >
            <Minimize2 size={12} />
          </button>
        </div>
      </div>

      {/* BANNER STATUS TANGGAL KALENDER */}
      <div className="px-2.5 py-2 border-b border-gray-100 bg-gray-50/80 shrink-0 space-y-2">
        {isMonthClosed ? (
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-lg px-2 py-1.5">
            <Lock size={12} className="shrink-0 text-indigo-600" />
            <span>Tutup Buku (Dikecualikan)</span>
          </div>
        ) : !daySummary.hasItems ? (
          <div className="text-[11px] font-semibold text-gray-500 bg-white border border-gray-200 rounded-lg px-2 py-1.5 text-center">
            Belum ada input nominal &gt; Rp 0
          </div>
        ) : daySummary.unconnectedCount > 0 ? (
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-extrabold text-rose-800 bg-rose-50 border border-rose-300 rounded-lg px-2 py-1.5">
            <span className="flex items-center gap-1 truncate">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0"></span>
              Kalender Pink ({daySummary.unconnectedCount} Belum)
            </span>
            {onGoToRekonBank && (
              <button
                type="button"
                onClick={() => onGoToRekonBank(reportDate)}
                className="text-[10px] font-bold bg-white hover:bg-rose-100 text-rose-700 border border-rose-300 px-1.5 py-0.5 rounded shrink-0"
                title={`Buka Detail Mutasi Rekon Bank tanggal ${dateDisplay}`}
              >
                Cek Bank
              </button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-lg px-2 py-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0"></span>
            <span className="truncate">Kalender Hijau (Lengkap {daySummary.confirmedCount}/{daySummary.totalCount})</span>
          </div>
        )}

        {/* FILTER CEPAT 3 STATUS */}
        {daySummary.hasItems && (
          <div className="grid grid-cols-3 gap-1 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className={`py-1 px-1 rounded-md border text-center transition-colors ${
                statusFilter === 'all'
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
              }`}
            >
              Semua ({daySummary.totalCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('unconnected')}
              className={`py-1 px-1 rounded-md border text-center transition-colors ${
                statusFilter === 'unconnected'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-white text-rose-700 border-rose-200 hover:bg-rose-50'
              }`}
            >
              Belum ({daySummary.unconnectedCount})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('connected')}
              className={`py-1 px-1 rounded-md border text-center transition-colors ${
                statusFilter === 'connected'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-emerald-700 border-emerald-200 hover:bg-emerald-50'
              }`}
            >
              OK ({daySummary.confirmedCount})
            </button>
          </div>
        )}
      </div>

      {/* DAFTAR GABUNGAN SU (HIJAU) & SU/L (UNGU) */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3 text-xs">
        {!daySummary.hasItems ? (
          <div className="text-center py-6 text-gray-400 text-[11px] italic">
            Tambahkan atau tarik data transaksi untuk melihat status koneksi Rekon Bank.
          </div>
        ) : filteredSuItems.length === 0 && filteredSulItems.length === 0 ? (
          <div className="text-center py-6 text-gray-500 text-[11px] font-medium">
            Tidak ada item pada filter ini.
          </div>
        ) : (
          <>
            {/* ==================== BAGIAN 1: SU (STSU PENDAPATAN) ==================== */}
            {daySummary.suSummary.totalCount > 0 && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/30 overflow-hidden">
                <div
                  className={`px-2.5 py-1.5 flex items-center justify-between gap-1 border-b border-emerald-200 ${
                    activeType === 'utama' ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${activeType === 'utama' ? 'bg-white text-emerald-700' : 'bg-emerald-600 text-white'}`}>
                      SU
                    </span>
                    <span className="font-bold text-[11px] truncate">
                      Pendapatan {dayData.utama?.sequence ? `#${dayData.utama.sequence}` : ''}
                    </span>
                  </div>
                  <span className="text-[10px] font-extrabold shrink-0">
                    {daySummary.suSummary.unconnectedCount > 0
                      ? `${daySummary.suSummary.unconnectedCount} belum`
                      : '✓ OK'}
                  </span>
                </div>

                {groupedSu.length === 0 ? (
                  <div className="p-2 text-[10px] text-gray-500 italic text-center">
                    Semua item SU berstatus sesuai filter lain.
                  </div>
                ) : (
                  <div className="divide-y divide-emerald-100 bg-white">
                    {groupedSu.map((grp) => {
                      const isExpanded = !!expandedCats[grp.groupKey];
                      const grpUnconnected = grp.items.filter((x) => x.status === 'unconnected').length;
                      const grpNonBank = grp.items.filter((x) => !x.hasBank).length;

                      return (
                        <div key={grp.groupKey} className="p-2">
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCats((prev) => ({ ...prev, [grp.groupKey]: !prev[grp.groupKey] }))
                              }
                              className="flex items-center gap-1 text-left font-bold text-[11px] text-gray-800 min-w-0 hover:text-emerald-700"
                              title={safeString(grp.catName)}
                            >
                              {isExpanded ? <ChevronDown size={12} className="shrink-0" /> : <ChevronRight size={12} className="shrink-0" />}
                              <span className="truncate capitalize">{safeString(grp.catName)}</span>
                              {grp.isSusulan && (
                                <span className="text-[9px] bg-amber-100 text-amber-800 px-1 rounded shrink-0">
                                  Susulan
                                </span>
                              )}
                            </button>
                            <div className="flex items-center gap-1 shrink-0">
                              {grpUnconnected > 0 ? (
                                <span className="text-[9px] font-black bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded-full">
                                  {grpUnconnected}
                                </span>
                              ) : (
                                <CheckCircle2 size={12} className="text-emerald-600" />
                              )}
                            </div>
                          </div>

                          {!isMonthClosed && grpNonBank > 1 && grpUnconnected > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenManualNoteModal({
                                  entry: grp.items[0],
                                  defaultApplyGroup: true
                                })
                              }
                              className="mt-1 w-full text-[10px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded px-1.5 py-0.5 text-center transition-colors"
                            >
                              + Ket. Manual 1 Kategori ({grpNonBank} item)
                            </button>
                          )}

                          {isExpanded && (
                            <div className="mt-1.5 space-y-1.5 pl-1">
                              {grp.items.map((entry) => (
                                <div
                                  key={entry.id}
                                  className={`p-1.5 rounded-lg border text-[11px] transition-colors ${
                                    entry.status === 'unconnected'
                                      ? 'bg-rose-50/60 border-rose-200'
                                      : entry.status === 'manual'
                                        ? 'bg-blue-50/50 border-blue-200'
                                        : 'bg-emerald-50/40 border-emerald-200/70'
                                  }`}
                                >
                                  <div
                                    onClick={() => onNavigateToItem && onNavigateToItem(entry)}
                                    className="cursor-pointer group"
                                    title="Klik untuk menuju baris item ini"
                                  >
                                    <div className="flex items-start justify-between gap-1">
                                      <span className="font-semibold text-gray-800 group-hover:text-blue-700 leading-tight break-words">
                                        {safeString(entry.itemName)}
                                      </span>
                                      {renderStatusPill(entry)}
                                    </div>
                                    {entry.itemNote && (
                                      <div className="text-[10px] text-gray-500 italic truncate mt-0.5">
                                        {safeString(entry.itemNote)}
                                      </div>
                                    )}
                                    <div className="text-[10px] font-mono font-bold text-gray-700 mt-0.5">
                                      Rp {formatRp(entry.nominal)}
                                    </div>
                                  </div>

                                  {entry.status === 'manual' && entry.manualReconNote && (
                                    <div className="mt-1 pt-1 border-t border-blue-100 flex items-start justify-between gap-1 text-[10px] text-blue-800">
                                      <span className="italic break-words leading-snug">
                                        &ldquo;{safeString(entry.manualReconNote)}&rdquo;
                                      </span>
                                      {!isMonthClosed && (
                                        <div className="flex items-center gap-0.5 shrink-0">
                                          <button
                                            type="button"
                                            onClick={() => onOpenManualNoteModal({ entry, defaultApplyGroup: false })}
                                            className="p-0.5 text-blue-600 hover:bg-blue-100 rounded"
                                            title="Ubah Keterangan Manual"
                                          >
                                            <FileEdit size={11} />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => onDeleteManualNote(entry)}
                                            className="p-0.5 text-rose-500 hover:bg-rose-100 rounded"
                                            title="Hapus Keterangan Manual"
                                          >
                                            <Trash2 size={11} />
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {entry.status === 'unconnected' && !isMonthClosed && (
                                    <div className="mt-1 pt-1 border-t border-rose-200/70 flex justify-end">
                                      <button
                                        type="button"
                                        onClick={() => onOpenManualNoteModal({ entry, defaultApplyGroup: false })}
                                        className="text-[10px] font-bold text-blue-700 hover:text-white hover:bg-blue-600 bg-white border border-blue-300 px-1.5 py-0.5 rounded transition-colors"
                                      >
                                        + Keterangan Manual
                                      </button>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== BAGIAN 2: SU/L (STSU LAIN-LAIN) ==================== */}
            {daySummary.sulSummary.totalCount > 0 && (
              <div className="rounded-xl border border-purple-200 bg-purple-50/30 overflow-hidden">
                <div
                  className={`px-2.5 py-1.5 flex items-center justify-between gap-1 border-b border-purple-200 ${
                    activeType === 'lain' ? 'bg-purple-600 text-white' : 'bg-purple-100 text-purple-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`text-[10px] font-black px-1.5 py-0.5 rounded ${activeType === 'lain' ? 'bg-white text-purple-700' : 'bg-purple-600 text-white'}`}>
                      SU/L
                    </span>
                    <span className="font-bold text-[11px] truncate">STSU Lain-lain</span>
                  </div>
                  <span className="text-[10px] font-extrabold shrink-0">
                    {daySummary.sulSummary.unconnectedCount > 0
                      ? `${daySummary.sulSummary.unconnectedCount} belum`
                      : '✓ OK'}
                  </span>
                </div>

                {filteredSulItems.length === 0 ? (
                  <div className="p-2 text-[10px] text-gray-500 italic text-center">
                    Semua item SU/L berstatus sesuai filter lain.
                  </div>
                ) : (
                  <div className="p-2 space-y-1.5 bg-white">
                    {filteredSulItems.map((entry) => {
                      const isCurrentDoc = activeType === 'lain' && activeLainIndex === entry.lainIndex;
                      return (
                        <div
                          key={entry.id}
                          className={`p-1.5 rounded-lg border text-[11px] transition-colors ${
                            entry.status === 'unconnected'
                              ? 'bg-rose-50/60 border-rose-200'
                              : entry.status === 'manual'
                                ? 'bg-blue-50/50 border-blue-200'
                                : 'bg-emerald-50/40 border-emerald-200/70'
                          } ${isCurrentDoc ? 'ring-1 ring-purple-300' : ''}`}
                        >
                          <div
                            onClick={() => onNavigateToItem && onNavigateToItem(entry)}
                            className="cursor-pointer group"
                            title={`Klik untuk membuka Dokumen Ke-${entry.lainIndex}`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-0.5">
                              <span className="text-[9px] font-black bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded">
                                {entry.docLabel}{entry.sequence ? ` #${entry.sequence}` : ''}
                              </span>
                              {renderStatusPill(entry)}
                            </div>
                            <div className="font-bold text-gray-800 group-hover:text-purple-700 leading-tight capitalize break-words">
                              {safeString(entry.catName)}
                              {entry.itemName && entry.itemName !== 'Nominal Pemasukan' ? ` — ${safeString(entry.itemName)}` : ''}
                            </div>
                            {entry.itemNote && (
                              <div className="text-[10px] text-purple-700 italic truncate mt-0.5">
                                {safeString(entry.itemNote)}
                              </div>
                            )}
                            <div className="text-[10px] font-mono font-bold text-gray-700 mt-0.5">
                              Rp {formatRp(entry.nominal)}
                            </div>
                          </div>

                          {entry.status === 'manual' && entry.manualReconNote && (
                            <div className="mt-1 pt-1 border-t border-blue-100 flex items-start justify-between gap-1 text-[10px] text-blue-800">
                              <span className="italic break-words leading-snug">
                                &ldquo;{safeString(entry.manualReconNote)}&rdquo;
                              </span>
                              {!isMonthClosed && (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => onOpenManualNoteModal({ entry, defaultApplyGroup: false })}
                                    className="p-0.5 text-blue-600 hover:bg-blue-100 rounded"
                                    title="Ubah Keterangan Manual"
                                  >
                                    <FileEdit size={11} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteManualNote(entry)}
                                    className="p-0.5 text-rose-500 hover:bg-rose-100 rounded"
                                    title="Hapus Keterangan Manual"
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </div>
                              )}
                            </div>
                          )}

                          {entry.status === 'unconnected' && !isMonthClosed && (
                            <div className="mt-1 pt-1 border-t border-rose-200/70 flex justify-end">
                              <button
                                type="button"
                                onClick={() => onOpenManualNoteModal({ entry, defaultApplyGroup: false })}
                                className="text-[10px] font-bold text-blue-700 hover:text-white hover:bg-blue-600 bg-white border border-blue-300 px-1.5 py-0.5 rounded transition-colors"
                              >
                                + Keterangan Manual
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}

/**
 * Modal Input Keterangan Manual Rekon Bank (Wajib diisi teks oleh user, tanpa preset cepat).
 */
export function ManualReconNoteModal({
  modalState,
  onClose,
  onSave,
  onDelete,
  categories = [],
  dayData = {}
}) {
  const [noteText, setNoteText] = useState('');
  const [applyToGroup, setApplyToGroup] = useState(false);

  const entry = modalState?.entry || null;

  useEffect(() => {
    if (modalState?.isOpen && entry) {
      setNoteText(entry.manualReconNote || '');
      setApplyToGroup(Boolean(modalState.defaultApplyGroup));
    }
  }, [modalState?.isOpen, entry?.id, modalState?.defaultApplyGroup]);

  const groupEligibleCount = useMemo(() => {
    if (!entry || entry.docType !== 'utama') return 0;
    const summary = evaluateDayBankConnection(dayData, categories);
    return summary.suSummary.items.filter(
      (i) => i.docKey === entry.docKey && i.groupKey === entry.groupKey && !i.hasBank
    ).length;
  }, [entry, dayData, categories]);

  if (!modalState?.isOpen || !entry) return null;

  const trimmed = noteText.trim();
  const hasExisting = Boolean(entry.manualReconNote && entry.manualReconNote.trim());

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!trimmed) return;
    onSave({
      entry,
      noteText: trimmed,
      applyToGroup: applyToGroup && groupEligibleCount > 1
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 max-w-md w-full overflow-hidden animate-in fade-in zoom-in duration-150">
        <div className="px-5 py-3.5 bg-slate-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileEdit size={16} className="text-blue-400" />
            <h3 className="font-bold text-sm">Keterangan Sumber Non-Mutasi Rekon Bank</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-1 rounded-lg"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                  entry.docType === 'utama'
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                    : 'bg-purple-100 text-purple-800 border border-purple-200'
                }`}
              >
                {entry.docLabel}{entry.sequence ? ` #${entry.sequence}` : ''}
              </span>
              <span className="font-mono font-extrabold text-gray-800">
                Rp {formatRp(entry.nominal)}
              </span>
            </div>
            <div className="font-bold text-gray-800 capitalize pt-1">
              {safeString(entry.catName)}
              {entry.itemName && entry.itemName !== 'Nominal Pemasukan' ? ` — ${safeString(entry.itemName)}` : ''}
            </div>
            {entry.itemNote && (
              <div className="text-[11px] text-purple-700 italic">
                Catatan STSU: {safeString(entry.itemNote)}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Keterangan Manual <span className="text-rose-600">*</span>
            </label>
            <textarea
              autoFocus
              rows={3}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              className="w-full border border-gray-300 rounded-xl p-2.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none"
              placeholder="Contoh: Masuk ke rekening Rekas / Berasal dari rekening ABC / Setoran tunai bendahara"
            />
            <p className="text-[11px] text-gray-500 mt-1">
              Keterangan wajib diisi untuk mengubah status menjadi Terkonfirmasi Manual. Tidak ikut tercetak pada format STSU resmi.
            </p>
          </div>

          {entry.docType === 'utama' && groupEligibleCount > 1 && (
            <label className="flex items-start gap-2 text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-xl p-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={applyToGroup}
                onChange={(e) => setApplyToGroup(e.target.checked)}
                className="mt-0.5 accent-blue-600"
              />
              <span>
                Terapkan keterangan yang sama untuk seluruh <strong>{groupEligibleCount} item</strong> non-bank pada kategori{' '}
                <strong className="capitalize">{safeString(entry.catName)}</strong>
              </span>
            </label>
          )}

          <div className="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
            {hasExisting ? (
              <button
                type="button"
                onClick={() => onDelete(entry)}
                className="px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-1 transition-colors"
              >
                <Trash2 size={13} /> Hapus Keterangan
              </button>
            ) : (
              <div></div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-bold text-gray-600 hover:bg-gray-100 rounded-xl border border-gray-200"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={!trimmed}
                className="px-4 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed rounded-xl shadow-sm transition-colors"
              >
                Simpan Status
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
