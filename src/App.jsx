import React, { useState, useMemo, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { Settings, Edit, Printer, Plus, Trash, FileText, Calculator, CheckCircle, AlertCircle, Calendar, ChevronLeft, ChevronRight, Tag, Cloud, CloudOff, RefreshCw, ArrowUp, ArrowDown, Download, LogOut, Lock, Sparkles, Save, Database, CloudDownload, Table, FileSpreadsheet, User, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import ErrorBoundary from './components/common/ErrorBoundary';
import ActionModals from './components/modals/ActionModals';
import InputHarianTab from './components/input/InputHarianTab';
const RekonBankTab = lazy(() => import('./RekonBankTab'));
const TargetManager = lazy(() => import('./TargetManager'));
const TransitModal = lazy(() => import('./components/transit/TransitModal'));
const PrintPreviewTab = lazy(() => import('./components/print/PrintPreviewTab'));
const RekapExcelTab = lazy(() => import('./components/dashboard/RekapExcelTab'));
const FinanceDashboardView = lazy(() => import('./components/dashboard/FinanceDashboardView'));
const MasterSettingsTab = lazy(() => import('./components/settings/MasterSettingsTab'));
const KalenderTab = lazy(() => import('./components/calendar/KalenderTab'));
import { smartMappingAI, fetchBot3aData, fetchBotIwmData } from './services/transitBotService';
import {
  auth,
  db,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  doc,
  setDoc,
  updateDoc,
  getDoc,
  onSnapshot,
  collection,
  getDocs
} from './services/firebase';
import {
  safeString,
  sanitizeForFirestore,
  parseYmd,
  terbilang,
  formatRp,
  getLocalYMD,
  getDayName,
  formatTanggalCetak,
  formatTanggalTtd,
  formatTanggalPopUp,
  getActiveItemKey,
  formatDetailsTooltip
} from './utils/formatters';
import { STANDARD_FACILITY_ITEMS, ensureStandardFacilityCategories } from './utils/categoryHelper';
import { hasBankMutationConnection, resolveReportItemNominal } from './utils/bankConnectionStatus';
import { applyTransitInjectionToReport } from './utils/transitInjectionHelper';
import { setCustomHolidaysConfig } from './utils/transitValidation';
import {
  checkLoginThrottle,
  recordLoginFailure,
  clearLoginFailures,
  purgeSensitiveLocalCache,
  stripDangerousKeys,
  computeBackupChecksum,
  cloneReportDates
} from './utils/securityHelper';
import { idbGet, idbSet } from './utils/localDbCache';
import { isFinanceViewerUser } from './utils/roleHelper';
import { resolvePreferredSavedProofUrl } from './utils/reportDataHelper';

// ==========================================
// 🔴 FUNGSI PEMANGGILAN API GEMINI (LLM) 
// ==========================================
const callGeminiAPI = async (prompt, systemInstruction) => {
  const apiKey = "";
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`;
  const payload = { contents: [{ parts: [{ text: prompt }] }], systemInstruction: { parts: [{ text: systemInstruction }] } };
  for (let i = 0; i < 5; i++) {
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error(`API Error ${res.status}`);
      const data = await res.json();
      return data.candidates[0].content.parts[0].text;
    } catch (err) {
      if (i === 4) throw new Error("Gagal menghubungi AI setelah beberapa percobaan.");
      await new Promise(r => setTimeout(r, Math.pow(2, i) * 1000));
    }
  }
};

// ==============================================================
// 🔴 HELPER UNTUK MEMASTIKAN SETIAP BARIS MUTASI MEMILIKI ID UNIK & STABIL
// ==============================================================
export const ensureBankRowIds = (rows) => {
  if (!Array.isArray(rows)) return [];
  return rows.map((r, idx) => {
    if (!r || typeof r !== 'object') return r;
    if (r.id) return r;
    let h = 0;
    const str = `${r.date || ''}_${r.amount || ''}_${r.description || ''}_${idx}`;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) - h) + str.charCodeAt(i);
      h = h & h;
    }
    return { ...r, id: `bank_${Math.abs(h)}_${idx}` };
  });
};

// ==============================================================
// 🔴 REKONSILIASI ITEM ORPHAN MUTASI BANK
// Membersihkan item dashboard yang dibuat dari Input Baru jika mutasi bank-nya berstatus pending/dibatalkan,
// atau melepaskan status pasangan jika data asli dashboard mutasinya telah dibatalkan.
// ==============================================================
export const reconcileOrphanBankItems = (reports, rows, closedMonthsMap = {}) => {
  if (!reports || typeof reports !== 'object') return { cleanReports: reports, modified: false };
  let modified = false;
  const cleanReports = JSON.parse(JSON.stringify(reports));

  const isDateInClosedMonth = (dateVal) => {
    if (!closedMonthsMap || typeof closedMonthsMap !== 'object' || !dateVal) return false;
    const ymd = parseYmd(String(dateVal)) || (typeof dateVal === 'string' ? dateVal.slice(0, 10) : '');
    if (!ymd || ymd.length < 7) return false;
    return Boolean(closedMonthsMap[ymd.slice(0, 7)]?.closed);
  };

  // ==============================================================
  // 1. AUTO-SPLIT DOKUMEN LAIN-LAIN (MULTI-TRANSAKSI / MULTI-KATEGORI)
  // Jika di tanggal yang sama ada 2 atau lebih transaksi/kategori berbeda di satu dokumen (misal E-Car dan Listrik),
  // pisahkan transaksi kedua ke Dokumen Ke-2 (lain_2), ketiga ke Dokumen Ke-3 (lain_3), dst.
  // ==============================================================
  Object.keys(cleanReports).forEach(date => {
    const dayData = cleanReports[date];
    if (!dayData || typeof dayData !== 'object') return;

    const lainKeys = Object.keys(dayData).filter(k => k === 'lain' || k.startsWith('lain_'));
    lainKeys.forEach(k => {
      const docData = dayData[k];
      if (!docData || !Array.isArray(docData.activeItems) || docData.activeItems.length <= 1) return;

      const distinctCatIds = [];
      docData.activeItems.forEach(item => {
        if (item && item.catId && !distinctCatIds.includes(item.catId)) {
          distinctCatIds.push(item.catId);
        }
      });

      if (distinctCatIds.length > 1) {
        const primaryCatId = distinctCatIds[0];
        const keptItems = [];
        const movedByCat = {};

        docData.activeItems.forEach(item => {
          if (item.catId === primaryCatId) {
            keptItems.push(item);
          } else {
            if (!movedByCat[item.catId]) movedByCat[item.catId] = [];
            movedByCat[item.catId].push(item);
          }
        });

        docData.activeItems = keptItems;

        Object.entries(movedByCat).forEach(([secCatId, secItems]) => {
          // Cari indeks dokumen lain berikutnya yang masih kosong
          const existingIndices = [1];
          Object.keys(dayData).forEach(dk => {
            if (dk.startsWith('lain_')) {
              const num = parseInt(dk.split('_')[1], 10);
              if (!isNaN(num) && !existingIndices.includes(num)) existingIndices.push(num);
            }
          });
          const nextIdx = Math.max(...existingIndices) + 1;
          const nextKey = `lain_${nextIdx}`;

          const newDoc = {
            sequence: '',
            signatureDate: docData.signatureDate || date,
            activeItems: secItems,
            formData: {}
          };

          secItems.forEach(item => {
            let itemKey = `${item.catId}_${item.itemId || item.id}`;
            if (item.itemDate) itemKey += `_date_${item.itemDate}`;
            if (item.itemNote) {
              let h = 0; for (let j = 0; j < item.itemNote.length; j++) { h = ((h << 5) - h) + item.itemNote.charCodeAt(j); h = h & h; }
              itemKey += `_note_${Math.abs(h)}`;
            }

            if (docData.formData && docData.formData[itemKey] !== undefined) {
              newDoc.formData[itemKey] = docData.formData[itemKey];
              delete docData.formData[itemKey];
            }
            if (docData.formData && docData.formData[itemKey + '_buktiUrl']) {
              newDoc.formData[itemKey + '_buktiUrl'] = docData.formData[itemKey + '_buktiUrl'];
              delete docData.formData[itemKey + '_buktiUrl'];
            }

            // Perbarui referensi docKey di inputBaruAllocations mutasi bank
            if (rows && Array.isArray(rows)) {
              rows.forEach(r => {
                if (Array.isArray(r.inputBaruAllocations)) {
                  r.inputBaruAllocations.forEach(alloc => {
                    if (alloc.date === date && (alloc.docKey === k || alloc.docKey === 'lain') && alloc.itemKey === itemKey) {
                      alloc.docKey = nextKey;
                    }
                  });
                }
              });
            }
          });

          dayData[nextKey] = newDoc;
          modified = true;
        });
      }
    });
  });

  // ==============================================================
  // 2. REKONSILIASI ITEM ORPHAN MUTASI BANK & AUTO-HEAL MUTASI STATUS
  // ==============================================================
  const safeRows = ensureBankRowIds(rows || []);
  let rowsModified = false;

  // ==============================================================
  // 1c. AUTO-DEDUPLIKASI BANK ROWS YANG IDENTIK
  // Jika ada mutasi bank dengan tanggal, nominal, dan kode transaksi (description) yang persis sama,
  // gabungkan / pertahankan yang memiliki metadata paling lengkap (tenant, buktiUrl, matchedTo spesifik).
  // ==============================================================
  const uniqueBankRows = [];
  const seenBankKeys = new Map();

  safeRows.forEach(r => {
    if (!r) return;
    const cleanDate = (r.date || '').trim();
    const cleanAmount = Number(r.amount || 0);
    const cleanDesc = (r.description || '').trim();
    const key = `${cleanDate}__${cleanAmount}__${cleanDesc}`;

    if (!seenBankKeys.has(key)) {
      seenBankKeys.set(key, r);
      uniqueBankRows.push(r);
    } else {
      const existing = seenBankKeys.get(key);
      const existingScore = (existing.tenant ? 2 : 0) + (existing.proofUrl ? 1 : 0) + (existing.apiRefId ? 1 : 0) + (existing.matchedTo && !existing.matchedTo.includes('Pemakaian fasilitas TMR') ? 2 : 0);
      const currentScore = (r.tenant ? 2 : 0) + (r.proofUrl ? 1 : 0) + (r.apiRefId ? 1 : 0) + (r.matchedTo && !r.matchedTo.includes('Pemakaian fasilitas TMR') ? 2 : 0);

      if (currentScore > existingScore) {
        const idx = uniqueBankRows.findIndex(item => item.id === existing.id);
        if (idx >= 0) {
          uniqueBankRows[idx] = { ...existing, ...r };
          seenBankKeys.set(key, uniqueBankRows[idx]);
        }
      } else {
        if (!existing.proofUrl && r.proofUrl) existing.proofUrl = r.proofUrl;
        if (!existing.tenant && r.tenant) existing.tenant = r.tenant;
        if (!existing.location && r.location) existing.location = r.location;
        if (!existing.apiRefId && r.apiRefId) existing.apiRefId = r.apiRefId;
        if ((!existing.matchedTo || existing.matchedTo.includes('Pemakaian fasilitas TMR')) && r.matchedTo && !r.matchedTo.includes('Pemakaian fasilitas TMR')) {
          existing.matchedTo = r.matchedTo;
        }
      }
      rowsModified = true;
    }
  });

  if (uniqueBankRows.length !== safeRows.length) {
    safeRows.length = 0;
    safeRows.push(...uniqueBankRows);
  }

  // ==============================================================
  // 1b. AUTO-MERGE DOKUMEN LAIN-LAIN DENGAN KATEGORI SAMA
  // Jika di tanggal yang sama ada 2 atau lebih dokumen lain (misal lain dan lain_2)
  // yang memiliki kategori yang sama (misal sama-sama Listrik), gabungkan ke dokumen pertama!
  // Nominalnya digabungkan dan sumber alokasi mutasinya (bankAllocations) disatukan.
  // ==============================================================
  const extractItemAllocations = (item, docFormData) => {
    if (!item) return [];
    if (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0) {
      return item.bankAllocations.map(ba => {
        let desc = ba.desc || ba.tenant || "";
        if (!desc || desc === "Mutasi Bank" || desc === "Transaksi Sebelumnya") {
          const matchedRow = safeRows.find(r =>
            (ba.bankRowId && r.id === ba.bankRowId) ||
            (ba.bankDate && r.date === ba.bankDate && Number(r.amount) >= Number(ba.amount))
          );
          if (matchedRow) {
            desc = matchedRow.tenant
              ? (matchedRow.location && matchedRow.location !== matchedRow.tenant ? `${matchedRow.tenant} - ${matchedRow.location}` : matchedRow.tenant)
              : (matchedRow.description || (matchedRow.date ? `Mutasi (${matchedRow.date})` : "Mutasi Bank"));
          }
        }
        return {
          ...ba,
          desc: desc || "Mutasi Bank"
        };
      });
    }
    let itemKey = `${item.catId}_${item.itemId || item.id}`;
    if (item.itemDate) itemKey += `_date_${item.itemDate}`;
    if (item.itemNote) {
      let h = 0; for (let j = 0; j < item.itemNote.length; j++) { h = ((h << 5) - h) + item.itemNote.charCodeAt(j); h = h & h; }
      itemKey += `_note_${Math.abs(h)}`;
    }
    const nominal = Number(docFormData?.[itemKey] || docFormData?.[itemKey.split("_note_")[0]] || docFormData?.[itemKey.split("_date_")[0]] || docFormData?.[item.catId + "_" + (item.itemId || item.id)] || item.originBankAllocAmount || 0);
    if (nominal > 0 || item.bankMatchDate || item.bankMatchRowId) {
      const matchedRow = safeRows.find(r =>
        (item.bankMatchRowId && r.id === item.bankMatchRowId) ||
        (item.bankMatchDate && r.date === item.bankMatchDate && Number(r.amount) >= nominal)
      );
      const desc = matchedRow?.tenant
        ? (matchedRow.location && matchedRow.location !== matchedRow.tenant ? `${matchedRow.tenant} - ${matchedRow.location}` : matchedRow.tenant)
        : (item.itemNote || matchedRow?.description || (item.bankMatchDate ? `Mutasi (${item.bankMatchDate})` : "Mutasi Bank"));

      return [{
        bankRowId: item.originBankRowId || item.bankMatchRowId || "prior_0",
        bankDate: item.originBankDate || item.bankMatchDate || "",
        amount: nominal,
        desc: desc,
        tenant: matchedRow?.tenant || "",
        location: matchedRow?.location || "",
        proofUrl: item.proofUrl || matchedRow?.proofUrl || ""
      }];
    }
    return [];
  };

  Object.keys(cleanReports).forEach(date => {
    const dayData = cleanReports[date];
    if (!dayData || typeof dayData !== "object") return;

    const lainKeys = Object.keys(dayData)
      .filter(k => k === "lain" || k.startsWith("lain_"))
      .sort((a, b) => {
        const numA = a === "lain" ? 1 : parseInt(a.split("_")[1], 10) || 1;
        const numB = b === "lain" ? 1 : parseInt(b.split("_")[1], 10) || 1;
        return numA - numB;
      });

    if (lainKeys.length <= 1) return;

    const catToTargetKey = {};

    lainKeys.forEach(k => {
      const docData = dayData[k];
      if (!docData || !Array.isArray(docData.activeItems) || docData.activeItems.length === 0) return;

      const firstItem = docData.activeItems[0];
      const docCatId = firstItem?.catId;
      if (!docCatId) return;

      if (!catToTargetKey[docCatId]) {
        catToTargetKey[docCatId] = k;
      } else {
        const targetKey = catToTargetKey[docCatId];
        const targetDoc = dayData[targetKey];
        if (!targetDoc) return;
        if (!targetDoc.formData) targetDoc.formData = {};
        if (!Array.isArray(targetDoc.activeItems)) targetDoc.activeItems = [];

        docData.activeItems.forEach(sourceItem => {
          if (!sourceItem) return;

          let targetItem = targetDoc.activeItems.find(ti =>
            ti && ti.catId === sourceItem.catId &&
            ((ti.itemId || "direct") === (sourceItem.itemId || "direct"))
          );

          const getIK = (it) => {
            let ik = `${it.catId}_${it.itemId || it.id}`;
            if (it.itemDate) ik += `_date_${it.itemDate}`;
            if (it.itemNote) {
              let h = 0; for (let j = 0; j < it.itemNote.length; j++) { h = ((h << 5) - h) + it.itemNote.charCodeAt(j); h = h & h; }
              ik += `_note_${Math.abs(h)}`;
            }
            return ik;
          };

          const sourceKey = getIK(sourceItem);
          const sourceNominal = Number(docData.formData?.[sourceKey] || docData.formData?.[sourceKey.split("_note_")[0]] || docData.formData?.[sourceKey.split("_date_")[0]] || docData.formData?.[sourceItem.catId + "_" + (sourceItem.itemId || sourceItem.id)] || 0);
          const sourceProof = docData.formData?.[sourceKey + "_buktiUrl"] || sourceItem.proofUrl || "";

          if (targetItem) {
            if (!Array.isArray(targetItem.bankAllocations) || targetItem.bankAllocations.length === 0) {
              targetItem.bankAllocations = extractItemAllocations(targetItem, targetDoc.formData);
            }

            const sourceAllocs = extractItemAllocations(sourceItem, docData.formData);

            sourceAllocs.forEach(sa => {
              const alreadyExists = targetItem.bankAllocations.some(ba => {
                if (sa.bankRowId && ba.bankRowId && ba.bankRowId !== "prior_0" && sa.bankRowId !== "prior_0") {
                  return ba.bankRowId === sa.bankRowId;
                }
                return sa.bankDate && ba.bankDate === sa.bankDate && Number(ba.amount) === Number(sa.amount);
              });
              if (!alreadyExists) {
                targetItem.bankAllocations.push(sa);
              }
            });

            if (!Array.isArray(targetItem.bankMatchRowIds)) {
              targetItem.bankMatchRowIds = targetItem.bankMatchRowId ? [targetItem.bankMatchRowId] : [];
            }
            const sRowIds = Array.isArray(sourceItem.bankMatchRowIds)
              ? sourceItem.bankMatchRowIds
              : (sourceItem.bankMatchRowId ? [sourceItem.bankMatchRowId] : []);
            sRowIds.forEach(id => {
              if (id && !targetItem.bankMatchRowIds.includes(id)) targetItem.bankMatchRowIds.push(id);
            });
            targetItem.bankMatched = true;

            const targetIK = getIK(targetItem);
            const sumNominal = targetItem.bankAllocations.reduce((acc, ba) => acc + Number(ba.amount || 0), 0);
            targetDoc.formData[targetIK] = sumNominal;
            if (sourceProof && !targetDoc.formData[targetIK + "_buktiUrl"]) {
              targetDoc.formData[targetIK + "_buktiUrl"] = sourceProof;
            }
          } else {
            targetDoc.activeItems.push(sourceItem);
            targetDoc.formData[sourceKey] = sourceNominal;
            if (sourceProof) targetDoc.formData[sourceKey + "_buktiUrl"] = sourceProof;
          }

          if (safeRows && Array.isArray(safeRows)) {
            safeRows.forEach(r => {
              if (Array.isArray(r.inputBaruAllocations)) {
                r.inputBaruAllocations.forEach(alloc => {
                  if (alloc.date === date && alloc.docKey === k) {
                    alloc.docKey = targetKey;
                  }
                });
              }
            });
          }
        });

        delete dayData[k];
        modified = true;
      }
    });

    const remainingLainKeys = Object.keys(dayData)
      .filter(k => k === "lain" || k.startsWith("lain_"))
      .sort((a, b) => {
        const numA = a === "lain" ? 1 : parseInt(a.split("_")[1], 10) || 1;
        const numB = b === "lain" ? 1 : parseInt(b.split("_")[1], 10) || 1;
        return numA - numB;
      });

    remainingLainKeys.forEach((oldKey, idx) => {
      const expectedKey = idx === 0 ? "lain" : `lain_${idx + 1}`;
      if (oldKey !== expectedKey) {
        dayData[expectedKey] = dayData[oldKey];
        delete dayData[oldKey];
        if (safeRows && Array.isArray(safeRows)) {
          safeRows.forEach(r => {
            if (Array.isArray(r.inputBaruAllocations)) {
              r.inputBaruAllocations.forEach(alloc => {
                if (alloc.date === date && alloc.docKey === oldKey) {
                  alloc.docKey = expectedKey;
                }
              });
            }
          });
        }
        modified = true;
      }
    });
  });

  // ==============================================================
  // 2.0 AUTO-HEAL REVERSE (BANK ROWS -> REPORTS)
  // Jika ada mutasi bank yang berstatus 'matched' dan memiliki inputBaruAllocations
  // (sudah dimasukkan dari Rekon Bank), tetapi item atau alokasinya hilang/belum tercatat
  // di laporan harian (cleanReports), pulihkan kembali secara otomatis dan akurat!
  // ==============================================================
  safeRows.forEach(r => {
    if (!r || r.status !== 'matched' || !Array.isArray(r.inputBaruAllocations) || r.inputBaruAllocations.length === 0) return;

    r.inputBaruAllocations.forEach(alloc => {
      if (!alloc) return;
      const allocDate = alloc.date || r.linkedTo?.date;
      const rawDocKey = alloc.docKey || 'utama';
      const allocAmount = Number(alloc.amount || 0);
      const allocItemKey = alloc.itemKey || '';
      if (!allocDate || allocAmount <= 0 || !allocItemKey) return;

      const baseKey = allocItemKey.split('_susulan_')[0].split('_date_')[0].split('_note_')[0];
      const keyMatch = baseKey.match(/^(cat_[^_]+)_(item_[^_]+|direct)$/);
      const catId = alloc.categoryId || (keyMatch ? keyMatch[1] : '');
      const itemId = alloc.itemId || (keyMatch ? keyMatch[2] : '');
      if (!catId || !itemId) return;

      if (!cleanReports[allocDate] || typeof cleanReports[allocDate] !== 'object') {
        cleanReports[allocDate] = {};
      }
      const dayData = cleanReports[allocDate];

      let docKey = rawDocKey;
      if (rawDocKey === 'lain' || rawDocKey.startsWith('lain_')) {
        const existingLainKey = Object.keys(dayData).find(k =>
          (k === 'lain' || k.startsWith('lain_')) &&
          Array.isArray(dayData[k]?.activeItems) &&
          dayData[k].activeItems.some(i => i && i.catId === catId)
        );
        if (existingLainKey) {
          docKey = existingLainKey;
          if (alloc.docKey !== existingLainKey) {
            alloc.docKey = existingLainKey;
            rowsModified = true;
          }
        }
      }

      if (!dayData[docKey] || typeof dayData[docKey] !== 'object') {
        dayData[docKey] = { sequence: '', signatureDate: allocDate, activeItems: [], formData: {} };
      }
      const typeData = dayData[docKey];
      if (!Array.isArray(typeData.activeItems)) typeData.activeItems = [];
      if (!typeData.formData || typeof typeData.formData !== 'object') typeData.formData = {};

      const displayDesc = r.tenant
        ? (r.location && r.location !== r.tenant ? `${r.tenant} - ${r.location}` : r.tenant)
        : (r.description || 'Mutasi Bank');
      const cleanProofUrl = (r.proofUrl && typeof r.proofUrl === 'string' && !r.proofUrl.startsWith('data:image'))
        ? r.proofUrl
        : (r.linkedTo?.proofUrl && typeof r.linkedTo.proofUrl === 'string' && !r.linkedTo.proofUrl.startsWith('data:image') ? r.linkedTo.proofUrl : '');

      const allocDetail = {
        bankRowId: r.id,
        bankDate: r.date,
        amount: allocAmount,
        desc: displayDesc,
        tenant: r.tenant || '',
        location: r.location || '',
        itemId: itemId,
        itemName: alloc.itemName || '',
        apiRefId: r.apiRefId || '',
        proofUrl: cleanProofUrl
      };

      const existingItem = typeData.activeItems.find(i =>
        i && i.catId === catId && ((i.itemId || i.id || 'direct') === itemId)
      );

      if (!existingItem) {
        const dateMatch = allocItemKey.match(/_date_(\d{4}-\d{2}-\d{2})/);
        const susulanMatch = allocItemKey.match(/_susulan_(\d{4}-\d{2}-\d{2})/);
        const newItem = {
          catId,
          itemId,
          bankMatched: true,
          bankMatchRowId: r.id,
          bankMatchDate: r.date,
          bankMatchRowIds: [r.id],
          createdFromBank: true,
          originBankRowId: r.id,
          originBankDate: r.date,
          originBankAllocAmount: allocAmount,
          bankAllocations: [allocDetail],
          ...(r.apiRefId ? { apiRefId: r.apiRefId } : {}),
          ...(cleanProofUrl ? { proofUrl: cleanProofUrl } : {})
        };
        if (susulanMatch) {
          newItem.isSusulan = true;
          newItem.validDate = susulanMatch[1];
        }
        if (docKey === 'lain' || docKey.startsWith('lain_')) {
          newItem.itemDate = dateMatch ? dateMatch[1] : allocDate;
        }
        const targetItemKey = getActiveItemKey(newItem.catId, newItem.itemId, newItem.isSusulan, newItem.validDate, newItem.itemDate, newItem.itemNote);
        typeData.activeItems.push(newItem);
        typeData.formData[targetItemKey] = allocAmount;
        if (cleanProofUrl) {
          typeData.formData[targetItemKey + '_buktiUrl'] = cleanProofUrl;
        }
        if (alloc.itemKey !== targetItemKey) {
          alloc.itemKey = targetItemKey;
          rowsModified = true;
        }
        modified = true;
      } else {
        const targetItemKey = getActiveItemKey(existingItem.catId, existingItem.itemId || existingItem.id, existingItem.isSusulan, existingItem.validDate, existingItem.itemDate, existingItem.itemNote);
        if (!Array.isArray(existingItem.bankAllocations) || existingItem.bankAllocations.length === 0) {
          existingItem.bankAllocations = extractItemAllocations(existingItem, typeData.formData);
        }

        const exactIdMatch = existingItem.bankAllocations.find(ba => ba && r.id && ba.bankRowId === r.id);
        if (!exactIdMatch) {
          const legacyMatch = existingItem.bankAllocations.find(ba =>
            ba && (!ba.bankRowId || ba.bankRowId === 'prior_0') &&
            ba.bankDate === r.date && Number(ba.amount) === allocAmount
          );
          if (legacyMatch) {
            legacyMatch.bankRowId = r.id;
            if (!legacyMatch.desc || legacyMatch.desc === 'Mutasi Bank' || legacyMatch.desc === 'Transaksi Sebelumnya') {
              legacyMatch.desc = displayDesc;
            }
            if (!legacyMatch.proofUrl && cleanProofUrl) legacyMatch.proofUrl = cleanProofUrl;
            if (!legacyMatch.apiRefId && r.apiRefId) legacyMatch.apiRefId = r.apiRefId;
            modified = true;
          } else {
            existingItem.bankAllocations.push(allocDetail);
            modified = true;
          }
        }

        if (!Array.isArray(existingItem.bankMatchRowIds)) {
          existingItem.bankMatchRowIds = existingItem.bankMatchRowId ? [existingItem.bankMatchRowId] : [];
        }
        if (r.id && !existingItem.bankMatchRowIds.includes(r.id)) {
          existingItem.bankMatchRowIds.push(r.id);
          modified = true;
        }
        if (!existingItem.bankMatched) {
          existingItem.bankMatched = true;
          modified = true;
        }
        if (!existingItem.bankMatchRowId && r.id) {
          existingItem.bankMatchRowId = r.id;
        }
        if (!existingItem.bankMatchDate && r.date) {
          existingItem.bankMatchDate = r.date;
        }
        if (cleanProofUrl && !existingItem.proofUrl) {
          existingItem.proofUrl = cleanProofUrl;
        }
        if (cleanProofUrl && !typeData.formData[targetItemKey + '_buktiUrl']) {
          typeData.formData[targetItemKey + '_buktiUrl'] = cleanProofUrl;
          modified = true;
        }

        const sumAlloc = existingItem.bankAllocations.reduce((s, ba) => s + Number(ba?.amount || 0), 0);
        if (sumAlloc > 0 && Number(typeData.formData[targetItemKey] || 0) !== sumAlloc) {
          typeData.formData[targetItemKey] = sumAlloc;
          modified = true;
        }
      }
    });
  });

  // 2a. Ekstrak seluruh alokasi mutasi bank yang sedang aktif di laporan dashboard
  const activeReportAllocations = [];
  Object.keys(cleanReports).forEach(date => {
    Object.keys(cleanReports[date] || {}).forEach(docKey => {
      const typeData = cleanReports[date]?.[docKey];
      if (!typeData || !Array.isArray(typeData.activeItems)) return;
      typeData.activeItems.forEach(item => {
        if (!item) return;
        if (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0) {
          const isSharedMultiAlloc = item.bankAllocations.length > 1 || Boolean(item.hadMultipleAllocations);
          item.bankAllocations.forEach(ba => {
            if (ba && (ba.bankRowId || ba.bankDate)) {
              // PENTING: Setiap alokasi mutasi bank wajib membawa bukti transfer & apiRefId MILIKNYA SENDIRI.
              // Jangan pernah menularkan item.proofUrl / item.apiRefId ke baris mutasi lain dalam pos yang sama!
              const ownProofUrl = isSharedMultiAlloc
                ? (ba.proofUrl || '')
                : (ba.proofUrl !== undefined ? (ba.proofUrl || '') : (item.proofUrl || ''));
              const ownApiRefId = isSharedMultiAlloc
                ? (ba.apiRefId || '')
                : (ba.apiRefId !== undefined ? (ba.apiRefId || '') : (item.apiRefId || ''));
              const siblingProofs = isSharedMultiAlloc
                ? item.bankAllocations
                    .filter(other => other && other !== ba && other.bankRowId !== ba.bankRowId && other.proofUrl)
                    .map(other => other.proofUrl)
                : [];
              const siblingApiRefs = isSharedMultiAlloc
                ? item.bankAllocations
                    .filter(other => other && other !== ba && other.bankRowId !== ba.bankRowId && other.apiRefId)
                    .map(other => String(other.apiRefId))
                : [];
              activeReportAllocations.push({
                rowId: ba.bankRowId,
                date: ba.bankDate,
                reportDate: date,
                amount: Number(ba.amount || 0),
                desc: ba.desc || ba.tenant || '',
                proofUrl: ownProofUrl,
                apiRefId: ownApiRefId,
                explicitEmptyProof: ba.proofUrl === '' && (ba.apiRefId === '' || ba.apiRefId === undefined),
                siblingProofs,
                siblingApiRefs
              });
            }
          });
        } else if (item.bankMatched && item.bankMatchDate) {
          activeReportAllocations.push({
            rowId: item.bankMatchRowId,
            date: item.bankMatchDate,
            reportDate: date,
            amount: Number(item.originBankAllocAmount || 0),
            proofUrl: item.proofUrl || '',
            apiRefId: item.apiRefId || '',
            explicitEmptyProof: false,
            siblingProofs: [],
            siblingApiRefs: []
          });
        }
      });
    });
  });

  // 2b. Auto-Heal: Jika ada baris mutasi bank yang sudah terpasang/tercatat di dashboard
  // tapi statusnya masih 'pending' di bankRows, sembuhkan menjadi 'matched' secara teliti
  safeRows.forEach(r => {
    if (!r) return;
    const alloc = activeReportAllocations.find(a => {
      if (r.id && a.rowId) return r.id === a.rowId;
      if (!a.rowId && a.amount > 0 && a.date && Number(r.amount) === a.amount) {
        const isSameDate = (r.date === a.date || (r.date && (r.date.includes(a.date) || a.date.includes(r.date))));
        if (!isSameDate) return false;
        // Hanya cocokkan jika mutasi pada tanggal dan nominal tersebut unik (tidak ada duplikat nominal yang membingungkan)
        const sameAmountCount = safeRows.filter(sr => sr && Number(sr.amount) === a.amount && (sr.date === a.date || (sr.date && sr.date.includes(a.date)))).length;
        return sameAmountCount === 1;
      }
      return false;
    });
    if (alloc) {
      if (r.status !== 'matched' && r.status !== 'linked') {
        r.status = 'matched';
        r.isFromInputBaru = true;
        if (!r.matchedTo && alloc.desc) r.matchedTo = alloc.desc;
        if (!r.manualProofCleared && !r.proofUrl && alloc.proofUrl) r.proofUrl = alloc.proofUrl;
        if (!r.manualProofCleared && !r.apiRefId && alloc.apiRefId) r.apiRefId = alloc.apiRefId;
        rowsModified = true;
      } else {
        // Auto-bersihkan bukti/apiRefId yang tertular dari mutasi lain di pos yang sama (bug lama)
        // Hanya pada bulan yang masih terbuka dan hanya bila alokasi ini eksplisit disimpan tanpa bukti API.
        if (
          alloc.explicitEmptyProof &&
          r.isFromInputBaru &&
          !r.manualProofEdited &&
          !isDateInClosedMonth(alloc.reportDate) &&
          !isDateInClosedMonth(r.date)
        ) {
          const leakedProof = Boolean(r.proofUrl && alloc.siblingProofs.includes(r.proofUrl));
          const leakedLinkedProof = Boolean(r.linkedTo?.proofUrl && alloc.siblingProofs.includes(r.linkedTo.proofUrl));
          const leakedApi = Boolean(r.apiRefId && alloc.siblingApiRefs.includes(String(r.apiRefId)));
          if (leakedProof) {
            r.proofUrl = '';
            rowsModified = true;
          }
          if (leakedLinkedProof && r.linkedTo) {
            r.linkedTo = { ...r.linkedTo, proofUrl: '' };
            rowsModified = true;
          }
          if (leakedApi) {
            const leakedIdStr = String(r.apiRefId);
            r.apiRefId = '';
            if (Array.isArray(r.apiRefIds)) {
              r.apiRefIds = r.apiRefIds.filter(id => String(id) !== leakedIdStr);
            }
            rowsModified = true;
          }
        }

        if (r.proofUrl && r.manualProofCleared) {
          delete r.manualProofCleared;
          if (
            !isDateInClosedMonth(alloc.reportDate) &&
            !isDateInClosedMonth(r.date) &&
            typeof r.transferProof === 'string' &&
            /^\s*(?:belum\s+ada\s+bukti(?:\s+transfer)?|tanpa\s+bukti(?:\s+transfer)?|tidak\s+ada\s+bukti(?:\s+transfer)?)\s*$/i.test(r.transferProof)
          ) {
            delete r.transferProof;
          }
          rowsModified = true;
        }

        if (!r.manualProofCleared && !r.proofUrl && alloc.proofUrl) {
          r.proofUrl = alloc.proofUrl;
          rowsModified = true;
        }
        if (!r.manualProofCleared && !r.apiRefId && alloc.apiRefId) {
          r.apiRefId = alloc.apiRefId;
          rowsModified = true;
        }
      }
      if (!r.manualProofCleared && r.linkedTo && !r.linkedTo.proofUrl && (r.proofUrl || alloc.proofUrl)) {
        r.linkedTo.proofUrl = r.proofUrl || alloc.proofUrl;
        rowsModified = true;
      }
    }
  });

  const activeBankRows = safeRows.filter(r => r && (r.status === 'matched' || r.status === 'linked'));
  const activeBankRowIds = new Set(activeBankRows.map(r => r.id).filter(Boolean));
  const activeBankDates = new Set(activeBankRows.map(r => r.date).filter(Boolean));

  const availableBankMonths = new Set();
  safeRows.forEach(r => {
    if (!r) return;
    const ymd = parseYmd(r.date);
    if (ymd && ymd.length >= 7) availableBankMonths.add(ymd.substring(0, 7));
    if (r.linkedTo?.date && r.linkedTo.date.length >= 7) availableBankMonths.add(r.linkedTo.date.substring(0, 7));
    if (Array.isArray(r.linkedTo?.dates)) {
      r.linkedTo.dates.forEach(d => {
        if (d && d.length >= 7) availableBankMonths.add(d.substring(0, 7));
      });
    }
    if (Array.isArray(r.linkedTo?.items)) {
      r.linkedTo.items.forEach(it => {
        if (it?.date && it.date.length >= 7) availableBankMonths.add(it.date.substring(0, 7));
      });
    }
    if (Array.isArray(r.inputBaruAllocations)) {
      r.inputBaruAllocations.forEach(a => {
        if (a?.date && a.date.length >= 7) availableBankMonths.add(a.date.substring(0, 7));
      });
    }
  });

  const isAllocationActive = (ba) => {
    if (!ba) return false;
    if (!ba.bankRowId && !ba.bankDate) return true;
    if (ba.bankRowId && (ba.bankRowId.startsWith('prior_') || activeBankRowIds.has(ba.bankRowId))) return true;
    if (ba.bankDate && activeBankDates.has(ba.bankDate)) return true;
    if (ba.bankRowId && activeBankRows.some(r => r.id === ba.bankRowId)) return true;
    if (ba.bankDate && activeBankRows.some(r => r.date === ba.bankDate)) return true;
    if (ba.bankDate && ba.amount) {
      return activeBankRows.some(r => (r.date === ba.bankDate || r.date.includes(ba.bankDate) || ba.bankDate.includes(r.date)) && Number(r.amount) >= Number(ba.amount));
    }
    if (ba.bankDate) {
      const baMonth = parseYmd(ba.bankDate).substring(0, 7);
      if (baMonth && !availableBankMonths.has(baMonth)) return true;
    }
    return false;
  };

  Object.keys(cleanReports).forEach(date => {
    const reportMonth = (date || '').substring(0, 7);
    if (safeRows.length === 0 || (reportMonth && !availableBankMonths.has(reportMonth))) {
      return;
    }

    Object.keys(cleanReports[date] || {}).forEach(docKey => {
      const typeData = cleanReports[date]?.[docKey];
      if (!typeData || !Array.isArray(typeData.activeItems)) return;

      const remainingItems = [];
      typeData.activeItems.forEach(item => {
        if (!item) return;

        const itemRowIds = Array.isArray(item.bankMatchRowIds) && item.bankMatchRowIds.length > 0
          ? item.bankMatchRowIds
          : (item.bankMatchRowId ? [item.bankMatchRowId] : []);

        let isOrphan = false;

        if (itemRowIds.length > 0) {
          // Cek apakah ada mutasi pendukung yang aktif (berdasarkan ID, tanggal, atau alokasi aktif)
          const hasActiveAllocation = Array.isArray(item.bankAllocations) && item.bankAllocations.some(isAllocationActive);
          const hasActiveRow = itemRowIds.some(id => activeBankRowIds.has(id)) ||
            (item.bankMatchDate && activeBankDates.has(item.bankMatchDate)) ||
            hasActiveAllocation;
          if (!hasActiveRow) {
            isOrphan = true;
          }
        } else if (item.bankMatchDate) {
          // Hanya jika tidak ada itemRowId sama sekali (legacy):
          if (!activeBankDates.has(item.bankMatchDate)) {
            isOrphan = true;
          }
        }

        if (isOrphan) {
          let itemKey = `${item.catId}_${item.itemId || item.id}`;
          if (item.itemDate) itemKey += `_date_${item.itemDate}`;
          if (item.itemNote) {
            let h = 0; for (let j = 0; j < item.itemNote.length; j++) { h = ((h << 5) - h) + item.itemNote.charCodeAt(j); h = h & h; }
            itemKey += `_note_${Math.abs(h)}`;
          }

          // Cek apakah item ini berasal dari "Input Baru" mutasi:
          const itemBankDate = item.bankMatchDate || item.originBankDate || '';
          const isFromInputBaru = (
            item.createdFromBank ||
            (itemBankDate && itemBankDate.includes('Sep 29, 2026 16:45:03')) ||
            (item.itemId === 'direct' && itemRowIds.length > 0 && !itemRowIds.some(id => activeBankRowIds.has(id)))
          );

          if (isFromInputBaru) {
            // Hapus dari formData dan activeItems (karena asalnya dari Input Baru mutasi yang telah dibatalkan)
            if (typeData.formData) {
              delete typeData.formData[itemKey];
              delete typeData.formData[itemKey + '_buktiUrl'];
            }
            modified = true;
            return; // buang dari activeItems
          } else {
            // Jika data asli dashboard yang dipasangkan, hanya bersihkan status pairing
            delete item.bankMatched;
            delete item.bankMatchDate;
            delete item.bankMatchRowId;
            delete item.bankMatchRowIds;
            delete item.bankAllocations;
            modified = true;
            remainingItems.push(item);
          }
        } else {
          // Jika item masih aktif tapi salah satu mutasi pendukungnya dibatalkan/pending:
          // Sinkronkan bankAllocations dan bankMatchRowIds agar konsisten
          if (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0) {
            const validAllocations = item.bankAllocations.filter(isAllocationActive);
            if (validAllocations.length !== item.bankAllocations.length) {
              item.bankAllocations = validAllocations;
              item.bankMatchRowIds = validAllocations.map(ba => ba.bankRowId).filter(Boolean);
              if (item.bankMatchRowIds.length > 0) {
                item.bankMatchRowId = item.bankMatchRowIds[0];
              }
              let itemKey = `${item.catId}_${item.itemId || item.id}`;
              if (item.itemDate) itemKey += `_date_${item.itemDate}`;
              if (item.itemNote) {
                let h = 0; for (let j = 0; j < item.itemNote.length; j++) { h = ((h << 5) - h) + item.itemNote.charCodeAt(j); h = h & h; }
                itemKey += `_note_${Math.abs(h)}`;
              }
              const newSum = validAllocations.reduce((sum, a) => sum + Number(a.amount || 0), 0);
              if (typeData.formData && newSum > 0) {
                typeData.formData[itemKey] = newSum;
              }
              modified = true;
            }
          }
          remainingItems.push(item);
        }
      });

      typeData.activeItems = remainingItems;
    });
  });

  return { cleanReports, cleanRows: safeRows, modified: (modified || rowsModified) };
};

export default function App() {
  const [activeTab, setActiveTab] = useState('input');
  const [topLevelRoute, setTopLevelRoute] = useState('home');
  const [dashboardTab, setDashboardTab] = useState('rekap');
  const [confirmDialog, setConfirmDialog] = useState({ isOpen: false, message: '', onConfirm: null });
  const [resetDialog, setResetDialog] = useState({ isOpen: false, password: '', error: '', isVerifying: false });
  const [pdfLoading, setPdfLoading] = useState(false);

  const [editNoteModal, setEditNoteModal] = useState({ isOpen: false, group: null, item: null, newNote: '' });
  const [saveToast, setSaveToast] = useState({ show: false, message: '' });

  // --- STATE RUANG TRANSIT ---
  const [transitModal, setTransitModal] = useState({
    isOpen: false, step: 'confirm_date', source: '3a',
    targetDate: getLocalYMD(),
    isLoading: false, data: [], error: '', isOverwriting: false,
    iwmDiskon: []
  });

  const [printMode, setPrintMode] = useState('pdf');
  const [selectedNcrGroup, setSelectedNcrGroup] = useState(null);

  const [user, setUser] = useState(null);
  const isFinanceViewer = useMemo(() => isFinanceViewerUser(user), [user]);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginLockSec, setLoginLockSec] = useState(() => checkLoginThrottle().remainingSec);

  const [dbReady, setDbReady] = useState(false);
  const [syncStatus, setSyncStatus] = useState('offline');
  const [isGeneratingUraian, setIsGeneratingUraian] = useState(false);
  const [bankRows, setBankRows] = useState(() => {
    try {
      const saved = localStorage.getItem('tmr_v19_bankRows');
      return saved ? ensureBankRowIds(JSON.parse(saved)) : [];
    } catch (e) { return []; }
  });

  // --- REPORT EXCEL & REKON STATE ---
  const [excelReportMonth, setExcelReportMonth] = useState(() => getLocalYMD().substring(0, 7)); // Format YYYY-MM
  const [selectedReportType, setSelectedReportType] = useState('rekapitulasi');
  const [rekonOfficerName, setRekonOfficerName] = useState(''); // Default Fallback

  const reportCategories = ['E-Ticketing Old Gate', 'Ticket Online', 'Ticket Vending Machine (TVM)', 'E-Ticketing New Gate'];

  useEffect(() => {
    // Hindari auto-fetch ?date=semua ke API Fasilitas/Promo saat halaman dibuka agar menghemat Fast Origin Transfer Vercel.
    if (typeof document !== 'undefined') {
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.referrerPolicy = 'no-referrer';
      document.body.appendChild(script);
    }
  }, []);

  // Countdown proteksi brute-force login
  useEffect(() => {
    if (loginLockSec <= 0) return;
    const timer = setInterval(() => {
      const status = checkLoginThrottle();
      setLoginLockSec(status.remainingSec);
      if (!status.blocked) {
        setLoginError('');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [loginLockSec]);

  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      // Auto-fill officer name with logged in user email/name gracefully
      if (currentUser && !rekonOfficerName) {
        let name = currentUser.displayName;
        if (!name && currentUser.email) {
          name = currentUser.email.split('@')[0];
          name = name.charAt(0).toUpperCase() + name.slice(1);
        }
        setRekonOfficerName(name || 'Petugas Rekon');
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth]);

  const performSecureSignOut = async ({ reason = 'manual' } = {}) => {
    try {
      // Batalkan timer tulis localStorage tertunda agar tidak menulis ulang data setelah dibersihkan
      if (pendingStorageTimersRef.current) {
        Object.keys(pendingStorageTimersRef.current).forEach((k) => {
          clearTimeout(pendingStorageTimersRef.current[k]);
          delete pendingStorageTimersRef.current[k];
        });
      }
      if (pendingStorageValuesRef.current) {
        pendingStorageValuesRef.current = {};
      }
      if (auth) {
        await signOut(auth);
      }
    } catch (e) {
      console.error('Sign out error:', e);
    } finally {
      // Hapus seluruh cache sensitif dari localStorage & memori (aman untuk PC kantor bersama)
      purgeSensitiveLocalCache();
      setAllReports({});
      setBankRows([]);
      setTargets({});
      setClosedMonths({});
      setDbReady(false);
      setPassword('');
      setTopLevelRoute('home');
      if (reason === 'idle') {
        setLoginError('Sesi otomatis keluar demi keamanan karena tidak ada aktivitas selama 30 menit. Silakan login kembali.');
      }
    }
  };

  // Auto-Logout saat idle 30 menit (peringatan pada menit ke-28)
  useEffect(() => {
    if (!user) return;
    const IDLE_LIMIT_MS = 30 * 60 * 1000;
    const WARN_AT_MS = 28 * 60 * 1000;
    let lastActivity = Date.now();
    let warned = false;

    const markActivity = () => {
      const now = Date.now();
      if (now - lastActivity > 1500) {
        lastActivity = now;
        warned = false;
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((ev) => window.addEventListener(ev, markActivity, { passive: true }));

    const interval = setInterval(() => {
      const elapsed = Date.now() - lastActivity;
      if (elapsed >= IDLE_LIMIT_MS) {
        clearInterval(interval);
        performSecureSignOut({ reason: 'idle' });
      } else if (elapsed >= WARN_AT_MS && !warned) {
        warned = true;
        showToast('Peringatan Keamanan: Sesi akan otomatis keluar dalam 2 menit jika tidak ada aktivitas.');
      }
    }, 15000);

    return () => {
      clearInterval(interval);
      events.forEach((ev) => window.removeEventListener(ev, markActivity));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleLogin = async (e) => {
    e.preventDefault();
    const throttle = checkLoginThrottle();
    if (throttle.blocked) {
      setLoginLockSec(throttle.remainingSec);
      setLoginError(`Terlalu banyak percobaan gagal. Demi keamanan, login dikunci sementara (${throttle.remainingSec} detik).`);
      return;
    }

    const cleanEmail = String(email || '').trim().toLowerCase();
    if (!cleanEmail || !password) {
      setLoginError('Email dan password wajib diisi.');
      return;
    }

    setLoginError('');
    setIsLoggingIn(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
      clearLoginFailures();
      setLoginLockSec(0);
      setPassword('');
    } catch (err) {
      const failStatus = recordLoginFailure();
      if (failStatus.blocked) {
        setLoginLockSec(failStatus.remainingSec);
        setLoginError(`Terlalu banyak percobaan gagal (${failStatus.failedCount}x). Login dikunci sementara selama ${failStatus.remainingSec} detik.`);
      } else {
        const sisa = Math.max(0, 5 - failStatus.failedCount);
        setLoginError(
          sisa > 0
            ? `Akses Ditolak! Email atau Password salah. (${sisa} percobaan lagi sebelum kunci sementara)`
            : 'Akses Ditolak! Email atau Password salah.'
        );
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    showConfirm("Anda yakin ingin keluar dari aplikasi? Seluruh cache lokal di browser ini akan dibersihkan demi keamanan.", async () => {
      await performSecureSignOut({ reason: 'manual' });
    });
  };

  const getInitialState = (key, defaultValue) => {
    if (typeof window === 'undefined') return defaultValue;
    try { const saved = window.localStorage.getItem(key); if (saved) return JSON.parse(saved); } catch (e) { }
    return defaultValue;
  };

  const normalizeOfficialSignatures = (sigs) => {
    if (!sigs || typeof sigs !== 'object') return sigs;
    const rawLeftName = String(sigs.leftName || '').trim();
    if (rawLeftName && /\bafriana\s+pulungan\b/i.test(rawLeftName) && rawLeftName !== 'Afriana Pulungan, S.Si., M.AP.') {
      return { ...sigs, leftName: 'Afriana Pulungan, S.Si., M.AP.' };
    }
    return sigs;
  };

  const [signatures, setSignatures] = useState(() => normalizeOfficialSignatures(getInitialState('tmr_v19_signatures', {
    leftRole: 'Kepala Seksi Pelayanan dan Informasi', leftName: 'Afriana Pulungan, S.Si., M.AP.', leftNip: '197304212007012021',
    rightRole: 'Bendahara Penerimaan', rightName: 'Evi Irmawati', rightNip: '198101082009042006', location: 'Jakarta'
  })));

  const [categories, setCategories] = useState(() => ensureStandardFacilityCategories(getInitialState('tmr_v19_categories', [
    { id: 'cat_1', name: 'Pemakaian Fasilitas TMR', type: 'utama', items: STANDARD_FACILITY_ITEMS },
    { id: 'cat_2', name: 'Retribusi Pedagang', type: 'utama', items: [{ id: 'item_2a', name: 'Retribusi pedagang Hari Biasa' }, { id: 'item_2b', name: 'Retribusi pedagang Hari Besar' }] },
    { id: 'cat_3', name: 'E-Ticketing New Gate', type: 'utama', items: [{ id: 'item_3a', name: 'Tiket Masuk Dewasa' }, { id: 'item_3b', name: 'Tiket Masuk Anak' }, { id: 'item_3c', name: 'Taman Satwa Anak' }, { id: 'item_3d', name: 'Pusat Primata Hari Biasa Dewasa' }, { id: 'item_3e', name: 'Pusat Primata Hari Biasa Anak' }, { id: 'item_3f', name: 'Pusat Primata Hari Besar Dewasa' }, { id: 'item_3g', name: 'Pusat Primata Hari Besar Anak' }, { id: 'item_3h', name: 'Kendaraan Motor' }, { id: 'item_3i', name: 'Kendaraan Gol 3 / Mobil' }, { id: 'item_3j', name: 'Kendaraan Gol 2' }, { id: 'item_3k', name: 'Kendaraan Gol 1' }, { id: 'item_3l', name: 'Kendaraan Sepeda' }, { id: 'item_3m', name: 'Rombongan' }] },
    { id: 'cat_4', name: 'Ticket Online', type: 'utama', items: [{ id: 'item_4a', name: 'Tiket Masuk Dewasa' }, { id: 'item_4b', name: 'Tiket Masuk Anak' }, { id: 'item_4c', name: 'Taman Satwa Anak' }, { id: 'item_4d', name: 'Pusat Primata Hari Biasa Dewasa' }, { id: 'item_4d2', name: 'Pusat Primata Hari Biasa Anak' }, { id: 'item_4e', name: 'Pusat Primata Hari Besar Dewasa' }, { id: 'item_4e2', name: 'Pusat Primata Hari Besar Anak' }, { id: 'item_4f', name: 'Kendaraan Motor' }, { id: 'item_4g', name: 'Kendaraan Gol 3 / Mobil' }, { id: 'item_4h', name: 'Kendaraan Gol 1' }, { id: 'item_4i', name: 'Kendaraan Gol 2' }, { id: 'item_4j', name: 'Motor' }, { id: 'item_4k', name: 'Sepeda' }] },
    { id: 'cat_5', name: 'Ticket Vending Machine (TVM)', type: 'utama', items: [{ id: 'item_5a', name: 'Tiket Masuk Dewasa' }, { id: 'item_5b', name: 'Tiket Masuk Anak' }, { id: 'item_5c', name: 'Taman Satwa Anak' }] },
    { id: 'cat_6', name: 'E-Ticketing Old Gate', type: 'utama', items: [{ id: 'item_6a', name: 'Tiket Masuk Dewasa' }, { id: 'item_6b', name: 'Tiket Masuk Anak' }, { id: 'item_6c', name: 'Taman Satwa Anak' }, { id: 'item_6d', name: 'Pusat Primata Hari Biasa Dewasa' }, { id: 'item_6e', name: 'Pusat Primata Hari Biasa Anak' }, { id: 'item_6f', name: 'Pusat Primata Hari Besar Dewasa' }, { id: 'item_6g', name: 'Pusat Primata Hari Besar Anak' }, { id: 'item_6h', name: 'Kendaraan Motor' }, { id: 'item_6i', name: 'Kendaraan Gol 3 / Mobil' }, { id: 'item_6j', name: 'Kendaraan Gol 2' }, { id: 'item_6k', name: 'Kendaraan Gol 1' }, { id: 'item_6l', name: 'Kendaraan Sepeda' }, { id: 'item_6m', name: 'Rombongan Dewasa' }, { id: 'item_6n', name: 'Rombongan Anak' }, { id: 'item_6_romb_prm_dws', name: 'Rombongan Dewasa Pusat Primata' }, { id: 'item_6_romb_prm_ank', name: 'Rombongan Anak Pusat Primata' }] }
  ])));

  const [targets, setTargets] = useState(() => getInitialState('tmr_v19_targets', {}));
  const [closedMonths, setClosedMonths] = useState(() => getInitialState('tmr_v19_closedMonths', {}));
  const [customHolidays, setCustomHolidays] = useState(() => {
    const init = getInitialState('tmr_v19_customHolidays', { added: {}, removed: {} });
    setCustomHolidaysConfig(init);
    return init;
  });
  const [allReports, setAllReports] = useState(() => {
    const rawRep = getInitialState('tmr_v19_allReports', {});
    const rawBank = getInitialState('tmr_v19_bankRows', []);
    const { cleanReports } = reconcileOrphanBankItems(rawRep, rawBank, closedMonths);
    return cleanReports;
  });
  const [apiIpAddress, setApiIpAddress] = useState(() => getInitialState('tmr_v19_api_ip', 'localhost'));
  const [activeMasterMenu, setActiveMasterMenu] = useState('menu');

  const [reportDate, setReportDate] = useState(getLocalYMD());
  const [activeType, setActiveType] = useState('utama');
  const [activeLainIndex, setActiveLainIndex] = useState(1);

  const [selectedCatToAdd, setSelectedCatToAdd] = useState('');
  const [selectedItemToAdd, setSelectedItemToAdd] = useState('');
  const [manualNominalToAdd, setManualNominalToAdd] = useState('');

  const [isAddingSusulan, setIsAddingSusulan] = useState(false);
  const [susulanValidDate, setSusulanValidDate] = useState('');
  const [lainItemDate, setLainItemDate] = useState('');
  const [lainItemNote, setLainItemNote] = useState('');
  const [rekonBankFocusRequest, setRekonBankFocusRequest] = useState(null);

  const pendingStorageTimersRef = useRef({});
  const pendingStorageValuesRef = useRef({});
  const lastWrittenStorageRef = useRef({});

  const HEAVY_IDB_KEYS = new Set(['tmr_v19_allReports', 'tmr_v19_bankRows']);

  const safeSetLocalStorage = (key, value) => {
    if (pendingStorageTimersRef.current[key]) {
      clearTimeout(pendingStorageTimersRef.current[key]);
      delete pendingStorageTimersRef.current[key];
      delete pendingStorageValuesRef.current[key];
    }
    if (lastWrittenStorageRef.current[key] === value) return;
    lastWrittenStorageRef.current[key] = value;

    // Untuk data besar lintas tahun (allReports & bankRows): simpan asinkron ke IndexedDB (kapasitas ratusan MB, anti-freeze)
    if (HEAVY_IDB_KEYS.has(key)) {
      idbSet(key, value).catch(() => {});
    }

    if (typeof window !== 'undefined') {
      try {
        const serialized = JSON.stringify(value);
        // Hindari memaksakan payload > 3.5 MB ke localStorage (batas keras browser 5 MB); IndexedDB sudah menampungnya penuh
        if (HEAVY_IDB_KEYS.has(key) && serialized.length > 3_500_000) {
          return;
        }
        window.localStorage.setItem(key, serialized);
      } catch (e) {
        if (!HEAVY_IDB_KEYS.has(key)) {
          console.warn(`Gagal menyimpan ${key} ke memori lokal. Aplikasi tetap berjalan.`);
        }
      }
    }
  };

  // Hidrasi cadangan lokal dari IndexedDB bila localStorage kosong (mis. saat data sudah > 3.5 MB)
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!stateRef.current.allReports || Object.keys(stateRef.current.allReports).length === 0) {
          const idbReports = await idbGet('tmr_v19_allReports');
          if (active && idbReports && typeof idbReports === 'object' && Object.keys(idbReports).length > 0) {
            if (Object.keys(stateRef.current.allReports || {}).length === 0) {
              setAllReports(idbReports);
            }
          }
        }
        if (!stateRef.current.bankRows || stateRef.current.bankRows.length === 0) {
          const idbRows = await idbGet('tmr_v19_bankRows');
          if (active && Array.isArray(idbRows) && idbRows.length > 0) {
            if ((stateRef.current.bankRows || []).length === 0) {
              setBankRows(ensureBankRowIds(idbRows));
            }
          }
        }
      } catch (e) {
        // ignore fallback error
      }
    })();
    return () => { active = false; };
  }, []);

  const scheduleLocalStorageWrite = (key, value, delayMs = 350) => {
    if (lastWrittenStorageRef.current[key] === value) return;
    pendingStorageValuesRef.current[key] = value;
    if (pendingStorageTimersRef.current[key]) {
      clearTimeout(pendingStorageTimersRef.current[key]);
    }
    pendingStorageTimersRef.current[key] = setTimeout(() => {
      const latestVal = pendingStorageValuesRef.current[key];
      delete pendingStorageTimersRef.current[key];
      delete pendingStorageValuesRef.current[key];
      if (latestVal !== undefined) {
        safeSetLocalStorage(key, latestVal);
      }
    }, delayMs);
  };

  const flushLocalStorageWrites = () => {
    const keys = Object.keys(pendingStorageValuesRef.current);
    keys.forEach((key) => {
      const val = pendingStorageValuesRef.current[key];
      if (pendingStorageTimersRef.current[key]) {
        clearTimeout(pendingStorageTimersRef.current[key]);
        delete pendingStorageTimersRef.current[key];
      }
      delete pendingStorageValuesRef.current[key];
      if (val !== undefined) {
        safeSetLocalStorage(key, val);
      }
    });
  };

  const isFirstMountStorageRef = useRef(true);
  useEffect(() => {
    if (isFirstMountStorageRef.current || !user) return;
    scheduleLocalStorageWrite('tmr_v19_signatures', signatures, 250);
  }, [signatures, user]);
  useEffect(() => {
    if (isFirstMountStorageRef.current || !user) return;
    scheduleLocalStorageWrite('tmr_v19_categories', categories, 250);
  }, [categories, user]);
  useEffect(() => {
    if (isFirstMountStorageRef.current || !user) return;
    scheduleLocalStorageWrite('tmr_v19_targets', targets, 250);
  }, [targets, user]);
  useEffect(() => {
    if (isFirstMountStorageRef.current || !user) return;
    scheduleLocalStorageWrite('tmr_v19_closedMonths', closedMonths, 250);
  }, [closedMonths, user]);
  useEffect(() => {
    setCustomHolidaysConfig(customHolidays);
    if (isFirstMountStorageRef.current || !user) return;
    scheduleLocalStorageWrite('tmr_v19_customHolidays', customHolidays, 250);
  }, [customHolidays, user]);
  useEffect(() => {
    if (isFirstMountStorageRef.current || !user) return;
    scheduleLocalStorageWrite('tmr_v19_allReports', allReports, 400);
  }, [allReports, user]);
  useEffect(() => {
    if (isFirstMountStorageRef.current || !user) return;
    scheduleLocalStorageWrite('tmr_v19_bankRows', bankRows, 400);
  }, [bankRows, user]);
  useEffect(() => {
    if (isFirstMountStorageRef.current) {
      isFirstMountStorageRef.current = false;
      return;
    }
    if (!user) return;
    scheduleLocalStorageWrite('tmr_v19_api_ip', apiIpAddress, 250);
  }, [apiIpAddress, user]);

  const CLIENT_ID = useRef('tmr_' + Math.random().toString(36).substring(2, 10)).current;
  const stateRef = useRef({
    allReports,
    bankRows,
    signatures,
    categories,
    targets,
    closedMonths,
    customHolidays
  });
  stateRef.current = {
    allReports,
    bankRows,
    signatures,
    categories,
    targets,
    closedMonths,
    customHolidays
  };

  const lastLocalUpdatedRef = useRef(getInitialState('tmr_v19_lastUpdated', ''));
  const lastLocalSaveTimeRef = useRef(0);
  const cloudSaveTimerRef = useRef(null);
  const isSavingRef = useRef(false);

  // ==============================================================
  // 🔴 ARSITEKTUR DATABASE TERPARTISI BULANAN (MONTHLY SHARDING & DELTA SYNC)
  // Memecah beban 900 KB menjadi dokumen bulanan ringan (15-30 KB), mempercepat
  // sinkronisasi dari 20-30 detik menjadi < 0.5 detik tanpa risiko kehilangan data.
  // Dokumen master 'tmr_rekapitulasi_pusat' tetap dirawat sebagai cadangan cold-storage.
  // ==============================================================
  const CENTRAL_DOC_ID = 'tmr_rekapitulasi_pusat';
  const getDocRef = () => { return doc(db, 'tmr_data', CENTRAL_DOC_ID); };
  const getBankDocRef = () => { return doc(db, 'tmr_data', CENTRAL_DOC_ID + '_bankRows'); };

  const getPartitionMonth = (dateStr, fallbackId = '') => {
    if (dateStr) {
      const ymd = parseYmd(dateStr);
      if (ymd && ymd.length >= 7) {
        return ymd.substring(0, 7);
      }
    }
    if (fallbackId && typeof fallbackId === 'string') {
      const match = fallbackId.match(/(\d{4})[-_](\d{2})/);
      if (match) return `${match[1]}-${match[2]}`;
    }
    return getLocalYMD().substring(0, 7);
  };

  const partitionBankRowsByMonth = (rows) => {
    const partitions = {};
    if (!Array.isArray(rows)) return partitions;
    rows.forEach(r => {
      if (!r) return;
      const m = getPartitionMonth(r.date, r.id);
      if (!partitions[m]) partitions[m] = [];
      partitions[m].push(r);
    });
    return partitions;
  };

  const partitionReportsByMonth = (reports) => {
    const partitions = {};
    if (!reports || typeof reports !== 'object') return partitions;
    Object.keys(reports).forEach(dateKey => {
      const dayData = reports[dateKey];
      if (!dayData) return;
      const m = getPartitionMonth(dateKey);
      if (!partitions[m]) partitions[m] = {};
      partitions[m][dateKey] = dayData;
    });
    return partitions;
  };

  const previousBankMonthsRef = useRef({});
  const previousReportMonthsRef = useRef({});
  const previousConfigRef = useRef('');
  const lastFullBackupTimeRef = useRef(0);
  const bankPartitionsCacheRef = useRef({});
  const reportPartitionsCacheRef = useRef({});
  const masterBackupTimerRef = useRef(null);
  const dirtyReportMonthsRef = useRef(getInitialState('tmr_v19_dirtyReportMonths', {}));

  const hasDayReportContent = (dayData) => {
    if (!dayData || typeof dayData !== 'object') return false;
    if (dayData.rekon3aSummary || dayData.rekonIwmSettlement || (Array.isArray(dayData.rekonIwmRombongan) && dayData.rekonIwmRombongan.length > 0) || (Array.isArray(dayData.rekonIwmPerlokasi) && dayData.rekonIwmPerlokasi.length > 0)) {
      return true;
    }
    return Object.keys(dayData).some(k => {
      const docData = dayData[k];
      if (!docData || typeof docData !== 'object') return false;
      if (Array.isArray(docData.activeItems) && docData.activeItems.length > 0) return true;
      if (docData.formData && Object.values(docData.formData).some(v => Number(v) > 0)) return true;
      return false;
    });
  };

  // Gabungkan laporan lokal yang tersimpan saat offline agar tidak pernah tertimpa data Cloud lama
  const mergeOfflineReportsWithCloud = (localReports = {}, cloudReports = {}) => {
    const merged = { ...(cloudReports || {}) };
    let hasUnsyncedLocal = false;
    const dirtyMonths = { ...(dirtyReportMonthsRef.current || {}) };

    Object.keys(localReports || {}).forEach(dateKey => {
      const localDay = localReports[dateKey];
      if (!hasDayReportContent(localDay)) return;

      const cloudDay = merged[dateKey];
      const monthKey = getPartitionMonth(dateKey);
      const isDirtyMonth = Boolean(dirtyMonths[monthKey]);

      if (!hasDayReportContent(cloudDay) || isDirtyMonth) {
        merged[dateKey] = {
          ...(cloudDay || {}),
          ...localDay
        };
        dirtyMonths[monthKey] = true;
        hasUnsyncedLocal = true;
      } else if (cloudDay && typeof cloudDay === 'object') {
        // Pertahankan metadata bot 3A / IWM lokal jika di Cloud belum ada
        let metaMerged = false;
        const nextDay = { ...cloudDay };
        if (localDay.rekon3aSummary && !nextDay.rekon3aSummary) {
          nextDay.rekon3aSummary = localDay.rekon3aSummary;
          metaMerged = true;
        }
        if (localDay.rekonIwmSettlement && !nextDay.rekonIwmSettlement) {
          nextDay.rekonIwmSettlement = localDay.rekonIwmSettlement;
          metaMerged = true;
        }
        if (Array.isArray(localDay.rekonIwmRombongan) && localDay.rekonIwmRombongan.length > 0 && !nextDay.rekonIwmRombongan) {
          nextDay.rekonIwmRombongan = localDay.rekonIwmRombongan;
          metaMerged = true;
        }
        if (Array.isArray(localDay.rekonIwmPerlokasi) && localDay.rekonIwmPerlokasi.length > 0 && !nextDay.rekonIwmPerlokasi) {
          nextDay.rekonIwmPerlokasi = localDay.rekonIwmPerlokasi;
          metaMerged = true;
        }
        if (metaMerged) {
          merged[dateKey] = nextDay;
          dirtyMonths[monthKey] = true;
          hasUnsyncedLocal = true;
        }
      }
    });

    if (hasUnsyncedLocal) {
      dirtyReportMonthsRef.current = dirtyMonths;
      safeSetLocalStorage('tmr_v19_dirtyReportMonths', dirtyMonths);
    }

    return { mergedReports: merged, hasUnsyncedLocal };
  };

  // Cadangan master cold-storage berjalan di latar belakang saat idle (60 detik)
  // Dilengkapi proteksi ukuran < 750 KB agar tidak pernah mentok batas keras 1 MB Firestore saat data multi-tahun.
  // Sumber kebenaran utama tetap partisi bulanan (tmr_report_months/{YYYY-MM} & tmr_bank_months/{YYYY-MM}).
  const scheduleMasterColdBackup = (delayMs = 60000) => {
    if (isFinanceViewerUser(user)) return;
    if (masterBackupTimerRef.current) clearTimeout(masterBackupTimerRef.current);
    masterBackupTimerRef.current = setTimeout(() => {
      if (!user || !db || isSavingRef.current || isFinanceViewerUser(user)) return;
      const allBankRows = Array.isArray(stateRef.current.bankRows) ? stateRef.current.bankRows : [];
      const payload = sanitizeForFirestore({
        signatures: stateRef.current.signatures,
        categories: stateRef.current.categories,
        targets: stateRef.current.targets,
        closedMonths: stateRef.current.closedMonths || {},
        customHolidays: stateRef.current.customHolidays || { added: {}, removed: {} },
        allReports: stateRef.current.allReports,
        bankRows: allBankRows,
        lastWriterId: CLIENT_ID,
        lastUpdated: new Date().toISOString()
      });
      try {
        const approxBytes = new Blob([JSON.stringify(payload)]).size;
        if (approxBytes > 750 * 1024) {
          // Data sudah besar (>750 KB): aman karena seluruh data sudah tersimpan di partisi bulanan Firestore
          return;
        }
      } catch (e) {
        // fallback lanjut
      }
      setDoc(getDocRef(), payload).catch(e => console.warn("Cold storage idle backup warning:", e.message));
    }, delayMs);
  };

  // ==============================================================
  // 🔴 METODE PENYIMPANAN TERPUSAT KE FIREBASE (CRUD REAL-TIME SINGLE SOURCE OF TRUTH)
  // ==============================================================
  const saveState = async (updates = {}, options = { immediate: false, showToastMessage: null }) => {
    // Akun Bagian Keuangan (Read-Only) dilarang menulis atau mengubah data apa pun
    if (isFinanceViewerUser(user)) return;
    const current = stateRef.current;
    const nextReports = updates.allReports !== undefined ? updates.allReports : current.allReports;
    const nextBankRows = updates.bankRows !== undefined ? updates.bankRows : current.bankRows;
    const nextSigs = updates.signatures !== undefined ? updates.signatures : current.signatures;
    const nextCats = updates.categories !== undefined ? updates.categories : current.categories;
    const nextTargets = updates.targets !== undefined ? updates.targets : current.targets;
    const nextClosedMonths = updates.closedMonths !== undefined ? updates.closedMonths : current.closedMonths;
    const nextCustomHolidays = updates.customHolidays !== undefined ? updates.customHolidays : (current.customHolidays || { added: {}, removed: {} });

    // 1. Sinkronkan stateRef secara instan (0ms)
    stateRef.current = {
      allReports: nextReports,
      bankRows: nextBankRows,
      signatures: nextSigs,
      categories: nextCats,
      targets: nextTargets,
      closedMonths: nextClosedMonths,
      customHolidays: nextCustomHolidays
    };

    // 2. Sinkronkan React state
    if (updates.allReports !== undefined) setAllReports(nextReports);
    if (updates.bankRows !== undefined) setBankRows(nextBankRows);
    if (updates.signatures !== undefined) setSignatures(nextSigs);
    if (updates.categories !== undefined) setCategories(nextCats);
    if (updates.targets !== undefined) setTargets(nextTargets);
    if (updates.closedMonths !== undefined) setClosedMonths(nextClosedMonths);
    if (updates.customHolidays !== undefined) {
      setCustomHolidaysConfig(nextCustomHolidays);
      setCustomHolidays(nextCustomHolidays);
    }

    const nowIso = new Date().toISOString();
    lastLocalUpdatedRef.current = nowIso;
    lastLocalSaveTimeRef.current = Date.now();

    // 3. Simpan ke LocalStorage (instan saat immediate:true; debounced saat mengetik agar UI tetap responsif)
    const writeStorage = options.immediate ? safeSetLocalStorage : scheduleLocalStorageWrite;
    if (updates.allReports !== undefined) {
      writeStorage('tmr_v19_allReports', nextReports);
      if (options.immediate) {
        const immediateRepPartitions = partitionReportsByMonth(nextReports);
        reportPartitionsCacheRef.current = immediateRepPartitions;
        const nextDirty = { ...(dirtyReportMonthsRef.current || {}) };
        Object.keys(immediateRepPartitions).forEach(m => {
          if (JSON.stringify(immediateRepPartitions[m]) !== previousReportMonthsRef.current[m]) {
            nextDirty[m] = true;
          }
        });
        dirtyReportMonthsRef.current = nextDirty;
        safeSetLocalStorage('tmr_v19_dirtyReportMonths', nextDirty);
      } else {
        const activeMonthKey = getPartitionMonth(reportDate);
        if (activeMonthKey) {
          const nextDirty = { ...(dirtyReportMonthsRef.current || {}), [activeMonthKey]: true };
          dirtyReportMonthsRef.current = nextDirty;
          scheduleLocalStorageWrite('tmr_v19_dirtyReportMonths', nextDirty, 400);
        }
      }
    }
    if (updates.bankRows !== undefined) {
      writeStorage('tmr_v19_bankRows', nextBankRows);
      if (options.immediate) {
        bankPartitionsCacheRef.current = partitionBankRowsByMonth(nextBankRows);
      }
    }
    if (updates.signatures !== undefined) writeStorage('tmr_v19_signatures', nextSigs);
    if (updates.categories !== undefined) writeStorage('tmr_v19_categories', nextCats);
    if (updates.targets !== undefined) writeStorage('tmr_v19_targets', nextTargets);
    if (updates.closedMonths !== undefined) writeStorage('tmr_v19_closedMonths', nextClosedMonths);
    if (updates.customHolidays !== undefined) writeStorage('tmr_v19_customHolidays', nextCustomHolidays);
    writeStorage('tmr_v19_lastUpdated', nowIso);

    if (options.showToastMessage) {
      showToast(options.showToastMessage);
    }

    if (!user || !db) return;

    // 4. Sinkronkan Delta Partisi Bulanan ke Firestore Cloud (Debounce 0.5 detik)
    const pushToFirestore = async () => {
      if (isSavingRef.current) {
        if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
        cloudSaveTimerRef.current = setTimeout(pushToFirestore, 250);
        return;
      }
      isSavingRef.current = true;
      setSyncStatus('syncing');
      try {
        const allBankRows = Array.isArray(stateRef.current.bankRows) ? stateRef.current.bankRows : [];
        const allRep = stateRef.current.allReports || {};

        const newBankPartitions = partitionBankRowsByMonth(allBankRows);
        const newReportPartitions = partitionReportsByMonth(allRep);

        const forceAll = Boolean(options.forceAllPartitions);

        // Deteksi bulan mutasi bank yang mengalami perubahan
        const changedBankMonths = forceAll
          ? Object.keys(newBankPartitions)
          : [];
        if (!forceAll) {
          const allBankMonthKeys = new Set([
            ...Object.keys(newBankPartitions),
            ...Object.keys(previousBankMonthsRef.current)
          ]);
          allBankMonthKeys.forEach(m => {
            const rows = newBankPartitions[m] || [];
            const hash = JSON.stringify(rows);
            if (hash !== previousBankMonthsRef.current[m]) {
              changedBankMonths.push(m);
            }
          });
        }

        // Deteksi bulan laporan STSU yang mengalami perubahan (termasuk yang tertunda saat offline)
        const changedReportMonths = forceAll
          ? Object.keys(newReportPartitions)
          : [];
        if (!forceAll) {
          const allReportMonthKeys = new Set([
            ...Object.keys(newReportPartitions),
            ...Object.keys(previousReportMonthsRef.current),
            ...Object.keys(dirtyReportMonthsRef.current || {})
          ]);
          allReportMonthKeys.forEach(m => {
            const rep = newReportPartitions[m] || {};
            const hash = JSON.stringify(rep);
            if (hash !== previousReportMonthsRef.current[m] || dirtyReportMonthsRef.current?.[m]) {
              changedReportMonths.push(m);
            }
          });
        }

        // Deteksi perubahan konfigurasi master (ttd, kategori, target, status tutup buku, kalender libur SKB)
        const currentConfig = {
          signatures: stateRef.current.signatures || {},
          categories: stateRef.current.categories || [],
          targets: stateRef.current.targets || {},
          closedMonths: stateRef.current.closedMonths || {},
          customHolidays: stateRef.current.customHolidays || { added: {}, removed: {} }
        };
        const configHash = JSON.stringify(currentConfig);
        const configChanged = forceAll || (configHash !== previousConfigRef.current);

        const writePromises = [];

        // Simpan hanya dokumen partisi bulan yang termodifikasi
        changedBankMonths.forEach(m => {
          const rows = newBankPartitions[m] || [];
          const ref = doc(db, 'tmr_bank_months', m);
          writePromises.push(
            setDoc(ref, sanitizeForFirestore({
              month: m,
              bankRows: rows,
              lastWriterId: CLIENT_ID,
              lastUpdated: nowIso
            }))
          );
        });

        changedReportMonths.forEach(m => {
          const rep = newReportPartitions[m] || {};
          const ref = doc(db, 'tmr_report_months', m);
          writePromises.push(
            setDoc(ref, sanitizeForFirestore({
              month: m,
              reports: rep,
              lastWriterId: CLIENT_ID,
              lastUpdated: nowIso
            }))
          );
        });

        if (configChanged) {
          const ref = doc(db, 'tmr_data', 'master_config');
          writePromises.push(
            setDoc(ref, sanitizeForFirestore({
              signatures: currentConfig.signatures,
              categories: currentConfig.categories,
              targets: currentConfig.targets,
              closedMonths: currentConfig.closedMonths,
              customHolidays: currentConfig.customHolidays,
              lastWriterId: CLIENT_ID,
              lastUpdated: nowIso
            }))
          );
        }

        // Tunggu penyelesaian partisi yang ringan (hanya ~15 KB, ~150 ms)
        if (writePromises.length > 0) {
          await Promise.all(writePromises);

          changedBankMonths.forEach(m => {
            previousBankMonthsRef.current[m] = JSON.stringify(newBankPartitions[m] || []);
          });
          const remainingDirty = { ...(dirtyReportMonthsRef.current || {}) };
          changedReportMonths.forEach(m => {
            previousReportMonthsRef.current[m] = JSON.stringify(newReportPartitions[m] || {});
            delete remainingDirty[m];
          });
          dirtyReportMonthsRef.current = remainingDirty;
          safeSetLocalStorage('tmr_v19_dirtyReportMonths', remainingDirty);
          if (configChanged) {
            previousConfigRef.current = configHash;
          }
        }

        // Update cache partisi lokal
        bankPartitionsCacheRef.current = newBankPartitions;
        reportPartitionsCacheRef.current = newReportPartitions;

        lastLocalSaveTimeRef.current = Date.now();
        lastLocalUpdatedRef.current = nowIso;
        setSyncStatus('synced');

        // Jadwalkan cadangan master hanya saat sistem idle (tidak membebani jalur real-time HP/PC)
        scheduleMasterColdBackup(60000);
      } catch (err) {
        console.error("Firestore partitioned push error:", err);
        setSyncStatus('offline');
        showToast("Data tersimpan aman di perangkat lokal (Offline). Akan disinkronkan saat koneksi pulih.");
      } finally {
        isSavingRef.current = false;
      }
    };

    if (cloudSaveTimerRef.current) {
      clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }

    if (options.immediate) {
      await pushToFirestore();
    } else {
      cloudSaveTimerRef.current = setTimeout(pushToFirestore, 500);
    }
  };

  const saveToFirebaseDirectly = (newReports, newBankRows, options = {}) => {
    return saveState({
      ...(newReports !== undefined ? { allReports: newReports } : {}),
      bankRows: newBankRows !== undefined ? newBankRows : stateRef.current.bankRows
    }, { immediate: true, ...options });
  };

  const handleForceSave = () => {
    scheduleMasterColdBackup(0);
    return saveState({}, { immediate: true, showToastMessage: 'Data berhasil disimpan dan disinkronkan ke Database Pusat!' });
  };

  const flushPendingSave = () => {
    flushLocalStorageWrites();
    if (cloudSaveTimerRef.current) {
      clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
      saveState({}, { immediate: true });
    }
  };

  // Pastikan data pending tersimpan saat halaman ditutup atau di-refresh
  useEffect(() => {
    const handleBeforeUnload = () => {
      flushPendingSave();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // ==============================================================
  // 🔴 FITUR TUTUP BUKU BULANAN (PERIOD LOCKING)
  // Menjaga data keuangan agar fix, sah, dan aman dari perubahan/salah ketik tidak sengaja
  // ==============================================================
  const isMonthClosed = useCallback((dateStr) => {
    if (!dateStr) return false;
    const m = getPartitionMonth(dateStr);
    return Boolean(closedMonths && closedMonths[m]);
  }, [closedMonths]);

  const handleToggleCloseMonth = async (monthKey, shouldClose, note = '', closedBy = '') => {
    const current = { ...(stateRef.current.closedMonths || {}) };
    if (shouldClose) {
      const nowStr = new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
      current[monthKey] = {
        closedAt: nowStr,
        closedBy: closedBy || (user?.email ? user.email.split('@')[0] : 'Bendahara Penerimaan'),
        note: note || 'Tutup buku bulanan resmi'
      };
    } else {
      delete current[monthKey];
    }
    await saveState({ closedMonths: current }, {
      immediate: true,
      showToastMessage: shouldClose
        ? `Periode ${monthKey} berhasil DITUTUP BUKU (Data Terkunci Aman)!`
        : `Kunci periode ${monthKey} berhasil DIBUKA untuk revisi.`
    });
  };

  // ==============================================================
  // 🔴 METODE PENCADANGAN & PEMULIHAN DATABASE OFFLINE (.JSON)
  // Menjamin 100% keamanan data jika terjadi bencana / migrasi database
  // ==============================================================
  const handleDownloadBackup = () => {
    try {
      const current = stateRef.current;
      const allRep = current.allReports || {};
      const allBank = current.bankRows || [];
      const cats = current.categories || [];
      const sigs = current.signatures || {};
      const tgts = current.targets || {};
      const closed = current.closedMonths || {};

      // Hitung ringkasan pendapatan & mutasi secara komprehensif
      let totalRevenue = 0;
      const reportDates = Object.keys(allRep).sort();
      reportDates.forEach(d => {
        const dayData = allRep[d];
        if (dayData && typeof dayData === 'object') {
          Object.values(dayData).forEach(doc => {
            if (doc && doc.formData && typeof doc.formData === 'object') {
              Object.values(doc.formData).forEach(val => {
                const n = Number(val);
                if (!isNaN(n) && n > 0) totalRevenue += n;
              });
            }
          });
        }
      });

      let totalBankCredit = 0;
      allBank.forEach(r => {
        const amt = Number(r.amount || 0);
        if (!isNaN(amt) && amt > 0) totalBankCredit += amt;
      });

      const bankPartitions = partitionBankRowsByMonth(allBank);
      const repPartitions = partitionReportsByMonth(allRep);
      const allMonths = Array.from(new Set([
        ...Object.keys(bankPartitions),
        ...Object.keys(repPartitions),
        ...Object.keys(closed)
      ])).filter(Boolean).sort().reverse();

      const earliestDate = reportDates.length > 0 ? reportDates[0] : null;
      const latestDate = reportDates.length > 0 ? reportDates[reportDates.length - 1] : null;

      const now = new Date();
      const exportIso = now.toISOString();
      const exportLocalStr = now.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      }) + ' WIB';

      let apiDataCache = null;
      try {
        const rawApiCache = typeof window !== 'undefined' ? window.localStorage.getItem('tmr_apiData') : null;
        if (rawApiCache) {
          const parsedApi = JSON.parse(rawApiCache);
          if (Array.isArray(parsedApi) && parsedApi.length > 0) {
            apiDataCache = parsedApi;
          }
        }
      } catch (e) {
        apiDataCache = null;
      }

      const plhCount = Array.isArray(sigs?.plhSchedules) ? sigs.plhSchedules.length : 0;
      const realisasiTargetYears = Object.keys(tgts?._realisasiByYear || {});
      const lockedTargetYears = Object.keys(tgts?._realisasiLockByYear || {}).filter(
        (yr) => tgts?._realisasiLockByYear?.[yr]?.locked
      );

      const coreDataPayload = {
        allReports: allRep,
        bankRows: allBank,
        signatures: sigs,
        categories: cats,
        targets: tgts,
        closedMonths: closed,
        customHolidays: stateRef.current.customHolidays || { added: {}, removed: {} },
        apiIpAddress: apiIpAddress || 'localhost',
        rekonOfficerName: rekonOfficerName || '',
        ...(apiDataCache ? { apiDataCache } : {})
      };

      const integrityChecksum = computeBackupChecksum(coreDataPayload);

      const backupData = {
        app: "Sistem Rekap STSU - TMR Ragunan",
        version: "tmr_v20_complete",
        compatibleWith: ["tmr_v19", "tmr_v20_complete"],
        exportedAt: exportIso,
        exportedAtLocal: exportLocalStr,
        integrityChecksum,
        metadata: {
          totalReports: reportDates.length,
          totalBankRows: allBank.length,
          totalCategories: cats.length,
          hasSignatures: Boolean(sigs && sigs.leftName && sigs.rightName),
          plhSchedulesCount: plhCount,
          realisasiTargetYears,
          lockedTargetYears,
          closedMonthsCount: Object.keys(closed).length,
          closedMonthsList: Object.keys(closed),
          totalRevenue: totalRevenue,
          totalBankCredit: totalBankCredit,
          dateRange: { earliest: earliestDate, latest: latestDate },
          months: allMonths,
          apiIpAddress: apiIpAddress || 'localhost',
          apiDataCacheCount: Array.isArray(apiDataCache) ? apiDataCache.length : 0
        },
        data: coreDataPayload
      };

      const jsonStr = JSON.stringify(backupData, null, 2);
      const blob = new Blob([jsonStr], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const datePart = (getLocalYMD ? getLocalYMD() : exportIso.split("T")[0]);
      const timePart = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
      a.href = url;
      a.download = `backup_tmr_ragunan_${datePart}_${timePart}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const backupInfo = {
        date: exportIso,
        dateFormatted: exportLocalStr,
        fileName: `backup_tmr_ragunan_${datePart}_${timePart}.json`,
        reportsCount: reportDates.length,
        bankCount: allBank.length,
        totalRevenue: totalRevenue
      };
      safeSetLocalStorage('tmr_v19_lastBackupInfo', backupInfo);

      showToast("Berhasil mengunduh file cadangan database (.json)!");
    } catch (err) {
      console.error("Download backup error:", err);
      alert("Gagal mengunduh cadangan: " + err.message);
    }
  };

  const handleRestoreBackup = (file) => {
    if (!file) return;
    const maxBytes = 25 * 1024 * 1024; // Maks 25 MB
    if (!String(file.name || '').toLowerCase().endsWith('.json')) {
      alert('Format file ditolak demi keamanan. Hanya file cadangan .json yang diperbolehkan.');
      return;
    }
    if (file.size > maxBytes) {
      alert('Ukuran file cadangan terlalu besar (maksimal 25 MB).');
      return;
    }
    const reader = new FileReader();
    reader.onload = async (e) => {
      try {
        const parsed = stripDangerousKeys(JSON.parse(e.target.result));
        const payload = parsed?.data || parsed;

        if (!payload || typeof payload !== 'object' || (!payload.allReports && !payload.bankRows && !payload.categories)) {
          throw new Error("Format file JSON tidak sesuai dengan standar cadangan TMR Ragunan.");
        }
        if (payload.allReports && (typeof payload.allReports !== 'object' || Array.isArray(payload.allReports))) {
          throw new Error("Struktur allReports pada file cadangan tidak valid.");
        }
        if (payload.bankRows && !Array.isArray(payload.bankRows)) {
          throw new Error("Struktur bankRows pada file cadangan tidak valid.");
        }

        // Verifikasi checksum integritas bila tersedia pada file backup v20+
        let checksumStatusText = 'File cadangan standar (v19)';
        if (parsed?.integrityChecksum && parsed?.data) {
          const actualSum = computeBackupChecksum(parsed.data);
          if (actualSum !== parsed.integrityChecksum) {
            throw new Error(
              'Verifikasi integritas (checksum) GAGAL! File cadangan kemungkinan rusak, terpotong, atau telah dimodifikasi secara tidak sah. Pemulihan dibatalkan demi keamanan data.'
            );
          }
          checksumStatusText = `Valid & Utuh (${actualSum})`;
        }

        const rawReports = payload.allReports || {};
        const rawBankRows = ensureBankRowIds(payload.bankRows || []);

        // Rekonsiliasi orphan dan pastikan konsistensi alokasi mutasi bank
        const { cleanReports, cleanRows } = reconcileOrphanBankItems(rawReports, rawBankRows, payload.closedMonths || {});
        const safeReports = cleanReports;
        const safeBankRows = cleanRows || rawBankRows;

        const repCount = Object.keys(safeReports).length;
        const rowCount = safeBankRows.length;
        const catCount = (payload.categories || []).length;
        const plhCount = Array.isArray(payload.signatures?.plhSchedules) ? payload.signatures.plhSchedules.length : 0;
        const targetYears = Object.keys(payload.targets?._realisasiByYear || {});
        const lockedTargetYears = Object.keys(payload.targets?._realisasiLockByYear || {}).filter(
          (yr) => payload.targets?._realisasiLockByYear?.[yr]?.locked
        );
        const exportDate = parsed.exportedAtLocal || (parsed.exportedAt ? new Date(parsed.exportedAt).toLocaleString('id-ID') : 'Tidak diketahui');
        const metaRevenue = parsed.metadata?.totalRevenue;

        let revenueSummary = '';
        if (metaRevenue) {
          revenueSummary = `\n• Total Pendapatan STSU: Rp ${Number(metaRevenue).toLocaleString('id-ID')}`;
        }

        const confirmMsg = `Pulihkan database dari file cadangan ini?\n\n` +
          `• File: ${file.name} (${(file.size / 1024).toFixed(1)} KB)\n` +
          `• Integritas File: ${checksumStatusText}\n` +
          `• Tanggal Cadangan: ${exportDate}\n` +
          `• Laporan STSU: ${repCount} hari${revenueSummary}\n` +
          `• Mutasi Bank: ${rowCount} baris transaksi\n` +
          `• Master Kategori: ${catCount} pos | Jadwal Plh.: ${plhCount} jadwal\n` +
          `• Target APBD/APBD-P: ${targetYears.length > 0 ? targetYears.join(', ') : 'Default'}${lockedTargetYears.length > 0 ? ` (Terkunci: ${lockedTargetYears.join(', ')})` : ''}\n` +
          `• Status Tutup Buku: ${Object.keys(payload.closedMonths || {}).length} bulan terkunci\n\n` +
          `PERINGATAN: Seluruh data di Cloud saat ini akan diselaraskan dan diperbarui secara menyeluruh dengan isi file cadangan ini.`;

        if (window.confirm(confirmMsg)) {
          showToast("Sedang memulihkan database ke Cloud...");

          if (payload.apiIpAddress) {
            setApiIpAddress(payload.apiIpAddress);
            safeSetLocalStorage('tmr_v19_api_ip', payload.apiIpAddress);
          }
          if (payload.rekonOfficerName) {
            setRekonOfficerName(payload.rekonOfficerName);
          }
          if (Array.isArray(payload.apiDataCache) && payload.apiDataCache.length > 0) {
            try {
              window.localStorage.setItem('tmr_apiData', JSON.stringify(payload.apiDataCache));
            } catch (errCache) {
              // ignore storage quota error
            }
          }

          // Reset delta hash agar semua partisi dipaksa tulis ulang ke Firestore
          previousBankMonthsRef.current = {};
          previousReportMonthsRef.current = {};
          previousConfigRef.current = '';

          await saveState({
            allReports: safeReports,
            bankRows: safeBankRows,
            signatures: normalizeOfficialSignatures(payload.signatures || stateRef.current.signatures),
            categories: payload.categories || stateRef.current.categories,
            targets: payload.targets || stateRef.current.targets,
            closedMonths: payload.closedMonths || {},
            customHolidays: payload.customHolidays || stateRef.current.customHolidays || { added: {}, removed: {} }
          }, {
            immediate: true,
            forceAllPartitions: true,
            showToastMessage: "Database berhasil dipulihkan 100% dari file cadangan!"
          });

          // Segera update cold storage master
          scheduleMasterColdBackup(0);

          const restoreInfo = {
            date: new Date().toISOString(),
            dateFormatted: new Date().toLocaleDateString('id-ID', {
              day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
            }) + ' WIB',
            fileName: file.name,
            reportsCount: repCount,
            bankCount: rowCount
          };
          safeSetLocalStorage('tmr_v19_lastRestoreInfo', restoreInfo);
        }
      } catch (err) {
        console.error("Restore error:", err);
        alert("Gagal memulihkan database: " + err.message);
      }
    };
    reader.readAsText(file);
  };


  // ==============================================================
  // 🔴 INISIALISASI & LISTENER REAL-TIME PARTISI BULANAN (MULTI-PC INSTANT SYNC)
  // Data server adalah otoritas tertinggi - Menggunakan partisi koleksi bulanan
  // ==============================================================
  useEffect(() => {
    if (!user || !db) return;
    setSyncStatus('syncing');

    let unsubBankCollection = null;
    let unsubReportsCollection = null;
    let unsubConfigDoc = null;

    const initData = async () => {
      try {
        // 1. Ambil seluruh partisi bulanan yang ada di Cloud
        const [bankSnap, repSnap, configSnap] = await Promise.all([
          getDocs(collection(db, 'tmr_bank_months')),
          getDocs(collection(db, 'tmr_report_months')),
          getDoc(doc(db, 'tmr_data', 'master_config'))
        ]);

        let loadedBankRows = [];
        let loadedReports = {};
        let loadedSigs = {};
        let loadedCats = [];
        let loadedTargets = {};
        let loadedClosedMonths = {};
        let loadedCustomHolidays = { added: {}, removed: {} };

        const hasBankShards = !bankSnap.empty;
        const hasReportShards = !repSnap.empty;

        if (hasBankShards) {
          bankSnap.forEach(d => {
            const bd = d.data();
            if (Array.isArray(bd.bankRows)) {
              loadedBankRows.push(...bd.bankRows);
            }
          });
        }

        if (hasReportShards) {
          repSnap.forEach(d => {
            const rd = d.data();
            if (rd.reports && typeof rd.reports === 'object') {
              Object.assign(loadedReports, rd.reports);
            }
          });
        }

        if (configSnap.exists()) {
          const cd = configSnap.data();
          loadedSigs = cd.signatures || {};
          loadedCats = cd.categories || [];
          loadedTargets = cd.targets || {};
          loadedClosedMonths = cd.closedMonths || {};
          loadedCustomHolidays = cd.customHolidays || { added: {}, removed: {} };
        }

        // 2. Proteksi Zero Data Loss: Jika partisi belum ada atau masih kosong, migrasikan dari 'tmr_rekapitulasi_pusat'
        if (!hasBankShards || !hasReportShards || Object.keys(loadedReports).length === 0) {
          console.log("Checking legacy central doc for initial migration / seeding...");
          try {
            const masterSnap = await getDoc(getDocRef());
            if (masterSnap.exists()) {
              const md = masterSnap.data();
              if (Object.keys(loadedReports).length === 0 && md.allReports) {
                loadedReports = md.allReports;
              }
              if (loadedBankRows.length === 0 && Array.isArray(md.bankRows)) {
                loadedBankRows = md.bankRows;
              }
              if (Object.keys(loadedSigs).length === 0 && md.signatures) {
                loadedSigs = md.signatures;
              }
              if (loadedCats.length === 0 && md.categories) {
                loadedCats = md.categories;
              }
              if (Object.keys(loadedTargets).length === 0 && md.targets) {
                loadedTargets = md.targets;
              }
            }
          } catch (e) {
            console.warn("Legacy master read warning:", e);
          }
        }

        // 3. Cadangan dokumen legacy per user jika masih kosong
        if (Object.keys(loadedReports).length === 0 && user?.uid) {
          try {
            const legacySnap = await getDoc(doc(db, 'tmr_data', user.uid));
            if (legacySnap.exists()) {
              const ld = legacySnap.data();
              if (ld.allReports) loadedReports = ld.allReports;
              if (ld.bankRows) loadedBankRows = ld.bankRows;
              if (ld.signatures) loadedSigs = ld.signatures;
              if (ld.categories) loadedCats = ld.categories;
              if (ld.targets) loadedTargets = ld.targets;
            }
          } catch (e) { }
        }

        if (Object.keys(loadedReports).length === 0) {
          try {
            const demoSnap = await getDoc(doc(db, 'tmr_data', 'demo_rekapitulasi_laporan'));
            if (demoSnap.exists()) {
              const dd = demoSnap.data();
              if (dd.allReports) loadedReports = dd.allReports;
              if (dd.bankRows) loadedBankRows = dd.bankRows;
              if (dd.signatures) loadedSigs = dd.signatures;
              if (dd.categories) loadedCats = dd.categories;
              if (dd.targets) loadedTargets = dd.targets;
            }
          } catch (e) { }
        }

        // 4. Fallback & Merge data lokal yang tersimpan saat offline agar tidak pernah hilang
        if (Object.keys(loadedReports).length === 0) {
          loadedReports = stateRef.current.allReports || {};
        } else {
          const { mergedReports } = mergeOfflineReportsWithCloud(stateRef.current.allReports || {}, loadedReports);
          loadedReports = mergedReports;
        }
        if (loadedBankRows.length === 0) {
          loadedBankRows = stateRef.current.bankRows || [];
        }
        if (Object.keys(loadedSigs).length === 0) {
          loadedSigs = stateRef.current.signatures || {};
        }
        loadedSigs = normalizeOfficialSignatures(loadedSigs);
        loadedCats = ensureStandardFacilityCategories(loadedCats.length > 0 ? loadedCats : (stateRef.current.categories || []));
        if (Object.keys(loadedTargets).length === 0) {
          loadedTargets = stateRef.current.targets || {};
        }

        loadedBankRows = ensureBankRowIds(loadedBankRows);

        const rawBankPartitionsBeforeHeal = partitionBankRowsByMonth(loadedBankRows);
        const rawRepPartitionsBeforeHeal = partitionReportsByMonth(loadedReports);

        // Rekonsiliasi orphan item & auto-heal alokasi mutasi
        const { cleanReports: reconciledReports, cleanRows: reconciledRows, modified: wasReconciled } = reconcileOrphanBankItems(loadedReports, loadedBankRows, loadedClosedMonths);
        if (wasReconciled) {
          loadedReports = reconciledReports;
          loadedBankRows = reconciledRows || loadedBankRows;
        }

        // Terapkan ke stateRef & React state
        setCustomHolidaysConfig(loadedCustomHolidays);
        stateRef.current = {
          allReports: loadedReports,
          bankRows: loadedBankRows,
          signatures: loadedSigs,
          categories: loadedCats,
          targets: loadedTargets,
          closedMonths: loadedClosedMonths,
          customHolidays: loadedCustomHolidays
        };

        safeSetLocalStorage('tmr_v19_allReports', loadedReports);
        safeSetLocalStorage('tmr_v19_bankRows', loadedBankRows);
        safeSetLocalStorage('tmr_v19_signatures', loadedSigs);
        safeSetLocalStorage('tmr_v19_categories', loadedCats);
        safeSetLocalStorage('tmr_v19_targets', loadedTargets);
        safeSetLocalStorage('tmr_v19_closedMonths', loadedClosedMonths);
        safeSetLocalStorage('tmr_v19_customHolidays', loadedCustomHolidays);

        setSignatures(loadedSigs);
        setCategories(loadedCats);
        setTargets(loadedTargets);
        setClosedMonths(loadedClosedMonths);
        setCustomHolidays(loadedCustomHolidays);
        setAllReports(loadedReports);
        setBankRows(loadedBankRows);

        // Seed hash pembanding delta
        const bankPartitions = partitionBankRowsByMonth(loadedBankRows);
        const repPartitions = partitionReportsByMonth(loadedReports);

        bankPartitionsCacheRef.current = bankPartitions;
        reportPartitionsCacheRef.current = repPartitions;

        previousBankMonthsRef.current = {};
        Object.keys(bankPartitions).forEach(m => {
          previousBankMonthsRef.current[m] = JSON.stringify(bankPartitions[m]);
        });
        previousReportMonthsRef.current = {};
        Object.keys(repPartitions).forEach(m => {
          previousReportMonthsRef.current[m] = JSON.stringify(repPartitions[m]);
        });
        previousConfigRef.current = JSON.stringify({
          signatures: loadedSigs,
          categories: loadedCats,
          targets: loadedTargets,
          closedMonths: loadedClosedMonths,
          customHolidays: loadedCustomHolidays
        });

        // 5. AUTO-MIGRATION: Jika partisi bulanan di Firestore belum ada, simpan partisi awal sekarang (Hanya untuk Admin)
        if (!isFinanceViewerUser(user) && (!hasBankShards || !hasReportShards)) {
          console.log("Seeding initial monthly shards to Firestore...");
          const seedPromises = [];
          const nowIso = new Date().toISOString();

          Object.keys(bankPartitions).forEach(m => {
            seedPromises.push(
              setDoc(doc(db, 'tmr_bank_months', m), sanitizeForFirestore({
                month: m,
                bankRows: bankPartitions[m],
                lastWriterId: CLIENT_ID,
                lastUpdated: nowIso
              }))
            );
          });

          Object.keys(repPartitions).forEach(m => {
            seedPromises.push(
              setDoc(doc(db, 'tmr_report_months', m), sanitizeForFirestore({
                month: m,
                reports: repPartitions[m],
                lastWriterId: CLIENT_ID,
                lastUpdated: nowIso
              }))
            );
          });

          seedPromises.push(
            setDoc(doc(db, 'tmr_data', 'master_config'), sanitizeForFirestore({
              signatures: loadedSigs,
              categories: loadedCats,
              targets: loadedTargets,
              closedMonths: loadedClosedMonths,
              customHolidays: loadedCustomHolidays,
              lastWriterId: CLIENT_ID,
              lastUpdated: nowIso
            }))
          );

          await Promise.all(seedPromises);
          dirtyReportMonthsRef.current = {};
          safeSetLocalStorage('tmr_v19_dirtyReportMonths', {});
          console.log(`Auto-migration complete! Sharded ${Object.keys(bankPartitions).length} bank months and ${Object.keys(repPartitions).length} report months.`);
        } else if (!isFinanceViewerUser(user) && (wasReconciled || Object.keys(dirtyReportMonthsRef.current || {}).length > 0)) {
          // Simpan partisi yang baru saja dipulihkan oleh auto-heal atau dari antrean offline ke Firestore
          const healPromises = [];
          const nowIso = new Date().toISOString();
          const syncedDirty = { ...(dirtyReportMonthsRef.current || {}) };
          Object.keys(repPartitions).forEach(m => {
            if (
              syncedDirty[m] ||
              JSON.stringify(repPartitions[m]) !== JSON.stringify(rawRepPartitionsBeforeHeal[m] || {})
            ) {
              healPromises.push(
                setDoc(doc(db, 'tmr_report_months', m), sanitizeForFirestore({
                  month: m,
                  reports: repPartitions[m],
                  lastWriterId: CLIENT_ID,
                  lastUpdated: nowIso
                })).then(() => {
                  delete syncedDirty[m];
                })
              );
            }
          });
          Object.keys(bankPartitions).forEach(m => {
            if (JSON.stringify(bankPartitions[m]) !== JSON.stringify(rawBankPartitionsBeforeHeal[m] || [])) {
              healPromises.push(
                setDoc(doc(db, 'tmr_bank_months', m), sanitizeForFirestore({
                  month: m,
                  bankRows: bankPartitions[m],
                  lastWriterId: CLIENT_ID,
                  lastUpdated: nowIso
                }))
              );
            }
          });
          if (healPromises.length > 0) {
            Promise.all(healPromises)
              .then(() => {
                dirtyReportMonthsRef.current = syncedDirty;
                safeSetLocalStorage('tmr_v19_dirtyReportMonths', syncedDirty);
              })
              .catch(e => console.warn("Auto-heal / offline sync warning:", e));
          }
        }

        setDbReady(true);
        setSyncStatus('synced');

        // 6. Pasang listener real-time mutasi bank
        unsubBankCollection = onSnapshot(collection(db, 'tmr_bank_months'), (snapshot) => {
          if (snapshot.metadata?.hasPendingWrites) return;
          let hasExternalChange = false;

          snapshot.docChanges().forEach(change => {
            const data = change.doc.data();
            if (data.lastWriterId === CLIENT_ID) return;

            const monthKey = change.doc.id;
            if (change.type === 'removed') {
              delete bankPartitionsCacheRef.current[monthKey];
              hasExternalChange = true;
            } else if (change.type === 'added' || change.type === 'modified') {
              bankPartitionsCacheRef.current[monthKey] = data.bankRows || [];
              hasExternalChange = true;
            }
          });

          if (hasExternalChange) {
            const mergedRows = [];
            Object.keys(bankPartitionsCacheRef.current).sort().forEach(m => {
              mergedRows.push(...(bankPartitionsCacheRef.current[m] || []));
            });
            const safeRows = ensureBankRowIds(mergedRows);
            stateRef.current.bankRows = safeRows;
            setBankRows(safeRows);
            safeSetLocalStorage('tmr_v19_bankRows', safeRows);
            snapshot.docChanges().forEach(change => {
              previousBankMonthsRef.current[change.doc.id] = JSON.stringify(change.doc.data().bankRows || []);
            });
            setSyncStatus('synced');
          }
        }, (error) => {
          console.error("Bank snapshot listener error:", error);
        });

        // 7. Pasang listener real-time laporan STSU
        unsubReportsCollection = onSnapshot(collection(db, 'tmr_report_months'), (snapshot) => {
          if (snapshot.metadata?.hasPendingWrites) return;
          let hasExternalChange = false;

          snapshot.docChanges().forEach(change => {
            const data = change.doc.data();
            if (data.lastWriterId === CLIENT_ID) return;

            const monthKey = change.doc.id;
            if (change.type === 'removed') {
              if (!dirtyReportMonthsRef.current?.[monthKey]) {
                delete reportPartitionsCacheRef.current[monthKey];
                hasExternalChange = true;
              }
            } else if (change.type === 'added' || change.type === 'modified') {
              const incomingReports = data.reports || {};
              if (dirtyReportMonthsRef.current?.[monthKey]) {
                // Jangan timpa laporan lokal di bulan ini yang sedang menunggu sinkronisasi offline
                const localMonthReports = reportPartitionsCacheRef.current[monthKey] || {};
                const { mergedReports: safeMonth } = mergeOfflineReportsWithCloud(localMonthReports, incomingReports);
                reportPartitionsCacheRef.current[monthKey] = safeMonth;
              } else {
                reportPartitionsCacheRef.current[monthKey] = incomingReports;
              }
              hasExternalChange = true;
            }
          });

          if (hasExternalChange) {
            const mergedReports = {};
            Object.keys(reportPartitionsCacheRef.current).sort().forEach(m => {
              Object.assign(mergedReports, reportPartitionsCacheRef.current[m] || {});
            });
            stateRef.current.allReports = mergedReports;
            setAllReports(mergedReports);
            safeSetLocalStorage('tmr_v19_allReports', mergedReports);
            snapshot.docChanges().forEach(change => {
              const mKey = change.doc.id;
              if (!dirtyReportMonthsRef.current?.[mKey]) {
                previousReportMonthsRef.current[mKey] = JSON.stringify(change.doc.data().reports || {});
              }
            });
            setSyncStatus('synced');
          }
        }, (error) => {
          console.error("Reports snapshot listener error:", error);
        });

        // 8. Pasang listener real-time konfigurasi master
        unsubConfigDoc = onSnapshot(doc(db, 'tmr_data', 'master_config'), (snap) => {
          if (snap.metadata?.hasPendingWrites || !snap.exists()) return;
          const data = snap.data();
          if (data.lastWriterId === CLIENT_ID) return;

          if (data.signatures) {
            const normalizedSigs = normalizeOfficialSignatures(data.signatures);
            stateRef.current.signatures = normalizedSigs;
            setSignatures(normalizedSigs);
            safeSetLocalStorage('tmr_v19_signatures', normalizedSigs);
          }
          if (data.categories) {
            const enrichedCats = ensureStandardFacilityCategories(data.categories);
            stateRef.current.categories = enrichedCats;
            setCategories(enrichedCats);
            safeSetLocalStorage('tmr_v19_categories', enrichedCats);
          }
          if (data.targets) {
            stateRef.current.targets = data.targets;
            setTargets(data.targets);
            safeSetLocalStorage('tmr_v19_targets', data.targets);
          }
          if (data.closedMonths !== undefined) {
            stateRef.current.closedMonths = data.closedMonths;
            setClosedMonths(data.closedMonths);
            safeSetLocalStorage('tmr_v19_closedMonths', data.closedMonths);
          }
          if (data.customHolidays !== undefined) {
            setCustomHolidaysConfig(data.customHolidays);
            stateRef.current.customHolidays = data.customHolidays;
            setCustomHolidays(data.customHolidays);
            safeSetLocalStorage('tmr_v19_customHolidays', data.customHolidays);
          }
          previousConfigRef.current = JSON.stringify({
            signatures: stateRef.current.signatures,
            categories: data.categories || stateRef.current.categories,
            targets: data.targets || stateRef.current.targets,
            closedMonths: data.closedMonths || stateRef.current.closedMonths || {},
            customHolidays: data.customHolidays || stateRef.current.customHolidays || { added: {}, removed: {} }
          });
          setSyncStatus('synced');
        }, (error) => {
          console.error("Config snapshot listener error:", error);
        });

      } catch (err) {
        console.error("Initialization error:", err);
        setDbReady(true);
        setSyncStatus('offline');
      }
    };

    initData();

    return () => {
      if (unsubBankCollection) unsubBankCollection();
      if (unsubReportsCollection) unsubReportsCollection();
      if (unsubConfigDoc) unsubConfigDoc();
    };
  }, [user]);

  // ==============================================================
  // 🔴 AMBIL DATA TERBARU DARI SERVER PUSAT (MANUAL PULL)
  // Menjamin 100% data di layar sama persis dengan yang ada di Firestore Cloud
  // ==============================================================
  const pullLatestFromCloud = async (showNotification = false) => {
    if (!user || !db) return;
    setSyncStatus('syncing');
    try {
      const [bankSnap, repSnap, configSnap] = await Promise.all([
        getDocs(collection(db, 'tmr_bank_months')),
        getDocs(collection(db, 'tmr_report_months')),
        getDoc(doc(db, 'tmr_data', 'master_config'))
      ]);

      let loadedBankRows = [];
      let loadedReports = {};
      let loadedSigs = {};
      let loadedCats = [];
      let loadedTargets = {};
      let loadedClosedMonths = {};
      let loadedCustomHolidays = { added: {}, removed: {} };

      bankSnap.forEach(d => {
        const bd = d.data();
        if (Array.isArray(bd.bankRows)) loadedBankRows.push(...bd.bankRows);
      });

      repSnap.forEach(d => {
        const rd = d.data();
        if (rd.reports && typeof rd.reports === 'object') Object.assign(loadedReports, rd.reports);
      });

      if (configSnap.exists()) {
        const cd = configSnap.data();
        loadedSigs = cd.signatures || {};
        loadedCats = ensureStandardFacilityCategories(cd.categories || []);
        loadedTargets = cd.targets || {};
        loadedClosedMonths = cd.closedMonths || {};
        loadedCustomHolidays = cd.customHolidays || { added: {}, removed: {} };
      }

      // Fallback master legacy jika koleksi partisi kosong
      if (loadedBankRows.length === 0 && Object.keys(loadedReports).length === 0) {
        const docSnap = await getDoc(getDocRef());
        if (docSnap.exists()) {
          const data = docSnap.data();
          loadedSigs = data.signatures || {};
          loadedCats = ensureStandardFacilityCategories(data.categories || []);
          loadedTargets = data.targets || {};
          loadedReports = data.allReports || {};
          loadedBankRows = ensureBankRowIds(data.bankRows || []);
          loadedClosedMonths = data.closedMonths || {};
        }
      }

      // Gabungkan laporan lokal yang tersimpan saat offline agar tidak terhapus saat pull Cloud
      const { mergedReports: mergedWithOffline, hasUnsyncedLocal } = mergeOfflineReportsWithCloud(
        stateRef.current.allReports || {},
        loadedReports
      );
      loadedReports = mergedWithOffline;

      loadedSigs = normalizeOfficialSignatures(loadedSigs);
      loadedBankRows = ensureBankRowIds(loadedBankRows);
      const rawBankPartitionsBeforeHeal = partitionBankRowsByMonth(loadedBankRows);
      const rawRepPartitionsBeforeHeal = partitionReportsByMonth(loadedReports);
      const { cleanReports: cloudClean, cleanRows: cloudRows, modified: cloudMod } = reconcileOrphanBankItems(loadedReports, loadedBankRows, loadedClosedMonths);
      if (cloudMod) {
        loadedReports = cloudClean;
        loadedBankRows = cloudRows || loadedBankRows;
      }

      setCustomHolidaysConfig(loadedCustomHolidays);
      safeSetLocalStorage('tmr_v19_allReports', loadedReports);
      safeSetLocalStorage('tmr_v19_bankRows', loadedBankRows);
      safeSetLocalStorage('tmr_v19_signatures', loadedSigs);
      safeSetLocalStorage('tmr_v19_categories', loadedCats);
      safeSetLocalStorage('tmr_v19_targets', loadedTargets);
      safeSetLocalStorage('tmr_v19_closedMonths', loadedClosedMonths);
      safeSetLocalStorage('tmr_v19_customHolidays', loadedCustomHolidays);

      stateRef.current = {
        allReports: loadedReports,
        bankRows: loadedBankRows,
        signatures: loadedSigs,
        categories: loadedCats,
        targets: loadedTargets,
        closedMonths: loadedClosedMonths,
        customHolidays: loadedCustomHolidays
      };

      // Perbarui hash tracking
      const bankPartitions = partitionBankRowsByMonth(loadedBankRows);
      const repPartitions = partitionReportsByMonth(loadedReports);
      bankPartitionsCacheRef.current = bankPartitions;
      reportPartitionsCacheRef.current = repPartitions;
      previousBankMonthsRef.current = {};
      Object.keys(bankPartitions).forEach(m => {
        previousBankMonthsRef.current[m] = JSON.stringify(bankPartitions[m]);
      });
      previousReportMonthsRef.current = {};
      Object.keys(repPartitions).forEach(m => {
        previousReportMonthsRef.current[m] = JSON.stringify(repPartitions[m]);
      });
      previousConfigRef.current = JSON.stringify({
        signatures: loadedSigs,
        categories: loadedCats,
        targets: loadedTargets,
        closedMonths: loadedClosedMonths,
        customHolidays: loadedCustomHolidays
      });

      if (!isFinanceViewerUser(user) && (cloudMod || hasUnsyncedLocal)) {
        const healPromises = [];
        const nowIso = new Date().toISOString();
        const syncedDirty = { ...(dirtyReportMonthsRef.current || {}) };
        Object.keys(repPartitions).forEach(m => {
          if (
            syncedDirty[m] ||
            JSON.stringify(repPartitions[m]) !== JSON.stringify(rawRepPartitionsBeforeHeal[m] || {})
          ) {
            healPromises.push(
              setDoc(doc(db, 'tmr_report_months', m), sanitizeForFirestore({
                month: m,
                reports: repPartitions[m],
                lastWriterId: CLIENT_ID,
                lastUpdated: nowIso
              })).then(() => {
                delete syncedDirty[m];
              })
            );
          }
        });
        Object.keys(bankPartitions).forEach(m => {
          if (JSON.stringify(bankPartitions[m]) !== JSON.stringify(rawBankPartitionsBeforeHeal[m] || [])) {
            healPromises.push(
              setDoc(doc(db, 'tmr_bank_months', m), sanitizeForFirestore({
                month: m,
                bankRows: bankPartitions[m],
                lastWriterId: CLIENT_ID,
                lastUpdated: nowIso
              }))
            );
          }
        });
        if (healPromises.length > 0) {
          Promise.all(healPromises)
            .then(() => {
              dirtyReportMonthsRef.current = syncedDirty;
              safeSetLocalStorage('tmr_v19_dirtyReportMonths', syncedDirty);
            })
            .catch(e => console.warn("Cloud pull auto-heal sync warning:", e));
        }
      }

      setSignatures(loadedSigs);
      setCategories(loadedCats);
      setTargets(loadedTargets);
      setClosedMonths(loadedClosedMonths);
      setCustomHolidays(loadedCustomHolidays);
      setAllReports(loadedReports);
      setBankRows(loadedBankRows);

      setSyncStatus('synced');
      if (showNotification) showToast("Data terbaru berhasil disinkronkan dari Server Pusat!");
    } catch (err) {
      console.error("Error pulling latest from cloud:", err);
      setSyncStatus('offline');
      if (showNotification) alert("Gagal menyinkronkan data: " + (err.message || err));
    }
  };

  const handleManualSync = async () => {
    showToast("Mengambil data terbaru dari Server Pusat...");
    await pullLatestFromCloud(true);
  };

  const lastWakeupSyncRef = useRef(Date.now());

  useEffect(() => {
    const handleWakeup = () => {
      // Saat tab kembali dibuka setelah lama tidak aktif (> 60 detik), sinkronkan data terbaru dari server
      const now = Date.now();
      if (document.visibilityState === 'visible' && user && db && !isSavingRef.current) {
        if (Object.keys(dirtyReportMonthsRef.current || {}).length > 0) {
          saveState({}, { immediate: true });
        } else if (now - lastWakeupSyncRef.current > 60000) {
          lastWakeupSyncRef.current = now;
          pullLatestFromCloud();
        }
      }
    };
    const handleOnlineReconnect = () => {
      if (user && db && !isSavingRef.current) {
        saveState({}, { immediate: true });
      }
    };
    document.addEventListener('visibilitychange', handleWakeup);
    window.addEventListener('online', handleOnlineReconnect);
    return () => {
      document.removeEventListener('visibilitychange', handleWakeup);
      window.removeEventListener('online', handleOnlineReconnect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);



  const showToast = (message) => { setSaveToast({ show: true, message }); setTimeout(() => setSaveToast({ show: false, message: '' }), 3000); };
  const showConfirm = (message, onConfirmAction) => { setConfirmDialog({ isOpen: true, message, onConfirm: onConfirmAction }); };

  const activeTypeKey = useMemo(() => { return activeType === 'utama' ? 'utama' : (activeLainIndex === 1 ? 'lain' : `lain_${activeLainIndex}`); }, [activeType, activeLainIndex]);

  const lainDocIndices = useMemo(() => {
    const dayData = allReports[reportDate] || {}; const indices = [1];
    Object.keys(dayData).forEach(k => { if (k.startsWith('lain_')) { const num = parseInt(k.split('_')[1], 10); if (!isNaN(num) && !indices.includes(num)) indices.push(num); } });
    return indices.sort((a, b) => a - b);
  }, [allReports, reportDate]);

  const handleAddLainDoc = () => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Penambahan dokumen dikunci.');
      return;
    }
    flushPendingSave();
    const nextIndex = Math.max(...lainDocIndices) + 1; const nextKey = `lain_${nextIndex}`;
    const baseReports = stateRef.current.allReports;
    const dayData = baseReports[reportDate] || {};
    const newReports = {
      ...baseReports,
      [reportDate]: {
        ...dayData,
        [nextKey]: { sequence: '', signatureDate: reportDate, activeItems: [], formData: {} }
      }
    };
    setAllReports(newReports);
    saveToFirebaseDirectly(newReports, stateRef.current.bankRows);
    setActiveLainIndex(nextIndex); setSelectedCatToAdd(''); setSelectedItemToAdd(''); setManualNominalToAdd(''); setLainItemDate(''); setLainItemNote('');
  };

  const handleRemoveLainDoc = (indexToRemove) => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Penghapusan dokumen dikunci.');
      return;
    }
    showConfirm(`Hapus Dokumen Ke-${indexToRemove}? Semua data di dalam dokumen ini akan ikut terhapus.`, () => {
      const baseReports = stateRef.current.allReports;
      const dayData = { ...(baseReports[reportDate] || {}) };
      const keyToRemove = indexToRemove === 1 ? 'lain' : `lain_${indexToRemove}`;
      const docToRemove = dayData[keyToRemove] || {};
      const itemsToReset = Array.isArray(docToRemove.activeItems) ? docToRemove.activeItems : [];

      const rowIdsToPending = [];
      itemsToReset.forEach(it => {
        if (it && it.bankMatched) {
          if (Array.isArray(it.bankMatchRowIds)) rowIdsToPending.push(...it.bankMatchRowIds);
          else if (it.bankMatchRowId) rowIdsToPending.push(it.bankMatchRowId);
        }
      });

      const baseBankRows = stateRef.current.bankRows;
      let newBankRows = baseBankRows;
      if (rowIdsToPending.length > 0) {
        newBankRows = baseBankRows.map(r => {
          if (rowIdsToPending.includes(r.id)) {
            const updated = { ...r, status: 'pending' };
            delete updated.linkedTo;
            delete updated.matchedTo;
            return updated;
          }
          return r;
        });
        setBankRows(newBankRows);
      }

      delete dayData[keyToRemove];
      const newReports = { ...baseReports, [reportDate]: dayData };
      setAllReports(newReports);
      saveToFirebaseDirectly(newReports, newBankRows);
      if (activeLainIndex === indexToRemove) setActiveLainIndex(1);
      showToast(`Dokumen Ke-${indexToRemove} berhasil dihapus.`);
    });
  };

  const currentReport = useMemo(() => {
    const typeData = (allReports[reportDate] || {})[activeTypeKey] || {};
    return {
      sequence: typeData.sequence || '',
      signatureDate: typeData.signatureDate || reportDate,
      signatureOverride: typeData.signatureOverride || null,
      activeItems: Array.isArray(typeData.activeItems) ? typeData.activeItems : [],
      formData: typeData.formData || {}
    };
  }, [allReports, reportDate, activeTypeKey]);

  const updateCurrentReport = (updater, options = {}) => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Perubahan data dikunci.');
      return;
    }
    const baseReports = stateRef.current.allReports;
    const dayData = baseReports[reportDate] || {};
    const typeData = dayData[activeTypeKey] || { sequence: '', signatureDate: reportDate, activeItems: [], formData: {} };
    const updatedTypeData = typeof updater === 'function' ? updater(typeData) : { ...typeData, ...updater };
    const newReports = { ...baseReports, [reportDate]: { ...dayData, [activeTypeKey]: updatedTypeData } };
    saveState({ allReports: newReports }, { immediate: Boolean(options.immediate), showToastMessage: options.showToastMessage || null });
  };

  const handleSignatureOverrideChange = (overrideObj) => {
    const hasLeft = overrideObj?.left && (overrideObj.left.role || overrideObj.left.name || overrideObj.left.nip);
    const hasRight = overrideObj?.right && (overrideObj.right.role || overrideObj.right.name || overrideObj.right.nip);
    const cleanOverride = (hasLeft || hasRight) ? {
      ...(hasLeft ? { left: overrideObj.left } : {}),
      ...(hasRight ? { right: overrideObj.right } : {})
    } : null;

    updateCurrentReport(
      (prev) => {
        const next = { ...prev };
        if (cleanOverride) {
          next.signatureOverride = cleanOverride;
        } else {
          delete next.signatureOverride;
        }
        return next;
      },
      {
        immediate: true,
        showToastMessage: cleanOverride
          ? 'Penandatangan khusus (Plh.) untuk dokumen ini berhasil disimpan!'
          : 'Penandatangan dokumen dikembalikan ke Pejabat Definitif / Jadwal Plh.'
      }
    );
  };

  const handleUpdateRekonRow = (dateStr, isSusulan, susulanKeys, field, value, docTypeKey = 'utama') => {
    const baseReports = stateRef.current.allReports;
    const dayData = baseReports[dateStr] || {};
    const targetKey = docTypeKey && dayData[docTypeKey] ? docTypeKey : (dayData['utama'] ? 'utama' : Object.keys(dayData)[0] || 'utama');
    const typeData = dayData[targetKey] || { sequence: '', signatureDate: dateStr, activeItems: [], formData: {} };
    let newReports;

    if (isSusulan && Array.isArray(susulanKeys)) {
      const susulanMeta = typeData.susulanMeta || {};
      const newSusulanMeta = { ...susulanMeta };

      // Apply the value to all merged keys in this susulan row
      [].concat(susulanKeys).forEach(k => {
        if (k) {
          newSusulanMeta[k] = {
            ...(newSusulanMeta[k] || {}),
            [field]: value
          };
        }
      });

      newReports = {
        ...baseReports,
        [dateStr]: {
          ...dayData,
          [targetKey]: {
            ...typeData,
            susulanMeta: newSusulanMeta
          }
        }
      };
    } else if (!isSusulan) {
      newReports = {
        ...baseReports,
        [dateStr]: {
          ...dayData,
          [targetKey]: {
            ...typeData,
            [field]: value
          }
        }
      };
    }
    if (newReports) {
      setAllReports(newReports);
      saveToFirebaseDirectly(newReports, stateRef.current.bankRows);
    }
  };

  const handleSequenceChange = (e) => updateCurrentReport({ sequence: e.target.value });
  const handleSignatureDateChange = (e) => updateCurrentReport({ signatureDate: e.target.value });

  const handleDateChange = (newDateStr) => {
    flushPendingSave();
    setReportDate(newDateStr); setSelectedCatToAdd(''); setSelectedItemToAdd(''); setManualNominalToAdd(''); setIsAddingSusulan(false); setSusulanValidDate(''); setLainItemDate(''); setLainItemNote(''); setActiveLainIndex(1); setPrintMode('pdf');
  };

  const handleTypeSwitch = (type) => {
    flushPendingSave();
    setActiveType(type); setSelectedCatToAdd(''); setSelectedItemToAdd(''); setManualNominalToAdd(''); setIsAddingSusulan(false); setSusulanValidDate(''); setLainItemDate(''); setLainItemNote(''); setActiveLainIndex(1); setPrintMode('pdf');
  };

  const handleTabSwitch = (newTab) => {
    flushPendingSave();
    setRekonBankFocusRequest(null);
    setActiveTab(newTab);
    setPrintMode('pdf');
  };

  const clearCurrentReport = () => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Data tidak dapat direset.');
      return;
    }
    setResetDialog({ isOpen: true, password: '', error: '', isVerifying: false });
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault(); setResetDialog(prev => ({ ...prev, isVerifying: true, error: '' }));
    try {
      await signInWithEmailAndPassword(auth, user.email, resetDialog.password);
      const baseReports = stateRef.current.allReports;
      const dayData = baseReports[reportDate] || {};
      const typeData = dayData[activeTypeKey] || {};
      const itemsToReset = Array.isArray(typeData.activeItems) ? typeData.activeItems : [];

      const rowIdsToPending = [];
      itemsToReset.forEach(it => {
        if (it && it.bankMatched) {
          if (Array.isArray(it.bankMatchRowIds)) rowIdsToPending.push(...it.bankMatchRowIds);
          else if (it.bankMatchRowId) rowIdsToPending.push(it.bankMatchRowId);
        }
      });

      const baseBankRows = stateRef.current.bankRows;
      let newBankRows = baseBankRows;
      if (rowIdsToPending.length > 0) {
        newBankRows = baseBankRows.map(r => {
          if (rowIdsToPending.includes(r.id)) {
            const updated = { ...r, status: 'pending' };
            delete updated.linkedTo;
            delete updated.matchedTo;
            return updated;
          }
          return r;
        });
        setBankRows(newBankRows);
      }

      const newReports = {
        ...baseReports,
        [reportDate]: {
          ...dayData,
          [activeTypeKey]: { sequence: '', signatureDate: reportDate, activeItems: [], formData: {} }
        }
      };
      setAllReports(newReports);
      saveToFirebaseDirectly(newReports, newBankRows);
      setResetDialog({ isOpen: false, password: '', error: '', isVerifying: false });
      showToast('Laporan berhasil direset.');
    } catch (error) { setResetDialog(prev => ({ ...prev, isVerifying: false, error: 'Password salah! Penghapusan dibatalkan.' })); }
  };

  const filteredCategories = useMemo(() => { return Array.isArray(categories) ? categories.filter(c => c.type === activeType) : []; }, [categories, activeType]);

  const handleCatChange = (catId) => {
    setSelectedCatToAdd(catId);
    const cat = categories.find(c => c.id === catId);
    if (cat && Array.isArray(cat.items) && cat.items.length === 0) setSelectedItemToAdd('direct'); else setSelectedItemToAdd('');
  };

  const handleAddActiveItem = () => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Penambahan transaksi dikunci.');
      return;
    }
    if (!selectedCatToAdd || !selectedItemToAdd) return;
    const newItem = { catId: selectedCatToAdd, itemId: selectedItemToAdd };
    if (activeType === 'utama' && isAddingSusulan) { if (!susulanValidDate) { showConfirm("Mohon pilih Tanggal Validasi untuk pendapatan susulan!", null); return; } newItem.isSusulan = true; newItem.validDate = susulanValidDate; }
    else if (activeType === 'lain') { if (lainItemDate) newItem.itemDate = lainItemDate; if (lainItemNote.trim()) newItem.itemNote = lainItemNote.trim(); }

    const inputKey = getActiveItemKey(newItem.catId, newItem.itemId, newItem.isSusulan, newItem.validDate, newItem.itemDate, newItem.itemNote);
    const initialNominal = Number(String(manualNominalToAdd).replace(/[^0-9]/g, '')) || 0;

    const baseReports = stateRef.current.allReports;
    const dayData = { ...(baseReports[reportDate] || {}) };

    let targetDocKey = activeTypeKey;
    let targetLainIndex = activeLainIndex;

    // Untuk STSU Lain-lain: jika dokumen yang aktif sudah terisi transaksi dari kategori berbeda,
    // tempatkan transaksi baru ke dokumen berikutnya (Dokumen Ke-2, Dokumen Ke-3, dst.)
    if (activeType === 'lain') {
      const currentDoc = dayData[activeTypeKey];
      const currentItems = Array.isArray(currentDoc?.activeItems) ? currentDoc.activeItems : [];
      const hasDifferentCategory = currentItems.some(i => i.catId !== selectedCatToAdd);

      if (hasDifferentCategory) {
        let foundIndex = 1;
        while (true) {
          const k = foundIndex === 1 ? 'lain' : `lain_${foundIndex}`;
          const doc = dayData[k];
          if (!doc || !Array.isArray(doc.activeItems) || doc.activeItems.length === 0) {
            targetLainIndex = foundIndex;
            targetDocKey = k;
            break;
          }
          if (doc.activeItems.every(i => i.catId === selectedCatToAdd)) {
            targetLainIndex = foundIndex;
            targetDocKey = k;
            break;
          }
          foundIndex++;
        }
      }
    }

    const typeData = dayData[targetDocKey] || { sequence: '', signatureDate: reportDate, activeItems: [], formData: {} };
    const currentItems = Array.isArray(typeData.activeItems) ? typeData.activeItems : [];

    const existing = currentItems.find(i => getActiveItemKey(i.catId, i.itemId || i.id, i.isSusulan, i.validDate, i.itemDate, i.itemNote) === inputKey);

    if (!existing) {
      const updatedTypeData = {
        ...typeData,
        activeItems: [...currentItems, newItem],
        formData: { ...(typeData.formData || {}), [inputKey]: initialNominal }
      };
      const newReports = {
        ...baseReports,
        [reportDate]: {
          ...dayData,
          [targetDocKey]: updatedTypeData
        }
      };
      setAllReports(newReports);
      saveToFirebaseDirectly(newReports, stateRef.current.bankRows);
      if (targetLainIndex !== activeLainIndex) {
        setActiveLainIndex(targetLainIndex);
        showToast(`Dokumen Ke-${activeLainIndex} sudah terisi transaksi lain. Transaksi dibuatkan di Dokumen Ke-${targetLainIndex}!`);
      } else {
        showToast('Transaksi berhasil ditambahkan!');
      }
    } else {
      if (initialNominal > 0) {
        const currentAmount = typeData.formData?.[inputKey] || 0;
        const updatedTypeData = {
          ...typeData,
          formData: { ...(typeData.formData || {}), [inputKey]: currentAmount + initialNominal }
        };
        const newReports = {
          ...baseReports,
          [reportDate]: {
            ...dayData,
            [targetDocKey]: updatedTypeData
          }
        };
        setAllReports(newReports);
        saveToFirebaseDirectly(newReports, stateRef.current.bankRows);
        if (targetLainIndex !== activeLainIndex) setActiveLainIndex(targetLainIndex);
        showToast(`Item sudah ada. Nominal ditambahkan Rp ${formatRp(initialNominal)}!`);
      } else {
        if (targetLainIndex !== activeLainIndex) setActiveLainIndex(targetLainIndex);
        showToast('Item sudah ada dalam daftar transaksi.');
      }
    }

    const cat = categories.find(c => c.id === selectedCatToAdd);
    if (cat && Array.isArray(cat.items) && cat.items.length === 0) setSelectedCatToAdd('');
    setSelectedItemToAdd('');
    setManualNominalToAdd('');
    setLainItemNote('');
    setTimeout(() => { if (typeof document !== 'undefined') { const inputElement = document.getElementById(`input_${inputKey}`); if (inputElement) inputElement.focus(); } }, 100);
  };

  const handleRemoveActiveItem = (itemToRemove, providedKey) => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Penghapusan data dikunci.');
      return;
    }
    const baseBankRows = stateRef.current.bankRows;
    let newBankRows = baseBankRows;

    const rowIdsToPending = [];
    if (itemToRemove.bankMatched) {
      if (Array.isArray(itemToRemove.bankMatchRowIds) && itemToRemove.bankMatchRowIds.length > 0) {
        rowIdsToPending.push(...itemToRemove.bankMatchRowIds);
      } else if (itemToRemove.bankMatchRowId) {
        rowIdsToPending.push(itemToRemove.bankMatchRowId);
      }
    }
    if (Array.isArray(itemToRemove.bankAllocations)) {
      itemToRemove.bankAllocations.forEach(ba => {
        if (ba.bankRowId && !rowIdsToPending.includes(ba.bankRowId)) {
          rowIdsToPending.push(ba.bankRowId);
        }
      });
    }

    if (rowIdsToPending.length > 0) {
      newBankRows = baseBankRows.map(r => {
        if (rowIdsToPending.includes(r.id)) {
          const updated = { ...r, status: 'pending' };
          delete updated.linkedTo;
          delete updated.matchedTo;
          delete updated.isFromInputBaru;
          delete updated.inputBaruAllocations;
          delete updated.apiRefId;
          delete updated.apiRefIds;
          delete updated.proofUrl;
          delete updated.transferProof;
          delete updated.tenant;
          delete updated.location;
          delete updated.source;
          delete updated.manualProofCleared;
          delete updated.manualProofEdited;
          return updated;
        }
        return r;
      });
      setBankRows(newBankRows);
    }

    const keyToRemove = providedKey || getActiveItemKey(itemToRemove.catId, itemToRemove.itemId || itemToRemove.id, itemToRemove.isSusulan, itemToRemove.validDate, itemToRemove.itemDate, itemToRemove.itemNote);

    const baseReports = stateRef.current.allReports;
    const dayData = baseReports[reportDate] || {};
    const typeData = dayData[activeTypeKey] || { sequence: '', signatureDate: reportDate, activeItems: [], formData: {} };
    const newActive = (typeData.activeItems || []).filter(i => getActiveItemKey(i.catId, i.itemId || i.id, i.isSusulan, i.validDate, i.itemDate, i.itemNote) !== keyToRemove);
    const newFormData = { ...(typeData.formData || {}) };
    delete newFormData[keyToRemove];
    delete newFormData[keyToRemove + '_buktiUrl'];

    const updatedTypeData = { ...typeData, activeItems: newActive, formData: newFormData };
    const newReports = { ...baseReports, [reportDate]: { ...dayData, [activeTypeKey]: updatedTypeData } };

    setAllReports(newReports);
    saveToFirebaseDirectly(newReports, newBankRows);
    showToast('Item berhasil dihapus!');
  };

  const handleUnlinkAllocation = (group, item, allocToRemove, allocIndex) => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Penghapusan data dikunci.');
      return;
    }

    try {
      const baseReports = stateRef.current.allReports;
      const newReports = cloneReportDates(baseReports, [reportDate]);
      const baseBankRows = ensureBankRowIds(stateRef.current.bankRows);

      const targetRowId = allocToRemove.bankRowId;
      const targetApiRefId = String(allocToRemove.apiRefId || '');
      const targetAmount = Number(allocToRemove.amount || 0);
      const targetProofUrl = allocToRemove.proofUrl || '';

      // 1. Update bankRows: kembalikan mutasi bank terkait ke status 'pending'
      const hasValidTargetRowId = Boolean(targetRowId && targetRowId !== 'prior_0');
      const newBankRows = baseBankRows.map(r => {
        const isTarget = hasValidTargetRowId
          ? (r.id === targetRowId)
          : (
            (targetApiRefId && String(r.apiRefId) === targetApiRefId) ||
            (targetProofUrl && (r.proofUrl === targetProofUrl || r.linkedTo?.proofUrl === targetProofUrl)) ||
            (r.date === (allocToRemove.bankDate || reportDate) && Number(r.amount) === targetAmount && (r.description || '').trim() === (allocToRemove.desc || '').trim())
          );
        if (isTarget) {
          const updated = { ...r, status: 'pending' };
          delete updated.linkedTo;
          delete updated.matchedTo;
          delete updated.isFromInputBaru;
          delete updated.inputBaruAllocations;
          delete updated.apiRefId;
          delete updated.apiRefIds;
          delete updated.proofUrl;
          delete updated.transferProof;
          delete updated.tenant;
          delete updated.location;
          delete updated.source;
          delete updated.manualProofCleared;
          delete updated.manualProofEdited;
          return updated;
        }
        return r;
      });

      // 2. Update newReports HANYA pada tanggal aktif (reportDate) atau item yang secara eksplisit memiliki targetRowId
      Object.keys(newReports).forEach(date => {
        if (date !== reportDate && !hasValidTargetRowId) return;
        const dayData = newReports[date];
        if (!dayData || typeof dayData !== 'object') return;

        Object.keys(dayData).forEach(docKey => {
          const typeData = dayData[docKey];
          if (!typeData || !Array.isArray(typeData.activeItems)) return;

          const isCurrentReportDoc = (date === reportDate && docKey === activeTypeKey);

          typeData.activeItems = typeData.activeItems.filter(activeItem => {
            const matchesCat = activeItem.catId === group.catId;
            const matchesId = (activeItem.itemId || activeItem.id) === (item.itemId || item.id);
            if (!matchesCat || !matchesId) return true;

            if (!isCurrentReportDoc) {
              const hasTargetRowInItem = hasValidTargetRowId && (
                activeItem.bankMatchRowId === targetRowId ||
                (Array.isArray(activeItem.bankMatchRowIds) && activeItem.bankMatchRowIds.includes(targetRowId)) ||
                (Array.isArray(activeItem.bankAllocations) && activeItem.bankAllocations.some(ba => ba && ba.bankRowId === targetRowId))
              );
              if (!hasTargetRowInItem) return true;
            }

            const itemKey = getActiveItemKey(activeItem.catId, activeItem.itemId || activeItem.id, activeItem.isSusulan, activeItem.validDate, activeItem.itemDate, activeItem.itemNote);
            const baseKey = `${activeItem.catId}_${activeItem.itemId || activeItem.id}`;
            const targetKey = (typeData.formData && typeData.formData[itemKey] !== undefined) ? itemKey : baseKey;

            const remainingAllocations = Array.isArray(activeItem.bankAllocations)
              ? activeItem.bankAllocations.filter((ba, idx) => {
                if (hasValidTargetRowId && ba.bankRowId && ba.bankRowId !== 'prior_0') {
                  return ba.bankRowId !== targetRowId;
                }
                if (isCurrentReportDoc && allocIndex !== undefined && allocIndex !== null && idx === allocIndex) return false;
                if (hasValidTargetRowId && ba.bankRowId === targetRowId) return false;
                if (isCurrentReportDoc && targetApiRefId && String(ba.apiRefId) === targetApiRefId) return false;
                return true;
              })
              : [];

            const hasOtherAllocations = remainingAllocations.length > 0;
            const newTotal = remainingAllocations.reduce((sum, ba) => sum + Number(ba.amount || 0), 0);

            if (hasOtherAllocations && newTotal > 0) {
              // 🔴 HANYA HAPUS ALOKASI INI & KURANGI NOMINAL SESUAI NILAI ALOKASI
              activeItem.bankAllocations = remainingAllocations;
              activeItem.hadMultipleAllocations = true;
              if (typeData.formData) {
                typeData.formData[targetKey] = newTotal;
              }
              if (Array.isArray(activeItem.bankMatchRowIds)) {
                activeItem.bankMatchRowIds = activeItem.bankMatchRowIds.filter(id => id !== targetRowId);
                activeItem.bankMatchRowId = activeItem.bankMatchRowIds[0] || remainingAllocations[0]?.bankRowId || '';
              }
              if (String(activeItem.apiRefId || '') === targetApiRefId) {
                activeItem.apiRefId = remainingAllocations[0]?.apiRefId || '';
                if (!activeItem.apiRefId) delete activeItem.apiRefId;
              }
              if (activeItem.proofUrl === targetProofUrl || !remainingAllocations.some(ba => ba.proofUrl === activeItem.proofUrl)) {
                activeItem.proofUrl = remainingAllocations.find(ba => ba.proofUrl)?.proofUrl || '';
                if (typeData.formData) {
                  if (activeItem.proofUrl) {
                    typeData.formData[targetKey + '_buktiUrl'] = activeItem.proofUrl;
                  } else {
                    delete typeData.formData[targetKey + '_buktiUrl'];
                  }
                }
              }
              return true; // PERTAHANKAN ITEM DENGAN SISA ALOKASI!
            } else {
              // Tidak ada mutasi pendukung yang tersisa
              if (activeItem.createdFromBank) {
                if (typeData.formData) {
                  delete typeData.formData[targetKey];
                  delete typeData.formData[itemKey];
                  delete typeData.formData[baseKey];
                  delete typeData.formData[targetKey + '_buktiUrl'];
                  delete typeData.formData[itemKey + '_buktiUrl'];
                  delete typeData.formData[baseKey + '_buktiUrl'];
                }
                return false; // Hapus baris karena tidak ada mutasi tersisa
              } else {
                delete activeItem.bankMatched;
                delete activeItem.bankMatchDate;
                delete activeItem.bankMatchRowId;
                delete activeItem.bankMatchRowIds;
                delete activeItem.apiRefId;
                delete activeItem.proofUrl;
                if (typeData.formData) {
                  delete typeData.formData[targetKey + '_buktiUrl'];
                  delete typeData.formData[itemKey + '_buktiUrl'];
                  delete typeData.formData[baseKey + '_buktiUrl'];
                }
                activeItem.bankAllocations = [];
                return true;
              }
            }
          });

          if (docKey.startsWith('lain_') && Array.isArray(typeData.activeItems) && typeData.activeItems.length === 0) {
            delete dayData[docKey];
          }
        });
      });

      setAllReports(newReports);
      setBankRows(newBankRows);
      saveToFirebaseDirectly(newReports, newBankRows);
      showToast(`Transaksi sebesar Rp ${formatRp(targetAmount)} berhasil dilepaskan!`);
    } catch (err) {
      console.error("Error in handleUnlinkAllocation:", err);
      alert("Gagal melepaskan transaksi: " + err.message);
    }
  };

  const handleInputChange = (inputKey, value) => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Perubahan data dikunci.');
      return;
    }
    const rawValue = value.replace(/[^0-9]/g, '');
    const numVal = Number(rawValue) || 0;

    const baseReports = stateRef.current.allReports;
    const dayData = baseReports[reportDate] || {};
    const typeData = dayData[activeTypeKey] || { sequence: '', signatureDate: reportDate, activeItems: [], formData: {} };
    const updatedTypeData = {
      ...typeData,
      formData: {
        ...(typeData.formData || {}),
        [inputKey]: numVal
      }
    };
    const newReports = {
      ...baseReports,
      [reportDate]: {
        ...dayData,
        [activeTypeKey]: updatedTypeData
      }
    };

    saveState({ allReports: newReports }, { immediate: false });
  };

  const handleGenerateUraian = async () => {
    if (!lainItemNote) return;
    setIsGeneratingUraian(true);
    try {
      const prompt = `Rapikan catatan singkat berikut menjadi satu frasa resmi yang baku untuk STSU. Langsung berikan hasilnya. Catatan: "${lainItemNote}"`;
      const result = await callGeminiAPI(prompt, "Asisten admin STSU.");
      setLainItemNote(result.trim());
    } catch (e) { } finally { setIsGeneratingUraian(false); }
  };

  const openEditNote = (group, item) => { setEditNoteModal({ isOpen: true, group, item, newNote: item.itemNote || '' }); };
  const saveEditedNote = () => {
    const { group, item, newNote } = editNoteModal; const oldNote = item.itemNote || ''; const trimmedNew = newNote.trim();
    if (trimmedNew && trimmedNew !== oldNote) {
      const oldKey = getActiveItemKey(group.catId, item.itemId || item.id, group.isSusulan, group.validDate, group.itemDate, oldNote);
      const newKey = getActiveItemKey(group.catId, item.itemId || item.id, group.isSusulan, group.validDate, group.itemDate, trimmedNew);

      const baseReports = stateRef.current.allReports;
      const dayData = baseReports[reportDate] || {};
      const typeData = dayData[activeTypeKey] || { sequence: '', signatureDate: reportDate, activeItems: [], formData: {} };
      const newActive = (typeData.activeItems || []).map(i => {
        if (i.catId === group.catId && i.itemId === (item.itemId || item.id) && !!i.isSusulan === !!group.isSusulan && (i.validDate || '') === (group.validDate || '') && (i.itemDate || '') === (group.itemDate || '') && (i.itemNote || '') === oldNote) return { ...i, itemNote: trimmedNew };
        return i;
      });
      const newFormData = { ...(typeData.formData || {}) };
      if (newFormData[oldKey] !== undefined) { newFormData[newKey] = newFormData[oldKey]; delete newFormData[oldKey]; }
      const newReports = {
        ...baseReports,
        [reportDate]: {
          ...dayData,
          [activeTypeKey]: { ...typeData, activeItems: newActive, formData: newFormData }
        }
      };
      setAllReports(newReports);
      saveToFirebaseDirectly(newReports, stateRef.current.bankRows);
      showToast('Keterangan berhasil diperbarui!');
    }
    setEditNoteModal({ isOpen: false, group: null, item: null, newNote: '' });
  };

  // Simpan atau hapus keterangan manual non-mutasi Rekon Bank (terpisah dari itemNote cetak STSU)
  const handleSaveManualReconNote = ({ dateStr, entry, noteText, applyToGroup }) => {
    const targetDate = dateStr || reportDate;
    if (isMonthClosed(targetDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Perubahan keterangan dikunci.');
      return;
    }
    if (!entry || !entry.docKey) return;

    const baseReports = stateRef.current.allReports || {};
    const dayData = baseReports[targetDate] || {};
    const typeData = dayData[entry.docKey];
    if (!typeData || !Array.isArray(typeData.activeItems)) return;

    const trimmed = String(noteText || '').trim();
    const formData = typeData.formData || {};
    const updatedItems = typeData.activeItems.map((it) => {
      if (!it || typeof it !== 'object') return it;
      const actualId = it.itemId || it.id || 'direct';
      const itKey = getActiveItemKey(it.catId, actualId, it.isSusulan, it.validDate, it.itemDate, it.itemNote);

      const matches = (applyToGroup && entry.docType === 'utama')
        ? (
          it.catId === entry.catId &&
          Boolean(it.isSusulan) === Boolean(entry.isSusulan) &&
          (it.validDate || '') === (entry.validDate || '') &&
          !hasBankMutationConnection(it) &&
          resolveReportItemNominal(it, formData) > 0
        )
        : (itKey === entry.itemKey);

      if (!matches) return it;

      const nextItem = { ...it };
      if (trimmed) {
        nextItem.manualReconNote = trimmed;
        nextItem.manualReconUpdatedAt = new Date().toISOString();
      } else {
        delete nextItem.manualReconNote;
        delete nextItem.manualReconUpdatedAt;
      }
      return nextItem;
    });

    const newReports = {
      ...baseReports,
      [targetDate]: {
        ...dayData,
        [entry.docKey]: {
          ...typeData,
          activeItems: updatedItems
        }
      }
    };

    saveState(
      { allReports: newReports },
      {
        immediate: true,
        showToastMessage: trimmed
          ? 'Keterangan sumber non-mutasi Rekon Bank disimpan!'
          : 'Keterangan manual berhasil dihapus.'
      }
    );
  };

  // ==========================================
  // 🔴 FUNGSI: MENGAMBIL DATA DARI BOT PYTHON
  // ==========================================
  const handleOpenTransit3A = () => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Penarikan data otomatis dikunci.');
      return;
    }
    setTransitModal({
      isOpen: true, step: 'confirm_date', source: '3a', targetDate: reportDate,
      isLoading: false, data: [], error: '', isOverwriting: false, iwmDiskon: []
    });
  };

  const handleOpenTransitIWM = () => {
    if (isMonthClosed(reportDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Penarikan data otomatis dikunci.');
      return;
    }
    setTransitModal({
      isOpen: true, step: 'confirm_date', source: 'iwm', targetDate: reportDate,
      isLoading: false, data: [], error: '', isOverwriting: false, iwmDiskon: []
    });
  };

  const closeTransitModal = () => {
    setTransitModal(prev => ({ ...prev, isOpen: false, iwmDiskon: [] }));
  };

  const executeFetchData = async (isOverwrite) => {
    setTransitModal(prev => ({ ...prev, step: 'loading', isOverwriting: isOverwrite, error: '' }));

    try {
      let fetchedData = [];
      let diskonData = [];
      let channelSummaries = null;
      let settlement = null;
      let iwmPerlokasi = [];
      const targetDate = transitModal.targetDate;
      const source = transitModal.source;

      if (source === '3a') {
        const result = await fetchBot3aData(apiIpAddress, targetDate);
        fetchedData = result.fetchedData;
        diskonData = result.diskonData;
        channelSummaries = result.channelSummaries || null;
      } else if (source === 'iwm') {
        const result = await fetchBotIwmData(apiIpAddress, targetDate);
        fetchedData = result.fetchedData;
        diskonData = result.diskonData;
        settlement = result.settlement || null;
        iwmPerlokasi = Array.isArray(result.perlokasi) ? result.perlokasi : [];
      }

      // MAP DATA dengan targetDate dan categories saat ini
      const mappedData = fetchedData.map(item => {
        const { mappedCat, mappedItem } = smartMappingAI(item.nameAPI, source, targetDate, categories, item.amount, item.qty);
        return { ...item, mappedCat, mappedItem };
      });

      setTransitModal(prev => ({
        ...prev,
        step: 'mapping',
        data: mappedData,
        iwmDiskon: diskonData,
        channelSummaries,
        settlement,
        iwmPerlokasi
      }));

    } catch (err) {
      setTransitModal(prev => ({
        ...prev, step: 'error',
        error: `Gagal terhubung ke Bot API Python. Error: ${err.message}. Pastikan file Python sedang berjalan!`
      }));
    }
  };

  const updateTransitMapping = (id, field, value) => {
    setTransitModal(prev => ({ ...prev, data: prev.data.map(d => { if (d.id === id) { const newData = { ...d, [field]: value }; if (field === 'mappedCat') newData.mappedItem = ''; return newData; } return d; }) }));
  };

  // ==========================================
  // 🔴 FUNGSI INJEKSI & AGREGASI PENGGABUNGAN TIKET SAMA
  // ==========================================
  const confirmTransitInjection = () => {
    const targetDate = transitModal.targetDate || reportDate;
    if (isMonthClosed(targetDate)) {
      showToast('Periode bulan ini telah TUTUP BUKU. Data tidak dapat disuntikkan.');
      return;
    }
    const baseReports = stateRef.current.allReports;
    const newReports = cloneReportDates(baseReports, [targetDate]);
    const dayData = newReports[targetDate] || {};
    const typeData = dayData[activeTypeKey] || { sequence: '', signatureDate: targetDate, activeItems: [], formData: {} };

    const baseBankRows = stateRef.current.bankRows;
    let newBankRows = baseBankRows;

    // Mode timpa (overwrite) hanya menimpa kategori yang ditarik (bukan menghapus seluruh data tanggal tsb),
    // serta hanya melepaskan mutasi bank yang eksklusif terhubung ke item yang ditimpa.
    const {
      newItems,
      newFormData,
      rowIdsToPending
    } = applyTransitInjectionToReport({
      existingActiveItems: typeData.activeItems || [],
      existingFormData: typeData.formData || {},
      incomingMappedData: transitModal.data || [],
      isOverwriting: Boolean(transitModal.isOverwriting),
      activeType,
      isAddingSusulan,
      susulanValidDate,
      lainItemDate,
      lainItemNote
    });

    if (rowIdsToPending.length > 0) {
      newBankRows = baseBankRows.map(r => {
        if (rowIdsToPending.includes(r.id)) {
          const updated = { ...r, status: 'pending' };
          delete updated.linkedTo;
          delete updated.matchedTo;
          return updated;
        }
        return r;
      });
      setBankRows(newBankRows);
    }

    typeData.activeItems = newItems;
    typeData.formData = newFormData;

    // Simpan ringkasan channel (3A) atau settlement, rombongan & perlokasi (IWM) untuk kebutuhan rekap & cetak
    const updatedDayData = {
      ...dayData,
      [activeTypeKey]: typeData,
      ...(transitModal.channelSummaries ? { rekon3aSummary: transitModal.channelSummaries } : {}),
      ...(transitModal.settlement ? { rekonIwmSettlement: transitModal.settlement } : {}),
      ...(transitModal.iwmDiskon && transitModal.iwmDiskon.length > 0 ? { rekonIwmRombongan: transitModal.iwmDiskon } : {}),
      ...(transitModal.iwmPerlokasi && transitModal.iwmPerlokasi.length > 0 ? { rekonIwmPerlokasi: transitModal.iwmPerlokasi } : {})
    };
    newReports[targetDate] = updatedDayData;

    if (targetDate !== reportDate) {
      setReportDate(targetDate);
    }
    setAllReports(newReports);
    saveToFirebaseDirectly(newReports, newBankRows);

    const is3a = transitModal.source === '3a';
    closeTransitModal();
    showToast(`Berhasil! Data dari Bot ${is3a ? '3A' : 'IWM'} telah disuntikkan dan otomatis digabungkan pada STSU.`);
  };

  const computedStsuNo = useMemo(() => {
    if (!reportDate) return ''; const [y, m, d] = reportDate.split('-'); const typeCode = activeType === 'lain' ? 'SU/L' : 'SU'; const seq = currentReport.sequence || '...'; return `${seq}/${d}/${m}/${typeCode}/${y}`;
  }, [reportDate, activeType, currentReport.sequence]);

  const availableItemsToAdd = useMemo(() => {
    if (!selectedCatToAdd) return []; const cat = categories.find(c => c.id === selectedCatToAdd); if (!cat) return [];
    const activeI = Array.isArray(currentReport.activeItems) ? currentReport.activeItems : [];

    const isAdded = (iId) => {
      if (activeType === 'utama') return activeI.some(a => a.catId === selectedCatToAdd && a.itemId === iId && !!a.isSusulan === isAddingSusulan && (a.validDate || '') === (susulanValidDate || '') && !a.itemNote);
      else return activeI.some(a => a.catId === selectedCatToAdd && a.itemId === iId && (a.itemDate || '') === (lainItemDate || '') && (a.itemNote || '') === (lainItemNote.trim() || ''));
    };
    if (!Array.isArray(cat.items) || cat.items.length === 0) return isAdded('direct') ? [] : [{ id: 'direct', name: cat.name }];
    return cat.items.filter(item => !isAdded(item.id));
  }, [selectedCatToAdd, categories, currentReport.activeItems, isAddingSusulan, susulanValidDate, activeType, lainItemDate, lainItemNote]);

  // Indeks O(1) mutasi bank berdasarkan ID & tanggal untuk mempercepat tampilan Input/Cetak
  const bankRowLookup = useMemo(() => {
    const byId = new Map();
    const byDate = new Map();
    const safeBankRows = Array.isArray(bankRows) ? bankRows : [];
    for (let i = 0; i < safeBankRows.length; i++) {
      const r = safeBankRows[i];
      if (!r) continue;
      if (r.id) byId.set(r.id, r);
      if (r.date) {
        if (!byDate.has(r.date)) byDate.set(r.date, []);
        byDate.get(r.date).push(r);
      }
    }
    return { byId, byDate };
  }, [bankRows]);

  const activeGroups = useMemo(() => {
    if (topLevelRoute !== 'operasional' || (activeTab !== 'input' && activeTab !== 'print')) return [];
    if (!Array.isArray(categories)) return [];
    const activeI = Array.isArray(currentReport.activeItems) ? currentReport.activeItems : [];
    const cForm = currentReport.formData || {};
    const safeBankRows = Array.isArray(bankRows) ? bankRows : [];
    const { byId: bankById, byDate: bankByDate } = bankRowLookup;
    const groups = [];

    const enrichItemAllocationsForDisplay = (ai) => {
      if (!ai) return ai;
      const itemKey = getActiveItemKey(ai.catId, ai.itemId || ai.id, ai.isSusulan, ai.validDate, ai.itemDate, ai.itemNote);
      const baseKey = `${ai.catId}_${ai.itemId || ai.id}`;
      const nominal = Number(cForm[itemKey] ?? cForm[baseKey] ?? ai.originBankAllocAmount ?? 0);

      if (Array.isArray(ai.bankAllocations) && ai.bankAllocations.length > 0) {
        const enrichedAllocs = ai.bankAllocations.map(ba => {
          if (!ba) return ba;
          let desc = ba.desc || ba.tenant || '';
          let matchedRow = null;
          if (!desc || desc === 'Mutasi Bank' || desc === 'Transaksi Sebelumnya' || !ba.tanggalSewa) {
            if (ba.bankRowId && ba.bankRowId !== 'prior_0') {
              matchedRow = bankById.get(ba.bankRowId) || null;
            }
            if (!matchedRow && ba.bankDate) {
              const dateCandidates = bankByDate.get(ba.bankDate) || [];
              matchedRow = dateCandidates.find(r => Number(r.amount) >= Number(ba.amount || 0)) || null;
            }
            if (matchedRow && (!desc || desc === 'Mutasi Bank' || desc === 'Transaksi Sebelumnya')) {
              desc = matchedRow.tenant
                ? (matchedRow.location && matchedRow.location !== matchedRow.tenant ? `${matchedRow.tenant} - ${matchedRow.location}` : matchedRow.tenant)
                : (matchedRow.description || (matchedRow.date ? `Mutasi (${matchedRow.date})` : 'Mutasi Bank'));
            }
          }
          return {
            ...ba,
            desc: desc || 'Mutasi Bank',
            tanggalSewa: ba.tanggalSewa || matchedRow?.tanggalSewa || ''
          };
        });
        return { ...ai, bankAllocations: enrichedAllocs };
      }

      // Jika item hanya punya 1 data namun belum memiliki array bankAllocations (data lama),
      // cari sumber mutasinya dari bankRows agar tetap tampil asal datanya
      const isAllocatedItem = ai.createdFromBank || ai.catId === 'cat_1' || activeType === 'lain' || ai.originBankRowId || ai.originBankDate;
      const hasBankLink = ai.bankMatched || ai.bankMatchRowId || ai.originBankRowId || ai.bankMatchDate || ai.originBankDate;
      if (isAllocatedItem && (hasBankLink || nominal > 0)) {
        const rowId = ai.originBankRowId || ai.bankMatchRowId || '';
        const bDate = ai.originBankDate || ai.bankMatchDate || '';
        let matchedRow = (rowId ? bankById.get(rowId) : null) || null;
        if (!matchedRow && bDate) {
          const dateCandidates = bankByDate.get(bDate) || [];
          matchedRow = dateCandidates.find(r => nominal <= 0 || Number(r.amount) >= nominal) || null;
        }
        if (!matchedRow) {
          matchedRow = safeBankRows.find(r =>
            r && Array.isArray(r.inputBaruAllocations) && r.inputBaruAllocations.some(a => a && a.date === reportDate && (a.itemKey === itemKey || a.itemKey === baseKey || a.itemId === (ai.itemId || ai.id)))
          ) || null;
        }

        if (matchedRow || hasBankLink) {
          const desc = matchedRow?.tenant
            ? (matchedRow.location && matchedRow.location !== matchedRow.tenant ? `${matchedRow.tenant} - ${matchedRow.location}` : matchedRow.tenant)
            : (ai.itemNote || matchedRow?.description || (bDate ? `Mutasi (${bDate})` : 'Mutasi Bank'));
          const allocAmount = nominal > 0 ? nominal : Number(matchedRow?.amount || 0);
          if (allocAmount > 0 || desc) {
            return {
              ...ai,
              bankAllocations: [{
                bankRowId: matchedRow?.id || rowId || 'prior_0',
                bankDate: matchedRow?.date || bDate || '',
                amount: allocAmount,
                desc,
                tenant: matchedRow?.tenant || '',
                location: matchedRow?.location || '',
                apiRefId: ai.apiRefId || matchedRow?.apiRefId || '',
                tanggalSewa: ai.tanggalSewa || matchedRow?.tanggalSewa || '',
                proofUrl: ai.proofUrl || matchedRow?.proofUrl || ''
              }]
            };
          }
        }
      }

      return ai;
    };

    const sortDisplayItems = (items, masterItems) => {
      items.sort((a, b) => {
        if (a.id === 'direct') return -1;
        if (b.id === 'direct') return 1;
        const idxA = masterItems ? masterItems.findIndex(i => i.id === a.id) : -1;
        const idxB = masterItems ? masterItems.findIndex(i => i.id === b.id) : -1;
        const posA = idxA !== -1 ? idxA : 999;
        const posB = idxB !== -1 ? idxB : 999;
        return posA - posB;
      });
      return items;
    };

    categories.forEach((cat, index) => {
      const itemsForCat = activeI.filter(ai => ai.catId === cat.id);
      if (itemsForCat.length === 0) return;
      if (activeType === 'utama') {
        const configsForCat = [];
        itemsForCat.forEach(ai => { const key = ai.isSusulan ? `susulan_${ai.validDate}` : 'normal'; if (!configsForCat.find(c => c.key === key)) configsForCat.push({ key, isSusulan: !!ai.isSusulan, validDate: ai.validDate }); });
        configsForCat.forEach(config => {
          let displayItems = itemsForCat.filter(ai => !!ai.isSusulan === config.isSusulan && (ai.validDate || '') === (config.validDate || '')).map(ai => {
            const enriched = enrichItemAllocationsForDisplay(ai);
            const actualItemId = enriched.itemId || enriched.id || 'direct';
            if (actualItemId === 'direct') return { ...enriched, id: 'direct', name: cat.name, itemNote: enriched.itemNote };
            const found = cat.items?.find(i => i.id === actualItemId);
            return { ...enriched, id: actualItemId, name: found ? found.name : (enriched.name || cat.name || 'Item'), itemNote: enriched.itemNote };
          });
          displayItems = sortDisplayItems(displayItems, cat.items);
          groups.push({ groupId: `${cat.id}_${config.key}`, catId: cat.id, name: cat.name, isSusulan: config.isSusulan, validDate: config.validDate, activeItems: displayItems, catIndex: index });
        });
      } else {
        const configsForCat = [];
        itemsForCat.forEach(ai => { const key = `${ai.itemDate ? `date_${ai.itemDate}` : 'nodate'}_note_${ai.itemNote ? ai.itemNote.trim() : ''}`; if (!configsForCat.find(c => c.key === key)) configsForCat.push({ key, itemDate: ai.itemDate, itemNote: ai.itemNote ? ai.itemNote.trim() : '' }); });
        configsForCat.forEach(config => {
          let displayItems = itemsForCat.filter(ai => (ai.itemDate || '') === (config.itemDate || '') && (ai.itemNote ? ai.itemNote.trim() : '') === config.itemNote).map(ai => {
            const enriched = enrichItemAllocationsForDisplay(ai);
            const actualItemId = enriched.itemId || enriched.id || 'direct';
            if (actualItemId === 'direct') return { ...enriched, id: 'direct', name: cat.name, itemNote: enriched.itemNote };
            const found = cat.items?.find(i => i.id === actualItemId);
            return { ...enriched, id: actualItemId, name: found ? found.name : (enriched.name || cat.name || 'Item'), itemNote: enriched.itemNote };
          });
          displayItems = sortDisplayItems(displayItems, cat.items);
          groups.push({ groupId: `${cat.id}_${config.key}`, catId: cat.id, name: cat.name, isSusulan: false, itemDate: config.itemDate, itemNote: config.itemNote, activeItems: displayItems, catIndex: index });
        });
      }
    });
    groups.sort((a, b) => {
      if (activeType === 'utama') { if (!a.isSusulan && b.isSusulan) return -1; if (a.isSusulan && !b.isSusulan) return 1; if (a.isSusulan && b.isSusulan && a.validDate !== b.validDate) return (a.validDate || '').localeCompare(b.validDate || ''); }
      else { if (a.catIndex !== b.catIndex) return a.catIndex - b.catIndex; if (a.itemDate !== b.itemDate) return (a.itemDate || '').localeCompare(b.itemDate || ''); if (a.itemNote !== b.itemNote) return (a.itemNote || '').localeCompare(b.itemNote || ''); }
      return a.catIndex - b.catIndex;
    });
    return groups;
  }, [topLevelRoute, activeTab, categories, currentReport.activeItems, currentReport.formData, bankRows, bankRowLookup, reportDate, activeType]);

  const { subtotals, grandTotal } = useMemo(() => {
    let gt = 0; const subs = {}; const cForm = currentReport.formData || {};
    activeGroups.forEach(group => {
      let sub = 0;
      group.activeItems.forEach(item => {
        sub += Number(cForm[getActiveItemKey(group.catId, item.id, group.isSusulan, group.validDate, group.itemDate, item.itemNote)]) || 0;
      });
      subs[group.groupId] = sub;
      gt += sub;
    });
    return { subtotals: subs, grandTotal: gt };
  }, [currentReport.formData, activeGroups]);

  const addCategory = () => {
    const newCats = [...(categories || []), { id: `cat_${Date.now()}`, name: 'Kategori Baru', type: 'utama', items: [] }];
    saveState({ categories: newCats }, { immediate: true, showToastMessage: 'Kategori baru berhasil dibuat!' });
  };
  const updateCategory = (catId, key, value) => {
    const newCats = (categories || []).map(c => c.id === catId ? { ...c, [key]: value } : c);
    saveState({ categories: newCats }, { immediate: false });
  };
  const deleteCategory = (catId) => {
    showConfirm('Hapus kategori ini? Data lama tidak akan hilang, tapi kategori tidak bisa dipilih lagi.', () => {
      const newCats = (categories || []).filter(c => c.id !== catId);
      saveState({ categories: newCats }, { immediate: true, showToastMessage: 'Kategori berhasil dihapus!' });
    });
  };
  const moveCategory = (index, direction) => {
    const newCats = [...(categories || [])];
    if (direction === 'up' && index > 0) [newCats[index - 1], newCats[index]] = [newCats[index], newCats[index - 1]];
    else if (direction === 'down' && index < newCats.length - 1) [newCats[index + 1], newCats[index]] = [newCats[index], newCats[index + 1]];
    saveState({ categories: newCats }, { immediate: true });
  };

  const addItem = (catId) => {
    const newCats = (categories || []).map(c => c.id === catId ? { ...c, items: [...(c.items || []), { id: `item_${Date.now()}`, name: 'Item Baru' }] } : c);
    saveState({ categories: newCats }, { immediate: true, showToastMessage: 'Sub-kategori berhasil ditambahkan!' });
  };
  const updateItemName = (catId, itemId, newName) => {
    const newCats = (categories || []).map(c => c.id === catId ? { ...c, items: (c.items || []).map(i => i.id === itemId ? { ...i, name: newName } : i) } : c);
    saveState({ categories: newCats }, { immediate: false });
  };
  const deleteItem = (catId, itemId) => {
    const newCats = (categories || []).map(c => c.id === catId ? { ...c, items: (c.items || []).filter(i => i.id !== itemId) } : c);
    saveState({ categories: newCats }, { immediate: true, showToastMessage: 'Sub-kategori berhasil dihapus!' });
  };
  const moveItem = (catId, itemIndex, direction) => {
    const newCats = [...(categories || [])];
    const catIndex = newCats.findIndex(c => c.id === catId);
    if (catIndex > -1) {
      const newItems = [...(newCats[catIndex].items || [])];
      if (direction === 'up' && itemIndex > 0) [newItems[itemIndex - 1], newItems[itemIndex]] = [newItems[itemIndex], newItems[itemIndex - 1]];
      else if (direction === 'down' && itemIndex < newItems.length - 1) [newItems[itemIndex + 1], newItems[itemIndex]] = [newItems[itemIndex], newItems[itemIndex + 1]];
      newCats[catIndex] = { ...newCats[catIndex], items: newItems };
      saveState({ categories: newCats }, { immediate: true });
    }
  };

  const handleUpdateSignatures = (newSigs, opts = {}) => {
    saveState(
      { signatures: newSigs },
      {
        immediate: Boolean(opts?.immediate),
        showToastMessage: opts?.immediate ? 'Pengaturan pejabat penandatangan / Jadwal Plh. berhasil disimpan!' : null
      }
    );
  };



  const handlePrint = () => { if (typeof window !== 'undefined') window.print(); };
  const handleDownloadPDF = async (customFilename) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const element = document.getElementById('printable-area');
    if (!element) return;
    if (!window.html2pdf) {
      showConfirm("Modul pembuat PDF sedang dimuat oleh sistem. Mohon tunggu 3 detik lalu coba tekan lagi.", null);
      return;
    }

    const fn = typeof customFilename === 'string' && customFilename
      ? customFilename
      : `Laporan_STSU_${activeType.toUpperCase()}${activeType === 'lain' ? `_Dok${activeLainIndex}` : ''}_${reportDate}.pdf`;

    setPdfLoading(true);
    try {
      const portraitSheet = element.querySelector('.rekon-portrait-sheet');
      const landscapeSheet = element.querySelector('.print-landscape-lembar2');

      // Khusus Format STSU & Rekon Channel: ekspor tepat 2 halaman (Hal 1 Portrait + Hal 2 Landscape)
      if (element.classList.contains('rekon-channel-printable') && portraitSheet && landscapeSheet) {
        const renderSheetCanvas = async (node, captureWidthPx) => {
          const worker = window.html2pdf()
            .set({
              image: { type: 'jpeg', quality: 0.98 },
              html2canvas: {
                scale: 2,
                useCORS: true,
                windowWidth: captureWidthPx,
                onclone: (clonedDoc) => {
                  clonedDoc.querySelectorAll('.rekon-portrait-sheet, .print-landscape-lembar2').forEach((el) => {
                    el.style.minHeight = '0';
                    el.style.height = 'auto';
                    el.style.boxShadow = 'none';
                    el.style.border = 'none';
                    el.style.margin = '0';
                    el.style.padding = '0';
                    el.style.width = `${captureWidthPx}px`;
                    el.style.maxWidth = 'none';
                  });
                }
              }
            })
            .from(node);
          const canvas = await worker.toCanvas().get('canvas');
          return {
            dataUrl: canvas.toDataURL('image/jpeg', 0.98),
            width: canvas.width,
            height: canvas.height
          };
        };

        const img1 = await renderSheetCanvas(portraitSheet, 794);
        const img2 = await renderSheetCanvas(landscapeSheet, 1122);

        const seedEl = document.createElement('div');
        seedEl.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;background:#fff;';
        document.body.appendChild(seedEl);
        let pdf;
        try {
          pdf = await window.html2pdf()
            .set({ jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } })
            .from(seedEl)
            .toPdf()
            .get('pdf');
        } finally {
          document.body.removeChild(seedEl);
        }

        // Halaman 1: Portrait A4
        const pW = 210;
        const pH = 297;
        const mTop1 = 12;
        const mSide1 = 14;
        const ratio1 = Math.min((pW - mSide1 * 2) / img1.width, (pH - mTop1 - 10) / img1.height);
        const w1 = img1.width * ratio1;
        const h1 = img1.height * ratio1;
        pdf.addImage(img1.dataUrl, 'JPEG', (pW - w1) / 2, mTop1, w1, h1);

        // Halaman 2: Landscape A4
        pdf.addPage('a4', 'landscape');
        const lW = 297;
        const lH = 210;
        const mTop2 = 8;
        const mSide2 = 10;
        const ratio2 = Math.min((lW - mSide2 * 2) / img2.width, (lH - mTop2 * 2) / img2.height);
        const w2 = img2.width * ratio2;
        const h2 = img2.height * ratio2;
        pdf.addImage(img2.dataUrl, 'JPEG', (lW - w2) / 2, mTop2, w2, h2);

        pdf.save(fn);
      } else if (element.classList.contains('rekon-rombongan-sheet')) {
        await window.html2pdf()
          .set({
            margin: [8, 10, 8, 10],
            filename: fn,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
          })
          .from(element)
          .save();
      } else {
        await window.html2pdf()
          .set({
            margin: [10, 10, 10, 10],
            filename: fn,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
          })
          .from(element)
          .save();
      }
    } catch (err) {
      console.error('Error generating PDF:', err);
    } finally {
      setPdfLoading(false);
    }
  };





  if (!authReady) return <div className="min-h-screen flex items-center justify-center bg-gray-100 text-gray-500 font-bold">Memuat Sistem Keamanan...</div>;
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-green-700 to-green-900 p-4">
        <div className="bg-white p-8 rounded-3xl shadow-2xl w-full max-w-md animate-in fade-in zoom-in duration-300">
          <div className="flex justify-center mb-6">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center shadow-inner"><Lock size={32} className="text-green-600" /></div>
          </div>
          <h1 className="text-2xl font-black text-center text-gray-800 mb-2">Sistem Rekap STSU</h1>
          <p className="text-center text-gray-500 text-sm mb-8">Silakan login untuk mengakses brankas data STSU.</p>
          {loginError && <div className="bg-red-50 text-red-600 p-3 rounded-lg text-sm mb-6 flex items-center gap-2 border border-red-100"><AlertCircle size={18} className="shrink-0" /> {safeString(loginError)}</div>}
          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Email / Username</label>
              <input
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={loginLockSec > 0}
                className="w-full bg-gray-50 border border-gray-300 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-green-500 focus:bg-white disabled:opacity-60 transition-all font-medium"
                placeholder="kasir@stsu.com"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-gray-600 uppercase mb-1">Password</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loginLockSec > 0}
                  className="w-full bg-gray-50 border border-gray-300 rounded-xl pl-4 pr-11 py-3 outline-none focus:ring-2 focus:ring-green-500 focus:bg-white disabled:opacity-60 transition-all font-medium"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <button
              type="submit"
              disabled={isLoggingIn || loginLockSec > 0}
              className="w-full bg-green-600 hover:bg-green-700 text-white font-bold py-3.5 rounded-xl transition-all shadow-md mt-2 disabled:bg-gray-400 disabled:cursor-not-allowed"
            >
              {loginLockSec > 0
                ? `Login Dikunci Sementara (${loginLockSec} dtk)`
                : isLoggingIn
                  ? 'Memeriksa Kredensial...'
                  : 'Masuk ke Aplikasi'}
            </button>
            <div className="pt-2 flex items-center justify-center gap-1.5 text-[11px] text-gray-400 font-medium">
              <ShieldCheck size={14} className="text-green-600 shrink-0" />
              <span>Dilindungi Anti Brute-Force &amp; Auto-Logout Idle 30 Menit</span>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (!dbReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-green-800 to-green-950 text-white p-4">
        <div className="bg-white/10 backdrop-blur-md border border-white/20 p-8 rounded-3xl shadow-2xl flex flex-col items-center max-w-sm w-full text-center animate-in fade-in zoom-in duration-300">
          <div className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mb-4 text-emerald-300 animate-pulse">
            <Cloud size={36} />
          </div>
          <h2 className="text-xl font-black mb-1 tracking-tight">Menghubungkan ke Cloud...</h2>
          <p className="text-xs text-green-100/80 mb-4">Memuat data terpusat real-time Taman Margasatwa Ragunan</p>
          <div className="flex items-center gap-2 text-xs text-emerald-300 bg-white/10 px-3.5 py-1.5 rounded-full font-mono font-medium">
            <RefreshCw size={13} className="animate-spin" /> Sinkronisasi Database Pusat
          </div>
        </div>
      </div>
    );
  }

  // Portal Eksklusif Read-Only untuk Bagian Keuangan (usertmr@ragunanzoo.com)
  if (isFinanceViewer) {
    return (
      <div className="min-h-screen bg-slate-100 text-gray-800 font-sans">
        {saveToast.show && (
          <div className="fixed top-20 right-4 sm:right-10 z-[9999] bg-green-600 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-5 duration-300">
            <CheckCircle size={20} /> <div className="font-bold text-sm">{safeString(saveToast.message)}</div>
          </div>
        )}
        <ActionModals
          confirmDialog={confirmDialog}
          setConfirmDialog={setConfirmDialog}
          editNoteModal={editNoteModal}
          setEditNoteModal={setEditNoteModal}
          isGeneratingUraian={false}
          setIsGeneratingUraian={() => {}}
          callGeminiAPI={() => {}}
          saveEditedNote={() => {}}
          resetDialog={{ isOpen: false, password: '', error: '', isVerifying: false }}
          setResetDialog={() => {}}
          handleConfirmReset={() => {}}
          activeType="utama"
        />
        <Suspense
          fallback={
            <div className="min-h-screen flex items-center justify-center p-8 text-sm font-bold text-gray-500 gap-2">
              <RefreshCw size={18} className="animate-spin text-emerald-600" /> Memuat Dashboard Bagian Keuangan...
            </div>
          }
        >
          <FinanceDashboardView
            user={user}
            syncStatus={syncStatus}
            onRefreshCloud={() => pullLatestFromCloud(true)}
            onLogout={handleLogout}
            excelReportMonth={excelReportMonth}
            setExcelReportMonth={setExcelReportMonth}
            selectedReportType={selectedReportType}
            setSelectedReportType={setSelectedReportType}
            reportCategories={reportCategories}
            allReports={allReports}
            categories={categories}
            bankRows={bankRows}
            rekonOfficerName={rekonOfficerName}
            currentReport={currentReport}
            signatures={signatures}
            closedMonths={closedMonths}
            realisasiTargets={targets?._realisasiByYear || {}}
            realisasiTargetLocks={targets?._realisasiLockByYear || {}}
          />
        </Suspense>
      </div>
    );
  }

  return (
    <div className="app-root-shell min-h-screen bg-gray-100 text-gray-800 font-sans pb-36 relative print:pb-0 print:min-h-0 print:bg-white">
      <style>{`
        @media print {
          html, body { background-color: white !important; margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; }
          .app-root-shell, .app-route-shell { min-height: 0 !important; height: auto !important; padding-bottom: 0 !important; margin: 0 !important; display: block !important; background-color: white !important; }
          .no-print { display: none !important; }
          ${printMode === 'ncr' ? `
            /* KERTAS A5 LANDSCAPE (MENDATAR) UNTUK DOT MATRIX */
            @page { size: 210mm 148mm; margin: 0; }
            .print-container { 
              width: 210mm; 
              height: 148mm; 
              margin: 0; 
              padding: 0; 
              font-family: 'Courier New', Courier, monospace !important; 
              color: black; 
              box-shadow: none !important; 
              border: none !important; 
              overflow: hidden;
              position: relative;
            }
          ` : `
            .print-container:not(.pemasaran-sheet) { width: 100%; max-width: 100%; margin: 0; padding: 0; font-family: 'Times New Roman', Times, serif; font-size: 11pt; color: black; box-shadow: none !important; border: none !important; }
            @page { margin: 20mm 15mm 10mm 15mm; }
          `}
        }
        /* Sticky Column for Excel Report */
        .sticky-col { position: sticky; left: 0; background-color: white; z-index: 10; border-right: 2px solid #e5e7eb; }
      `}</style>

      {saveToast.show && (
        <div className="fixed top-20 right-4 sm:right-10 z-[9999] bg-green-600 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-top-5 duration-300">
          <CheckCircle size={20} /> <div className="font-bold text-sm">{safeString(saveToast.message)}</div>
        </div>
      )}

      <Suspense
        fallback={
          <div className="min-h-[45vh] flex items-center justify-center p-8 text-sm font-bold text-gray-500 gap-2">
            <RefreshCw size={18} className="animate-spin text-green-600" /> Memuat modul...
          </div>
        }
      >
      <TransitModal
        transitModal={transitModal}
        closeTransitModal={closeTransitModal}
        executeFetchData={executeFetchData}
        confirmTransitInjection={confirmTransitInjection}
        updateTransitMapping={updateTransitMapping}
        setTransitModal={setTransitModal}
        currentReport={currentReport}
        categories={categories}
        activeType={activeType}
        formatTanggalPopUp={formatTanggalPopUp}
        formatRp={formatRp}
        safeString={safeString}
      />

      {/* 🔴 MODAL AKSI (KONFIRMASI, EDIT URAIAN, RESET) */}
      <ActionModals
        confirmDialog={confirmDialog}
        setConfirmDialog={setConfirmDialog}
        editNoteModal={editNoteModal}
        setEditNoteModal={setEditNoteModal}
        isGeneratingUraian={isGeneratingUraian}
        setIsGeneratingUraian={setIsGeneratingUraian}
        callGeminiAPI={callGeminiAPI}
        saveEditedNote={saveEditedNote}
        resetDialog={resetDialog}
        setResetDialog={setResetDialog}
        handleConfirmReset={handleConfirmReset}
        activeType={activeType}
      />

      {topLevelRoute === 'home' && (
        <div className="min-h-[90vh] flex flex-col items-center justify-center p-4">
          <h1 className="text-5xl font-black text-gray-800 mb-2 text-center drop-shadow-sm">Master Menu Admin</h1>
          <p className="text-gray-500 mb-12 text-center font-medium">Sistem Informasi Manajemen Pendapatan Taman Margasatwa Ragunan</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-5xl">
            <button onClick={() => setTopLevelRoute('target')} className="bg-white p-8 rounded-[2rem] shadow-sm border border-gray-200 hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 flex flex-col items-center text-center gap-6 group overflow-hidden">
              <div className="w-24 h-24 rounded-3xl bg-amber-50 text-amber-500 flex items-center justify-center group-hover:scale-110 group-hover:bg-amber-500 group-hover:text-white transition-all duration-300 shadow-inner"><Sparkles size={48} /></div>
              <div>
                <h3 className="font-black text-gray-800 text-2xl mb-2">Target Pendapatan</h3>
                <p className="text-sm text-gray-500">Manajemen master target pendapatan & pembagian cerdas AI otomatis.</p>
              </div>
            </button>

            <button onClick={() => setTopLevelRoute('operasional')} className="bg-white p-8 rounded-[2rem] shadow-sm border border-gray-200 hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 flex flex-col items-center text-center gap-6 group overflow-hidden">
              <div className="w-24 h-24 rounded-3xl bg-green-50 text-green-500 flex items-center justify-center group-hover:scale-110 group-hover:bg-green-500 group-hover:text-white transition-all duration-300 shadow-inner"><Edit size={48} /></div>
              <div>
                <h3 className="font-black text-gray-800 text-2xl mb-2">Input Harian</h3>
                <p className="text-sm text-gray-500">Sistem input transaksi STSU, pencetakan resi NCR, & sinkronisasi bot mutasi.</p>
              </div>
            </button>

            <button onClick={() => setTopLevelRoute('dashboard')} className="bg-white p-8 rounded-[2rem] shadow-sm border border-gray-200 hover:shadow-2xl hover:-translate-y-2 transition-all duration-300 flex flex-col items-center text-center gap-6 group overflow-hidden">
              <div className="w-24 h-24 rounded-3xl bg-blue-50 text-blue-500 flex items-center justify-center group-hover:scale-110 group-hover:bg-blue-500 group-hover:text-white transition-all duration-300 shadow-inner"><FileText size={48} /></div>
              <div>
                <h3 className="font-black text-gray-800 text-2xl mb-2">Pusat Laporan</h3>
                <p className="text-sm text-gray-500">Visualisasi pencapaian, rekapitulasi performa, dan dashboard analitik data.</p>
              </div>
            </button>
          </div>

          <div className="mt-16 text-center text-xs text-gray-400 font-medium">
            <p>Logged in as: {user?.email}</p>
            <button onClick={handleLogout} className="mt-4 text-red-500 hover:text-red-700 flex items-center justify-center gap-1 mx-auto bg-red-50 px-3 py-1.5 rounded-full"><LogOut size={14} /> Keluar Aplikasi</button>
          </div>
        </div>
      )}

      {topLevelRoute !== 'home' && (
        <div className="app-route-shell w-full flex flex-col min-h-screen print:min-h-0 print:block">
          {/* Top Bar for Back Navigation */}
          <div className="bg-white border-b border-gray-200 px-4 py-3 flex justify-between items-center sticky top-0 z-[60] no-print shadow-sm">
            <button onClick={() => setTopLevelRoute('home')} className="flex items-center gap-2 text-sm font-bold text-gray-600 hover:text-green-700 bg-gray-50 hover:bg-green-50 border border-gray-200 hover:border-green-200 px-4 py-2 rounded-lg transition-colors">
              <ChevronLeft size={18} /> Kembali ke Menu Utama
            </button>
            <div className="font-black text-gray-800 hidden sm:flex items-center gap-2 text-lg">
              {topLevelRoute === 'operasional' ? <><Edit className="text-green-600" size={24} /> Operasional Harian</> : topLevelRoute === 'target' ? <><Sparkles className="text-amber-500" size={24} /> Target Pendapatan</> : <><FileText className="text-blue-500" size={24} /> Pusat Laporan</>}
            </div>
          </div>

          {topLevelRoute === 'target' && (
            <div className="max-w-7xl mx-auto px-4 py-6 w-full animate-in fade-in slide-in-from-bottom-4">
              <ErrorBoundary onGoHome={() => setTopLevelRoute('home')}>
                <TargetManager
                  categories={categories}
                  allReports={allReports}
                  targets={targets}
                  setTargets={setTargets}
                  realisasiTargets={targets?._realisasiByYear || {}}
                  realisasiTargetLocks={targets?._realisasiLockByYear || {}}
                  onSaveRealisasiTargets={(yearKey, yearTargets, lockPayload) => {
                    const prevTargets = stateRef.current.targets || {};
                    const nextTargets = {
                      ...prevTargets,
                      _realisasiByYear: {
                        ...(prevTargets._realisasiByYear || {}),
                        [String(yearKey)]: yearTargets
                      },
                      ...(lockPayload
                        ? {
                            _realisasiLockByYear: {
                              ...(prevTargets._realisasiLockByYear || {}),
                              [String(yearKey)]: lockPayload
                            }
                          }
                        : {})
                    };
                    saveState({ targets: nextTargets }, {
                      immediate: true,
                      showToastMessage: lockPayload?.locked
                        ? `Target ${lockPayload.revisionType || 'APBD'} Tahun ${yearKey} disimpan & DIKUNCI di Cloud!`
                        : `Target / Rencana APBD Tahun ${yearKey} berhasil disimpan ke Cloud!`
                    });
                  }}
                  onUpdateRealisasiTargetLock={(yearKey, lockPayload) => {
                    const prevTargets = stateRef.current.targets || {};
                    const nextTargets = {
                      ...prevTargets,
                      _realisasiLockByYear: {
                        ...(prevTargets._realisasiLockByYear || {}),
                        [String(yearKey)]: lockPayload
                      }
                    };
                    saveState({ targets: nextTargets }, {
                      immediate: true,
                      showToastMessage: lockPayload?.locked
                        ? `Target ${lockPayload.revisionType || 'APBD'} Tahun ${yearKey} berhasil DIKUNCI di Cloud!`
                        : `Kunci target Tahun ${yearKey} dibuka — siap untuk revisi APBD-P.`
                    });
                  }}
                  onOpenRealisasiReport={() => {
                    setDashboardTab('rekap');
                    setSelectedReportType('realisasi_pendapatan');
                    setTopLevelRoute('dashboard');
                  }}
                  formatRp={formatRp}
                />
              </ErrorBoundary>
            </div>
          )}

          {topLevelRoute === 'operasional' && (
            <>
              <nav className="bg-green-700 text-white shadow-md sticky top-[60px] z-50 shrink-0 no-print">
                <div className="max-w-6xl mx-auto px-4 flex justify-between items-center h-16">
                  <div className="font-bold text-lg flex items-center gap-2 mr-4 shrink-0">
                    <Calculator size={24} /> <span className="hidden lg:inline">Sistem Rekap STSU</span>
                    <div
                      className="ml-0 sm:ml-4 flex items-center gap-1.5 text-[10px] sm:text-xs font-bold px-2.5 py-1 bg-green-900/60 border border-green-500/40 rounded-lg shadow-inner select-none"
                      title={syncStatus === 'synced' ? 'Semua data tersimpan otomatis di Database Cloud Pusat' : syncStatus === 'syncing' ? 'Menyinkronkan ke Cloud...' : 'Koneksi Offline'}
                    >
                      {syncStatus === 'syncing' ? (
                        <>
                          <RefreshCw className="animate-spin text-amber-300" size={13} />
                          <span className="hidden md:inline text-amber-200">Menyimpan...</span>
                        </>
                      ) : syncStatus === 'synced' ? (
                        <>
                          <Cloud size={13} className="text-emerald-300" />
                          <span className="hidden md:inline text-emerald-100">Tersimpan di Cloud</span>
                        </>
                      ) : (
                        <>
                          <CloudOff size={13} className="text-red-300" />
                          <span className="hidden md:inline text-red-200">Mode Offline</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex space-x-1 sm:space-x-2 shrink-0 overflow-x-auto no-scrollbar items-center">
                    <button onClick={() => handleTabSwitch('kalender')} className={`px-2 sm:px-3 py-2 rounded-md text-sm font-medium flex items-center gap-1.5 ${activeTab === 'kalender' ? 'bg-green-800' : 'hover:bg-green-600'}`}><Calendar size={18} /> <span className="hidden md:inline">Kalender</span></button>
                    <button onClick={() => handleTabSwitch('input')} className={`px-2 sm:px-3 py-2 rounded-md text-sm font-medium flex items-center gap-1.5 ${activeTab === 'input' ? 'bg-green-800' : 'hover:bg-green-600'}`}><Edit size={18} /> <span className="hidden md:inline">Input</span></button>
                    <button onClick={() => handleTabSwitch('rekonBank')} className={`px-2 sm:px-3 py-2 rounded-md text-sm font-medium flex items-center gap-1.5 ${activeTab === 'rekonBank' ? 'bg-green-800' : 'hover:bg-green-600'}`}><Database size={18} /> <span className="hidden md:inline">Rekon Bank</span></button>
                    <button onClick={() => handleTabSwitch('settings')} className={`px-2 sm:px-3 py-2 rounded-md text-sm font-medium flex items-center gap-1.5 ${activeTab === 'settings' ? 'bg-green-800' : 'hover:bg-green-600'}`}><Settings size={18} /> <span className="hidden md:inline">Master</span></button>
                    <button onClick={() => handleTabSwitch('print')} className={`px-2 sm:px-3 py-2 rounded-md text-sm font-medium flex items-center gap-1.5 ${activeTab === 'print' ? 'bg-green-800' : 'hover:bg-green-600'}`}><FileText size={18} /> <span className="hidden md:inline">Cetak</span></button>

                    <div className="pl-2 border-l border-green-600 ml-1 flex items-center gap-2">
                      <span className="text-xs font-bold bg-green-800 px-2 py-1 rounded-md capitalize hidden sm:block">
                        Hi, {user?.email ? user.email.split('@')[0] : 'User'}
                      </span>
                      <button onClick={handleLogout} className="px-2 py-2 rounded-md text-sm font-medium flex items-center gap-1.5 hover:bg-red-600 transition-colors" title="Keluar Akun"><LogOut size={18} /></button>
                    </div>
                  </div>
                </div>
              </nav>

              {/* ============================================================== */}
              {/* 🔴 TAB: KALENDER */}
              {/* ============================================================== */}
              <ErrorBoundary onReset={() => setActiveTab('kalender')}>
                <KalenderTab
                  activeTab={activeTab}
                  allReports={allReports}
                  categories={categories}
                  reportDate={reportDate}
                  closedMonths={closedMonths}
                  isMonthClosed={isMonthClosed}
                  onSelectDay={({ dateStr, type, lainIndex }) => {
                    handleDateChange(dateStr);
                    if (type) setActiveType(type);
                    if (lainIndex !== undefined) setActiveLainIndex(lainIndex);
                    setActiveTab('input');
                    setTopLevelRoute('operasional');
                  }}
                />
              </ErrorBoundary>

              {activeTab === 'rekonBank' && (
                <div className="no-print w-full bg-gray-50 min-h-screen">
                  <RekonBankTab
                    syncStatus={syncStatus}
                    onRefreshCloud={handleManualSync}
                    closedMonths={closedMonths}
                    isMonthClosed={isMonthClosed}
                    focusDateRequest={rekonBankFocusRequest}
                    bankRows={bankRows}
                    setBankRows={setBankRows}
                    allReports={allReports}
                    formatRp={formatRp}
                    safeString={safeString}
                    categories={categories}
                    onSaveBankRows={async (newBankRows) => {
                      const baseReports = stateRef.current.allReports;
                      setBankRows(newBankRows);
                      await saveToFirebaseDirectly(baseReports, newBankRows);
                      showToast(`Berhasil menyimpan ${newBankRows.length} data mutasi bank ke Cloud!`);
                    }}
                    onSaveRekon={(bankRow, allocations, apis) => {
                      const safeApis = Array.isArray(apis) ? apis : [];
                      // 1. Format Tanggal
                      let ymd = new Date().toISOString().split('T')[0];
                      try {
                        const cleanStr = (bankRow.date || '').replace(/WIB|WITA|WIT/i, '').trim();
                        const d = new Date(cleanStr);
                        if (!isNaN(d.getTime())) {
                          const y = d.getFullYear();
                          const m = String(d.getMonth() + 1).padStart(2, '0');
                          const day = String(d.getDate()).padStart(2, '0');
                          ymd = `${y}-${m}-${day}`;
                        }
                      } catch (e) { }

                      const distinctTargetDates = [...new Set(allocations.map(a => a.targetDate || ymd).filter(Boolean))];
                      const primaryTargetDate = distinctTargetDates[0] || ymd;

                      if (isMonthClosed(primaryTargetDate) || isMonthClosed(ymd) || isMonthClosed(bankRow?.date) || distinctTargetDates.some(d => isMonthClosed(d))) {
                        alert('Periode tanggal yang dipilih atau mutasi bank telah TUTUP BUKU. Tidak dapat menambah atau mengalokasikan data ke periode yang terkunci.');
                        return;
                      }

                      // Compute target summary for bankRows
                      let targetSummary = allocations.map(a => {
                        let n = '';
                        if (a.categoryId) {
                          const cat = categories.find(c => c.id === a.categoryId);
                          if (cat) n += cat.name;
                        }
                        return `${n} (Rp ${formatRp(a.amount)})`;
                      }).join(', ');

                      try {
                        const baseReports = stateRef.current.allReports;
                        const affectedAllocDates = Array.from(
                          new Set(
                            allocations
                              .map((a) => a.date || (bankRow.date ? bankRow.date : reportDate))
                              .filter(Boolean)
                          )
                        );
                        const newReports = cloneReportDates(baseReports, affectedAllocDates);
                        const createdAllocationsSummary = [];

                        const baseBankRows = ensureBankRowIds(stateRef.current.bankRows);
                        let targetIndex = baseBankRows.findIndex(r =>
                          bankRow.id && r.id && r.id === bankRow.id
                        );
                        if (targetIndex < 0) {
                          targetIndex = baseBankRows.findIndex(r =>
                            r.date === bankRow.date && Number(r.amount) === Number(bankRow.amount) && (r.description || '').trim() === (bankRow.description || '').trim()
                          );
                        }
                        if (targetIndex < 0) {
                          targetIndex = baseBankRows.findIndex(r =>
                            r.date === bankRow.date && Number(r.amount) === Number(bankRow.amount)
                          );
                        }
                        const effectiveRowId = (targetIndex >= 0 && baseBankRows[targetIndex].id)
                          ? baseBankRows[targetIndex].id
                          : (bankRow.id || `bank_${Date.now()}`);

                        // Ambil info penyewa & tanggal sewa bersama dari pecahan yang memilih bukti API
                        // (berguna saat 1 transfer gabungan dipecah mis. Fasilitas Tempat + Listrik)
                        const sharedSiblingInfo = allocations.reduce((found, a) => {
                          if (found) return found;
                          const aApi = safeApis.find(x => String(x.id) === String(a.apiRefId));
                          const tName = a.tenant || (aApi ? (aApi.nama_penyewa || aApi.namaPerusahaan || '') : '');
                          if (tName) {
                            return {
                              tenant: tName,
                              location: a.location || (aApi ? (aApi.lokasi_sewa || aApi.namaProduk || '') : ''),
                              tanggalSewa: a.tanggalSewa || aApi?.tanggal_sewa || aApi?.tanggalPemakaian || ''
                            };
                          }
                          return null;
                        }, null);

                        allocations.forEach(alloc => {
                          const allocYmd = alloc.targetDate || ymd;
                          if (!newReports[allocYmd]) {
                            newReports[allocYmd] = {};
                          }
                          const dayData = newReports[allocYmd];

                          const cat = categories.find(c => c.id === alloc.categoryId);
                          if (!cat) return; // Kategori wajib

                          let theItemId = alloc.itemId;
                          if (!theItemId || !cat.items || cat.items.length === 0) {
                            theItemId = 'direct';
                          }

                          let docKey = 'utama';
                          if (cat.type === 'lain') {
                            let targetIndexDoc = 1;
                            while (true) {
                              const candidateKey = targetIndexDoc === 1 ? 'lain' : `lain_${targetIndexDoc}`;
                              const candidateDoc = dayData[candidateKey];

                              if (!candidateDoc || !Array.isArray(candidateDoc.activeItems) || candidateDoc.activeItems.length === 0) {
                                docKey = candidateKey;
                                break;
                              }

                              const allSameCategory = candidateDoc.activeItems.every(i => i.catId === cat.id);

                              if (allSameCategory) {
                                docKey = candidateKey;
                                break;
                              }

                              targetIndexDoc++;
                            }
                          }

                          if (!dayData[docKey]) {
                            dayData[docKey] = { sequence: '', signatureDate: allocYmd, activeItems: [], formData: {} };
                          }
                          if (!dayData[docKey].formData) dayData[docKey].formData = {};
                          if (!Array.isArray(dayData[docKey].activeItems)) dayData[docKey].activeItems = [];

                          const typeData = dayData[docKey];

                          const apiItem = alloc.apiRefId ? safeApis.find(a => String(a.id) === String(alloc.apiRefId)) : null;
                          const rawProofUrl = resolvePreferredSavedProofUrl(alloc.proofUrl, apiItem) || bankRow.proofUrl || '';
                          const isBase64Proof = (typeof rawProofUrl === 'string' && rawProofUrl.startsWith('data:image'));
                          // Untuk menjaga performa dan batas 1MB Firestore, URL base64 disimpan pada mutasi bank saja
                          const cleanProofUrl = isBase64Proof ? '' : rawProofUrl;

                          const ownTenantLabel = alloc.tenant || (apiItem ? (apiItem.nama_penyewa || apiItem.namaPerusahaan || '') : '');
                          const tenantLabel = ownTenantLabel || sharedSiblingInfo?.tenant || '';
                          const locationLabel = alloc.location || (apiItem ? (apiItem.lokasi_sewa || apiItem.namaProduk || '') : '');
                          const displayDesc = tenantLabel
                            ? (locationLabel && locationLabel !== tenantLabel ? `${tenantLabel} - ${locationLabel}` : tenantLabel)
                            : (alloc.description || bankRow.description || 'Mutasi Bank');

                          const allocAmount = Number(alloc.amount || 0);
                          const subItemObj = (cat && Array.isArray(cat.items) && theItemId !== 'direct')
                            ? cat.items.find(i => String(i.id) === String(theItemId))
                            : null;
                          const subItemName = subItemObj ? subItemObj.name : '';

                          const newAllocationDetail = {
                            bankRowId: effectiveRowId,
                            bankDate: bankRow.date,
                            amount: allocAmount,
                            desc: displayDesc,
                            tenant: tenantLabel,
                            location: locationLabel,
                            itemId: theItemId,
                            itemName: subItemName,
                            apiRefId: alloc.apiRefId || '',
                            tanggalSewa: alloc.tanggalSewa || apiItem?.tanggal_sewa || apiItem?.tanggalPemakaian || sharedSiblingInfo?.tanggalSewa || '',
                            proofUrl: cleanProofUrl
                          };

                          // 🔴 PENCARIAN ITEM SECARA IDENTITAS POS (KATEGORI & ITEM):
                          // Tidak terpengaruh hash catatan lama sehingga akumulasi nominal 100% akurat
                          let existingItem = typeData.activeItems.find(i => {
                            if (!i || typeof i !== 'object') return false;
                            const matchCat = (i.catId === cat.id);
                            const matchItem = (theItemId === 'direct')
                              ? (i.itemId === 'direct' || i.id === 'direct' || !i.itemId)
                              : (i.itemId === theItemId || i.id === theItemId);
                            return matchCat && matchItem;
                          });

                          let itemKey = '';
                          const wasNew = !existingItem;

                          if (existingItem) {
                            // Item sudah ada di laporan harian
                            itemKey = getActiveItemKey(existingItem.catId, existingItem.itemId || existingItem.id, existingItem.isSusulan, existingItem.validDate, existingItem.itemDate, existingItem.itemNote);
                            const priorNominal = Number(typeData.formData[itemKey] || typeData.formData[`${existingItem.catId}_${existingItem.itemId || existingItem.id}`] || 0);

                            const priorRowId = existingItem.originBankRowId || existingItem.bankMatchRowId || 'prior_0';
                            const priorDate = existingItem.originBankDate || existingItem.bankMatchDate || '';

                            if (!Array.isArray(existingItem.bankAllocations)) {
                              existingItem.bankAllocations = [];
                              if (priorNominal > 0) {
                                const existingApi = safeApis.find(a => String(a.id) === String(existingItem.apiRefId));
                                const priorTenant = existingApi ? (existingApi.nama_penyewa || existingApi.namaPerusahaan || '') : (existingItem.itemNote || '');
                                const priorLoc = existingApi ? (existingApi.lokasi_sewa || existingApi.namaProduk || '') : '';
                                const priorLabel = priorTenant
                                  ? (priorLoc && priorLoc !== priorTenant ? `${priorTenant} - ${priorLoc}` : priorTenant)
                                  : (priorDate ? `Mutasi (${priorDate})` : 'Transaksi Sebelumnya');
                                existingItem.bankAllocations.push({
                                  bankRowId: priorRowId,
                                  bankDate: priorDate,
                                  amount: priorNominal,
                                  desc: priorLabel,
                                  tenant: priorTenant,
                                  location: priorLoc,
                                  apiRefId: existingItem.apiRefId || '',
                                  proofUrl: existingItem.proofUrl || ''
                                });
                              }
                            }

                            existingItem.bankMatched = true;
                            if (!Array.isArray(existingItem.bankMatchRowIds)) {
                              existingItem.bankMatchRowIds = priorRowId ? [priorRowId] : [];
                            }
                            if (!existingItem.bankMatchRowIds.includes(effectiveRowId)) {
                              existingItem.bankMatchRowIds.push(effectiveRowId);
                            }
                            existingItem.bankMatchRowId = effectiveRowId;
                            existingItem.bankMatchDate = bankRow.date;

                            const existingAllocIdx = existingItem.bankAllocations.findIndex(ba => {
                              if (ba.bankRowId && ba.bankRowId !== 'prior_0' && effectiveRowId) {
                                return ba.bankRowId === effectiveRowId;
                              }
                              return ba.bankDate === bankRow.date && Number(ba.amount) === allocAmount;
                            });

                            if (existingAllocIdx >= 0) {
                              existingItem.bankAllocations[existingAllocIdx] = {
                                ...existingItem.bankAllocations[existingAllocIdx],
                                ...newAllocationDetail
                              };
                            } else {
                              existingItem.bankAllocations.push(newAllocationDetail);
                            }

                            if (existingItem.bankAllocations.length > 1) {
                              existingItem.hadMultipleAllocations = true;
                            }

                            // Total akumulasi seluruh alokasi mutasi yang terpasang
                            const sumAlloc = existingItem.bankAllocations.reduce((sum, ba) => sum + Number(ba.amount || 0), 0);
                            typeData.formData[itemKey] = sumAlloc > 0 ? sumAlloc : (priorNominal + allocAmount);

                            if (alloc.apiRefId) existingItem.apiRefId = alloc.apiRefId;
                            if (cleanProofUrl) existingItem.proofUrl = cleanProofUrl;

                          } else {
                            // Item baru untuk laporan harian
                            const newItem = {
                              catId: cat.id,
                              itemId: theItemId,
                              bankMatched: true,
                              bankMatchRowId: effectiveRowId,
                              bankMatchDate: bankRow.date,
                              bankMatchRowIds: [effectiveRowId],
                              createdFromBank: true,
                              originBankRowId: effectiveRowId,
                              originBankDate: bankRow.date,
                              originBankAllocAmount: allocAmount,
                              bankAllocations: [newAllocationDetail],
                              tanggalSewa: alloc.tanggalSewa || apiItem?.tanggal_sewa || apiItem?.tanggalPemakaian || '',
                              ...(alloc.apiRefId ? { apiRefId: alloc.apiRefId } : {}),
                              ...(cleanProofUrl ? { proofUrl: cleanProofUrl } : {})
                            };

                            if (docKey === 'lain' || docKey.startsWith('lain_')) {
                              newItem.itemDate = allocYmd;
                              if (alloc.description) newItem.itemNote = alloc.description.trim();
                            }

                            itemKey = getActiveItemKey(newItem.catId, newItem.itemId, newItem.isSusulan, newItem.validDate, newItem.itemDate, newItem.itemNote);
                            typeData.activeItems.push(newItem);
                            typeData.formData[itemKey] = allocAmount;
                          }

                          if (cleanProofUrl) {
                            typeData.formData[itemKey + '_buktiUrl'] = cleanProofUrl;
                          }

                          createdAllocationsSummary.push({
                            date: allocYmd,
                            docKey: docKey,
                            itemKey: itemKey,
                            itemId: theItemId,
                            itemName: subItemName,
                            amount: allocAmount,
                            wasNewItem: wasNew
                          });
                        });

                        let matchedProofUrl = '';
                        let matchedApiRefIds = [];
                        allocations.forEach(alloc => {
                          if (alloc.proofUrl) matchedProofUrl = alloc.proofUrl;
                          if (alloc.apiRefId) {
                            matchedApiRefIds.push(alloc.apiRefId);
                            const apiItem = alloc.apiRefId ? safeApis.find(a => String(a.id) === String(alloc.apiRefId)) : null;
                            const url = resolvePreferredSavedProofUrl(alloc.proofUrl, apiItem);
                            if (url) matchedProofUrl = url;
                          }
                        });

                        const newBankRows = baseBankRows.map((r, idx) => {
                          const isTarget = targetIndex >= 0
                            ? idx === targetIndex
                            : (
                              (bankRow.id && r.id && r.id === bankRow.id) ||
                              (r.id && r.id === effectiveRowId) ||
                              (r.date === bankRow.date && Number(r.amount) === Number(bankRow.amount) && (r.description || '').trim() === (bankRow.description || '').trim())
                            );
                          if (isTarget) {
                            const finalProofUrl = matchedProofUrl || r.proofUrl || bankRow.proofUrl || '';
                            const updatedRow = {
                              ...r,
                              id: r.id || effectiveRowId,
                              status: 'matched',
                              isFromInputBaru: true,
                              inputBaruAllocations: createdAllocationsSummary,
                              matchedTo: targetSummary,
                              linkedTo: {
                                date: primaryTargetDate,
                                dates: distinctTargetDates,
                                groupName: targetSummary,
                                proofUrl: finalProofUrl
                              },
                              proofUrl: finalProofUrl,
                              apiRefId: matchedApiRefIds[0] || r.apiRefId || bankRow.apiRefId || '',
                              apiRefIds: matchedApiRefIds.length > 0 ? matchedApiRefIds : (r.apiRefIds || [])
                            };
                            if (finalProofUrl) {
                              delete updatedRow.manualProofCleared;
                              if (
                                typeof updatedRow.transferProof === 'string' &&
                                /^\s*(?:belum\s+ada\s+bukti(?:\s+transfer)?|tanpa\s+bukti(?:\s+transfer)?|tidak\s+ada\s+bukti(?:\s+transfer)?)\s*$/i.test(updatedRow.transferProof)
                              ) {
                                delete updatedRow.transferProof;
                              }
                            }
                            return updatedRow;
                          }
                          return r;
                        });

                        // 🔴 PENYIMPANAN TERPUSAT & SINKRON KE SELURUH STATE, LOCALSTORAGE, DAN FIRESTORE CLOUD
                        saveState({
                          allReports: newReports,
                          bankRows: newBankRows
                        }, { immediate: true, showToastMessage: `Berhasil menyimpan alokasi rekon ke laporan tanggal ${primaryTargetDate}!` });

                      } catch (err) {
                        console.error("Error in onSaveRekon:", err);
                        alert("Terjadi kesalahan saat menyimpan alokasi: " + err.message);
                      }
                    }}
                    onLinkRekon={async (bankRow, targetDate, targetType, targetGroupInfo) => {
                      const rawTargets = (targetGroupInfo && Array.isArray(targetGroupInfo.multiTargets) && targetGroupInfo.multiTargets.length > 0)
                        ? targetGroupInfo.multiTargets
                        : [{ date: targetDate, type: targetType, ...targetGroupInfo }];

                      const targets = rawTargets.filter(t => t && t.date && t.type && Array.isArray(t.itemIndices));
                      if (targets.length === 0) return;

                      if (isMonthClosed(bankRow?.date) || targets.some(t => isMonthClosed(t.date))) {
                        alert('Periode tanggal ini telah TUTUP BUKU. Tidak dapat memasangkan mutasi ke periode yang terkunci.');
                        return;
                      }

                      const bankAmount = Number(bankRow?.amount || 0);
                      const totalTargetNominal = targets.reduce((sum, t) => sum + Number(t.nominal || 0), 0);
                      if (bankAmount !== totalTargetNominal) {
                        alert(`Pemasangan Ditolak!\nNominal mutasi bank (Rp ${formatRp(bankAmount)}) tidak sesuai dengan total nominal dashboard (Rp ${formatRp(totalTargetNominal)}).\nNominal harus sama persis.`);
                        return;
                      }

                      try {
                        const baseBankRows = ensureBankRowIds(stateRef.current.bankRows);
                        const targetIndex = baseBankRows.findIndex(r =>
                          (bankRow.id && r.id && r.id === bankRow.id) ||
                          (r.date === bankRow.date && Number(r.amount) === Number(bankRow.amount) && r.description === bankRow.description)
                        );
                        const effectiveRowId = (targetIndex >= 0 && baseBankRows[targetIndex].id)
                          ? baseBankRows[targetIndex].id
                          : (bankRow.id || `bank_${Date.now()}`);

                        // 1. Update seluruh target pos pada laporan masing-masing tanggal secara sekuensial
                        const baseReports = stateRef.current.allReports;
                        const newReports = { ...baseReports };
                        let linkedProofUrl = '';

                        targets.forEach((t) => {
                          const dayData = { ...(newReports[t.date] || {}) };
                          const typeData = { ...(dayData[t.type] || { formData: {}, activeItems: [] }) };
                          const safeActiveItems = Array.isArray(typeData.activeItems) ? typeData.activeItems : [];
                          const newActiveItems = [...safeActiveItems];
                          const tNominal = Number(t.nominal || 0);

                          t.itemIndices.forEach((idx) => {
                            if (newActiveItems[idx]) {
                              const it = newActiveItems[idx];
                              const existingRowIds = Array.isArray(it.bankMatchRowIds) ? it.bankMatchRowIds : (it.bankMatchRowId ? [it.bankMatchRowId] : []);
                              const updatedRowIds = existingRowIds.includes(effectiveRowId) ? existingRowIds : [...existingRowIds, effectiveRowId];
                              newActiveItems[idx] = {
                                ...it,
                                bankMatched: true,
                                bankMatchDate: bankRow.date,
                                bankMatchRowId: effectiveRowId,
                                bankMatchRowIds: updatedRowIds,
                                originBankAllocAmount: tNominal
                              };

                              let itemKey = `${it.catId}_${it.itemId || it.id}`;
                              if (it.itemDate) itemKey += `_date_${it.itemDate}`;
                              if (it.itemNote) {
                                let h = 0; for (let j = 0; j < it.itemNote.length; j++) { h = ((h << 5) - h) + it.itemNote.charCodeAt(j); h = h & h; }
                                itemKey += `_note_${Math.abs(h)}`;
                              }
                              const hasExistingAllocs = Array.isArray(it.bankAllocations) && it.bankAllocations.length > 0;
                              if (!hasExistingAllocs) {
                                const u = it.proofUrl || typeData.formData?.[itemKey + '_buktiUrl'];
                                if (u && !linkedProofUrl) linkedProofUrl = u;
                              }
                            }
                          });

                          dayData[t.type] = { ...typeData, activeItems: newActiveItems };
                          newReports[t.date] = dayData;
                        });

                        // 2. Construct new bank rows
                        const distinctDates = [...new Set(targets.map(t => t.date))];
                        const primaryDate = targets[0].date;
                        const combinedGroupName = targets.length === 1
                          ? targets[0].name
                          : targets.map(t => t.name).join(', ');
                        const linkedItemsMeta = targets.length > 1
                          ? targets.map(t => ({
                              date: t.date,
                              type: t.type,
                              catId: t.catId || '',
                              name: t.name,
                              nominal: Number(t.nominal || 0),
                              isSusulan: Boolean(t.isSusulan),
                              validDate: t.validDate || '',
                              note: t.note || ''
                            }))
                          : null;

                        const newBankRows = baseBankRows.map((r, idx) => {
                          const isTarget = (targetIndex >= 0 && idx === targetIndex) ||
                            (bankRow.id && r.id && r.id === bankRow.id) ||
                            (r.id && r.id === effectiveRowId) ||
                            (r.date === bankRow.date && Number(r.amount) === Number(bankRow.amount) && r.description === bankRow.description);
                          if (isTarget) {
                            return {
                              ...r,
                              id: r.id || effectiveRowId,
                              status: 'linked',
                              linkedTo: {
                                date: primaryDate,
                                ...(distinctDates.length > 1 ? { dates: distinctDates } : {}),
                                groupName: combinedGroupName,
                                ...(linkedItemsMeta ? { items: linkedItemsMeta } : {}),
                                proofUrl: linkedProofUrl || r.proofUrl || ''
                              },
                              proofUrl: linkedProofUrl || r.proofUrl || ''
                            };
                          }
                          return r;
                        });

                        // 3. Set states
                        setAllReports(newReports);
                        setBankRows(newBankRows);

                        saveToFirebaseDirectly(newReports, newBankRows);

                        if (targets.length > 1) {
                          showToast(`Berhasil memasangkan mutasi gabungan (${targets.length} kategori: ${distinctDates.join(', ')})!`);
                        } else {
                          showToast(`Berhasil memasangkan mutasi dengan pendapatan tanggal ${primaryDate}!`);
                        }
                      } catch (err) {
                        console.error("Error in onLinkRekon:", err);
                        alert("Gagal memasangkan data: " + err.message);
                      }
                    }}
                    onUpdateBankRow={(rowId, updates) => {
                      const baseBankRows = ensureBankRowIds(stateRef.current.bankRows);
                      const targetRow = baseBankRows.find(r => r.id === rowId);
                      if (targetRow && isMonthClosed(targetRow.date)) {
                        alert('Periode tanggal mutasi ini telah TUTUP BUKU. Keterangan mutasi tidak dapat diubah.');
                        return;
                      }
                      const hasProofUpdate = Object.prototype.hasOwnProperty.call(updates || {}, 'proofUrl');
                      const nextProofUrl = hasProofUpdate ? String(updates.proofUrl || '').trim() : undefined;
                      const oldProofUrl = targetRow ? (targetRow.proofUrl || targetRow.linkedTo?.proofUrl || '') : '';
                      const isExplicitClearProof = Boolean(updates?.clearProof) || (hasProofUpdate && Boolean(oldProofUrl) && !nextProofUrl);

                      const newBankRows = baseBankRows.map(r => {
                        if (r.id === rowId) {
                          const { clearProof: _ignoredClearFlag, ...cleanUpdates } = updates || {};
                          const updated = { ...r, ...cleanUpdates };
                          if (hasProofUpdate) {
                            updated.proofUrl = nextProofUrl;
                            if (updated.linkedTo) {
                              updated.linkedTo = { ...updated.linkedTo, proofUrl: nextProofUrl };
                            }
                            if (nextProofUrl) {
                              updated.manualProofEdited = true;
                              delete updated.manualProofCleared;
                              if (
                                typeof updated.transferProof === 'string' &&
                                /^\s*(?:belum\s+ada\s+bukti(?:\s+transfer)?|tanpa\s+bukti(?:\s+transfer)?|tidak\s+ada\s+bukti(?:\s+transfer)?)\s*$/i.test(updated.transferProof)
                              ) {
                                updated.transferProof = '';
                              }
                            } else if (isExplicitClearProof) {
                              updated.manualProofCleared = true;
                              delete updated.manualProofEdited;
                              updated.apiRefId = '';
                              updated.apiRefIds = [];
                            }
                          }
                          return updated;
                        }
                        return r;
                      });

                      let nextReports = stateRef.current.allReports;
                      if (hasProofUpdate && targetRow) {
                        const clonedReports = JSON.parse(JSON.stringify(stateRef.current.allReports || {}));
                        let reportsChanged = false;
                        Object.keys(clonedReports).forEach(date => {
                          if (isMonthClosed(date)) return;
                          const dayData = clonedReports[date];
                          if (!dayData || typeof dayData !== 'object') return;
                          Object.keys(dayData).forEach(docKey => {
                            const typeData = dayData[docKey];
                            if (!typeData || !Array.isArray(typeData.activeItems)) return;
                            typeData.activeItems.forEach(item => {
                              if (!item) return;
                              const itemKey = getActiveItemKey(item.catId, item.itemId || item.id, item.isSusulan, item.validDate, item.itemDate, item.itemNote);
                              const baseKey = `${item.catId}_${item.itemId || item.id}`;
                              const targetKey = (typeData.formData && typeData.formData[itemKey] !== undefined) ? itemKey : baseKey;

                              if (Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0) {
                                let matchedMyAlloc = false;
                                item.bankAllocations.forEach(ba => {
                                  if (ba && ba.bankRowId === rowId) {
                                    matchedMyAlloc = true;
                                    if (ba.proofUrl !== nextProofUrl) {
                                      ba.proofUrl = nextProofUrl;
                                      reportsChanged = true;
                                    }
                                    if (isExplicitClearProof && ba.apiRefId) {
                                      ba.apiRefId = '';
                                      reportsChanged = true;
                                    }
                                  }
                                });
                                if (matchedMyAlloc) {
                                  const anyProof = item.bankAllocations.find(ba => ba && ba.proofUrl)?.proofUrl || '';
                                  if (isExplicitClearProof) {
                                    if (!anyProof) {
                                      if (item.proofUrl) { delete item.proofUrl; reportsChanged = true; }
                                      if (typeData.formData && typeData.formData[targetKey + '_buktiUrl']) {
                                        delete typeData.formData[targetKey + '_buktiUrl'];
                                        reportsChanged = true;
                                      }
                                    } else if (item.proofUrl === oldProofUrl && !item.bankAllocations.some(ba => ba && ba.proofUrl === oldProofUrl)) {
                                      item.proofUrl = anyProof;
                                      if (typeData.formData) typeData.formData[targetKey + '_buktiUrl'] = anyProof;
                                      reportsChanged = true;
                                    }
                                  } else if (nextProofUrl && item.bankAllocations.length === 1) {
                                    item.proofUrl = nextProofUrl;
                                    if (typeData.formData) typeData.formData[targetKey + '_buktiUrl'] = nextProofUrl;
                                    reportsChanged = true;
                                  }
                                }
                              } else if (item.bankMatchRowId === rowId || (Array.isArray(item.bankMatchRowIds) && item.bankMatchRowIds.length === 1 && item.bankMatchRowIds[0] === rowId)) {
                                if (nextProofUrl) {
                                  item.proofUrl = nextProofUrl;
                                  if (typeData.formData) typeData.formData[targetKey + '_buktiUrl'] = nextProofUrl;
                                  reportsChanged = true;
                                } else if (isExplicitClearProof) {
                                  delete item.proofUrl;
                                  if (typeData.formData) delete typeData.formData[targetKey + '_buktiUrl'];
                                  reportsChanged = true;
                                }
                              }
                            });
                          });
                        });
                        if (reportsChanged) {
                          nextReports = clonedReports;
                          setAllReports(nextReports);
                        }
                      }

                      setBankRows(newBankRows);
                      saveToFirebaseDirectly(nextReports, newBankRows);
                    }}
                    onUnlinkBankRow={async (bankRow) => {
                      if (
                        isMonthClosed(bankRow?.date) ||
                        (bankRow?.linkedTo?.date && isMonthClosed(bankRow.linkedTo.date)) ||
                        (Array.isArray(bankRow?.linkedTo?.dates) && bankRow.linkedTo.dates.some(d => isMonthClosed(d))) ||
                        (Array.isArray(bankRow?.linkedTo?.items) && bankRow.linkedTo.items.some(it => isMonthClosed(it.date))) ||
                        (Array.isArray(bankRow?.inputBaruAllocations) && bankRow.inputBaruAllocations.some(a => isMonthClosed(a.date)))
                      ) {
                        alert('Periode tanggal ini telah TUTUP BUKU. Status pasangan mutasi bank tidak dapat dibatalkan atau dilepas.');
                        return;
                      }

                      // Pastikan tidak ada item laporan di bulan tutup buku yang terikat dengan mutasi ini
                      const baseReports = stateRef.current.allReports || {};
                      const targetRowId = bankRow?.id;
                      const hasClosedReportMatch = Object.keys(baseReports).some(date => {
                        if (!isMonthClosed(date)) return false;
                        const dayData = baseReports[date];
                        if (!dayData || typeof dayData !== 'object') return false;
                        return Object.keys(dayData).some(docKey => {
                          const typeData = dayData[docKey];
                          if (!typeData || !Array.isArray(typeData.activeItems)) return false;
                          return typeData.activeItems.some(item => {
                            if (!item) return false;
                            return (
                              targetRowId && (
                                item.bankMatchRowId === targetRowId ||
                                (Array.isArray(item.bankMatchRowIds) && item.bankMatchRowIds.includes(targetRowId)) ||
                                item.originBankRowId === targetRowId ||
                                (Array.isArray(item.bankAllocations) && item.bankAllocations.some(ba => ba.bankRowId === targetRowId))
                              )
                            );
                          });
                        });
                      });

                      if (hasClosedReportMatch) {
                        alert('Mutasi ini terhubung dengan laporan harian pada periode yang telah TUTUP BUKU. Status pasangan tidak dapat dibatalkan atau dilepas.');
                        return;
                      }
                      try {
                        const baseReports = stateRef.current.allReports;
                        const newReports = JSON.parse(JSON.stringify(baseReports));

                        const targetRowId = bankRow.id;
                        const targetApiRefId = String(bankRow.apiRefId || (Array.isArray(bankRow.apiRefIds) ? bankRow.apiRefIds[0] : '') || '');
                        const targetProofUrl = bankRow.proofUrl || bankRow.linkedTo?.proofUrl || '';
                        const targetAmount = Number(bankRow.amount || 0);

                        const isFromInputBaru =
                          bankRow.status === 'matched' ||
                          !!bankRow.isFromInputBaru ||
                          (Array.isArray(bankRow.inputBaruAllocations) && bankRow.inputBaruAllocations.length > 0) ||
                          (!!bankRow.matchedTo && bankRow.status !== 'linked');

                        // 1. Bersihkan item terkait di seluruh newReports
                        Object.keys(newReports).forEach(date => {
                          const dayData = newReports[date];
                          if (!dayData || typeof dayData !== 'object') return;

                          Object.keys(dayData).forEach(docKey => {
                            const typeData = dayData[docKey];
                            if (!typeData || !Array.isArray(typeData.activeItems)) return;

                            typeData.activeItems = typeData.activeItems.filter(item => {
                              if (!item) return false;

                              const itemKey = getActiveItemKey(item.catId, item.itemId || item.id, item.isSusulan, item.validDate, item.itemDate, item.itemNote);
                              const baseKey = `${item.catId}_${item.itemId || item.id}`;
                              const targetKey = (typeData.formData && typeData.formData[itemKey] !== undefined) ? itemKey : baseKey;

                              const matchesRowId = targetRowId && (
                                item.bankMatchRowId === targetRowId ||
                                (Array.isArray(item.bankMatchRowIds) && item.bankMatchRowIds.includes(targetRowId)) ||
                                item.originBankRowId === targetRowId ||
                                (Array.isArray(item.bankAllocations) && item.bankAllocations.some(ba => ba.bankRowId === targetRowId))
                              );

                              const matchesApi = targetApiRefId && (
                                String(item.apiRefId || '') === targetApiRefId ||
                                (Array.isArray(item.bankAllocations) && item.bankAllocations.some(ba => String(ba.apiRefId || '') === targetApiRefId))
                              );

                              const matchesProof = targetProofUrl && (
                                item.proofUrl === targetProofUrl ||
                                (Array.isArray(item.bankAllocations) && item.bankAllocations.some(ba => ba.proofUrl === targetProofUrl))
                              );

                              let isAllocMatch = false;
                              if (Array.isArray(bankRow.inputBaruAllocations)) {
                                isAllocMatch = bankRow.inputBaruAllocations.some(alloc => alloc.date === date && (alloc.itemKey === itemKey || alloc.itemKey === baseKey));
                              }

                              const isDirectlyAssociated = matchesRowId || matchesApi || matchesProof || isAllocMatch;
                              if (!isDirectlyAssociated) return true;

                              // Cek alokasi gabungan yang terpasang pada item ini
                              const hasAllocArray = Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0;
                              let remainingAllocations = [];
                              let removedAlloc = null;

                              if (hasAllocArray) {
                                const hasExactRowIdMatch = Boolean(
                                  targetRowId && item.bankAllocations.some(ba => ba && ba.bankRowId === targetRowId)
                                );
                                remainingAllocations = item.bankAllocations.filter(ba => {
                                  const matchesThisAlloc = hasExactRowIdMatch
                                    ? (ba && ba.bankRowId === targetRowId)
                                    : (
                                        (targetRowId && ba.bankRowId === targetRowId) ||
                                        (targetApiRefId && String(ba.apiRefId || '') === targetApiRefId) ||
                                        (targetProofUrl && ba.proofUrl && ba.proofUrl === targetProofUrl)
                                      );
                                  if (matchesThisAlloc && !removedAlloc) {
                                    removedAlloc = ba;
                                    return false; // Lepaskan alokasi spesifik ini
                                  }
                                  return true;
                                });
                              }

                              const remainingCount = remainingAllocations.length;
                              const newTotal = remainingAllocations.reduce((sum, ba) => sum + Number(ba.amount || 0), 0);

                              if (remainingCount > 0 && newTotal > 0) {
                                // 🔴 ADA SISA ALOKASI LAIN: JANGAN HAPUS SELURUH ITEM!
                                // HANYA HAPUS MUTASI YANG DILEPAS DAN KURANGI NOMINAL SESUAI DENGAN ALOKASI YANG DILEPAS
                                item.bankAllocations = remainingAllocations;
                                item.hadMultipleAllocations = true;
                                if (typeData.formData) {
                                  typeData.formData[targetKey] = newTotal;
                                }
                                if (Array.isArray(item.bankMatchRowIds)) {
                                  item.bankMatchRowIds = item.bankMatchRowIds.filter(id => id !== targetRowId);
                                  item.bankMatchRowId = item.bankMatchRowIds[0] || remainingAllocations[0]?.bankRowId || '';
                                } else {
                                  item.bankMatchRowId = remainingAllocations[0]?.bankRowId || '';
                                }
                                if (String(item.apiRefId || '') === targetApiRefId) {
                                  item.apiRefId = remainingAllocations[0]?.apiRefId || '';
                                  if (!item.apiRefId) delete item.apiRefId;
                                }
                                if (item.proofUrl === targetProofUrl || !remainingAllocations.some(ba => ba.proofUrl === item.proofUrl)) {
                                  item.proofUrl = remainingAllocations.find(ba => ba.proofUrl)?.proofUrl || '';
                                  if (!item.proofUrl) {
                                    delete item.proofUrl;
                                    if (typeData.formData) delete typeData.formData[targetKey + '_buktiUrl'];
                                  } else if (typeData.formData) {
                                    typeData.formData[targetKey + '_buktiUrl'] = item.proofUrl;
                                  }
                                }
                                return true; // ITEM TETAP ADA DENGAN SISA ALOKASI!
                              } else {
                                // Tidak ada alokasi lain yang tersisa
                                if (item.createdFromBank) {
                                  if (typeData.formData) {
                                    delete typeData.formData[targetKey];
                                    delete typeData.formData[itemKey];
                                    delete typeData.formData[baseKey];
                                    delete typeData.formData[targetKey + '_buktiUrl'];
                                    delete typeData.formData[itemKey + '_buktiUrl'];
                                    delete typeData.formData[baseKey + '_buktiUrl'];
                                  }
                                  return false; // Hapus item karena murni berasal dari bank dan seluruh pasangannya dilepas
                                } else {
                                  delete item.bankMatched;
                                  delete item.bankMatchDate;
                                  delete item.bankMatchRowId;
                                  delete item.bankMatchRowIds;
                                  delete item.apiRefId;
                                  delete item.proofUrl;
                                  item.bankAllocations = [];
                                  if (typeData.formData) {
                                    delete typeData.formData[targetKey + '_buktiUrl'];
                                    delete typeData.formData[itemKey + '_buktiUrl'];
                                    delete typeData.formData[baseKey + '_buktiUrl'];
                                  }
                                  return true; // Item manual dipertahankan
                                }
                              }
                            });

                            if (docKey.startsWith('lain_') && Array.isArray(typeData.activeItems) && typeData.activeItems.length === 0) {
                              delete dayData[docKey];
                            }
                          });
                        });

                        // 2. Bersihkan seluruh field pasangan di newBankRows
                        const baseBankRows = ensureBankRowIds(stateRef.current.bankRows);
                        const newBankRows = baseBankRows.map(r => {
                          const isTarget = (targetRowId && r.id === targetRowId) || (
                            r.date === bankRow.date &&
                            Number(r.amount) === Number(bankRow.amount) &&
                            (r.description || '').trim() === (bankRow.description || '').trim()
                          );
                          if (isTarget) {
                            const updated = { ...r, status: 'pending' };
                            delete updated.linkedTo;
                            delete updated.matchedTo;
                            delete updated.isFromInputBaru;
                            delete updated.inputBaruAllocations;
                            delete updated.apiRefId;
                            delete updated.apiRefIds;
                            delete updated.proofUrl;
                            delete updated.transferProof;
                            delete updated.tenant;
                            delete updated.location;
                            delete updated.source;
                            delete updated.manualProofCleared;
                            delete updated.manualProofEdited;
                            return updated;
                          }
                          return r;
                        });

                        setAllReports(newReports);
                        setBankRows(newBankRows);

                        showToast('Status pasangan mutasi bank dan bukti transfer berhasil dibatalkan!');
                        saveToFirebaseDirectly(newReports, newBankRows);
                      } catch (err) {
                        console.error("Error unlinking:", err);
                        alert("Gagal membatalkan pasangan: " + err.message);
                      }
                    }}
                    onUnlinkApiItem={async (apiItem) => {
                      if (!apiItem) return;
                      const apiIdStr = String(apiItem.id || '');
                      const urls = [
                        apiItem.buktiTransferUrl,
                        apiItem.buktiTransferDocUrl,
                        apiItem.buktiTransferDriveUrl,
                        apiItem.docUrl,
                        apiItem.driveUrl,
                        apiItem.pksDriveUrl,
                        apiItem.fileUrl,
                        apiItem.url
                      ].filter(Boolean);

                      // 🔒 Proteksi Tutup Buku: Cek apakah bukti transfer terkait dengan mutasi bank atau laporan yang telah TUTUP BUKU
                      const baseBankRows = ensureBankRowIds(stateRef.current.bankRows);
                      const matchedBankRow = baseBankRows.find(r => (
                        (r.status === 'matched' || r.status === 'linked') && (
                          (r.apiRefId && String(r.apiRefId) === apiIdStr) ||
                          (Array.isArray(r.apiRefIds) && r.apiRefIds.some(id => String(id) === apiIdStr)) ||
                          urls.some(u => u && (r.proofUrl === u || r.linkedTo?.proofUrl === u || r.transferProof === u))
                        )
                      ));

                      if (matchedBankRow) {
                        if (
                          isMonthClosed(matchedBankRow.date) ||
                          (matchedBankRow.linkedTo?.date && isMonthClosed(matchedBankRow.linkedTo.date)) ||
                          (Array.isArray(matchedBankRow.linkedTo?.dates) && matchedBankRow.linkedTo.dates.some(d => isMonthClosed(d))) ||
                          (Array.isArray(matchedBankRow.linkedTo?.items) && matchedBankRow.linkedTo.items.some(it => isMonthClosed(it.date)))
                        ) {
                          alert('Periode tanggal mutasi terkait telah TUTUP BUKU. Status pasangan bukti transfer tidak dapat dibatalkan atau dilepas.');
                          return;
                        }
                        if (Array.isArray(matchedBankRow.inputBaruAllocations) && matchedBankRow.inputBaruAllocations.some(a => isMonthClosed(a.date))) {
                          alert('Periode tanggal alokasi terkait telah TUTUP BUKU. Status pasangan bukti transfer tidak dapat dibatalkan atau dilepas.');
                          return;
                        }
                      }

                      const baseReports = stateRef.current.allReports || {};
                      const hasClosedReportMatch = Object.keys(baseReports).some(date => {
                        if (!isMonthClosed(date)) return false;
                        const dayData = baseReports[date];
                        if (!dayData || typeof dayData !== 'object') return false;
                        return Object.keys(dayData).some(docKey => {
                          const typeData = dayData[docKey];
                          if (!typeData || !Array.isArray(typeData.activeItems)) return false;
                          return typeData.activeItems.some(item => {
                            if (!item) return false;
                            return (
                              (apiIdStr && String(item.apiRefId || '') === apiIdStr) ||
                              urls.some(u => u && item.proofUrl === u) ||
                              (Array.isArray(item.bankAllocations) && item.bankAllocations.some(ba => (apiIdStr && String(ba.apiRefId || '') === apiIdStr) || (urls.some(u => u && ba.proofUrl === u))))
                            );
                          });
                        });
                      });

                      if (hasClosedReportMatch) {
                        alert('Bukti transfer ini terhubung dengan laporan pendapatan pada periode yang telah TUTUP BUKU. Status pasangan tidak dapat dibatalkan atau dilepas.');
                        return;
                      }

                      try {
                        const baseReports = stateRef.current.allReports;
                        const newReports = JSON.parse(JSON.stringify(baseReports));
                        const baseBankRows = ensureBankRowIds(stateRef.current.bankRows);

                        const newBankRows = baseBankRows.map(r => {
                          const matchesApi = (
                            (r.apiRefId && String(r.apiRefId) === apiIdStr) ||
                            (Array.isArray(r.apiRefIds) && r.apiRefIds.some(id => String(id) === apiIdStr)) ||
                            urls.some(u => u && (r.proofUrl === u || r.linkedTo?.proofUrl === u || r.transferProof === u))
                          );
                          if (matchesApi) {
                            const updated = { ...r, status: 'pending' };
                            delete updated.linkedTo;
                            delete updated.matchedTo;
                            delete updated.isFromInputBaru;
                            delete updated.inputBaruAllocations;
                            delete updated.apiRefId;
                            delete updated.apiRefIds;
                            delete updated.proofUrl;
                            delete updated.transferProof;
                            delete updated.tenant;
                            delete updated.location;
                            delete updated.source;
                            delete updated.manualProofCleared;
                            delete updated.manualProofEdited;
                            return updated;
                          }
                          return r;
                        });

                        Object.keys(newReports).forEach(date => {
                          const dayData = newReports[date];
                          if (!dayData || typeof dayData !== 'object') return;

                          Object.keys(dayData).forEach(docKey => {
                            const typeData = dayData[docKey];
                            if (!typeData || !Array.isArray(typeData.activeItems)) return;

                            typeData.activeItems = typeData.activeItems.filter(item => {
                              if (!item) return false;
                              const matchesApi = (
                                (item.apiRefId && String(item.apiRefId) === apiIdStr) ||
                                (Array.isArray(item.bankAllocations) && item.bankAllocations.some(ba => String(ba.apiRefId || '') === apiIdStr)) ||
                                urls.some(u => u && item.proofUrl === u)
                              );
                              if (!matchesApi) return true;

                              const itemKey = getActiveItemKey(item.catId, item.itemId || item.id, item.isSusulan, item.validDate, item.itemDate, item.itemNote);
                              const baseKey = `${item.catId}_${item.itemId || item.id}`;
                              const targetKey = (typeData.formData && typeData.formData[itemKey] !== undefined) ? itemKey : baseKey;

                              const hasAllocArray = Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0;
                              let remainingAllocations = [];
                              let removedAlloc = null;

                              if (hasAllocArray) {
                                remainingAllocations = item.bankAllocations.filter(ba => {
                                  const matchesThisAlloc = (
                                    (apiIdStr && String(ba.apiRefId || '') === apiIdStr) ||
                                    (urls.some(u => u && (ba.proofUrl === u || ba.buktiTransferUrl === u)))
                                  );
                                  if (matchesThisAlloc && !removedAlloc) {
                                    removedAlloc = ba;
                                    return false; // Lepaskan alokasi bukti transfer spesifik ini
                                  }
                                  return true;
                                });
                              }

                              const remainingCount = remainingAllocations.length;
                              const newTotal = remainingAllocations.reduce((sum, ba) => sum + Number(ba.amount || 0), 0);

                              if (remainingCount > 0 && newTotal > 0) {
                                // 🔴 ADA SISA ALOKASI LAIN: JANGAN HAPUS SELURUH ITEM!
                                // HANYA HAPUS BUKTI TRANSFER YANG DILEPAS DAN KURANGI NOMINAL SESUAI DENGAN ALOKASI YANG DILEPAS
                                item.bankAllocations = remainingAllocations;
                                item.hadMultipleAllocations = true;
                                if (typeData.formData) {
                                  typeData.formData[targetKey] = newTotal;
                                }
                                if (Array.isArray(item.bankMatchRowIds)) {
                                  item.bankMatchRowIds = remainingAllocations.map(ba => ba.bankRowId).filter(Boolean);
                                  item.bankMatchRowId = item.bankMatchRowIds[0] || '';
                                }
                                if (String(item.apiRefId || '') === apiIdStr) {
                                  item.apiRefId = remainingAllocations[0]?.apiRefId || '';
                                  if (!item.apiRefId) delete item.apiRefId;
                                }
                                if (urls.some(u => u && item.proofUrl === u)) {
                                  item.proofUrl = remainingAllocations.find(ba => ba.proofUrl)?.proofUrl || '';
                                  if (!item.proofUrl) {
                                    delete item.proofUrl;
                                    if (typeData.formData) delete typeData.formData[targetKey + '_buktiUrl'];
                                  } else if (typeData.formData) {
                                    typeData.formData[targetKey + '_buktiUrl'] = item.proofUrl;
                                  }
                                }
                                return true; // PERTAHANKAN ITEM DENGAN SISA ALOKASI!
                              } else {
                                // Tidak ada alokasi lain yang tersisa
                                if (item.createdFromBank) {
                                  if (typeData.formData) {
                                    delete typeData.formData[targetKey];
                                    delete typeData.formData[itemKey];
                                    delete typeData.formData[baseKey];
                                    delete typeData.formData[targetKey + '_buktiUrl'];
                                    delete typeData.formData[itemKey + '_buktiUrl'];
                                    delete typeData.formData[baseKey + '_buktiUrl'];
                                  }
                                  return false;
                                } else {
                                  delete item.bankMatched;
                                  delete item.bankMatchDate;
                                  delete item.bankMatchRowId;
                                  delete item.bankMatchRowIds;
                                  delete item.apiRefId;
                                  delete item.proofUrl;
                                  item.bankAllocations = [];
                                  if (typeData.formData) {
                                    delete typeData.formData[targetKey + '_buktiUrl'];
                                    delete typeData.formData[itemKey + '_buktiUrl'];
                                    delete typeData.formData[baseKey + '_buktiUrl'];
                                  }
                                  return true;
                                }
                              }
                            });

                            if (docKey.startsWith('lain_') && Array.isArray(typeData.activeItems) && typeData.activeItems.length === 0) {
                              delete dayData[docKey];
                            }
                          });
                        });

                        setAllReports(newReports);
                        setBankRows(newBankRows);

                        showToast('Status pasangan bukti transfer berhasil dilepaskan!');
                        saveToFirebaseDirectly(newReports, newBankRows);
                      } catch (err) {
                        console.error("Error unlinking API item:", err);
                        alert("Gagal melepaskan pasangan bukti transfer: " + err.message);
                      }
                    }}
                  />
                </div>
              )}


              {/* ============================================================== */}
              {/* 🔴 TAB: INPUT */}
              {/* ============================================================== */}
              <ErrorBoundary onReset={() => setActiveTab('input')}>
                <InputHarianTab
                  activeTab={activeTab}
                  activeType={activeType}
                  handleTypeSwitch={handleTypeSwitch}
                  handleOpenTransit3A={handleOpenTransit3A}
                  handleOpenTransitIWM={handleOpenTransitIWM}
                  lainDocIndices={lainDocIndices}
                  activeLainIndex={activeLainIndex}
                  setActiveLainIndex={setActiveLainIndex}
                  handleAddLainDoc={handleAddLainDoc}
                  handleRemoveLainDoc={handleRemoveLainDoc}
                  reportDate={reportDate}
                  handleDateChange={handleDateChange}
                  currentReport={currentReport}
                  handleSignatureDateChange={handleSignatureDateChange}
                  handleSequenceChange={handleSequenceChange}
                  computedStsuNo={computedStsuNo}
                  grandTotal={grandTotal}
                  isAddingSusulan={isAddingSusulan}
                  setIsAddingSusulan={setIsAddingSusulan}
                  susulanValidDate={susulanValidDate}
                  setSusulanValidDate={setSusulanValidDate}
                  lainItemDate={lainItemDate}
                  setLainItemDate={setLainItemDate}
                  selectedCatToAdd={selectedCatToAdd}
                  setSelectedCatToAdd={setSelectedCatToAdd}
                  handleCatChange={handleCatChange}
                  filteredCategories={filteredCategories}
                  selectedItemToAdd={selectedItemToAdd}
                  setSelectedItemToAdd={setSelectedItemToAdd}
                  availableItemsToAdd={availableItemsToAdd}
                  manualNominalToAdd={manualNominalToAdd}
                  setManualNominalToAdd={setManualNominalToAdd}
                  lainItemNote={lainItemNote}
                  setLainItemNote={setLainItemNote}
                  handleGenerateUraian={handleGenerateUraian}
                  isGeneratingUraian={isGeneratingUraian}
                  handleAddActiveItem={handleAddActiveItem}
                  activeGroups={activeGroups}
                  handleRemoveActiveItem={handleRemoveActiveItem}
                  handleUnlinkAllocation={handleUnlinkAllocation}
                  openEditNote={openEditNote}
                  handleInputChange={handleInputChange}
                  triggerSaveToFirebase={() => {
                    flushPendingSave();
                  }}
                  subtotals={subtotals}
                  clearCurrentReport={clearCurrentReport}
                  handleForceSave={handleForceSave}
                  isMonthClosed={isMonthClosed(reportDate)}
                  closedMonths={closedMonths}
                  closedInfo={(closedMonths || {})[getPartitionMonth(reportDate)]}
                  allReports={allReports}
                  bankRows={bankRows}
                  categories={categories}
                  activeTypeKey={activeTypeKey}
                  onFocusReconItem={(entry) => {
                    if (!entry) return;
                    if (entry.docType === 'lain') {
                      if (activeType !== 'lain') {
                        flushPendingSave();
                        setActiveType('lain');
                      }
                      if (entry.lainIndex && entry.lainIndex !== activeLainIndex) {
                        setActiveLainIndex(entry.lainIndex);
                      }
                    } else if (activeType !== 'utama') {
                      flushPendingSave();
                      setActiveType('utama');
                    }
                  }}
                  onGoToRekonBank={(targetDate) => {
                    flushPendingSave();
                    setRekonBankFocusRequest({ date: targetDate || reportDate, ts: Date.now() });
                    setActiveTab('rekonBank');
                    setPrintMode('pdf');
                  }}
                  onSaveManualReconNote={handleSaveManualReconNote}
                  onViewDraftCetak={() => {
                    setActiveTab('print');
                    setPrintMode('pdf');
                  }}
                />
              </ErrorBoundary>

              {/* ============================================================== */}
              {/* 🔴 TAB: SETTINGS (MASTER) */}
              {/* ============================================================== */}
              <MasterSettingsTab
                activeTab={activeTab}
                activeMasterMenu={activeMasterMenu}
                setActiveMasterMenu={setActiveMasterMenu}
                apiIpAddress={apiIpAddress}
                setApiIpAddress={setApiIpAddress}
                signatures={signatures}
                setSignatures={handleUpdateSignatures}
                handleForceSave={handleForceSave}
                categories={categories}
                moveCategory={moveCategory}
                updateCategory={updateCategory}
                deleteCategory={deleteCategory}
                moveItem={moveItem}
                updateItemName={updateItemName}
                deleteItem={deleteItem}
                addItem={addItem}
                addCategory={addCategory}
                allReports={allReports}
                bankRows={bankRows}
                formatRp={formatRp}
                closedMonths={closedMonths}
                onToggleCloseMonth={handleToggleCloseMonth}
                customHolidays={customHolidays}
                onUpdateCustomHolidays={(nextHolidays, toastMsg) => {
                  saveState({ customHolidays: nextHolidays }, {
                    immediate: true,
                    showToastMessage: toastMsg || 'Kalender Tanggal Merah & Cuti Bersama disimpan ke Cloud!'
                  });
                }}
                onDownloadBackup={handleDownloadBackup}
                onRestoreBackup={handleRestoreBackup}
              />

              {/* ============================================================== */}
              {/* 🔴 TAB: PRINT & NCR DOT MATRIX */}
              {/* ============================================================== */}
              <ErrorBoundary onReset={() => setActiveTab('print')}>
                <PrintPreviewTab
                  activeTab={activeTab}
                  printMode={printMode}
                  setPrintMode={setPrintMode}
                  selectedNcrGroup={selectedNcrGroup}
                  setSelectedNcrGroup={setSelectedNcrGroup}
                  activeType={activeType}
                  activeGroups={activeGroups}
                  setActiveTab={setActiveTab}
                  handleDownloadPDF={handleDownloadPDF}
                  pdfLoading={pdfLoading}
                  handlePrint={handlePrint}
                  reportDate={reportDate}
                  computedStsuNo={computedStsuNo}
                  subtotals={subtotals}
                  grandTotal={grandTotal}
                  currentReport={currentReport}
                  signatures={signatures}
                  categories={categories}
                  allReports={allReports}
                  activeLainIndex={activeLainIndex}
                  handleSequenceChange={handleSequenceChange}
                  handleSignatureDateChange={handleSignatureDateChange}
                  handleSignatureOverrideChange={handleSignatureOverrideChange}
                  isMonthClosed={isMonthClosed(reportDate)}
                />
              </ErrorBoundary>

            </>
          )}

          {topLevelRoute === 'dashboard' && (
            <div className="max-w-6xl mx-auto px-4 py-6 no-print w-full animate-in fade-in slide-in-from-bottom-4">


              {/* 🔴 TAB: LAPORAN (EXCEL) */}
              {/* ============================================================== */}
              <ErrorBoundary onGoHome={() => setTopLevelRoute('home')}>
                <RekapExcelTab
                  dashboardTab={dashboardTab}
                  excelReportMonth={excelReportMonth}
                  setExcelReportMonth={setExcelReportMonth}
                  selectedReportType={selectedReportType}
                  setSelectedReportType={setSelectedReportType}
                  reportCategories={reportCategories}
                  allReports={allReports}
                  categories={categories}
                  bankRows={bankRows}
                  rekonOfficerName={rekonOfficerName}
                  currentReport={currentReport}
                  signatures={signatures}
                  closedMonths={closedMonths}
                  realisasiTargets={targets?._realisasiByYear || {}}
                  realisasiTargetLocks={targets?._realisasiLockByYear || {}}
                  onSaveRealisasiTargets={(yearKey, yearTargets, lockPayload) => {
                    const prevTargets = stateRef.current.targets || {};
                    const nextTargets = {
                      ...prevTargets,
                      _realisasiByYear: {
                        ...(prevTargets._realisasiByYear || {}),
                        [String(yearKey)]: yearTargets
                      },
                      ...(lockPayload
                        ? {
                            _realisasiLockByYear: {
                              ...(prevTargets._realisasiLockByYear || {}),
                              [String(yearKey)]: lockPayload
                            }
                          }
                        : {})
                    };
                    saveState({ targets: nextTargets }, {
                      immediate: true,
                      showToastMessage: lockPayload?.locked
                        ? `Target ${lockPayload.revisionType || 'APBD'} Tahun ${yearKey} disimpan & DIKUNCI di Cloud!`
                        : `Target / Rencana APBD Tahun ${yearKey} berhasil disimpan ke Cloud!`
                    });
                  }}
                  onUpdateRealisasiTargetLock={(yearKey, lockPayload) => {
                    const prevTargets = stateRef.current.targets || {};
                    const nextTargets = {
                      ...prevTargets,
                      _realisasiLockByYear: {
                        ...(prevTargets._realisasiLockByYear || {}),
                        [String(yearKey)]: lockPayload
                      }
                    };
                    saveState({ targets: nextTargets }, {
                      immediate: true,
                      showToastMessage: lockPayload?.locked
                        ? `Target ${lockPayload.revisionType || 'APBD'} Tahun ${yearKey} berhasil DIKUNCI di Cloud!`
                        : `Kunci target Tahun ${yearKey} dibuka — siap untuk revisi APBD-P.`
                    });
                  }}
                  handleUpdateRekonRow={handleUpdateRekonRow}
                />
              </ErrorBoundary>

            </div>
          )}

        </div>
      )}
      </Suspense>

    </div>
  );
}
