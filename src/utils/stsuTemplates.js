/**
 * stsuTemplates.js
 * Template cetak STSU format dinas (sesuai file resmi di folder "format cetak"):
 *  - STSU Foto Satwa.xls            -> Retribusi Pemanfaatan Aset Daerah (Satwa Jinak untuk Berfoto)
 *  - STSU-PLL E-Car.xls             -> Pendapatan BLUD dari Pengembangan Usaha (E-Car)
 *  - STSU-PLL Kerjasama Dll.xls     -> Jasa Giro / Hasil Kerjasama dengan Pihak Lain
 *  - STSU-PLL Listrik.xls           -> Rekening Listrik
 *  - STSU-PLL Pedagang dan Foto.xls -> Retribusi Pedagang (Autodebet) & Juru Foto
 *  - STSU-PLL Virtual .xls          -> Bank Sampah & Paket Wisata Edukasi
 *
 * Catatan penting kedinasan:
 * - Seluruh tiket masuk/gerbang (New Gate, Old Gate, Online, TVM) TIDAK dicetak di Format Dinas STSU.
 * - Promo / Penjualan Produk dan Pemakaian Fasilitas TMR TIDAK dicetak di Format Dinas STSU
 *   (dicetak di Format Baru Pemasaran 23 pos baku hasil retribusi), KECUALI item khusus
 *   yang memiliki template resmi tersendiri yaitu "Foto Satwa" dan "Juru Foto".
 *
 * Modul ini murni presentasi: tidak mengubah data/logic/fitur yang sudah ada.
 */

import { getGlobalApiDataCache } from './reportDataHelper';
import { parseYmd, formatTanggalTtd, formatRp } from './formatters';

const PEMANFAATAN_ASET_TITLE = ['RETRIBUSI PEMANFAATAN ASET DAERAH'];
const PENGEMBANGAN_USAHA_TITLE = ['PENDAPATAN BLUD DARI PENGEMBANGAN USAHA'];

const clean = (s = '') => String(s).replace(/\s*\n+\s*/g, ' ').trim();

/**
 * Mendeteksi apakah teks merupakan kode/deskripsi mentah mutasi bank (bukan nama penyewa),
 * contoh: "059964USRBFAST 401000116258", "INC, BCA null ...", "Mutasi Bank", "SETT TRX ...".
 */
export const isRawBankMutationDesc = (text = '') => {
  const s = clean(text);
  if (!s) return true;
  if (/^(mutasi\s*bank|mutasi\s*\(|transaksi\s*sebelumnya|tanpa\s*keterangan)$/i.test(s)) return true;
  if (/^\d{4,}\s*[A-Z]{2,}/i.test(s)) return true;
  if (/\b(usrbfast|bifast|bi-?fast|rtgs|sknbi|llg|sett\s*trx|trf\s*b|va\s*\d{6,})\b/i.test(s)) return true;
  if (/^inc\s*,/i.test(s)) return true;
  if (/^\d[\d\s\-/\.]{5,}$/.test(s)) return true;
  return false;
};

/**
 * Mengekstrak nama penyewa bersih dari objek alokasi mutasi bank.
 * Mengabaikan kode mentah mutasi bank dan menghapus akhiran " - <lokasi>" bila diambil dari desc.
 */
export const extractCleanTenantName = (ba = {}) => {
  if (!ba || typeof ba !== 'object') return '';
  const directTenant = clean(ba.tenant || '');
  if (directTenant && !isRawBankMutationDesc(directTenant)) {
    return directTenant;
  }
  const rawDesc = clean(ba.desc || '');
  if (rawDesc && !isRawBankMutationDesc(rawDesc)) {
    const loc = clean(ba.location || '');
    if (loc && rawDesc.toLowerCase().endsWith(` - ${loc.toLowerCase()}`)) {
      const stripped = rawDesc.slice(0, rawDesc.length - loc.length - 3).trim();
      if (stripped) return stripped;
    }
    const dashIdx = rawDesc.indexOf(' - ');
    if (dashIdx > 0) {
      const beforeDash = rawDesc.slice(0, dashIdx).trim();
      if (beforeDash && !isRawBankMutationDesc(beforeDash)) return beforeDash;
    }
    return rawDesc;
  }
  return '';
};

/**
 * Membangun indeks penyewa saudara (sibling) dari seluruh dokumen allReports berdasarkan
 * bankRowId dan bankDate — berguna untuk transaksi gabungan (mis. 1 transfer Rp 600.000
 * dipecah Rp 500.000 Fasilitas Tempat + Rp 100.000 Listrik) agar cetakan STSU Listrik
 * tetap menampilkan nama penyewa dan tanggal pemakaian yang benar.
 */
export const buildSiblingTenantLookup = (allReports = {}, preferredDate = '') => {
  const byRowId = new Map();
  const byBankDate = new Map();

  if (!allReports || typeof allReports !== 'object') {
    return { byRowId, byBankDate };
  }

  const allDates = Object.keys(allReports);
  const orderedDates = preferredDate && allReports[preferredDate]
    ? [preferredDate, ...allDates.filter((d) => d !== preferredDate)]
    : allDates;

  const registerInfo = (rowId, bankDate, info) => {
    if (!info || !info.tenant) return;
    if (rowId && rowId !== 'prior_0') {
      const prev = byRowId.get(rowId);
      if (!prev || (!prev.tanggalSewa && info.tanggalSewa)) {
        byRowId.set(rowId, {
          tenant: prev?.tenant || info.tenant,
          tanggalSewa: info.tanggalSewa || prev?.tanggalSewa || '',
          apiRefId: info.apiRefId || prev?.apiRefId || ''
        });
      }
    }
    if (bankDate) {
      const prev = byBankDate.get(bankDate);
      if (!prev || (!prev.tanggalSewa && info.tanggalSewa)) {
        byBankDate.set(bankDate, {
          tenant: prev?.tenant || info.tenant,
          tanggalSewa: info.tanggalSewa || prev?.tanggalSewa || '',
          apiRefId: info.apiRefId || prev?.apiRefId || ''
        });
      }
    }
  };

  for (let i = 0; i < orderedDates.length; i++) {
    const dayData = allReports[orderedDates[i]];
    if (!dayData || typeof dayData !== 'object') continue;
    const docKeys = Object.keys(dayData);
    for (let j = 0; j < docKeys.length; j++) {
      const doc = dayData[docKeys[j]];
      if (!doc || !Array.isArray(doc.activeItems)) continue;
      for (let k = 0; k < doc.activeItems.length; k++) {
        const ai = doc.activeItems[k];
        if (!ai) continue;

        if (Array.isArray(ai.bankAllocations)) {
          for (let a = 0; a < ai.bankAllocations.length; a++) {
            const ba = ai.bankAllocations[a];
            if (!ba) continue;
            const tenant = extractCleanTenantName(ba);
            if (!tenant) continue;
            registerInfo(ba.bankRowId || '', ba.bankDate || '', {
              tenant,
              tanggalSewa: ba.tanggalSewa || ba.tanggal_sewa || ba.tanggalPemakaian || ai.tanggalSewa || '',
              apiRefId: ba.apiRefId || ai.apiRefId || ''
            });
          }
        }

        // Juga cek item tunggal yang memiliki catatan nama penyewa & bankMatchRowId
        const itemTenant = !isRawBankMutationDesc(ai.itemNote) ? clean(ai.itemNote || '') : '';
        if (itemTenant) {
          const rid = ai.bankMatchRowId || ai.originBankRowId || '';
          const bdate = ai.bankMatchDate || ai.originBankDate || '';
          registerInfo(rid, bdate, {
            tenant: itemTenant,
            tanggalSewa: ai.tanggalSewa || ai.tanggal_sewa || ai.tanggalPemakaian || '',
            apiRefId: ai.apiRefId || ''
          });
        }
      }
    }
  }

  return { byRowId, byBankDate };
};

/**
 * Memperkaya satu objek alokasi mutasi bank dengan nama penyewa & tanggal sewa dari pecahan saudara
 * (jika mutasi berasal dari 1 transfer gabungan Tempat + Listrik).
 */
export const enrichBankAllocationWithSibling = (ba = {}, siblingLookup = null) => {
  if (!ba || typeof ba !== 'object') return ba;
  const ownTenant = extractCleanTenantName(ba);
  const sibling = siblingLookup
    ? (
        (ba.bankRowId && ba.bankRowId !== 'prior_0' ? siblingLookup.byRowId.get(ba.bankRowId) : null) ||
        (ba.bankDate ? siblingLookup.byBankDate.get(ba.bankDate) : null) ||
        null
      )
    : null;

  const resolvedTenant = ownTenant || sibling?.tenant || '';
  const resolvedTanggalSewa =
    ba.tanggalSewa || ba.tanggal_sewa || ba.tanggalPemakaian || sibling?.tanggalSewa || '';
  const resolvedApiRefId = ba.apiRefId || sibling?.apiRefId || '';

  return {
    ...ba,
    tenant: resolvedTenant || ba.tenant || '',
    desc: resolvedTenant || ba.desc || '',
    tanggalSewa: resolvedTanggalSewa,
    apiRefId: resolvedApiRefId
  };
};

const joinNote = (items) =>
  items
    .map((i) => clean(i.note))
    .filter(Boolean)
    .filter((v, i, a) => a.indexOf(v) === i)
    .join(', ');

/**
 * Helper untuk menentukan tanggal pemakaian secara presisi berdasarkan Tanggal Sewa nyata:
 * 1. Prioritaskan tanggalSewa / tanggal_sewa / tanggalPemakaian dari data alokasi atau item.
 * 2. Cek apakah ada tanggal sewa tersirat di dalam catatan (contoh: "tgl sewa 08/11/2026").
 * 3. Cocokkan dengan data resmi API Fasilitas (berdasarkan apiRefId atau nama penyewa) yang menyimpan tanggal sewa.
 * 4. Fallback ke tanggal transaksi dokumen / reportDate bila tidak ada data sewa khusus.
 */
export const resolveTanggalSewa = (item = {}, group = {}, reportDate = '') => {
  if (item.tanggalSewa) return item.tanggalSewa;
  if (item.tanggal_sewa) return item.tanggal_sewa;
  if (item.tanggalPemakaian) return item.tanggalPemakaian;
  if (item.tglEvent) return item.tglEvent;
  if (group.tanggalSewa) return group.tanggalSewa;

  // 1. Cek di array bankAllocations
  if (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0) {
    const allocWithSewa = item.bankAllocations.find(
      (ba) => ba.tanggalSewa || ba.tanggal_sewa || ba.tanggalPemakaian || ba.tglEvent
    );
    if (allocWithSewa) {
      return (
        allocWithSewa.tanggalSewa ||
        allocWithSewa.tanggal_sewa ||
        allocWithSewa.tanggalPemakaian ||
        allocWithSewa.tglEvent
      );
    }
  }

  // 2. Cek apakah ada tanggal sewa tersirat di dalam teks catatan / note
  const allNotes = [item.note, item.itemNote, group.itemNote, item.name].filter(Boolean).join(' ');
  const sewaRegexMatch = allNotes.match(
    /(?:sewa|acara|event|pakai|pemakaian)\s*(?:tanggal|tgl|:|\-)?\s*(\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}|\d{4}[\/\-]\d{1,2}[\/\-]\d{1,2})/i
  );
  if (sewaRegexMatch && sewaRegexMatch[1]) {
    const parsed = parseYmd(sewaRegexMatch[1]);
    if (parsed) return parsed;
  }

  // 3. Cari dari cache data API (Fasilitas)
  try {
    const apiList = getGlobalApiDataCache();
    if (Array.isArray(apiList) && apiList.length > 0) {
      // A. Berdasarkan apiRefId
      const refIds = [
        item.apiRefId,
        ...(Array.isArray(item.bankAllocations) ? item.bankAllocations.map((ba) => ba.apiRefId) : [])
      ].filter(Boolean);

      for (const refId of refIds) {
        const found = apiList.find(
          (a) =>
            String(a.id) === String(refId) ||
            String(a.docId) === String(refId) ||
            String(a.id_sewa) === String(refId)
        );
        if (found && (found.tanggal_sewa || found.tanggalPemakaian)) {
          return found.tanggal_sewa || found.tanggalPemakaian;
        }
      }

      // B. Berdasarkan nama penyewa / tenant
      const tenantCandidates = [
        ...(Array.isArray(item.bankAllocations) ? item.bankAllocations.map((ba) => ba.tenant) : []),
        item.note,
        item.itemNote,
        group.itemNote,
        item.name
      ].filter(Boolean);

      for (const rawTenant of tenantCandidates) {
        const cleanTenant = String(rawTenant)
          .toLowerCase()
          .replace(/^(pt|cv|bapak|ibu|bpk|rombongan)\.?\s+/i, '')
          .trim();
        if (cleanTenant.length >= 3 && !/^(listrik|mutasi|bank|setor|pendapatan)/i.test(cleanTenant)) {
          const found = apiList.find((a) => {
            if (!a.nama_penyewa && !a.namaPerusahaan) return false;
            const aName = (a.nama_penyewa || a.namaPerusahaan).toLowerCase().trim();
            if (aName === cleanTenant) return true;
            if (cleanTenant.length >= 4 && (aName.includes(cleanTenant) || cleanTenant.includes(aName))) return true;
            return false;
          });
          if (found && (found.tanggal_sewa || found.tanggalPemakaian)) {
            return found.tanggal_sewa || found.tanggalPemakaian;
          }
        }
      }
    }
  } catch (e) {
    console.warn('resolveTanggalSewa lookup error:', e);
  }

  // 4. Fallback ke tanggal transaksi dokumen
  let fallbackDate = item.itemDate || group.itemDate || '';
  if (!fallbackDate && Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0) {
    const allocWithDate = item.bankAllocations.find(
      (ba) => ba.itemDate || ba.date || ba.bankDate || ba.tanggal || ba.tgl
    );
    if (allocWithDate) {
      fallbackDate =
        allocWithDate.itemDate ||
        allocWithDate.date ||
        allocWithDate.bankDate ||
        allocWithDate.tanggal ||
        allocWithDate.tgl ||
        '';
    }
  }
  if (!fallbackDate) {
    fallbackDate = item.validDate || group.validDate || item.bankMatchDate || item.originBankDate || '';
  }
  if (!fallbackDate) {
    fallbackDate = reportDate || '';
  }

  return fallbackDate;
};

/**
 * Deteksi apakah teks merujuk pada transaksi Penyediaan Satwa Jinak untuk Berfoto (STSU Foto Satwa).
 * Mengecualikan Taman Satwa Anak (TSA) dan Pemutaran Film Satwa.
 */
export const isFotoSatwaText = (text = '') => {
  const t = String(text || '').toLowerCase();
  if (/taman\s*satwa|film\s*satwa|\btsa\b/i.test(t)) return false;
  return /satwa\s*jinak|satwa\s*jikan|foto\s*satwa|berfoto|penyedia.*satwa|penyesia.*satwa|peneyedia.*satwa/i.test(t);
};

/**
 * Deteksi apakah teks merujuk pada transaksi Juru Foto / Pelayanan Pengambilan Foto (STSU Juru Foto).
 */
export const isJuruFotoText = (text = '') => {
  const t = String(text || '').toLowerCase();
  if (isFotoSatwaText(t)) return false;
  return /juru\s*foto|jurufoto|pengambilan\s*foto|ambil\s*foto/i.test(t);
};

/**
 * Memeriksa apakah suatu kategori / item merupakan transaksi tiket gerbang / wahana / online.
 * Catatan penting: JANGAN mengecek berdasarkan ID seperti cat_3/cat_4 karena pada database
 * eksisting cat_3 = Juru Foto dan cat_4 = Penyediaan satwa jinak untuk berfoto.
 */
export const isTicketCategory = (catOrGroupName = '') => {
  const name = String(catOrGroupName || '').toLowerCase();

  // Foto Satwa & Juru Foto bukan tiket gerbang
  if (isFotoSatwaText(name) || isJuruFotoText(name)) return false;

  // Pola nama kategori / grup tiket gerbang & wahana (termasuk ejaan 'vinding')
  if (/e-?ticketing|ticket|tiket|vending|vinding|tvm|\bgate\b|gerbang/i.test(name)) {
    return true;
  }

  // Pola nama item tiket masuk / wahana
  if (/tiket masuk|pintu masuk|schmutzer|pusat primata|taman satwa anak|rombongan dewasa|rombongan anak/i.test(name)) {
    return true;
  }

  return false;
};

/**
 * Memeriksa apakah transaksi dikecualikan dari Format Dinas STSU.
 * - Tiket masuk/gerbang -> Dikecualikan
 * - Promo / Penjualan Produk (Pos 4.1.02.02.012 00001) -> Dikecualikan (dicetak di Format Baru Pemasaran)
 * - Pemakaian Fasilitas TMR umum (Pos 4.1.02.02.020.00001) -> Dikecualikan (dicetak di Format Baru Pemasaran)
 *   KECUALI: Satwa Jinak untuk Berfoto (STSU Foto Satwa) & Juru Foto (STSU Juru Foto)
 */
export const isExcludedFromFormatDinas = (catOrGroupName = '', catId = '', itemName = '') => {
  const cName = String(catOrGroupName || '').toLowerCase();
  const cId = String(catId || '').toLowerCase();
  const iName = String(itemName || '').toLowerCase();
  const combined = `${cName} ${iName}`.trim();

  // 1. Transaksi Foto Satwa & Juru Foto selalu diperbolehkan (TIDAK PERNAH dikecualikan)
  if (isFotoSatwaText(combined) || isJuruFotoText(combined)) {
    return false;
  }

  // 2. Seluruh transaksi tiket
  if (isTicketCategory(cName) || isTicketCategory(iName)) {
    return true;
  }

  // 3. Promo / Penjualan Produk dikecualikan dari format dinas
  if (/promo|penjualan produk/i.test(combined) && !/banner|spanduk|umbul/i.test(combined)) {
    return true;
  }

  // 4. Pemakaian Fasilitas TMR umum dikecualikan (dicetak di Format Baru Pemasaran)
  const isFasilitas = cId === 'cat_1' || /fasilitas/i.test(cName);
  if (isFasilitas) {
    return true;
  }

  return false;
};

/**
 * Daftar template STSU resmi yang memiliki file template cetak di folder "format cetak".
 * Urutan penting: yang paling spesifik lebih dulu.
 */
export const STSU_TEMPLATES = [
  {
    id: 'foto_satwa',
    label: 'STSU Foto Satwa',
    test: (t) => isFotoSatwaText(t),
    title: PEMANFAATAN_ASET_TITLE,
    kode: '4.1.02.02.020.00001',
    heading: ['PEMAKAIAN FASILITAS', 'TAMAN MARGASATWA RAGUNAN'],
    rows: ({ subtotal }) => [
      {
        lines: ['Hasil Pendapatan Retribusi Penyediaan', 'Satwa Jinak untuk Berfoto'],
        amount: subtotal
      }
    ],
    footerLines: ({ dateText }) => [`Tanggal  ${dateText}`]
  },
  {
    id: 'ecar',
    label: 'STSU E-Car',
    test: (t) => /e-?car/.test(t),
    title: PENGEMBANGAN_USAHA_TITLE,
    kode: '4.1.04.16.006.00006',
    heading: ['PENDAPATAN BLUD DARI', 'PENGEMBANGAN USAHA :'],
    rows: ({ subtotal }) => [{ lines: ['Hasil Pendapatan Operasional E-Car'], amount: subtotal }],
    footerLines: ({ dateText }) => [`Tanggal ${dateText}`]
  },
  {
    id: 'jasa_giro',
    label: 'STSU Jasa Giro',
    test: (t) => /jasa giro|jagir/.test(t),
    title: ['PENDAPATAN BLUD DARI JASA GIRO'],
    kode: '4.1.04.16.006.00001',
    heading: ['PENDAPATAN BLUD DARI', 'JASA GIRO'],
    rows: ({ items, subtotal }) => {
      const note = joinNote(items);
      const secondLine = note
        ? /^(kas|jakone|rekening)\b/i.test(note)
          ? note
          : `Kas Bulan ${note}`
        : 'Kas Bulan ........................';
      return [
        {
          lines: ['Hasil pendapatan Jagir dari  Rekening', secondLine],
          amount: subtotal
        }
      ];
    },
    footerLines: () => []
  },
  {
    id: 'denda_keterlambatan',
    label: 'STSU Denda Keterlambatan',
    test: (t) => /\bdenda\b/.test(t),
    title: PENGEMBANGAN_USAHA_TITLE,
    kode: '4.1.04.16.006.00006',
    heading: ['PENDAPATAN BLUD DARI', 'PENGEMBANGAN USAHA :'],
    rows: ({ items, subtotal, catName }) => {
      const note = joinNote(items);
      return [
        {
          lines: [clean(catName) || 'Denda Keterlambatan', ...(note ? [note] : [])],
          amount: subtotal
        }
      ];
    },
    footerLines: ({ dateText }) => [`Tanggal ${dateText}`]
  },
  {
    id: 'kerjasama',
    label: 'STSU Kerjasama Pihak Lain',
    test: (t) => /kerja ?sama|sewa|pakarindo|laseko|koprimas|dorit|indomaret|minimarket|atm/.test(t),
    title: ['PENDAPATAN BLUD DARI HASIL KERJASAMA DENGAN PIHAK LAIN'],
    kode: '4.1.04.16.004.00001',
    heading: ['PENDAPATAN BLUD DARI HASIL', 'KERJASAMA DENGAN PIHAK LAIN'],
    rows: ({ items, subtotal, catName }) => {
      const note = joinNote(items);
      if (note && /^hasil\s+pendapatan/i.test(note)) {
        return [{ lines: [note], amount: subtotal }];
      }
      return [
        {
          lines: ['Hasil Pendapatan atas Perjanjian Sewa', ...(note ? [note] : [clean(catName)])],
          amount: subtotal
        }
      ];
    },
    footerLines: () => []
  },
  {
    id: 'listrik',
    label: 'STSU Listrik',
    test: (t) => /listrik/.test(t),
    title: PENGEMBANGAN_USAHA_TITLE,
    kode: '4.1.04.16.006.00006',
    heading: ['PENDAPATAN BLUD DARI', 'PENGEMBANGAN USAHA :'],
    rows: ({ items, subtotal, itemDateText, dateText }) => {
      const fallbackDate = itemDateText || items.find((i) => i.itemDateText)?.itemDateText || dateText || '';

      // Format khusus Listrik Autodebet (STSU-PLL Listrik.xls sheet 27)
      const combinedText = items
        .flatMap((it) => [
          it.name,
          it.note,
          ...(Array.isArray(it.allocations) ? it.allocations.map((a) => `${a.tenant || ''} ${a.desc || ''}`) : [])
        ])
        .filter(Boolean)
        .join(' ');
      const isAutodebet = /\bauto\s*-?\s*debet\b/i.test(combinedText);

      if (isAutodebet) {
        const note = joinNote(items);
        const autodebetDate = dateText || fallbackDate;
        const secondLine =
          note && /\b(tanggal|tgl)\b/i.test(note)
            ? note
            : `Autodebet Tanggal ${autodebetDate}`;
        return [
          {
            lines: ['Hasil pendapatan rekening listrik', secondLine],
            amount: subtotal
          }
        ];
      }

      const entriesMap = new Map();

      const addTenantEntry = (rawName, dateVal, rawAmount) => {
        const n = clean(rawName);
        const d = clean(dateVal);
        const amt = Number(rawAmount || 0);
        const entryKey = `${n.toLowerCase()}||${d.toLowerCase()}`;
        if (entriesMap.has(entryKey)) {
          entriesMap.get(entryKey).amount += amt;
        } else {
          entriesMap.set(entryKey, { name: n, date: d, amount: amt });
        }
      };

      items.forEach((it) => {
        if (Array.isArray(it.allocations) && it.allocations.length > 0) {
          it.allocations.forEach((alloc) => {
            const n = alloc.tenant || alloc.desc || it.note || (it.name && !/listrik/i.test(it.name) ? it.name : '');
            const d = alloc.itemDateText || it.itemDateText || fallbackDate;
            const allocAmt = Number(alloc.amount || 0) || (it.allocations.length === 1 ? Number(it.amount || 0) : 0);
            addTenantEntry(n, d, allocAmt);
          });
        } else {
          const n = it.note || (it.name && !/listrik/i.test(it.name) ? it.name : '');
          const d = it.itemDateText || fallbackDate;
          addTenantEntry(n, d, Number(it.amount || 0));
        }
      });

      const entries = Array.from(entriesMap.values());
      const showPerEntryAmount = entries.length > 1;
      const detailLines = [];

      entries.forEach(({ name: n, date: d, amount: amt }) => {
        const amtSuffix = showPerEntryAmount && amt > 0 && !/\brp\.?\s*[\d\.]+/i.test(n)
          ? ` (Rp. ${formatRp(amt)})`
          : '';
        if (n) {
          detailLines.push(`${n}${amtSuffix}`);
          if (d && !/tanggal|tgl|pemakaian/i.test(n)) {
            detailLines.push(`Pemakaian tanggal ${d}`);
          }
        } else if (d) {
          detailLines.push(`Pemakaian tanggal ${d}${amtSuffix}`);
        }
      });

      return [
        {
          lines: [
            'Hasil pendapatan rekening listrik dari',
            ...(detailLines.length > 0 ? detailLines : fallbackDate ? [`Pemakaian tanggal ${fallbackDate}`] : [])
          ],
          amount: subtotal
        }
      ];
    },
    footerLines: () => []
  },
  {
    id: 'bank_sampah',
    label: 'STSU Bank Sampah',
    test: (t) => /sampah/.test(t),
    title: PENGEMBANGAN_USAHA_TITLE,
    kode: '4.1.04.16.006.00006',
    heading: ['PENDAPATAN BLUD DARI', 'PENGEMBANGAN USAHA :'],
    rows: ({ items, subtotal }) => {
      const note = joinNote(items);
      const periodLine = note
        ? /^(up\s*tmr|periode|bulan)\b/i.test(note)
          ? note
          : `UP TMR periode Bulan ${note}`
        : 'UP TMR periode Bulan ..............';
      return [
        {
          lines: [
            'Hasil Pendapatan penjualan sampah',
            'Anorganik Bank Sampah Tamara',
            periodLine
          ],
          amount: subtotal
        }
      ];
    },
    footerLines: () => []
  },
  {
    id: 'paket_wisata',
    label: 'STSU Paket Wisata Edukasi',
    test: (t) => /paket wisata|wisata edukasi|bus ragunan/.test(t),
    title: PENGEMBANGAN_USAHA_TITLE,
    kode: '4.1.04.16.006.00006',
    heading: ['PENDAPATAN BLUD DARI', 'PENGEMBANGAN USAHA :'],
    rows: ({ items, subtotal }) => {
      const note = joinNote(items);
      return [
        {
          lines: [
            'Hasil Pendapatan Paket Wisata',
            'Edukasi dengan Bus Ragunan dari',
            ...(note ? [note] : [])
          ],
          amount: subtotal
        }
      ];
    },
    footerLines: ({ itemDateText, dateText }) => [itemDateText ? `tanggal ${itemDateText}` : `tanggal ${dateText}`]
  },
  {
    id: 'juru_foto',
    label: 'STSU Juru Foto',
    test: (t) => isJuruFotoText(t),
    title: [
      'RETRIBUSI PEMANFAATAN ASET DAERAH YANG TIDAK MENGGANGGU',
      'PENYELENGGARAAN TUGAS DAN FUNGSI ORGANISASI PERANGKAT DAERAH'
    ],
    kode: '4.1.02.02.020.00001',
    heading: ['PEMAKAIAN FASILITAS', 'TAMAN MARGASATWA RAGUNAN'],
    rows: ({ subtotal }) => [{ lines: ['Hasil Pendapatan Retribusi Juru Foto'], amount: subtotal }],
    footerLines: ({ dateText }) => [`Autodebet Tanggal ${dateText}`]
  },
  {
    id: 'pedagang',
    label: 'STSU Retribusi Pedagang',
    test: (t) => /pedagang|pkl|tikar/.test(t),
    title: [
      'RETRIBUSI PENYEDIAAN TEMPAT KEGIATAN USAHA BERUPA PASAR GROSIR,',
      'PERTOKOAN, DAN TEMPAT KEGIATAN USAHA LAINNYA'
    ],
    kode: '4.1.02.02.012 00001',
    heading: ['PEMAKAIAN FASILITAS', 'TAMAN MARGASATWA RAGUNAN', 'Hasil pendapatan Retribusi'],
    rows: ({ items }) =>
      items.map((i) => ({
        lines: [clean(i.name) + (i.note ? ` (${clean(i.note)})` : '')],
        amount: i.amount
      })),
    footerLines: ({ dateText }) => [`Autodebet Tanggal ${dateText}`]
  }
];

/**
 * Memilih template berdasarkan nama kategori, nama item, dan keterangan.
 * Kategori yang dikecualikan (tiket, promo, fasilitas umum) akan mengembalikan null.
 */
export const resolveStsuTemplate = (catName = '', itemNames = [], notes = [], catId = '') => {
  const all = `${catName} ${itemNames.join(' ')} ${notes.join(' ')}`.toLowerCase();

  // 1. Transaksi Foto Satwa & Juru Foto selalu diprioritaskan utama
  if (isFotoSatwaText(all)) return STSU_TEMPLATES.find((t) => t.id === 'foto_satwa');
  if (isJuruFotoText(all)) return STSU_TEMPLATES.find((t) => t.id === 'juru_foto');

  // 2. Pengecekan tiket: seluruh tiket tidak dicetak
  if (isTicketCategory(catName) || isTicketCategory(all)) return null;

  // 3. Promo / Penjualan Produk: tidak dicetak di format dinas STSU
  if (/promo|penjualan produk/i.test(all) && !/banner|spanduk|umbul/i.test(all)) {
    return null;
  }

  // 4. Pemakaian Fasilitas TMR umum: tidak dicetak di format dinas STSU (hanya Foto Satwa dan Juru Foto)
  if (/fasilitas/i.test(catName) || catId === 'cat_1') {
    return null;
  }

  // 5. Cocokkan nama kategori langsung
  const catHit = STSU_TEMPLATES.find((t) => t.test(String(catName).toLowerCase()));
  if (catHit) return catHit;

  // 6. Cocokkan dari gabungan teks
  const anyHit = STSU_TEMPLATES.find((t) => t.test(all));
  return anyHit || null;
};
