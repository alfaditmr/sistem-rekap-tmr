// ==========================================
// 🔴 MODUL HELPER & FORMATTER SISTEM REKAP TMR
// ==========================================

/**
 * Mengamankan konversi data ke string agar tidak terjadi crash / null pointer
 */
export const safeString = (val) => {
  if (val === null || val === undefined) return "";
  if (typeof val === 'object') {
    try { return JSON.stringify(val); } catch(e) { return ""; }
  }
  return String(val);
};

/**
 * Sanitasi payload untuk Firestore (mencegah error value 'undefined' & 'Nested arrays are not supported')
 */
export const sanitizeForFirestore = (data) => {
  if (data === undefined) return null;
  
  // 1. Bersihkan undefined, raw tabel 2D (nested arrays), string data: URI, blob:, dan sampah base64 gambar raksasa.
  // Menjaga agar link bukti transfer valid (Google Drive, Cloud Storage, dll) tetap aman dan tidak terpotong.
  let sanitized = JSON.parse(JSON.stringify(data, (key, value) => {
    if (value === undefined) return null;
    // Hapus tabel mentah 2D dari bot 3A jika sempat tersimpan agar tidak memicu error Nested Arrays di Firestore
    if (key === 'rawSummaryTable' || key === 'rawTicketTable') {
      return undefined;
    }
    // Firestore melarang keras Array di dalam Array (Nested Arrays): ubah sub-array menjadi objek atau string
    if (Array.isArray(value)) {
      return value.map(item => {
        if (Array.isArray(item)) {
          return item.join(' | ');
        }
        return item;
      });
    }
    if (typeof value === 'string') {
      const trimmed = value.trim();
      const isHttpUrl = trimmed.startsWith('http://') || trimmed.startsWith('https://');
      if (
        trimmed.startsWith('data:') || 
        trimmed.startsWith('blob:') || 
        (!isHttpUrl && trimmed.length > 500) ||
        trimmed.length > 3000
      ) {
        return '';
      }
    }
    return value;
  }));

  // 2. Proteksi batas keras Firestore 1.048.576 bytes (1 MB) jika data sangat banyak
  try {
    if (Array.isArray(sanitized.bankRows) && sanitized.bankRows.length > 400) {
      const jsonStr = JSON.stringify(sanitized);
      if (jsonStr.length > 900000) {
        console.warn(`Firestore payload besar (${jsonStr.length} bytes). Memangkas baris pending lama untuk mencegah penolakan...`);
        const matched = sanitized.bankRows.filter(r => r.status === 'matched' || r.status === 'linked');
        const pending = sanitized.bankRows.filter(r => r.status !== 'matched' && r.status !== 'linked');
        sanitized.bankRows = [...matched, ...pending.slice(-250)];
      }
    }
  } catch (e) {
    console.warn("sanitizeForFirestore size guard warning:", e);
  }

  return sanitized;
};

/**
 * Mengubah angka menjadi teks terbilang Bahasa Indonesia
 */
export function terbilang(angka, depth = 0) {
  if (depth > 20) return ""; 
  const num = Number(angka);
  if (isNaN(num) || !isFinite(num)) return ""; 
  
  let val = Math.floor(Math.abs(num));
  if (val === 0) return "nol";
  
  const huruf = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "delapan", "sembilan", "sepuluh", "sebelas"];
  let divide = 0; let word = "";
  
  if (val < 12) return huruf[val];
  else if (val < 20) return terbilang(val - 10, depth + 1) + " belas";
  else if (val < 100) { divide = Math.floor(val / 10); word = huruf[divide] + " puluh"; let rem = val % 10; return rem > 0 ? word + " " + terbilang(rem, depth + 1) : word; }
  else if (val < 200) { let rem = val - 100; return rem > 0 ? "seratus " + terbilang(rem, depth + 1) : "seratus"; }
  else if (val < 1000) { divide = Math.floor(val / 100); word = huruf[divide] + " ratus"; let rem = val % 100; return rem > 0 ? word + " " + terbilang(rem, depth + 1) : word; }
  else if (val < 2000) { let rem = val - 1000; return rem > 0 ? "seribu " + terbilang(rem, depth + 1) : "seribu"; }
  else if (val < 1000000) { divide = Math.floor(val / 1000); word = terbilang(divide, depth + 1) + " ribu"; let rem = val % 1000; return rem > 0 ? word + " " + terbilang(rem, depth + 1) : word; }
  else if (val < 1000000000) { divide = Math.floor(val / 1000000); word = terbilang(divide, depth + 1) + " juta"; let rem = val % 1000000; return rem > 0 ? word + " " + terbilang(rem, depth + 1) : word; }
  else if (val < 1000000000000) { divide = Math.floor(val / 1000000000); word = terbilang(divide, depth + 1) + " miliar"; let rem = val % 1000000000; return rem > 0 ? word + " " + terbilang(rem, depth + 1) : word; }
  else if (val < 1000000000000000) { divide = Math.floor(val / 1000000000000); word = terbilang(divide, depth + 1) + " triliun"; let rem = val % 1000000000000; return rem > 0 ? word + " " + terbilang(rem, depth + 1) : word; }
  return "";
}

/**
 * Format angka ke format nominal Rupiah (cth: 1.500.000)
 */
export const formatRp = (angka) => {
  const num = Number(angka);
  if (isNaN(num) || num === 0) return "0";
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
};

/**
 * Mendapatkan tanggal lokal sekarang dalam format YYYY-MM-DD
 */
export const getLocalYMD = (dateInput = new Date()) => {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Mendapatkan nama hari Bahasa Indonesia berdasarkan tanggal
 */
export const getDayName = (dateStr) => {
  if (!dateStr) return "";
  const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  return days[new Date(dateStr).getDay()];
};

/**
 * Format tanggal cetak formal Laporan STSU (cth: Kamis, tanggal 10 Oktober 2026)
 */
export const formatTanggalCetak = (dateStr) => {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }).replace(',', ', tanggal');
};

/**
 * Format tanggal pop-up dialog (cth: Kamis, 10 Oktober 2026)
 */
export const formatTanggalPopUp = (dateStr) => {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

/**
 * Format tanggal tanda tangan (cth: 10 Oktober 2026)
 */
export const formatTanggalTtd = (dateStr) => {
  if (!dateStr) return "";
  return new Date(dateStr).toLocaleDateString('id-ID', {
    year: 'numeric',
    month: 'long',
    day: '2-digit'
  });
};

/**
 * Membangun key identitas unik item aktif pada form data laporan
 */
export const getActiveItemKey = (catId, itemId, isSus, validDate, itemDate, itemNote) => {
  let key = `${catId}_${itemId}`;
  if (isSus) key += `_susulan_${validDate}`;
  if (itemDate) key += `_date_${itemDate}`;
  if (itemNote) {
    let hash = 0;
    for (let i = 0; i < itemNote.length; i++) {
      hash = ((hash << 5) - hash) + itemNote.charCodeAt(i);
      hash = hash & hash;
    }
    key += `_note_${Math.abs(hash)}`;
  }
  return key;
};

/**
 * Urutan prioritas sumber channel di tooltip hover rekapitulasi Excel:
 * 1. Old Gate  2. Online  3. TVM  4. New Gate  5. Sumber lainnya (urutan asli)
 */
const getTooltipSourceRank = (sourceName = '') => {
  const s = String(sourceName).toLowerCase();
  if (/old\s*gate/.test(s)) return 0;
  if (/\bonline\b/.test(s)) return 1;
  if (/\btvm\b|vinding\s*machine|vending\s*machine/.test(s)) return 2;
  if (/new\s*gate/.test(s)) return 3;
  return 99;
};

/**
 * Tooltip hover rincian sumber dana di pratinjau rekapitulasi Excel.
 * Mendukung meta opsional { dateLabel, itemLabel } agar tanggal dan jenis pendapatan
 * tetap terlihat saat tabel digeser horizontal/vertikal.
 */
export const formatDetailsTooltip = (total, detailsObj = {}, meta = {}) => {
  const headerLines = [];
  if (meta && meta.dateLabel) headerLines.push(`Tanggal: ${meta.dateLabel}`);
  if (meta && meta.itemLabel) headerLines.push(`Pendapatan: ${meta.itemLabel}`);
  const headerPrefix = headerLines.length > 0 ? `${headerLines.join('\n')}\n` : '';

  if (total === 0) {
    return `${headerPrefix}Tidak ada transaksi`.trim();
  }
  let str = `${headerPrefix}Total Digabungkan: Rp ${formatRp(total)}\n\nRincian Sumber:\n`;
  const sortedEntries = Object.entries(detailsObj)
    .map((entry, idx) => ({ entry, idx, rank: getTooltipSourceRank(entry[0]) }))
    .sort((a, b) => (a.rank !== b.rank ? a.rank - b.rank : a.idx - b.idx))
    .map((item) => item.entry);

  sortedEntries.forEach(([source, amount]) => {
    str += `▸ ${source}: Rp ${formatRp(amount)}\n`;
  });
  return str.trim();
};

export const parseYmd = (dateStr) => {
  if (!dateStr || typeof dateStr !== 'string') return '';
  try {
    const cleanStr = dateStr.replace(/WIB|WITA|WIT/i, '').trim();
    // 1. Cek format standar Indonesia DD/MM/YYYY atau DD-MM-YYYY
    const dmy = cleanStr.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      return `${dmy[3]}-${String(dmy[2]).padStart(2, '0')}-${String(dmy[1]).padStart(2, '0')}`;
    }
    // 2. Cek format ISO YYYY-MM-DD
    const ymd = cleanStr.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (ymd) {
      return `${ymd[1]}-${String(ymd[2]).padStart(2, '0')}-${String(ymd[3]).padStart(2, '0')}`;
    }
    const d = new Date(cleanStr);
    if (!isNaN(d.getTime())) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
  } catch(e) {}
  return '';
};
