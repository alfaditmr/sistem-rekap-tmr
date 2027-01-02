/**
 * Exporter PDF Siap Cetak untuk seluruh Laporan Rekonsiliasi:
 *  1. Rekonsiliasi Per Channel / Jenis (Old Gate, New Gate, TVM, Ticket Online, E-Car, Foto Satwa, dll.) — A4 Portrait (1 halaman)
 *  2. Rekonsiliasi Rekap Semua Channel — A4 Landscape (1 halaman)
 *
 * Menggunakan lebar kanvas aman 690px (A4 Portrait) / 1000px (A4 Landscape),
 * border-collapse:separate (border-spacing:0), tanpa rowspan, rendering PNG tajam (scale 2.5),
 * kontras hitam pekat (#000000), serta penyesuaian tinggi otomatis agar pas 1 halaman A4
 * dengan seluruh 4 garis tepi tabel tertutup sempurna.
 */
import { formatRp, formatTanggalTtd, safeString } from './formatters';

const MONTH_NAMES_ID = [
  '',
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

const escHtml = (val = '') =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const sanitizeFilename = (name = 'REKON') =>
  String(name || 'REKON')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const formatKeteranganUntukUraianSusulan = (rawKet = '', isSusulanRow = false) => {
  let text = safeString(rawKet).trim();
  if (isSusulanRow && /^susulan\s+/i.test(text)) {
    text = text.replace(/^susulan\s+/i, '').trim();
    if (text) text = text.charAt(0).toUpperCase() + text.slice(1);
  }
  return text;
};

const renderSignatureBlockHtml = (signatureDateStr, signatures = {}, { compact = false } = {}) => `
  <div class="rekon-pdf-sig" style="margin-top:${compact ? '8px' : '12px'};display:flex;justify-content:flex-end;page-break-inside:avoid;break-inside:avoid;">
    <div style="width:250px;text-align:center;font-size:${compact ? '9px' : '10px'};line-height:1.35;color:#000000;">
      <div>Jakarta, ${escHtml(formatTanggalTtd(signatureDateStr))}</div>
      <div style="font-weight:700;margin-top:2px;">${escHtml(safeString(signatures.leftRole || 'Kepala Seksi Pelayanan dan Informasi'))}</div>
      <div class="rekon-pdf-sig-gap" style="height:${compact ? '32px' : '42px'};"></div>
      <div>
        <span style="font-weight:700;display:inline-block;border-bottom:1px solid #000000;padding-bottom:1px;margin-bottom:2px;">${escHtml(safeString(signatures.leftName || ''))}</span>
      </div>
      <div>NIP. ${escHtml(safeString(signatures.leftNip || ''))}</div>
    </div>
  </div>
`;

const runHtmlToPdf = async ({
  html,
  filename,
  orientation = 'portrait',
  captureWidthPx = 690,
  marginV = 7,
  marginH = 8
}) => {
  if (typeof document === 'undefined') return;
  const isPortrait = orientation === 'portrait';
  const pageWidthMm = isPortrait ? 210 : 297;
  const pageHeightMm = isPortrait ? 297 : 210;
  const innerWidthMm = pageWidthMm - marginH * 2;
  const innerHeightMm = pageHeightMm - marginV * 2;
  const maxSinglePagePx = Math.floor((innerHeightMm / innerWidthMm) * captureWidthPx) - 10;

  if (typeof window !== 'undefined' && typeof window.html2pdf === 'function') {
    const prevScrollX = window.scrollX || window.pageXOffset || 0;
    const prevScrollY = window.scrollY || window.pageYOffset || 0;

    const veil = document.createElement('div');
    veil.id = 'tmr-pdf-veil';
    veil.setAttribute('data-html2canvas-ignore', 'true');
    veil.style.cssText =
      'position:fixed;inset:0;z-index:999998;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;pointer-events:auto;';
    const badge = document.createElement('div');
    badge.style.cssText =
      'background:#0f172a;color:#ffffff;font-family:Arial,sans-serif;font-size:13px;font-weight:700;padding:12px 20px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,0.35);';
    badge.textContent = 'Sedang membuat dokumen PDF Rekonsiliasi, mohon tunggu...';
    veil.appendChild(badge);

    const stage = document.createElement('div');
    stage.style.cssText = `position:absolute;top:0;left:0;z-index:999997;background:#ffffff;width:${captureWidthPx}px;margin:0;padding:0;box-sizing:border-box;`;
    stage.innerHTML = html;

    document.body.appendChild(stage);
    document.body.appendChild(veil);

    try {
      window.scrollTo(0, 0);
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 100)))
      );

      const targetEl = stage.firstElementChild || stage;
      const tableEl = targetEl.querySelector('table');

      // Sesuaikan tinggi tabel & blok TTD bertahap tanpa mengubah lebar kanvas (captureWidthPx tetap terkunci)
      // agar selalu muat 1 halaman A4 dan garis tepi kanan tabel tidak pernah terpotong.
      let rect = targetEl.getBoundingClientRect();
      let targetH = Math.ceil(rect.height || targetEl.scrollHeight || 800);
      let step = 0;
      while (targetH > maxSinglePagePx && step < 4 && tableEl) {
        step++;
        const ratio = maxSinglePagePx / targetH;
        const curFont = parseFloat(window.getComputedStyle(tableEl).fontSize) || 10;
        const nextFont = Math.max(7.0, Number((curFont * Math.min(0.95, ratio)).toFixed(2)));
        const nextPad = Math.max(1.0, Number((2.2 - step * 0.35).toFixed(2)));
        tableEl.style.fontSize = `${nextFont}px`;
        tableEl.style.lineHeight = '1.14';
        tableEl.querySelectorAll('td, th').forEach((cell) => {
          cell.style.paddingTop = `${nextPad}px`;
          cell.style.paddingBottom = `${nextPad}px`;
        });
        const sigGap = targetEl.querySelector('.rekon-pdf-sig-gap');
        if (sigGap && step >= 2) {
          sigGap.style.height = '28px';
        }
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 35)));
        rect = targetEl.getBoundingClientRect();
        targetH = Math.ceil(rect.height || targetEl.scrollHeight || 800);
      }

      const finalW = captureWidthPx;
      const finalH = targetH;

      await window
        .html2pdf()
        .set({
          margin: [marginV, marginH, marginV, marginH],
          filename,
          image: { type: 'png', quality: 1.0 },
          html2canvas: {
            scale: 2.5,
            useCORS: true,
            backgroundColor: '#ffffff',
            scrollX: 0,
            scrollY: 0,
            x: 0,
            y: 0,
            width: finalW,
            height: finalH,
            windowWidth: finalW + 40,
            windowHeight: finalH + 40,
            onclone: (clonedDoc) => {
              const v = clonedDoc.getElementById('tmr-pdf-veil');
              if (v) v.remove();
            }
          },
          jsPDF: {
            unit: 'mm',
            format: 'a4',
            orientation: isPortrait ? 'portrait' : 'landscape'
          },
          pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
        })
        .from(targetEl)
        .save();
    } finally {
      if (veil.parentNode) veil.parentNode.removeChild(veil);
      if (stage.parentNode) stage.parentNode.removeChild(stage);
      window.scrollTo(prevScrollX, prevScrollY);
    }
    return;
  }

  // Fallback: dialog cetak browser (Print-to-PDF)
  const win = window.open('', '_blank', 'noopener,noreferrer');
  if (!win) {
    alert('Popup diblokir browser. Izinkan popup atau tunggu pustaka PDF selesai dimuat.');
    return;
  }
  win.opener = null;
  const doc = win.document;
  doc.title = filename;
  const style = doc.createElement('style');
  style.textContent = `@page { size: A4 ${isPortrait ? 'portrait' : 'landscape'}; margin: ${marginV}mm ${marginH}mm; } body { margin: 0; font-family: Arial, sans-serif; }`;
  doc.head.appendChild(style);
  const wrapper = doc.createElement('div');
  wrapper.innerHTML = html;
  doc.body.appendChild(wrapper);
  setTimeout(() => {
    win.focus();
    win.print();
  }, 250);
};

// Style garis sel konsisten dengan border-collapse: separate; border-spacing: 0
// sehingga seluruh 4 sisi tabel (termasuk garis vertikal paling kanan) selalu tertutup sempurna di html2canvas.
const CELL_BORDER = 'border-right:1px solid #1e293b;border-bottom:1px solid #1e293b;';
const CELL_BORDER_NO_BOTTOM = 'border-right:1px solid #1e293b;border-bottom:none;';

/**
 * Ekspor PDF untuk laporan Rekonsiliasi per channel / jenis
 * (Old Gate, New Gate, TVM, Ticket Online, E-Car, Foto Satwa, dan kategori rekon lain).
 */
export const exportRekonChannelPdf = async ({
  reportCat = '',
  rows = [],
  grandTotal = 0,
  grandTotalTrx = 0,
  isChannelTarget = true,
  year,
  month,
  signatureDateStr,
  signatures = {}
}) => {
  const monthName = MONTH_NAMES_ID[Number(month)] || '';
  const titleCat = String(reportCat || 'REKONSILIASI').toUpperCase();
  const filename = `${sanitizeFilename(`REKON ${titleCat} - ${monthName} ${year}`)}.pdf`;

  const rowCount = rows.length;
  const bodyFontPx = rowCount <= 34 ? 10.0 : rowCount <= 39 ? 9.5 : 8.8;
  const cellPadV = rowCount <= 34 ? 2.6 : rowCount <= 39 ? 2.0 : 1.5;

  const colgroupHtml = isChannelTarget
    ? `
      <colgroup>
        <col style="width:4.5%;" />
        <col style="width:8.5%;" />
        <col style="width:11.5%;" />
        <col style="width:9.5%;" />
        <col style="width:12.5%;" />
        <col style="width:14.5%;" />
        <col style="width:11.5%;" />
        <col style="width:27.5%;" />
      </colgroup>
    `
    : `
      <colgroup>
        <col style="width:5%;" />
        <col style="width:9.5%;" />
        <col style="width:12.5%;" />
        <col style="width:11%;" />
        <col style="width:16%;" />
        <col style="width:12.5%;" />
        <col style="width:33.5%;" />
      </colgroup>
    `;

  const bodyRowsHtml = rows
    .map((r) => {
      const isSus = Boolean(r.isSusulan || r.uraian === 'Susulan');
      const bgStyle = isSus ? 'background:#fef9c3;' : '';
      const pelimpahanText = r.nominal > 0 || r.uraian === 'Susulan' ? safeString(r.pelimpahan) : '';
      const ketText = formatKeteranganUntukUraianSusulan(r.keterangan, isSus);
      return `
        <tr style="${bgStyle}page-break-inside:avoid;break-inside:avoid;">
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:center;vertical-align:middle;font-weight:600;color:#000000;">${escHtml(r.no)}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:center;vertical-align:middle;color:#000000;">${escHtml(safeString(r.hari))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:center;vertical-align:middle;white-space:nowrap;color:#000000;">${escHtml(safeString(r.tanggal))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 4px;text-align:center;vertical-align:middle;font-weight:${isSus ? '700' : '500'};color:#000000;">${escHtml(safeString(r.uraian))}</td>
          ${
            isChannelTarget
              ? `<td style="${CELL_BORDER}padding:${cellPadV}px 5px;text-align:right;vertical-align:middle;font-weight:700;color:#1e1b4b;background:#eef2ff;">${
                  r.trxQty > 0 ? escHtml(r.trxQty.toLocaleString('id-ID')) : '-'
                }</td>`
              : ''
          }
          <td style="${CELL_BORDER}padding:${cellPadV}px 5px;text-align:right;vertical-align:middle;font-weight:700;white-space:nowrap;color:#000000;">${
            r.nominal > 0 ? escHtml(formatRp(r.nominal)) : ''
          }</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:center;vertical-align:middle;white-space:nowrap;color:#000000;">${escHtml(pelimpahanText)}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 5px;text-align:left;vertical-align:middle;color:#000000;word-wrap:break-word;overflow-wrap:break-word;">${escHtml(ketText)}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div style="width:690px;background:#ffffff;color:#000000;font-family:Arial,Helvetica,sans-serif;padding:4px 8px;box-sizing:border-box;">
      <div style="margin-bottom:7px;line-height:1.3;">
        <div style="font-size:13px;font-weight:800;letter-spacing:0.2px;color:#000000;">REKONSILIASI PENDAPATAN ${escHtml(titleCat)}</div>
        <div style="font-size:10px;font-weight:700;color:#000000;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
        <div style="font-size:10px;font-weight:700;color:#000000;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        <div style="font-size:10.5px;font-weight:700;margin-top:2px;color:#000000;">BULAN ${escHtml(monthName)} ${escHtml(year)}</div>
      </div>

      <table style="width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0;border-top:1px solid #1e293b;border-left:1px solid #1e293b;font-size:${bodyFontPx}px;line-height:1.2;color:#000000;box-sizing:border-box;">
        ${colgroupHtml}
        <thead>
          <tr style="background:#dbe4ee;font-weight:700;color:#000000;font-size:9.5px;">
            <th style="${CELL_BORDER_NO_BOTTOM}padding:5px 2px 1px 2px;text-align:center;vertical-align:bottom;">No</th>
            <th colspan="2" style="${CELL_BORDER}padding:4px 3px;text-align:center;vertical-align:middle;">Transaksi</th>
            <th style="${CELL_BORDER_NO_BOTTOM}padding:5px 2px 1px 2px;text-align:center;vertical-align:bottom;">Uraian</th>
            <th colspan="${isChannelTarget ? 3 : 2}" style="${CELL_BORDER}padding:4px 3px;text-align:center;vertical-align:middle;">Pelimpahan</th>
            <th style="${CELL_BORDER_NO_BOTTOM}padding:5px 4px 1px 4px;text-align:center;vertical-align:bottom;">Keterangan</th>
          </tr>
          <tr style="background:#f1f5f9;font-weight:700;color:#000000;font-size:9.2px;">
            <th style="${CELL_BORDER}background:#dbe4ee;padding:1px 2px 4px 2px;">&nbsp;</th>
            <th style="${CELL_BORDER}padding:4px 2px;text-align:center;vertical-align:middle;">Hari</th>
            <th style="${CELL_BORDER}padding:4px 2px;text-align:center;vertical-align:middle;">Tanggal</th>
            <th style="${CELL_BORDER}background:#dbe4ee;padding:1px 2px 4px 2px;">&nbsp;</th>
            ${
              isChannelTarget
                ? `<th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#e0e7ff;color:#1e1b4b;font-size:8.8px;">Jumlah<br/>Transaksi (Trx)</th>`
                : ''
            }
            <th style="${CELL_BORDER}padding:4px 3px;text-align:center;vertical-align:middle;">Nominal ( RP )</th>
            <th style="${CELL_BORDER}padding:4px 2px;text-align:center;vertical-align:middle;">Tanggal</th>
            <th style="${CELL_BORDER}background:#dbe4ee;padding:1px 4px 4px 4px;">&nbsp;</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRowsHtml}
          <tr style="background:#dbeafe;font-weight:800;page-break-inside:avoid;break-inside:avoid;">
            <td colspan="4" style="${CELL_BORDER}padding:4px 6px;text-align:right;vertical-align:middle;color:#000000;">TOTAL</td>
            ${
              isChannelTarget
                ? `<td style="${CELL_BORDER}padding:4px 5px;text-align:right;vertical-align:middle;color:#1e1b4b;background:#c7d2fe;">${
                    grandTotalTrx > 0 ? `${escHtml(grandTotalTrx.toLocaleString('id-ID'))} Trx` : '-'
                  }</td>`
                : ''
            }
            <td style="${CELL_BORDER}padding:4px 5px;text-align:right;vertical-align:middle;color:#000000;white-space:nowrap;">${escHtml(formatRp(grandTotal))}</td>
            <td colspan="2" style="${CELL_BORDER}padding:4px 4px;"></td>
          </tr>
        </tbody>
      </table>

      ${renderSignatureBlockHtml(signatureDateStr, signatures, { compact: rowCount > 36 })}
    </div>
  `;

  await runHtmlToPdf({
    html,
    filename,
    orientation: 'portrait',
    captureWidthPx: 690,
    marginV: 7,
    marginH: 8
  });
};

/**
 * Ekspor PDF untuk laporan Rekonsiliasi: Rekap Semua Channel (A4 Landscape, 1 halaman).
 */
export const exportRekonSemuaChannelPdf = async ({
  rows = [],
  totals = {},
  year,
  month,
  signatureDateStr,
  signatures = {}
}) => {
  const monthName = MONTH_NAMES_ID[Number(month)] || '';
  const filename = `${sanitizeFilename(`REKON REKAP SEMUA CHANNEL - ${monthName} ${year}`)}.pdf`;

  const rowCount = rows.length;
  const bodyFontPx = rowCount <= 33 ? 9.0 : rowCount <= 38 ? 8.4 : 7.8;
  const cellPadV = rowCount <= 33 ? 2.0 : rowCount <= 38 ? 1.6 : 1.3;

  const fmtTrx = (v) => (Number(v) > 0 ? Number(v).toLocaleString('id-ID') : '-');
  const fmtNom = (v) => (Number(v) > 0 ? formatRp(Number(v)) : '-');

  const bodyRowsHtml = rows
    .map((r) => {
      const bgStyle = r.isSusulan ? 'background:#fef9c3;' : '';
      return `
        <tr style="${bgStyle}page-break-inside:avoid;break-inside:avoid;">
          <td style="${CELL_BORDER}padding:${cellPadV}px 2px;text-align:center;vertical-align:middle;font-weight:600;color:#000000;">${escHtml(r.no)}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 2px;text-align:center;vertical-align:middle;color:#000000;">${escHtml(safeString(r.hari))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 2px;text-align:center;vertical-align:middle;white-space:nowrap;color:#000000;">${escHtml(safeString(r.tanggal))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:right;vertical-align:middle;background:#faf5ff;color:#000000;">${escHtml(fmtTrx(r.oldGateTrx))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 4px;text-align:right;vertical-align:middle;background:#faf5ff;white-space:nowrap;font-weight:600;color:#000000;">${escHtml(fmtNom(r.oldGateNominal))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:right;vertical-align:middle;background:#eff6ff;color:#000000;">${escHtml(fmtTrx(r.gateTrx))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 4px;text-align:right;vertical-align:middle;background:#eff6ff;white-space:nowrap;font-weight:600;color:#000000;">${escHtml(fmtNom(r.gateNominal))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:right;vertical-align:middle;background:#eef2ff;color:#000000;">${escHtml(fmtTrx(r.tvmTrx))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 4px;text-align:right;vertical-align:middle;background:#eef2ff;white-space:nowrap;font-weight:600;color:#000000;">${escHtml(fmtNom(r.tvmNominal))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:right;vertical-align:middle;background:#ecfeff;color:#000000;">${escHtml(fmtTrx(r.onlineTrx))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 4px;text-align:right;vertical-align:middle;background:#ecfeff;white-space:nowrap;font-weight:600;color:#000000;">${escHtml(fmtNom(r.onlineNominal))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 3px;text-align:right;vertical-align:middle;font-weight:700;background:#ecfdf5;color:#000000;">${escHtml(fmtTrx(r.totalTrx))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 4px;text-align:right;vertical-align:middle;font-weight:700;background:#ecfdf5;white-space:nowrap;color:#000000;">${escHtml(fmtNom(r.totalNominal))}</td>
          <td style="${CELL_BORDER}padding:${cellPadV}px 4px;text-align:left;vertical-align:middle;color:#000000;word-wrap:break-word;overflow-wrap:break-word;">${escHtml(safeString(r.keterangan))}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div style="width:1000px;background:#ffffff;color:#000000;font-family:Arial,Helvetica,sans-serif;padding:4px 8px;box-sizing:border-box;">
      <div style="margin-bottom:6px;line-height:1.28;">
        <div style="font-size:12.5px;font-weight:800;letter-spacing:0.2px;color:#000000;">REKONSILIASI PENDAPATAN REKAP SEMUA CHANNEL</div>
        <div style="font-size:9.5px;font-weight:700;color:#000000;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN — DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        <div style="font-size:10px;font-weight:700;margin-top:1px;color:#000000;">BULAN ${escHtml(monthName)} ${escHtml(year)}</div>
      </div>

      <table style="width:100%;table-layout:fixed;border-collapse:separate;border-spacing:0;border-top:1px solid #1e293b;border-left:1px solid #1e293b;font-size:${bodyFontPx}px;line-height:1.18;color:#000000;box-sizing:border-box;">
        <colgroup>
          <col style="width:2.6%;" />
          <col style="width:5.0%;" />
          <col style="width:6.4%;" />
          <col style="width:4.2%;" />
          <col style="width:8.8%;" />
          <col style="width:4.2%;" />
          <col style="width:8.8%;" />
          <col style="width:4.2%;" />
          <col style="width:8.8%;" />
          <col style="width:4.2%;" />
          <col style="width:8.8%;" />
          <col style="width:4.6%;" />
          <col style="width:9.4%;" />
          <col style="width:20.0%;" />
        </colgroup>
        <thead>
          <tr style="font-weight:700;color:#000000;font-size:8.6px;">
            <th style="${CELL_BORDER_NO_BOTTOM}padding:4px 2px 1px 2px;text-align:center;vertical-align:bottom;background:#dbe4ee;">No</th>
            <th colspan="2" style="${CELL_BORDER}padding:3.5px 2px;text-align:center;vertical-align:middle;background:#dbe4ee;">Transaksi</th>
            <th colspan="2" style="${CELL_BORDER}padding:3.5px 2px;text-align:center;vertical-align:middle;background:#f3e8ff;color:#3b0764;">Old Gate (IWM)</th>
            <th colspan="2" style="${CELL_BORDER}padding:3.5px 2px;text-align:center;vertical-align:middle;background:#dbeafe;color:#1e3a8a;">New Gate (3A)</th>
            <th colspan="2" style="${CELL_BORDER}padding:3.5px 2px;text-align:center;vertical-align:middle;background:#e0e7ff;color:#1e1b4b;">Vending TVM (3A)</th>
            <th colspan="2" style="${CELL_BORDER}padding:3.5px 2px;text-align:center;vertical-align:middle;background:#cffafe;color:#164e63;">Ticket Online (3A)</th>
            <th colspan="2" style="${CELL_BORDER}padding:3.5px 2px;text-align:center;vertical-align:middle;background:#d1fae5;color:#064e3b;">Total Semua Channel</th>
            <th style="${CELL_BORDER_NO_BOTTOM}padding:4px 4px 1px 4px;text-align:center;vertical-align:bottom;background:#dbe4ee;">Keterangan</th>
          </tr>
          <tr style="font-weight:700;color:#000000;font-size:8.2px;">
            <th style="${CELL_BORDER}background:#dbe4ee;padding:1px 2px 3.5px 2px;">&nbsp;</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#f1f5f9;">Hari</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#f1f5f9;">Tanggal</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#faf5ff;">Trx</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#faf5ff;">Nominal (Rp)</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#eff6ff;">Trx</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#eff6ff;">Nominal (Rp)</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#eef2ff;">Trx</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#eef2ff;">Nominal (Rp)</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#ecfeff;">Trx</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#ecfeff;">Nominal (Rp)</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#d1fae5;">Trx</th>
            <th style="${CELL_BORDER}padding:3px 2px;text-align:center;vertical-align:middle;background:#d1fae5;">Nominal (Rp)</th>
            <th style="${CELL_BORDER}background:#dbe4ee;padding:1px 4px 3.5px 4px;">&nbsp;</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRowsHtml}
          <tr style="background:#d1fae5;font-weight:800;page-break-inside:avoid;break-inside:avoid;color:#000000;">
            <td colspan="3" style="${CELL_BORDER}padding:3.5px 3px;text-align:center;vertical-align:middle;">TOTAL</td>
            <td style="${CELL_BORDER}padding:3.5px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.oldGateTrx))}</td>
            <td style="${CELL_BORDER}padding:3.5px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(fmtNom(totals.oldGateNominal))}</td>
            <td style="${CELL_BORDER}padding:3.5px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.gateTrx))}</td>
            <td style="${CELL_BORDER}padding:3.5px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(fmtNom(totals.gateNominal))}</td>
            <td style="${CELL_BORDER}padding:3.5px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.tvmTrx))}</td>
            <td style="${CELL_BORDER}padding:3.5px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(fmtNom(totals.tvmNominal))}</td>
            <td style="${CELL_BORDER}padding:3.5px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.onlineTrx))}</td>
            <td style="${CELL_BORDER}padding:3.5px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(fmtNom(totals.onlineNominal))}</td>
            <td style="${CELL_BORDER}padding:3.5px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.totalTrx))}</td>
            <td style="${CELL_BORDER}padding:3.5px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(formatRp(totals.grandTotalNominal || 0))}</td>
            <td style="${CELL_BORDER}padding:3.5px 4px;"></td>
          </tr>
        </tbody>
      </table>

      ${renderSignatureBlockHtml(signatureDateStr, signatures, { compact: true })}
    </div>
  `;

  await runHtmlToPdf({
    html,
    filename,
    orientation: 'landscape',
    captureWidthPx: 1000,
    marginV: 6,
    marginH: 7
  });
};
