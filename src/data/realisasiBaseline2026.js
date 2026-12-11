/**
 * realisasiBaseline2026.js
 * Definisi struktur baku 3 sheet Laporan Realisasi Pendapatan & Pengunjung TMR
 * mengacu pada file resmi "format laporan/REALISASI 01 S.D 7 DESEMBER 2026.xlsx":
 *  - Sheet 1: TH 2026 (Rekap Bulanan Pengunjung, Kendaraan, & Pendapatan Jan–Des)
 *  - Sheet 2: Rincian Realisasi vs Rencana + Breakdown Bulanan Jan–Des
 *  - Sheet 3: Ringkasan Eksekutif APBD vs Realisasi per Kode Rekening
 *
 * Untuk tahun 2026:
 *  - Target / Rencana 2026 menggunakan angka resmi dari file Excel (tetap dapat diedit Admin).
 *  - Bulan Jan–Okt 2026 (dan bulan 2026 yang belum memiliki input harian di allReports)
 *    melanjutkan dari baseline historis file Excel di bawah ini.
 *  - Bulan 2026 yang sudah memiliki data di allReports (Nov, Des, dst.) serta seluruh tahun 2027+
 *    dihitung otomatis secara real-time dari data STSU harian.
 */

export const REALISASI_MONTH_NAMES = [
  'JANUARI',
  'FEBRUARI',
  'MARET',
  'APRIL',
  'MEI',
  'JUNI',
  'JULI',
  'AGUSTUS',
  'SEPTEMBER',
  'OKTOBER',
  'NOVEMBER',
  'DESEMBER'
];

export const REALISASI_MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agt', 'Sep', 'Okt', 'Nov', 'Des'
];

// 4 Kelompok Retribusi Jasa Usaha (4.1.02.02)
export const RETRIBUSI_GROUPS = [
  {
    id: 'rekreasi',
    no: '1',
    kode: '4.1.02.02.009.00001',
    subHeader: 'Pendapatan dari Badan Layanan Usaha Daerah Pengelolaan Kawasan dan Rekreasi',
    name: 'Retribusi Pelayanan Tempat Rekreasi dan Olahraga'
  },
  {
    id: 'tempat_usaha',
    no: '2',
    kode: '4.1.02.02.012.00001',
    subHeader: '',
    name: 'Retribusi Penyediaan Tempat Kegiatan Usaha Berupa Pasar, Grosir, Pertokoan, dan Tempat Kegiatan Usaha Lainnya'
  },
  {
    id: 'parkir',
    no: '3',
    kode: '4.1.02.02.014.00001',
    subHeader: '',
    name: 'Retribusi Penyediaan Tempat Khusus Parkir di Luar Badan Jalan'
  },
  {
    id: 'aset',
    no: '4',
    kode: '4.1.02.02.020.00001',
    subHeader: '',
    name: 'Retribusi Pemanfaatan Aset Daerah'
  }
];

// 3 Kelompok Lain-Lain PAD Yang Sah / BLUD (4.1.04.16)
export const BLUD_GROUPS = [
  {
    id: 'blud_kerjasama',
    letter: 'B',
    sheet3No: '1',
    kode: '4.1.04.16.004.00001',
    name: 'Pendapatan BLUD dari Hasil Kerjasama dengan Pihak Lain',
    detailName: 'Pendapatan BLUD Taman Margasatwa Ragunan dari Hasil Kerjasama dengan Pihak Lain'
  },
  {
    id: 'blud_jasa_giro',
    letter: 'C',
    sheet3No: '2',
    kode: '4.1.04.16.006.00001',
    name: 'Pendapatan BLUD dari Jasa Giro',
    detailName: 'Pendapatan BLUD dari Jasa Giro'
  },
  {
    id: 'blud_pengembangan',
    letter: 'D',
    sheet3No: '3',
    kode: '4.1.04.16.006.00006',
    name: 'Pendapatan BLUD dari Pengembangan Usaha',
    detailName: 'Pendapatan BLUD dari Pengembangan Usaha'
  }
];

// 40 Pos Rincian Retribusi + 3 Pos BLUD sesuai persis urutan Sheet 2 (Desember 26)
export const REALISASI_ITEMS_DEF = [
  // === 1. RETRIBUSI PELAYANAN TEMPAT REKREASI DAN OLAHRAGA (4.1.02.02.009.00001) ===
  { id: 'dewasa', group: 'rekreasi', no: '1', subKode: '2.7.9.1', sectionLabel: 'Pelayanan masuk tempat rekreasi Taman Margasatwa Ragunan :', name: 'Dewasa', tarif: 4000, masterIds: ['dewasa'] },
  { id: 'anak', group: 'rekreasi', no: '2', subKode: '2.7.9.2', name: 'Anak', tarif: 3000, masterIds: ['anak'] },
  { id: 'romb_dewasa', group: 'rekreasi', no: '3', subKode: '2.7.9.3', subGroupLabel: 'Rombongan pelajar/mahasiswa/panti sosial paling sedikit 40 (empat puluh) orang dikenakan tarif 75% (tujuh puluh lima persen) dari tarif yang berlaku, dengan rincian sebagai berikut:', name: 'Dewasa', tarif: 3000, masterIds: ['romb_dewasa'] },
  { id: 'romb_anak', group: 'rekreasi', no: '', subKode: '', name: 'Anak', tarif: 2250, masterIds: ['romb_anak'] },
  { id: 'kuda', group: 'rekreasi', no: '', subKode: '', sectionLabel: 'Pemakaian Fasilitas Taman Margasatwa Ragunan :', subGroupLabel: 'Pemakaian Fasilitas Wahana/Fauna:', name: 'Kuda Tunggang', tarif: 5000, masterIds: ['kuda'] },
  { id: 'unta', group: 'rekreasi', no: '', subKode: '', name: 'Unta Tunggang', tarif: 7500, masterIds: ['unta'] },
  { id: 'gajah', group: 'rekreasi', no: '', subKode: '', name: 'Gajah Tunggang', tarif: 7500, masterIds: ['gajah'] },
  { id: 'tsa', group: 'rekreasi', no: '', subKode: '', name: 'Taman Satwa Anak', tarif: 2500, masterIds: ['tsa'] },
  { id: 'pps_wd', group: 'rekreasi', no: '', subKode: '', subGroupLabel: 'Masuk Pusat Primata Schmutzer:', name: 'Hari Selasa s.d. Jumat Dewasa/Anak (>3 Tahun)', tarif: 6000, masterIds: ['pps_wd_dws', 'pps_wd_ank'] },
  { id: 'pps_we', group: 'rekreasi', no: '', subKode: '', name: 'Hari Sabtu s.d. Minggu/Libur Nasional Dewasa/Anak (>3 Tahun)', tarif: 7500, masterIds: ['pps_we_dws', 'pps_we_ank'] },
  { id: 'pps_romb_wd', group: 'rekreasi', no: '', subKode: '', subGroupLabel: 'Rombongan pelajar/mahasiswa/panti sosial paling sedikit 40 (empat puluh) orang dikenakan tarif 75% (tujuh puluh lima persen) dari tarif yang berlaku, dengan rincian sebagai berikut:', name: 'Hari Selasa s.d. Jumat Dewasa/Anak (>3 Tahun)', tarif: 4500, masterIds: ['pps_romb_wd_dws', 'pps_romb_wd_ank'] },
  { id: 'pps_romb_we', group: 'rekreasi', no: '', subKode: '', name: 'Hari Sabtu s.d. Minggu/Libur Nasional Dewasa/Anak (>3 Tahun)', tarif: 5625, masterIds: ['pps_romb_we_dws', 'pps_romb_we_ank'] },
  { id: 'canopy', group: 'rekreasi', no: '', subKode: '', name: 'Canopy Bridge/Jembatan Kanopi', tarif: 10000, masterIds: ['canopy'] },

  // === 2. RETRIBUSI PENYEDIAAN TEMPAT KEGIATAN USAHA (4.1.02.02.012.00001) ===
  { id: 'dagang_biasa', group: 'tempat_usaha', no: '7', subKode: '2.1.12.1.1', sectionLabel: 'Pemakaian Fasilitas Taman Margasatwa Ragunan :', subGroupLabel: 'Pemakaian Lokasi/Tempat Untuk Berdagang:', name: 'Hari Selasa s.d. Sabtu', tarif: 10000, masterIds: ['pedagang_wd'] },
  { id: 'dagang_libur', group: 'tempat_usaha', no: '8', subKode: '2.1.12.1.2', name: 'Hari Minggu/Libur Nasional', tarif: 15000, masterIds: ['pedagang_we'] },
  { id: 'promo_produk', group: 'tempat_usaha', no: '9', subKode: '2.1.12.2', name: 'Pemakaian Lokasi/Tempat Untuk Promo/Penjualan Produk', tarif: 1000000, masterIds: ['promo'] },

  // === 3. RETRIBUSI PENYEDIAAN TEMPAT KHUSUS PARKIR (4.1.02.02.014.00001) ===
  { id: 'parkir_gol1', group: 'parkir', no: '16', subKode: '2.3.8.1.1', sectionLabel: 'Pemakaian Fasilitas Taman Margasatwa Ragunan :', subGroupLabel: 'Pemakaian Tempat Penitipan Kendaraan:', name: 'Golongan I (Bus Besar, Truk Besar, dan Mobil Box Besar)', tarif: 15000, masterIds: ['gol_1'] },
  { id: 'parkir_gol2', group: 'parkir', no: '17', subKode: '2.3.8.1.2', name: 'Golongan II (Bus Kecil, Truk Kecil, Mobil Box Kecil, dan Pick Up Besar)', tarif: 12500, masterIds: ['gol_2'] },
  { id: 'parkir_gol3', group: 'parkir', no: '18', subKode: '2.3.8.1.3', name: 'Golongan III (Mobil Sedan, Minibus/Sejenis termasuk dalam Bentuk Pick Up Kecil)', tarif: 6000, masterIds: ['gol_3'] },
  { id: 'parkir_motor', group: 'parkir', no: '19', subKode: '2.3.8.1.4', name: 'Sepeda Motor dan Kendaraan Roda Tiga', tarif: 3000, masterIds: ['motor'] },
  { id: 'parkir_sepeda', group: 'parkir', no: '20', subKode: '2.3.8.1.5', name: 'Sepeda', tarif: 1000, masterIds: ['sepeda'] },

  // === 4. RETRIBUSI PEMANFAATAN ASET DAERAH (4.1.02.02.020.00001) ===
  { id: 'film_cerita', group: 'aset', no: '37', subKode: '2.10.45.1.1', sectionLabel: 'Pemakaian Fasilitas Taman Margasatwa Ragunan :', subGroupLabel: 'Pemakaian Lokasi/Tempat untuk Shooting:', name: 'Film Cerita', tarif: 1500000, masterIds: ['film_cerita'] },
  { id: 'film_iklan', group: 'aset', no: '39', subKode: '2.10.45.1.2', name: 'Film Iklan', tarif: 2500000, masterIds: ['film_iklan'] },
  { id: 'film_dokumenter', group: 'aset', no: '40', subKode: '2.10.45.1.3', name: 'Film Dokumentasi/Dokumenter', tarif: 500000, masterIds: ['film_dok'] },
  { id: 'film_keluarga', group: 'aset', no: '41', subKode: '2.10.45.1.4', name: 'Film Keluarga', tarif: 250000, masterIds: ['film_kel'] },
  { id: 'program_tv', group: 'aset', no: '42', subKode: '2.10.45.1.5', name: 'Program Televisi', tarif: 750000, masterIds: ['program_tv'] },
  { id: 'video_clip', group: 'aset', no: '43', subKode: '2.10.45.1.6', name: 'Video Clip', tarif: 1000000, masterIds: ['video_clip'] },
  { id: 'pre_wedding', group: 'aset', no: '', subKode: '', name: 'Pre-Wedding/sejenisnya', tarif: 250000, masterIds: ['prewedding'] },
  { id: 'lahan_terbuka', group: 'aset', no: '', subKode: '', name: 'Pemakaian Lokasi/Tempat Lahan Terbuka', tarif: 2000, masterIds: ['lahan_terbuka'] },
  { id: 'spanduk', group: 'aset', no: '', subKode: '', name: 'Penempatan Spanduk Promosi', tarif: 100000, masterIds: ['spanduk'] },
  { id: 'banner_umbul', group: 'aset', no: '', subKode: '', name: 'Pemakaian Lokasi/Tempat untuk Banner/ Umbul Promosi', tarif: 100000, masterIds: ['banner'] },
  { id: 'panggung', group: 'aset', no: '44', subKode: '2.10.45.5', name: 'Pemakaian Lokasi/Tempat untuk Fasilitas Panggung', tarif: 250000, masterIds: ['panggung'] },
  { id: 'gedung_info', group: 'aset', no: '', subKode: '', name: 'Pemakaian Lokasi/Tempat untuk Fasilitas Gedung Informasi', tarif: 300000, masterIds: ['gedung_info'] },
  { id: 'auditorium', group: 'aset', no: '', subKode: '', name: 'Pemakaian Lokasi/Tempat untuk Fasilitas Gedung Auditorium', tarif: 750000, masterIds: ['auditorium'] },
  { id: 'sound_system', group: 'aset', no: '', subKode: '', name: 'Pemakaian Sound System', tarif: 1000000, masterIds: ['sound_system'] },
  { id: 'wireless', group: 'aset', no: '', subKode: '', name: 'Pemakaian Wireless', tarif: 100000, masterIds: ['wireles'] },
  { id: 'juru_foto', group: 'aset', no: '', subKode: '', name: 'Pelayanan Pengambilan foto', tarif: 15000, masterIds: ['juru_foto'] },
  { id: 'foto_satwa', group: 'aset', no: '', subKode: '', name: 'Penyediaan Satwa Jinak untuk Berfoto', tarif: 5000, masterIds: ['satwa_foto'] },
  { id: 'film_satwa', group: 'aset', no: '', subKode: '', name: 'Pemutaran Film Satwa (di luar jadwal pemutaran)', tarif: 150000, masterIds: ['film_satwa'] },
  { id: 'pemandu_id', group: 'aset', no: '', subKode: '', name: 'Pelayanan Pemanduan Wisata Berbahasa Indonesia', tarif: 75000, masterIds: ['guide_indo'] },
  { id: 'pemandu_en', group: 'aset', no: '', subKode: '', name: 'Pelayanan Pemanduan Wisata Berbahasa Inggris', tarif: 100000, masterIds: ['guide_inggris'] },

  // === B, C, D: LAIN-LAIN PAD YANG SAH / PENDAPATAN BLUD (4.1.04.16) ===
  { id: 'blud_kerjasama', group: 'blud', no: 'B', subKode: '', name: 'Pendapatan BLUD dari Hasil Kerjasama dengan Pihak Lain', tarif: 0, masterIds: [] },
  { id: 'blud_jasa_giro', group: 'blud', no: 'C', subKode: '', name: 'Pendapatan BLUD dari Jasa Giro', tarif: 0, masterIds: ['jagir_kas', 'jagir_blud'] },
  { id: 'blud_pengembangan', group: 'blud', no: 'D', subKode: '', name: 'Pendapatan BLUD dari Pengembangan Usaha', tarif: 0, masterIds: ['listrik_autodebet', 'ecar', 'listrik_pengunjung', 'bank_sampah', 'paket_wisata'] }
];

// Target / Rencana Pendapatan 2026 persis dari file "REALISASI 01 S.D 7 DESEMBER 2026.xlsx" (Sheet 2)
export const DEFAULT_TARGETS_2026 = {
  dewasa: 37400000000,
  anak: 11250000000,
  romb_dewasa: 210000000,
  romb_anak: 223998750,
  kuda: 0,
  unta: 0,
  gajah: 0,
  tsa: 6160732500,
  pps_wd: 6000000000,
  pps_we: 13500000000,
  pps_romb_wd: 119250000,
  pps_romb_we: 67218750,
  canopy: 0,
  dagang_biasa: 812500000,
  dagang_libur: 1125000000,
  promo_produk: 3558800000,
  parkir_gol1: 360000000,
  parkir_gol2: 44000000,
  parkir_gol3: 6750000000,
  parkir_motor: 5224998000,
  parkir_sepeda: 125002000,
  film_cerita: 7500000,
  film_iklan: 7500000,
  film_dokumenter: 9500000,
  film_keluarga: 1500000,
  program_tv: 13500000,
  video_clip: 5000000,
  pre_wedding: 4250000,
  lahan_terbuka: 700000000,
  spanduk: 15000000,
  banner_umbul: 175000000,
  panggung: 1375000000,
  gedung_info: 0,
  auditorium: 363750000,
  sound_system: 387000000,
  wireless: 90000000,
  juru_foto: 280050000,
  foto_satwa: 0,
  film_satwa: 60000000,
  pemandu_id: 19950000,
  pemandu_en: 34000000,
  blud_kerjasama: 6000000000,
  blud_jasa_giro: 150000000,
  blud_pengembangan: 600000000
};

// Target APBD Sheet 3 khusus 2026 — diselaraskan dengan Target Pendapatan 2026 resmi (Total Rp 103.230.000.000)
export const DEFAULT_SHEET3_BLUD_OVERRIDES_2026 = {
  blud_kerjasama: 6000000000,
  blud_jasa_giro: 150000000,
  blud_pengembangan: 600000000
};

// Baseline Historis Bulanan s.d. 30 November 2026 (index 0 = Januari .. index 10 = November; index 11 = Desember = 0 karena diambil 100% live dari aplikasi)
// persis dari file "format laporan/realisasi s.d november 2026.xlsx"
// Total Jan–30 Nov 2026: Retribusi 28.988.732.625 + Kerjasama 9.530.981.337 + Jasa Giro 164.882.380 + Pengembangan Usaha 770.132.597 = 39.454.728.939
export const BASELINE_2026_MONTHLY = {
  dewasa: [1275988000, 434096000, 1326024000, 1203808000, 1489940000, 1166488000, 1655792000, 1239444000, 965424000, 1190260000, 1076960000, 0],
  anak: [331110000, 85413000, 375870000, 285477000, 343857000, 294618000, 439446000, 225429000, 187545000, 270243000, 233148000, 0],
  romb_dewasa: [486000, 2898000, 0, 1083000, 1230000, 2439000, 255000, 1296000, 3123000, 8910000, 8511000, 0],
  romb_anak: [6815250, 2601000, 168750, 6923250, 4979250, 4036500, 301500, 1694250, 2787750, 9825750, 11106000, 0],
  kuda: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  unta: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  gajah: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  tsa: [56197500, 22917500, 55480000, 59640000, 77042500, 88975000, 80670000, 59367500, 44485000, 64835000, 63785000, 0],
  pps_wd: [93750000, 28416000, 89352000, 71448000, 44862000, 157500000, 218952000, 49890000, 59706000, 72978000, 64104000, 0],
  pps_we: [333592500, 124762500, 341392500, 339180000, 477870000, 412582500, 370282500, 379657500, 262942500, 323610000, 282187500, 0],
  pps_romb_wd: [1233000, 756000, 0, 3330000, 1791000, 2115000, 0, 1773000, 3474000, 10782000, 4239000, 0],
  pps_romb_we: [0, 0, 0, 0, 1620000, 1400625, 348750, 0, 0, 0, 0, 0],
  canopy: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  dagang_biasa: [34450000, 15380000, 44160000, 35520000, 30610000, 32630000, 65710000, 31230000, 31960000, 34570000, 40380000, 0],
  dagang_libur: [40680000, 20265000, 36435000, 35355000, 48885000, 38685000, 26595000, 33015000, 31410000, 21555000, 31425000, 0],
  promo_produk: [131000000, 106000000, 514000000, 172000000, 360000000, 236000000, 266000000, 249000000, 115000000, 162000000, 152000000, 0],
  parkir_gol1: [6615000, 4050000, 4365000, 7605000, 8445000, 13875000, 7500000, 5580000, 9555000, 17565000, 12885000, 0],
  parkir_gol2: [2825000, 1437500, 2150000, 2387500, 3137500, 3425000, 3237500, 2300000, 3325000, 4762500, 4087500, 0],
  parkir_gol3: [163080000, 63582000, 143538000, 165996000, 226320000, 206886000, 218508000, 180132000, 133896000, 157470000, 145026000, 0],
  parkir_motor: [132207000, 51009000, 157923000, 154029000, 183645000, 183870000, 174495000, 153264000, 111717000, 130623000, 122220000, 0],
  parkir_sepeda: [1887000, 999000, 790000, 2480000, 4366000, 3924000, 4421000, 5425000, 3980000, 4313000, 3456000, 0],
  film_cerita: [0, 0, 0, 0, 0, 0, 0, 1500000, 0, 0, 0, 0],
  film_iklan: [0, 0, 0, 0, 0, 0, 2500000, 0, 0, 0, 0, 0],
  film_dokumenter: [0, 0, 0, 0, 0, 0, 0, 0, 0, 500000, 0, 0],
  film_keluarga: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  program_tv: [0, 0, 0, 0, 0, 1500000, 750000, 750000, 0, 0, 750000, 0],
  video_clip: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  pre_wedding: [0, 0, 0, 250000, 0, 0, 250000, 0, 250000, 250000, 250000, 0],
  lahan_terbuka: [6500000, 1100000, 2900000, 13850000, 9090000, 19460000, 10490000, 17190000, 37310000, 11350000, 30420000, 0],
  spanduk: [200000, 0, 8700000, 0, 15500000, 2700000, 0, 0, 0, 300000, 400000, 0],
  banner_umbul: [3100000, 4500000, 31000000, 2100000, 20800000, 3400000, 5200000, 8500000, 4800000, 4000000, 4900000, 0],
  panggung: [24250000, 7500000, 7250000, 26750000, 27250000, 24250000, 16250000, 17750000, 17000000, 32500000, 26750000, 0],
  gedung_info: [0, 0, 0, 0, 0, 0, 0, 0, 1800000, 0, 0, 0],
  auditorium: [1500000, 1500000, 0, 6000000, 3000000, 4500000, 0, 3750000, 1500000, 2250000, 3750000, 0],
  sound_system: [1000000, 2000000, 0, 6000000, 4000000, 6000000, 0, 4000000, 2000000, 3000000, 5000000, 0],
  wireless: [900000, 200000, 200000, 900000, 1300000, 1400000, 1100000, 1000000, 1800000, 1500000, 1400000, 0],
  juru_foto: [13950000, 8895000, 3915000, 9840000, 14205000, 13095000, 6930000, 5130000, 5640000, 3645000, 7230000, 0],
  foto_satwa: [6180000, 1840000, 15925000, 7800000, 7055000, 6645000, 3560000, 5140000, 2700000, 4405000, 4400000, 0],
  film_satwa: [0, 0, 0, 0, 0, 0, 0, 900000, 0, 0, 0, 0],
  pemandu_id: [375000, 600000, 0, 825000, 225000, 450000, 225000, 0, 225000, 675000, 675000, 0],
  pemandu_en: [0, 0, 0, 0, 0, 0, 0, 600000, 0, 200000, 0, 0],
  blud_kerjasama: [26800000, 0, 0, 4363900000, 0, 1244500000, 242000000, 0, 2512200000, 761411337, 380170000, 0],
  blud_jasa_giro: [3038392, 3179750, 1763092, 8786013, 16157772, 19313094, 21314767, 22779321, 20826134, 24577914, 23146131, 0],
  blud_pengembangan: [78413240, 46219495, 60158495, 71081435, 84747275, 71026350, 73209725, 75817787, 62598625, 83321455, 63538715, 0]
};
