/**
 * masterRekapOrder.js
 * Urutan baku baris Master Rekapitulasi Harian mengikuti sheet bulanan
 * pada file resmi "format laporan/INPUT 2026.xls" (R02–R46 Retribusi -> Jumlah -> R48–R54+ Lain-Lain/BLUD -> JUMLAH -> JUMLAH TOTAL).
 */

const isPpsText = (s = '') => /primata|schmutzer|\bpps\b/i.test(s);
const isTsaText = (s = '') => /taman\s*satwa|\btsa\b/i.test(s);
const isRombText = (s = '') => /\bromb(?:ongan)?\.?\b/i.test(s);
const isWeekendLabel = (s = '') => /weekend|hari\s*besar|\bbesar\b|libur|sabtu|minggu|holiday/i.test(s);
const isWeekdayLabel = (s = '') => /hari\s*biasa|\bbiasa\b|weekday|selasa|jum'?at/i.test(s);

const isPedagangWeekend = (s = '') => /minggu|libur|hari\s*besar|\bbesar\b|weekend|holiday/i.test(s);

const isPpsWeekend = (name = '', dayOfWeek = null) => {
  if (isWeekendLabel(name)) return true;
  if (isWeekdayLabel(name)) return false;
  return dayOfWeek === 0 || dayOfWeek === 6;
};

const isPpsWeekday = (name = '', dayOfWeek = null) => {
  if (isWeekdayLabel(name)) return true;
  if (isWeekendLabel(name)) return false;
  return dayOfWeek !== 0 && dayOfWeek !== 6;
};

// SEKSI 1: PENDAPATAN RETRIBUSI DAERAH (45 baris baku R02–R46 persis sesuai INPUT 2026.xls)
export const RETRIBUSI_STANDARD_ROWS = [
  {
    id: 'dewasa',
    name: 'Dewasa',
    match: ({ itemName }) =>
      /dewasa/i.test(itemName) && !isRombText(itemName) && !isPpsText(itemName) && !isTsaText(itemName)
  },
  {
    id: 'anak',
    name: 'Anak',
    match: ({ itemName }) =>
      /anak/i.test(itemName) && !isRombText(itemName) && !isPpsText(itemName) && !isTsaText(itemName)
  },
  {
    id: 'romb_dewasa',
    name: 'Rombongan Dewasa Reduksi 25 %',
    match: ({ itemName }) => isRombText(itemName) && /dewasa/i.test(itemName) && !isPpsText(itemName)
  },
  {
    id: 'romb_anak',
    name: 'Rombongan Anak Reduksi 25 %',
    match: ({ itemName }) => isRombText(itemName) && /anak/i.test(itemName) && !isPpsText(itemName)
  },
  {
    id: 'kuda',
    name: 'Kuda Tunggang',
    match: ({ itemName }) => /kuda/i.test(itemName)
  },
  {
    id: 'unta',
    name: 'Unta Tunggang',
    match: ({ itemName }) => /unta/i.test(itemName)
  },
  {
    id: 'gajah',
    name: 'Gajah Tunggang',
    match: ({ itemName }) => /gajah/i.test(itemName)
  },
  {
    id: 'tsa',
    name: 'Taman Satwa Anak',
    match: ({ itemName }) => isTsaText(itemName)
  },
  {
    id: 'pps_wd_dws',
    name: "PPS Hari Selasa-Jumat Dewasa",
    match: ({ itemName, dayOfWeek }) =>
      isPpsText(itemName) && /dewasa/i.test(itemName) && !isRombText(itemName) && isPpsWeekday(itemName, dayOfWeek)
  },
  {
    id: 'pps_wd_ank',
    name: "PPS Hari Selasa-Jumat Anak",
    match: ({ itemName, dayOfWeek }) =>
      isPpsText(itemName) && /anak/i.test(itemName) && !isRombText(itemName) && isPpsWeekday(itemName, dayOfWeek)
  },
  {
    id: 'pps_romb_wd_dws',
    name: "Romb PPS Hari Selasa-Jumat Dewasa",
    match: ({ itemName, dayOfWeek }) =>
      isPpsText(itemName) && isRombText(itemName) && /dewasa/i.test(itemName) && isPpsWeekday(itemName, dayOfWeek)
  },
  {
    id: 'pps_romb_wd_ank',
    name: "Romb PPS Hari Selasa-Jumat Anak",
    match: ({ itemName, dayOfWeek }) =>
      isPpsText(itemName) && isRombText(itemName) && /anak/i.test(itemName) && isPpsWeekday(itemName, dayOfWeek)
  },
  {
    id: 'pps_we_dws',
    name: 'PPS Hari Sabtu-Minggu/Libur Nasional Dewasa',
    match: ({ itemName, dayOfWeek }) =>
      isPpsText(itemName) && /dewasa/i.test(itemName) && !isRombText(itemName) && isPpsWeekend(itemName, dayOfWeek)
  },
  {
    id: 'pps_we_ank',
    name: 'PPS Hari Sabtu-Minggu/Libur Nasional Anak',
    match: ({ itemName, dayOfWeek }) =>
      isPpsText(itemName) && /anak/i.test(itemName) && !isRombText(itemName) && isPpsWeekend(itemName, dayOfWeek)
  },
  {
    id: 'pps_romb_we_dws',
    name: 'Romb PPS Hari Sabtu-Minggu/Libur Nasional Dewasa',
    match: ({ itemName, dayOfWeek }) =>
      isPpsText(itemName) && isRombText(itemName) && /dewasa/i.test(itemName) && isPpsWeekend(itemName, dayOfWeek)
  },
  {
    id: 'pps_romb_we_ank',
    name: 'Romb PPS Hari Sabtu-Minggu/Libur Nasional Anak',
    match: ({ itemName, dayOfWeek }) =>
      isPpsText(itemName) && isRombText(itemName) && /anak/i.test(itemName) && isPpsWeekend(itemName, dayOfWeek)
  },
  {
    id: 'canopy',
    name: 'Canopy Bridge/Jembatan Canopy',
    match: ({ itemName }) => /canopy|kanopi/i.test(itemName)
  },
  {
    id: 'pedagang_wd',
    name: 'Pedagang Hari Senin - Sabtu',
    match: ({ itemName, catName, catId }) =>
      (/pedagang|\bpkl\b|tikar/i.test(`${itemName} ${catName}`) || catId === 'cat_2') &&
      !isPedagangWeekend(itemName)
  },
  {
    id: 'pedagang_we',
    name: 'Pedagang Hari Minggu/Libur Nasional',
    match: ({ itemName, catName, catId }) =>
      (/pedagang|\bpkl\b|tikar/i.test(`${itemName} ${catName}`) || catId === 'cat_2') &&
      isPedagangWeekend(itemName)
  },
  {
    id: 'promo',
    name: 'Promo/Penjualan Produk',
    match: ({ itemName }) =>
      /promo|penjualan\s*produk|bazar|booth|stand\s*produk/i.test(itemName) &&
      !/spanduk|banner|umbul/i.test(itemName)
  },
  {
    id: 'gol_1',
    name: 'Kendaraan Golongan I',
    match: ({ itemName }) =>
      /gol(?:ongan)?\.?\s*(?:1|i)\b/i.test(itemName) && !/gol(?:ongan)?\.?\s*(?:2|3|ii|iii)\b/i.test(itemName)
  },
  {
    id: 'gol_2',
    name: 'Kendaraan Golongan II',
    match: ({ itemName }) =>
      /gol(?:ongan)?\.?\s*(?:2|ii)\b/i.test(itemName) && !/gol(?:ongan)?\.?\s*(?:3|iii)\b/i.test(itemName)
  },
  {
    id: 'gol_3',
    name: 'Kendaraan Golongan III',
    match: ({ itemName }) =>
      (/gol(?:ongan)?\.?\s*(?:3|iii)\b|\bmobil\b/i.test(itemName)) &&
      !/e-?car|ecar|golf\s*car|mobil\s*listrik/i.test(itemName)
  },
  {
    id: 'motor',
    name: 'Sepeda Motor',
    match: ({ itemName }) => /motor/i.test(itemName)
  },
  {
    id: 'sepeda',
    name: 'Sepeda',
    match: ({ itemName }) => /sepeda/i.test(itemName) && !/motor/i.test(itemName)
  },
  {
    id: 'film_cerita',
    name: 'Film Cerita',
    match: ({ itemName }) => /film\s*cerita/i.test(itemName)
  },
  {
    id: 'film_iklan',
    name: 'Film Iklan',
    match: ({ itemName }) => /film\s*iklan|shooting\s*iklan|\biklan\b/i.test(itemName) && !/spanduk|banner|umbul/i.test(itemName)
  },
  {
    id: 'film_dok',
    name: 'Film Video Dokumentasi',
    match: ({ itemName }) => /dokumentasi|dokumenter/i.test(itemName)
  },
  {
    id: 'film_kel',
    name: 'Film Video Keluarga',
    match: ({ itemName }) => /film\s*(?:video\s*)?keluarga|video\s*keluarga/i.test(itemName)
  },
  {
    id: 'program_tv',
    name: 'Program Televisi',
    match: ({ itemName }) => /program\s*(?:televisi|tv)|acara\s*tv|shooting\s*tv|\btelevisi\b/i.test(itemName)
  },
  {
    id: 'video_clip',
    name: 'Video Clip',
    match: ({ itemName }) => /video\s*clip|videoclip|video\s*klip|klip\s*video/i.test(itemName)
  },
  {
    id: 'prewedding',
    name: 'Pre Wedding/Sejenisnya',
    match: ({ itemName }) => /pre[\s-]*wed|foto\s*nikah/i.test(itemName)
  },
  {
    id: 'lahan_terbuka',
    name: 'Pemakaian Lahan Terbuka',
    match: ({ itemName }) =>
      /lahan\s*terbuka|tempat\s*terbuka|lokasi\s*terbuka|\blahan\b|\blapangan\b/i.test(itemName) &&
      !/panggung|gedung|sound|banner|spanduk|kerja\s*sama|perjanjian/i.test(itemName)
  },
  {
    id: 'spanduk',
    name: 'Penempatan spanduk Promosi',
    match: ({ itemName }) => /spanduk/i.test(itemName) && !/banner|umbul/i.test(itemName)
  },
  {
    id: 'banner',
    name: 'Penempatan Banner/umbul Promosi',
    match: ({ itemName }) => /banner|umbul/i.test(itemName)
  },
  {
    id: 'panggung',
    name: 'Fasilitas Panggung',
    match: ({ itemName }) => /panggung/i.test(itemName)
  },
  {
    id: 'gedung_info',
    name: 'Fasilitas Gedung Informasi',
    match: ({ itemName }) => /gedung\s*informasi|ruang\s*informasi|teras\s*informasi/i.test(itemName)
  },
  {
    id: 'auditorium',
    name: 'Fasilitas Gedung Auditorium',
    match: ({ itemName }) => /auditorium|aula\s*serbaguna/i.test(itemName)
  },
  {
    id: 'sound_system',
    name: 'Pemakaian Sound System',
    match: ({ itemName }) => /sound\s*system|\bsound\b/i.test(itemName) && !/wireles/i.test(itemName)
  },
  {
    id: 'wireles',
    name: 'Pemakaian Wireles',
    match: ({ itemName }) => /wireles|wireless/i.test(itemName)
  },
  {
    id: 'juru_foto',
    name: 'Juru Foto',
    match: ({ itemName, catName }) =>
      /juru\s*foto|jurufoto|jasa\s*foto|retribusi\s*foto|pengambilan\s*foto|ambil\s*foto|layanan\s*foto|pelayanan\s*foto/i.test(`${itemName} ${catName}`) &&
      !/satwa|pre[\s-]*wed/i.test(`${itemName} ${catName}`)
  },
  {
    id: 'satwa_foto',
    name: 'Penyedia Satwa Jinak Untuk Berfoto',
    match: ({ itemName, catName }) =>
      /satwa\s*jinak|satwa\s*jikan|foto\s*satwa|berfoto|penyedia.*satwa|penyesia.*satwa|peneyedia.*satwa/i.test(`${itemName} ${catName}`) &&
      !isTsaText(`${itemName} ${catName}`) &&
      !/film\s*satwa/i.test(`${itemName} ${catName}`)
  },
  {
    id: 'film_satwa',
    name: 'Pemutaran Film Satwa',
    match: ({ itemName }) => /pemutaran\s*film|film\s*satwa/i.test(itemName)
  },
  {
    id: 'guide_indo',
    name: 'Jasa Pemandu Wisata/ Guide Bahasa Indonesia',
    match: ({ itemName, catName }) =>
      /(?:pemandu|guide)/i.test(`${itemName} ${catName}`) &&
      !/(?:inggris|\beng\b)/i.test(`${itemName} ${catName}`)
  },
  {
    id: 'guide_inggris',
    name: 'Jasa Pemandu Wisata/ Guide Bahasa Inggris',
    match: ({ itemName, catName }) => /(?:pemandu|guide).*(?:inggris|\beng\b)/i.test(`${itemName} ${catName}`)
  }
];

// SEKSI 2: PENDAPATAN LAIN-LAIN / BLUD (7 baris baku R48–R54 persis sesuai INPUT 2026.xls + baris kerjasama dinamis)
export const LAIN_STANDARD_ROWS = [
  {
    id: 'listrik_autodebet',
    name: 'Rek. Listrik / air melalui autodebet',
    match: ({ itemName, catName, itemNote }) =>
      /(?:listrik|\bair\b)/i.test(`${itemName} ${catName}`) &&
      /auto\s*-?\s*debet/i.test(`${itemName} ${catName} ${itemNote}`)
  },
  {
    id: 'ecar',
    name: 'E-Car',
    match: ({ itemName, catName }) => /e-?car|ecar|golf\s*car|mobil\s*listrik/i.test(`${itemName} ${catName}`)
  },
  {
    id: 'listrik_pengunjung',
    name: 'Listrik pengunjung',
    match: ({ itemName, catName, itemNote }) =>
      /listrik/i.test(`${itemName} ${catName}`) &&
      !/auto\s*-?\s*debet/i.test(`${itemName} ${catName} ${itemNote}`) &&
      !/e-?car|ecar|mobil\s*listrik/i.test(`${itemName} ${catName}`)
  },
  {
    id: 'bank_sampah',
    name: 'Bank Sampah',
    match: ({ itemName, catName }) => /sampah/i.test(`${itemName} ${catName}`)
  },
  {
    id: 'paket_wisata',
    name: 'Paket Wisata Edukasi',
    match: ({ itemName, catName }) => /paket\s*wisata|wisata\s*edukasi|bus\s*ragunan/i.test(`${itemName} ${catName}`)
  },
  {
    id: 'jagir_kas',
    name: 'Jagir dari Rekening Kas',
    match: ({ itemName, catName, itemNote }) =>
      /jasa\s*giro|jagir/i.test(`${itemName} ${catName}`) &&
      !/jakone|jakbill|blud/i.test(`${itemName} ${catName} ${itemNote}`)
  },
  {
    id: 'jagir_blud',
    name: 'Jagir dari Rekening Pendapatan BLUD / Jakbill',
    match: ({ itemName, catName, itemNote }) =>
      /jasa\s*giro|jagir/i.test(`${itemName} ${catName}`) &&
      /jakone|jakbill|blud/i.test(`${itemName} ${catName} ${itemNote}`)
  }
];

/**
 * Menentukan kecocokan baris baku Master Rekapitulasi Harian (Retribusi atau Lain-Lain/BLUD).
 * Mengembalikan { section: 'retribusi' | 'lain', rowId, rowName, isDynamic }.
 */
export const matchMasterRekapRow = ({
  itemName = '',
  catName = '',
  catId = '',
  itemId = '',
  itemNote = '',
  typeKey = 'utama',
  dayOfWeek = null
}) => {
  const ctx = {
    itemName: String(itemName || '').trim(),
    catName: String(catName || '').trim(),
    catId: String(catId || '').trim(),
    itemId: String(itemId || '').trim(),
    itemNote: String(itemNote || '').trim(),
    typeKey: String(typeKey || 'utama'),
    dayOfWeek
  };

  // 1. Cek baris baku Pendapatan Lain-Lain / BLUD terlebih dahulu untuk item khas BLUD (Listrik, E-Car, Bank Sampah, Paket Wisata, Jagir)
  for (const row of LAIN_STANDARD_ROWS) {
    if (row.match(ctx)) {
      return { section: 'lain', rowId: row.id, rowName: row.name, isDynamic: false };
    }
  }

  // 2. Cek 45 baris baku Pendapatan Retribusi Daerah (R02–R46)
  for (const row of RETRIBUSI_STANDARD_ROWS) {
    if (row.match(ctx)) {
      return { section: 'retribusi', rowId: row.id, rowName: row.name, isDynamic: false };
    }
  }

  // 3. Baris dinamis (tidak masuk daftar baku)
  const combined = `${ctx.itemName} ${ctx.catName} ${ctx.itemNote}`;
  const isLainDoc = ctx.typeKey !== 'utama';
  const looksLikeLain =
    isLainDoc ||
    /kerja\s*sama|perjanjian|sewa\s*lahan|koprimas|laseko|pakarindo|barkah|stella|dhorid|dorit|pemancingan|denda|kelebihan\s*transfer|blud/i.test(
      combined
    );

  let dynName = ctx.itemName || ctx.catName || 'Item Lainnya';
  if (
    looksLikeLain &&
    ctx.itemNote &&
    (ctx.itemId === 'direct' || /kerja\s*sama|lain-?lain|sewa|mitra/i.test(dynName))
  ) {
    const cleanNote = ctx.itemNote.replace(/\s+/g, ' ').trim();
    if (cleanNote) {
      dynName = cleanNote.length <= 70 ? cleanNote : `${cleanNote.slice(0, 67)}...`;
    }
  }

  return {
    section: looksLikeLain ? 'lain' : 'retribusi',
    rowId: `dyn_${looksLikeLain ? 'lain' : 'ret'}_${dynName.toLowerCase()}`,
    rowName: dynName,
    isDynamic: true
  };
};

/**
 * Mengurai formKey (mis. cat_1_item_1_lahan_note_12345 atau cat_6_item_6_romb_prm_dws_susulan_2026-11-10)
 * menjadi { catId, itemId } secara akurat termasuk ID item yang memiliki banyak underscore.
 */
export const parseFormKeyToIds = (formKey = '', categories = []) => {
  if (!formKey || typeof formKey !== 'string') return { catId: '', itemId: '' };

  // Buang akhiran _note_..., _date_..., _susulan_...
  let baseKey = formKey
    .replace(/_note_\d+$/, '')
    .replace(/_date_\d{4}-\d{2}-\d{2}$/, '')
    .replace(/_susulan_\d{4}-\d{2}-\d{2}$/, '');

  // Prioritaskan kecocokan prefix berdasarkan daftar categories (urut terpanjang dulu)
  if (Array.isArray(categories) && categories.length > 0) {
    const sortedCats = [...categories]
      .filter((c) => c && c.id)
      .sort((a, b) => String(b.id).length - String(a.id).length);

    for (const cat of sortedCats) {
      const prefix = `${cat.id}_`;
      if (baseKey.startsWith(prefix)) {
        const rest = baseKey.slice(prefix.length);
        return { catId: cat.id, itemId: rest || 'direct' };
      }
    }
  }

  // Fallback standar cat_<id>_<itemId...>
  const m = baseKey.match(/^(cat_[^_]+)_(.+)$/);
  if (m) {
    return { catId: m[1], itemId: m[2] };
  }
  return { catId: '', itemId: '' };
};
