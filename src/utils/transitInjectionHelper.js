/**
 * transitInjectionHelper.js
 * Mengelola penggabungan & penimpaan selektif saat injeksi data dari Bot 3A / Bot IWM ke STSU.
 *
 * Aturan Mode Timpa (isOverwriting = true):
 * - Hanya menimpa kategori & cakupan susulan yang benar-benar ditarik (pulledCatIds),
 *   BUKAN menghapus seluruh data STSU di tanggal tersebut.
 * - Data dari kategori lain (mis. Old Gate saat menarik 3A, atau 3A/Fasilitas saat menarik IWM,
 *   maupun transaksi Susulan yang berbeda) tetap dipertahankan utuh beserta koneksi mutasi banknya.
 * - Mutasi bank yang dikembalikan ke status 'pending' hanya mutasi yang terhubung eksklusif
 *   ke item yang ditimpa (tidak memutus mutasi bank milik kategori lain yang dipertahankan).
 */

import { getActiveItemKey } from './formatters';

const collectItemBankRowIds = (item) => {
  const ids = [];
  if (!item) return ids;
  if (item.bankMatched) {
    if (Array.isArray(item.bankMatchRowIds)) ids.push(...item.bankMatchRowIds);
    else if (item.bankMatchRowId) ids.push(item.bankMatchRowId);
  }
  if (Array.isArray(item.bankAllocations)) {
    item.bankAllocations.forEach((ba) => {
      if (ba && ba.bankRowId) ids.push(ba.bankRowId);
    });
  }
  return ids.filter(Boolean);
};

export const applyTransitInjectionToReport = ({
  existingActiveItems = [],
  existingFormData = {},
  incomingMappedData = [],
  isOverwriting = false,
  activeType = 'utama',
  isAddingSusulan = false,
  susulanValidDate = '',
  lainItemDate = '',
  lainItemNote = ''
} = {}) => {
  const safeExistingItems = Array.isArray(existingActiveItems) ? existingActiveItems : [];
  const safeExistingForm = existingFormData && typeof existingFormData === 'object' ? existingFormData : {};
  const validIncoming = (Array.isArray(incomingMappedData) ? incomingMappedData : []).filter(
    (t) => t && t.mappedCat && t.mappedItem
  );

  const finalNote = activeType === 'lain' ? (lainItemNote || '') : '';
  const pulledCatIds = new Set(validIncoming.map((t) => t.mappedCat));

  let newItems = [];
  const newFormData = { ...safeExistingForm };
  const removedItems = [];

  if (isOverwriting && pulledCatIds.size > 0) {
    safeExistingItems.forEach((it) => {
      if (!it) return;
      const inPulledCategory = pulledCatIds.has(it.catId);
      let inSameScope = false;
      if (inPulledCategory) {
        if (activeType === 'utama') {
          inSameScope =
            Boolean(it.isSusulan) === Boolean(isAddingSusulan) &&
            (!isAddingSusulan || (it.validDate || '') === (susulanValidDate || ''));
        } else {
          inSameScope =
            (it.itemDate || '') === (lainItemDate || '') &&
            (it.itemNote || '') === finalNote;
        }
      }

      if (inPulledCategory && inSameScope) {
        removedItems.push(it);
        const remKey = getActiveItemKey(
          it.catId,
          it.itemId || it.id,
          it.isSusulan,
          it.validDate,
          it.itemDate,
          it.itemNote
        );
        delete newFormData[remKey];
        delete newFormData[`${remKey}_buktiUrl`];
      } else {
        newItems.push(it);
      }
    });
  } else {
    newItems = [...safeExistingItems];
  }

  // Kumpulkan rowId mutasi bank yang hanya milik item yang ditimpa (tidak dipakai item yang dipertahankan)
  const keptRowIdSet = new Set();
  newItems.forEach((it) => {
    collectItemBankRowIds(it).forEach((id) => keptRowIdSet.add(id));
  });

  const pendingRowIdSet = new Set();
  removedItems.forEach((it) => {
    collectItemBankRowIds(it).forEach((id) => {
      if (!keptRowIdSet.has(id)) pendingRowIdSet.add(id);
    });
  });

  // Suntikkan dan agregasikan data hasil tarikan baru
  validIncoming.forEach((t) => {
    const key = getActiveItemKey(
      t.mappedCat,
      t.mappedItem,
      isAddingSusulan,
      susulanValidDate,
      lainItemDate,
      finalNote
    );
    const exists = newItems.find(
      (i) =>
        getActiveItemKey(i.catId, i.itemId || i.id, i.isSusulan, i.validDate, i.itemDate, i.itemNote) === key
    );

    if (!exists) {
      newItems.push({
        catId: t.mappedCat,
        itemId: t.mappedItem,
        isSusulan: isAddingSusulan,
        validDate: susulanValidDate,
        itemDate: lainItemDate,
        itemNote: finalNote
      });
    }

    newFormData[key] = (Number(newFormData[key]) || 0) + Number(t.amount || 0);
  });

  return {
    newItems,
    newFormData,
    removedItems,
    rowIdsToPending: Array.from(pendingRowIdSet)
  };
};
