# Sistem Rekapitulasi Pendapatan & Pelaporan STSU
**Unit Pengelola Taman Margasatwa Ragunan (UP TMR)**  
*Seksi Pelayanan dan Informasi — Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta*

Aplikasi web manajemen pendapatan BLUD dan pelaporan **Surat Tanda Setor Uang (STSU)** terintegrasi dengan sinkronisasi *real-time* multi-PC berbasis partisi bulanan (*Monthly Sharding*), cache lokal berkapasitas besar (*IndexedDB Vault*), rekonsiliasi Bank DKI, ruang transit otomasi Bot 3A & IWM bervalidasi tarif Perda DKI Jakarta, dashboard target & realisasi APBD (3 sheet + ekspor XLSX/PDF per sheet), portal pemantauan *Read-Only* khusus Bagian Keuangan, serta keamanan berlapis.

---

## Fitur Utama (`tmr_v20_complete`)

1. **Arsitektur Cepat & Skalabel Multi-Tahun:**
   - **Firestore Monthly Sharding** (`tmr_report_months/{YYYY-MM}` & `tmr_bank_months/{YYYY-MM}`) + *Delta Sync Engine* + proteksi batas 1 MB cold-storage.
   - **IndexedDB Vault** (`localDbCache.js`) untuk menampung data multi-tahun tanpa batas 5 MB `localStorage` dan tanpa freeze UI.
   - **Vite Code-Splitting (`React.lazy` & `manualChunks`):** muat awal super ringan (~219 KB chunk utama).
   - **Hemat Kuota Vercel:** cache API fasilitas/promo 6 jam tanpa auto-fetch `?date=semua`.

2. **Keamanan Berlapis & Pemisahan Peran (RBAC):**
   - **HTTP Security Headers** (`vercel.json`), **Anti Brute-Force Login** (kunci bertingkat 60 dtk / 5 mnt / 15 mnt), **Auto-Logout Idle 30 Menit**, pembersihan total cache `localStorage` + `IndexedDB` saat Logout, anti-XSS preview bukti transfer, serta aturan ketat [firestore.rules](./firestore.rules) (`allow delete: if false`).
   - **Portal Khusus Bagian Keuangan (`usertmr@ragunanzoo.com`):** Akses *100% Read-Only* langsung ke **1. Master Rekapitulasi Harian** dan **2. Realisasi Pendapatan (3 Sheet)** lengkap dengan download Excel, XLSX, & PDF.

3. **Dashboard Target Pendapatan & Realisasi 3 Sheet (Siap 2027):**
   - **Target Pendapatan (`TargetManager.jsx`):** Dashboard capaian eksekutif vs APBD (`Rp 103.230.000.000`), grafik tren bulanan/kumulatif, *Smart Breakdown (AI)* 44 pos, serta fitur **Kunci / Buka Kunci Target (APBD & APBD-P)**.
   - **Laporan Realisasi Pendapatan (3 Sheet):** Sheet 1 (`TH`), Sheet 2 (`Rincian vs Rencana`, Volume bilangan bulat), dan Sheet 3 (`Ringkasan APBD`). Tahun 2026 mengunci Jan–30 Nov sesuai data resmi & Des 100% live; tahun 2027+ 100% live. Masing-masing dari 3 laporan dapat diunduh langsung dalam format **PDF** maupun **XLSX asli**.

4. **Operasional Harian STSU, Cek Rekon Bank & Tutup Buku:**
   - Input STSU Utama (SU) & Lain-lain (SU/L) dengan *Auto-Split / Auto-Merge*, panel floating **Cek Rekon Bank** (default tertutup/*collapsed* per kategori, baru expand saat diklik), aturan **Susulan Lintas Bulan** ramah tutup buku, serta **Jadwal Pejabat Plh. Dinamis**.
   - **Rekon Bank DKI:** Tanpa pemotongan 2.000 baris + pagination tampilan List, multi-alokasi, pelepasan parsial, & edit tanggal transfer admin.
   - **Ruang Transit Bot 3A & IWM:** Mode timpa per-kategori + validasi tarif Perda DKI Jakarta.

5. **Cetak Dokumen Resmi Multi-Format:**
   - *Format Baru Pemasaran (23 Pos Baku)*, *Format Dinas STSU Per Kategori (9 Template Berkop Jaya Raya & TMR)*, *Format STSU & Bukti Rekonsiliasi Per Channel (2 Lembar)*, dan *Mode Cetak NCR Dot Matrix A5*.

6. **Pusat Cadangan Lengkap (v20 + Checksum) & Backup Web App Lokal:**
   - Cadangan `.json` penuh (seluruh STSU, mutasi bank, Plh., target & kunci APBD/APBD-P, tutup buku, & cache) dengan verifikasi **`integrityChecksum`**.
   - Skrip 1-klik Windows: **`JALANKAN_LOKAL.bat`** (menjalankan web app lokal di `http://localhost:4173` bila Vercel gangguan) dan **`BACKUP_WEBAPP_LOKAL.bat`** (mengemas arsip `.zip` siap simpan ke harddisk eksternal/Google Drive).

---

## Dokumentasi Lengkap
- **[DOKUMENTASI_LOGIC_SISTEM.md](./DOKUMENTASI_LOGIC_SISTEM.md)** — Arsitektur teknis, logika bisnis, skema database, struktur file, dan SOP operasional + transisi 2027.
- **[SECURITY_GUIDE.md](./SECURITY_GUIDE.md)** — Panduan pengamanan aplikasi, Firebase Console, Google Cloud API Key, dan GitHub.
- **[firestore.rules](./firestore.rules)** — Aturan keamanan Firestore siap *Publish*.

---

## Menjalankan & Mem-backup Secara Lokal (Windows)
- **Cara Tercepat (1 Klik):**
  - Klik ganda **`JALANKAN_LOKAL.bat`** untuk menjalankan aplikasi secara lokal (`http://localhost:4173`, bisa diakses via LAN kantor).
  - Klik ganda **`BACKUP_WEBAPP_LOKAL.bat`** untuk membuat file arsip `.zip` di folder `backup_lokal_webapp/`.
- **Via Terminal (Node.js v18+):**
  ```bash
  npm install
  npm run dev      # Mode pengembangan
  npm run build    # Bangun paket produksi teroptimasi (dist/)
  npm run preview  # Jalankan hasil build lokal
  ```
