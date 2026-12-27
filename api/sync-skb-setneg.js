import { parseSetnegSearchResults, parseSetnegSkbArticleHtml } from '../src/utils/setnegSkbParser.js';

const SETNEG_ORIGIN = 'https://www.setneg.go.id';

const FETCH_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'Accept-Language': 'id-ID,id;q=0.9,en;q=0.8'
};

const fetchTextSafe = async (url, timeoutMs = 12000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: FETCH_HEADERS,
      signal: controller.signal,
      redirect: 'follow'
    });
    if (!res.ok) return { ok: false, status: res.status, html: '', finalUrl: res.url || url };
    const html = await res.text();
    return { ok: true, status: res.status, html, finalUrl: res.url || url };
  } catch (err) {
    return { ok: false, status: 0, html: '', finalUrl: url, error: err?.message || String(err) };
  } finally {
    clearTimeout(timer);
  }
};

const isAllowedOrigin = (origin = '') => {
  if (!origin) return false;
  return (
    /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
    /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(origin)
  );
};

export default async function handler(req, res) {
  const origin = req.headers?.origin || '';
  if (isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'GET') {
    return res.status(405).json({ ok: false, error: 'Metode tidak diizinkan. Gunakan GET.' });
  }

  const rawYear = String(req.query?.year || '').trim();
  const year = Number(rawYear);
  if (!/^\d{4}$/.test(rawYear) || year < 2025 || year > 2040) {
    return res.status(400).json({
      ok: false,
      error: 'Parameter tahun tidak valid. Pilih tahun antara 2025 sampai 2040.'
    });
  }

  const primarySearchQuery = `cuti bersama ${year}`;
  const searchUrl = `${SETNEG_ORIGIN}/post/hasilcari?site-search=${encodeURIComponent(primarySearchQuery)}`;

  try {
    // 1. Cari artikel SKB 3 Menteri di portal resmi setneg.go.id secara paralel agar respons cepat (< 8 detik)
    const queries = [
      `cuti bersama ${year}`,
      `libur nasional ${year}`
    ];
    const directSlugUrl = `${SETNEG_ORIGIN}/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_${year}`;

    const allCandidatesMap = new Map();
    const prefetchedHtmlByUrl = new Map();

    const [searchResponses, directRes] = await Promise.all([
      Promise.all(
        queries.map((q) =>
          fetchTextSafe(`${SETNEG_ORIGIN}/post/hasilcari?site-search=${encodeURIComponent(q)}`, 12000)
        )
      ),
      fetchTextSafe(directSlugUrl, 10000)
    ]);

    for (const searchRes of searchResponses) {
      if (searchRes.ok && searchRes.html) {
        const found = parseSetnegSearchResults(searchRes.html, year);
        found.forEach((item) => {
          const prev = allCandidatesMap.get(item.url);
          if (!prev || item.score > prev.score) {
            allCandidatesMap.set(item.url, item);
          }
        });
      }
    }

    if (
      directRes.ok &&
      directRes.html &&
      /libur\s+nasional/i.test(directRes.html) &&
      directRes.html.includes(String(year))
    ) {
      prefetchedHtmlByUrl.set(directSlugUrl, directRes.html);
      if (!allCandidatesMap.has(directSlugUrl)) {
        allCandidatesMap.set(directSlugUrl, {
          url: directSlugUrl,
          href: `/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_${year}`,
          title: `Inilah SKB 3 Menteri Libur Nasional dan Cuti Bersama ${year}`,
          isRevisi: false,
          score: 120
        });
      }
    }

    const candidates = Array.from(allCandidatesMap.values()).sort((a, b) => b.score - a.score);

    if (candidates.length === 0) {
      return res.status(200).json({
        ok: true,
        found: false,
        year,
        searchUrl,
        holidays: [],
        summary: { total: 0, liburNasional: 0, cutiBersama: 0 },
        message: `SKB 3 Menteri Tahun ${year} belum dipublikasikan atau belum ditemukan di hasil pencarian setneg.go.id.`
      });
    }

    // 2. Ambil & urai kandidat terbaik (manfaatkan cache prefetched jika sudah terambil)
    let bestParsed = null;
    const inspected = [];

    for (const cand of candidates.slice(0, 3)) {
      if (!cand.url.startsWith(SETNEG_ORIGIN)) continue;
      let html = prefetchedHtmlByUrl.get(cand.url) || '';
      if (!html) {
        const artRes = await fetchTextSafe(cand.url, 12000);
        if (!artRes.ok || !artRes.html) continue;
        html = artRes.html;
      }

      const parsed = parseSetnegSkbArticleHtml(html, year, cand.url);
      inspected.push({
        title: parsed.title || cand.title,
        url: cand.url,
        publishedDate: parsed.publishedDate || '',
        totalDates: parsed.holidays.length
      });

      if (parsed.holidays.length > 0 && (!bestParsed || parsed.holidays.length > bestParsed.holidays.length)) {
        bestParsed = parsed;
        if (parsed.holidays.length >= 15) break;
      }
    }

    if (!bestParsed || bestParsed.holidays.length === 0) {
      return res.status(200).json({
        ok: true,
        found: false,
        year,
        searchUrl,
        holidays: [],
        otherArticles: inspected,
        summary: { total: 0, liburNasional: 0, cutiBersama: 0 },
        message: `Artikel terkait tahun ${year} ditemukan di setneg.go.id, tetapi belum memuat rincian daftar tanggal libur/cuti bersama yang dapat diekstrak otomatis.`
      });
    }

    return res.status(200).json({
      ok: true,
      found: true,
      year,
      searchUrl,
      source: bestParsed.source,
      title: bestParsed.title,
      publishedDate: bestParsed.publishedDate,
      skbSummary: bestParsed.skbSummary,
      summary: bestParsed.summary,
      holidays: bestParsed.holidays,
      otherArticles: candidates.slice(0, 5).map((c) => ({ title: c.title, url: c.url }))
    });
  } catch (err) {
    return res.status(502).json({
      ok: false,
      year,
      searchUrl,
      error: `Gagal menghubungi portal setneg.go.id: ${err?.message || 'Koneksi terputus'}`
    });
  }
}
