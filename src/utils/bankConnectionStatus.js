import { getActiveItemKey } from './formatters.js';

/**
 * Mengecek apakah sebuah item laporan sudah memiliki koneksi mutasi Rekon Bank
 * (melalui pairing langsung di RekonBankTab maupun alokasi Input Baru).
 * TIDAK membaca catatan manual agar tetap terpisah tegas dari status bank CSV.
 */
export const hasBankMutationConnection = (item) => {
  if (!item || typeof item !== 'object') return false;
  if (item.bankMatched) return true;
  if (item.createdFromBank) return true;
  if (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0) return true;
  if (item.bankMatchRowId || item.originBankRowId) return true;
  if (Array.isArray(item.bankMatchRowIds) && item.bankMatchRowIds.length > 0) return true;
  return false;
};

/**
 * Mengambil nominal aktual dari item laporan pada formData.
 */
export const resolveReportItemNominal = (item, formData = {}) => {
  if (!item || typeof item !== 'object') return 0;
  const actualItemId = item.itemId || item.id || 'direct';
  const itemKey = getActiveItemKey(
    item.catId,
    actualItemId,
    item.isSusulan,
    item.validDate,
    item.itemDate,
    item.itemNote
  );
  const baseKey = `${item.catId}_${actualItemId}`;
  if (formData && formData[itemKey] !== undefined) return Number(formData[itemKey]) || 0;
  if (formData && formData[baseKey] !== undefined) return Number(formData[baseKey]) || 0;
  if (formData && actualItemId === 'direct' && formData[item.catId] !== undefined) {
    return Number(formData[item.catId]) || 0;
  }
  return 0;
};

/**
 * Menentukan status koneksi Rekon Bank sebuah item tunggal:
 * - 'bank'        : Sudah terhubung mutasi bank CSV / alokasi Rekon Bank
 * - 'manual'      : Tidak ada di mutasi rekon bank, sudah diberi keterangan manual oleh user
 * - 'unconnected' : Nominal > 0 namun belum terhubung mutasi bank & belum diberi keterangan
 * - 'zero'        : Nominal 0 / belum terisi nominal
 */
export const getItemBankConnectionInfo = (item, formData = {}) => {
  const nominal = resolveReportItemNominal(item, formData);
  const manualNote = typeof item?.manualReconNote === 'string' ? item.manualReconNote.trim() : '';
  const hasBank = hasBankMutationConnection(item);

  if (nominal <= 0) {
    return {
      status: manualNote ? 'manual' : 'zero',
      nominal: 0,
      hasBank,
      manualNote
    };
  }

  if (hasBank) {
    return {
      status: 'bank',
      nominal,
      hasBank: true,
      manualNote
    };
  }

  if (manualNote.length > 0) {
    return {
      status: 'manual',
      nominal,
      hasBank: false,
      manualNote
    };
  }

  return {
    status: 'unconnected',
    nominal,
    hasBank: false,
    manualNote: ''
  };
};

/**
 * Mengurutkan docKey dokumen dalam satu hari:
 * 'utama' lebih dulu, diikuti 'lain', 'lain_2', 'lain_3', dst.
 * Mengabaikan key metadata seperti rekon3aSummary / rekonIwmSettlement / rekonIwmRombongan / rekonIwmPerlokasi.
 */
export const getOrderedStsuDocKeys = (dayData = {}) => {
  if (!dayData || typeof dayData !== 'object') return [];
  const docKeys = [];
  if (dayData.utama && typeof dayData.utama === 'object') {
    docKeys.push('utama');
  }
  const lainEntries = Object.keys(dayData)
    .filter((k) => k === 'lain' || /^lain_\d+$/.test(k))
    .map((k) => ({
      key: k,
      index: k === 'lain' ? 1 : parseInt(k.split('_')[1], 10) || 999
    }))
    .sort((a, b) => a.index - b.index);

  lainEntries.forEach((e) => docKeys.push(e.key));
  return docKeys;
};

/**
 * Mengevaluasi status koneksi Rekon Bank lengkap untuk satu tanggal laporan
 * (menggabungkan seluruh dokumen STSU Pendapatan [SU] + seluruh dokumen STSU Lain-lain [SU/L]).
 */
export const evaluateDayBankConnection = (dayData = {}, categories = []) => {
  const docKeys = getOrderedStsuDocKeys(dayData);
  const safeCats = Array.isArray(categories) ? categories : [];

  const allItems = [];
  const suItems = [];
  const sulItems = [];

  let bankCount = 0;
  let manualCount = 0;
  let unconnectedCount = 0;
  let bankAmount = 0;
  let manualAmount = 0;
  let unconnectedAmount = 0;

  docKeys.forEach((docKey) => {
    const typeData = dayData[docKey];
    if (!typeData || !Array.isArray(typeData.activeItems) || typeData.activeItems.length === 0) {
      return;
    }

    const docType = docKey === 'utama' ? 'utama' : 'lain';
    const lainIndex = docType === 'utama' ? 1 : (docKey === 'lain' ? 1 : parseInt(docKey.split('_')[1], 10) || 1);
    const docLabel = docType === 'utama' ? 'SU' : (lainIndex > 1 ? `SU/L Ke-${lainIndex}` : 'SU/L');
    const sequence = typeData.sequence || '';
    const formData = typeData.formData || {};

    typeData.activeItems.forEach((rawItem) => {
      if (!rawItem || typeof rawItem !== 'object') return;
      const actualItemId = rawItem.itemId || rawItem.id || 'direct';
      const itemKey = getActiveItemKey(
        rawItem.catId,
        actualItemId,
        rawItem.isSusulan,
        rawItem.validDate,
        rawItem.itemDate,
        rawItem.itemNote
      );

      const info = getItemBankConnectionInfo(rawItem, formData);
      if (info.nominal <= 0) return;

      const catObj = safeCats.find((c) => c.id === rawItem.catId);
      const catName = catObj ? catObj.name : (rawItem.catName || rawItem.catId || 'Kategori');
      const subObj = (catObj && Array.isArray(catObj.items) && actualItemId !== 'direct')
        ? catObj.items.find((it) => it.id === actualItemId)
        : null;
      const itemName = actualItemId === 'direct'
        ? 'Nominal Pemasukan'
        : (subObj ? subObj.name : (rawItem.name || rawItem.itemName || actualItemId));

      const groupKey = docType === 'utama'
        ? `${rawItem.catId}_${rawItem.isSusulan ? `susulan_${rawItem.validDate || ''}` : 'normal'}`
        : `${rawItem.catId}_${rawItem.itemDate ? `date_${rawItem.itemDate}` : 'nodate'}_note_${rawItem.itemNote ? rawItem.itemNote.trim() : ''}`;

      const bankDates = [];
      if (Array.isArray(rawItem.bankAllocations)) {
        rawItem.bankAllocations.forEach((ba) => {
          if (ba?.bankDate && !bankDates.includes(ba.bankDate)) bankDates.push(ba.bankDate);
        });
      }
      if (rawItem.bankMatchDate && !bankDates.includes(rawItem.bankMatchDate)) {
        bankDates.push(rawItem.bankMatchDate);
      }

      const entry = {
        id: `${docKey}__${itemKey}`,
        docKey,
        docType,
        lainIndex,
        docLabel,
        sequence,
        catId: rawItem.catId,
        catName,
        itemId: actualItemId,
        itemName,
        itemKey,
        groupKey,
        isSusulan: Boolean(rawItem.isSusulan),
        validDate: rawItem.validDate || '',
        itemDate: rawItem.itemDate || '',
        itemNote: rawItem.itemNote || '',
        nominal: info.nominal,
        status: info.status,
        hasBank: info.hasBank,
        manualReconNote: info.manualNote,
        manualReconUpdatedAt: rawItem.manualReconUpdatedAt || '',
        bankDates,
        bankAllocCount: Array.isArray(rawItem.bankAllocations) ? rawItem.bankAllocations.length : (info.hasBank ? 1 : 0)
      };

      allItems.push(entry);
      if (docType === 'utama') suItems.push(entry);
      else sulItems.push(entry);

      if (info.status === 'bank') {
        bankCount++;
        bankAmount += info.nominal;
      } else if (info.status === 'manual') {
        manualCount++;
        manualAmount += info.nominal;
      } else {
        unconnectedCount++;
        unconnectedAmount += info.nominal;
      }
    });
  });

  const summarize = (list) => ({
    totalCount: list.length,
    bankCount: list.filter((i) => i.status === 'bank').length,
    manualCount: list.filter((i) => i.status === 'manual').length,
    unconnectedCount: list.filter((i) => i.status === 'unconnected').length,
    items: list
  });

  const totalCount = allItems.length;
  const overallStatus = totalCount === 0
    ? 'empty'
    : (unconnectedCount > 0 ? 'incomplete' : 'complete');

  return {
    overallStatus,
    hasItems: totalCount > 0,
    totalCount,
    confirmedCount: bankCount + manualCount,
    bankCount,
    manualCount,
    unconnectedCount,
    totalAmount: bankAmount + manualAmount + unconnectedAmount,
    bankAmount,
    manualAmount,
    unconnectedAmount,
    items: allItems,
    suSummary: summarize(suItems),
    sulSummary: summarize(sulItems)
  };
};
