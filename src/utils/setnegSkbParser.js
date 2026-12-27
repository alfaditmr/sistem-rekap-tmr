/**
 * Parser HTML resmi Kementerian Sekretariat Negara (https://www.setneg.go.id/)
 * untuk mengekstrak daftar Hari Libur Nasional dan Cuti Bersama (SKB 3 Menteri).
 *
 * Mendukung berbagai format penulisan berita SKB di setneg.go.id, antara lain:
 * - Format 2027: "Selasa, 5 Januari 2027: Isra Mikraj Nabi Muhammad saw.;"
 * - Format 2027 rentang: "Rabu-Kamis, 10-11 Maret 2027: Idulfitri 1448 Hijriah;"
 * - Format 2027 multi-tanggal: "Selasa, Jumat dan Senin, 9, 12 dan 15 Maret: Hari Raya Idulfitri 1448 Hijriah;"
 * - Format 2026 bernomor: "1. 1 Januari (Kamis): Tahun Baru 2026 Masehi"
 * - Format 2026 multi-tanggal: "3. 20, 23, dan 24 Maret (Jumat, Senin, dan Selasa): Idulfitri 1447 H"
 * - Format lintas bulan: "30 Maret - 2 April 2028: ..." atau "28-29 Februari dan 1-2 Maret 2028: ..."
 */

const SETNEG_ORIGIN = 'https://www.setneg.go.id';

const MONTH_MAP = {
  januari: 1,
  februari: 2,
  pebruari: 2,
  maret: 3,
  april: 4,
  mei: 5,
  juni: 6,
  juli: 7,
  agustus: 8,
  september: 9,
  oktober: 10,
  november: 11,
  nopember: 11,
  desember: 12
};

const MONTH_NAMES_PATTERN = Object.keys(MONTH_MAP).join('|');

const HTML_ENTITIES = {
  '&nbsp;': ' ',
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&ldquo;': '"',
  '&rdquo;': '"',
  '&lsquo;': "'",
  '&rsquo;': "'",
  '&ndash;': '-',
  '&mdash;': '-',
  '&#8211;': '-',
  '&#8212;': '-',
  '&laquo;': '<<',
  '&raquo;': '>>'
};

export const decodeHtmlText = (str = '') => {
  let out = String(str || '');
  out = out.replace(/&(nbsp|amp|lt|gt|quot|#39|apos|ldquo|rdquo|lsquo|rsquo|ndash|mdash|#8211|#8212|laquo|raquo);/gi, (m) => {
    return HTML_ENTITIES[m.toLowerCase()] ?? m;
  });
  out = out.replace(/&#(\d+);/g, (_, num) => {
    const code = Number(num);
    return Number.isFinite(code) && code > 0 ? String.fromCharCode(code) : '';
  });
  // Hapus karakter Unicode tak terlihat (Word Joiner \u2060, zero-width space, BOM)
  out = out.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '');
  // Normalisasi berbagai jenis tanda hubung (en-dash, em-dash, minus) ke "-"
  out = out.replace(/[\u2010-\u2015\u2212]/g, '-');
  return out;
};

export const htmlToCleanLines = (html = '') => {
  const withoutScripts = String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article)[^>]*>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, ' ');

  const decoded = decodeHtmlText(withoutScripts);
  return decoded
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);
};

/**
 * Mengekstrak daftar kandidat artikel dari halaman hasil pencarian setneg.go.id
 * (`/post/hasilcari?site-search=...`).
 */
export const parseSetnegSearchResults = (html = '', targetYear) => {
  const yearStr = String(targetYear);
  const re = /<a[^>]+href=["']([^"']*\/baca\/index\/[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
  const seen = new Set();
  const candidates = [];
  let match;

  while ((match = re.exec(String(html || ''))) !== null) {
    const rawHref = match[1].trim();
    const rawTitle = decodeHtmlText(match[2].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!rawHref || !rawTitle) continue;
    if (/\/baca\/index\/protokol\b/i.test(rawHref)) continue;

    const fullUrl = rawHref.startsWith('http')
      ? rawHref
      : `${SETNEG_ORIGIN}${rawHref.startsWith('/') ? '' : '/'}${rawHref}`;

    if (seen.has(fullUrl)) continue;
    seen.add(fullUrl);

    const combined = `${rawHref} ${rawTitle}`.toLowerCase();
    const hasYear = combined.includes(yearStr);
    const hasLibur = /libur/i.test(combined);
    const hasCuti = /cuti/i.test(combined);
    const hasSkb = /skb|3[\s_-]*menteri|tiga[\s_-]*menteri/i.test(combined);
    const isRevisi = /perubahan|revisi/i.test(combined);

    if (!hasYear || (!hasLibur && !hasCuti && !hasSkb)) continue;

    let score = 0;
    if (hasYear) score += 30;
    if (hasLibur) score += 25;
    if (hasCuti) score += 25;
    if (hasSkb) score += 35;
    if (/inilah_skb_3_menteri/i.test(rawHref)) score += 30;
    if (isRevisi) score += 10; // Revisi SKB biasanya terbaru

    candidates.push({
      url: fullUrl,
      href: rawHref,
      title: rawTitle,
      isRevisi,
      score
    });
  }

  return candidates.sort((a, b) => b.score - a.score);
};

const pad2 = (n) => String(n).padStart(2, '0');

const makeValidYmd = (year, month, day) => {
  const y = Number(year);
  const m = Number(month);
  const d = Number(day);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
  return `${y}-${pad2(m)}-${pad2(d)}`;
};

/**
 * Mengurai sisi kiri titik dua (ekspresi tanggal Indonesia) menjadi daftar YYYY-MM-DD.
 * Contoh input:
 * - "Selasa, 5 Januari 2027" -> ['2027-01-05']
 * - "Rabu-Kamis, 10-11 Maret 2027" -> ['2027-03-10', '2027-03-11']
 * - "Selasa, Jumat dan Senin, 9, 12 dan 15 Maret" -> ['2027-03-09', '2027-03-12', '2027-03-15']
 * - "3. 20, 23, dan 24 Maret (Jumat, Senin, dan Selasa)" -> ['2026-03-20', '2026-03-23', '2026-03-24']
 * - "30 Maret - 2 April 2028" -> ['2028-03-30', '2028-03-31', '2028-04-01', '2028-04-02']
 */
export const parseIndonesianDateSegment = (leftText = '', defaultYear) => {
  const targetYear = Number(defaultYear);
  if (!Number.isInteger(targetYear)) return [];

  let s = decodeHtmlText(leftText).trim();
  // Hapus nomor urut awal ("1. ", "12) ", "- ", "• ")
  s = s.replace(/^\s*(?:\d{1,2}\s*[.)]\s*|[-•*]\s*)/, '');
  // Hapus nama hari di dalam tanda kurung seperti "(Jumat, Senin, dan Selasa)"
  s = s.replace(/\([^)]*\)/g, ' ');
  // Hapus nama-nama hari Indonesia (Senin..Minggu / Ahad)
  s = s.replace(/\b(?:senin|selasa|rabu|kamis|jum['’]?at|sabtu|minggu|ahad)\b/gi, ' ');
  // Bersihkan tanda baca/kata penghubung yang tersisa di awal sebelum angka pertama
  s = s.replace(/^[\s,.\-–—/;]*(?:\bdan\b[\s,.\-–—/;]*)*/i, '');
  s = s.replace(/\s+/g, ' ').trim();

  if (!s || !/\d/.test(s)) return [];

  const results = [];
  const pushYmd = (ymd) => {
    if (ymd && !results.includes(ymd)) results.push(ymd);
  };

  // 1. Cek rentang lintas bulan: "30 Maret - 2 April [2028]" atau "30 Maret s.d. 2 April 2028"
  const crossMonthRe = new RegExp(
    `(\\d{1,2})\\s+(${MONTH_NAMES_PATTERN})(?:\\s+(\\d{4}))?\\s*(?:-|s\\.?d\\.?|sampai(?:\\s+dengan)?)\\s*(\\d{1,2})\\s+(${MONTH_NAMES_PATTERN})(?:\\s+(\\d{4}))?`,
    'gi'
  );
  let consumed = s;
  let cm;
  while ((cm = crossMonthRe.exec(s)) !== null) {
    const d1 = Number(cm[1]);
    const m1 = MONTH_MAP[cm[2].toLowerCase()];
    const y1 = cm[3] ? Number(cm[3]) : targetYear;
    const d2 = Number(cm[4]);
    const m2 = MONTH_MAP[cm[5].toLowerCase()];
    const y2 = cm[6] ? Number(cm[6]) : y1;

    const startDt = new Date(y1, m1 - 1, d1);
    const endDt = new Date(y2, m2 - 1, d2);
    if (!isNaN(startDt.getTime()) && !isNaN(endDt.getTime()) && startDt <= endDt) {
      const cursor = new Date(startDt);
      let guard = 0;
      while (cursor <= endDt && guard < 15) {
        if (cursor.getFullYear() === targetYear) {
          pushYmd(makeValidYmd(cursor.getFullYear(), cursor.getMonth() + 1, cursor.getDate()));
        }
        cursor.setDate(cursor.getDate() + 1);
        guard++;
      }
      consumed = consumed.replace(cm[0], ' ');
    }
  }

  // 2. Ekstrak segmen "<daftar/rentang tanggal> <NamaBulan> [YYYY]"
  // Mendukung koma biasa ("9, 12 dan 15 Maret") maupun Oxford comma ("20, 23, dan 24 Maret")
  const segRe = new RegExp(
    `(\\d{1,2}(?:\\s*(?:-|s\\.?d\\.?|,\\s*(?:dan|&)\\b|,|\\bdan\\b|&)\\s*\\d{1,2})*)\\s+(${MONTH_NAMES_PATTERN})(?:\\s+(\\d{4}))?`,
    'gi'
  );
  let m;
  while ((m = segRe.exec(consumed)) !== null) {
    const daysExpr = m[1];
    const monthNum = MONTH_MAP[m[2].toLowerCase()];
    const explicitYear = m[3] ? Number(m[3]) : targetYear;
    if (!monthNum || explicitYear !== targetYear) continue;

    // Pecah berdasar ", dan" / koma / "dan" / "&"
    const parts = daysExpr
      .split(/\s*(?:,\s*(?:dan|&)\b|,|\bdan\b|&)\s*/i)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const part of parts) {
      const rangeMatch = part.match(/^(\d{1,2})\s*(?:-|s\.?d\.?)\s*(\d{1,2})$/i);
      if (rangeMatch) {
        const startD = Number(rangeMatch[1]);
        const endD = Number(rangeMatch[2]);
        if (startD <= endD && endD - startD <= 15) {
          for (let d = startD; d <= endD; d++) {
            pushYmd(makeValidYmd(targetYear, monthNum, d));
          }
        }
      } else if (/^\d{1,2}$/.test(part)) {
        pushYmd(makeValidYmd(targetYear, monthNum, Number(part)));
      }
    }
  }

  return results;
};

const cleanHolidayLabel = (rawLabel = '', isCutiBersama = false) => {
  let label = decodeHtmlText(rawLabel)
    .replace(/\s+/g, ' ')
    .replace(/[;,\s]+$/g, '')
    .trim();

  // Hapus titik akhir kecuali singkatan resmi (saw., H., M., BE.)
  if (label.endsWith('.') && !/(?:saw|h|m|be|ri)\.$/i.test(label)) {
    label = label.slice(0, -1).trim();
  }

  // Normalisasi kapitalisasi "saw." -> "SAW" agar rapi dan seragam
  label = label.replace(/\bsaw\.?$/i, 'SAW').replace(/\bsaw\.\b/gi, 'SAW');

  if (isCutiBersama && label && !/^cuti\s+bersama\b/i.test(label)) {
    label = `Cuti Bersama ${label}`;
  }
  return label;
};

/**
 * Mengurai halaman artikel SKB 3 Menteri dari setneg.go.id menjadi daftar terstruktur.
 */
export const parseSetnegSkbArticleHtml = (html = '', targetYear, sourceUrl = '') => {
  const yearNum = Number(targetYear);
  const lines = htmlToCleanLines(html);

  // Ambil judul artikel dari tag <title> atau heading
  const titleMatch = String(html || '').match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let title = titleMatch
    ? decodeHtmlText(titleMatch[1]).replace(/\s*\|\s*Sekretariat Negara.*$/i, '').trim()
    : '';
  if (!title) {
    title = lines.find((l) => /skb|libur nasional|cuti bersama/i.test(l)) || `SKB 3 Menteri Tahun ${yearNum}`;
  }

  // Cari tanggal publikasi artikel (misal: "Selasa, 15 September 2026")
  const pubDateRe = new RegExp(
    `^(?:Senin|Selasa|Rabu|Kamis|Jum['’]?at|Sabtu|Minggu),\\s+\\d{1,2}\\s+(?:${MONTH_NAMES_PATTERN})\\s+\\d{4}$`,
    'i'
  );
  const publishedDate = lines.find((l) => pubDateRe.test(l)) || '';

  // Cari nomor SKB jika disebut dalam paragraf pembuka
  const skbPara = lines.find((l) => /surat\s+keputusan\s+bersama|nomor\s*:?\s*\d+/i.test(l)) || '';

  let section = 'none'; // 'none' | 'libur' | 'cuti'
  const byYmd = new Map();

  for (const line of lines) {
    // Berhenti saat memasuki footer / artikel terkait
    if (section !== 'none' && /^(?:\(humas|bagaimana pendapat|berita\/artikel terkait|arsip berita)/i.test(line)) {
      break;
    }

    // Deteksi judul daftar Hari Libur Nasional
    if (
      /daftar.*hari\s+libur\s+nasional|berikut.*hari\s+libur\s+nasional|hari\s+libur\s+nasional\s+(?:tahun\s+)?\d{4}\s*(?:yaitu|sebagai berikut|:)/i.test(line) &&
      line.length < 180
    ) {
      section = 'libur';
      continue;
    }

    // Deteksi judul daftar Cuti Bersama
    if (
      /daftar.*cuti\s+bersama|berikut.*cuti\s+bersama|(?:hari\s+)?cuti\s+bersama\s+(?:tahun\s+)?\d{4}\s*(?:yaitu|sebagai berikut|:)/i.test(line) &&
      line.length < 180
    ) {
      section = 'cuti';
      continue;
    }

    if (section === 'none') continue;

    // Baris item daftar biasanya memiliki pemisah ":" antara tanggal dan nama libur
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;

    const leftPart = line.slice(0, colonIdx).trim();
    const rightPart = line.slice(colonIdx + 1).trim();
    if (!leftPart || !rightPart) continue;

    const dates = parseIndonesianDateSegment(leftPart, yearNum);
    if (dates.length === 0) continue;

    const isCuti = section === 'cuti';
    const label = cleanHolidayLabel(rightPart, isCuti);
    if (!label) continue;

    for (const ymd of dates) {
      byYmd.set(ymd, {
        ymd,
        name: label,
        category: isCuti ? 'Cuti Bersama' : 'Libur Nasional'
      });
    }
  }

  const holidays = Array.from(byYmd.values()).sort((a, b) => a.ymd.localeCompare(b.ymd));
  const liburNasional = holidays.filter((h) => h.category === 'Libur Nasional').length;
  const cutiBersama = holidays.filter((h) => h.category === 'Cuti Bersama').length;

  return {
    year: yearNum,
    title,
    publishedDate,
    skbSummary: skbPara.slice(0, 320),
    source: sourceUrl,
    holidays,
    summary: {
      total: holidays.length,
      liburNasional,
      cutiBersama
    }
  };
};
