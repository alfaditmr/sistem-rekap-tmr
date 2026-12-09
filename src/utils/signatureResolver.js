/**
 * signatureResolver.js
 * Resolver terpusat untuk pejabat penandatangan (Definitif, Jadwal Plh. rentang tanggal,
 * dan Override khusus per dokumen STSU) beserta proteksi periode Tutup Buku.
 *
 * Urutan prioritas per pihak (Kiri / Kanan secara terpisah):
 * 1. Override khusus dokumen (currentReport.signatureOverride.left / .right)
 * 2. Jadwal Plh. aktif yang rentang tanggalnya mencakup targetDate (signatures.plhSchedules)
 * 3. Pejabat Definitif global (signatures) dengan fallback baku TMR Ragunan
 */

import { parseYmd } from './formatters';

export const DEFAULT_SIGNATURES = {
  leftRole: 'Kepala Seksi Pelayanan dan Informasi',
  leftName: 'Afriana Pulungan, S.Si., M.AP.',
  leftNip: '197304212007012021',
  rightRole: 'Bendahara Penerimaan',
  rightName: 'Evi Irmawati',
  rightNip: '198101082009042006',
  location: 'Jakarta'
};

export const normalizeOfficialName = (rawName = '') => {
  const trimmed = String(rawName || '').trim();
  if (trimmed && /\bafriana\s+pulungan\b/i.test(trimmed)) {
    return 'Afriana Pulungan, S.Si., M.AP.';
  }
  return trimmed;
};

const toYmdSafe = (dateInput = '') => {
  if (!dateInput) return '';
  const str = String(dateInput).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = parseYmd(str);
  return parsed && /^\d{4}-\d{2}-\d{2}$/.test(parsed) ? parsed : '';
};

/**
 * Memeriksa apakah rentang tanggal (startDate s/d endDate) menyentuh bulan yang sudah Tutup Buku.
 * Mengembalikan array daftar monthKey ('YYYY-MM') yang terkunci, atau [] bila semuanya terbuka.
 */
export const getClosedMonthsInRange = (startDate = '', endDate = '', closedMonths = {}) => {
  const s = toYmdSafe(startDate);
  const e = toYmdSafe(endDate || startDate);
  if (!s || !e || !closedMonths || typeof closedMonths !== 'object') return [];
  const startYmd = s <= e ? s : e;
  const endYmd = s <= e ? e : s;

  const [sy, sm] = startYmd.split('-').map(Number);
  const [ey, em] = endYmd.split('-').map(Number);
  if (!sy || !sm || !ey || !em) return [];

  const locked = [];
  let y = sy;
  let m = sm;
  let guard = 0;
  while ((y < ey || (y === ey && m <= em)) && guard < 120) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (closedMonths[key]) locked.push(key);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    guard += 1;
  }
  return locked;
};

/**
 * Mencari jadwal Plh. aktif untuk pihak ('left' | 'right') pada tanggal target (YYYY-MM-DD).
 * Jika ada lebih dari satu jadwal yang tumpang tindih, pilih rentang paling spesifik (terpendek),
 * lalu yang paling baru dibuat.
 */
export const findActivePlhSchedule = (plhSchedules = [], side = 'left', targetDate = '') => {
  const ymd = toYmdSafe(targetDate);
  if (!ymd || !Array.isArray(plhSchedules) || plhSchedules.length === 0) return null;

  const matches = plhSchedules.filter((sch) => {
    if (!sch || sch.side !== side) return false;
    const s = toYmdSafe(sch.startDate);
    const e = toYmdSafe(sch.endDate || sch.startDate);
    if (!s || !e) return false;
    const minD = s <= e ? s : e;
    const maxD = s <= e ? e : s;
    return ymd >= minD && ymd <= maxD;
  });

  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];

  const getSpanDays = (sch) => {
    const s = new Date(`${toYmdSafe(sch.startDate)}T00:00:00`).getTime();
    const e = new Date(`${toYmdSafe(sch.endDate || sch.startDate)}T00:00:00`).getTime();
    return Math.abs(e - s);
  };

  return [...matches].sort((a, b) => {
    const spanDiff = getSpanDays(a) - getSpanDays(b);
    if (spanDiff !== 0) return spanDiff;
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  })[0];
};

const hasSideOverride = (sideObj) => {
  if (!sideObj || typeof sideObj !== 'object') return false;
  return Boolean(
    String(sideObj.role || '').trim() ||
    String(sideObj.name || '').trim() ||
    String(sideObj.nip || '').trim()
  );
};

/**
 * Menghasilkan objek signatures efektif yang siap dipakai seluruh format cetak & laporan Excel.
 * Mempertahankan 100% properti standar (leftRole, leftName, leftNip, rightRole, rightName, rightNip, location)
 * sekaligus menyertakan metadata sumber (_meta) untuk ditampilkan sebagai badge status di UI Cetak.
 */
export const resolveEffectiveSignatures = ({
  signatures = {},
  targetDate = '',
  docOverride = null
} = {}) => {
  const base = signatures && typeof signatures === 'object' ? signatures : {};
  const schedules = Array.isArray(base.plhSchedules) ? base.plhSchedules : [];
  const ymd = toYmdSafe(targetDate);

  // Pejabat definitif (dengan fallback standar agar cetakan tidak pernah kosong)
  const defLeftRole = String(base.leftRole || '').trim() || DEFAULT_SIGNATURES.leftRole;
  const defLeftName = normalizeOfficialName(base.leftName) || DEFAULT_SIGNATURES.leftName;
  const defLeftNip = String(base.leftNip || '').trim() || DEFAULT_SIGNATURES.leftNip;

  const defRightRole = String(base.rightRole || '').trim() || DEFAULT_SIGNATURES.rightRole;
  const defRightName = String(base.rightName || '').trim() || DEFAULT_SIGNATURES.rightName;
  const defRightNip = String(base.rightNip || '').trim() || DEFAULT_SIGNATURES.rightNip;

  const location = String(base.location || '').trim() || DEFAULT_SIGNATURES.location;

  // Resolusi Pihak Kiri (Kepala Seksi / Penyetor)
  let leftRole = defLeftRole;
  let leftName = defLeftName;
  let leftNip = defLeftNip;
  let leftSource = 'definitive';
  let leftSchedule = null;
  let leftNote = '';

  const leftOvr = docOverride && typeof docOverride === 'object' ? docOverride.left : null;
  const activeLeftSch = findActivePlhSchedule(schedules, 'left', ymd);

  if (hasSideOverride(leftOvr)) {
    leftRole = String(leftOvr.role || '').trim() || defLeftRole;
    leftName = normalizeOfficialName(leftOvr.name) || defLeftName;
    leftNip = String(leftOvr.nip || '').trim() || defLeftNip;
    leftSource = 'override';
    leftNote = String(leftOvr.note || '').trim();
  } else if (activeLeftSch) {
    leftRole = String(activeLeftSch.role || '').trim() || `Plh. ${defLeftRole}`;
    leftName = normalizeOfficialName(activeLeftSch.name) || defLeftName;
    leftNip = String(activeLeftSch.nip || '').trim() || defLeftNip;
    leftSource = 'schedule';
    leftSchedule = activeLeftSch;
    leftNote = String(activeLeftSch.note || '').trim();
  }

  // Resolusi Pihak Kanan (Bendahara Penerimaan)
  let rightRole = defRightRole;
  let rightName = defRightName;
  let rightNip = defRightNip;
  let rightSource = 'definitive';
  let rightSchedule = null;
  let rightNote = '';

  const rightOvr = docOverride && typeof docOverride === 'object' ? docOverride.right : null;
  const activeRightSch = findActivePlhSchedule(schedules, 'right', ymd);

  if (hasSideOverride(rightOvr)) {
    rightRole = String(rightOvr.role || '').trim() || defRightRole;
    rightName = String(rightOvr.name || '').trim() || defRightName;
    rightNip = String(rightOvr.nip || '').trim() || defRightNip;
    rightSource = 'override';
    rightNote = String(rightOvr.note || '').trim();
  } else if (activeRightSch) {
    rightRole = String(activeRightSch.role || '').trim() || `Plh. ${defRightRole}`;
    rightName = String(activeRightSch.name || '').trim() || defRightName;
    rightNip = String(activeRightSch.nip || '').trim() || defRightNip;
    rightSource = 'schedule';
    rightSchedule = activeRightSch;
    rightNote = String(activeRightSch.note || '').trim();
  }

  return {
    leftRole,
    leftName,
    leftNip,
    rightRole,
    rightName,
    rightNip,
    location,
    _meta: {
      targetDate: ymd,
      leftSource,
      rightSource,
      leftSchedule,
      rightSchedule,
      leftNote,
      rightNote,
      hasPlh: leftSource !== 'definitive' || rightSource !== 'definitive'
    }
  };
};
