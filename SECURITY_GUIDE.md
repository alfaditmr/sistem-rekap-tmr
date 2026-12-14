# Panduan Pengamanan Maksimal — Sistem Rekap STSU TMR

File ini merangkum seluruh lapisan keamanan yang sudah aktif di kode aplikasi **serta 4 langkah wajib di Firebase Console / Google Cloud / GitHub** yang hanya bisa diaktifkan oleh pemilik akun.

---

## A. Pengamanan yang Sudah Aktif Otomatis di Aplikasi

1. **HTTP Security Headers (`vercel.json`)**
   - `X-Frame-Options: DENY` & `CSP frame-ancestors 'none'` — memblokir serangan *clickjacking* / embed iframe ilegal.
   - `X-Content-Type-Options: nosniff` — mencegah *MIME sniffing*.
   - `Strict-Transport-Security (HSTS)` — memaksa koneksi HTTPS terenkripsi.
   - `Permissions-Policy` — mematikan akses kamera, mikrofon, GPS, USB, dan payment API yang tidak diperlukan.
   - `Referrer-Policy: strict-origin-when-cross-origin` — mencegah kebocoran URL internal.
2. **Proteksi Brute-Force Login (`src/utils/securityHelper.js` & `src/App.jsx`)**
   - 5× gagal login berturut-turut → kunci sementara **60 detik**.
   - 8× gagal login → kunci **5 menit**.
   - 10×+ gagal login → kunci **15 menit**.
   - Pesan error generik (tidak membocorkan apakah email terdaftar atau salah password).
3. **Auto-Logout Idle 30 Menit & Pembersihan Total Cache Lokal**
   - Jika tidak ada aktivitas selama **30 menit** (peringatan di menit ke-28), sesi otomatis keluar.
   - Baik saat *Logout Manual* maupun *Auto-Logout Idle*, seluruh cache keuangan di `localStorage` (`tmr_v19_*`, `tmr_api_*`) dan state di memori browser langsung dihapus bersih — aman dipakai di komputer kantor bersama.
4. **Anti-XSS & Anti-Tabnabbing**
   - Preview bukti transfer di `RekonBankTab.jsx` tidak lagi memakai `document.write()` HTML mentah, melainkan validasi ketat protokol/MIME + DOM `createElement('img')` dan `noopener,noreferrer`.
5. **Proteksi Restore Backup JSON**
   - Memvalidasi ekstensi `.json`, batas ukuran maksimal 25 MB, validasi struktur objek, dan menghapus kunci berbahaya (`__proto__`, `constructor`, `prototype`) untuk mencegah *Prototype Pollution*.
6. **Proteksi Operasional Data & RBAC (Admin vs Bagian Keuangan)**
   - Tutup Buku Bulanan + Kunci Target Pendapatan (APBD / APBD-P) + Verifikasi ulang password admin saat Reset STSU + Menghapus fungsi `signInAnonymously`.
   - Pemisahan peran akses (`src/utils/roleHelper.js` & `firestore.rules`): akun **`usertmr@ragunanzoo.com`** (Bagian Keuangan) otomatis diarahkan ke portal *Read-Only* (hanya dapat melihat & mengunduh *Master Rekapitulasi Harian* & *Realisasi Pendapatan 3 Sheet*), dan seluruh operasi tulis/ubah/hapus diblokir baik di aplikasi maupun di server Firestore.

---

## B. 4 Langkah Wajib di Console Pemilik Akun (Sangat Penting!)

Pengamanan kode frontend saja **tidak cukup** jika pintu belakang di server Cloud masih terbuka. Pastikan 4 hal ini diterapkan:

### 1. Pasang `firestore.rules` di Firebase Console (WAJIB!)
1. Buka **Firebase Console** → Project **`rekap-stsu`** → **Firestore Database** → tab **Rules**.
2. Salin seluruh isi file `firestore.rules` di repositori ini, tempel ke editor Rules.
3. *(Sangat disarankan)* Isi daftar email resmi petugas/admin TMR di fungsi `isAuthorizedTmrUser()` agar hanya email terdaftar yang boleh akses.
4. Klik **Publish**.

> Efeknya: siapapun yang mencoba menembak API Firestore langsung dari luar web tanpa login akan langsung ditolak (`PERMISSION_DENIED`), dan perintah `deleteDoc` ditolak permanen.

### 2. Kunci Pengaturan Firebase Authentication
Di **Firebase Console → Authentication**:
- **Sign-in method:** Pastikan **HANYA Email/Password** yang aktif. Pastikan **Anonymous** = **Disabled**.
- **Settings → User actions:** Matikan pendaftaran publik bila ada, aktifkan **Email enumeration protection**.
- **Settings → Authorized domains:** Hapus domain yang tidak dipakai; sisakan hanya `sistem-rekap-tmr.vercel.app`, `rekap-stsu.firebaseapp.com`, dan `localhost`.
- Gunakan password kuat (minimal 12 karakter kombinasi huruf besar, kecil, angka, simbol) untuk setiap akun petugas.

### 3. Batasi Firebase Web API Key Hanya ke Domain Resmi (Google Cloud Console)
1. Buka **Google Cloud Console** → Project **`rekap-stsu`** → **APIs & Services → Credentials**.
2. Klik API Key Web (`AIzaSyB...`).
3. Pada bagian **Application restrictions**, pilih **Websites (HTTP referrers)** lalu tambahkan:
   - `https://sistem-rekap-tmr.vercel.app/*`
   - `http://localhost:*/*` *(jika masih diperlukan untuk pengembangan lokal)*
4. Klik **Save**.

> Efeknya: jika orang iseng menyalin API key dari Inspect Element dan menjalankannya dari situs/script lain, Google langsung memblokirnya.

### 4. Pastikan Repositori GitHub Berstatus PRIVATE
1. Buka `https://github.com/alfaditmr/sistem-rekap-tmr/settings`.
2. Pastikan **Repository Visibility = Private** (bukan Public), karena repositori berisi file template/laporan Excel internal TMR.
