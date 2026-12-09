import React, { useMemo } from 'react';
import { safeString, formatRp, terbilang, formatTanggalTtd, parseYmd, getActiveItemKey } from '../../utils/formatters';
import {
  resolveStsuTemplate,
  isTicketCategory,
  isExcludedFromFormatDinas,
  resolveTanggalSewa,
  buildSiblingTenantLookup,
  enrichBankAllocationWithSibling,
  isRawBankMutationDesc
} from '../../utils/stsuTemplates';

const capitalizeFirst = (s = '') => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

const formatRpDinas = (val) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '0,00';
  const rounded = Math.round(num * 100) / 100;
  const intPart = Math.trunc(rounded);
  const decPart = Math.round(Math.abs(rounded - intPart) * 100);
  return `${formatRp(intPart)},${String(decPart).padStart(2, '0')}`;
};

/**
 * Cetak STSU Format Dinas (mengikuti contoh resmi di folder "format cetak").
 * Satu kategori transaksi resmi = satu lembar STSU dengan kop surat resmi (Logo DKI & Logo Ragunan),
 * nomor STSU, kode rekening, uraian baku, terbilang, dan tanda tangan kedinasan.
 *
 * Ketentuan pengecualian:
 * 1. Seluruh transaksi tiket masuk/gerbang (New Gate, Old Gate, Online, TVM) tidak dicetak di sini.
 * 2. Promo / Penjualan Produk dan Pemakaian Fasilitas TMR (lahan, gedung, panggung, sound, shooting, dll.)
 *    tidak dicetak di sini karena sudah dimuat secara khusus pada Format Baru Pemasaran (23 nomor pos baku).
 * 3. Transaksi Foto Satwa dan Juru Foto tetap dicetak sesuai file resmi masing-masing.
 */
export default function FormatDinasStsuReport({
  reportDate,
  currentReport = {},
  allReports = {},
  activeGroups = [],
  subtotals = {},
  computedStsuNo = '',
  signatures = {},
  activeType = 'utama',
  onUpdateSequence,
  onUpdateSignatureDate,
  isMonthClosed = false
}) {
  const signatureDateStr = currentReport.signatureDate || reportDate || '';

  // Indeks nama penyewa & tanggal sewa dari pecahan mutasi saudara (mis. 1 transfer Tempat + Listrik)
  const siblingTenantLookup = useMemo(
    () => buildSiblingTenantLookup(allReports, reportDate),
    [allReports, reportDate]
  );

  const pages = useMemo(() => {
    const formData = currentReport.formData || {};
    const generatedPages = [];

    activeGroups.forEach((group) => {
      // 1. Abaikan kategori tiket gerbang / wahana
      if (isTicketCategory(group.name, group.catId)) return;

      // 2. Kumpulkan item transaksi aktif dengan nominal > 0
      const rawItems = (group.activeItems || [])
        .map((item) => {
          const itemId = item.id || item.itemId || 'direct';

          // Perkaya rincian alokasi per penyewa dari mutasi saudara (bila gabungan Tempat + Listrik)
          const enrichedAllocations = Array.isArray(item.bankAllocations)
            ? item.bankAllocations.map((rawBa) => {
                const ba = enrichBankAllocationWithSibling(rawBa, siblingTenantLookup);
                const baPayload = { ...ba, note: ba.tenant || ba.desc || '' };
                const baSewaVal = resolveTanggalSewa(baPayload, group, reportDate);
                const baYmd = parseYmd ? (parseYmd(baSewaVal) || baSewaVal) : baSewaVal;
                return {
                  ...ba,
                  tanggalSewa: baSewaVal,
                  itemDateText: baYmd ? formatTanggalTtd(baYmd) : ''
                };
              })
            : [];

          let note = item.itemNote || group.itemNote || '';
          if ((!note || isRawBankMutationDesc(note)) && enrichedAllocations.length > 0) {
            const allocNames = enrichedAllocations
              .map((ba) => ba.tenant || ba.desc)
              .filter(Boolean);
            if (allocNames.length > 0) {
              note = allocNames.join(', ');
            }
          }
          if (!note || isRawBankMutationDesc(note)) {
            const siblingHit =
              (item.bankMatchRowId ? siblingTenantLookup.byRowId.get(item.bankMatchRowId) : null) ||
              (item.originBankRowId ? siblingTenantLookup.byRowId.get(item.originBankRowId) : null) ||
              (item.bankMatchDate ? siblingTenantLookup.byBankDate.get(item.bankMatchDate) : null) ||
              (item.originBankDate ? siblingTenantLookup.byBankDate.get(item.originBankDate) : null) ||
              null;
            if (siblingHit?.tenant) {
              note = siblingHit.tenant;
            }
          }

          // Pencarian nominal transaksi komprehensif
          const itemKey = getActiveItemKey(
            group.catId,
            itemId,
            group.isSusulan,
            group.validDate,
            group.itemDate,
            item.itemNote
          );
          const keyWithoutNote = getActiveItemKey(
            group.catId,
            itemId,
            group.isSusulan,
            group.validDate,
            group.itemDate,
            ''
          );
          const baseKey = `${group.catId}_${itemId}`;
          const directKey = `${group.catId}_direct`;

          let matchingFormKeyVal = 0;
          if (formData[itemKey] !== undefined) matchingFormKeyVal = Number(formData[itemKey] || 0);
          else if (formData[keyWithoutNote] !== undefined) matchingFormKeyVal = Number(formData[keyWithoutNote] || 0);
          else if (formData[baseKey] !== undefined) matchingFormKeyVal = Number(formData[baseKey] || 0);
          else if (formData[directKey] !== undefined) matchingFormKeyVal = Number(formData[directKey] || 0);
          else if (formData[group.catId] !== undefined) matchingFormKeyVal = Number(formData[group.catId] || 0);
          else if (itemId && formData[itemId] !== undefined) matchingFormKeyVal = Number(formData[itemId] || 0);
          else {
            const prefix = `${group.catId}_${itemId}`;
            const foundKey = Object.keys(formData).find(k => k === prefix || k.startsWith(`${prefix}_`));
            if (foundKey) matchingFormKeyVal = Number(formData[foundKey] || 0);
          }

          let amount = matchingFormKeyVal || Number(item.amount || 0);

          // Fallback mutasi bank
          if (amount <= 0 && Array.isArray(item.bankAllocations) && item.bankAllocations.length > 0) {
            amount = item.bankAllocations.reduce((sum, ba) => sum + Number(ba?.amount || 0), 0);
          }
          if (amount <= 0 && Number(item.originBankAllocAmount || 0) > 0) {
            amount = Number(item.originBankAllocAmount);
          }

          // Fallback jika grup hanya 1 item dan subtotals memiliki nilai
          if (
            amount <= 0 &&
            (group.activeItems || []).length === 1 &&
            subtotals &&
            Number(subtotals[group.groupId] || 0) > 0
          ) {
            amount = Number(subtotals[group.groupId]);
          }

          const displayName = safeString(item.name || (itemId === 'direct' ? group.name : ''));

          // Ambil tanggal pemakaian berdasarkan Tanggal Sewa nyata secara presisi
          const itemPayload = {
            ...item,
            bankAllocations: enrichedAllocations,
            note: note || item.itemNote || '',
            name: displayName
          };
          const tanggalSewaVal = resolveTanggalSewa(itemPayload, group, reportDate);
          const ymdSewa = parseYmd ? (parseYmd(tanggalSewaVal) || tanggalSewaVal) : tanggalSewaVal;
          const itemDateText = ymdSewa ? formatTanggalTtd(ymdSewa) : '';

          return {
            id: itemId,
            name: displayName,
            note: note ? note.replace(/\r?\n+/g, ' ') : '',
            amount,
            itemDate: tanggalSewaVal,
            tanggalSewa: tanggalSewaVal,
            itemDateText,
            allocations: enrichedAllocations
          };
        })
        .filter((i) => i.amount > 0);

      if (rawItems.length === 0) {
        // Fallback cadangan khusus grup yang memiliki subtotal di subtotals
        const groupSub = Number(subtotals?.[group.groupId] || 0);
        if (groupSub > 0 && !isExcludedFromFormatDinas(group.name, group.catId, '')) {
          const template = resolveStsuTemplate(group.name, [], [group.itemNote || ''], group.catId);
          if (template) {
            const rawDate = group.itemDate || group.validDate || reportDate;
            const ymd = parseYmd ? (parseYmd(rawDate) || rawDate) : rawDate;
            const dateText = formatTanggalTtd(ymd);
            const sewaVal = resolveTanggalSewa({ note: group.itemNote || '' }, group, reportDate);
            const sewaYmd = parseYmd ? (parseYmd(sewaVal) || sewaVal) : sewaVal;
            const itemDateText = sewaYmd ? formatTanggalTtd(sewaYmd) : dateText;
            const ctx = {
              items: [{ id: 'direct', name: group.name, note: group.itemNote || '', amount: groupSub, itemDateText }],
              subtotal: groupSub,
              catName: group.name,
              dateText,
              itemDateText
            };
            generatedPages.push({
              key: `${group.groupId}_${template.id}`,
              template,
              rows: template.rows(ctx),
              footerLines: template.footerLines(ctx),
              subtotal: groupSub
            });
          }
        }
        return;
      }

      // 3. Saring item: kecualikan tiket, promo, dan fasilitas umum yang tidak memiliki lembar di format cetak
      const validItems = rawItems.filter(
        (item) => !isExcludedFromFormatDinas(group.name, group.catId, item.name)
      );

      if (validItems.length === 0) return;

      // 4. Kelompokkan item berdasarkan template resmi STSU
      const itemsByTemplate = new Map();
      validItems.forEach((item) => {
        const template = resolveStsuTemplate(group.name, [item.name], [item.note], group.catId);
        if (!template) return;
        if (!itemsByTemplate.has(template.id)) {
          itemsByTemplate.set(template.id, { template, items: [] });
        }
        itemsByTemplate.get(template.id).items.push(item);
      });

      // 5. Susun halaman per template
      itemsByTemplate.forEach(({ template, items }, templateId) => {
        const subtotal = items.reduce((sum, it) => sum + it.amount, 0);
        if (subtotal <= 0) return;

        const rawDate = group.itemDate || group.validDate || reportDate;
        const ymd = parseYmd ? (parseYmd(rawDate) || rawDate) : rawDate;
        const dateText = formatTanggalTtd(ymd);
        const effectiveItemDateText =
          items.find((it) => it.itemDateText)?.itemDateText ||
          (group.itemDate ? formatTanggalTtd(parseYmd ? (parseYmd(group.itemDate) || group.itemDate) : group.itemDate) : '') ||
          (group.validDate ? formatTanggalTtd(parseYmd ? (parseYmd(group.validDate) || group.validDate) : group.validDate) : '') ||
          dateText;
        const ctx = { items, subtotal, catName: group.name, dateText, itemDateText: effectiveItemDateText };

        generatedPages.push({
          key: `${group.groupId}_${templateId}`,
          template,
          rows: template.rows(ctx),
          footerLines: template.footerLines(ctx),
          subtotal
        });
      });
    });

    return generatedPages;
  }, [activeGroups, currentReport.formData, subtotals, reportDate, siblingTenantLookup]);

  const signatureText = signatureDateStr ? formatTanggalTtd(signatureDateStr) : '';

  return (
    <div className="w-full">
      <style>{`
        .dinas-page {
          width: 210mm;
          max-width: 100%;
          min-height: 205mm;
          padding: 18mm 15mm 14mm 15mm;
          box-sizing: border-box;
          background: #ffffff;
          color: #000000;
          font-family: 'Trebuchet MS', Arial, Helvetica, sans-serif;
          font-size: 11pt;
          line-height: 1.38;
          margin: 0 auto 20px auto;
        }
        .dinas-page * {
          box-sizing: border-box;
        }
        .dinas-font-arial {
          font-family: Arial, Helvetica, sans-serif !important;
        }
        .dinas-font-body {
          font-family: 'Trebuchet MS', Arial, Helvetica, sans-serif !important;
        }
        .dinas-kop-rule {
          height: 5px;
          border-top: 2.5px solid #000000;
          border-bottom: 1px solid #000000;
          margin-top: 6px;
          margin-bottom: 12px;
        }
        .dinas-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          border: 1px solid #000000;
          font-family: 'Trebuchet MS', Arial, Helvetica, sans-serif !important;
        }
        .dinas-table th,
        .dinas-table td {
          border-top: none;
          border-bottom: none;
          border-left: 1px solid #000000;
          border-right: 1px solid #000000;
          font-weight: 400;
          color: #000000;
          vertical-align: top;
        }
        .dinas-table thead tr th {
          border-top: 1px solid #000000;
          border-bottom: 1px solid #000000;
          text-align: center;
          vertical-align: middle;
          padding: 7px 4px;
          font-size: 11.5pt;
          font-weight: 400;
        }
        .dinas-table .dinas-col-rp {
          border-right: none !important;
          padding-left: 6px;
          padding-right: 2px;
          text-align: left;
          white-space: nowrap;
        }
        .dinas-table .dinas-col-amt {
          border-left: none !important;
          padding-left: 2px;
          padding-right: 8px;
          text-align: right;
          white-space: nowrap;
        }
        .dinas-table tr.dinas-double-rule td {
          height: 4px;
          padding: 0 !important;
          font-size: 0;
          line-height: 0;
          border-top: 1px solid #000000;
          border-bottom: 1px solid #000000;
        }
        .dinas-table tr.dinas-total-row td {
          border-bottom: 1px solid #000000;
          padding-top: 4px;
          padding-bottom: 4px;
          font-size: 11.5pt;
          font-weight: 400;
          vertical-align: middle;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 18mm 15mm 12mm 15mm !important;
          }
          html, body {
            background: #ffffff !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .no-print {
            display: none !important;
          }
          .dinas-page {
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 0 8mm 0 !important;
            min-height: 0 !important;
            box-shadow: none !important;
            border: none !important;
            page-break-after: always;
            break-after: page;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .dinas-page:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>

      {/* TOOLBAR KONTROL DI ATAS CETAKAN */}
      <div className="bg-gradient-to-r from-amber-50 via-orange-50 to-amber-50 border border-amber-200 p-3 sm:p-4 rounded-xl shadow-xs mb-6 no-print flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
        <div className="text-xs text-amber-900">
          <div className="font-bold uppercase tracking-wider">
            Format Dinas STSU ({activeType === 'utama' ? 'SU' : 'SU/L'})
          </div>
          <div className="text-amber-800 mt-0.5">
            {pages.length > 0 ? (
              <>
                <span className="font-bold">{pages.length} lembar STSU aktif:</span>{' '}
                {pages.map((p) => p.template.label).join(' • ')}
              </>
            ) : (
              'Tidak ada lembar STSU aktif'
            )}
          </div>
          <div className="text-[11px] text-amber-700 italic mt-0.5">
            * Transaksi tiket (Gerbang/Online/TVM) serta Pemakaian Fasilitas & Promo dicetak melalui Format Pemasaran.
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-gray-600">Nomor Urut STSU:</span>
            <input
              type="text"
              placeholder="01"
              value={currentReport.sequence || ''}
              onChange={onUpdateSequence}
              disabled={isMonthClosed}
              className="w-14 px-2 py-1 bg-white border border-gray-300 rounded-lg text-center font-bold text-xs text-blue-700 outline-none focus:border-blue-500 shadow-2xs disabled:bg-gray-100"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-gray-600">Tanggal TTD Bawah:</span>
            <input
              type="date"
              value={signatureDateStr}
              onChange={onUpdateSignatureDate}
              disabled={isMonthClosed}
              className="px-2 py-1 bg-white border border-gray-300 rounded-lg font-bold text-xs text-blue-700 outline-none focus:border-blue-500 shadow-2xs disabled:bg-gray-100"
            />
          </div>
        </div>
      </div>

      {/* AREA CETAK SELURUH LEMBAR DINAS */}
      <div id="printable-area" className="print-container">
        {pages.length === 0 && (
          <div className="dinas-page border border-gray-300 shadow-xl text-center text-gray-500 py-20 rounded-xl">
            <div className="font-bold text-base text-gray-700 mb-1">
              Tidak ada transaksi kategori dinas untuk dicetak pada dokumen ini.
            </div>
            <div className="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">
              Sesuai ketentuan kedinasan:
              <br />• Transaksi tiket masuk/gerbang (New Gate, Old Gate, Online, TVM) tidak dibuatkan STSU dinas.
              <br />• Pemakaian Fasilitas TMR dan Promo Produk dicetak melalui tab <strong>Format Baru Pemasaran</strong>.
            </div>
          </div>
        )}

        {pages.map((page) => {
          const t = page.template;
          const mainHeadingLines = t.heading.slice(0, 2);
          const subHeadingLines = t.heading.slice(2);
          return (
            <div
              key={page.key}
              className="dinas-page dinas-font-body border border-gray-300 shadow-xl print:border-none print:shadow-none mb-6 print:mb-0"
            >
              {/* KOP SURAT RESMI KEDINASAN (SESUAI TEMPLATE EXCEL FORMAT LAPORAN STSU) */}
              <div className="dinas-font-arial flex items-center justify-between gap-2">
                <div className="w-[74px] h-[70px] flex items-center justify-start shrink-0">
                  <img
                    src="/assets/jaya-raya.png"
                    alt="Logo Jaya Raya"
                    className="max-h-[70px] w-auto object-contain"
                  />
                </div>
                <div className="dinas-font-arial text-center font-normal flex-1 leading-snug select-none">
                  <div className="dinas-font-arial text-[10pt] uppercase font-normal tracking-normal whitespace-nowrap">
                    PEMERINTAH PROVINSI DAERAH KHUSUS IBUKOTA JAKARTA
                  </div>
                  <div className="dinas-font-arial text-[12.8pt] uppercase font-normal tracking-normal whitespace-nowrap mt-1">
                    UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN
                  </div>
                </div>
                <div className="w-[88px] h-[70px] flex items-center justify-end shrink-0">
                  <img
                    src="/assets/logo-tmr.png"
                    alt="Logo TMR"
                    className="max-h-[70px] w-auto object-contain"
                  />
                </div>
              </div>
              <div className="dinas-kop-rule" />

              {/* NOMOR SURAT STSU */}
              <div className="dinas-font-arial flex items-baseline gap-9 mt-2 mb-2 text-[11.5pt] font-normal">
                <span>No.</span>
                <span>{safeString(computedStsuNo)}</span>
              </div>

              {/* JUDUL DOKUMEN & SUBTITLE */}
              <div className="dinas-font-body text-center font-normal leading-snug mt-1">
                <div className="text-[13pt] font-normal">SURAT TANDA SETOR UANG</div>
                {t.title.map((l, i) => (
                  <div key={i} className="text-[13pt] font-normal">
                    {l}
                  </div>
                ))}
              </div>
              <div className="dinas-font-body mt-4 mb-2.5 text-[11.5pt] font-normal">
                dengan rincian sebagai berikut :
              </div>

              {/* TABEL RINCIAN STSU KEDINASAN (KOTAK GARIS TEGAS PENUH SESUAI EXCEL RESMI) */}
              <table className="dinas-table">
                <colgroup>
                  <col style={{ width: '6%' }} />
                  <col style={{ width: '25.5%' }} />
                  <col style={{ width: '41%' }} />
                  <col style={{ width: '6%' }} />
                  <col style={{ width: '21.5%' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>NO.</th>
                    <th>KODE REKENING</th>
                    <th>U R A I A N</th>
                    <th colSpan={2}>JUMLAH</th>
                  </tr>
                </thead>
                <tbody>
                  {/* BARIS KODE REKENING & JUDUL URAIAN (BOLD) */}
                  <tr>
                    <td></td>
                    <td className="text-center pt-1.5 pb-0.5 px-1 text-[11.5pt] font-normal">
                      {t.kode}
                    </td>
                    <td className="pt-1.5 pb-0.5 px-1.5 text-[11.5pt] leading-[1.48]">
                      {mainHeadingLines.map((l, i) => (
                        <div key={i} className="font-bold">
                          {l}
                        </div>
                      ))}
                      {subHeadingLines.length > 0 && (
                        <div className="mt-3 text-[11pt] font-normal">
                          {subHeadingLines.map((l, i) => (
                            <div key={i}>{l}</div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="dinas-col-rp"></td>
                    <td className="dinas-col-amt"></td>
                  </tr>

                  {/* BARIS SPASI ANTARA HEADING DAN ITEM PERTAMA */}
                  {subHeadingLines.length === 0 && (
                    <tr>
                      <td><div className="h-[18px]" /></td>
                      <td></td>
                      <td></td>
                      <td className="dinas-col-rp"></td>
                      <td className="dinas-col-amt"></td>
                    </tr>
                  )}

                  {/* BARIS ITEM RINCIAN */}
                  {page.rows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="text-center pt-1 pb-0.5 text-[11.5pt] font-normal">
                        {idx + 1}
                      </td>
                      <td></td>
                      <td className="pt-1 pb-0.5 px-1.5 text-[10.8pt] font-normal leading-[1.48]">
                        {row.lines.map((l, i) => (
                          <div key={i}>{l}</div>
                        ))}
                      </td>
                      <td className="dinas-col-rp pt-1 pb-0.5 text-[10.8pt] font-normal">
                        Rp.
                      </td>
                      <td className="dinas-col-amt pt-1 pb-0.5 text-[10.8pt] font-normal">
                        {formatRpDinas(row.amount)}
                      </td>
                    </tr>
                  ))}

                  {/* BARIS KETERANGAN TANGGAL / AUTODEBET DI BAWAH ITEM */}
                  {page.footerLines.map((l, i) => (
                    <tr key={`f${i}`}>
                      <td></td>
                      <td></td>
                      <td className="px-1.5 pt-0.5 pb-0.5 text-[10.8pt] font-normal leading-[1.45]">
                        {l}
                      </td>
                      <td className="dinas-col-rp"></td>
                      <td className="dinas-col-amt"></td>
                    </tr>
                  ))}

                  {/* RUANG KOSONG BAWAH TABEL SEBELUM GARIS GANDA TOTAL */}
                  <tr>
                    <td><div className="h-[38px]" /></td>
                    <td></td>
                    <td></td>
                    <td className="dinas-col-rp"></td>
                    <td className="dinas-col-amt"></td>
                  </tr>

                  {/* GARIS HORIZONTAL GANDA DI ATAS TOTAL */}
                  <tr className="dinas-double-rule">
                    <td><div className="h-[2px]" /></td>
                    <td></td>
                    <td></td>
                    <td className="dinas-col-rp"></td>
                    <td className="dinas-col-amt"></td>
                  </tr>

                  {/* BARIS TOTAL */}
                  <tr className="dinas-total-row">
                    <td></td>
                    <td></td>
                    <td className="px-1.5 text-left">T o t a l</td>
                    <td className="dinas-col-rp">Rp.</td>
                    <td className="dinas-col-amt">{formatRpDinas(page.subtotal)}</td>
                  </tr>
                </tbody>
              </table>

              {/* TERBILANG NOMINAL (TEGAK & NORMAL SESUAI TEMPLATE RESMI) */}
              <div className="dinas-font-body mt-4 mb-6 text-[10.8pt] font-normal">
                Terbilang : {capitalizeFirst(terbilang(page.subtotal))} rupiah.-
              </div>

              {/* TANDA TANGAN KEDINASAN (2 KOLOM TEGAK TANPA BOLD/UNDERLINE SESUAI EXCEL RESMI) */}
              <div className="dinas-font-body flex justify-between items-start text-center break-inside-avoid text-[10.8pt] font-normal">
                <div className="w-[45%]">
                  <div>&nbsp;</div>
                  <div className="mt-4">
                    {safeString(signatures.leftRole || 'Kepala Seksi Pelayanan dan Informasi')}
                  </div>
                  <div className="h-[78px]"></div>
                  <div className="font-normal">
                    {safeString(signatures.leftName || 'Afriana Pulungan, S.Si., M.AP.')}
                  </div>
                  <div className="font-normal">
                    NIP {safeString(signatures.leftNip || '197304212007012021')}
                  </div>
                </div>
                <div className="w-[38%]">
                  <div>
                    {safeString(signatures.location || 'Jakarta')}, {signatureText}
                  </div>
                  <div className="mt-4">
                    {safeString(signatures.rightRole || 'Bendahara Penerimaan')}
                  </div>
                  <div className="h-[78px]"></div>
                  <div className="font-normal">
                    {safeString(signatures.rightName || 'Evi Irmawati')}
                  </div>
                  <div className="font-normal">
                    NIP {safeString(signatures.rightNip || '198101082009042006')}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
