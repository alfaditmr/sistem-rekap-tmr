import React, { useState, useEffect, useMemo } from 'react';
import { FileText, Printer, RefreshCw, Download, FileSpreadsheet, UserCheck, Edit, RotateCcw, Lock, X } from 'lucide-react';
import DraggableElement from './DraggableElement';
import FormatPemasaranReport from './FormatPemasaranReport';
import FormatDinasStsuReport from './FormatDinasStsuReport';
import FormatRekonChannelReport from './FormatRekonChannelReport';
import {
  safeString,
  terbilang,
  formatRp,
  getDayName,
  formatTanggalCetak,
  formatTanggalTtd,
  getActiveItemKey
} from '../../utils/formatters';
import { resolveEffectiveSignatures, DEFAULT_SIGNATURES } from '../../utils/signatureResolver';

/**
 * Komponen Tab Print & Download Laporan STSU
 * Mendukung mode cetak:
 * 1. Format Baru Pemasaran (STSU Dasar Hasil Retribusi - identik dokumen Word format-new-pemasaran)
 * 2. Format Standar STSU Gabungan (DRAFT SU / SU/L)
 * 3. Mode Cetak NCR Dot Matrix A5 Kertas Rangkap 3 (dengan Draggable Element)
 */
export default function PrintPreviewTab({
  activeTab,
  printMode,
  setPrintMode,
  selectedNcrGroup,
  setSelectedNcrGroup,
  activeType,
  activeGroups = [],
  setActiveTab,
  handleDownloadPDF,
  pdfLoading,
  handlePrint,
  reportDate,
  computedStsuNo,
  subtotals = {},
  grandTotal = 0,
  currentReport = {},
  signatures = {},
  categories = [],
  allReports = {},
  activeLainIndex = 1,
  handleSequenceChange,
  handleSignatureDateChange,
  handleSignatureOverrideChange,
  isMonthClosed = false
}) {
  const [reportFormat, setReportFormat] = useState(() => (printMode === 'ncr' ? 'ncr' : 'pemasaran'));
  const [showTtdEditor, setShowTtdEditor] = useState(false);

  const effectiveTargetDate = currentReport.signatureDate || reportDate || '';

  const effectiveSignatures = useMemo(
    () =>
      resolveEffectiveSignatures({
        signatures,
        targetDate: effectiveTargetDate,
        docOverride: currentReport.signatureOverride || null
      }),
    [signatures, effectiveTargetDate, currentReport.signatureOverride]
  );

  const [overrideDraft, setOverrideDraft] = useState({
    useLeft: false,
    leftRole: '',
    leftName: '',
    leftNip: '',
    leftNote: '',
    useRight: false,
    rightRole: '',
    rightName: '',
    rightNip: '',
    rightNote: ''
  });

  // Tutup panel editor saat ganti tanggal / jenis dokumen
  useEffect(() => {
    setShowTtdEditor(false);
  }, [reportDate, activeType, activeLainIndex]);

  const openTtdEditor = () => {
    if (isMonthClosed) return;
    const ovr = currentReport.signatureOverride || {};
    const hasLeft = Boolean(ovr.left && (ovr.left.role || ovr.left.name || ovr.left.nip));
    const hasRight = Boolean(ovr.right && (ovr.right.role || ovr.right.name || ovr.right.nip));
    const baseLeftRole = signatures?.leftRole || DEFAULT_SIGNATURES.leftRole;
    const baseRightRole = signatures?.rightRole || DEFAULT_SIGNATURES.rightRole;
    setOverrideDraft({
      useLeft: hasLeft,
      leftRole: hasLeft ? (ovr.left.role || '') : (/^plh\.?\s/i.test(baseLeftRole) ? baseLeftRole : `Plh. ${baseLeftRole}`),
      leftName: hasLeft ? (ovr.left.name || '') : '',
      leftNip: hasLeft ? (ovr.left.nip || '') : '',
      leftNote: hasLeft ? (ovr.left.note || '') : '',
      useRight: hasRight,
      rightRole: hasRight ? (ovr.right.role || '') : (/^plh\.?\s/i.test(baseRightRole) ? baseRightRole : `Plh. ${baseRightRole}`),
      rightName: hasRight ? (ovr.right.name || '') : '',
      rightNip: hasRight ? (ovr.right.nip || '') : '',
      rightNote: hasRight ? (ovr.right.note || '') : ''
    });
    setShowTtdEditor(true);
  };

  const handleSaveDocOverride = (e) => {
    e.preventDefault();
    if (isMonthClosed || !handleSignatureOverrideChange) return;
    const payload = {};
    if (overrideDraft.useLeft && (overrideDraft.leftRole.trim() || overrideDraft.leftName.trim() || overrideDraft.leftNip.trim())) {
      payload.left = {
        role: overrideDraft.leftRole.trim(),
        name: overrideDraft.leftName.trim(),
        nip: overrideDraft.leftNip.trim(),
        note: overrideDraft.leftNote.trim()
      };
    }
    if (overrideDraft.useRight && (overrideDraft.rightRole.trim() || overrideDraft.rightName.trim() || overrideDraft.rightNip.trim())) {
      payload.right = {
        role: overrideDraft.rightRole.trim(),
        name: overrideDraft.rightName.trim(),
        nip: overrideDraft.rightNip.trim(),
        note: overrideDraft.rightNote.trim()
      };
    }
    handleSignatureOverrideChange(Object.keys(payload).length > 0 ? payload : null);
    setShowTtdEditor(false);
  };

  const handleResetDocOverride = () => {
    if (isMonthClosed || !handleSignatureOverrideChange) return;
    handleSignatureOverrideChange(null);
    setShowTtdEditor(false);
  };

  // Sinkronisasi reportFormat saat printMode berubah dari luar
  useEffect(() => {
    if (printMode === 'ncr') {
      setReportFormat('ncr');
      if (!selectedNcrGroup && activeGroups.length > 0) {
        setSelectedNcrGroup(activeGroups[0]);
      }
    }
  }, [printMode, activeGroups, selectedNcrGroup, setSelectedNcrGroup]);

  if (activeTab !== 'print') return null;

  return (
    <div className={`print-preview-wrapper ${reportFormat === 'rekon_channel' ? 'max-w-6xl' : 'max-w-4xl'} mx-auto px-2 sm:px-4 py-6 print:max-w-none print:p-0 print:m-0 print:w-full`}>
      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 mb-6 flex flex-col md:flex-row justify-between items-center gap-4 no-print">
        <div>
          <h2 className="font-bold text-gray-800 text-lg flex items-center gap-2">
            {printMode === 'pdf' ? (
              reportFormat === 'pemasaran' ? (
                <>
                  <FileSpreadsheet size={20} className="text-blue-600" />
                  Format Baru Pemasaran (STSU Retribusi)
                </>
              ) : reportFormat === 'dinas' ? (
                <>
                  <FileText size={20} className="text-amber-600" />
                  Format Dinas STSU (Per Kategori)
                </>
              ) : reportFormat === 'rekon_channel' ? (
                <>
                  <FileSpreadsheet size={20} className="text-purple-600" />
                  Format STSU & Bukti Rekon Per Channel (2 Lembar)
                </>
              ) : (
                <>
                  <FileText size={20} className={activeType === 'utama' ? 'text-green-600' : 'text-purple-600'} />
                  Format Standar STSU Gabungan
                </>
              )
            ) : (
              <>
                <Printer size={20} className="text-purple-600" />
                Mode Cetak NCR: {safeString(selectedNcrGroup?.name || 'Pilih Kategori')}
              </>
            )}
          </h2>
        </div>
        <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
          {printMode === 'pdf' ? (
            <>
              <button
                onClick={() => setActiveTab('input')}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium flex-1 sm:flex-none hover:bg-gray-200 transition-colors text-sm"
              >
                Kembali Edit
              </button>
              <button
                onClick={() =>
                  handleDownloadPDF(
                    reportFormat === 'pemasaran'
                      ? `Laporan_STSU_Hasil_Retribusi_Pemasaran_${reportDate}.pdf`
                      : reportFormat === 'dinas'
                      ? `STSU_Format_Dinas_${reportDate}.pdf`
                      : reportFormat === 'rekon_channel'
                      ? `STSU_Bukti_Rekon_Channel_${reportDate}.pdf`
                      : undefined
                  )
                }
                disabled={pdfLoading}
                className={`px-4 py-2 text-white rounded-lg font-bold flex items-center justify-center gap-2 flex-1 sm:flex-none shadow-md text-sm ${
                  reportFormat === 'pemasaran'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : activeType === 'utama'
                    ? 'bg-green-600 hover:bg-green-700'
                    : 'bg-purple-600 hover:bg-purple-700'
                } disabled:opacity-50 transition-colors`}
              >
                {pdfLoading ? <RefreshCw size={18} className="animate-spin" /> : <Download size={18} />}
                {pdfLoading ? 'Memproses...' : 'Unduh PDF'}
              </button>
              <button
                onClick={handlePrint}
                className="px-4 py-2 bg-gray-800 hover:bg-gray-900 text-white rounded-lg font-bold flex items-center justify-center gap-2 flex-1 sm:flex-none shadow-md transition-colors text-sm"
              >
                <Printer size={18} /> Cetak Printer
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => setActiveTab('input')}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg font-medium flex-1 sm:flex-none hover:bg-gray-200 transition-colors text-sm"
              >
                Kembali Edit
              </button>
              <button
                onClick={handlePrint}
                className="px-6 py-2 bg-purple-700 hover:bg-purple-900 text-white rounded-lg font-bold flex items-center justify-center gap-2 flex-1 sm:flex-none shadow-md transition-colors text-sm"
              >
                <Printer size={18} /> Print Kertas NCR
              </button>
            </>
          )}
        </div>
      </div>

      {/* BARISAN PILIHAN FORMAT LAPORAN (TERMASUK CETAK NCR RANGKAP 3) */}
      <div className="space-y-3 mb-6 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-gray-500 uppercase tracking-wider mr-1">
            Pilihan Format Laporan:
          </span>
          <div className="inline-flex flex-wrap rounded-xl border border-gray-200 bg-white p-1 shadow-xs gap-1">
            <button
              type="button"
              onClick={() => {
                setReportFormat('pemasaran');
                setPrintMode('pdf');
                setSelectedNcrGroup(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                printMode === 'pdf' && reportFormat === 'pemasaran'
                  ? 'bg-blue-600 text-white shadow-xs scale-102'
                  : 'text-gray-600 hover:text-blue-600 hover:bg-blue-50'
              }`}
            >
              <FileSpreadsheet size={15} /> Format Baru Pemasaran (Hasil Retribusi)
            </button>
            <button
              type="button"
              onClick={() => {
                setReportFormat('standar');
                setPrintMode('pdf');
                setSelectedNcrGroup(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                printMode === 'pdf' && reportFormat === 'standar'
                  ? 'bg-green-600 text-white shadow-xs scale-102'
                  : 'text-gray-600 hover:text-green-600 hover:bg-green-50'
              }`}
            >
              <FileText size={15} /> Format Standar STSU (DRAFT)
            </button>
            <button
              type="button"
              onClick={() => {
                setReportFormat('dinas');
                setPrintMode('pdf');
                setSelectedNcrGroup(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                printMode === 'pdf' && reportFormat === 'dinas'
                  ? 'bg-amber-600 text-white shadow-xs scale-102'
                  : 'text-gray-600 hover:text-amber-600 hover:bg-amber-50'
              }`}
            >
              <FileText size={15} /> Format Dinas STSU (Per Kategori)
            </button>
            <button
              type="button"
              onClick={() => {
                setReportFormat('rekon_channel');
                setPrintMode('pdf');
                setSelectedNcrGroup(null);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                printMode === 'pdf' && reportFormat === 'rekon_channel'
                  ? 'bg-purple-600 text-white shadow-xs scale-102'
                  : 'text-gray-600 hover:text-purple-600 hover:bg-purple-50'
              }`}
            >
              <FileSpreadsheet size={15} /> Format STSU & Rekon Channel (2 Lembar)
            </button>
            <button
              type="button"
              onClick={() => {
                setReportFormat('ncr');
                setPrintMode('ncr');
                if (!selectedNcrGroup && activeGroups.length > 0) {
                  setSelectedNcrGroup(activeGroups[0]);
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-black flex items-center gap-1.5 transition-all ${
                printMode === 'ncr' || reportFormat === 'ncr'
                  ? 'bg-purple-700 text-white shadow-xs scale-102'
                  : 'text-gray-600 hover:text-purple-700 hover:bg-purple-50'
              }`}
            >
              <Printer size={15} /> Cetak NCR Kertas Rangkap 3
            </button>
          </div>
        </div>

        {/* BAR STATUS PENANDATANGAN AKTIF & AKSES CEPAT PLH. */}
        <div
          className={`rounded-xl border px-3.5 py-2.5 shadow-2xs transition-all ${
            effectiveSignatures._meta?.hasPlh
              ? 'bg-amber-50/90 border-amber-300'
              : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
              <span className="font-black text-slate-700 flex items-center gap-1.5">
                <UserCheck size={14} className={effectiveSignatures._meta?.hasPlh ? 'text-amber-600' : 'text-emerald-600'} />
                Penandatangan ({effectiveTargetDate ? formatTanggalTtd(effectiveTargetDate) : '-'}):
              </span>
              <span className="inline-flex items-center gap-1 text-slate-700">
                <span className="text-[10px] font-bold uppercase text-slate-400">Kiri:</span>
                <span className="font-bold text-slate-900">{safeString(effectiveSignatures.leftName)}</span>
                <span className="text-[10px] text-slate-500">(NIP {safeString(effectiveSignatures.leftNip)})</span>
                {effectiveSignatures._meta?.leftSource === 'override' ? (
                  <span className="text-[10px] font-black bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded-full">Plh. Dokumen Ini</span>
                ) : effectiveSignatures._meta?.leftSource === 'schedule' ? (
                  <span className="text-[10px] font-black bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded-full">Plh. Jadwal</span>
                ) : (
                  <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full">Definitif</span>
                )}
              </span>
              <span className="inline-flex items-center gap-1 text-slate-700">
                <span className="text-[10px] font-bold uppercase text-slate-400">Kanan:</span>
                <span className="font-bold text-slate-900">{safeString(effectiveSignatures.rightName)}</span>
                <span className="text-[10px] text-slate-500">(NIP {safeString(effectiveSignatures.rightNip)})</span>
                {effectiveSignatures._meta?.rightSource === 'override' ? (
                  <span className="text-[10px] font-black bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded-full">Plh. Dokumen Ini</span>
                ) : effectiveSignatures._meta?.rightSource === 'schedule' ? (
                  <span className="text-[10px] font-black bg-amber-200 text-amber-900 px-1.5 py-0.5 rounded-full">Plh. Jadwal</span>
                ) : (
                  <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded-full">Definitif</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {currentReport.signatureOverride && !isMonthClosed && (
                <button
                  type="button"
                  onClick={handleResetDocOverride}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-gray-300 bg-white text-gray-600 hover:bg-gray-100 flex items-center gap-1"
                  title="Kembalikan penandatangan ke Master Definitif / Jadwal Plh."
                >
                  <RotateCcw size={11} /> Reset
                </button>
              )}
              {isMonthClosed ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 bg-indigo-100 px-2.5 py-1 rounded-lg">
                  <Lock size={11} /> Tutup Buku
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => (showTtdEditor ? setShowTtdEditor(false) : openTtdEditor())}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-amber-300 bg-white text-amber-800 hover:bg-amber-100 flex items-center gap-1 transition-colors"
                >
                  {showTtdEditor ? <X size={12} /> : <Edit size={11} />}
                  {showTtdEditor ? 'Tutup' : 'Sesuaikan TTD / Plh.'}
                </button>
              )}
            </div>
          </div>

          {showTtdEditor && !isMonthClosed && (
            <form onSubmit={handleSaveDocOverride} className="mt-3 pt-3 border-t border-amber-200 space-y-3">
              <div className="text-[11px] text-amber-900">
                Pengaturan di bawah hanya berlaku <strong>khusus untuk dokumen tanggal ini</strong> (untuk cuti/tugas luar beberapa hari sekaligus, gunakan <strong>Master → Pejabat Penandatangan → Jadwal Plh.</strong>).
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* PIHAK KIRI OVERRIDE */}
                <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideDraft.useLeft}
                      onChange={(e) => setOverrideDraft((p) => ({ ...p, useLeft: e.target.checked }))}
                      className="rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                    />
                    Ganti / Plh. Pihak Kiri (Kepala Seksi / Penyetor)
                  </label>
                  {overrideDraft.useLeft && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        placeholder="Jabatan (cth: Plh. Kepala Seksi Pelayanan dan Informasi)"
                        value={overrideDraft.leftRole}
                        onChange={(e) => setOverrideDraft((p) => ({ ...p, leftRole: e.target.value }))}
                        className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                      />
                      <input
                        type="text"
                        placeholder="Nama Lengkap & Gelar Plh."
                        value={overrideDraft.leftName}
                        onChange={(e) => setOverrideDraft((p) => ({ ...p, leftName: e.target.value }))}
                        className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs font-bold outline-none focus:border-amber-500"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="NIP Plh."
                          value={overrideDraft.leftNip}
                          onChange={(e) => setOverrideDraft((p) => ({ ...p, leftNip: e.target.value }))}
                          className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                        <input
                          type="text"
                          placeholder="Ket. (Cuti / Tugas Luar)"
                          value={overrideDraft.leftNote}
                          onChange={(e) => setOverrideDraft((p) => ({ ...p, leftNote: e.target.value }))}
                          className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* PIHAK KANAN OVERRIDE */}
                <div className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-gray-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={overrideDraft.useRight}
                      onChange={(e) => setOverrideDraft((p) => ({ ...p, useRight: e.target.checked }))}
                      className="rounded border-gray-300 text-amber-600 focus:ring-amber-500"
                    />
                    Ganti / Plh. Pihak Kanan (Bendahara Penerimaan)
                  </label>
                  {overrideDraft.useRight && (
                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        placeholder="Jabatan (cth: Plh. Bendahara Penerimaan)"
                        value={overrideDraft.rightRole}
                        onChange={(e) => setOverrideDraft((p) => ({ ...p, rightRole: e.target.value }))}
                        className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                      />
                      <input
                        type="text"
                        placeholder="Nama Lengkap & Gelar Plh."
                        value={overrideDraft.rightName}
                        onChange={(e) => setOverrideDraft((p) => ({ ...p, rightName: e.target.value }))}
                        className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs font-bold outline-none focus:border-amber-500"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          placeholder="NIP Plh."
                          value={overrideDraft.rightNip}
                          onChange={(e) => setOverrideDraft((p) => ({ ...p, rightNip: e.target.value }))}
                          className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                        <input
                          type="text"
                          placeholder="Ket. (Cuti / Tugas Luar)"
                          value={overrideDraft.rightNote}
                          onChange={(e) => setOverrideDraft((p) => ({ ...p, rightNote: e.target.value }))}
                          className="w-full border border-gray-300 rounded px-2.5 py-1.5 text-xs outline-none focus:border-amber-500"
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowTtdEditor(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold text-gray-600 bg-white border border-gray-300 hover:bg-gray-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 shadow-xs"
                >
                  Terapkan ke Dokumen Ini
                </button>
              </div>
            </form>
          )}
        </div>

        {/* SUB-MENU PILIHAN KATEGORI KETIKA MODE CETAK NCR AKTIF */}
        {(printMode === 'ncr' || reportFormat === 'ncr') && (
          <div className="bg-purple-50/90 p-3.5 rounded-xl border border-purple-200 shadow-2xs animate-in fade-in">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-purple-900 flex items-center gap-1.5 mr-1">
                <Printer size={14} /> Pilih Kategori NCR:
              </span>
              {activeGroups.length > 0 ? (
                activeGroups.map((group) => {
                  const isSelected = selectedNcrGroup?.groupId === group.groupId;
                  return (
                    <button
                      key={group.groupId}
                      type="button"
                      onClick={() => {
                        setSelectedNcrGroup(group);
                        setPrintMode('ncr');
                        setReportFormat('ncr');
                      }}
                      className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 shadow-2xs ${
                        isSelected
                          ? 'bg-purple-700 text-white ring-2 ring-purple-300 scale-102'
                          : 'bg-white text-purple-900 border border-purple-200 hover:bg-purple-100'
                      }`}
                    >
                      <span>🖨️ Kategori: {safeString(group.name)}</span>
                    </button>
                  );
                })
              ) : (
                <span className="text-xs text-purple-700 italic">
                  Tidak ada kategori transaksi aktif pada tanggal ini.
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {printMode === 'pdf' ? (
        reportFormat === 'pemasaran' ? (
          <FormatPemasaranReport
            reportDate={reportDate}
            currentReport={currentReport}
            categories={categories}
            allReports={allReports}
            activeType={activeType}
            activeLainIndex={activeLainIndex}
            signatures={effectiveSignatures}
            onUpdateSequence={handleSequenceChange}
            onUpdateSignatureDate={handleSignatureDateChange}
            isMonthClosed={isMonthClosed}
          />
        ) : reportFormat === 'dinas' ? (
          <FormatDinasStsuReport
            reportDate={reportDate}
            currentReport={currentReport}
            allReports={allReports}
            activeGroups={activeGroups}
            subtotals={subtotals}
            computedStsuNo={computedStsuNo}
            signatures={effectiveSignatures}
            activeType={activeType}
            onUpdateSequence={handleSequenceChange}
            onUpdateSignatureDate={handleSignatureDateChange}
            isMonthClosed={isMonthClosed}
          />
        ) : reportFormat === 'rekon_channel' ? (
          <FormatRekonChannelReport
            reportDate={reportDate}
            currentReport={currentReport}
            allReports={allReports}
            categories={categories}
            signatures={effectiveSignatures}
          />
        ) : (
          <div
            id="printable-area"
            className="print-container bg-white p-6 sm:p-10 shadow-lg min-h-[297mm] mx-auto border border-gray-200 text-black relative print:border-none print:shadow-none print:p-0"
          >
            <div className="absolute top-10 right-10 text-gray-200 font-bold text-3xl opacity-50 uppercase tracking-widest print:opacity-0 pointer-events-none">
              DRAFT {activeType === 'utama' ? 'SU' : 'SU/L'}
            </div>
            <div className="font-bold underline mb-8 text-[11pt]">No. {safeString(computedStsuNo)}</div>
            <div className="mb-6 text-[11pt]">
              Diterima uang hasil pendapatan {formatTanggalCetak(reportDate)} sebagai berikut;
            </div>
          <div className="space-y-2">
            {activeGroups.map((group, index) => {
              if (subtotals[group.groupId] === 0) return null;
              const isDirect =
                Array.isArray(group.activeItems) &&
                group.activeItems.length === 1 &&
                group.activeItems[0].id === 'direct';
              let groupTitle = group.name;
              if (activeType === 'utama' && group.isSusulan) {
                groupTitle = `${group.name} susulan (validasi ${formatTanggalTtd(group.validDate)})`;
              } else if (activeType === 'lain') {
                let parts = [group.name];
                if (group.itemNote) parts.push(`dari ${group.itemNote.replace(/\n/g, ' ')}`);
                if (group.itemDate) parts.push(`tanggal ${formatTanggalTtd(group.itemDate)}`);
                groupTitle = parts.join(' ');
              }
              return (
                <div key={group.groupId} className="text-[11pt] pb-3">
                  <div className="font-bold mb-1 leading-relaxed">
                    {index + 1}. Diterima uang hasil pendapatan {safeString(groupTitle)}, sebagai berikut :
                  </div>
                  <div className="w-full">
                    {!isDirect &&
                      group.activeItems.map((item) => {
                        const val =
                          currentReport.formData?.[
                            getActiveItemKey(
                              group.catId,
                              item.id,
                              group.isSusulan,
                              group.validDate,
                              group.itemDate,
                              item.itemNote
                            )
                          ] || 0;
                        if (val === 0) return null;
                        return (
                          <div key={item.id} className="flex w-full max-w-[450px] mb-0.5 pl-4 sm:pl-6">
                            <div className="flex-1 pr-2 font-normal">
                              {safeString(item.name)}
                              {item.itemNote ? ` (${safeString(item.itemNote)})` : ''}
                            </div>
                            <span className="w-[40px] text-left">Rp.</span>
                            <span className="w-[100px] text-right">{formatRp(val)}</span>
                          </div>
                        );
                      })}
                    <div className={`flex w-full font-bold ${isDirect ? '' : 'mt-1 pt-1'}`}>
                      <span className="flex-1 text-right pr-6">{isDirect ? 'Nominal' : 'Sub Total'}</span>
                      <span className="w-[40px] text-left">Rp.</span>
                      <span className="w-[120px] text-right">{formatRp(subtotals[group.groupId])}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex w-full mt-6 border-t border-b-2 border-black py-2 mb-6 font-bold text-[11pt]">
            <span className="flex-1 text-right pr-6">Jumlah Total</span>
            <span className="w-[40px] text-left">Rp.</span>
            <span className="w-[120px] text-right">{formatRp(grandTotal)}</span>
          </div>
          <div className="mt-8 text-[11pt]">
            <p className="mb-4">
              <strong>Terbilang : </strong>{' '}
              <i className="capitalize">{terbilang(grandTotal)} rupiah</i>
            </p>
            <p className="text-justify leading-relaxed">
              Disetor uang kebendahara penerimaan hasil retribusi layanan masuk tempat rekreasi dan pemakaian fasilitas
              Pada hari {formatTanggalCetak(reportDate)} dengan STSU No. {safeString(computedStsuNo)} dengan uang sebesar
              Rp. {formatRp(grandTotal)}
            </p>
          </div>
          <div className="flex justify-between mt-16 text-center text-[11pt]">
            <div className="w-[45%] flex flex-col justify-between">
              <div>
                Mengetahui,
                <br />
                {safeString(effectiveSignatures.leftRole)}
              </div>
              <div className="mt-28">
                <div className="font-bold underline">({safeString(effectiveSignatures.leftName)})</div>
                <div className="text-xs mt-0.5">NIP {safeString(effectiveSignatures.leftNip)}</div>
              </div>
            </div>
            <div className="w-[45%] flex flex-col justify-between">
              <div>
                {safeString(effectiveSignatures.location)}, {formatTanggalTtd(currentReport.signatureDate)}
                <br />
                {safeString(effectiveSignatures.rightRole)}
              </div>
              <div className="mt-24">
                <div className="font-bold underline">({safeString(effectiveSignatures.rightName)})</div>
                <div className="text-xs mt-0.5">NIP {safeString(effectiveSignatures.rightNip)}</div>
              </div>
            </div>
          </div>
        </div>
        )
      ) : (
        <div
          id="printable-area-ncr"
          className="print-container bg-white mx-auto relative overflow-hidden shadow-lg border border-gray-300 print:border-none print:shadow-none"
          style={{ minHeight: '148mm', width: '210mm' }}
        >
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-purple-100 font-black text-6xl opacity-30 uppercase tracking-widest print:opacity-0 pointer-events-none -rotate-12 whitespace-nowrap">
            PREVIEW DOT MATRIX A5
          </div>
          {selectedNcrGroup &&
            (() => {
              const ncrTotal = subtotals[selectedNcrGroup.groupId] || 0;
              const isDirect =
                Array.isArray(selectedNcrGroup.activeItems) &&
                selectedNcrGroup.activeItems.length === 1 &&
                selectedNcrGroup.activeItems[0].id === 'direct';
              let itemsToPrint = selectedNcrGroup.activeItems.filter(
                (i) =>
                  (currentReport.formData?.[
                    getActiveItemKey(
                      selectedNcrGroup.catId,
                      i.id,
                      selectedNcrGroup.isSusulan,
                      selectedNcrGroup.validDate,
                      selectedNcrGroup.itemDate,
                      i.itemNote
                    )
                  ] || 0) > 0
              );
              let ncrItemsString = isDirect
                ? selectedNcrGroup.activeItems[0].itemNote
                  ? selectedNcrGroup.activeItems[0].itemNote.replace(/\n/g, ', ')
                  : ''
                : itemsToPrint
                    .map((i) => i.name + (i.itemNote ? ` (${i.itemNote.replace(/\n/g, ' ')})` : ''))
                    .join(', ');
              return (
                <>
                  <DraggableElement defaultTop="33mm" defaultLeft="125mm" className="font-bold text-sm tracking-wide">
                    {getDayName(reportDate)}
                  </DraggableElement>
                  <DraggableElement defaultTop="33mm" defaultLeft="160mm" className="font-bold text-sm tracking-wide">
                    {reportDate}
                  </DraggableElement>

                  <DraggableElement
                    defaultTop="50mm"
                    defaultLeft="20mm"
                    className="w-[170mm] leading-8 font-bold text-sm"
                  >
                    {safeString(selectedNcrGroup.name)}: {safeString(ncrItemsString)}
                  </DraggableElement>

                  <DraggableElement defaultTop="71mm" defaultLeft="45mm" className="font-bold text-sm">
                    Seksi Pelayanan dan Informasi
                  </DraggableElement>

                  <DraggableElement
                    defaultTop="83mm"
                    defaultLeft="65mm"
                    className="font-bold text-lg tracking-widest"
                  >
                    {formatRp(ncrTotal)}
                  </DraggableElement>

                  <DraggableElement
                    defaultTop="93mm"
                    defaultLeft="25mm"
                    className="w-[160mm] italic font-bold capitalize leading-relaxed text-sm"
                  >
                    # {terbilang(ncrTotal)} rupiah #
                  </DraggableElement>

                  <DraggableElement defaultTop="103mm" defaultLeft="145mm" className="font-bold text-sm">
                    {currentReport.signatureDate?.split('-')[2]}{' '}
                    {new Date(currentReport.signatureDate).toLocaleDateString('id-ID', { month: 'long' })}{' '}
                    {currentReport.signatureDate?.split('-')[0]}
                  </DraggableElement>

                  <DraggableElement
                    defaultTop="111mm"
                    defaultLeft="165mm"
                    className="font-bold text-base tracking-wider"
                  >
                    {formatRp(ncrTotal)}
                  </DraggableElement>

                  <DraggableElement defaultTop="130mm" defaultLeft="20mm" className="text-center w-[70mm]">
                    <div className="font-bold underline text-sm tracking-wide">{safeString(effectiveSignatures.leftName)}</div>
                    <div className="text-xs mt-1">
                      NIP. {effectiveSignatures.leftNip ? safeString(effectiveSignatures.leftNip) : '..............................'}
                    </div>
                  </DraggableElement>

                  <DraggableElement defaultTop="130mm" defaultLeft="125mm" className="text-center w-[70mm]">
                    <div className="font-bold underline text-sm tracking-wide">{safeString(effectiveSignatures.rightName)}</div>
                    <div className="text-xs mt-1">
                      NIP. {effectiveSignatures.rightNip ? safeString(effectiveSignatures.rightNip) : '..............................'}
                    </div>
                  </DraggableElement>
                </>
              );
            })()}
        </div>
      )}
    </div>
  );
}
