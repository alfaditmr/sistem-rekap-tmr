# DOKUMENTASI LENGKAP ARSITEKTUR, KEAMANAN & LOGIKA SISTEM
## Sistem Rekapitulasi Pendapatan & Pelaporan STSU
**Unit Pengelola Taman Margasatwa Ragunan (UP TMR) — Seksi Pelayanan dan Informasi**
**Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta**
*Versi Arsitektur: `tmr_v20_complete` | Pembaruan: 14 Desember 2026 (Siap Tahun Anggaran 2027+)*

---

## DAFTAR ISI
1. [Ringkasan Eksekutif & Stack Teknologi](#1-ringkasan-eksekutif--stack-teknologi)
2. [Arsitektur Penyimpanan, Performa & Skalabilitas Multi-Tahun](#2-arsitektur-penyimpanan-performa--skalabilitas-multi-tahun)
3. [Keamanan Aplikasi, Autentikasi & Firestore Rules](#3-keamanan-aplikasi-autentikasi--firestore-rules)
4. [Hak Akses (RBAC) & Portal Khusus Bagian Keuangan (Read-Only)](#4-hak-akses-rbac--portal-khusus-bagian-keuangan-read-only)
5. [Pusat Cadangan Lengkap (v20 + Checksum) & Backup Web App Lokal](#5-pusat-cadangan-lengkap-v20--checksum--backup-web-app-lokal)
6. [Fitur Tutup Buku Bulanan & Jadwal Pejabat Plh. Dinamis](#6-fitur-tutup-buku-bulanan--jadwal-pejabat-plh-dinamis)
7. [Operasional Harian: STSU Utama, Lain-lain, Status Koneksi Bank & Susulan Lintas Bulan](#7-operasional-harian-stsu-utama-lain-lain-status-koneksi-bank--susulan-lintas-bulan)
8. [Rekonsiliasi Mutasi Bank DKI, Multi-Alokasi, & Edit Tanggal Transfer](#8-rekonsiliasi-mutasi-bank-dki-multi-alokasi--edit-tanggal-transfer)
9. [Penarikan Bot Integrasi (3A & IWM), Mode Timpa Per-Kategori & Validasi Tarif Perda](#9-penarikan-bot-integrasi-3a--iwm-mode-timpa-per-kategori--validasi-tarif-perda)
10. [Dashboard Target Pendapatan & Kunci Revisi APBD / APBD-P](#10-dashboard-target-pendapatan--kunci-revisi-apbd--apbd-p)
11. [Pusat Laporan, Realisasi Pendapatan (3 Sheet) & Ekspor XLSX/PDF Individual](#11-pusat-laporan-realisasi-pendapatan-3-sheet--ekspor-xlsxpdf-individual)
12. [Format Cetak Dokumen Resmi STSU & Bukti Rekonsiliasi Per Channel](#12-format-cetak-dokumen-resmi-stsu--bukti-rekonsiliasi-per-channel)
13. [Struktur File & Komponen Modular](#13-struktur-file--komponen-modular)
14. [SOP Operasional Harian, Monitoring Keuangan, Bulanan & Transisi Tahun Anggaran 2027](#14-sop-operasional-harian-monitoring-keuangan-bulanan--transisi-tahun-anggaran-2027)

---

## 1. Ringkasan Eksekutif & Stack Teknologi

**Sistem Rekapitulasi STSU TMR** adalah aplikasi web manajemen pendapatan BLUD terintegrasi untuk UP Taman Margasatwa Ragunan yang mencakup pencatatan STSU harian, validasi tarif Perda DKI Jakarta, rekonsiliasi rekening koran Bank DKI, pencetakan dokumen STSU resmi kedinasan, laporan realisasi APBD 3 sheet (XLSX asli & PDF), hingga dashboard eksekutif pencapaian target pendapatan.

### Stack Teknologi
- **Frontend Core:** React 18, Vite 5 (dengan *code-splitting* `React.lazy` & `manualChunks`), Tailwind CSS, Lucide Icons.
- **Database Cloud & Real-Time Sync:** Google Firebase Cloud Firestore (*Monthly Sharding* + *Delta Sync Engine*) & Firebase Authentication (Email/Password).
- **Penyimpanan Lokal Berkapasitas Besar:** Dual-layer **IndexedDB** (`tmr_local_vault_v1`, asinkron, ratusan MB) untuk data transaksi berat (`allReports`, `bankRows`) + `localStorage` untuk konfigurasi ringan.
- **Ekspor Dokumen Resmi:**
  - **XLSX Asli (Office Open XML):** `xlsxZipBuilder.js` + `realisasiSingleExporter.js` (zero-dependency, lengkap border/warna/merge/format angka tanpa peringatan Excel).
  - **Excel Multi-Sheet (`.xls`):** `realisasiExcelExporter.js` & `reportExcelExporter.js`.
  - **PDF Siap Cetak:** `html2pdf.js` dengan stage presisi koordinat `(0,0)`, orientasi otomatis A4 Portrait/Landscape/A3 Landscape, bebas bug header `rowspan` terpotong.
- **Hosting & Repositori:** GitHub (`alfaditmr/sistem-rekap-tmr`, Private) & Vercel Deployment (`vercel.json` Security Headers) + **Server Lokal Windows (`JALANKAN_LOKAL.bat`)**.

---

## 2. Arsitektur Penyimpanan, Performa & Skalabilitas Multi-Tahun

Aplikasi dirancang agar tetap cepat dan aman meskipun data telah berjalan 3–5+ tahun ke depan:

### 2.1 Monthly Sharding Firestore & Delta Sync
- **`tmr_report_months/{YYYY-MM}`:** Partisi laporan STSU harian khusus bulan tersebut (~15–35 KB/dokumen).
- **`tmr_bank_months/{YYYY-MM}`:** Partisi baris mutasi Bank DKI khusus bulan tersebut (~10–40 KB/dokumen).
- **`tmr_data/master_config`:** Konfigurasi terpusat (pejabat TTD & jadwal Plh., kategori, target APBD & status kunci APBD-P, status tutup buku).
- **Proteksi Batas 1 MB Cold-Storage (`scheduleMasterColdBackup`):** Dokumen cold-storage monolitik otomatis dilewati bila ukuran total payload melebihi **750 KB** agar tidak pernah memicu error batas keras 1 MB Firestore; partisi bulanan tetap menjadi *Single Source of Truth*.
- **Delta Hash Engine:** Setiap simpan hanya mengunggah partisi bulan yang benar-benar berubah (menghemat >95% kuota tulis Firebase).

### 2.2 Optimasi Performa & Skalabilitas
1. **IndexedDB Vault (`src/utils/localDbCache.js`):** Data berat (`allReports`, `bankRows`) disimpan asinkron ke IndexedDB sehingga bebas dari batas 5 MB `localStorage` dan tidak membekukan layar saat mengetik.
2. **Code-Splitting & Vendor Caching (`vite.config.js` + `React.lazy`):** Modul berat (`TargetManager`, `RekonBankTab`, `RekapExcelTab`, `PrintPreviewTab`, `MasterSettingsTab`, `KalenderTab`, `TransitModal`) dimuat secara *on-demand* dan library vendor (`vendor-react`, `vendor-firebase`, `vendor-icons`, `vendor-csv`, `chunk-exporters`) dipisah agar muat awal turun drastis.
3. **O(1) Single-Date Cloning (`cloneReportDates`):** Menggantikan deep-clone seluruh database multi-tahun pada aksi harian (edit, injeksi transit, pasang/lepas mutasi) menjadi kloning khusus 1 tanggal terdampak.
4. **Mutasi Bank Tanpa Batas Pemotongan + Pagination List View (`RekonBankTab.jsx`):** Batas pemotongan 2.000 baris lama telah dihapus (seluruh mutasi lintas tahun terjaga 100%) dan tampilan List dirender per **10 kelompok tanggal** dengan tombol *Tampilkan 10 Tanggal Berikutnya / Tampilkan Semua*.
5. **Penghematan Fast Origin Transfer Vercel (`reportDataHelper.js`):** Menghilangkan auto-fetch `?date=semua` ke API Fasilitas/Promo saat buka halaman atau pindah tab; diganti cache 6 jam + in-flight deduplication + merge inkremental per tanggal.

---

## 3. Keamanan Aplikasi, Autentikasi & Firestore Rules

Detail langkah pengamanan server tersedia pada [SECURITY_GUIDE.md](SECURITY_GUIDE.md) dan [firestore.rules](firestore.rules):
1. **HTTP Security Headers (`vercel.json`):** `X-Frame-Options: DENY`, `CSP frame-ancestors 'none'`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security (HSTS)`, `Referrer-Policy`, dan `Permissions-Policy`.
2. **Proteksi Brute-Force Login (`securityHelper.js`):** Salah login 5× → kunci 60 detik; 8× → kunci 5 menit; 10×+ → kunci 15 menit dengan hitung mundur di layar login.
3. **Auto-Logout Idle 30 Menit & Pembersihan Total Cache Lokal:** Peringatan pada menit ke-28, otomatis keluar pada menit ke-30; seluruh cache `localStorage` dan **IndexedDB** langsung dihapus bersih saat Logout manual maupun idle (aman untuk PC kantor bersama).
4. **Anti-XSS & Anti-Tabnabbing:** Preview bukti transfer menggunakan validasi protokol/MIME ketat (`openSafeProofOrUrl`) + DOM `createElement('img')` + `noopener,noreferrer` tanpa `document.write()`.
5. **Sanitasi Restore JSON:** Validasi ekstensi `.json`, batas 25 MB, penghapusan kunci berbahaya (`__proto__`, `constructor`, `prototype`), dan verifikasi `integrityChecksum`.
6. **Firestore Rules & RBAC (`firestore.rules` + `src/utils/roleHelper.js`):** Memblokir seluruh akses tanpa login Email/Password (`signInAnonymously` telah dihapus), memblokir `deleteDoc` permanen (`allow delete: if false`), dan menerapkan pemisahan hak akses berbasis email (`isFinanceViewerEmail()`) sehingga akun **Bagian Keuangan (`usertmr@ragunanzoo.com`)** hanya diizinkan **Baca (Read-Only)** langsung di level server Firestore maupun antarmuka aplikasi.

---

## 4. Hak Akses (RBAC) & Portal Khusus Bagian Keuangan (Read-Only)

Aplikasi mendukung pemisahan peran otomatis berdasarkan email akun Firebase Authentication (`src/utils/roleHelper.js`) tanpa mengganggu operasional admin Pelayanan:

| Peran | Akun Login | Hak Akses Aplikasi | Hak Akses Firestore (`firestore.rules`) |
| --- | --- | --- | --- |
| **Admin Pelayanan (Full Access)** | Email petugas / admin Pelayanan | Akses penuh seluruh menu (Kalender, Input Harian, Rekon Bank, Cetak STSU, Pusat Laporan, Target Pendapatan, Master & Pusat Cadangan). | `allow read, create, update` (penghapusan permanen `delete` diblokir). |
| **Viewer Bagian Keuangan (Read-Only)** | `usertmr@ragunanzoo.com` | Langsung diarahkan ke **Portal Monitoring Keuangan (`FinanceDashboardView.jsx`)** yang **hanya** menampilkan 2 menu: **(1) Master Rekapitulasi Harian** dan **(2) Realisasi Pendapatan (3 Sheet)**. | `allow read: if true` (saat login) dan **`allow write: if false`** untuk seluruh koleksi. |

### Fitur & Perlindungan Portal Bagian Keuangan
1. **Navigasi Terisolasi & Ringkas:** Hanya menampilkan tab **Master Rekapitulasi Harian** (`RekapExcelTab.jsx` dengan mode `financeViewerMode`) dan **Realisasi Pendapatan (3 Sheet)** (`RealisasiPendapatanReport.jsx` dengan mode `readOnly`), lengkap dengan tombol **Refresh Data Cloud** (`pullLatestFromCloud(true)`) untuk menarik rekap terbaru dari bagian Pelayanan secara real-time.
2. **Ekspor Penuh Tanpa Risiko Ubah Data:** Bagian Keuangan tetap dapat mengunduh **Excel (`.xls`) Master Rekapitulasi Harian**, **Excel 3 Sheet Realisasi**, serta **XLSX asli & PDF individual untuk Sheet 1, Sheet 2, dan Sheet 3**; tombol ubah/simpan (seperti *Atur Rencana / APBD*, *Rekon Pelimpahan Bank*, *Input*, *Rekon Bank*, *Master*) disembunyikan sepenuhnya.
3. **Proteksi Ganda (Client + Server):** Selain disembunyikan di UI dan diblokir pada `App.jsx` (`if (isFinanceViewer) return;` di setiap fungsi simpan Cloud), aturan **`firestore.rules`** juga menolak keras segala upaya `create`/`update`/`delete` dari email `usertmr@ragunanzoo.com`.

---

## 5. Pusat Cadangan Lengkap (v20 + Checksum) & Backup Web App Lokal

### 5.1 Skema Cadangan Data Lengkap (`tmr_v20_complete`)
Menu **Master > Pusat Cadangan** mengekspor 1 berkas `.json` utuh (kompatibel mundur dengan `tmr_v19`) yang memuat **100% seluruh data dan konfigurasi aplikasi**:
- `allReports`: seluruh STSU Harian (SU & SUL), status koneksi bank, keterangan manual non-bank, tanggal transfer yang diedit admin, susulan lintas bulan, override TTD harian, dan ringkasan channel 3A/IWM.
- `bankRows`: seluruh mutasi Bank DKI, status pasangkan/linked, multi-alokasi, dan tautan bukti transfer.
- `signatures`: data pejabat penandatangan utama + **`plhSchedules`** (jadwal Plh. per rentang tanggal).
- `categories`: seluruh kategori & 21 sub-kategori baku Pemakaian Fasilitas TMR.
- `targets`: seluruh target pendapatan tahunan 44 pos (**`_realisasiByYear`**) & status kunci/revisi APBD/APBD-P (**`_realisasiLockByYear`**).
- `closedMonths`: seluruh status kunci Tutup Buku bulanan.
- `apiIpAddress`, `rekonOfficerName`, dan `apiDataCache` (cache metadata penyewa fasilitas/promo).
- **`integrityChecksum` (`fnv1a_*`):** Diverifikasi otomatis saat Restore; file yang rusak/terpotong ditolak sebelum menimpa database.

### 5.2 Backup Web App Lokal (Bisa Jalan Tanpa Vercel)
Dua skrip siap klik telah disediakan di root proyek:
1. **`JALANKAN_LOKAL.bat`**: Menjalankan server lokal dari build `dist/` (`http://localhost:4173`, dapat diakses seluruh PC di jaringan LAN kantor) bila sewaktu-waktu Vercel mengalami gangguan.
2. **`BACKUP_WEBAPP_LOKAL.bat`**: Mengemas seluruh kode sumber, hasil build `dist/`, `firestore.rules`, `vercel.json`, dokumentasi, dan launcher menjadi 1 file ZIP ringan di folder `backup_lokal_webapp/` siap disimpan ke Harddisk Eksternal / Google Drive Dinas.

### 5.3 SOP Ketahanan Data (Aturan 3-2-1)
- Simpan **3 salinan** (Cloud Firestore + PC Kantor + Harddisk Eksternal/Google Drive Dinas).
- Wajib unduh **Backup Data `.json`** setiap akhir pekan dan sesaat setelah **Tutup Buku Bulanan**.
- Jalankan **`BACKUP_WEBAPP_LOKAL.bat`** setiap kali ada pembaruan fitur besar.

---

## 6. Fitur Tutup Buku Bulanan & Jadwal Pejabat Plh. Dinamis

### 6.1 Tutup Buku Bulanan (`closedMonths`)
- Mengunci seluruh input, penghapusan, penarikan transit, pasangan/pelepasan mutasi bank, nomor urut STSU, dan tanggal TTD untuk bulan `YYYY-MM` yang sudah selesai diaudit/ditutup buku.
- Pembukaan kembali hanya dapat dilakukan oleh Admin melalui **Master > Tutup Buku Bulanan** dengan konfirmasi eksplisit.

### 6.2 Penandatangan Dinamis & Jadwal Plh. (`MasterSettingsTab.jsx` & `signatureHelper.js`)
- Mendukung pengaturan **Jadwal Plh.** (Pelaksana Harian) berdasarkan rentang tanggal mulai s.d. tanggal selesai untuk Kepala Seksi maupun Bendahara Penerimaan, lengkap dengan nama, gelar resmi (`Afriana Pulungan, S.Si., M.AP.` / Plh.), dan NIP otomatis.
- Mendukung *override* pejabat penandatangan per dokumen/tanggal pada tab Cetak STSU (selama bulan belum tutup buku).

---

## 7. Operasional Harian: STSU Utama, Lain-lain, Status Koneksi Bank & Susulan Lintas Bulan

- **Auto-Split & Auto-Merge STSU Lain-lain:** Kategori berbeda pada hari yang sama dipisah ke `lain_1`, `lain_2`, dst.; kategori sama digabung otomatis berikut seluruh `bankAllocations`.
- **Panel Floating Cek Rekon Bank (`FloatingBankStatusPanel.jsx`):**
  - Posisi default di kiri layar (dapat dipindah ke kanan atau diciutkan), menampilkan gabungan status **SU + SUL** dengan pembeda visual jelas.
  - **Default Tertutup (*Collapsed*) per Kategori:** Saat panel dibuka di menu Input, seluruh kelompok kategori (seperti *E-Ticketing Old Gate*, *New Gate*, *Ticket Online*, *TVM*, *Satwa Jinak*, dsb.) ditampilkan dalam posisi **tertutup (`>`)** agar ringkas dan tidak memakan layar; rincian item di dalamnya baru terbuka (`v`) ketika kategori tersebut diklik.
  - Setiap input pada tanggal kalender wajib memiliki koneksi mutasi bank **atau** keterangan manual wajib-isi (misal masuk rekening lain/Kas Daerah) agar status menjadi terverifikasi.
  - Tombol **Cek Bank** langsung membuka tab Rekon Bank tepat pada tanggal yang sedang diperiksa.
- **Aturan Susulan Lintas Bulan (`rekonSusulanHelper.js`):**
  - Jika transaksi susulan berasal dari bulan yang **sudah tutup buku**, nominal dicatat pada **tanggal masuk uang** dengan keterangan `"Susulan tanggal ..."`, tanpa mengganggu angka bulan yang sudah ditutup.
  - Jika susulan *forward* (`validDate` di bulan berikutnya) sudah tercatat pada bulan sebelumnya, nominal tidak dimunculkan ganda di bulan masuk uang.
  - Baris susulan turut tampil sinkron di **Rekon: Rekap Semua Channel** dan masing-masing rekon channel individu.

---

## 8. Rekonsiliasi Mutasi Bank DKI, Multi-Alokasi, & Edit Tanggal Transfer

- Mendukung impor CSV rekening koran Bank DKI tanpa batas 2.000 baris, deteksi duplikasi otomatis, serta penghormatan terhadap status Tutup Buku.
- **Multi-Alokasi & Pelepasan Parsial:** 1 pos STSU dapat terhubung ke beberapa mutasi bank (dan 1 mutasi bank gabungan dapat dipasangkan ke beberapa item/tanggal sewa dalam satu kategori, misal gabungan nominal reguler + susulan).
- **Proteksi Nama Penyewa Gabungan (Tempat + Listrik):** Saat 1 transfer gabungan dipecah ke Fasilitas Tempat dan Listrik, nama penyewa otomatis dibagikan ke seluruh pecahan sehingga cetakan STSU Listrik mencantumkan nama penyewa & nominal per rombongan.
- **Edit Tanggal Transfer (Admin):** Admin dapat mengoreksi tanggal transfer bila pengunjung salah input tanggal di aplikasi fasilitas, tanpa mengubah data lain.
- **Drawer Bukti API Bersih saat Refresh:** Saat halaman Rekon Bank dimuat/refresh, daftar kartu API diawali kosong agar ringan & hemat bandwidth, sementara mutasi yang sudah dipasangkan tetap menyimpan tautan bukti transfernya.

---

## 9. Penarikan Bot Integrasi (3A & IWM), Mode Timpa Per-Kategori & Validasi Tarif Perda

- **Bot 3A (Port 5000):** New Gate, Ticket Online, TVM.
- **Bot IWM (Port 5001):** Old Gate, wahana, Pusat Primata Schmutzer, dan daftar rombongan diskon 25% (dengan deduplikasi data rombongan akurat).
- **Mode Timpa Per-Kategori (`transitInjectionHelper.js`):** Pilihan *"Timpa"* hanya menimpa kategori/channel yang sedang ditarik tanpa menghapus data kategori lain pada tanggal yang sama.
- **Validasi Tarif Resmi Perda DKI (`transitValidation.js`):** Mengecek pembulatan tarif Dewasa (4.000 / Romb 3.000), Anak (3.000 / Romb 2.250), PPS Biasa (6.000 / Romb 4.500), PPS Libur (7.500 / Romb 5.625), TSA (2.500), Parkir Gol I–III (15.000 / 12.500 / 6.000), Motor (3.000), dan Sepeda (1.000).

---

## 10. Dashboard Target Pendapatan & Kunci Revisi APBD / APBD-P

Menu **Target Pendapatan** (`TargetManager.jsx` & `targetAnalyticsHelper.js`) tersinkron 100% real-time dengan **Laporan Realisasi Pendapatan (3 Sheet)**:
- **Dashboard Capaian Eksekutif:** 4 kartu KPI utama (Realisasi BLUD, Target APBD `Rp 103.230.000.000`, Sisa Target/Kebutuhan Harian, Pengunjung & Kendaraan), *Pacing Bar* capaian vs progres waktu berjalan, grafik SVG interaktif tren bulanan/kumulatif (target Musiman vs 1/12), breakdown 7 Kode Rekening APBD, Top 5 Kontributor, Pos Unggulan (≥80%), Top 5 Gap Terbesar, dan tabel pencarian 44 pos.
- **Editor Target 44 Pos & Smart Breakdown (AI):** Mendistribusikan Target Global tahun baru ke seluruh 44 pos secara presisi sesuai pola APBD 2026 atau Realisasi Historis 2026, dilengkapi tombol **Salin APBD 2026**.
- **Fitur Kunci / Buka Kunci Target (APBD & APBD-P):** Target dapat dikunci (*Read-Only*) agar aman dari salah klik, dan dapat dibuka sewaktu-waktu dengan konfirmasi jika terjadi perubahan **APBD-P** di tengah tahun (tersinkron di Dashboard Target maupun Modal Laporan Realisasi).

---

## 11. Pusat Laporan, Realisasi Pendapatan (3 Sheet) & Ekspor XLSX/PDF Individual

Menu **Pusat Laporan** (`RekapExcelTab.jsx`) menyediakan seluruh laporan kedinasan:
1. **Master Rekapitulasi Harian** (mengikuti persis urutan sheet bulanan `INPUT 2026.xls`).
2. **STSU Kas Daerah (Jagir)**, **Pengunjung & Wahana**, **Ticketing & Gate**, **Sewa Tempat & Promo**, dan **Rekonsiliasi Mitra (Semua Channel + per Channel + E-Car + Foto Satwa)**.
3. **Realisasi Pendapatan (3 Sheet)** (`RealisasiPendapatanReport.jsx`, `realisasiReportHelper.js`, `realisasiSingleExporter.js`):
   - **Sheet 1 (`TH YYYY`):** Rekap Pengunjung, Kendaraan, & Pendapatan Bulanan Jan–Des (ejaan nama bulan baku KBBI: *Februari*, *November*, *Kerja Sama Pihak Ketiga*, *Provinsi DKI Jakarta*, `s.d.`).
   - **Sheet 2 (Rincian vs Rencana):** Perbandingan 44 pos Retribusi Jasa Usaha + BLUD Lain-Lain vs Rencana APBD (`Rp 103.230.000.000`) dengan seluruh kolom **Volume dibulatkan ke bilangan bulat (`#,##0`)** dan pemetaan akurat untuk *Jasa Foto* (`juru_foto`) serta *Pemandu Wisata* (`pemandu_id`/`pemandu_en`).
   - **Sheet 3 (Ringkasan APBD):** Ringkasan eksekutif 7 Kode Rekening APBD + Total.
   - **Aturan Sumber Data:** Tahun **2026** mengunci **Januari s.d. 30 November 2026** sesuai data resmi (`Rp 39.454.728.939`) dan mengambil **Desember 2026** 100% live dari aplikasi; tahun **2027 ke atas** 100% live dari aplikasi tanpa baseline 2026.
   - **Ekspor Fleksibel:** Tersedia **Download Excel 3 Sheet (`.xls`)** sekaligus tombol **Download PDF** dan **Download XLSX asli (`.xlsx`)** untuk **masing-masing dari ke-3 laporan**.

---

## 12. Format Cetak Dokumen Resmi STSU & Bukti Rekonsiliasi Per Channel

Menu **Cetak STSU** (`PrintPreviewTab.jsx`) mendukung:
1. **Format Baru Pemasaran (Hasil Retribusi — 23 Pos Baku):** Font Arial kedinasan, rincian penyewa, terbilang, dan 2 kolom TTD dinamis.
2. **Format Dinas STSU (Per Kategori — 9 Template Berkop Resmi Jaya Raya & TMR):** Foto Satwa, Juru Foto, Pedagang Autodebet, E-Car, Listrik (termasuk nominal per rombongan), Kerja Sama, Jasa Giro, Bank Sampah, dan Paket Wisata Edukasi.
3. **Format STSU & Bukti Rekonsiliasi Per Channel (2 Lembar):** Lembar 1 STSU Portrait & Lembar 2 Bukti Rekon K-2 Landscape (menampilkan seluruh baris meski nominal 0 untuk TVM/Online/New Gate, font Arial seragam dengan Format Pemasaran, jarak TTD presisi) + Laporan Rombongan IWM 11 Kolom.
4. **Mode Cetak NCR Dot Matrix A5:** Kalibrasi *drag-and-drop* bebas untuk kertas rangkap 3.

---

## 13. Struktur File & Komponen Modular

```text
sistem-rekap-tmr/
├── firestore.rules                            # Aturan keamanan Firestore siap publish
├── vercel.json                                # HTTP Security Headers (anti-clickjacking, HSTS, CSP)
├── vite.config.js                             # Konfigurasi Vite + manualChunks code-splitting
├── SECURITY_GUIDE.md                          # Panduan keamanan server Firebase, Google Cloud & GitHub
├── DOKUMENTASI_LOGIC_SISTEM.md                # Dokumentasi lengkap sistem (dokumen ini)
├── JALANKAN_LOKAL.bat                         # Launcher 1-klik menjalankan Web App lokal (tanpa Vercel)
├── BACKUP_WEBAPP_LOKAL.bat                    # Skrip 1-klik arsip ZIP Web App lengkap
├── public/assets/                             # Logo resmi Jaya Raya & TMR (transparan)
└── src/
    ├── App.jsx                                # State global, lazy routes, sharding sync, & Backup/Restore v20
    ├── RekonBankTab.jsx                       # Rekonsiliasi Bank DKI, multi-alokasi, & pagination list
    ├── TargetManager.jsx                      # Dashboard Capaian Target Pendapatan + Editor APBD/APBD-P
    ├── services/
    │   ├── firebase.js                        # Inisialisasi Firebase Auth (Email/Password) & Firestore
    │   └── transitBotService.js               # Klien Bot 3A & IWM + Smart Mapping AI
    ├── data/
    │   └── realisasiBaseline2026.js           # Struktur 44 pos APBD, target 2026 (103,23 M), & baseline Jan–Nov 2026
    ├── components/
    │   ├── calendar/KalenderTab.jsx           # Kalender monitoring harian & indikator belum terkoneksi bank
    │   ├── input/InputHarianTab.jsx           # Form input STSU Utama & Lain-lain
    │   ├── input/FloatingBankStatusPanel.jsx  # Panel floating Cek Rekon Bank (SU + SUL, default collapsed)
    │   ├── dashboard/FinanceDashboardView.jsx # Portal Read-Only Bagian Keuangan (Master Rekap + Realisasi 3 Sheet)
    │   ├── dashboard/RekapExcelTab.jsx        # Pusat Laporan kedinasan (mendukung mode financeViewerMode)
    │   ├── dashboard/reports/                 # RealisasiPendapatanReport, Ticketing, Pengunjung, StsuKasDaerah, FasilitasPromo
    │   ├── pelimpahan/PelimpahanBankModal.jsx # Generator pesan pelimpahan bank (WA)
    │   ├── print/                             # PrintPreviewTab, FormatPemasaran, FormatDinasStsu, FormatRekonChannel, DraggableElement
    │   ├── settings/MasterSettingsTab.jsx     # Master Kategori, Pejabat TTD & Plh., Tutup Buku, Pusat Cadangan
    │   └── transit/TransitModal.jsx           # Ruang Transit penarikan & validasi tarif Bot 3A/IWM
    └── utils/
        ├── localDbCache.js                    # Cache IndexedDB asinkron berkapasitas besar
        ├── roleHelper.js                      # Pemetaan hak akses RBAC (Admin Pelayanan vs Keuangan Read-Only)
        ├── securityHelper.js                  # Brute-force guard, purge cache logout, anti-XSS, checksum, cloneReportDates
        ├── realisasiReportHelper.js           # Mesin agregasi Realisasi 3 Sheet (Volume bulat & isolasi 2026 vs 2027+)
        ├── realisasiExcelExporter.js          # Ekspor 1 file Excel (.xls) multi-sheet (3 sheet)
        ├── realisasiSingleExporter.js         # Ekspor individual XLSX asli & PDF per sheet (1, 2, 3)
        ├── xlsxZipBuilder.js                  # Pembangun arsip ZIP Office Open XML (.xlsx) murni
        ├── targetAnalyticsHelper.js           # Analitik Dashboard Target, proyeksi pacing, & Smart Breakdown
        ├── masterRekapOrder.js                # Pemetaan urutan baku Master Rekap & pos fasilitas/foto/pemandu
        ├── rekonSusulanHelper.js              # Logika susulan lintas bulan & proteksi bulan tutup buku
        ├── transitInjectionHelper.js          # Logika timpa per-kategori saat tarik 3A/IWM
        ├── bankConnectionStatus.js            # Kalkulasi indikator koneksi mutasi bank
        ├── categoryHelper.js                  # Standardisasi 21 sub-kategori Pemakaian Fasilitas TMR
        ├── stsuTemplates.js                   # 9 template STSU Format Dinas & nominal per rombongan
        ├── reportDataHelper.js                # Agregasi laporan bulanan + cache API 6 jam hemat Vercel
        ├── reportExcelExporter.js             # Ekspor Excel laporan bulanan kedinasan
        ├── transitValidation.js               # Validasi tarif resmi Perda DKI Jakarta
        └── formatters.js                      # Format rupiah, terbilang, tanggal Indonesia, sanitasi Firestore
```

---

## 14. SOP Operasional Harian, Monitoring Keuangan, Bulanan & Transisi Tahun Anggaran 2027

### 14.1 Operasional Harian (Bagian Pelayanan)
1. Login dengan akun resmi admin Pelayanan TMR (sesi otomatis keluar setelah 30 menit tidak aktif).
2. Tarik data tiket (**Tarik 3A** & **Tarik IWM**), verifikasi lencana hijau sesuai tarif Perda, lalu impor ke form STSU Utama.
3. Unggah CSV mutasi Bank DKI di tab **Rekon Bank**, pasangkan mutasi ke transaksi / buat STSU Lain-lain, dan cek panel floating **Cek Rekon Bank** di sisi kiri (klik judul kategori `>` untuk membuka rincian `v`) hingga seluruh pos berstatus terkoneksi atau memiliki keterangan resmi.
4. Cetak dokumen STSU resmi (Format Pemasaran / Format Dinas / Per Channel 2 Lembar / NCR).

### 14.2 Monitoring Pendapatan (Bagian Keuangan — Read-Only)
1. Login menggunakan akun khusus Bagian Keuangan (`usertmr@ragunanzoo.com`); sistem otomatis menampilkan **Portal Monitoring Keuangan (Mode Baca Saja)**.
2. Gunakan tab **Master Rekapitulasi Harian** untuk memantau uang masuk harian per tanggal (1–31) & mingguan, atau tab **Realisasi Pendapatan (3 Sheet)** untuk memantau progres tahunan terhadap Target APBD.
3. Klik tombol **Refresh Data Cloud** bila ingin menarik pembaruan terbaru dari bagian Pelayanan, lalu unduh laporan dalam format **Excel (`.xls`)**, **XLSX asli (`.xlsx`)**, atau **PDF** siap cetak sesuai kebutuhan pelaporan.

### 14.3 Akhir Minggu & Akhir Bulan
1. Buka **Pusat Laporan > Realisasi Pendapatan (3 Sheet)** untuk memeriksa capaian bulanan dan mengunduh arsip **XLSX** maupun **PDF** per sheet.
2. Tutup buku bulan bersangkutan di **Master > Tutup Buku Bulanan**.
3. Unduh **Backup Data `.json`** di **Master > Pusat Cadangan** (simpan di PC kantor + Flashdisk/Google Drive Dinas).

### 14.4 Transisi Masuk Tahun Anggaran 2027
1. Buka menu **Target Pendapatan**, pilih **Tahun: 2027**, lalu klik tab **Atur Target & Smart Breakdown**.
2. Gunakan tombol **Salin APBD 2026** atau masukkan Target Global APBD 2027 lalu klik **Smart Breakdown (AI)**, sesuaikan tiap pos sesuai DPA/APBD 2027, lalu klik **Simpan & Kunci Target**.
3. Mulai 1 Januari 2027, **Laporan Realisasi Pendapatan (3 Sheet)** dan **Dashboard Target Pendapatan** otomatis menghitung **100% real-time dari data STSU harian tahun 2027** tanpa mencampur data tahun 2026.
4. Jika di tengah tahun 2027 terjadi perubahan anggaran (**APBD-P**), klik **Buka Kunci (Revisi APBD-P)**, ubah status dokumen ke **APBD-P (Perubahan)**, sesuaikan nominal target, lalu klik **Simpan & Kunci** kembali.
