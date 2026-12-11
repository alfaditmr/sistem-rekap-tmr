/**
 * securityHelper.js
 * Utilitas keamanan frontend untuk Sistem Rekap STSU TMR:
 *  1. Proteksi brute-force login (rate-limiting & lockout bertingkat)
 *  2. Pembersihan menyeluruh cache sensitif localStorage saat Logout / Idle Timeout
 *  3. Validasi URL eksternal & data:image URL aman (anti XSS / javascript: injection / tabnabbing)
 *  4. Sanitasi JSON Restore dari Prototype Pollution (__proto__, constructor, prototype)
 */

import { idbClearAll } from './localDbCache';

const LOGIN_GUARD_KEY = 'tmr_sec_login_guard_v1';

const SENSITIVE_LOCAL_STORAGE_KEYS = [
  'tmr_v19_allReports',
  'tmr_v19_bankRows',
  'tmr_v19_targets',
  'tmr_v19_signatures',
  'tmr_v19_categories',
  'tmr_v19_closedMonths',
  'tmr_v19_dirtyReportMonths',
  'tmr_v19_lastUpdated',
  'tmr_v19_lastBackupInfo',
  'tmr_v19_lastRestoreInfo',
  'tmr_v19_api_ip',
  'tmr_api_fasilitas_cache_v1',
  'tmr_api_promo_cache_v1'
];

const SENSITIVE_PREFIXES = ['tmr_v19_', 'tmr_api_cache_', 'tmr_rekon_cache_'];

const safeStorage = () => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch (e) {
    // ignore storage access errors
  }
  return null;
};

/**
 * Menghitung durasi lockout (ms) berdasarkan jumlah kegagalan login berturut-turut.
 */
export const getLockoutDurationMs = (failedCount) => {
  if (failedCount >= 10) return 15 * 60 * 1000; // 15 menit
  if (failedCount >= 8) return 5 * 60 * 1000; // 5 menit
  if (failedCount >= 5) return 60 * 1000; // 60 detik
  return 0;
};

/**
 * Mengecek apakah login sedang dikunci karena terlalu banyak percobaan gagal.
 */
export const checkLoginThrottle = (nowMs = Date.now(), storageOverride = null) => {
  const store = storageOverride || safeStorage();
  if (!store) return { blocked: false, remainingSec: 0, failedCount: 0 };

  try {
    const raw = store.getItem(LOGIN_GUARD_KEY);
    if (!raw) return { blocked: false, remainingSec: 0, failedCount: 0 };
    const state = JSON.parse(raw);
    const lockedUntil = Number(state?.lockedUntil || 0);
    const failedCount = Number(state?.failedCount || 0);
    if (lockedUntil > nowMs) {
      return {
        blocked: true,
        remainingSec: Math.ceil((lockedUntil - nowMs) / 1000),
        failedCount
      };
    }
    return { blocked: false, remainingSec: 0, failedCount };
  } catch (e) {
    return { blocked: false, remainingSec: 0, failedCount: 0 };
  }
};

/**
 * Mencatat satu percobaan login gagal dan mengaktifkan lockout jika melewati ambang batas.
 */
export const recordLoginFailure = (nowMs = Date.now(), storageOverride = null) => {
  const store = storageOverride || safeStorage();
  const prev = checkLoginThrottle(nowMs, store);
  const nextCount = (prev.failedCount || 0) + 1;
  const lockDuration = getLockoutDurationMs(nextCount);
  const lockedUntil = lockDuration > 0 ? nowMs + lockDuration : 0;

  if (store) {
    try {
      store.setItem(
        LOGIN_GUARD_KEY,
        JSON.stringify({ failedCount: nextCount, lockedUntil, lastAttemptAt: nowMs })
      );
    } catch (e) {
      // ignore quota error
    }
  }

  return {
    blocked: lockedUntil > nowMs,
    remainingSec: lockedUntil > nowMs ? Math.ceil(lockDuration / 1000) : 0,
    failedCount: nextCount
  };
};

/**
 * Menghapus catatan kegagalan login setelah berhasil masuk.
 */
export const clearLoginFailures = (storageOverride = null) => {
  const store = storageOverride || safeStorage();
  if (!store) return;
  try {
    store.removeItem(LOGIN_GUARD_KEY);
  } catch (e) {
    // ignore
  }
};

/**
 * Membersihkan seluruh data keuangan & konfigurasi sensitif di localStorage saat Logout
 * agar tidak bisa diintip melalui DevTools di komputer bersama.
 */
export const purgeSensitiveLocalCache = (storageOverride = null) => {
  // Bersihkan IndexedDB asinkron secara otomatis (hanya bila memakai browser storage)
  if (!storageOverride) {
    idbClearAll().catch(() => {});
  }
  const store = storageOverride || safeStorage();
  if (!store) return 0;

  let removed = 0;
  try {
    SENSITIVE_LOCAL_STORAGE_KEYS.forEach((k) => {
      if (store.getItem(k) !== null) {
        store.removeItem(k);
        removed += 1;
      }
    });

    const dynamicKeys = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key && key !== LOGIN_GUARD_KEY && SENSITIVE_PREFIXES.some((p) => key.startsWith(p))) {
        dynamicKeys.push(key);
      }
    }
    dynamicKeys.forEach((k) => {
      store.removeItem(k);
      removed += 1;
    });
  } catch (e) {
    // ignore storage errors
  }
  return removed;
};

/**
 * Memvalidasi URL eksternal hanya mengizinkan protokol http: atau https:
 * (memblokir javascript:, vbscript:, data:text/html, dll.).
 */
export const isSafeExternalUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch (e) {
    return false;
  }
};

/**
 * Memvalidasi data URL gambar yang sah (hanya PNG, JPEG, WEBP, GIF base64; menolak SVG/HTML).
 */
export const isSafeImageDataUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string') return false;
  return /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/i.test(rawUrl.trim());
};

/**
 * Membuka URL bukti transfer / WhatsApp di tab baru secara aman (anti-XSS & anti-tabnabbing).
 */
export const openSafeProofOrUrl = (rawUrl, title = 'Bukti Transfer') => {
  if (typeof window === 'undefined' || !rawUrl) return false;
  const trimmed = String(rawUrl).trim();

  if (isSafeImageDataUrl(trimmed)) {
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) return false;
    try {
      win.opener = null;
      const doc = win.document;
      doc.title = title;
      doc.body.style.margin = '0';
      doc.body.style.display = 'flex';
      doc.body.style.justifyContent = 'center';
      doc.body.style.alignItems = 'center';
      doc.body.style.minHeight = '100vh';
      doc.body.style.background = '#111827';
      const img = doc.createElement('img');
      img.src = trimmed;
      img.alt = title;
      img.style.maxWidth = '100%';
      img.style.maxHeight = '100vh';
      img.style.objectFit = 'contain';
      doc.body.appendChild(img);
      return true;
    } catch (e) {
      return false;
    }
  }

  if (isSafeExternalUrl(trimmed)) {
    const win = window.open(trimmed, '_blank', 'noopener,noreferrer');
    if (win) win.opener = null;
    return true;
  }

  return false;
};

/**
 * Menghapus kunci berbahaya (__proto__, constructor, prototype) secara rekursif
 * dari objek hasil JSON.parse untuk mencegah serangan Prototype Pollution saat Restore Backup.
 */
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const stripDangerousKeys = (value) => {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripDangerousKeys(item));
  }
  const clean = {};
  Object.keys(value).forEach((k) => {
    if (DANGEROUS_KEYS.has(k)) return;
    clean[k] = stripDangerousKeys(value[k]);
  });
  return clean;
};

/**
 * Menghitung checksum integritas deterministik (FNV-1a 32-bit hex) untuk file cadangan JSON
 * agar file cadangan yang rusak/terpotong langsung terdeteksi sebelum Restore.
 */
export const computeBackupChecksum = (dataObj) => {
  try {
    const str = JSON.stringify(dataObj ?? {});
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b1;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193) >>> 0;
      h2 ^= (ch + i) & 0xff;
      h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
    }
    return `fnv1a_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
  } catch (e) {
    return '';
  }
};

/**
 * Shallow-clone objek allReports dan deep-clone HANYA 1 tanggal (atau beberapa tanggal) yang diubah.
 * Menggantikan JSON.parse(JSON.stringify(allReports)) agar tetap O(1) walau data sudah bertahun-tahun.
 */
export const cloneReportDates = (allReports = {}, datesToClone = []) => {
  const next = { ...(allReports || {}) };
  const uniqueDates = Array.isArray(datesToClone) ? datesToClone : [datesToClone];
  uniqueDates.forEach((d) => {
    if (!d) return;
    const dayObj = next[d];
    if (dayObj && typeof dayObj === 'object') {
      next[d] = JSON.parse(JSON.stringify(dayObj));
    }
  });
  return next;
};
