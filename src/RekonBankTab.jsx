import React, { useState, useEffect, useMemo, useRef } from 'react';
import Papa from 'papaparse';
import { 
  Upload, RefreshCw, Link as LinkIcon, CheckCircle, AlertCircle, Plus, Trash, Database, 
  Filter, Trash2, Edit, RotateCcw, Zap, Sparkles, Calendar, ChevronLeft, ChevronRight, ListFilter, Check, Cloud, Lock 
} from 'lucide-react';
import MultiDateCalendar from './MultiDateCalendar';
import { getGlobalApiDataCache, mergeApiItemsIntoGlobalCache } from './utils/reportDataHelper';
import { openSafeProofOrUrl } from './utils/securityHelper';

export default function RekonBankTab({ 
  bankRows = [], 
  setBankRows, 
  formatRp, 
  safeString, 
  categories = [], 
  onSaveRekon, 
  allReports = {}, 
  onLinkRekon, 
  onUpdateBankRow, 
  onUnlinkBankRow, 
  onSaveBankRows, 
  syncStatus, 
  onRefreshCloud,
  closedMonths = {},
  isMonthClosed,
  onUnlinkApiItem,
  focusDateRequest = null
}) {
  // Helper untuk memvalidasi apakah data transaksi API merupakan transaksi pembayaran sah (bukan Belum Bayar / Belum Transfer)
  const isPaidApiItem = (d) => {
    if (!d) return false;
    const status = (d.status_pembayaran || d.status || '').toLowerCase().trim();
    const isUnpaid = status === 'belum transfer' || status === 'belum bayar' || status === 'batal' || status === 'ditutup';
    const hasProof = Boolean(d.buktiTransferUrl || d.buktiTransferDocUrl || d.bukti_transfer || d.bukti_transfer_listrik || d.pksDriveUrl || d.fileUrl || d.url);
    if (isUnpaid && !hasProof) return false;
    if (!hasProof && !['sudah transfer', 'lunas', 'sudah lunas', 'menunggu verifikasi'].includes(status)) return false;
    return true;
  };

  const [viewMode, setViewMode] = useState('calendar'); // 'calendar' | 'list'
  const [selectedBankDates, setSelectedBankDates] = useState([]);
  const [editModal, setEditModal] = useState({ isOpen: false, row: null, proof: '', proofUrl: '' });
  const [apiFilterStatus, setApiFilterStatus] = useState('all');
  // Mulai kosong saat halaman Rekon Bank dibuka / di-refresh agar tidak memuat ribuan kartu API sekaligus.
  // Pengguna dapat menarik data API per tanggal secara manual melalui tombol "Tarik Fasilitas" / "Tarik Promo".
  const [apiData, setApiData] = useState([]);

  // Indeks fallback O(1) dari cache global API khusus untuk melengkapi link bukti transfer
  // pada mutasi yang sudah dipasangkan (bila hanya tersimpan apiRefId), tanpa merender kartu API di layar.
  const cachedApiById = useMemo(() => {
    const map = new Map();
    const cached = getGlobalApiDataCache();
    if (Array.isArray(cached)) {
      for (let i = 0; i < cached.length; i++) {
        const a = cached[i];
        if (a && a.id !== undefined && a.id !== null) {
          map.set(String(a.id), a);
        }
      }
    }
    return map;
  }, [apiData]);


  const [loadingApi, setLoadingApi] = useState(false);
  const [apiDate, setApiDate] = useState(new Date().toISOString().split('T')[0]);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date());
  const [selectedDate, setSelectedDate] = useState('');
  const [dateStatusFilter, setDateStatusFilter] = useState('all'); // 'all' | 'pending' | 'paired'

  // Helper untuk parsing tanggal format mutasi bank ke YYYY-MM-DD
  const parseYmd = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return '';
    try {
      const cleanStr = dateStr.replace(/WIB|WITA|WIT/i, '').trim();
      const d = new Date(cleanStr);
      if (!isNaN(d.getTime())) {
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
      }
      const dmy = cleanStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
      if (dmy) {
        return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
      }
    } catch(e) {}
    return '';
  };

  // Helper untuk mencocokkan baris mutasi dengan target tanggal (baik format YYYY-MM-DD maupun teks)
  const isRowMatchingDate = (r, target) => {
    if (!r || !target) return false;
    const rowYmd = parseYmd(r.date);
    const targetYmd = (typeof target === 'string' && target.match(/^\d{4}-\d{2}-\d{2}$/)) 
      ? target 
      : parseYmd(target);
    if (rowYmd && targetYmd && rowYmd === targetYmd) return true;
    if (r.date && typeof r.date === 'string' && typeof target === 'string') {
      return r.date.toLowerCase().includes(target.toLowerCase());
    }
    return false;
  };

  const formatCompactRp = (val) => {
    const num = Number(val) || 0;
    if (num >= 1000000000) return `${(num / 1000000000).toFixed(1).replace('.0', '')} M`;
    if (num >= 1000000) return `${(num / 1000000).toFixed(1).replace('.0', '')} Jt`;
    if (num >= 1000) return `${(num / 1000).toFixed(0)} rb`;
    return String(num);
  };

  const formatDateIndo = (dateStr) => {
    if (!dateStr) return '';
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      }
    } catch(e) {}
    return dateStr;
  };

  // Indexing seluruh mutasi bank berdasarkan tanggal YYYY-MM-DD (satu kali scan saja)
  const bankRowsByDate = useMemo(() => {
    const map = {};
    bankRows.forEach(r => {
      const ymd = parseYmd(r.date);
      if (!ymd) return;
      if (!map[ymd]) {
        map[ymd] = {
          rows: [],
          totalAmount: 0,
          pairedCount: 0,
          pendingCount: 0,
          pairedAmount: 0,
          pendingAmount: 0
        };
      }
      map[ymd].rows.push(r);
      const amt = Number(r.amount) || 0;
      map[ymd].totalAmount += amt;
      if (r.status === 'matched' || r.status === 'linked' || !!r.matchedTo || !!r.linkedTo) {
        map[ymd].pairedCount += 1;
        map[ymd].pairedAmount += amt;
      } else {
        map[ymd].pendingCount += 1;
        map[ymd].pendingAmount += amt;
      }
    });
    return map;
  }, [bankRows]);

  // Mencari tanggal transaksi mutasi paling akhir langsung dari kunci bankRowsByDate (O(jumlah hari))
  const latestBankDate = useMemo(() => {
    let maxYmd = '';
    const keys = Object.keys(bankRowsByDate);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i] > maxYmd) maxYmd = keys[i];
    }
    return maxYmd;
  }, [bankRowsByDate]);

  const hasInitializedDate = useRef(false);

  useEffect(() => {
    if (focusDateRequest?.date) return;
    if (latestBankDate && !hasInitializedDate.current) {
      setSelectedDate(latestBankDate);
      const parts = latestBankDate.split('-');
      if (parts.length === 3) {
        setCalendarMonth(new Date(Number(parts[0]), Number(parts[1]) - 1, 1));
      }
      hasInitializedDate.current = true;
    }
  }, [latestBankDate, focusDateRequest]);

  // Lompat langsung ke tanggal mutasi tertentu jika dibuka dari tombol "Cek Bank" di halaman Input
  useEffect(() => {
    const target = focusDateRequest?.date;
    if (!target || typeof target !== 'string') return;
    const ymd = target.match(/^\d{4}-\d{2}-\d{2}$/) ? target : parseYmd(target);
    if (!ymd) return;
    const parts = ymd.split('-');
    if (parts.length !== 3) return;
    hasInitializedDate.current = true;
    setViewMode('calendar');
    setDateStatusFilter('all');
    setSelectedDate(ymd);
    setCalendarMonth(new Date(Number(parts[0]), Number(parts[1]) - 1, 1));
    setTimeout(() => {
      if (typeof document !== 'undefined') {
        const el = document.getElementById('rekon-detail-mutasi-section');
        if (el) {
          const y = el.getBoundingClientRect().top + window.scrollY - 90;
          window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
        }
      }
    }, 150);
  }, [focusDateRequest]);

  // Statistik bulan yang sedang aktif di kalender
  const monthStats = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth() + 1;
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    
    let totalAmount = 0;
    let totalCount = 0;
    let pairedCount = 0;
    let pairedAmount = 0;
    let pendingCount = 0;
    let pendingAmount = 0;

    Object.entries(bankRowsByDate).forEach(([ymd, data]) => {
      if (ymd.startsWith(prefix)) {
        totalAmount += data.totalAmount;
        totalCount += data.rows.length;
        pairedCount += data.pairedCount;
        pairedAmount += data.pairedAmount;
        pendingCount += data.pendingCount;
        pendingAmount += data.pendingAmount;
      }
    });

    return {
      totalAmount,
      totalCount,
      pairedCount,
      pairedAmount,
      pendingCount,
      pendingAmount
    };
  }, [calendarMonth, bankRowsByDate]);

  // Matriks kalender bulan aktif
  const { blanks, days } = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const blanksArr = Array.from({ length: firstDayIndex }, (_, i) => i);
    const daysArr = Array.from({ length: daysInMonth }, (_, i) => {
      const d = i + 1;
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const dateData = bankRowsByDate[dateStr] || null;
      return {
        day: d,
        dateStr,
        hasData: !!dateData,
        totalRows: dateData ? dateData.rows.length : 0,
        totalAmount: dateData ? dateData.totalAmount : 0,
        pairedCount: dateData ? dateData.pairedCount : 0,
        pendingCount: dateData ? dateData.pendingCount : 0,
        isAllPaired: dateData ? (dateData.rows.length > 0 && dateData.pendingCount === 0) : false,
        hasPending: dateData ? (dateData.pendingCount > 0) : false,
        rows: dateData ? dateData.rows : []
      };
    });
    return { blanks: blanksArr, days: daysArr };
  }, [calendarMonth, bankRowsByDate]);

  const prevMonth = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };
  const nextMonth = () => {
    setCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };
  const jumpToLatestMonth = () => {
    if (latestBankDate) {
      const parts = latestBankDate.split('-');
      if (parts.length === 3) {
        setCalendarMonth(new Date(Number(parts[0]), Number(parts[1]) - 1, 1));
      }
      setSelectedDate(latestBankDate);
    } else {
      setCalendarMonth(new Date());
      setSelectedDate(new Date().toISOString().split('T')[0]);
    }
  };

  // Data mutasi pada tanggal yang sedang dipilih
  const activeDateData = useMemo(() => {
    return bankRowsByDate[selectedDate] || null;
  }, [selectedDate, bankRowsByDate]);

  const displayedDateRows = useMemo(() => {
    if (!activeDateData) return [];
    if (dateStatusFilter === 'pending') {
      return activeDateData.rows.filter(r => r.status !== 'matched' && r.status !== 'linked' && !r.matchedTo && !r.linkedTo);
    }
    if (dateStatusFilter === 'paired') {
      return activeDateData.rows.filter(r => r.status === 'matched' || r.status === 'linked' || !!r.matchedTo || !!r.linkedTo);
    }
    return activeDateData.rows;
  }, [activeDateData, dateStatusFilter]);

  const validApiData = useMemo(() => {
    return apiData.filter(isPaidApiItem);
  }, [apiData]);

  // Indeks terpusat O(1) pencocokan Bukti API terhadap bankRows & allReports (menggantikan scan berulang O(N*M*K))
  const apiMatchMap = useMemo(() => {
    const resultMap = new Map();
    if (!validApiData || validApiData.length === 0) return resultMap;

    const extractDriveId = (u) => {
      if (!u || typeof u !== 'string' || u.startsWith('data:')) return '';
      const m = u.match(/[-\w]{25,}/);
      return m ? m[0] : '';
    };

    const bankById = new Map();
    const bankByApiRef = new Map();
    const bankByExactUrl = new Map();
    const bankByDriveId = new Map();
    const bankLongUrls = [];

    const registerBankUrl = (urlVal, row) => {
      if (!urlVal || typeof urlVal !== 'string') return;
      const t = urlVal.trim();
      if (t.length < 5) return;
      if (!bankByExactUrl.has(t)) bankByExactUrl.set(t, row);
      if (!t.startsWith('data:')) {
        const dId = extractDriveId(t);
        if (dId && !bankByDriveId.has(dId)) bankByDriveId.set(dId, row);
        if (t.length > 25) bankLongUrls.push({ url: t, row });
      }
    };

    for (let i = 0; i < bankRows.length; i++) {
      const r = bankRows[i];
      if (!r || (r.status !== 'matched' && r.status !== 'linked')) continue;
      if (r.id) bankById.set(r.id, r);
      if (r.apiRefId) {
        const k = String(r.apiRefId);
        if (!bankByApiRef.has(k)) bankByApiRef.set(k, r);
      }
      if (Array.isArray(r.apiRefIds)) {
        for (let j = 0; j < r.apiRefIds.length; j++) {
          const k = String(r.apiRefIds[j]);
          if (k && !bankByApiRef.has(k)) bankByApiRef.set(k, r);
        }
      }
      registerBankUrl(r.proofUrl, r);
      registerBankUrl(r.linkedTo?.proofUrl, r);
      registerBankUrl(r.transferProof, r);
    }

    const repByApiRef = new Map();
    const repByExactUrl = new Map();
    const repByDriveId = new Map();
    const repLongUrls = [];

    const resolveActiveBankRow = (activeItem) => {
      if (activeItem.bankMatchRowId && bankById.has(activeItem.bankMatchRowId)) {
        return bankById.get(activeItem.bankMatchRowId);
      }
      if (Array.isArray(activeItem.bankMatchRowIds)) {
        for (let j = 0; j < activeItem.bankMatchRowIds.length; j++) {
          if (bankById.has(activeItem.bankMatchRowIds[j])) return bankById.get(activeItem.bankMatchRowIds[j]);
        }
      }
      if (Array.isArray(activeItem.bankAllocations)) {
        for (let j = 0; j < activeItem.bankAllocations.length; j++) {
          const rid = activeItem.bankAllocations[j]?.bankRowId;
          if (rid && bankById.has(rid)) return bankById.get(rid);
        }
      }
      return null;
    };

    const registerReportUrl = (urlVal, entry) => {
      if (!urlVal || typeof urlVal !== 'string') return;
      const t = urlVal.trim();
      if (t.length < 5) return;
      if (!repByExactUrl.has(t)) repByExactUrl.set(t, entry);
      if (!t.startsWith('data:')) {
        const dId = extractDriveId(t);
        if (dId && !repByDriveId.has(dId)) repByDriveId.set(dId, entry);
        if (t.length > 25) repLongUrls.push({ url: t, entry });
      }
    };

    if (allReports) {
      const ymds = Object.keys(allReports);
      for (let i = 0; i < ymds.length; i++) {
        const ymd = ymds[i];
        const dayData = allReports[ymd];
        if (!dayData) continue;
        const types = Object.keys(dayData);
        for (let t = 0; t < types.length; t++) {
          const typeData = dayData[types[t]];
          if (!typeData || !Array.isArray(typeData.activeItems)) continue;
          for (let k = 0; k < typeData.activeItems.length; k++) {
            const activeItem = typeData.activeItems[k];
            if (!activeItem || !activeItem.bankMatched) continue;
            const linkedRow = resolveActiveBankRow(activeItem);
            if (!linkedRow) continue;
            const entry = { isMatched: true, reportItem: activeItem, reportDate: ymd, matchedRow: linkedRow };
            if (activeItem.apiRefId) {
              const idKey = String(activeItem.apiRefId);
              if (!repByApiRef.has(idKey)) repByApiRef.set(idKey, entry);
            }
            if (Array.isArray(activeItem.bankAllocations)) {
              for (let a = 0; a < activeItem.bankAllocations.length; a++) {
                const baRef = activeItem.bankAllocations[a]?.apiRefId;
                if (baRef) {
                  const idKey = String(baRef);
                  if (!repByApiRef.has(idKey)) repByApiRef.set(idKey, entry);
                }
              }
            }
            if (activeItem.proofUrl) registerReportUrl(activeItem.proofUrl, entry);
            if (typeData.formData) {
              let itemKey = activeItem.catId + '_' + (activeItem.itemId || activeItem.id);
              if (activeItem.itemDate) itemKey += '_date_' + activeItem.itemDate;
              if (activeItem.itemNote) {
                let h = 0;
                for (let j = 0; j < activeItem.itemNote.length; j++) {
                  h = ((h << 5) - h) + activeItem.itemNote.charCodeAt(j);
                  h = h & h;
                }
                itemKey += '_note_' + Math.abs(h);
              }
              const formUrl = typeData.formData[itemKey + '_buktiUrl'];
              if (formUrl) registerReportUrl(formUrl, entry);
            }
          }
        }
      }
    }

    for (let i = 0; i < validApiData.length; i++) {
      const item = validApiData[i];
      const itemId = String(item.id || '');
      const urls = [
        item.buktiTransferUrl,
        item.buktiTransferDocUrl,
        item.pksDriveUrl,
        item.fileUrl,
        item.url
      ].filter(u => typeof u === 'string' && u.trim().length > 0).map(u => u.trim());

      // 1. Cek langsung pada indeks mutasi bank
      let matchedRow = (itemId && bankByApiRef.get(itemId)) || null;
      if (!matchedRow) {
        for (let uIdx = 0; uIdx < urls.length; uIdx++) {
          const u = urls[uIdx];
          if (bankByExactUrl.has(u)) { matchedRow = bankByExactUrl.get(u); break; }
          if (!u.startsWith('data:')) {
            const dId = extractDriveId(u);
            if (dId && bankByDriveId.has(dId)) { matchedRow = bankByDriveId.get(dId); break; }
            if (u.length > 25) {
              const subHit = bankLongUrls.find(b => b.url.includes(u) || u.includes(b.url));
              if (subHit) { matchedRow = subHit.row; break; }
            }
          }
        }
      }
      if (matchedRow) {
        resultMap.set(itemId, { isMatched: true, matchedRow });
        continue;
      }

      // 2. Cek pada indeks laporan STSU yang sudah bankMatched
      let repEntry = (itemId && repByApiRef.get(itemId)) || null;
      if (!repEntry) {
        for (let uIdx = 0; uIdx < urls.length; uIdx++) {
          const u = urls[uIdx];
          if (repByExactUrl.has(u)) { repEntry = repByExactUrl.get(u); break; }
          if (!u.startsWith('data:')) {
            const dId = extractDriveId(u);
            if (dId && repByDriveId.has(dId)) { repEntry = repByDriveId.get(dId); break; }
            if (u.length > 25) {
              const subHit = repLongUrls.find(b => b.url.includes(u) || u.includes(b.url));
              if (subHit) { repEntry = subHit.entry; break; }
            }
          }
        }
      }
      resultMap.set(itemId, repEntry || { isMatched: false });
    }

    return resultMap;
  }, [validApiData, bankRows, allReports]);

  // Lookup O(1) pencocokan Bukti API
  const getMatchedInfoForApi = (item) => {
    if (!item) return { isMatched: false };
    return apiMatchMap.get(String(item.id || '')) || { isMatched: false };
  };

  const matchedApiCount = useMemo(() => {
    let count = 0;
    for (let i = 0; i < validApiData.length; i++) {
      if (apiMatchMap.get(String(validApiData[i]?.id || ''))?.isMatched) count++;
    }
    return count;
  }, [validApiData, apiMatchMap]);

  const displayedApiData = useMemo(() => {
    if (apiFilterStatus === 'matched') return validApiData.filter(item => apiMatchMap.get(String(item?.id || ''))?.isMatched);
    if (apiFilterStatus === 'unmatched') return validApiData.filter(item => !apiMatchMap.get(String(item?.id || ''))?.isMatched);
    return validApiData;
  }, [validApiData, apiFilterStatus, apiMatchMap]);

  const handleViewProof = (e, url) => {
    e.preventDefault();
    if (!url) return;
    openSafeProofOrUrl(url, 'Bukti Transfer');
  };

  const uniqueBankDates = useMemo(() => {
    if (viewMode !== 'list') return ['Semua'];
    const dates = new Set(bankRows.map(r => {
      if (!r.date) return '';
      const match = r.date.match(/^[A-Za-z]+\s\d{2},\s\d{4}/);
      if (match) return match[0];
      const parts = r.date.split(',');
      if (parts.length > 1) return `${parts[0]}, ${parts[1].trim().split(' ')[0]}`;
      return r.date.split(' ')[0];
    }).filter(Boolean));
    return ['Semua', ...Array.from(dates)];
  }, [viewMode, bankRows]);

  const filteredBankRows = useMemo(() => {
    if (viewMode !== 'list') return [];
    if (selectedBankDates.length === 0 || (selectedBankDates.length === 1 && selectedBankDates[0] === 'Semua')) return bankRows;
    return bankRows.filter(r => selectedBankDates.some(d => isRowMatchingDate(r, d)));
  }, [viewMode, bankRows, selectedBankDates]);
  
  const [listVisibleGroupLimit, setListVisibleGroupLimit] = useState(10);

  useEffect(() => {
    setListVisibleGroupLimit(10);
  }, [selectedBankDates, viewMode]);

  const groupedBankRows = useMemo(() => {
    if (viewMode !== 'list') return [];
    const groups = {};
    filteredBankRows.forEach(r => {
      let d = r.date;
      const match = r.date.match(/^[A-Za-z]+\s\d{2},\s\d{4}/);
      if (match) d = match[0];
      else {
        const parts = r.date.split(',');
        if (parts.length > 1) d = `${parts[0]}, ${parts[1].trim().split(' ')[0]}`;
        else d = r.date.split(' ')[0];
      }
      if (!groups[d]) groups[d] = { total: 0, rows: [] };
      groups[d].rows.push(r);
      groups[d].total += (Number(r.amount) || 0);
    });
    return Object.entries(groups).sort((a,b) => new Date(b[0]) - new Date(a[0]));
  }, [viewMode, filteredBankRows]);

  const visibleGroupedBankRows = useMemo(
    () => groupedBankRows.slice(0, listVisibleGroupLimit),
    [groupedBankRows, listVisibleGroupLimit]
  );

  // Modal State
  const [splitModal, setSplitModal] = useState({ isOpen: false, bankRow: null, allocations: [] });
  const [linkModal, setLinkModal] = useState({ isOpen: false, bankRow: null });
  const [linkModalFilterDate, setLinkModalFilterDate] = useState('Semua');
  const [linkModalCalendarMonth, setLinkModalCalendarMonth] = useState(() => new Date());
  const [isLinkCalendarCollapsed, setIsLinkCalendarCollapsed] = useState(false);
  const [isMultiLinkMode, setIsMultiLinkMode] = useState(false);
  const [multiSelectedTargets, setMultiSelectedTargets] = useState([]);

  const isRowClosed = (r) => {
    if (typeof isMonthClosed !== 'function' || !r) return false;
    if (isMonthClosed(r.date)) return true;
    if (r.linkedTo?.date && isMonthClosed(r.linkedTo.date)) return true;
    if (Array.isArray(r.linkedTo?.dates) && r.linkedTo.dates.some(d => isMonthClosed(d))) return true;
    if (Array.isArray(r.linkedTo?.items) && r.linkedTo.items.some(it => isMonthClosed(it.date))) return true;
    if (Array.isArray(r.inputBaruAllocations) && r.inputBaruAllocations.some(a => isMonthClosed(a.date))) return true;
    return false;
  };

  const fetchApiFasilitas = async () => {
    if (!apiDate) {
      alert("Silakan pilih tanggal terlebih dahulu agar data spesifik dan penarikan lebih cepat.");
      return;
    }
    setLoadingApi(true);
    try {
      const url = `https://sistem-informasi-ragunan.vercel.app/api/fasilitas?date=${apiDate}`;
      const res = await fetch(url);
      const fasRes = await res.json();
      
      if (fasRes && fasRes.data && fasRes.data.length > 0) {
        const newFasilitas = fasRes.data.map(d => ({...d, source: 'Fasilitas'})).filter(isPaidApiItem);
        mergeApiItemsIntoGlobalCache(newFasilitas, 'Fasilitas');
        setApiData(prev => [...prev.filter(d => d.source !== 'Fasilitas' && isPaidApiItem(d)), ...newFasilitas]);
        alert(`Berhasil memuat ${newFasilitas.length} transaksi Fasilitas terverifikasi (tanggal ${apiDate}).`);
      } else {
        alert(`Tidak ada data bukti transfer Fasilitas untuk tanggal ${apiDate}.`);
      }
    } catch(e) {
      console.error("API Fasilitas error:", e);
      alert("Gagal menarik data Fasilitas dari API. Pastikan endpoint aktif dan bisa diakses.");
    }
    setLoadingApi(false);
  };

  const fetchApiPromo = async () => {
    if (!apiDate) {
      alert("Silakan pilih tanggal terlebih dahulu agar data spesifik dan penarikan lebih cepat.");
      return;
    }
    setLoadingApi(true);
    try {
      const url = `https://sistem-informasi-ragunan.vercel.app/api/promo?date=${apiDate}`;
      const res = await fetch(url);
      const proRes = await res.json();
      
      if (proRes && proRes.data && proRes.data.length > 0) {
        const newPromo = proRes.data.map(d => ({...d, source: 'Promo'})).filter(isPaidApiItem);
        mergeApiItemsIntoGlobalCache(newPromo, 'Promo');
        setApiData(prev => [...prev.filter(d => d.source !== 'Promo' && isPaidApiItem(d)), ...newPromo]);
        alert(`Berhasil memuat ${newPromo.length} transaksi Promo terverifikasi (tanggal ${apiDate}).`);
      } else {
        alert(`Tidak ada data bukti transfer Promo untuk tanggal ${apiDate}.`);
      }
    } catch(e) {
      console.error("API Promo error:", e);
      alert("Gagal menarik data Promo dari API. Pastikan endpoint aktif dan bisa diakses.");
    }
    setLoadingApi(false);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if(!file) return;
    Papa.parse(file, {
      header: false,
      skipEmptyLines: true,
      complete: (results) => {
        const formattedRows = [];
        let rowIdx = 0;

        results.data.forEach((row) => {
          if (!row || row.length < 4) return;
          const possibleDate = (row[2] || '').trim();
          const possibleDesc = (row[3] || '').trim();
          let possibleAmount = 0;
          const uangMasukCell = (row[5] || '').trim();
          
          if (uangMasukCell) {
            let s = String(uangMasukCell).trim();
            let val = 0;
            if (s.includes('.') && s.includes(',')) {
              let lastDot = s.lastIndexOf('.');
              let lastComma = s.lastIndexOf(',');
              if (lastComma > lastDot) s = s.substring(0, lastComma).replace(/[^0-9-]/g, '');
              else s = s.substring(0, lastDot).replace(/[^0-9-]/g, '');
            } else if (s.includes(',')) {
              let parts = s.split(',');
              if (parts[parts.length-1].length === 2) s = parts[0].replace(/[^0-9-]/g, '');
              else s = s.replace(/[^0-9-]/g, '');
            } else if (s.includes('.')) {
              let parts = s.split('.');
              if (parts[parts.length-1].length === 2) s = parts[0].replace(/[^0-9-]/g, '');
              else s = s.replace(/[^0-9-]/g, '');
            } else {
              s = s.replace(/[^0-9-]/g, '');
            }
            val = parseFloat(s) || 0;
            if (val > 0) possibleAmount = val;
          }
          
          if (possibleAmount > 0) {
            formattedRows.push({
              id: `bank_${rowIdx++}`,
              date: possibleDate || 'Tanpa Tanggal',
              description: possibleDesc || 'Tanpa Keterangan',
              amount: possibleAmount,
              status: 'pending'
            });
          }
        });

        if (formattedRows.length === 0) {
          alert("Gagal membaca CSV. Pastikan file berisi mutasi dengan angka Rupiah yang benar (contoh: 1.000.000).");
          e.target.value = null;
          return;
        }
        
        const currentRows = Array.isArray(bankRows) ? bankRows : [];
        const combined = [...currentRows];
        let newAdded = 0;
        let skippedClosed = 0;

        const clean = (s) => (s || '').replace(/\s+/g, ' ').trim().toLowerCase();

        formattedRows.forEach((r, idx) => {
          const rowYmd = parseYmd(r.date);
          if (typeof isMonthClosed === 'function' && (isMonthClosed(r.date) || (rowYmd && isMonthClosed(rowYmd)))) {
            skippedClosed++;
            return;
          }
          const isDup = combined.some(existing => 
            clean(existing.date) === clean(r.date) && 
            Number(existing.amount) === Number(r.amount) && 
            clean(existing.description) === clean(r.description)
          );
          if (!isDup) {
            combined.push({
              ...r,
              id: `bank_${Date.now()}_${idx}`
            });
            newAdded++;
          }
        });

        if (newAdded === 0 && skippedClosed > 0) {
          e.target.value = null;
          alert(`File CSV tidak dimuat:\nSeluruh ${skippedClosed} data mutasi pada file CSV berada pada periode yang telah TUTUP BUKU.`);
          return;
        }

        // Pertahankan seluruh mutasi lintas bulan/tahun tanpa pemotongan batas 2.000 baris
        // (Partisi bulanan Firestore & IndexedDB lokal menangani puluhan ribu mutasi dengan aman)
        const finalRows = combined;

        if (onSaveBankRows) {
          onSaveBankRows(finalRows);
        } else {
          setBankRows(finalRows);
        }

        e.target.value = null;
        let msg = `Berhasil memuat file CSV!\n${newAdded} data mutasi baru ditambahkan (Total: ${finalRows.length} mutasi).\nData langsung disimpan permanen ke Cloud.`;
        if (skippedClosed > 0) {
          msg += `\n\nCatatan: ${skippedClosed} data mutasi dilewati karena berada pada periode TUTUP BUKU.`;
        }
        alert(msg);
      }
    });
  };

  // ==============================================================
  // 🔴 OPERASI PENGHAPUSAN MUTASI BANK FLEKSIBEL (SATUAN / PER TANGGAL / SEMUA)
  // ==============================================================
  const handleDeleteSingleRow = (rowToDelete) => {
    if (!rowToDelete) return;
    if (isRowClosed(rowToDelete)) {
      alert("Periode tanggal mutasi ini telah TUTUP BUKU. Baris mutasi tidak dapat dihapus.");
      return;
    }
    const confirmMsg = `Hapus baris mutasi bank ini?\n\nTanggal: ${rowToDelete.date}\nKeterangan: ${rowToDelete.description}\nNominal: Rp ${formatRp(rowToDelete.amount)}\n\n(Catatan: Data input laporan STSU harian tetap aman tersimpan).`;
    if (window.confirm(confirmMsg)) {
      const updated = bankRows.filter(r => r.id !== rowToDelete.id);
      if (onSaveBankRows) onSaveBankRows(updated);
      else setBankRows(updated);
    }
  };

  const handleDeleteDateGroup = (targetDateStr) => {
    if (!targetDateStr) return;
    if (typeof isMonthClosed === 'function' && isMonthClosed(targetDateStr)) {
      alert(`Periode tanggal ${targetDateStr} telah TUTUP BUKU. Data mutasi bank tidak dapat dihapus.`);
      return;
    }
    
    // Cari seluruh baris mutasi bank yang tanggalnya cocok
    const matchingRows = bankRows.filter(r => isRowMatchingDate(r, targetDateStr));
    const count = matchingRows.length;
    
    if (count === 0) {
      alert(`Tidak ada mutasi bank yang ditemukan untuk tanggal ${targetDateStr}.`);
      return;
    }

    const hasClosedPair = matchingRows.some(r => isRowClosed(r));
    if (hasClosedPair) {
      alert(`Sebagian mutasi pada tanggal ${targetDateStr} terhubung ke laporan pada periode TUTUP BUKU. Penghapusan dibatalkan.`);
      return;
    }

    const displayDate = (typeof targetDateStr === 'string' && targetDateStr.match(/^\d{4}-\d{2}-\d{2}$/)) 
      ? formatDateIndo(targetDateStr) 
      : targetDateStr;

    const confirmMsg = `Hapus seluruh ${count} data mutasi bank untuk tanggal ${displayDate}?\n\n(Catatan: Data input laporan STSU harian tetap aman tersimpan).`;
    
    if (window.confirm(confirmMsg)) {
      const matchIds = new Set(matchingRows.map(r => r.id));
      const updated = bankRows.filter(r => !matchIds.has(r.id) && !isRowMatchingDate(r, targetDateStr));
      
      if (onSaveBankRows) onSaveBankRows(updated);
      else setBankRows(updated);
      
      if (selectedBankDates.includes(targetDateStr)) {
        setSelectedBankDates(prev => prev.filter(d => d !== targetDateStr));
      }
    }
  };

  const handleDeleteFilteredDates = () => {
    const activeDates = selectedBankDates.filter(d => d && d !== 'Semua');
    if (activeDates.length === 0) {
      alert("Pilih tanggal mutasi pada filter terlebih dahulu untuk menghapus mutasi pada tanggal tersebut.");
      return;
    }
    if (typeof isMonthClosed === 'function' && activeDates.some(d => isMonthClosed(d))) {
      alert("Salah satu atau lebih tanggal mutasi yang dipilih telah TUTUP BUKU. Penghapusan dibatalkan.");
      return;
    }
    const matchingRows = bankRows.filter(r => activeDates.some(d => isRowMatchingDate(r, d)));
    const count = matchingRows.length;
    
    const confirmMsg = `Hapus seluruh ${count} data mutasi bank pada tanggal terpilih (${activeDates.join(', ')})?\n\n(Catatan: Data input laporan STSU harian tetap aman tersimpan).`;
    if (window.confirm(confirmMsg)) {
      const matchIds = new Set(matchingRows.map(r => r.id));
      const updated = bankRows.filter(r => !matchIds.has(r.id) && !activeDates.some(d => isRowMatchingDate(r, d)));
      if (onSaveBankRows) onSaveBankRows(updated);
      else setBankRows(updated);
      setSelectedBankDates([]);
    }
  };

  const handleToolbarDelete = () => {
    const isDateFiltered = selectedBankDates.length > 0 && selectedBankDates[0] !== 'Semua';
    if (isDateFiltered) {
      handleDeleteFilteredDates();
    } else {
      if (typeof isMonthClosed === 'function' && bankRows.some(r => isMonthClosed(r.date))) {
        alert("Terdapat data mutasi pada periode yang telah TUTUP BUKU. Seluruh mutasi tidak dapat dibersihkan sekaligus.");
        return;
      }
      if (window.confirm(`Hapus SEMUA data CSV mutasi bank (${bankRows.length} data mutasi)?\n\nPeringatan: Seluruh data mutasi di semua tanggal akan dibersihkan.`)) {
        if (onSaveBankRows) onSaveBankRows([]);
        else setBankRows([]);
      }
    }
  };

  const openSplitModal = (row) => {
    if (isRowClosed(row)) {
      alert("Periode tanggal mutasi ini telah TUTUP BUKU (Terkunci). Alokasi mutasi tidak dapat diubah.");
      return;
    }
    setSplitModal({
      isOpen: true,
      bankRow: row,
      allocations: [{ id: Date.now(), categoryId: '', itemId: '', apiRefId: '', amount: row.amount, targetDate: parseYmd(row.date) || selectedDate || new Date().toISOString().split('T')[0] }]
    });
  };

  const addAllocation = () => {
    setSplitModal(prev => ({
      ...prev,
      allocations: [...prev.allocations, { id: Date.now(), categoryId: '', itemId: '', apiRefId: '', amount: 0, targetDate: parseYmd(prev.bankRow?.date) || selectedDate || new Date().toISOString().split('T')[0] }]
    }));
  };

  const updateAllocation = (id, field, value) => {
    setSplitModal(prev => ({
      ...prev,
      allocations: prev.allocations.map(a => a.id === id ? { ...a, [field]: value } : a)
    }));
  };

  const removeAllocation = (id) => {
    setSplitModal(prev => ({
      ...prev,
      allocations: prev.allocations.filter(a => a.id !== id)
    }));
  };

  const saveSplit = () => {
    const totalAllocated = splitModal.allocations.reduce((sum, a) => sum + Number(a.amount || 0), 0);
    const bankRowAmount = Number(splitModal.bankRow?.amount || 0);
    if (Math.round(totalAllocated) !== Math.round(bankRowAmount)) {
      alert(`Total alokasi (Rp ${formatRp(totalAllocated)}) tidak sama dengan nominal bank (Rp ${formatRp(bankRowAmount)})`);
      return;
    }

    const hasEmptyCat = splitModal.allocations.some(a => !a.categoryId);
    if (hasEmptyCat) {
      alert("Silakan pilih setidaknya Kategori (Dropdown Pertama) untuk setiap alokasi.");
      return;
    }

    const hasClosedAlloc = splitModal.allocations.some(a => {
      const aYmd = a.targetDate || parseYmd(splitModal.bankRow?.date);
      return typeof isMonthClosed === 'function' && (isMonthClosed(aYmd) || isMonthClosed(splitModal.bankRow?.date));
    });
    if (hasClosedAlloc) {
      alert("Salah satu tanggal alokasi atau periode mutasi berada pada periode yang telah TUTUP BUKU. Alokasi tidak dapat disimpan.");
      return;
    }
    
    const cleanAllocations = splitModal.allocations.map(a => {
      const matchedApi = a.apiRefId
        ? (apiData.find(d => String(d.id) === String(a.apiRefId)) || cachedApiById.get(String(a.apiRefId)))
        : null;
      const proofUrl = a.proofUrl || matchedApi?.buktiTransferUrl || matchedApi?.buktiTransferDocUrl || matchedApi?.pksDriveUrl || matchedApi?.fileUrl || matchedApi?.url || '';
      return {
        ...a,
        amount: Number(a.amount || 0),
        proofUrl: proofUrl,
        tenant: a.tenant || matchedApi?.nama_penyewa || matchedApi?.namaPerusahaan || '',
        location: a.location || matchedApi?.lokasi_sewa || matchedApi?.namaProduk || '',
        tanggalSewa: a.tanggalSewa || matchedApi?.tanggal_sewa || matchedApi?.tanggalPemakaian || ''
      };
    });

    const targetRow = { ...splitModal.bankRow };
    const firstProof = cleanAllocations.find(a => a.proofUrl)?.proofUrl || targetRow.proofUrl || '';
    if (firstProof) targetRow.proofUrl = firstProof;
    const currentApis = Array.isArray(apiData) ? apiData : [];

    // 🔴 1. TUTUP MODAL SEKETIKA (0ms) - Bebas macet, UI langsung tertutup seketika
    setSplitModal({ isOpen: false, bankRow: null, allocations: [] });

    // 🔴 2. Eksekusi penyimpanan data secara aman
    if (onSaveRekon) {
      try {
        onSaveRekon(targetRow, cleanAllocations, currentApis);
      } catch (err) {
        console.error("Error calling onSaveRekon:", err);
      }
    }
  };

  const getItemsForCategory = (catId) => {
    const cat = categories.find(c => c.id === catId);
    return cat ? cat.items : [];
  };

  const uniqueDashboardDates = useMemo(() => {
    if (!linkModal.isOpen || !allReports) return [];
    return Object.keys(allReports).sort((a, b) => new Date(b) - new Date(a));
  }, [linkModal.isOpen, allReports]);

  const unlinkedItems = useMemo(() => {
    const groups = [];
    if (!linkModal.isOpen || !allReports) return groups;
    const catNameMap = new Map((categories || []).map(c => [c.id, c.name]));
    
    Object.entries(allReports).forEach(([date, dayData]) => {
      // 🔒 Jika tanggal berada dalam periode TUTUP BUKU, jangan masukkan ke daftar belum dipasangkan
      if (typeof isMonthClosed === 'function' && isMonthClosed(date)) return;

      Object.keys(dayData || {}).forEach(type => {
        if (dayData[type] && dayData[type].activeItems) {
          const typeGroups = {};
          
          dayData[type].activeItems.forEach((item, idx) => {
            if (!item.bankMatched) {
              let itemKey = `${item.catId}_${item.itemId || item.id}`;
              if (item.isSusulan) itemKey += `_susulan_${item.validDate}`;
              if (item.itemDate) itemKey += `_date_${item.itemDate}`;
              if (item.itemNote) {
                let h = 0; for(let i=0;i<item.itemNote.length;i++){ h=((h<<5)-h)+item.itemNote.charCodeAt(i); h=h&h; }
                itemKey += `_note_${Math.abs(h)}`;
              }
              const nominal = dayData[type].formData?.[itemKey] || 0;
              
              if (nominal > 0) {
                let groupKey = '';
                let groupName = catNameMap.get(item.catId) || item.catId;
                
                if (type === 'utama') {
                  groupKey = `${item.catId}_${item.isSusulan ? 'susulan' : 'normal'}_${item.validDate || ''}`;
                } else {
                  groupKey = `${item.catId}_${item.itemDate || ''}_${item.itemNote ? item.itemNote.trim() : ''}`;
                }
                
                if (!typeGroups[groupKey]) {
                  typeGroups[groupKey] = {
                    date,
                    type,
                    catId: item.catId || '',
                    groupKey,
                    name: groupName,
                    nominal: 0,
                    itemIndices: [],
                    isSusulan: type === 'utama' && Boolean(item.isSusulan),
                    validDate: item.validDate || '',
                    note: item.itemNote || ''
                  };
                }
                
                typeGroups[groupKey].nominal += nominal;
                typeGroups[groupKey].itemIndices.push(idx);
              }
            }
          });
          
          Object.values(typeGroups).forEach(g => {
            if (g.nominal > 0) groups.push(g);
          });
        }
      });
    });
    return groups.sort((a,b) => new Date(b.date) - new Date(a.date));
  }, [linkModal.isOpen, allReports, categories, isMonthClosed]);

  // Indeks O(1) seluruh item allReports yang berstatus bankMatched agar renderRow tidak men-scan 365 hari per baris mutasi
  const matchedReportIndexForRows = useMemo(() => {
    const byRowId = new Map();
    const byDateAmount = new Map();
    const byDateItemFullKey = new Map();
    const catById = new Map((categories || []).map(c => [c.id, c]));

    const pushTo = (map, key, entry) => {
      if (!key) return;
      let list = map.get(key);
      if (!list) {
        list = [];
        map.set(key, list);
      }
      list.push(entry);
    };

    if (allReports) {
      const ymds = Object.keys(allReports);
      for (let i = 0; i < ymds.length; i++) {
        const ymd = ymds[i];
        const dayData = allReports[ymd];
        if (!dayData || typeof dayData !== 'object') continue;
        const types = Object.keys(dayData);
        for (let t = 0; t < types.length; t++) {
          const typeData = dayData[types[t]];
          if (!typeData || !Array.isArray(typeData.activeItems)) continue;
          for (let k = 0; k < typeData.activeItems.length; k++) {
            const item = typeData.activeItems[k];
            if (!item || !item.bankMatched) continue;
            const itemFullKey = `${item.catId}_${item.itemId || item.id}`;
            const entry = { ymd, typeData, item, itemFullKey };

            if (item.bankMatchRowId) pushTo(byRowId, item.bankMatchRowId, entry);
            if (item.originBankRowId && item.originBankRowId !== item.bankMatchRowId) {
              pushTo(byRowId, item.originBankRowId, entry);
            }
            if (Array.isArray(item.bankMatchRowIds)) {
              for (let r = 0; r < item.bankMatchRowIds.length; r++) {
                pushTo(byRowId, item.bankMatchRowIds[r], entry);
              }
            }
            if (Array.isArray(item.bankAllocations)) {
              for (let a = 0; a < item.bankAllocations.length; a++) {
                const ba = item.bankAllocations[a];
                if (!ba) continue;
                if (ba.bankRowId) pushTo(byRowId, ba.bankRowId, entry);
                const baAmt = Number(ba.amount || 0);
                if (ba.bankDate && baAmt > 0) {
                  pushTo(byDateAmount, `${ba.bankDate}|${baAmt}`, entry);
                }
              }
            }
            const origAmt = Number(item.originBankAllocAmount || 0);
            if (origAmt > 0) {
              if (item.bankMatchDate) pushTo(byDateAmount, `${item.bankMatchDate}|${origAmt}`, entry);
              if (item.originBankDate && item.originBankDate !== item.bankMatchDate) {
                pushTo(byDateAmount, `${item.originBankDate}|${origAmt}`, entry);
              }
            }
            pushTo(byDateItemFullKey, `${ymd}|${itemFullKey}`, entry);
          }
        }
      }
    }

    return { byRowId, byDateAmount, byDateItemFullKey, catById };
  }, [allReports, categories]);

  // Data tanggal H-0, H-1, H-2 untuk modal link
  const linkBankDates = useMemo(() => {
    if (!linkModal.bankRow) return { h0: '', h1: '', h2: '' };
    const rowYmd = parseYmd(linkModal.bankRow.date);
    if (!rowYmd) return { h0: '', h1: '', h2: '' };
    const parts = rowYmd.split('-');
    if (parts.length !== 3) return { h0: '', h1: '', h2: '' };
    
    const d0 = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const d1 = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    d1.setDate(d1.getDate() - 1);
    const d2 = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    d2.setDate(d2.getDate() - 2);

    const fmt = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    return {
      h0: fmt(d0),
      h1: fmt(d1),
      h2: fmt(d2)
    };
  }, [linkModal.bankRow]);

  const getCandidateUid = (it) => `${it?.date || ''}__${it?.type || ''}__${it?.groupKey || ''}`;

  const multiSelectedTotal = useMemo(() => {
    return multiSelectedTargets.reduce((sum, it) => sum + (Number(it?.nominal) || 0), 0);
  }, [multiSelectedTargets]);

  const multiRemainingNeeded = useMemo(() => {
    const bankAmount = Number(linkModal.bankRow?.amount || 0);
    return Math.max(0, bankAmount - multiSelectedTotal);
  }, [linkModal.bankRow, multiSelectedTotal]);

  const exactRemainingCandidates = useMemo(() => {
    if (!isMultiLinkMode || multiRemainingNeeded <= 0) return [];
    const selectedSet = new Set(multiSelectedTargets.map(getCandidateUid));
    return unlinkedItems.filter(it => !selectedSet.has(getCandidateUid(it)) && Number(it.nominal || 0) === multiRemainingNeeded);
  }, [isMultiLinkMode, multiRemainingNeeded, unlinkedItems, multiSelectedTargets]);

  // Kalender matriks bulan aktif di linkModal
  const linkModalCalendar = useMemo(() => {
    const year = linkModalCalendarMonth.getFullYear();
    const month = linkModalCalendarMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 = Minggu
    const blanks = Array.from({ length: firstDayIndex }, (_, i) => i);
    const selectedSet = new Set(multiSelectedTargets.map(getCandidateUid));
    
    // Index unlinkedItems berdasarkan tanggal
    const itemsByDate = {};
    unlinkedItems.forEach(item => {
      if (!itemsByDate[item.date]) {
        itemsByDate[item.date] = { count: 0, nominal: 0, items: [] };
      }
      itemsByDate[item.date].count += 1;
      itemsByDate[item.date].nominal += (Number(item.nominal) || 0);
      itemsByDate[item.date].items.push(item);
    });

    const bankAmount = Number(linkModal.bankRow?.amount || 0);
    const targetToHighlight = (isMultiLinkMode && multiRemainingNeeded > 0) ? multiRemainingNeeded : bankAmount;

    const days = Array.from({ length: daysInMonth }, (_, i) => {
      const dNum = i + 1;
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
      const data = itemsByDate[dateStr] || null;
      const hasExactMatch = data
        ? data.items.some(it => !(isMultiLinkMode && selectedSet.has(getCandidateUid(it))) && Number(it.nominal || 0) === targetToHighlight)
        : false;
      const isDateClosed = typeof isMonthClosed === 'function' && isMonthClosed(dateStr);
      return {
        day: dNum,
        dateStr,
        hasData: !!data,
        count: data ? data.count : 0,
        nominal: data ? data.nominal : 0,
        hasExactMatch,
        isClosed: isDateClosed,
        isH1: dateStr === linkBankDates.h1,
        isH2: dateStr === linkBankDates.h2,
        isH0: dateStr === linkBankDates.h0
      };
    });

    return { blanks, days, itemsByDate, year, month };
  }, [linkModalCalendarMonth, unlinkedItems, linkBankDates, linkModal.bankRow, isMonthClosed, isMultiLinkMode, multiRemainingNeeded, multiSelectedTargets]);

  const prevLinkMonth = () => {
    setLinkModalCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };
  const nextLinkMonth = () => {
    setLinkModalCalendarMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };
  const jumpToBankMonth = () => {
    if (linkModal.bankRow) {
      const rowYmd = parseYmd(linkModal.bankRow.date);
      if (rowYmd) {
        const parts = rowYmd.split('-');
        if (parts.length === 3) {
          setLinkModalCalendarMonth(new Date(Number(parts[0]), Number(parts[1]) - 1, 1));
        }
      }
    }
  };

  // Daftar item kandidat yang disortir (yang nominalnya cocok / sesuai sisa diutamakan paling atas)
  const candidateItems = useMemo(() => {
    const list = unlinkedItems.filter(item => linkModalFilterDate === 'Semua' || item.date === linkModalFilterDate);
    const bankAmount = Number(linkModal.bankRow?.amount || 0);
    const selectedSet = new Set(multiSelectedTargets.map(getCandidateUid));
    const targetAmt = (isMultiLinkMode && multiRemainingNeeded > 0) ? multiRemainingNeeded : bankAmount;

    return [...list].sort((a, b) => {
      if (isMultiLinkMode) {
        const aSel = selectedSet.has(getCandidateUid(a)) ? 1 : 0;
        const bSel = selectedSet.has(getCandidateUid(b)) ? 1 : 0;
        if (aSel !== bSel) return bSel - aSel;
      }
      const aMatch = Number(a.nominal || 0) === targetAmt ? 1 : 0;
      const bMatch = Number(b.nominal || 0) === targetAmt ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
      return Number(b.nominal || 0) - Number(a.nominal || 0);
    });
  }, [unlinkedItems, linkModalFilterDate, linkModal.bankRow, isMultiLinkMode, multiRemainingNeeded, multiSelectedTargets]);

  const openLinkModal = (row) => {
    if (isRowClosed(row)) {
      alert("Periode tanggal mutasi ini telah TUTUP BUKU (Terkunci). Mutasi tidak dapat dipasangkan.");
      return;
    }
    const rowYmd = parseYmd(row.date);
    let initialFilterDate = 'Semua';
    let targetMonth = new Date();
    const bankAmount = Number(row?.amount || 0);

    if (rowYmd) {
      const parts = rowYmd.split('-');
      if (parts.length === 3) {
        targetMonth = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
      }
      
      // Hitung H-1 (1 hari sebelum mutasi)
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      d.setDate(d.getDate() - 1);
      const h1 = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      
      // Prioritas 1: Cari tanggal yang memiliki item dengan nominal cocok persis di H-1
      const matchInH1 = unlinkedItems.find(item => item.date === h1 && Number(item.nominal || 0) === bankAmount);
      // Prioritas 2: Cari tanggal yang memiliki item dengan nominal cocok persis di tanggal manapun
      const matchAnywhere = unlinkedItems.find(item => Number(item.nominal || 0) === bankAmount);

      if (matchInH1) {
        initialFilterDate = h1;
      } else if (matchAnywhere) {
        initialFilterDate = matchAnywhere.date;
        const mParts = matchAnywhere.date.split('-');
        if (mParts.length === 3) {
          targetMonth = new Date(Number(mParts[0]), Number(mParts[1]) - 1, 1);
        }
      } else {
        const hasH1 = unlinkedItems.some(item => item.date === h1);
        if (hasH1) {
          initialFilterDate = h1;
        } else {
          const hasSameDay = unlinkedItems.some(item => item.date === rowYmd);
          if (hasSameDay) {
            initialFilterDate = rowYmd;
          } else {
            initialFilterDate = 'Semua';
          }
        }
      }
    }
    
    setLinkModalCalendarMonth(targetMonth);
    setLinkModalFilterDate(initialFilterDate);
    setIsLinkCalendarCollapsed(false);
    setIsMultiLinkMode(false);
    setMultiSelectedTargets([]);
    setLinkModal({ isOpen: true, bankRow: row });
  };

  const toggleMultiTarget = (item) => {
    if (!linkModal.bankRow || !item) return;
    if (typeof isMonthClosed === 'function' && isMonthClosed(item.date)) {
      alert("Periode tanggal ini telah TUTUP BUKU.");
      return;
    }
    const uid = getCandidateUid(item);
    const exists = multiSelectedTargets.some(t => getCandidateUid(t) === uid);
    if (exists) {
      setMultiSelectedTargets(prev => prev.filter(t => getCandidateUid(t) !== uid));
      return;
    }
    const bankAmount = Number(linkModal.bankRow.amount || 0);
    const itemAmt = Number(item.nominal || 0);
    if (multiSelectedTotal + itemAmt > bankAmount) {
      alert(`Total pilihan melebihi nominal mutasi bank (Rp ${formatRp(bankAmount)}).`);
      return;
    }
    setMultiSelectedTargets(prev => [...prev, item]);
  };

  const handleConfirmMultiLink = () => {
    if (!linkModal.bankRow || multiSelectedTargets.length === 0) return;
    if (typeof isMonthClosed === 'function' && (isMonthClosed(linkModal.bankRow?.date) || multiSelectedTargets.some(t => isMonthClosed(t.date)))) {
      alert("Periode tanggal ini telah TUTUP BUKU. Tidak dapat memasangkan ke periode yang terkunci.");
      return;
    }
    const bankAmount = Number(linkModal.bankRow.amount || 0);
    if (bankAmount !== multiSelectedTotal) {
      alert(`Pemasangan Gabungan Ditolak!\n\nTotal gabungan terpilih (Rp ${formatRp(multiSelectedTotal)}) BELUM SAMA dengan nominal mutasi bank (Rp ${formatRp(bankAmount)}).\n\nTotal gabungan harus sama persis.`);
      return;
    }
    if (onLinkRekon) {
      onLinkRekon(
        linkModal.bankRow,
        multiSelectedTargets[0].date,
        multiSelectedTargets[0].type,
        {
          ...multiSelectedTargets[0],
          multiTargets: multiSelectedTargets
        }
      );
      setIsMultiLinkMode(false);
      setMultiSelectedTargets([]);
      setLinkModal({ isOpen: false, bankRow: null });
    }
  };

  const handleLink = (targetGroupInfo) => {
    if (!linkModal.bankRow) return;
    if (typeof isMonthClosed === 'function' && (isMonthClosed(targetGroupInfo?.date) || isMonthClosed(linkModal.bankRow?.date))) {
      alert("Periode tanggal ini telah TUTUP BUKU. Tidak dapat memasangkan ke periode yang terkunci.");
      return;
    }
    const bankAmount = Number(linkModal.bankRow.amount || 0);
    const itemAmount = Number(targetGroupInfo?.nominal || 0);

    // Validasi ketat: Nominal mutasi HARUS sama persis dengan nominal dashboard
    if (bankAmount !== itemAmount) {
      alert(`Pemasangan Ditolak!\n\nNominal mutasi bank (Rp ${formatRp(bankAmount)}) TIDAK SAMA dengan nominal dashboard (Rp ${formatRp(itemAmount)}).\n\nPemasangan hanya diperbolehkan jika nominal bernilai sama persis.`);
      return;
    }

    if (onLinkRekon) {
      onLinkRekon(linkModal.bankRow, targetGroupInfo.date, targetGroupInfo.type, targetGroupInfo);
      setIsMultiLinkMode(false);
      setMultiSelectedTargets([]);
      setLinkModal({ isOpen: false, bankRow: null });
    }
  };

  const isFasilitasCat = (cat, catName) => {
    return Boolean((cat && cat.id === 'cat_1') || /fasilitas/i.test(cat?.name || catName || ''));
  };

  const getItemPosFromCatAndItem = (cat, itemId, fallbackItemName = '') => {
    if (cat && Array.isArray(cat.items) && itemId && itemId !== 'direct') {
      const found = cat.items.find(i => String(i.id) === String(itemId));
      if (found && found.name) return found.name;
    }
    return fallbackItemName || '';
  };

  const resolveItemPosFromKey = (itemKey) => {
    if (!itemKey || typeof itemKey !== 'string') return null;
    for (const cat of categories) {
      if (itemKey === cat.id || itemKey.startsWith(cat.id + '_')) {
        const rest = itemKey.slice(cat.id.length + 1);
        let subItem = null;
        if (Array.isArray(cat.items)) {
          const sortedItems = [...cat.items].sort((a, b) => String(b.id).length - String(a.id).length);
          subItem = sortedItems.find(i => rest === i.id || rest.startsWith(i.id + '_'));
        }
        return {
          cat,
          catName: cat.name,
          itemPos: (subItem && subItem.id !== 'direct') ? subItem.name : ''
        };
      }
    }
    return null;
  };

  // 🔴 RENDER BADGE PASANGAN (MENAMPILKAN KATEGORI & ITEM POS KHUSUS PEMAKAIAN FASILITAS TMR)
  const renderMatchedBadge = (row) => {
    let dynamicName = row.linkedTo?.groupName;
    const matchedDetails = [];

    // 1. Jika baris mutasi berstatus 'linked' dengan target grup gabungan (>1 kategori / lintas tanggal)
    if (row.status === 'linked' && Array.isArray(row.linkedTo?.items) && row.linkedTo.items.length > 0) {
      row.linkedTo.items.forEach((linkedIt) => {
        if (!linkedIt || !linkedIt.date) return;
        const foundCat = categories.find(
          c => c.id === linkedIt.catId || String(linkedIt.name || '').toLowerCase().startsWith(String(c.name || '').toLowerCase())
        );
        const baseCatName = foundCat ? foundCat.name : (linkedIt.name || 'Kategori');
        const susLabel = linkedIt.isSusulan && linkedIt.validDate ? ` [Susulan: ${linkedIt.validDate}]` : '';
        const nomLabel = Number(linkedIt.nominal || 0) > 0 ? ` (Rp ${formatRp(linkedIt.nominal)})` : '';
        const finalName = `${baseCatName}${susLabel}${nomLabel}`;

        let proofUrl = row.proofUrl || row.linkedTo.proofUrl || '';
        const linkedItemPosList = [];
        const targetDayDoc = allReports && allReports[linkedIt.date] && allReports[linkedIt.date][linkedIt.type];
        if (targetDayDoc && Array.isArray(targetDayDoc.activeItems)) {
          targetDayDoc.activeItems.forEach(item => {
            if (
              item &&
              item.bankMatched &&
              (!linkedIt.catId || item.catId === linkedIt.catId) &&
              row.id &&
              (item.bankMatchRowId === row.id || (Array.isArray(item.bankMatchRowIds) && item.bankMatchRowIds.includes(row.id)))
            ) {
              let itemKey = `${item.catId}_${item.itemId || item.id}`;
              if (item.itemDate) itemKey += `_date_${item.itemDate}`;
              if (item.itemNote) {
                let h = 0; for(let j=0; j<item.itemNote.length; j++){ h=((h<<5)-h)+item.itemNote.charCodeAt(j); h=h&h; }
                itemKey += `_note_${Math.abs(h)}`;
              }
              const myAlloc = Array.isArray(item.bankAllocations)
                ? item.bankAllocations.find(ba => row.id && ba.bankRowId === row.id)
                : null;
              const hasMultiAllocs = (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 1) || Boolean(item.hadMultipleAllocations);
              if (!proofUrl && !row.manualProofCleared) {
                const pu = myAlloc?.proofUrl || (!hasMultiAllocs && (!myAlloc || myAlloc.proofUrl === undefined) ? (item.proofUrl || targetDayDoc.formData?.[itemKey + '_buktiUrl']) : '');
                if (pu) proofUrl = pu;
              }
              const itemCat = categories.find(c => c.id === item.catId) || foundCat;
              if (isFasilitasCat(itemCat, baseCatName)) {
                const posName = getItemPosFromCatAndItem(itemCat, item.itemId || item.id, item.itemName);
                const posAmt = Number(myAlloc?.amount || targetDayDoc.formData?.[itemKey] || linkedIt.nominal || 0);
                if (posName && !linkedItemPosList.some(x => x.name === posName)) {
                  linkedItemPosList.push({ name: posName, amount: posAmt });
                }
              }
            }
          });
        }
        matchedDetails.push({
          date: linkedIt.date,
          name: finalName,
          amount: Number(linkedIt.nominal || 0),
          itemPosEntries: linkedItemPosList,
          proofUrl
        });
      });
    } else if (row.status === 'linked' && dynamicName && row.linkedTo?.date) {
      const parts = dynamicName.split(',');
      parts.forEach(p => {
        const rpMatch = p.match(/\(Rp\s*([\d\.,\s]+)\)/i);
        const parsedRp = rpMatch ? Number(rpMatch[1].replace(/[^\d]/g, '')) || 0 : 0;
        let cleanName = p.replace(/\s*\(Rp\s*[\d\.,\s]+\)/gi, '').trim();
        const foundCat = categories.find(c => cleanName.toLowerCase().startsWith(c.name.toLowerCase()));
        if (foundCat) cleanName = foundCat.name;
        if (cleanName) {
          let proofUrl = row.proofUrl || row.linkedTo.proofUrl || '';
          const linkedItemPosList = [];
          let linkedCatSum = 0;
          if (allReports && allReports[row.linkedTo.date]) {
            Object.keys(allReports[row.linkedTo.date]).forEach(type => {
              const td = allReports[row.linkedTo.date][type];
              if (td && Array.isArray(td.activeItems)) {
                td.activeItems.forEach(item => {
                  if (item && item.bankMatched && (
                    (row.id && (item.bankMatchRowId === row.id || (Array.isArray(item.bankMatchRowIds) && item.bankMatchRowIds.includes(row.id))))
                  )) {
                    let itemKey = `${item.catId}_${item.itemId || item.id}`;
                    if (item.itemDate) itemKey += `_date_${item.itemDate}`;
                    if (item.itemNote) {
                      let h = 0; for(let j=0; j<item.itemNote.length; j++){ h=((h<<5)-h)+item.itemNote.charCodeAt(j); h=h&h; }
                      itemKey += `_note_${Math.abs(h)}`;
                    }
                    const myAlloc = Array.isArray(item.bankAllocations) ? item.bankAllocations.find(ba => (row.id && ba.bankRowId === row.id)) : null;
                    const hasMultiAllocs = (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 1) || Boolean(item.hadMultipleAllocations);
                    if (!proofUrl && !row.manualProofCleared) {
                      const pu = myAlloc?.proofUrl || (!hasMultiAllocs && (!myAlloc || myAlloc.proofUrl === undefined) ? (item.proofUrl || td.formData?.[itemKey + '_buktiUrl']) : '');
                      if (pu) proofUrl = pu;
                    }
                    const itemCat = categories.find(c => c.id === item.catId) || foundCat;
                    const itAmt = Number(myAlloc?.amount || (!hasMultiAllocs ? (td.formData?.[itemKey] || item.originBankAllocAmount || 0) : 0) || 0);
                    if (!foundCat || item.catId === foundCat.id) {
                      linkedCatSum += itAmt;
                    }
                    if (isFasilitasCat(itemCat, cleanName)) {
                      const posName = getItemPosFromCatAndItem(itemCat, myAlloc?.itemId || item.itemId || item.id, myAlloc?.itemName || item.itemName);
                      if (posName && !linkedItemPosList.some(x => x.name === posName)) {
                        linkedItemPosList.push({ name: posName, amount: itAmt });
                      }
                    }
                  }
                });
              }
            });
          }
          matchedDetails.push({
            date: row.linkedTo.date,
            name: cleanName,
            amount: parsedRp || linkedCatSum || 0,
            itemPosEntries: linkedItemPosList,
            proofUrl: proofUrl || row.proofUrl || row.linkedTo?.proofUrl || ''
          });
        }
      });
    }

    // 2. Jika bukan status 'linked' (misal: 'matched' dari alokasi detail / Input Baru), ambil dari indeks O(1) allReports
    if (matchedDetails.length === 0 && allReports) {
      const candidateSet = new Set();
      const addList = (list) => {
        if (!list) return;
        for (let i = 0; i < list.length; i++) candidateSet.add(list[i]);
      };

      if (row.id) addList(matchedReportIndexForRows.byRowId.get(row.id));
      const rowAmt = Number(row.amount || 0);
      if (row.date && rowAmt > 0) {
        addList(matchedReportIndexForRows.byDateAmount.get(`${row.date}|${rowAmt}`));
      }
      if (Array.isArray(row.inputBaruAllocations)) {
        for (let a = 0; a < row.inputBaruAllocations.length; a++) {
          const alloc = row.inputBaruAllocations[a];
          if (!alloc || !alloc.date || typeof alloc.itemKey !== 'string') continue;
          const baseItemKey = alloc.itemKey
            .replace(/_note_\d+$/, '')
            .replace(/_date_\d{4}-\d{2}-\d{2}$/, '')
            .replace(/_susulan_\d{4}-\d{2}-\d{2}$/, '');
          addList(matchedReportIndexForRows.byDateItemFullKey.get(`${alloc.date}|${baseItemKey}`));
        }
      }

      candidateSet.forEach(({ ymd, typeData, item, itemFullKey }) => {
        const isRowMatch = item.bankMatched && (
          (row.id && (item.bankMatchRowId === row.id || item.originBankRowId === row.id || (Array.isArray(item.bankMatchRowIds) && item.bankMatchRowIds.includes(row.id)))) ||
          (Array.isArray(item.bankAllocations) && item.bankAllocations.some(ba =>
            (row.id && ba.bankRowId === row.id) ||
            ((!ba.bankRowId || ba.bankRowId === 'prior_0') && ba.bankDate && row.date && ba.bankDate === row.date && Number(ba.amount) === rowAmt && rowAmt > 0)
          )) ||
          (row.date && (item.bankMatchDate === row.date || item.originBankDate === row.date) && Number(item.originBankAllocAmount || 0) > 0 && Number(item.originBankAllocAmount) === rowAmt) ||
          (Array.isArray(row.inputBaruAllocations) && row.inputBaruAllocations.some(alloc =>
            alloc.date === ymd && (
              alloc.itemKey === itemFullKey ||
              (typeof alloc.itemKey === 'string' && (
                alloc.itemKey.startsWith(itemFullKey + '_susulan_') ||
                alloc.itemKey.startsWith(itemFullKey + '_date_') ||
                alloc.itemKey.startsWith(itemFullKey + '_note_')
              ))
            )
          ))
        );
        if (isRowMatch) {
          const cat = matchedReportIndexForRows.catById.get(item.catId);
          let name = cat ? cat.name : item.catId;
          if (item.itemNote) {
            name = `${name} (${item.itemNote})`;
          }
          const myAlloc = Array.isArray(item.bankAllocations)
            ? (
                item.bankAllocations.find(ba => row.id && ba.bankRowId === row.id) ||
                item.bankAllocations.find(ba => (!ba.bankRowId || ba.bankRowId === 'prior_0') && ba.bankDate && row.date && ba.bankDate === row.date && Number(ba.amount) === rowAmt) ||
                null
              )
            : null;
          const hasMultiAllocs = (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 1) || Boolean(item.hadMultipleAllocations);
          const fallbackItemProof = (!hasMultiAllocs && (!myAlloc || myAlloc.proofUrl === undefined))
            ? (item.proofUrl || typeData.formData?.[`${item.catId}_${item.itemId || item.id}_buktiUrl`] || '')
            : '';
          const proofUrl = row.manualProofCleared
            ? (row.proofUrl || '')
            : (row.proofUrl || row.linkedTo?.proofUrl || myAlloc?.proofUrl || fallbackItemProof || '');
          const targetDate = item.validDate || item.itemDate || ymd;

          let itemPos = '';
          if (isFasilitasCat(cat, name)) {
            itemPos = getItemPosFromCatAndItem(cat, myAlloc?.itemId || item.itemId || item.id, myAlloc?.itemName || item.itemName);
          }

          // Ambil nominal pecahan akurat untuk item ini dari alokasi bank atau inputBaruAllocations
          let splitAmt = Number(myAlloc?.amount || 0);
          if (!splitAmt && Array.isArray(row.inputBaruAllocations)) {
            const matchedInputAlloc = row.inputBaruAllocations.find(a =>
              a && a.date === ymd && (
                a.itemKey === itemFullKey ||
                (a.itemId && String(a.itemId) === String(item.itemId || item.id)) ||
                (itemPos && a.itemName === itemPos)
              )
            );
            if (matchedInputAlloc) splitAmt = Number(matchedInputAlloc.amount || 0);
          }
          if (!splitAmt && !hasMultiAllocs) {
            splitAmt = Number(typeData.formData?.[itemFullKey] || item.originBankAllocAmount || 0);
          }

          matchedDetails.push({
            date: targetDate,
            name,
            amount: splitAmt,
            itemPosEntries: itemPos ? [{ name: itemPos, amount: splitAmt }] : [],
            proofUrl
          });
        }
      });
    }

    // 2b. Jika masih belum ditemukan di allReports tetapi ada inputBaruAllocations pada row
    if (matchedDetails.length === 0 && Array.isArray(row.inputBaruAllocations) && row.inputBaruAllocations.length > 0) {
      row.inputBaruAllocations.forEach(alloc => {
        const resolved = resolveItemPosFromKey(alloc.itemKey);
        if (resolved) {
          const posName = isFasilitasCat(resolved.cat, resolved.catName) ? (alloc.itemName || resolved.itemPos || '') : '';
          const allocAmt = Number(alloc.amount || 0);
          matchedDetails.push({
            date: alloc.date || row.linkedTo?.date || (row.date ? row.date.split(' ')[0] : ''),
            name: resolved.catName,
            amount: allocAmt,
            itemPosEntries: posName ? [{ name: posName, amount: allocAmt }] : [],
            proofUrl: row.proofUrl || row.linkedTo?.proofUrl || ''
          });
        }
      });
    }

    // 3. Fallback jika tidak ditemukan di allReports, gunakan dynamicName / linkedTo
    if (matchedDetails.length === 0 && dynamicName && row.linkedTo?.date) {
      const parts = dynamicName.split(',');
      parts.forEach(p => {
        const rpMatch = p.match(/\(Rp\s*([\d\.,\s]+)\)/i);
        const parsedRp = rpMatch ? Number(rpMatch[1].replace(/[^\d]/g, '')) || 0 : 0;
        let cleanName = p.replace(/\s*\(Rp\s*[\d\.,\s]+\)/gi, '').trim();
        const foundCat = categories.find(c => cleanName.toLowerCase().startsWith(c.name.toLowerCase()));
        if (foundCat) cleanName = foundCat.name;
        if (cleanName) {
          const fallbackPosEntries = [];
          if (isFasilitasCat(foundCat, cleanName) && Array.isArray(row.inputBaruAllocations)) {
            row.inputBaruAllocations.forEach(alloc => {
              const res = resolveItemPosFromKey(alloc.itemKey);
              const pos = alloc.itemName || res?.itemPos || '';
              if (pos && !fallbackPosEntries.some(x => x.name === pos)) {
                fallbackPosEntries.push({ name: pos, amount: Number(alloc.amount || 0) });
              }
            });
          }
          matchedDetails.push({
            date: row.linkedTo.date,
            name: cleanName,
            amount: parsedRp || fallbackPosEntries.reduce((s, x) => s + Number(x.amount || 0), 0),
            itemPosEntries: fallbackPosEntries,
            proofUrl: row.proofUrl || row.linkedTo.proofUrl || ''
          });
        }
      });
    }

    // 4. Fallback ke matchedTo
    if (matchedDetails.length === 0 && row.matchedTo) {
      const targetDate = row.linkedTo?.date || (row.date ? row.date.split(" ")[0] : "");
      const parts = row.matchedTo.split(',');
      parts.forEach(p => {
        const rpMatch = p.match(/\(Rp\s*([\d\.,\s]+)\)/i);
        const parsedRp = rpMatch ? Number(rpMatch[1].replace(/[^\d]/g, '')) || 0 : 0;
        let cleanName = p.replace(/\s*\(Rp\s*[\d\.,\s]+\)/gi, '').trim();
        const foundCat = categories.find(c => cleanName.toLowerCase().startsWith(c.name.toLowerCase()));
        if (foundCat) cleanName = foundCat.name;
        if (cleanName) {
          const fallbackPosEntries = [];
          if (isFasilitasCat(foundCat, cleanName) && Array.isArray(row.inputBaruAllocations)) {
            row.inputBaruAllocations.forEach(alloc => {
              const res = resolveItemPosFromKey(alloc.itemKey);
              const pos = alloc.itemName || res?.itemPos || '';
              if (pos && !fallbackPosEntries.some(x => x.name === pos)) {
                fallbackPosEntries.push({ name: pos, amount: Number(alloc.amount || 0) });
              }
            });
          }
          matchedDetails.push({
            date: targetDate,
            name: cleanName,
            amount: parsedRp || fallbackPosEntries.reduce((s, x) => s + Number(x.amount || 0), 0),
            itemPosEntries: fallbackPosEntries,
            proofUrl: row.proofUrl || ""
          });
        }
      });
    }

    // Dedup array: jika 10 sub-item tiket sama dalam satu kategori di hari yang sama, gabung jadi 1 nama kategori bersih!
    // Untuk Pemakaian fasilitas TMR, kumpulkan daftar Item POS beserta nominal pecahannya masing-masing.
    const uniqueDetails = [];
    const seen = new Set();
    const mergePosEntries = (targetArr, incomingArr) => {
      if (!Array.isArray(incomingArr)) return;
      incomingArr.forEach(entry => {
        if (!entry) return;
        const posName = typeof entry === 'string' ? entry : entry.name;
        const posAmt = typeof entry === 'string' ? 0 : Number(entry.amount || 0);
        if (!posName) return;
        const found = targetArr.find(x => x.name === posName);
        if (!found) {
          targetArr.push({ name: posName, amount: posAmt });
        } else if (posAmt > 0 && found.amount === 0) {
          found.amount = posAmt;
        }
      });
    };

    matchedDetails.forEach(d => {
      const key = `${d.date}_${d.name}`;
      const incomingEntries = Array.isArray(d.itemPosEntries)
        ? d.itemPosEntries
        : (Array.isArray(d.itemPosList) ? d.itemPosList.filter(Boolean).map(n => ({ name: n, amount: 0 })) : []);
      if (!seen.has(key)) {
        seen.add(key);
        const initEntries = [];
        mergePosEntries(initEntries, incomingEntries);
        uniqueDetails.push({
          ...d,
          amount: Number(d.amount || 0),
          itemPosEntries: initEntries
        });
      } else {
        const existing = uniqueDetails.find(u => `${u.date}_${u.name}` === key);
        if (existing) {
          if (!existing.proofUrl && d.proofUrl) {
            existing.proofUrl = d.proofUrl;
          }
          existing.amount = Number(existing.amount || 0) + Number(d.amount || 0);
          mergePosEntries(existing.itemPosEntries, incomingEntries);
        }
      }
    });

    // Perkaya itemPosEntries & nominal pecahan dari inputBaruAllocations jika masih ada yang kosong / Rp 0
    if (Array.isArray(row.inputBaruAllocations) && row.inputBaruAllocations.length > 0) {
      uniqueDetails.forEach(detail => {
        const isFasilitas = isFasilitasCat(null, detail.name);
        if (isFasilitas) {
          row.inputBaruAllocations.forEach(alloc => {
            const res = resolveItemPosFromKey(alloc.itemKey);
            if (res && !isFasilitasCat(res.cat, res.catName)) return;
            const pos = alloc.itemName || res?.itemPos || '';
            const allocAmt = Number(alloc.amount || 0);
            if (!pos) return;
            const existingPos = detail.itemPosEntries.find(x => x.name === pos);
            if (!existingPos) {
              detail.itemPosEntries.push({ name: pos, amount: allocAmt });
            } else if (!existingPos.amount && allocAmt > 0) {
              existingPos.amount = allocAmt;
            }
          });
        } else if (!detail.amount) {
          const matchedCatSum = row.inputBaruAllocations.reduce((sum, alloc) => {
            const res = resolveItemPosFromKey(alloc.itemKey);
            if (res && detail.name && res.catName && detail.name.toLowerCase().startsWith(res.catName.toLowerCase())) {
              return sum + Number(alloc.amount || 0);
            }
            return sum;
          }, 0);
          if (matchedCatSum > 0) detail.amount = matchedCatSum;
        }
      });
    }

    if (uniqueDetails.length === 0 && !row.proofUrl && !row.transferProof) return null;

    const isProofExpectedCat = (catLabel = '') =>
      /fasilitas|promo|pemasaran|sewa|listrik|shooting|syuting|satwa\s*jinak|juru\s*foto/i.test(String(catLabel || ''));
    const rowNoteText = String(row.transferProof || '').trim();
    const noteSaysNoProof = /belum\s+ada\s+bukti|tanpa\s+bukti|tidak\s+ada\s+bukti|belum\s+upload/i.test(rowNoteText);
    const isInputBaruMatched = row.status === 'matched' || Boolean(row.isFromInputBaru) || (Array.isArray(row.inputBaruAllocations) && row.inputBaruAllocations.length > 0);

    const detailItemsWithProof = uniqueDetails.map((detail) => {
      const refId = row.apiRefId || detail.apiRefId;
      const apiItem = refId
        ? (apiData.find(a => String(a.id) === String(refId)) || cachedApiById.get(String(refId)) || null)
        : null;
      // PENTING: Prioritas Utama adalah bukti mutasi baris ini (row.proofUrl atau row.linkedTo.proofUrl)
      // agar jika data API kosong/dibersihkan atau ada transaksi lain, bukti mutasi ini TETAP MENETAP & TIDAK BERUBAH!
      // Jika admin secara eksplisit mengosongkan link bukti (manualProofCleared), jangan tarik ulang dari fallback API.
      const activeProof = row.manualProofCleared
        ? (row.proofUrl || '')
        : (row.proofUrl || row.linkedTo?.proofUrl || detail.proofUrl || apiItem?.buktiTransferUrl || apiItem?.buktiTransferDocUrl || apiItem?.pksDriveUrl || (row.transferProof && (row.transferProof.startsWith('http') || row.transferProof.startsWith('data:')) ? row.transferProof : ''));
      const missingProofForDetail = !activeProof && (noteSaysNoProof || (isInputBaruMatched && isProofExpectedCat(detail.name)));
      return { detail, activeProof, missingProofForDetail };
    });

    const anyMissingProof = detailItemsWithProof.some(d => d.missingProofForDetail);
    const bankMainAmount = Number(row.amount || 0);
    const totalSplitPieces = detailItemsWithProof.reduce(
      (sum, d) => sum + Math.max(1, (d.detail.itemPosEntries || []).length),
      0
    );
    const isSplitMutation = totalSplitPieces > 1;

    return (
      <div className={`text-xs px-3.5 py-2.5 rounded-xl border font-medium flex flex-col gap-1.5 min-w-[210px] shadow-2xs ${
        anyMissingProof
          ? 'text-amber-900 bg-amber-50/95 border-amber-300'
          : 'text-indigo-700 bg-indigo-50/80 border-indigo-100'
      }`}>
        <span className={`text-[11px] font-normal ${anyMissingProof ? 'text-amber-800' : 'text-gray-500'}`}>Telah dipasangkan dengan:</span>
        {detailItemsWithProof.map(({ detail, activeProof, missingProofForDetail }, idx) => (
          <div key={idx} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className={`font-bold leading-snug ${anyMissingProof ? 'text-amber-950' : 'text-indigo-900'}`}>
                [{detail.date}] {detail.name}
              </span>
              {isSplitMutation && detail.amount > 0 && (!detail.itemPosEntries || detail.itemPosEntries.length === 0) && !/\(Rp\s*[\d\.,]+\)/i.test(detail.name) && (
                <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md leading-tight">
                  Rp {formatRp(detail.amount)}
                </span>
              )}
            </div>
            {detail.itemPosEntries && detail.itemPosEntries.length > 0 && (
              <div className="flex flex-col gap-1">
                {detail.itemPosEntries.map((posEntry, pIdx) => {
                  const showSplitRp = posEntry.amount > 0 && (isSplitMutation || (bankMainAmount > 0 && posEntry.amount !== bankMainAmount));
                  return (
                    <div
                      key={pIdx}
                      className={`text-[11px] font-bold bg-white/95 border px-2 py-0.5 rounded-md w-fit leading-tight shadow-2xs inline-flex flex-wrap items-center gap-1.5 ${
                        anyMissingProof
                          ? 'text-amber-900 border-amber-300'
                          : 'text-indigo-700 border-indigo-200'
                      }`}
                    >
                      <span>Item POS: {posEntry.name}</span>
                      {showSplitRp && (
                        <span className="font-black text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                          Rp {formatRp(posEntry.amount)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {activeProof ? (
              <button 
                type="button" 
                onClick={(e) => handleViewProof(e, activeProof)}
                className="text-[11px] text-indigo-700 hover:text-indigo-900 font-black bg-white hover:bg-indigo-100 border border-indigo-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5 w-fit shadow-2xs transition-colors mt-0.5"
                title="Klik untuk melihat bukti transfer"
              >
                <LinkIcon size={12} className="text-indigo-600"/> Lihat Bukti Transfer
              </button>
            ) : missingProofForDetail ? (
              <span
                className="text-[11px] text-amber-900 font-black bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-lg inline-flex items-center gap-1.5 w-fit shadow-2xs mt-0.5"
                title="Mutasi sudah diinput ke laporan namun belum memiliki link bukti transfer"
              >
                <AlertCircle size={12} className="text-amber-700 shrink-0"/> Belum Ada Bukti Transfer
              </span>
            ) : null}
          </div>
        ))}
      </div>
    );
  };

  // Cek apakah baris mutasi yang sudah dipasangkan / diinput belum memiliki bukti transfer
  const isRowMatchedWithoutProof = (row) => {
    const isPaired = row.status === 'matched' || row.status === 'linked' || !!row.matchedTo || !!row.linkedTo;
    if (!isPaired) return false;
    const refId = row.apiRefId;
    const apiItem = refId
      ? (apiData.find(a => String(a.id) === String(refId)) || cachedApiById.get(String(refId)) || null)
      : null;
    const hasProof = Boolean(
      row.proofUrl ||
      (!row.manualProofCleared && (
        row.linkedTo?.proofUrl ||
        apiItem?.buktiTransferUrl ||
        apiItem?.buktiTransferDocUrl ||
        apiItem?.pksDriveUrl ||
        (row.transferProof && (row.transferProof.startsWith('http') || row.transferProof.startsWith('data:')))
      ))
    );
    if (hasProof) return false;
    const noteText = String(row.transferProof || '').trim();
    if (/belum\s+ada\s+bukti|tanpa\s+bukti|tidak\s+ada\s+bukti|belum\s+upload/i.test(noteText)) return true;
    const isInputBaruMatched = row.status === 'matched' || Boolean(row.isFromInputBaru) || (Array.isArray(row.inputBaruAllocations) && row.inputBaruAllocations.length > 0);
    if (!isInputBaruMatched) return false;
    const targetText = `${row.matchedTo || ''} ${row.linkedTo?.groupName || ''}`;
    if (/fasilitas|promo|pemasaran|sewa|listrik|shooting|syuting|satwa\s*jinak|juru\s*foto/i.test(targetText)) return true;
    if (Array.isArray(row.inputBaruAllocations) && row.inputBaruAllocations.some(a => {
      const res = resolveItemPosFromKey(a?.itemKey);
      return /fasilitas|promo|pemasaran|sewa|listrik|shooting|syuting|satwa\s*jinak|juru\s*foto/i.test(res?.catName || '');
    })) return true;
    return false;
  };

  // Render Card Baris Mutasi
  const renderMutationCard = (row) => {
    const isPaired = row.status === 'matched' || row.status === 'linked' || !!row.matchedTo || !!row.linkedTo;
    const isRowLocked = isRowClosed(row);
    const isMissingProof = isRowMatchedWithoutProof(row);
    return (
      <div
        key={row.id}
        className={`flex flex-col md:flex-row md:items-center justify-between p-4 sm:p-5 border-b border-gray-100 transition-colors last:border-b-0 gap-4 ${
          isMissingProof
            ? 'bg-amber-50/75 border-l-4 border-l-amber-400 hover:bg-amber-50'
            : 'hover:bg-blue-50/30'
        }`}
      >
        <div className="flex-1 min-w-0 pr-2">
          <div className="flex items-center gap-2 mb-1.5 flex-wrap">
            {isPaired ? (
              isMissingProof ? (
                <span className="bg-amber-100 text-amber-900 text-xs font-black px-2.5 py-0.5 rounded-md flex items-center gap-1 w-max shadow-2xs border border-amber-300">
                  <AlertCircle size={12} className="text-amber-700"/> Sudah Dipasangkan • Belum Ada Bukti
                </span>
              ) : (
                <span className="bg-emerald-100 text-emerald-800 text-xs font-black px-2.5 py-0.5 rounded-md flex items-center gap-1 w-max shadow-2xs border border-emerald-200">
                  <CheckCircle size={12}/> {row.status === 'linked' ? 'Sudah Dipasangkan (Linked)' : 'Sudah Dipasangkan (Matched)'}
                </span>
              )
            ) : (
              <span className="bg-amber-100 text-amber-800 text-xs font-black px-2.5 py-0.5 rounded-md w-max inline-flex items-center gap-1 shadow-2xs border border-amber-200">
                <AlertCircle size={12}/> Belum Dipasangkan (Pending)
              </span>
            )}
            <span className="text-xs text-gray-500 font-medium">{row.date}</span>
          </div>
          <div className={`font-semibold text-sm leading-snug ${isMissingProof ? 'text-amber-950 font-bold' : isPaired ? 'text-gray-800' : 'text-gray-900'}`}>{row.description}</div>
          {(() => {
            const noteStr = String(row.transferProof || '').trim();
            const isStaleNoProofNote = /^\s*(?:belum\s+ada\s+bukti(?:\s+transfer)?|tanpa\s+bukti(?:\s+transfer)?|tidak\s+ada\s+bukti(?:\s+transfer)?)\s*$/i.test(noteStr);
            if (noteStr && (!isStaleNoProofNote || isMissingProof)) {
              return (
                <div className={`mt-1.5 text-[11px] px-2.5 py-1.5 rounded-lg inline-block border font-semibold whitespace-pre-wrap ${
                  isMissingProof
                    ? 'text-amber-900 bg-amber-100/90 border-amber-300'
                    : 'text-blue-800 bg-blue-50 border-blue-100 font-medium'
                }`}>
                  Keterangan: {row.transferProof}
                </div>
              );
            }
            if (isMissingProof) {
              return (
                <div className="mt-1.5 text-[11px] text-amber-900 bg-amber-100/90 px-2.5 py-1.5 rounded-lg inline-block border border-amber-300 font-semibold">
                  Keterangan: Belum Ada Bukti Transfer
                </div>
              );
            }
            return null;
          })()}
        </div>
        <div className="text-left md:text-right shrink-0 md:mr-4">
          <div className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">Nominal Bank</div>
          <div className={`font-black text-lg ${isMissingProof ? 'text-amber-800' : isPaired ? 'text-emerald-700' : 'text-blue-900'}`}>Rp {formatRp(row.amount)}</div>
        </div>
        <div className="shrink-0 flex items-center flex-wrap gap-2">
          {!isPaired && (
            isRowLocked ? (
              <span className="text-gray-500 bg-gray-100 border border-gray-200 font-bold px-3 py-1.5 rounded-xl text-xs flex items-center gap-1.5 shadow-2xs select-none" title="Periode tanggal mutasi ini telah TUTUP BUKU.">
                <Lock size={13} className="text-gray-400" /> Terkunci (Tutup Buku)
              </span>
            ) : (
              <>
                <button onClick={() => openLinkModal(row)} className="text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 font-bold px-3.5 py-2 rounded-xl text-xs sm:text-sm flex items-center gap-1.5 transition-colors shadow-2xs">
                  <LinkIcon size={15}/> Pasangkan (H-1)
                </button>
                <button onClick={() => openSplitModal(row)} className="text-white bg-blue-600 hover:bg-blue-700 font-bold px-3.5 py-2 rounded-xl text-xs sm:text-sm flex items-center gap-1.5 transition-colors shadow-sm">
                  <Plus size={15}/> Input Baru
                </button>
              </>
            )
          )}
          {isPaired && (
            <>
              {renderMatchedBadge(row)}
              <button 
                onClick={() => setEditModal({isOpen: true, row, proof: row.transferProof || '', proofUrl: row.proofUrl || row.linkedTo?.proofUrl || ''})} 
                className={`border shadow-2xs px-2.5 py-2 rounded-lg flex items-center justify-center transition-colors self-start ${
                  isRowLocked 
                    ? 'text-indigo-600 bg-indigo-50 border-indigo-200 hover:bg-indigo-100' 
                    : 'text-gray-500 hover:text-blue-600 bg-white border-gray-200'
                }`} 
                title={isRowLocked ? "Lihat Status Pasangan (Terkunci - Tutup Buku)" : "Edit Keterangan / Batalkan Pasangan"}
              >
                {isRowLocked ? <Lock size={15} className="text-indigo-600" /> : <Edit size={16}/>}
              </button>
            </>
          )}
          {isRowLocked ? (
            <button 
              type="button"
              disabled
              className="text-gray-300 bg-gray-100 border border-gray-200 shadow-2xs p-2 rounded-lg flex items-center justify-center cursor-not-allowed self-start select-none opacity-60" 
              title="Periode mutasi ini telah TUTUP BUKU. Baris mutasi tidak dapat dihapus."
            >
              <Lock size={15}/>
            </button>
          ) : (
            <button 
              type="button"
              onClick={() => handleDeleteSingleRow(row)} 
              className="text-gray-400 hover:text-red-600 hover:bg-red-50 bg-white border border-gray-200 hover:border-red-200 shadow-2xs p-2 rounded-lg flex items-center justify-center transition-colors self-start" 
              title="Hapus baris mutasi ini"
            >
              <Trash2 size={16}/>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* Header & Action Toolbar */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-6 gap-4">
        <div>
          <h2 className="text-2xl font-black text-gray-800 flex items-center gap-2">
            <Database size={28} className="text-blue-600" /> Rekonsiliasi Bank & API
          </h2>
          <p className="text-gray-500 text-sm mt-1">
            Pantau status mutasi bank dalam format kalender dan cocokkan dengan data pendapatan dashboard / API.
          </p>
        </div>
        
        <div className="flex flex-wrap gap-2 items-center w-full lg:w-auto">
          {/* View Mode Toggle */}
          <div className="flex bg-gray-100 p-1 rounded-xl border border-gray-200 shadow-2xs">
            <button 
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${viewMode === 'calendar' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
            >
              <Calendar size={14}/> Kalender
            </button>
            <button 
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${viewMode === 'list' ? 'bg-white text-blue-700 shadow-xs' : 'text-gray-600 hover:text-gray-900'}`}
            >
              <ListFilter size={14}/> Semua Daftar
            </button>
          </div>

          {/* Tarik API Bar */}
          <div className="flex flex-col sm:flex-row items-center gap-1.5 bg-indigo-50 p-1.5 rounded-xl shadow-2xs border border-indigo-100">
            <input 
              type="date" 
              value={apiDate} 
              onChange={e => setApiDate(e.target.value)} 
              className="px-2 py-1.5 rounded-lg border border-indigo-200 text-xs sm:text-sm text-indigo-900 bg-white shadow-2xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
              title="Filter Tanggal API"
            />
            <div className="hidden sm:block w-px bg-indigo-200 h-6 mx-1"></div>
            <div className="flex gap-1">
              <button onClick={fetchApiFasilitas} disabled={loadingApi} className="hover:bg-indigo-100 text-indigo-700 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-colors text-xs">
                <RefreshCw size={13} className={loadingApi ? 'animate-spin' : ''} /> Tarik Fasilitas
              </button>
              <div className="w-px bg-indigo-200 mx-0.5"></div>
              <button onClick={fetchApiPromo} disabled={loadingApi} className="hover:bg-indigo-100 text-indigo-700 px-2.5 py-1.5 rounded-lg font-bold flex items-center gap-1 transition-colors text-xs">
                <RefreshCw size={13} className={loadingApi ? 'animate-spin' : ''} /> Tarik Promo
              </button>
            </div>
          </div>

          {/* Cloud Sync */}
          <button 
            type="button" 
            onClick={() => onRefreshCloud && onRefreshCloud()} 
            className="bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 px-3 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-colors shadow-2xs text-xs sm:text-sm cursor-pointer"
            title="Tarik dan samakan data mutasi & rekon langsung dari Server Pusat"
          >
            <RefreshCw size={15} className={syncStatus === 'syncing' ? 'animate-spin text-indigo-600' : 'text-indigo-600'} />
            <span className="hidden sm:inline">Sinkron Cloud</span>
          </button>

          {/* Upload CSV */}
          <label className="bg-blue-600 hover:bg-blue-700 text-white px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 cursor-pointer transition-colors shadow-sm text-xs sm:text-sm">
            <Upload size={16} /> Upload CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
          </label>

          {/* Clear CSV / Filtered */}
          <button 
            type="button"
            onClick={handleToolbarDelete} 
            className="bg-red-50 text-red-600 hover:bg-red-100 p-2 rounded-xl transition-colors border border-red-100 flex items-center gap-1.5 shadow-2xs" 
            title={selectedBankDates.length > 0 && selectedBankDates[0] !== 'Semua' 
              ? `Hapus mutasi tanggal terpilih (${selectedBankDates.join(', ')})` 
              : "Bersihkan Semua Data Mutasi"}
          >
            <Trash2 size={17} />
            {selectedBankDates.length > 0 && selectedBankDates[0] !== 'Semua' && (
              <span className="text-xs font-bold hidden md:inline">Hapus Tanggal Terpilih</span>
            )}
          </button>
        </div>
      </div>

      {/* API Drawer Cards if API loaded */}
      {apiData.length > 0 && (
        <div className="mb-6 p-4 bg-indigo-50/70 border border-indigo-100 rounded-2xl shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-3 gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-black text-indigo-900 text-sm flex items-center gap-2">
                <Database size={18} className="text-indigo-600"/> {validApiData.length} Bukti Transfer Tersedia dari API
              </h3>
              <div className="flex items-center gap-1.5 ml-1">
                <button 
                  type="button"
                  onClick={() => setApiFilterStatus('all')}
                  className={'text-[11px] px-2.5 py-0.5 rounded-full font-bold transition-all ' + (apiFilterStatus === 'all' ? 'bg-indigo-600 text-white shadow-2xs' : 'bg-white text-gray-600 hover:bg-indigo-50 border border-gray-200')}
                >
                  Semua ({validApiData.length})
                </button>
                <button 
                  type="button"
                  onClick={() => setApiFilterStatus('unmatched')}
                  className={'text-[11px] px-2.5 py-0.5 rounded-full font-bold transition-all flex items-center gap-1 ' + (apiFilterStatus === 'unmatched' ? 'bg-amber-600 text-white shadow-2xs' : 'bg-white text-amber-700 hover:bg-amber-50 border border-amber-200')}
                >
                  <AlertCircle size={10}/> Belum Dipasangkan ({validApiData.length - matchedApiCount})
                </button>
                <button 
                  type="button"
                  onClick={() => setApiFilterStatus('matched')}
                  className={'text-[11px] px-2.5 py-0.5 rounded-full font-bold transition-all flex items-center gap-1 ' + (apiFilterStatus === 'matched' ? 'bg-emerald-600 text-white shadow-2xs' : 'bg-white text-emerald-700 hover:bg-emerald-50 border border-emerald-200')}
                >
                  <CheckCircle size={10}/> Sudah Dipasangkan ({matchedApiCount})
                </button>
              </div>
            </div>
            <button onClick={() => setApiData([])} className="text-xs text-indigo-400 hover:text-rose-600 font-bold transition-colors self-end sm:self-auto">
              Bersihkan Data API
            </button>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2 pt-1">
            {displayedApiData.map(item => {
              const isListrik = item.tipe_transaksi === 'Listrik Tambahan' || (typeof item.id === 'string' && item.id.includes('_listrik'));
              const isPromo = item.source === 'Promo';
              const badgeBg = isListrik ? 'bg-amber-100 text-amber-800 border-amber-200' : isPromo ? 'bg-purple-100 text-purple-800 border-purple-200' : 'bg-blue-100 text-blue-800 border-blue-200';
              const nominal = item.jumlahTransferNumeric || (typeof item.jumlahTransfer === 'string' ? Number(item.jumlahTransfer.replace(/[^0-9]/g, '')) : item.jumlahTransfer) || 0;
              const proofUrl = item.buktiTransferUrl || item.buktiTransferDocUrl || item.pksDriveUrl;

              const matchedInfo = getMatchedInfoForApi(item);
              const isMatched = matchedInfo.isMatched;
              const isMatchedLocked = isMatched && typeof isMonthClosed === 'function' && (
                (matchedInfo.matchedRow?.date && isMonthClosed(matchedInfo.matchedRow.date)) ||
                (matchedInfo.reportDate && isMonthClosed(matchedInfo.reportDate)) ||
                (item.tanggal_sewa && isMonthClosed(item.tanggal_sewa)) ||
                (item.tanggalPemakaian && isMonthClosed(item.tanggalPemakaian))
              );

              return (
                <div 
                  key={item.id} 
                  className={'min-w-[250px] max-w-[290px] p-3.5 rounded-xl shadow-2xs border flex flex-col justify-between transition-all ' + (
                    isMatched ? 'bg-gradient-to-b from-emerald-50 to-emerald-100/50 border-emerald-400 ring-2 ring-emerald-300/40 shadow-xs' : 'bg-white border-gray-200 hover:border-amber-300 hover:shadow-sm'
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5 gap-1">
                      <div className="flex items-center gap-1 flex-wrap">
                        <span className={'text-[10px] font-extrabold px-2 py-0.5 rounded-md border flex items-center gap-1 ' + badgeBg}>
                          {isListrik && <Zap size={10} className="fill-amber-500 text-amber-500"/>}
                          {isPromo && <Sparkles size={10} className="text-purple-500"/>}
                          {item.tipe_transaksi || item.source}
                        </span>
                        {item.listrik_tambahan && !isListrik && (
                          <span className="bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-black px-1.5 py-0.5 rounded flex items-center gap-0.5" title="Termasuk Biaya Listrik Tambahan">
                            <Zap size={9} className="fill-amber-500 text-amber-500"/> +Listrik
                          </span>
                        )}
                      </div>
                      
                      {isMatched ? (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full border bg-emerald-600 text-white border-emerald-700 flex items-center gap-1 shadow-2xs"><CheckCircle size={10} className="text-emerald-100 fill-emerald-700"/> Sudah Dipasangkan</span>
                      ) : (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full border bg-amber-50 text-amber-700 border-amber-200 flex items-center gap-1">
                          <AlertCircle size={10} className="text-amber-500"/> Belum Dipasangkan
                        </span>
                      )}
                    </div>

                    <div className="text-[10px] font-bold text-gray-400 mb-1">
                      Tanggal: {item.tanggal_transfer || item.tanggalTransfer || '-'}
                    </div>

                    <div className={'font-bold text-sm truncate ' + (isMatched ? 'text-emerald-950 font-black' : 'text-gray-900')} title={item.nama_penyewa || item.namaPerusahaan}>
                      {item.nama_penyewa || item.namaPerusahaan || '-'}
                    </div>
                    <div className="text-xs text-gray-500 truncate mt-0.5" title={item.lokasi_sewa || item.keterangan_transaksi || item.namaProduk}>
                      {item.lokasi_sewa || item.namaProduk || '-'}
                    </div>

                    {isMatched && (
                      <div className={`mt-2 text-[11px] px-2 py-1 rounded-md font-medium flex items-center justify-between gap-1 ${
                        isMatchedLocked
                          ? 'bg-indigo-100/90 text-indigo-900 border border-indigo-200'
                          : 'bg-emerald-100/90 text-emerald-900 border border-emerald-200'
                      }`}>
                        <span className="truncate flex items-center gap-1">
                          {isMatchedLocked ? <Lock size={10} className="text-indigo-700 shrink-0" /> : null}
                          {isMatchedLocked ? '✓ Terkunci (Tutup Buku)' : '✓ Terpasang ke mutasi'}
                        </span>
                        {matchedInfo.matchedRow && (
                          <span className={`font-bold shrink-0 text-[10px] ${isMatchedLocked ? 'text-indigo-800' : 'text-emerald-800'}`}>
                            {matchedInfo.matchedRow.date?.split(' ')[0] || ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  
                  <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between gap-1.5">
                    <div className={'font-black text-base truncate ' + (isMatched ? 'text-emerald-800' : 'text-indigo-700')}>
                      Rp {formatRp(nominal)}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isMatched && onUnlinkApiItem && (
                        isMatchedLocked ? (
                          <span
                            className="text-[11px] font-bold px-2 py-1 rounded-lg flex items-center gap-1 bg-gray-100 text-gray-400 border border-gray-200 shadow-2xs cursor-not-allowed select-none"
                            title="Periode pasangan bukti transfer ini telah Tutup Buku. Status pasangan terkunci permanen."
                          >
                            <Lock size={11} className="text-gray-400"/> Terkunci
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Lepaskan pasangan untuk bukti transfer "${item.nama_penyewa || item.namaPerusahaan || 'ini'}"?\n\nStatus akan dikembalikan menjadi 'Belum Dipasangkan'.`)) {
                                onUnlinkApiItem(item);
                              }
                            }}
                            className="text-[11px] font-bold px-2 py-1 rounded-lg flex items-center gap-1 bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 transition-colors shadow-2xs cursor-pointer"
                            title="Lepaskan Pasangan Bukti Transfer Ini"
                          >
                            <RotateCcw size={11}/> Lepas
                          </button>
                        )
                      )}
                      <button 
                        type="button" 
                        onClick={(e) => handleViewProof(e, proofUrl)} 
                        className={'text-xs font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 transition-colors cursor-pointer ' + (
                          isMatched ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs' : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                        )}
                        title="Lihat Bukti Transfer"
                      >
                        <LinkIcon size={12}/> Bukti
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            {displayedApiData.length === 0 && (
              <div className="p-4 text-center text-xs text-gray-500 w-full italic">
                Tidak ada data bukti transfer untuk filter ini.
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 🔴 TAMPILAN 1: KALENDER MUTASI BANK (DEFAULT) */}
      {/* ============================================================== */}
      {viewMode === 'calendar' ? (
        <div className="space-y-6">
          {/* Month Header & KPI Summary */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-2xs flex items-center justify-between">
              <div>
                <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Total Mutasi Bulan Ini</div>
                <div className="text-xl font-black text-gray-900 mt-0.5">Rp {formatRp(monthStats.totalAmount)}</div>
                <div className="text-xs text-gray-500 mt-0.5 font-medium">{monthStats.totalCount} transaksi mutasi</div>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold">
                <Database size={22}/>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-emerald-200/80 shadow-2xs flex items-center justify-between bg-gradient-to-br from-white to-emerald-50/30">
              <div>
                <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Sudah Dipasangkan</div>
                <div className="text-xl font-black text-emerald-700 mt-0.5">Rp {formatRp(monthStats.pairedAmount)}</div>
                <div className="text-xs text-emerald-600 mt-0.5 font-bold flex items-center gap-1">
                  <CheckCircle size={12}/> {monthStats.pairedCount} transaksi selesai
                </div>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
                <CheckCircle size={22}/>
              </div>
            </div>

            <div className="bg-white p-4 rounded-2xl border border-amber-200/80 shadow-2xs flex items-center justify-between bg-gradient-to-br from-white to-amber-50/30">
              <div>
                <div className="text-[11px] font-bold text-amber-700 uppercase tracking-wider">Belum Dipasangkan (Pending)</div>
                <div className="text-xl font-black text-amber-700 mt-0.5">Rp {formatRp(monthStats.pendingAmount)}</div>
                <div className="text-xs text-amber-600 mt-0.5 font-bold flex items-center gap-1">
                  <AlertCircle size={12}/> {monthStats.pendingCount} transaksi pending
                </div>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                <AlertCircle size={22}/>
              </div>
            </div>
          </div>

          {/* Banner Tutup Buku jika bulan yang dilihat sedang ditutup buku */}
          {Boolean(closedMonths && closedMonths[`${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}`]) && (
            <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3 text-indigo-900 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-indigo-100 border border-indigo-200 flex items-center justify-center shrink-0 text-indigo-700">
                  <Lock size={18} />
                </div>
                <div>
                  <div className="font-bold text-xs sm:text-sm text-indigo-950 flex items-center gap-1.5">
                    Bulan {calendarMonth.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })} Telah Ditutup Buku (Locked)
                  </div>
                  <div className="text-[11px] sm:text-xs text-indigo-700/90 mt-0.5">
                    Seluruh mutasi bank dan status rekonsiliasi pada bulan ini terkunci (Read-Only) untuk melindungi data pembukuan.
                  </div>
                </div>
              </div>
              <span className="hidden sm:inline-block text-[10px] font-black uppercase tracking-wider bg-indigo-200/80 text-indigo-800 px-2.5 py-1 rounded-lg">
                Terkunci Aman
              </span>
            </div>
          )}

          {/* Kalender Grid Container */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-4 sm:p-6">
            {/* Header navigasi bulan */}
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 mb-5 pb-4 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <button onClick={prevMonth} className="p-2 rounded-xl border border-gray-200 hover:bg-gray-100 text-gray-700 transition-colors shadow-2xs" title="Bulan Sebelumnya">
                  <ChevronLeft size={20}/>
                </button>
                <div className="flex items-center gap-2 min-w-[200px] justify-center">
                  <h3 className="text-base sm:text-lg font-black text-gray-800 uppercase tracking-wide text-center">
                    {calendarMonth.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                  </h3>
                  {Boolean(closedMonths && closedMonths[`${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}`]) && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200 px-2.5 py-0.5 rounded-full shadow-2xs">
                      <Lock size={12} className="text-indigo-600" /> Tutup Buku
                    </span>
                  )}
                </div>
                <button onClick={nextMonth} className="p-2 rounded-xl border border-gray-200 hover:bg-gray-100 text-gray-700 transition-colors shadow-2xs" title="Bulan Berikutnya">
                  <ChevronRight size={20}/>
                </button>
                {latestBankDate && (
                  <button onClick={jumpToLatestMonth} className="ml-2 text-xs font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-3 py-2 rounded-xl border border-blue-200 transition-colors">
                    Ke Mutasi Terbaru
                  </button>
                )}
              </div>

              {/* Legend status */}
              <div className="flex items-center gap-2.5 text-xs font-bold flex-wrap">
                <div className="flex items-center gap-1 text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  <CheckCircle size={13} className="text-emerald-600"/> Semua Pasang
                </div>
                <div className="flex items-center gap-1 text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                  <AlertCircle size={13} className="text-amber-600"/> Ada Belum Pasang
                </div>
              </div>
            </div>

            {/* Header hari dalam minggu */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2 text-center">
              {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => (
                <div key={d} className={`text-[11px] sm:text-xs font-black uppercase tracking-wider py-1 ${i === 0 ? 'text-rose-500' : 'text-gray-400'}`}>
                  {d}
                </div>
              ))}
            </div>

            {/* Grid Sel Hari */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {blanks.map(b => (
                <div key={`blank-${b}`} className="min-h-[85px] sm:min-h-[105px] bg-gray-50/40 rounded-xl border border-dashed border-gray-100"></div>
              ))}

              {days.map(d => {
                const isSelected = selectedDate === d.dateStr;
                const isToday = d.dateStr === new Date().toISOString().split('T')[0];
                const isDayLocked = typeof isMonthClosed === 'function' && isMonthClosed(d.dateStr);
                return (
                  <div 
                    key={d.dateStr}
                    onClick={() => {
                      setSelectedDate(d.dateStr);
                      if (dateStatusFilter === 'pending' && d.pendingCount === 0 && d.pairedCount > 0) {
                        setDateStatusFilter('all');
                      }
                    }}
                    className={`min-h-[85px] sm:min-h-[105px] p-2 rounded-xl border transition-all cursor-pointer flex flex-col justify-between select-none ${
                      isSelected
                        ? 'border-blue-600 bg-blue-50/80 shadow-md ring-2 ring-blue-500/30'
                        : d.hasPending
                          ? 'border-amber-200 bg-amber-50/30 hover:border-amber-400 hover:bg-amber-50/70 hover:shadow-2xs'
                          : d.isAllPaired
                            ? 'border-emerald-200 bg-emerald-50/30 hover:border-emerald-400 hover:bg-emerald-50/70 hover:shadow-2xs'
                            : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-xs sm:text-sm font-black w-6 h-6 rounded-full flex items-center justify-center ${
                        isSelected 
                          ? 'bg-blue-600 text-white' 
                          : isToday 
                            ? 'bg-indigo-100 text-indigo-800' 
                            : 'text-gray-700'
                      }`}>
                        {d.day}
                      </span>
                      <div className="flex items-center gap-1">
                        {isDayLocked && (
                          <span className="text-indigo-600/80" title="Periode Bulan Ini Telah Ditutup Buku (Terkunci)">
                            <Lock size={12} />
                          </span>
                        )}
                        {isToday && <span className="text-[9px] font-bold text-indigo-600 uppercase">Hari Ini</span>}
                      </div>
                    </div>

                    {d.hasData ? (
                      <div className="mt-1 flex flex-col gap-1">
                        <div className="font-extrabold text-[11px] sm:text-xs text-blue-900 truncate" title={`Rp ${formatRp(d.totalAmount)}`}>
                          Rp {formatCompactRp(d.totalAmount)}
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {d.isAllPaired && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-black text-emerald-800 bg-emerald-100/90 px-1.5 py-0.5 rounded-md">
                              <CheckCircle size={10} className="shrink-0"/> {d.pairedCount} Pasang
                            </span>
                          )}
                          {d.hasPending && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-black text-amber-800 bg-amber-100/90 px-1.5 py-0.5 rounded-md">
                              <AlertCircle size={10} className="shrink-0"/> {d.pendingCount} Belum
                            </span>
                          )}
                          {d.hasPending && d.pairedCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1 py-0.5 rounded-md">
                              ✓ {d.pairedCount}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[10px] text-gray-300 font-medium text-center py-1 select-none">-</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detail Mutasi Pada Tanggal Terpilih */}
          <div id="rekon-detail-mutasi-section" className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            {selectedDate && typeof isMonthClosed === 'function' && isMonthClosed(selectedDate) && (
              <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-amber-900">
                <span className="flex items-center gap-1.5">
                  <Lock size={14} className="text-amber-700 shrink-0" />
                  Periode {formatDateIndo(selectedDate)} telah TUTUP BUKU. Status pasangan mutasi dikunci permanen (Read-Only).
                </span>
                <span className="bg-amber-200/80 text-amber-900 text-[10px] px-2 py-0.5 rounded-md uppercase tracking-wider">
                  Terkunci
                </span>
              </div>
            )}
            <div className="bg-gradient-to-r from-slate-50 to-indigo-50/50 p-4 sm:p-5 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-1 flex items-center gap-1.5">
                  <Calendar size={14}/> Detail Mutasi Bank
                </div>
                <h3 className="text-lg sm:text-xl font-black text-gray-900">
                  {selectedDate ? formatDateIndo(selectedDate) : 'Pilih Tanggal pada Kalender'}
                </h3>
                {activeDateData && (
                  <div className="text-xs text-gray-500 mt-1 flex items-center gap-3 flex-wrap">
                    <span>Total: <b className="text-gray-800">{activeDateData.rows.length} Transaksi</b> (<span className="text-blue-700 font-black">Rp {formatRp(activeDateData.totalAmount)}</span>)</span>
                    <span className="text-emerald-700 font-black flex items-center gap-1">✓ {activeDateData.pairedCount} Sudah Dipasangkan</span>
                    {activeDateData.pendingCount > 0 && (
                      <span className="text-amber-700 font-black flex items-center gap-1">⏳ {activeDateData.pendingCount} Belum Dipasangkan</span>
                    )}
                  </div>
                )}
              </div>

              {activeDateData && (
                <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-gray-200 shadow-2xs self-start md:self-auto flex-wrap">
                  <button
                    type="button"
                    onClick={() => setDateStatusFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                      dateStatusFilter === 'all' 
                        ? 'bg-blue-600 text-white shadow-2xs' 
                        : 'text-gray-600 hover:bg-gray-100'
                    }`}
                  >
                    Semua ({activeDateData.rows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateStatusFilter('pending')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                      dateStatusFilter === 'pending' 
                        ? 'bg-amber-600 text-white shadow-2xs' 
                        : 'text-amber-800 hover:bg-amber-50'
                    }`}
                  >
                    <AlertCircle size={12}/> Belum Dipasangkan ({activeDateData.pendingCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setDateStatusFilter('paired')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 ${
                      dateStatusFilter === 'paired' 
                        ? 'bg-emerald-600 text-white shadow-2xs' 
                        : 'text-emerald-800 hover:bg-emerald-50'
                    }`}
                  >
                    <CheckCircle size={12}/> Sudah Dipasangkan ({activeDateData.pairedCount})
                  </button>
                  {selectedDate && typeof isMonthClosed === 'function' && isMonthClosed(selectedDate) ? (
                    <button
                      type="button"
                      disabled
                      className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-gray-400 bg-gray-100 border border-gray-200 flex items-center gap-1 cursor-not-allowed opacity-60 ml-1 select-none"
                      title="Periode tanggal ini telah Tutup Buku. Penghapusan tidak diizinkan."
                    >
                      <Lock size={12}/> Hapus Terkunci
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDeleteDateGroup(selectedDate)}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-bold text-red-600 hover:bg-red-50 border border-red-200 flex items-center gap-1 transition-colors ml-1"
                      title={`Hapus seluruh ${activeDateData.rows.length} mutasi tanggal ini`}
                    >
                      <Trash2 size={12}/> Hapus Tanggal Ini
                    </button>
                  )}
                </div>
              )}
            </div>

            <div>
              {displayedDateRows.length > 0 ? (
                <div className="divide-y divide-gray-100">
                  {displayedDateRows.map(row => renderMutationCard(row))}
                </div>
              ) : (
                <div className="p-10 text-center text-gray-500">
                  {activeDateData ? (
                    <div>
                      <CheckCircle size={36} className="mx-auto text-emerald-400 mb-2"/>
                      <p className="font-bold text-gray-700">Tidak ada mutasi dengan filter ini pada tanggal {formatDateIndo(selectedDate)}.</p>
                    </div>
                  ) : (
                    <div>
                      <Calendar size={36} className="mx-auto text-gray-300 mb-2"/>
                      <p className="font-bold text-gray-700">Tidak ada mutasi bank pada tanggal {selectedDate || 'ini'}.</p>
                      <p className="text-xs text-gray-400 mt-1">Silakan klik tanggal yang memiliki tanda nominal mutasi pada kalender di atas.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* ============================================================== */
        /* 🔴 TAMPILAN 2: DAFTAR SEMUA GROUP TANGGAL */
        /* ============================================================== */
        <div className="space-y-6">
          {bankRows.length > 0 && (
            <div className="mb-4 flex flex-col sm:flex-row sm:items-center gap-3 bg-white p-3 rounded-xl border border-gray-200 shadow-sm">
              <div className="flex items-center gap-2 text-gray-600 font-medium text-sm">
                <Filter size={16} /> Filter Tanggal Mutasi:
              </div>
              <MultiDateCalendar 
                uniqueDates={uniqueBankDates} 
                selectedDates={selectedBankDates} 
                onChange={setSelectedBankDates} 
              />
              <div className="text-sm text-gray-500 sm:ml-auto text-right flex flex-col sm:items-end gap-1">
                <div className="flex items-center gap-2">
                  <span>Menampilkan {filteredBankRows.length} dari {bankRows.length} data mutasi</span>
                  {selectedBankDates.length > 0 && selectedBankDates[0] !== 'Semua' && (
                    <button 
                      type="button"
                      onClick={handleDeleteFilteredDates}
                      className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-200 text-xs font-bold px-2.5 py-1 rounded-lg flex items-center gap-1 shadow-2xs transition-colors ml-2"
                      title={`Hapus seluruh mutasi untuk tanggal ${selectedBankDates.join(', ')}`}
                    >
                      <Trash2 size={13} /> Hapus Tanggal Ini ({filteredBankRows.length})
                    </button>
                  )}
                </div>
                <div className="text-xs font-bold mt-0.5 uppercase tracking-wide text-gray-400">
                  Total Filter: <span className="text-blue-600 text-base font-black">Rp {formatRp(filteredBankRows.reduce((sum, r) => sum + (Number(r.amount) || 0), 0))}</span>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-6">
            {visibleGroupedBankRows.map(([dateGroup, data]) => (
              <div key={dateGroup} className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="bg-gray-50 px-6 py-4 border-b border-gray-200 flex justify-between items-center gap-3">
                  <div className="flex items-center gap-3 flex-wrap">
                    <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                      <Database size={18} className="text-gray-400"/> {dateGroup}
                    </h3>
                    {typeof isMonthClosed === 'function' && isMonthClosed(dateGroup) ? (
                      <span className="text-xs text-indigo-700 bg-indigo-50 border border-indigo-200 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 shadow-2xs select-none">
                        <Lock size={12} className="text-indigo-600" /> Tutup Buku
                      </span>
                    ) : (
                      <button 
                        type="button"
                        onClick={() => handleDeleteDateGroup(dateGroup)}
                        className="text-xs text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 shadow-2xs transition-colors"
                        title={`Hapus seluruh ${data.rows.length} mutasi pada tanggal ${dateGroup}`}
                      >
                        <Trash2 size={12} /> Hapus Mutasi Tanggal Ini
                      </button>
                    )}
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-0.5">Total Pemasukan</div>
                    <div className="font-black text-blue-700 text-lg">Rp {formatRp(data.total)}</div>
                  </div>
                </div>
                <div className="divide-y divide-gray-100">
                  {data.rows.map(row => renderMutationCard(row))}
                </div>
              </div>
            ))}
            {groupedBankRows.length > listVisibleGroupLimit && (
              <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                <span className="text-xs font-semibold text-gray-600">
                  Menampilkan <strong>{visibleGroupedBankRows.length}</strong> dari <strong>{groupedBankRows.length}</strong> kelompok tanggal mutasi ({filteredBankRows.length} total baris) agar tampilan tetap cepat.
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setListVisibleGroupLimit((prev) => prev + 10)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                  >
                    Tampilkan 10 Tanggal Berikutnya
                  </button>
                  <button
                    type="button"
                    onClick={() => setListVisibleGroupLimit(groupedBankRows.length)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
                  >
                    Tampilkan Semua ({groupedBankRows.length})
                  </button>
                </div>
              </div>
            )}
            {groupedBankRows.length === 0 && (
              <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
                <Database size={48} className="mx-auto text-gray-300 mb-4" />
                <h3 className="text-lg font-bold text-gray-600 mb-1">Belum Ada Data Mutasi</h3>
                <p className="text-gray-500 text-sm">Upload file CSV mutasi bank Anda untuk mulai melakukan rekonsiliasi.</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 🔴 MODAL: INPUT BARU / SPLIT TRANSAKSI */}
      {/* ============================================================== */}
      {splitModal.isOpen && splitModal.bankRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-blue-50">
              <div>
                <h3 className="text-lg font-black text-blue-900">Alokasi & Validasi Uang Masuk</h3>
                <p className="text-sm text-blue-700">Tanggal: {splitModal.bankRow.date} | Ket: {splitModal.bankRow.description}</p>
              </div>
              <div className="text-right">
                <div className="text-xs text-blue-600 font-bold uppercase tracking-wider mb-1">Total Nominal Bank</div>
                <div className="text-2xl font-black text-blue-800">Rp {formatRp(splitModal.bankRow.amount)}</div>
              </div>
            </div>
            
            <div className="p-6">
              <div className="space-y-4">
                {splitModal.allocations.map((alloc) => (
                  <div key={alloc.id} className="flex flex-col md:flex-row gap-3 items-end bg-gray-50 p-4 rounded-xl border border-gray-200">
                    <div className="w-full md:flex-[0.8]">
                      <label className="block text-xs font-bold text-gray-600 mb-1">Tgl Dashboard</label>
                      <input type="date" value={alloc.targetDate} onChange={e => updateAllocation(alloc.id, 'targetDate', e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white" />
                    </div>
                    <div className="w-full md:flex-1">
                      <label className="block text-xs font-bold text-gray-600 mb-1">Kategori POS</label>
                      <select value={alloc.categoryId} onChange={e => updateAllocation(alloc.id, 'categoryId', e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white">
                        <option value="">-- Pilih --</option>
                        {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                    <div className="w-full md:flex-1">
                      <label className="block text-xs font-bold text-gray-600 mb-1">Item POS</label>
                      <select value={alloc.itemId} onChange={e => updateAllocation(alloc.id, 'itemId', e.target.value)} disabled={!alloc.categoryId} className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white">
                        <option value="">-- Pilih Item --</option>
                        {getItemsForCategory(alloc.categoryId).map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                      </select>
                    </div>
                    <div className="w-full md:flex-[1.2]">
                      <label className="block text-xs font-bold text-gray-600 mb-1">Hubungkan Bukti API</label>
                      <select 
                        value={alloc.apiRefId} 
                        onChange={e => {
                          const selectedId = e.target.value;
                          const itemFound = apiData.find(d => String(d.id) === String(selectedId));
                          updateAllocation(alloc.id, 'apiRefId', selectedId);
                          if (itemFound) {
                            const itemNominal = itemFound.jumlahTransferNumeric || (typeof itemFound.jumlahTransfer === 'string' ? Number(itemFound.jumlahTransfer.replace(/[^0-9]/g, '')) : itemFound.jumlahTransfer) || 0;
                            if (!alloc.amount || Number(alloc.amount) === Number(splitModal.bankRow.amount) || Number(alloc.amount) === 0) {
                              updateAllocation(alloc.id, 'amount', itemNominal);
                            }
                            if (itemFound.tanggal_transfer) {
                              updateAllocation(alloc.id, 'targetDate', itemFound.tanggal_transfer);
                            }
                            const foundProof = itemFound.buktiTransferUrl || itemFound.buktiTransferDocUrl || itemFound.pksDriveUrl || itemFound.fileUrl || itemFound.url || '';
                            if (foundProof) {
                              updateAllocation(alloc.id, 'proofUrl', foundProof);
                            }
                            const foundTenant = itemFound.nama_penyewa || itemFound.namaPerusahaan || '';
                            if (foundTenant) {
                              updateAllocation(alloc.id, 'tenant', foundTenant);
                            }
                            const foundLoc = itemFound.lokasi_sewa || itemFound.namaProduk || '';
                            if (foundLoc) {
                              updateAllocation(alloc.id, 'location', foundLoc);
                            }
                            const foundTanggalSewa = itemFound.tanggal_sewa || itemFound.tanggalPemakaian || '';
                            if (foundTanggalSewa) {
                              updateAllocation(alloc.id, 'tanggalSewa', foundTanggalSewa);
                            }
                          } else if (!selectedId) {
                            updateAllocation(alloc.id, 'proofUrl', '');
                          }
                        }} 
                        className="w-full p-2 border border-gray-300 rounded-lg text-sm bg-white text-indigo-700 font-bold"
                      >
                        <option value="">-- Tanpa Bukti API --</option>
                        {(() => {
                          // Filter bukti API: jangan tampilkan yang sudah dipasangkan agar tidak terjadi double / salah pilih
                          const availableApis = validApiData.filter(d => {
                            if (String(d.id) === String(alloc.apiRefId)) return true;
                            // Jangan tampilkan jika sudah dipilih di pecahan alokasi lain pada modal yang sama
                            const isChosenInOtherAlloc = Array.isArray(splitModal.allocations) && splitModal.allocations.some(other => other.id !== alloc.id && String(other.apiRefId) === String(d.id));
                            if (isChosenInOtherAlloc) return false;
                            // Jangan tampilkan jika sudah terpasang di mutasi bank lain atau laporan dashboard
                            const matchedInfo = getMatchedInfoForApi(d);
                            if (matchedInfo.isMatched) return false;
                            return true;
                          });

                          return availableApis.map(d => {
                            const nominal = d.jumlahTransferNumeric || (typeof d.jumlahTransfer === 'string' ? Number(d.jumlahTransfer.replace(/[^0-9]/g, '')) : d.jumlahTransfer) || 0;
                            const labelTenant = d.nama_penyewa || d.namaPerusahaan || '';
                            const labelDetail = d.lokasi_sewa || d.namaProduk || '';
                            return (
                              <option key={d.id} value={d.id}>
                                [{d.tipe_transaksi || d.source}] {labelTenant} - Rp {formatRp(nominal)} {labelDetail ? `(${labelDetail})` : ''}
                              </option>
                            );
                          });
                        })()}
                      </select>
                    </div>
                    <div className="w-full md:flex-[0.8]">
                      <label className="block text-xs font-bold text-gray-600 mb-1">Nominal</label>
                      <input type="number" value={alloc.amount} onChange={e => updateAllocation(alloc.id, 'amount', e.target.value)} className="w-full p-2 border border-gray-300 rounded-lg text-sm font-bold text-right" />
                    </div>
                    <div className="pb-1">
                      <button onClick={() => removeAllocation(alloc.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg"><Trash size={18}/></button>
                    </div>
                  </div>
                ))}
              </div>

              <button onClick={addAllocation} className="mt-4 flex items-center gap-2 text-blue-600 font-bold text-sm hover:bg-blue-50 px-4 py-2 rounded-lg transition-colors">
                <Plus size={16}/> Tambah Pecahan Baru
              </button>

              <div className="mt-8 flex justify-end gap-3 border-t border-gray-100 pt-6">
                <button onClick={() => setSplitModal({isOpen:false})} className="px-6 py-2.5 rounded-xl font-bold text-gray-600 hover:bg-gray-100">Batal</button>
                <button onClick={saveSplit} className="px-6 py-2.5 rounded-xl font-bold text-white bg-green-600 hover:bg-green-700 shadow-md flex items-center gap-2">
                  <CheckCircle size={18}/> Simpan Alokasi
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 🔴 MODAL: PASANGKAN DENGAN PENDAPATAN DASHBOARD (H-1) */}
      {/* ============================================================== */}
      {linkModal.isOpen && linkModal.bankRow && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-6 border-b border-indigo-100 flex justify-between items-center bg-indigo-50 shrink-0">
              <div>
                <h3 className="text-lg font-black text-indigo-900 flex items-center gap-2"><LinkIcon size={20}/> Pasangkan dengan Pendapatan Dashboard</h3>
                <p className="text-sm text-indigo-700 mt-1">Mutasi: {linkModal.bankRow.date} | {linkModal.bankRow.description}</p>
              </div>
              <div className="text-right bg-white p-2 px-4 rounded-xl shadow-sm">
                <div className="text-xs text-indigo-600 font-bold uppercase tracking-wider mb-0.5">Nominal Mutasi</div>
                <div className="text-xl font-black text-indigo-800">Rp {formatRp(linkModal.bankRow.amount)}</div>
              </div>
            </div>
            
            <div className="p-6 overflow-y-auto bg-gray-50 flex-1">
              {/* ============================================================== */}
              {/* 🔴 TAMPILAN PEMILIH TANGGAL BERBENTUK KALENDER INTERAKTIF */}
              {/* ============================================================== */}
              <div className="mb-5 bg-white rounded-2xl border border-indigo-100 shadow-xs overflow-hidden">
                {/* Header Kontrol Pemilih Tanggal */}
                <div className="p-3.5 bg-gradient-to-r from-slate-50 to-indigo-50/60 border-b border-indigo-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
                      <Calendar size={15} /> Tanggal Dipilih:
                    </div>
                    <span className="text-xs font-black px-2.5 py-1 rounded-lg bg-indigo-600 text-white shadow-2xs">
                      {linkModalFilterDate === 'Semua' 
                        ? `Semua Tanggal (${unlinkedItems.length} item)` 
                        : formatDateIndo(linkModalFilterDate)}
                    </span>
                  </div>

                  {/* Tombol Cepat (Presets) & Toggle Lipat Kalender */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setLinkModalFilterDate('Semua')}
                      className={`text-xs px-2.5 py-1 rounded-lg font-bold transition-all ${
                        linkModalFilterDate === 'Semua'
                          ? 'bg-indigo-700 text-white shadow-2xs'
                          : 'bg-white text-gray-600 hover:bg-indigo-50 border border-gray-200'
                      }`}
                    >
                      Semua Tanggal
                    </button>

                    {linkBankDates.h1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setLinkModalFilterDate(linkBankDates.h1);
                          const parts = linkBankDates.h1.split('-');
                          if (parts.length === 3) setLinkModalCalendarMonth(new Date(Number(parts[0]), Number(parts[1]) - 1, 1));
                        }}
                        className={`text-xs px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
                          linkModalFilterDate === linkBankDates.h1
                            ? 'bg-blue-600 text-white shadow-2xs'
                            : 'bg-white text-blue-700 hover:bg-blue-50 border border-blue-200'
                        }`}
                        title="Pilih transaksi pendapatan H-1 sebelum uang masuk"
                      >
                        <span className="bg-blue-100 text-blue-800 text-[10px] px-1 rounded font-black">H-1</span>
                        {linkBankDates.h1}
                        {linkModalCalendar.itemsByDate[linkBankDates.h1] && (
                          <span className="text-[10px] bg-blue-200 text-blue-900 px-1 rounded-full font-black">
                            {linkModalCalendar.itemsByDate[linkBankDates.h1].count}
                          </span>
                        )}
                      </button>
                    )}

                    {linkBankDates.h2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setLinkModalFilterDate(linkBankDates.h2);
                          const parts = linkBankDates.h2.split('-');
                          if (parts.length === 3) setLinkModalCalendarMonth(new Date(Number(parts[0]), Number(parts[1]) - 1, 1));
                        }}
                        className={`text-xs px-2.5 py-1 rounded-lg font-bold transition-all flex items-center gap-1 ${
                          linkModalFilterDate === linkBankDates.h2
                            ? 'bg-purple-600 text-white shadow-2xs'
                            : 'bg-white text-purple-700 hover:bg-purple-50 border border-purple-200'
                        }`}
                        title="Pilih transaksi pendapatan H-2 sebelum uang masuk"
                      >
                        <span className="bg-purple-100 text-purple-800 text-[10px] px-1 rounded font-black">H-2</span>
                        {linkBankDates.h2}
                        {linkModalCalendar.itemsByDate[linkBankDates.h2] && (
                          <span className="text-[10px] bg-purple-200 text-purple-900 px-1 rounded-full font-black">
                            {linkModalCalendar.itemsByDate[linkBankDates.h2].count}
                          </span>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsLinkCalendarCollapsed(prev => !prev)}
                      className="text-xs text-indigo-700 hover:text-indigo-900 bg-white hover:bg-indigo-50 border border-indigo-200 px-2 py-1 rounded-lg font-bold flex items-center gap-1 transition-colors ml-1"
                    >
                      {isLinkCalendarCollapsed ? "📅 Buka Kalender" : "▲ Lipat"}
                    </button>
                  </div>
                </div>

                {/* Badan Kalender Bulanan */}
                {!isLinkCalendarCollapsed && (
                  <div className="p-3 sm:p-4 bg-white">
                    {/* Navigasi Bulan */}
                    <div className="flex justify-between items-center mb-2.5 pb-2 border-b border-gray-100">
                      <div className="flex items-center gap-1.5 sm:gap-2">
                        <button 
                          type="button" 
                          onClick={prevLinkMonth} 
                          className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-700 transition-colors shadow-2xs"
                          title="Bulan Sebelumnya"
                        >
                          <ChevronLeft size={16}/>
                        </button>
                        <span className="text-xs sm:text-sm font-black text-gray-800 uppercase tracking-wide min-w-[140px] text-center">
                          {linkModalCalendarMonth.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
                        </span>
                        <button 
                          type="button" 
                          onClick={nextLinkMonth} 
                          className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-700 transition-colors shadow-2xs"
                          title="Bulan Berikutnya"
                        >
                          <ChevronRight size={16}/>
                        </button>
                        <button 
                          type="button" 
                          onClick={jumpToBankMonth} 
                          className="text-[11px] font-bold text-indigo-700 hover:text-indigo-900 bg-indigo-50 px-2 py-1 rounded-lg border border-indigo-200 ml-1 transition-colors"
                        >
                          Bulan Mutasi
                        </button>
                      </div>

                      <div className="text-[11px] text-gray-400 font-medium hidden sm:flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 text-indigo-700 font-bold">
                          <span className="w-2 h-2 rounded-full bg-indigo-500"></span> Ada Pendapatan
                        </span>
                        <span>• Klik tanggal untuk melihat item</span>
                      </div>
                    </div>

                    {/* Nama Hari */}
                    <div className="grid grid-cols-7 gap-1 mb-1 text-center select-none">
                      {['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((d, i) => (
                        <div key={d} className={`text-[10px] font-black uppercase py-0.5 ${i === 0 ? 'text-rose-500' : 'text-gray-400'}`}>
                          {d}
                        </div>
                      ))}
                    </div>

                    {/* Sel Hari Kalender */}
                    <div className="grid grid-cols-7 gap-1 select-none">
                      {linkModalCalendar.blanks.map(b => (
                        <div key={`blank-${b}`} className="h-10 sm:h-12 bg-gray-50/40 rounded-lg"></div>
                      ))}

                      {linkModalCalendar.days.map(d => {
                        const isSelected = linkModalFilterDate === d.dateStr;
                        return (
                          <button
                            type="button"
                            key={d.dateStr}
                            onClick={() => setLinkModalFilterDate(d.dateStr)}
                            className={`h-10 sm:h-12 p-1 rounded-lg border transition-all flex flex-col justify-between items-center text-left ${
                              isSelected
                                ? 'bg-indigo-600 text-white border-indigo-700 shadow-md ring-2 ring-indigo-400 z-10'
                                : d.hasExactMatch
                                  ? 'bg-emerald-50 border-emerald-400 hover:bg-emerald-100 text-emerald-950 font-bold shadow-xs ring-1 ring-emerald-300'
                                  : d.hasData
                                    ? 'bg-indigo-50/80 border-indigo-300 hover:bg-indigo-100 hover:border-indigo-500 text-indigo-950 font-bold shadow-2xs'
                                    : 'bg-white border-gray-100 text-gray-400 hover:bg-gray-50 hover:text-gray-700'
                            }`}
                            title={d.hasData ? `${d.dateStr}: ${d.count} item (Rp ${formatRp(d.nominal)})` : d.dateStr}
                          >
                            <div className="flex items-center justify-between w-full px-0.5">
                              <span className={`text-[11px] sm:text-xs font-black ${isSelected ? 'text-white' : d.hasData ? 'text-indigo-900' : 'text-gray-600'}`}>
                                {d.day}
                              </span>
                              {d.isH1 && !isSelected && (
                                <span className="text-[8px] bg-blue-100 text-blue-800 font-extrabold px-1 rounded">H-1</span>
                              )}
                              {d.isH2 && !isSelected && (
                                <span className="text-[8px] bg-purple-100 text-purple-800 font-extrabold px-1 rounded">H-2</span>
                              )}
                              {d.hasExactMatch && !isSelected && (
                                <span className="text-[8px] bg-emerald-100 text-emerald-800 font-black px-1 rounded border border-emerald-300">✓ Match</span>
                              )}
                            </div>

                            {d.hasData ? (
                              <div className="w-full flex items-center justify-between gap-0.5">
                                <span className={`text-[9px] font-black px-1 rounded ${isSelected ? 'bg-indigo-800 text-indigo-100' : 'bg-indigo-200/90 text-indigo-900'}`}>
                                  {d.count} item
                                </span>
                                <span className={`text-[8px] font-bold truncate hidden sm:inline ${isSelected ? 'text-indigo-100' : 'text-indigo-700'}`}>
                                  {formatCompactRp(d.nominal)}
                                </span>
                              </div>
                            ) : (
                              <div className="text-[8px] text-gray-300">-</div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
              
              {/* Banner Informasi Validasi Nominal & Mode Gabungan */}
              <div className="mb-3.5 flex flex-col gap-2.5 p-3 rounded-xl bg-slate-100/90 border border-slate-200 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-gray-700">Target Nominal Mutasi:</span>
                    <span className="font-black text-indigo-700 bg-white px-2.5 py-0.5 rounded-lg border border-indigo-200 text-sm">
                      Rp {formatRp(linkModal.bankRow.amount)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        setIsMultiLinkMode(prev => {
                          const next = !prev;
                          if (!next) setMultiSelectedTargets([]);
                          return next;
                        });
                      }}
                      className={`px-3 py-1.5 rounded-lg font-extrabold text-xs border transition-all flex items-center gap-1.5 cursor-pointer ${
                        isMultiLinkMode
                          ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                          : 'bg-white text-indigo-700 border-indigo-300 hover:bg-indigo-50'
                      }`}
                      title="Aktifkan jika nominal mutasi berasal dari gabungan >1 kategori / tanggal / susulan"
                    >
                      <Plus size={13} />
                      <span>{isMultiLinkMode ? 'Mode Gabungan: AKTIF' : 'Gabungkan >1 Kategori'}</span>
                    </button>
                  </div>
                </div>

                {!isMultiLinkMode ? (
                  <div className="text-[11px] text-gray-500 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                    <span>
                      Hanya item dengan <strong>nominal yang sama persis</strong> yang dapat dipasangkan langsung. Jika merupakan gabungan dari beberapa tanggal/susulan, klik <strong>Gabungkan &gt;1 Kategori</strong>.
                    </span>
                  </div>
                ) : (
                  <div className="bg-white border-2 border-indigo-300 rounded-xl p-3 space-y-2.5 shadow-sm">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-black text-indigo-900">
                          Terpilih ({multiSelectedTargets.length} Kategori): Rp {formatRp(multiSelectedTotal)}
                        </span>
                        {multiRemainingNeeded === 0 && multiSelectedTargets.length > 0 ? (
                          <span className="text-[11px] font-black text-emerald-700 bg-emerald-50 border border-emerald-300 px-2 py-0.5 rounded-md">
                            ✓ Total Cocok 100%
                          </span>
                        ) : (
                          <span className="text-[11px] font-black text-amber-800 bg-amber-50 border border-amber-300 px-2 py-0.5 rounded-md">
                            Sisa Kurang: Rp {formatRp(multiRemainingNeeded)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {multiRemainingNeeded > 0 && exactRemainingCandidates.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (exactRemainingCandidates.length === 1) {
                                const matchDate = exactRemainingCandidates[0].date;
                                setLinkModalFilterDate(matchDate);
                                const parts = matchDate.split('-');
                                if (parts.length === 3) {
                                  setLinkModalCalendarMonth(new Date(Number(parts[0]), Number(parts[1]) - 1, 1));
                                }
                              } else {
                                setLinkModalFilterDate('Semua');
                              }
                            }}
                            className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-400 font-black text-[11px] px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer"
                            title="Langsung tampilkan pos yang nominalnya persis sama dengan sisa kekurangan"
                          >
                            Cari Sisa Rp {formatRp(multiRemainingNeeded)} ({exactRemainingCandidates.length} ketemu)
                          </button>
                        )}

                        {multiSelectedTargets.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setMultiSelectedTargets([])}
                            className="text-[11px] font-bold text-gray-600 hover:bg-gray-100 border border-gray-200 px-2 py-1.5 rounded-lg"
                          >
                            Reset Pilihan
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={multiSelectedTargets.length === 0 || multiRemainingNeeded !== 0}
                          onClick={handleConfirmMultiLink}
                          className="bg-emerald-600 hover:bg-emerald-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white font-black text-xs px-3.5 py-1.5 rounded-lg shadow-sm flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <LinkIcon size={13} /> Pasangkan Gabungan ({multiSelectedTargets.length})
                        </button>
                      </div>
                    </div>

                    {multiSelectedTargets.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-indigo-100">
                        {multiSelectedTargets.map((sel) => (
                          <div
                            key={getCandidateUid(sel)}
                            className="inline-flex items-center gap-1.5 bg-indigo-50 border border-indigo-200 text-indigo-900 px-2.5 py-1 rounded-lg text-[11px] font-bold"
                          >
                            <span>
                              [{sel.date}] {sel.name}{sel.isSusulan && sel.validDate ? ` (Susulan: ${sel.validDate})` : ''} — Rp {formatRp(sel.nominal)}
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleMultiTarget(sel)}
                              className="text-rose-500 hover:text-rose-700 font-black px-1 rounded hover:bg-rose-100"
                              title="Hapus dari pilihan gabungan"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-indigo-700/80 italic">
                        Pilih kategori di bawah ini hingga totalnya pas <strong>Rp {formatRp(linkModal.bankRow.amount)}</strong> (bisa lintas tanggal / termasuk item Susulan).
                      </div>
                    )}
                  </div>
                )}
              </div>

              {candidateItems.length === 0 ? (
                <div className="text-center p-10 bg-white rounded-xl border border-dashed border-gray-300">
                  <CheckCircle size={40} className="mx-auto text-gray-300 mb-3" />
                  <p className="text-gray-500 font-bold">Semua data pendapatan sudah dipasangkan / belum ada data.</p>
                  <p className="text-xs text-gray-400 mt-1">Gunakan "Input Baru" jika mutasi ini belum pernah diinput di dashboard.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {candidateItems.map(item => {
                    const bankAmount = Number(linkModal.bankRow?.amount || 0);
                    const itemAmount = Number(item.nominal || 0);
                    const isMatch = (bankAmount === itemAmount);
                    const diff = Math.abs(bankAmount - itemAmount);
                    const isSelectedInMulti = isMultiLinkMode && multiSelectedTargets.some(t => getCandidateUid(t) === getCandidateUid(item));
                    const fitsMultiRemaining = isMultiLinkMode && !isSelectedInMulti && itemAmount <= multiRemainingNeeded;
                    const isExactRemaining = isMultiLinkMode && !isSelectedInMulti && multiSelectedTargets.length > 0 && multiRemainingNeeded > 0 && itemAmount === multiRemainingNeeded;
                    const isCardActive = isMultiLinkMode ? (isSelectedInMulti || fitsMultiRemaining) : isMatch;

                    return (
                      <div 
                        key={`${item.date}_${item.type}_${item.groupKey}`}
                        className={`text-left p-4 rounded-xl border transition-all relative overflow-hidden flex flex-col justify-between ${
                          isSelectedInMulti
                            ? 'bg-indigo-50/70 border-2 border-indigo-600 shadow-md ring-1 ring-indigo-300'
                            : isExactRemaining || (!isMultiLinkMode && isMatch)
                              ? 'bg-white border-2 border-emerald-500 hover:border-emerald-600 shadow-md ring-1 ring-emerald-300'
                              : isCardActive
                                ? 'bg-white border-2 border-blue-300 hover:border-blue-500 shadow-sm'
                                : 'bg-gray-50/90 border-gray-200 opacity-60 select-none'
                        }`}
                      >
                        {(isExactRemaining || (!isMultiLinkMode && isMatch)) && (
                          <div className="absolute top-0 left-0 w-1.5 h-full bg-emerald-500"></div>
                        )}
                        {isSelectedInMulti && (
                          <div className="absolute top-0 left-0 w-1.5 h-full bg-indigo-600"></div>
                        )}
                        <div>
                          <div className="flex justify-between items-start mb-2 gap-2">
                            <div className={`font-bold text-sm sm:text-base leading-snug ${isCardActive ? 'text-gray-900' : 'text-gray-500'}`}>
                              {item.name}
                            </div>
                            <div className="text-right shrink-0">
                              <div className={`font-black text-base sm:text-lg ${isSelectedInMulti ? 'text-indigo-700' : isCardActive ? 'text-emerald-700' : 'text-gray-500'}`}>
                                Rp {formatRp(item.nominal)}
                              </div>
                            </div>
                          </div>

                          <div className="flex gap-1.5 items-center text-xs text-gray-500 flex-wrap">
                            <span className="bg-gray-100 px-2 py-0.5 rounded font-bold text-gray-700">Tgl Dashboard: {item.date}</span>
                            <span className="bg-gray-100 px-2 py-0.5 rounded uppercase font-semibold text-gray-600">{item.type}</span>
                            {item.isSusulan && (
                              <span className="bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black px-2 py-0.5 rounded uppercase">
                                Susulan: {item.validDate || '-'}
                              </span>
                            )}
                            {!isMultiLinkMode ? (
                              isMatch ? (
                                <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-black px-2 py-0.5 rounded-md flex items-center gap-1 shadow-2xs">
                                  <CheckCircle size={12} /> Nominal Sesuai
                                </span>
                              ) : (
                                <span className="bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold px-2 py-0.5 rounded-md flex items-center gap-1">
                                  <AlertCircle size={11} /> Beda Rp {formatRp(diff)} (Tidak Sesuai)
                                </span>
                              )
                            ) : isSelectedInMulti ? (
                              <span className="bg-indigo-100 text-indigo-800 border border-indigo-300 text-[11px] font-black px-2 py-0.5 rounded-md flex items-center gap-1">
                                <Check size={12} /> Dipilih di Gabungan
                              </span>
                            ) : isExactRemaining ? (
                              <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-black px-2 py-0.5 rounded-md flex items-center gap-1 shadow-2xs">
                                <CheckCircle size={12} /> Cocok Sisa Rp {formatRp(multiRemainingNeeded)}
                              </span>
                            ) : fitsMultiRemaining ? (
                              <span className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold px-2 py-0.5 rounded-md">
                                Dapat Digabung
                              </span>
                            ) : (
                              <span className="bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold px-2 py-0.5 rounded-md">
                                Melebihi Sisa Target
                              </span>
                            )}
                          </div>

                          {item.note && (
                            <div className="mt-2 text-xs text-gray-500 line-clamp-1 italic">
                              "{item.note}"
                            </div>
                          )}
                        </div>

                        {/* Area Tombol Aksi */}
                        <div className="mt-3.5 pt-3 border-t border-gray-100 flex items-center justify-between">
                          {!isMultiLinkMode ? (
                            isMatch ? (
                              <>
                                <span className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                                  <Check size={14} /> Nilai cocok 100%
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleLink(item)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs px-4 py-2 rounded-lg shadow-sm hover:shadow transition-all flex items-center gap-1.5 active:scale-95 cursor-pointer"
                                >
                                  <LinkIcon size={14} /> Pasangkan Data
                                </button>
                              </>
                            ) : (
                              <div className="text-[11px] text-gray-400 font-medium italic flex items-center justify-between w-full">
                                <span>Nominal berbeda dengan mutasi</span>
                                <span className="text-rose-500 font-bold text-xs bg-rose-50 border border-rose-100 px-2 py-0.5 rounded">Terkunci</span>
                              </div>
                            )
                          ) : isSelectedInMulti ? (
                            <>
                              <span className="text-xs text-indigo-700 font-bold flex items-center gap-1">
                                <Check size={14} /> Masuk keranjang gabungan
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleMultiTarget(item)}
                                className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 font-black text-xs px-3 py-1.5 rounded-lg transition-all cursor-pointer"
                              >
                                Batal Pilih
                              </button>
                            </>
                          ) : fitsMultiRemaining ? (
                            <>
                              <span className="text-xs text-gray-600 font-semibold">
                                Sisa nanti: Rp {formatRp(multiRemainingNeeded - itemAmount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => toggleMultiTarget(item)}
                                className={`${
                                  isExactRemaining
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : 'bg-indigo-600 hover:bg-indigo-700'
                                } text-white font-black text-xs px-4 py-2 rounded-lg shadow-sm flex items-center gap-1.5 active:scale-95 cursor-pointer`}
                              >
                                <Plus size={14} /> {isExactRemaining ? 'Pilih (Pas Sisa!)' : 'Pilih ke Gabungan'}
                              </button>
                            </>
                          ) : (
                            <div className="text-[11px] text-gray-400 font-medium italic flex items-center justify-between w-full">
                              <span>Melebihi sisa Rp {formatRp(multiRemainingNeeded)}</span>
                              <span className="text-rose-500 font-bold text-xs bg-rose-50 border border-rose-100 px-2 py-0.5 rounded">Terkunci</span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-gray-200 bg-white flex justify-end shrink-0">
              <button onClick={() => { setIsMultiLinkMode(false); setMultiSelectedTargets([]); setLinkModal({isOpen:false}); }} className="px-6 py-2 rounded-xl font-bold text-gray-600 hover:bg-gray-100 transition-colors">Batal</button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 🔴 MODAL: EDIT KETERANGAN / BATALKAN PASANGAN */}
      {/* ============================================================== */}
      {editModal.isOpen && editModal.row && (() => {
        const isModalRowLocked = isRowClosed(editModal.row);

        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden">
              <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-lg text-gray-800">
                    {isModalRowLocked ? 'Detail Pasangan Mutasi Bank' : 'Edit Mutasi Bank'}
                  </h3>
                  {isModalRowLocked && (
                    <span className="text-[10px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">
                      <Lock size={10} className="text-indigo-600"/> Terkunci
                    </span>
                  )}
                </div>
              </div>
              <div className="p-6">
                <div className="mb-4">
                  <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wider">Keterangan / Nama Pentransfer</label>
                  <textarea 
                    value={editModal.proof}
                    disabled={isModalRowLocked}
                    onChange={e => setEditModal(prev => ({...prev, proof: e.target.value}))}
                    className={`w-full border rounded-xl p-3 text-sm outline-none ${isModalRowLocked ? 'bg-gray-100 text-gray-600 border-gray-200 cursor-not-allowed' : 'border-gray-300 focus:ring-2 focus:ring-blue-500'}`}
                    rows={2}
                    placeholder="Contoh: Transfer dari Zainal Abidin PT..."
                  />
                </div>
                <div className="mb-5">
                  <label className="block text-xs font-bold text-gray-600 mb-1.5 uppercase tracking-wider">Link Bukti Transfer (URL / Google Drive / Gambar)</label>
                  <input 
                    type="text"
                    disabled={isModalRowLocked}
                    value={editModal.proofUrl || ''}
                    onChange={e => setEditModal(prev => ({...prev, proofUrl: e.target.value}))}
                    className={`w-full border rounded-xl p-2.5 text-sm outline-none font-medium ${isModalRowLocked ? 'bg-gray-100 text-gray-600 border-gray-200 cursor-not-allowed' : 'border-gray-300 focus:ring-2 focus:ring-blue-500'}`}
                    placeholder="https://drive.google.com/... atau https://..."
                  />
                  {editModal.proofUrl && (
                    <div className="mt-1.5 flex items-center gap-3">
                      <button 
                        type="button" 
                        onClick={(e) => handleViewProof(e, editModal.proofUrl)} 
                        className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1"
                      >
                        <LinkIcon size={12}/> Uji Buka Link Bukti
                      </button>
                      {!isModalRowLocked && (
                        <button
                          type="button"
                          onClick={() => setEditModal(prev => ({ ...prev, proofUrl: '' }))}
                          className="text-xs text-red-600 hover:text-red-800 font-bold flex items-center gap-1"
                        >
                          <Trash2 size={12}/> Hapus Link Bukti
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {isModalRowLocked ? (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-2">
                    <h4 className="text-sm font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                      <Lock size={16} className="text-amber-700"/> Status Pasangan Terkunci (Tutup Buku)
                    </h4>
                    <p className="text-xs text-amber-800 font-medium leading-relaxed">
                      Periode transaksi mutasi atau laporan harian ini telah <b>TUTUP BUKU</b>.
                      Seluruh status pasangan, alokasi STSU, dan bukti transfer dikunci permanen agar data rekapitulasi keuangan tidak berubah atau terlepas.
                    </p>
                  </div>
                ) : (
                  <div className="bg-red-50 border border-red-100 rounded-xl p-4 mb-2">
                    <h4 className="text-sm font-bold text-red-800 mb-1 flex items-center gap-1.5"><RotateCcw size={16}/> Salah Pasang?</h4>
                    <p className="text-[11px] text-red-700 font-medium mb-3">
                      {editModal.row?.status === 'matched' || editModal.row?.isFromInputBaru || editModal.row?.inputBaruAllocations
                        ? "Mutasi ini dibuat melalui 'Input Baru'. Jika dibatalkan, data pendapatan terkait di dashboard akan otomatis dihapus."
                        : "Jika mutasi ini salah dipasangkan, Anda dapat membatalkannya untuk mengembalikan mutasi ini menjadi Pending."}
                    </p>
                    <button onClick={() => {
                      const isInputBaru = editModal.row?.status === 'matched' || editModal.row?.isFromInputBaru || editModal.row?.inputBaruAllocations;
                      const confirmMsg = isInputBaru
                        ? 'Yakin ingin membatalkan pasangan? Karena mutasi ini berasal dari "Input Baru", data pendapatan terkait di dashboard akan otomatis dihapus.'
                        : 'Yakin ingin membatalkan status pasangan pada mutasi ini?';
                      if (confirm(confirmMsg)) {
                        if (onUnlinkBankRow) onUnlinkBankRow(editModal.row);
                        setEditModal({isOpen:false, row:null, proof:'', proofUrl:''});
                      }
                    }} className="text-xs font-bold text-white bg-red-600 hover:bg-red-700 px-3 py-1.5 rounded-lg shadow-sm transition-colors w-full text-center flex items-center justify-center gap-1">
                      <RotateCcw size={14} /> Batalkan Pasangan
                    </button>
                  </div>
                )}
              </div>
              <div className="p-4 border-t border-gray-100 flex justify-end gap-2 bg-gray-50">
                <button onClick={() => setEditModal({isOpen:false, row:null, proof:'', proofUrl:''})} className="px-4 py-2 font-bold text-gray-600 hover:bg-gray-200 rounded-xl text-sm transition-colors">
                  {isModalRowLocked ? 'Tutup' : 'Batal'}
                </button>
                {!isModalRowLocked && (
                  <button onClick={() => {
                    const prevUrl = editModal.row?.proofUrl || editModal.row?.linkedTo?.proofUrl || '';
                    const cleanNextUrl = String(editModal.proofUrl || '').trim();
                    const clearProof = Boolean(prevUrl && !cleanNextUrl);
                    if (onUpdateBankRow) onUpdateBankRow(editModal.row.id, { transferProof: editModal.proof, proofUrl: cleanNextUrl, clearProof });
                    setEditModal({isOpen:false, row:null, proof:'', proofUrl:''});
                  }} className="px-5 py-2 font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl text-sm transition-colors shadow-sm">Simpan Keterangan</button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

    </div>
  );
}
