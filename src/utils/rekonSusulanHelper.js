/**
 * rekonSusulanHelper.js
 * Menentukan penempatan baris & keterangan transaksi susulan pada laporan Rekonsiliasi Mitra.
 *
 * Aturan bisnis:
 * - Jika transaksi adalah susulan (isSusulan = true) dengan tanggal asal (validDate) berada di bulan
 *   yang SUDAH TUTUP BUKU (closedMonths[originMonth]) dan uang/dokumennya dicatat di bulan lain
 *   (docMonth !== originMonth):
 *     1. Bulan asal yang sudah tutup buku TIDAK diubah / TIDAK disisipi susulan tersebut.
 *     2. Transaksi tetap dicatat di bulan & tanggal masuknya uang (rawPelimpahan jika masih berada
 *        pada bulan dokumen yang sama, atau docDateStr sebagai fallback).
 *     3. Keterangan menampilkan asal susulan: "Susulan tanggal DD Bulan YYYY"
 *        (contoh: "Susulan tanggal 10 November 2026").
 * - Untuk semua kasus lainnya (bulan asal belum tutup buku, atau susulan dalam bulan yang sama),
 *   logic lama dipertahankan sepenuhnya tanpa perubahan.
 */

import { formatTanggalTtd } from './formatters';

const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

const BULAN_ID = [
  '',
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember'
];

/**
 * Mengambil kunci bulan YYYY-MM dari string tanggal YYYY-MM-DD.
 */
export const getMonthKeyFromYmd = (ymd = '') => {
  const s = String(ymd || '').trim();
  if (!YMD_RE.test(s)) return '';
  return s.substring(0, 7);
};

/**
 * Memformat tanggal YYYY-MM-DD menjadi "DD Bulan YYYY" (cth: "10 November 2026")
 * secara stabil tanpa pergeseran timezone lokal.
 */
export const formatTanggalSusulanId = (ymd = '') => {
  const s = String(ymd || '').trim();
  if (!YMD_RE.test(s)) return formatTanggalTtd(s);
  const [y, m, d] = s.split('-').map((n) => parseInt(n, 10));
  const monthName = BULAN_ID[m] || '';
  if (!monthName) return formatTanggalTtd(s);
  return `${String(d).padStart(2, '0')} ${monthName} ${y}`;
};

/**
 * Menentukan tanggal penempatan (targetDate) dan keterangan susulan lintas bulan tutup buku.
 */
export const resolveRekonSusulanPlacement = ({
  isSusulan = false,
  validDate = '',
  itemDate = '',
  docDateStr = '',
  rawPelimpahan = '',
  closedMonths = {}
} = {}) => {
  const cleanValidDate = YMD_RE.test(String(validDate || '').trim()) ? String(validDate).trim() : '';
  const cleanItemDate = YMD_RE.test(String(itemDate || '').trim()) ? String(itemDate).trim() : '';
  const cleanDocDate = YMD_RE.test(String(docDateStr || '').trim()) ? String(docDateStr).trim() : '';
  const cleanPelimpahan = YMD_RE.test(String(rawPelimpahan || '').trim()) ? String(rawPelimpahan).trim() : '';

  if (!isSusulan) {
    return {
      targetDate: cleanItemDate || cleanDocDate,
      isClosedOriginSusulan: false,
      originDate: cleanItemDate || cleanDocDate,
      closedOriginKeterangan: ''
    };
  }

  const originDate = cleanValidDate || cleanItemDate || cleanDocDate;
  const originMonth = getMonthKeyFromYmd(originDate);
  const docMonth = getMonthKeyFromYmd(cleanDocDate);
  const pelimpahanMonth = getMonthKeyFromYmd(cleanPelimpahan);

  const isOriginMonthClosed = Boolean(closedMonths && originMonth && closedMonths[originMonth]);
  const isDocMonthClosed = Boolean(closedMonths && docMonth && closedMonths[docMonth]);
  const isCrossMonthFromOrigin = Boolean(originMonth && docMonth && originMonth !== docMonth);

  // Kasus A: Transaksi sudah dicatat di dokumen bulan lebih awal (mis. 10 November 2026,
  // termasuk bila bulan tsb sudah Tutup Buku) dengan validDate di bulan berikutnya (mis. 01 Desember 2026
  // sebagai tanggal validasi/masuk bank). Transaksi tetap dicatat di docDateStr (10 November 2026)
  // dan TIDAK boleh muncul ulang di bulan berikutnya (1 Desember 2026).
  if (isCrossMonthFromOrigin && (docMonth < originMonth || (isDocMonthClosed && !isOriginMonthClosed))) {
    return {
      targetDate: cleanDocDate,
      isClosedOriginSusulan: false,
      originDate: cleanDocDate,
      closedOriginKeterangan: ''
    };
  }

  // Kasus B: Transaksi susulan diinput di bulan lebih akhir (mis. 02/03 Desember 2026) untuk
  // tanggal transaksi asal di bulan sebelumnya yang SUDAH TUTUP BUKU (mis. 10 November 2026).
  // Bulan asal yang sudah tutup buku tidak boleh diubah; transaksi tetap dicatat pada tanggal
  // masuknya uang di bulan berjalan dengan keterangan "Susulan tanggal DD Bulan YYYY".
  if (isOriginMonthClosed && isCrossMonthFromOrigin && originMonth < docMonth) {
    const moneyInDate =
      cleanPelimpahan && pelimpahanMonth === docMonth
        ? cleanPelimpahan
        : cleanDocDate || cleanPelimpahan;

    return {
      targetDate: moneyInDate,
      isClosedOriginSusulan: true,
      originDate,
      closedOriginKeterangan: originDate ? `Susulan tanggal ${formatTanggalSusulanId(originDate)}` : 'Susulan'
    };
  }

  // Kasus C: Transaksi susulan masih berada dalam BULAN YANG SAMA (mis. input di 20 Desember 2026
  // dengan tanggal susulan/uang masuk 30 Desember 2026, atau sebaliknya).
  // Susulan tetap dicatat pada tanggal transaksi asal (tanggal lebih awal / tanggal input transaksi)
  // di bulan yang sama, bukan berpindah ke tanggal uang masuk.
  if (originMonth && docMonth && originMonth === docMonth) {
    const sameMonthTransDate =
      cleanDocDate && cleanValidDate
        ? (cleanDocDate <= cleanValidDate ? cleanDocDate : cleanValidDate)
        : (cleanDocDate || cleanValidDate);
    return {
      targetDate: cleanItemDate || sameMonthTransDate,
      isClosedOriginSusulan: false,
      originDate: sameMonthTransDate,
      closedOriginKeterangan: ''
    };
  }

  // Logic standar (bulan asal belum tutup buku lintas bulan)
  return {
    targetDate: cleanItemDate || cleanValidDate || cleanDocDate,
    isClosedOriginSusulan: false,
    originDate,
    closedOriginKeterangan: ''
  };
};
