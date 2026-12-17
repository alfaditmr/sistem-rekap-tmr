import React, { useMemo } from 'react';
import { Trash, Database, AlertCircle, RefreshCw, Tag, Save, CheckCircle2, AlertTriangle, ShieldCheck, Layers, BarChart3, Users, Ticket, Calendar } from 'lucide-react';
import { checkTransitItemTarif, validateIwmDiskonRow, getHolidayOrWeekendInfo } from '../../utils/transitValidation';
import { smartMappingAI } from '../../services/transitBotService';

/**
 * Komponen Modal Ruang Transit 3A & IWM
 * Mengelola dialog konfirmasi tanggal, overwrite, status loading, dan mapping kategori/sub-kategori.
 */
export default function TransitModal({
  transitModal,
  closeTransitModal,
  executeFetchData,
  confirmTransitInjection,
  updateTransitMapping,
  setTransitModal,
  currentReport = {},
  categories = [],
  activeType = 'utama',
  formatTanggalPopUp,
  formatRp,
  safeString
}) {
  const itemChecks = useMemo(() => {
    return (transitModal?.data || []).map(item => ({
      item,
      check: checkTransitItemTarif(item, categories, transitModal?.targetDate)
    }));
  }, [transitModal?.data, categories, transitModal?.targetDate]);

  const invalidCount = useMemo(() => {
    return itemChecks.filter(ic => !ic.check.isValid).length;
  }, [itemChecks]);

  const validCount = useMemo(() => {
    return itemChecks.filter(ic => ic.check.isValid).length;
  }, [itemChecks]);

  const unmappedSubCatItems = useMemo(() => {
    return (transitModal?.data || []).filter(d => d.mappedCat && !d.mappedItem);
  }, [transitModal?.data]);

  const scrollToFirstUnmapped = () => {
    const first = unmappedSubCatItems[0];
    if (!first || typeof document === 'undefined') return;
    const el = document.getElementById(`transit-item-${first.id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const holidayInfo = useMemo(() => {
    return getHolidayOrWeekendInfo(transitModal?.targetDate);
  }, [transitModal?.targetDate]);

  const isPrimataLiburActive = useMemo(() => {
    const prmItem = (transitModal?.data || []).find(it => /primata|schmutzer/i.test(it.nameAPI || ''));
    if (prmItem?.forcePrimataTarif === 'libur') return true;
    if (prmItem?.forcePrimataTarif === 'kerja') return false;
    return holidayInfo.isLibur;
  }, [transitModal?.data, holidayInfo.isLibur]);

  const handleSwitchPrimataTarifMode = (mode) => {
    const isLibur = mode === 'libur';
    setTransitModal(prev => {
      if (!prev || !Array.isArray(prev.data)) return prev;
      const updatedData = prev.data.map(item => {
        const lower = (item.nameAPI || '').toLowerCase();
        if (!lower.includes('primata') && !lower.includes('schmutzer')) return item;

        // Jika baris memiliki Qty eksplisit (seperti pada 3A) yang sudah pas dengan tarif Rp 6.000 atau Rp 7.500 (tiket H+ lintas hari),
        // pertahankan tarif asli baris tersebut agar tidak tertimpa.
        const qtyMatchCheck = lower.match(/\(qty:\s*(\d+)\)/i);
        const itemQty = Number(item.qty) || (qtyMatchCheck ? parseInt(qtyMatchCheck[1], 10) : 0);
        const itemAmt = Number(item.amount) || 0;
        if (itemQty > 0 && itemAmt > 0) {
          const unitRp = Math.round(itemAmt / itemQty);
          if (unitRp === 6000 || unitRp === 4500 || unitRp === 7500 || unitRp === 5625) {
            const rowIsLibur = unitRp === 7500 || unitRp === 5625;
            const { mappedCat, mappedItem } = smartMappingAI(item.nameAPI, prev.source, prev.targetDate, categories, itemAmt, itemQty);
            return {
              ...item,
              forcePrimataTarif: rowIsLibur ? 'libur' : 'kerja',
              mappedCat: mappedCat || item.mappedCat,
              mappedItem: mappedItem || item.mappedItem
            };
          }
        }

        const isRomb = /romb/i.test(lower);
        let newNameAPI = item.nameAPI || '';
        if (!isRomb) {
          newNameAPI = newNameAPI
            .replace(/\s*\(Hari Biasa \/ Weekend\)/gi, '')
            .replace(/\s*\(Hari Biasa\)/gi, '')
            .replace(/\s*\(Weekend \/ Hari Besar\)/gi, '')
            .replace(/\s*\(Weekend \/ Holiday\)/gi, '');
          const qtyMatch = newNameAPI.match(/\s*(\(Qty:\s*\d+\))$/i);
          if (qtyMatch) {
            newNameAPI = newNameAPI.replace(/\s*\(Qty:\s*\d+\)$/i, '') + (isLibur ? ' (Weekend / Hari Besar) ' : ' (Hari Biasa) ') + qtyMatch[1];
          } else {
            newNameAPI = `${newNameAPI}${isLibur ? ' (Weekend / Hari Besar)' : ' (Hari Biasa)'}`;
          }
        }
        const probeName = `${newNameAPI} ${isLibur ? 'weekend libur besar' : 'hari biasa weekday'}`;
        const { mappedCat, mappedItem } = smartMappingAI(probeName, prev.source, prev.targetDate, categories, itemAmt, itemQty);
        return {
          ...item,
          nameAPI: newNameAPI,
          forcePrimataTarif: mode,
          mappedCat: mappedCat || item.mappedCat,
          mappedItem: mappedItem || item.mappedItem
        };
      });
      return { ...prev, data: updatedData };
    });
  };

  if (!transitModal || !transitModal.isOpen) return null;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm no-print">
      <div className={`bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden animate-in fade-in zoom-in duration-200 ${transitModal.step === 'mapping' ? 'max-w-5xl max-h-[90vh]' : 'max-w-md'}`}>
        
        {/* TAHAP 1: KONFIRMASI TANGGAL */}
        {transitModal.step === 'confirm_date' && (
          <div className="p-8 text-center relative">
            <button onClick={closeTransitModal} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600">
              <Trash size={20} className="opacity-0" /> 
              <span className="absolute top-0 right-0 p-1">✕</span>
            </button>
            <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-5 shadow-inner ${transitModal.source === 'iwm' ? 'bg-purple-50' : 'bg-blue-50'}`}>
              <Database size={36} className={transitModal.source === 'iwm' ? 'text-purple-500' : 'text-blue-500'} />
            </div>
            <h3 className="text-xl font-black text-gray-800 mb-3">Tarik Data {transitModal.source === '3a' ? '3A' : 'IWM'}</h3>
            <p className="text-gray-600 mb-8 font-medium">
              Apakah Anda akan mengambil data dari sistem <strong>{transitModal.source === '3a' ? '3A' : 'IWM'}</strong> untuk hari <strong className={transitModal.source === 'iwm' ? 'text-purple-700' : 'text-blue-700'}>{formatTanggalPopUp(transitModal.targetDate)}</strong>?
            </p>
            
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button onClick={closeTransitModal} className="px-5 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition-colors order-2 sm:order-1">
                Batal
              </button>
              <button 
                onClick={() => {
                  if (currentReport.activeItems && currentReport.activeItems.length > 0) {
                    setTransitModal(prev => ({...prev, step: 'confirm_overwrite'}));
                  } else {
                    executeFetchData(false);
                  }
                }} 
                className={`px-5 py-3 text-white font-bold rounded-xl shadow-md transition-colors order-1 sm:order-2 flex items-center justify-center gap-2 ${transitModal.source === 'iwm' ? 'bg-purple-600 hover:bg-purple-700' : 'bg-blue-600 hover:bg-blue-700'}`}
              >
                Ya, Tarik Data
              </button>
            </div>
          </div>
        )}

        {/* TAHAP 2: KONFIRMASI OVERWRITE */}
        {transitModal.step === 'confirm_overwrite' && (
          <div className="p-8 text-center relative">
            <div className="w-20 h-20 bg-yellow-50 rounded-full flex items-center justify-center mx-auto mb-5 shadow-inner">
              <AlertCircle size={36} className="text-yellow-600" />
            </div>
            <h3 className="text-xl font-black text-gray-800 mb-3">Data Sudah Terisi</h3>
            <p className="text-gray-600 mb-8 text-sm">
              Sudah ada data STSU yang tersimpan pada tanggal ini. Mode <strong>Timpa</strong> hanya akan menimpa kategori yang ditarik dari <strong>{transitModal.source === '3a' ? '3A' : 'IWM'}</strong> (data kategori lain di tanggal ini tetap aman).
            </p>
            
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button onClick={closeTransitModal} className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition-colors order-3 sm:order-1 text-sm">
                Batal
              </button>
              <button onClick={() => executeFetchData(false)} className="px-4 py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl shadow-md transition-colors order-2 text-sm">
                Gabungkan
              </button>
              <button onClick={() => executeFetchData(true)} className="px-4 py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl shadow-md transition-colors order-1 sm:order-3 text-sm">
                Ya, Timpa Data
              </button>
            </div>
          </div>
        )}

        {/* TAHAP 3: LOADING API */}
        {transitModal.step === 'loading' && (
          <div className="p-10 text-center flex flex-col items-center">
            <RefreshCw size={48} className={`animate-spin mb-6 ${transitModal.source === 'iwm' ? 'text-purple-500' : 'text-blue-500'}`} />
            <h3 className="text-xl font-black text-gray-800 mb-2">Menghubungi Server Bot...</h3>
            <p className="text-sm text-gray-500 font-medium">Sedang mengekstrak data dari portal {transitModal.source === '3a' ? '3A' : 'IWM'}. Silakan tunggu beberapa detik.</p>
          </div>
        )}

        {/* TAHAP 4: ERROR */}
        {transitModal.step === 'error' && (
          <div className="p-8 text-center relative">
            <div className="w-20 h-20 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-5 shadow-inner">
              <AlertCircle size={36} className="text-red-500" />
            </div>
            <h3 className="text-xl font-black text-gray-800 mb-3">Gagal Menarik Data</h3>
            <div className="bg-red-50 border border-red-100 p-4 rounded-xl text-red-700 text-sm mb-8 text-left max-h-32 overflow-y-auto">
              {safeString(transitModal.error)}
            </div>
            <button onClick={closeTransitModal} className="px-6 py-3 w-full bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded-xl transition-colors shadow-sm">
              Tutup & Periksa Bot
            </button>
          </div>
        )}

        {/* TAHAP 5: MAPPING (Ruang Transit) */}
        {transitModal.step === 'mapping' && (
          <>
            <div className="p-4 sm:p-5 border-b border-gray-200 flex justify-between items-center bg-white shrink-0">
              <div className="flex items-center gap-3">
                <Database size={24} className={transitModal.source === 'iwm' ? 'text-purple-600' : 'text-blue-600'} />
                <div>
                  <h3 className="font-bold text-lg sm:text-xl text-gray-800">Ruang Transit {transitModal.source === '3a' ? '3A' : 'IWM'}</h3>
                  <p className="text-xs text-gray-500 font-medium">Validasi & sesuaikan kategori item sebelum disuntikkan ke formulir input STSU</p>
                </div>
              </div>
              <button onClick={closeTransitModal} className="text-gray-400 hover:text-gray-600 hover:bg-gray-100 p-2 rounded-lg transition-colors">✕</button>
            </div>
            
            <div className="p-4 sm:p-5 bg-gray-50 flex-1 overflow-y-auto min-h-0">
              <div className="space-y-3">
                {/* 🛡️ BANNER PARAMETER PENGECEKAN TARIF & NOMINAL */}
                {transitModal.data.length > 0 && (
                  <div className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs shadow-2xs mb-3 ${
                    invalidCount > 0 ? 'bg-amber-50/90 border-amber-300 text-amber-950' : 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
                  }`}>
                    <div className="flex items-center gap-2.5">
                      {invalidCount > 0 ? (
                        <AlertTriangle size={18} className="text-amber-600 shrink-0" />
                      ) : (
                        <ShieldCheck size={18} className="text-emerald-600 shrink-0" />
                      )}
                      <div>
                        <div className="font-extrabold text-xs flex items-center gap-1.5">
                          <span>{invalidCount > 0 ? `Perhatian: Ada ${invalidCount} nominal yang perlu dicek kembali!` : 'Parameter Pengecekan Tarif: Semua Nominal Valid & Bulat'}</span>
                        </div>
                        <div className="text-gray-600 text-[11px] mt-0.5">
                          Setiap nominal rupiah dibagi tarif resmi wajib bulat / tidak berkoma (Dewasa: Rp 4rb, Anak: Rp 3rb, Gol I: Rp 15rb, Gol II: Rp 12.5rb, Gol III: Rp 6rb, Motor: Rp 3rb, Sepeda: Rp 1rb, Primata Hari Kerja: Rp 6rb, Primata Sabtu-Minggu/Tgl Merah/Cuti Bersama: Rp 7.5rb, Diskon Rombongan: 25%).
                        </div>
                        {transitModal.source === '3a' ? (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold text-indigo-900 bg-indigo-50/80 border border-indigo-200 px-2.5 py-1 rounded-lg">
                            <Calendar size={12} className="text-indigo-600 shrink-0" />
                            <span>
                              Deteksi Otomatis H+ (3A): Mendukung pembelian lintas hari pada tanggal yang sama — Tiket Primata Hari Kerja (<strong>Rp 6.000</strong>) &amp; Weekend/Libur (<strong>Rp 7.500</strong>) divalidasi otomatis per baris sesuai Qty &amp; jenis tiket.
                            </span>
                          </div>
                        ) : (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-gray-700 mr-1">
                              <Calendar size={12} className="text-indigo-600" />
                              Tarif Pusat Primata ({holidayInfo.reason}):
                            </span>
                            <button
                              type="button"
                              onClick={() => handleSwitchPrimataTarifMode('kerja')}
                              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border transition-all ${
                                !isPrimataLiburActive
                                  ? 'bg-blue-600 text-white border-blue-700 shadow-2xs'
                                  : 'bg-white text-gray-600 border-gray-300 hover:bg-blue-50'
                              }`}
                              title="Gunakan tarif Pusat Primata Hari Biasa / Hari Kerja (Rp 6.000)"
                            >
                              Hari Biasa / Kerja (Rp 6.000)
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSwitchPrimataTarifMode('libur')}
                              className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border transition-all ${
                                isPrimataLiburActive
                                  ? 'bg-purple-600 text-white border-purple-700 shadow-2xs'
                                  : 'bg-white text-gray-600 border-gray-300 hover:bg-purple-50'
                              }`}
                              title="Gunakan tarif Pusat Primata Sabtu-Minggu / Tanggal Merah / Cuti Bersama (Rp 7.500)"
                            >
                              Sabtu-Minggu / Tgl Merah / Cuti Bersama (Rp 7.500)
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-bold self-end sm:self-center flex-wrap">
                      <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                        <CheckCircle2 size={12} className="text-emerald-600" /> {validCount} OK
                      </span>
                      {invalidCount > 0 && (
                        <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-800 border border-red-300 flex items-center gap-1 animate-pulse">
                          <AlertTriangle size={12} className="text-red-600" /> {invalidCount} Cek Kembali
                        </span>
                      )}
                      {unmappedSubCatItems.length > 0 && (
                        <button
                          type="button"
                          onClick={scrollToFirstUnmapped}
                          className="px-2.5 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-400 flex items-center gap-1 cursor-pointer transition-colors"
                          title="Klik untuk langsung menuju item yang Sub-Kategorinya masih kosong"
                        >
                          <AlertTriangle size={12} className="text-amber-700" /> {unmappedSubCatItems.length} Belum Pilih Sub-Kategori
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {itemChecks.map(({ item, check }) => {
                  const isMissingSubCat = Boolean(item.mappedCat && !item.mappedItem);
                  return (
                  <div 
                    key={item.id}
                    id={`transit-item-${item.id}`}
                    className={`bg-white border rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm hover:shadow-md transition-all ${
                      !check.isValid
                        ? 'border-red-300 bg-red-50/20 ring-1 ring-red-200'
                        : isMissingSubCat
                          ? 'border-amber-400 bg-amber-50/50 ring-1 ring-amber-300'
                          : 'border-gray-200'
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-bold text-gray-800 text-sm truncate" title={safeString(item.nameAPI)}>
                        {safeString(item.nameAPI)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <span className={`${transitModal.source === 'iwm' ? 'text-purple-600' : 'text-blue-600'} font-black text-sm`}>
                          Rp {formatRp(item.amount)}
                        </span>
                        
                        {/* 🟢 PARAMETER HIJAU (OK) / 🔴 MERAH (CEK KEMBALI) */}
                        {check.isValid ? (
                          <span 
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs"
                            title={`Nominal bulat habis dibagi tarif ${check.unitLabel || ''}`}
                          >
                            <CheckCircle2 size={12} className="text-emerald-600 shrink-0" />
                            <span>OK: {check.label}</span>
                          </span>
                        ) : (
                          <span 
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-300 shadow-2xs"
                            title={check.message}
                          >
                            <AlertTriangle size={12} className="text-red-600 shrink-0" />
                            <span>⚠️ {check.message || 'Cek Kembali'}</span>
                          </span>
                        )}
                      </div>
                      {check.isValid && check.hasWarning && check.warningMessage && (
                        <div className={`mt-1.5 inline-flex items-start gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold leading-snug ${
                          check.isSoftInfo
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-amber-50 text-amber-800 border border-amber-300'
                        }`}>
                          <AlertTriangle size={12} className={`${check.isSoftInfo ? 'text-blue-600' : 'text-amber-600'} shrink-0 mt-0.5`} />
                          <span>{check.warningMessage}</span>
                        </div>
                      )}
                      {isMissingSubCat && (
                        <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          <AlertTriangle size={12} className="text-amber-700 shrink-0" />
                          <span>Pilih Sub Kategori di sebelah kanan (atau klik ikon hapus jika tidak diimpor) agar tombol Import aktif.</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2 shrink-0 items-center">
                      <select 
                        value={item.mappedCat || ''} 
                        onChange={(e) => updateTransitMapping(item.id, 'mappedCat', e.target.value)}
                        className={`w-full sm:w-44 border rounded-lg p-2 text-xs outline-none focus:ring-2 font-medium ${item.mappedCat ? 'bg-green-50 border-green-300' : 'bg-white border-gray-300'} ${transitModal.source === 'iwm' ? 'focus:ring-purple-500' : 'focus:ring-blue-500'}`}
                      >
                        <option value="">-- Kategori --</option>
                        {categories.filter(c => c.type === activeType).map(cat => <option key={cat.id} value={cat.id}>{safeString(cat.name)}</option>)}
                      </select>
                      
                      <select 
                        value={item.mappedItem || ''} 
                        onChange={(e) => {
                          const val = e.target.value;
                          setTransitModal(prev => ({
                            ...prev,
                            data: prev.data.map(d => d.id === item.id ? { ...d, mappedItem: val, forcePrimataTarif: undefined } : d)
                          }));
                        }}
                        disabled={!item.mappedCat}
                        className={`w-full sm:w-48 border rounded-lg p-2 text-xs outline-none focus:ring-2 font-medium ${
                          !item.mappedCat
                            ? 'bg-gray-100 text-gray-400'
                            : item.mappedItem
                              ? 'bg-green-50 border-green-300'
                              : 'bg-amber-50 border-amber-500 text-amber-900 font-bold ring-1 ring-amber-300'
                        } ${transitModal.source === 'iwm' ? 'focus:ring-purple-500' : 'focus:ring-blue-500'}`}
                      >
                        {!item.mappedCat ? <option value="">Pilih Kategori Dulu</option> : <option value="">-- Sub Kategori (Wajib Pilih) --</option>}
                        {item.mappedCat && categories.find(c => c.id === item.mappedCat)?.items?.length === 0 && <option value="direct">Isi Nominal</option>}
                        {item.mappedCat && categories.find(c => c.id === item.mappedCat)?.items?.map(sub => <option key={sub.id} value={sub.id}>{safeString(sub.name)}</option>)}
                      </select>
                      
                      <button 
                        onClick={() => setTransitModal(prev => ({...prev, data: prev.data.filter(d => d.id !== item.id)}))}
                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" 
                        title="Jangan Import Data Ini"
                      >
                        <Trash size={18} />
                      </button>
                    </div>
                  </div>
                  );
                })}

                {transitModal.data.length === 0 && <div className="p-6 text-center text-gray-500 font-medium">Semua data telah dihapus/dibatalkan dari daftar import.</div>}

                {/* 📊 SUMMARY TRANSAKSI PER CHANNEL DARI BOT 3A (LEMBAR K-2) */}
                {transitModal.source === '3a' && transitModal.channelSummaries && (
                  <div className="mt-4 border border-blue-200 rounded-xl overflow-hidden shadow-xs bg-white">
                    <div className="bg-blue-50 px-3.5 py-2.5 border-b border-blue-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <BarChart3 size={16} className="text-blue-700" />
                        <span className="font-extrabold text-xs text-blue-900 uppercase">
                          Rekap Jumlah Transaksi Per Channel (Bot 3A - Lembar K-2)
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-blue-800 bg-blue-100 border border-blue-300 px-2.5 py-0.5 rounded-full">
                        Summary by Channel Order
                      </span>
                    </div>
                    <div className="p-3 grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-gray-50/60">
                      {Object.keys(transitModal.channelSummaries).map(chKey => {
                        const ch = transitModal.channelSummaries[chKey];
                        return (
                          <div key={chKey} className="bg-white p-3 rounded-xl border border-gray-200 shadow-2xs">
                            <div className="text-[11px] font-black text-gray-700 uppercase tracking-wide truncate">
                              {ch.channelName || chKey}
                            </div>
                            <div className="mt-1 flex items-baseline justify-between">
                              <span className="text-xs font-bold text-blue-700">
                                {(ch.transactionQty || 0).toLocaleString('id-ID')} Transaksi
                              </span>
                              <span className="text-[11px] text-gray-500 font-medium">
                                {(ch.totalTiket || 0).toLocaleString('id-ID')} Tiket
                              </span>
                            </div>
                            <div className="mt-1 text-xs font-extrabold text-emerald-700">
                              Rp {formatRp(ch.totalNominal || 0)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 🛡️ RINGKASAN SETTLEMENT TRANSAKSI BERJALAN DARI BOT IWM */}
                {transitModal.source === 'iwm' && transitModal.settlement && (
                  <div className="mt-4 border border-purple-200 rounded-xl overflow-hidden shadow-xs bg-white">
                    <div className="bg-purple-50 px-3.5 py-2.5 border-b border-purple-200 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Layers size={16} className="text-purple-700" />
                        <span className="font-extrabold text-xs text-purple-900 uppercase">
                          Ringkasan Settlement Berjalan (Old Gate Taping POS Bank DKI)
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-purple-800 bg-purple-100 border border-purple-300 px-2.5 py-0.5 rounded-full">
                        {transitModal.settlement.status || 'Total Transaksi Approve'}
                      </span>
                    </div>
                    <div className="p-3 grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-gray-50/60 text-xs">
                      <div className="bg-white p-2.5 rounded-xl border border-gray-200 shadow-2xs">
                        <div className="text-[10px] font-semibold text-gray-500 uppercase">Jumlah Transaksi</div>
                        <div className="text-sm font-black text-purple-800 mt-0.5">
                          {(transitModal.settlement.jumlah_transaksi || 0).toLocaleString('id-ID')} Taping
                        </div>
                      </div>
                      <div className="bg-white p-2.5 rounded-xl border border-gray-200 shadow-2xs">
                        <div className="text-[10px] font-semibold text-gray-500 uppercase">Pengunjung Masuk</div>
                        <div className="text-xs font-black text-emerald-800 mt-0.5">
                          {((transitModal.settlement.pengunjung_anak || 0) + (transitModal.settlement.pengunjung_dewasa || 0)).toLocaleString('id-ID')} Org
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {transitModal.settlement.pengunjung_anak} anak / {transitModal.settlement.pengunjung_dewasa} dws
                        </div>
                      </div>
                      <div className="bg-white p-2.5 rounded-xl border border-gray-200 shadow-2xs">
                        <div className="text-[10px] font-semibold text-gray-500 uppercase">Kendaraan Masuk</div>
                        <div className="text-sm font-black text-indigo-800 mt-0.5">
                          {(transitModal.settlement.jumlah_kendaraan || 0).toLocaleString('id-ID')} Unit
                        </div>
                      </div>
                      <div className="bg-white p-2.5 rounded-xl border border-gray-200 shadow-2xs">
                        <div className="text-[10px] font-semibold text-gray-500 uppercase">Total Settlement</div>
                        <div className="text-sm font-black text-green-700 mt-0.5">
                          Rp {formatRp(transitModal.settlement.nominal || 0)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 👥 DAFTAR LENGKAP PENGUNJUNG ROMBONGAN IWM (11 KOLOM STANDAR RESMI) */}
                {transitModal.source === 'iwm' && transitModal.iwmDiskon && transitModal.iwmDiskon.length > 0 && (
                  <div className="mt-4 border border-yellow-200 rounded-xl overflow-hidden shadow-sm bg-white">
                    <div className="bg-yellow-50 px-3.5 py-2.5 border-b border-yellow-200 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Tag size={16} className="text-yellow-700" />
                        <span className="font-extrabold text-xs text-yellow-900 uppercase">
                          Daftar Data Pengunjung Rombongan IWM (11 Kolom Standar)
                        </span>
                      </div>
                      <span className="text-[11px] font-bold text-yellow-800 bg-yellow-100 border border-yellow-300 px-2.5 py-0.5 rounded-full">
                        Diskon Rombongan Resmi: 25%
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs whitespace-nowrap">
                        <thead className="bg-gray-50 text-gray-600 font-bold border-b text-[11px]">
                          <tr>
                            <th className="p-2 pl-3 text-center">No</th>
                            <th className="p-2">Lokasi</th>
                            <th className="p-2">POS</th>
                            <th className="p-2">Kode Romb.</th>
                            <th className="p-2">Nama Rombongan</th>
                            <th className="p-2 text-center">Tgl Kunjungan</th>
                            <th className="p-2 text-right">Terdaftar Ank</th>
                            <th className="p-2 text-right">Terdaftar Dws</th>
                            <th className="p-2 text-right">Masuk Ank</th>
                            <th className="p-2 text-right">Masuk Dws</th>
                            <th className="p-2 text-right">Pendapatan (Rp)</th>
                            <th className="p-2 text-center pr-3">Pengecekan 25%</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-[11px]">
                          {transitModal.iwmDiskon.map((d, i) => {
                            const diskonCheck = validateIwmDiskonRow(d, transitModal.targetDate);
                            return (
                              <tr key={i} className={`hover:bg-yellow-50/40 transition-colors ${!diskonCheck.isValid ? 'bg-red-50/30' : ''}`}>
                                <td className="p-2 pl-3 text-center text-gray-500 font-medium">{d.no || (i + 1)}</td>
                                <td className="p-2 font-medium text-gray-800">{safeString(d.lokasi)}</td>
                                <td className="p-2 text-gray-600">{safeString(d.pos || 'POS 1 Utama')}</td>
                                <td className="p-2 font-mono text-gray-600">{safeString(d.kode_rombongan || '-')}</td>
                                <td className="p-2 text-gray-800 font-semibold truncate max-w-[170px]" title={safeString(d.nama_rombongan)}>
                                  {safeString(d.nama_rombongan)}
                                </td>
                                <td className="p-2 text-center text-gray-600">{safeString(d.tgl_kunjungan || transitModal.targetDate)}</td>
                                <td className="p-2 text-right text-gray-600 font-mono">{d.terdaftar_anak ?? d.masuk_anak}</td>
                                <td className="p-2 text-right text-gray-600 font-mono">{d.terdaftar_dewasa ?? d.masuk_dewasa}</td>
                                <td className="p-2 text-right text-gray-800 font-mono font-bold">{d.masuk_anak}</td>
                                <td className="p-2 text-right text-gray-800 font-mono font-bold">{d.masuk_dewasa}</td>
                                <td className="p-2 text-right font-black text-emerald-700 font-mono">Rp {formatRp(d.pendapatan_rp)}</td>
                                <td className="p-2 text-center pr-3">
                                  {diskonCheck.isValid ? (
                                    <span 
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200"
                                      title={diskonCheck.label}
                                    >
                                      <CheckCircle2 size={11} className="text-emerald-600 shrink-0" />
                                      <span>OK ({diskonCheck.label})</span>
                                    </span>
                                  ) : (
                                    <span 
                                      className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-red-50 text-red-700 border border-red-300"
                                      title={diskonCheck.message}
                                    >
                                      <AlertTriangle size={11} className="text-red-600 shrink-0" />
                                      <span>Cek Kembali ({diskonCheck.message})</span>
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-white border-t border-gray-200 p-4 flex flex-wrap justify-between items-center gap-3 shrink-0">
              <button onClick={closeTransitModal} className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl transition-colors text-sm">
                Batal / Kembali
              </button>
              <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                {unmappedSubCatItems.length > 0 && (
                  <button
                    type="button"
                    onClick={scrollToFirstUnmapped}
                    className="px-3 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors"
                    title="Klik untuk langsung menuju baris yang belum memilih Sub Kategori"
                  >
                    <AlertTriangle size={14} className="text-amber-600 shrink-0" />
                    <span>{unmappedSubCatItems.length} item belum pilih Sub Kategori (Lihat)</span>
                  </button>
                )}
                <button 
                  onClick={() => {
                    if (invalidCount > 0) {
                      if (!window.confirm(`Perhatian: Ditemukan ${invalidCount} item dengan nominal yang tidak bulat / perlu dicek kembali (tanda merah).\n\nApakah Anda yakin ingin tetap melanjutkan import data ini ke formulir input?`)) {
                        return;
                      }
                    }
                    confirmTransitInjection();
                  }}
                  disabled={transitModal.data.length === 0 || unmappedSubCatItems.length > 0}
                  title={
                    unmappedSubCatItems.length > 0
                      ? `Ada ${unmappedSubCatItems.length} item yang belum memilih Sub Kategori. Klik peringatan kuning untuk melihat barisnya.`
                      : 'Import seluruh data transit ke formulir STSU'
                  }
                  className="px-6 py-2.5 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-sm"
                >
                  <Save size={16} /> Import ke Form
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
