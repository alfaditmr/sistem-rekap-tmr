/**
 * localDbCache.js
 * Lapisan cache lokal berkapasitas besar berbasis IndexedDB (asinkron, non-blocking, ratusan MB)
 * untuk menyimpan data berat (allReports & bankRows lintas tahun) agar aplikasi tidak pernah
 * terbentur batas 5 MB localStorage maupun freeze saat JSON.stringify sinkron.
 *
 * Aman terhadap browser/mode tanpa IndexedDB (graceful no-op fallback).
 */

const DB_NAME = 'tmr_local_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'kv_store';

let dbPromise = null;

const isIndexedDbAvailable = () => {
  try {
    return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  } catch (e) {
    return false;
  }
};

const openVaultDb = () => {
  if (!isIndexedDbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch (e) {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
};

export const idbGet = async (key) => {
  const db = await openVaultDb();
  if (!db) return undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(undefined);
    } catch (e) {
      resolve(undefined);
    }
  });
};

export const idbSet = async (key, value) => {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(value, key);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
};

export const idbClearAll = async () => {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.clear();
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch (e) {
      resolve(false);
    }
  });
};
