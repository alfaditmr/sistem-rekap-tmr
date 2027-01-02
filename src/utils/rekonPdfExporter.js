/**
 * Exporter PDF Siap Cetak untuk seluruh Laporan Rekonsiliasi:
 *  1. Rekonsiliasi Per Channel / Jenis (Old Gate, New Gate, TVM, Ticket Online, E-Car, Foto Satwa, dll.) — A4 Portrait
 *  2. Rekonsiliasi Rekap Semua Channel — A4 Landscape
 *
 * Menggunakan pola stage in-flow di (0, 0) + veil overlay + tanpa rowspan (kompatibel penuh html2canvas)
 * agar hasil PDF selalu tajam, simetris, tidak terpotong di sisi kanan, dan header tampil lengkap.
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

const renderSignatureBlockHtml = (signatureDateStr, signatures = {}) => `
  <div style="margin-top:14px;display:flex;justify-content:flex-end;page-break-inside:avoid;break-inside:avoid;">
    <div style="width:245px;text-align:center;font-size:9.5px;line-height:1.35;color:#0f172a;">
      <div>Jakarta, ${escHtml(formatTanggalTtd(signatureDateStr))}</div>
      <div style="font-weight:700;margin-top:3px;">${escHtml(safeString(signatures.leftRole || 'Kepala Seksi Pelayanan dan Informasi'))}</div>
      <div style="height:50px;"></div>
      <div style="font-weight:700;text-decoration:underline;">${escHtml(safeString(signatures.leftName || ''))}</div>
      <div>NIP. ${escHtml(safeString(signatures.leftNip || ''))}</div>
    </div>
  </div>
`;

const runHtmlToPdf = async ({ html, filename, orientation = 'portrait', captureWidthPx = 690, marginMm = 8 }) => {
  if (typeof document === 'undefined') return;
  const isPortrait = orientation === 'portrait';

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
      const rect = targetEl.getBoundingClientRect();
      const targetW = Math.ceil(rect.width || captureWidthPx);
      const targetH = Math.ceil(rect.height || targetEl.scrollHeight || 800);

      await window
        .html2pdf()
        .set({
          margin: [marginMm, marginMm, marginMm, marginMm],
          filename,
          image: { type: 'jpeg', quality: 0.98 },
          html2canvas: {
            scale: 2,
            useCORS: true,
            backgroundColor: '#ffffff',
            scrollX: 0,
            scrollY: 0,
            x: 0,
            y: 0,
            width: targetW,
            height: targetH,
            windowWidth: targetW + 40,
            windowHeight: targetH + 40,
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
          pagebreak: { mode: ['css', 'legacy'] }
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
  style.textContent = `@page { size: A4 ${isPortrait ? 'portrait' : 'landscape'}; margin: ${marginMm}mm; } body { margin: 0; font-family: Arial, sans-serif; }`;
  doc.head.appendChild(style);
  const wrapper = doc.createElement('div');
  wrapper.innerHTML = html;
  doc.body.appendChild(wrapper);
  setTimeout(() => {
    win.focus();
    win.print();
  }, 250);
};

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

  const colgroupHtml = isChannelTarget
    ? `
      <colgroup>
        <col style="width:4.5%;" />
        <col style="width:8.5%;" />
        <col style="width:11%;" />
        <col style="width:9.5%;" />
        <col style="width:12.5%;" />
        <col style="width:14.5%;" />
        <col style="width:11%;" />
        <col style="width:28.5%;" />
      </colgroup>
    `
    : `
      <colgroup>
        <col style="width:5%;" />
        <col style="width:9%;" />
        <col style="width:12%;" />
        <col style="width:11%;" />
        <col style="width:16%;" />
        <col style="width:12%;" />
        <col style="width:35%;" />
      </colgroup>
    `;

  const bodyRowsHtml = rows
    .map((r) => {
      const isSus = Boolean(r.isSusulan || r.uraian === 'Susulan');
      const bgStyle = isSus ? 'background:#fffbeb;' : '';
      const pelimpahanText = r.nominal > 0 || r.uraian === 'Susulan' ? safeString(r.pelimpahan) : '';
      return `
        <tr style="${bgStyle}page-break-inside:avoid;break-inside:avoid;">
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:center;vertical-align:middle;">${escHtml(r.no)}</td>
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:center;vertical-align:middle;">${escHtml(safeString(r.hari))}</td>
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:center;vertical-align:middle;white-space:nowrap;">${escHtml(safeString(r.tanggal))}</td>
          <td style="border:1px solid #475569;padding:2.5px 4px;text-align:center;vertical-align:middle;">${escHtml(safeString(r.uraian))}</td>
          ${
            isChannelTarget
              ? `<td style="border:1px solid #475569;padding:2.5px 4px;text-align:right;vertical-align:middle;font-weight:700;color:#312e81;background:#eef2ff;">${
                  r.trxQty > 0 ? escHtml(r.trxQty.toLocaleString('id-ID')) : '-'
                }</td>`
              : ''
          }
          <td style="border:1px solid #475569;padding:2.5px 5px;text-align:right;vertical-align:middle;font-weight:600;white-space:nowrap;">${
            r.nominal > 0 ? escHtml(formatRp(r.nominal)) : ''
          }</td>
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:center;vertical-align:middle;white-space:nowrap;">${escHtml(pelimpahanText)}</td>
          <td style="border:1px solid #475569;padding:2.5px 5px;text-align:left;vertical-align:middle;font-style:italic;color:#334155;word-wrap:break-word;overflow-wrap:break-word;">${escHtml(safeString(r.keterangan))}</td>
        </tr>
      `;
    })
    .join('');

  // Catatan: Hindari rowspan di <thead> karena html2canvas sering menghilangkan teks pada sel rowspan.
  // Sebagai gantinya gunakan 2 baris header dengan border-bottom:none / border-top:none.
  const html = `
    <div style="width:690px;background:#ffffff;color:#0f172a;font-family:Arial,Helvetica,sans-serif;padding:2px 4px;box-sizing:border-box;">
      <div style="margin-bottom:8px;line-height:1.35;">
        <div style="font-size:12px;font-weight:800;letter-spacing:0.2px;">REKONSILIASI PENDAPATAN ${escHtml(titleCat)}</div>
        <div style="font-size:10px;font-weight:700;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
        <div style="font-size:10px;font-weight:700;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        <div style="font-size:10px;font-weight:700;margin-top:2px;">BULAN ${escHtml(monthName)} ${escHtml(year)}</div>
      </div>

      <table style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:8.5px;line-height:1.25;color:#0f172a;">
        ${colgroupHtml}
        <thead>
          <tr style="background:#e2e8f0;font-weight:700;">
            <th style="border:1px solid #334155;border-bottom:none;padding:5px 2px 1px 2px;text-align:center;vertical-align:bottom;">No</th>
            <th colspan="2" style="border:1px solid #334155;padding:4px 3px;text-align:center;vertical-align:middle;">Transaksi</th>
            <th style="border:1px solid #334155;border-bottom:none;padding:5px 2px 1px 2px;text-align:center;vertical-align:bottom;">Uraian</th>
            <th colspan="${isChannelTarget ? 3 : 2}" style="border:1px solid #334155;padding:4px 3px;text-align:center;vertical-align:middle;">Pelimpahan</th>
            <th style="border:1px solid #334155;border-bottom:none;padding:5px 4px 1px 4px;text-align:center;vertical-align:bottom;">Keterangan</th>
          </tr>
          <tr style="background:#f1f5f9;font-weight:700;">
            <th style="border:1px solid #334155;border-top:none;background:#e2e8f0;padding:1px 2px 4px 2px;">&nbsp;</th>
            <th style="border:1px solid #334155;padding:4px 2px;text-align:center;vertical-align:middle;">Hari</th>
            <th style="border:1px solid #334155;padding:4px 2px;text-align:center;vertical-align:middle;">Tanggal</th>
            <th style="border:1px solid #334155;border-top:none;background:#e2e8f0;padding:1px 2px 4px 2px;">&nbsp;</th>
            ${
              isChannelTarget
                ? '<th style="border:1px solid #334155;padding:4px 3px;text-align:center;vertical-align:middle;background:#e0e7ff;color:#1e1b4b;">Jumlah<br/>Transaksi (Trx)</th>'
                : ''
            }
            <th style="border:1px solid #334155;padding:4px 3px;text-align:center;vertical-align:middle;">Nominal ( RP )</th>
            <th style="border:1px solid #334155;padding:4px 2px;text-align:center;vertical-align:middle;">Tanggal</th>
            <th style="border:1px solid #334155;border-top:none;background:#e2e8f0;padding:1px 4px 4px 4px;">&nbsp;</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRowsHtml}
          <tr style="background:#e0e7ff;font-weight:800;page-break-inside:avoid;break-inside:avoid;">
            <td colspan="4" style="border:1px solid #334155;padding:4.5px 6px;text-align:right;vertical-align:middle;color:#1e1b4b;">TOTAL</td>
            ${
              isChannelTarget
                ? `<td style="border:1px solid #334155;padding:4.5px 4px;text-align:right;vertical-align:middle;color:#1e1b4b;background:#c7d2fe;">${
                    grandTotalTrx > 0 ? `${escHtml(grandTotalTrx.toLocaleString('id-ID'))} Trx` : '-'
                  }</td>`
                : ''
            }
            <td style="border:1px solid #334155;padding:4.5px 5px;text-align:right;vertical-align:middle;color:#1e1b4b;white-space:nowrap;">${escHtml(formatRp(grandTotal))}</td>
            <td colspan="2" style="border:1px solid #334155;padding:4.5px 4px;"></td>
          </tr>
        </tbody>
      </table>

      ${renderSignatureBlockHtml(signatureDateStr, signatures)}
    </div>
  `;

  await runHtmlToPdf({
    html,
    filename,
    orientation: 'portrait',
    captureWidthPx: 690,
    marginMm: 8
  });
};

/**
 * Ekspor PDF untuk laporan Rekonsiliasi: Rekap Semua Channel (A4 Landscape).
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

  const fmtTrx = (v) => (Number(v) > 0 ? Number(v).toLocaleString('id-ID') : '-');
  const fmtNom = (v) => (Number(v) > 0 ? formatRp(Number(v)) : '-');

  const bodyRowsHtml = rows
    .map((r) => {
      const bgStyle = r.isSusulan ? 'background:#fffbeb;' : '';
      return `
        <tr style="${bgStyle}page-break-inside:avoid;break-inside:avoid;">
          <td style="border:1px solid #475569;padding:2.5px 2px;text-align:center;vertical-align:middle;">${escHtml(r.no)}</td>
          <td style="border:1px solid #475569;padding:2.5px 2px;text-align:center;vertical-align:middle;">${escHtml(safeString(r.hari))}</td>
          <td style="border:1px solid #475569;padding:2.5px 2px;text-align:center;vertical-align:middle;white-space:nowrap;">${escHtml(safeString(r.tanggal))}</td>
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:right;vertical-align:middle;background:#faf5ff;">${escHtml(fmtTrx(r.oldGateTrx))}</td>
          <td style="border:1px solid #475569;padding:2.5px 4px;text-align:right;vertical-align:middle;background:#faf5ff;white-space:nowrap;">${escHtml(fmtNom(r.oldGateNominal))}</td>
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:right;vertical-align:middle;background:#eff6ff;">${escHtml(fmtTrx(r.gateTrx))}</td>
          <td style="border:1px solid #475569;padding:2.5px 4px;text-align:right;vertical-align:middle;background:#eff6ff;white-space:nowrap;">${escHtml(fmtNom(r.gateNominal))}</td>
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:right;vertical-align:middle;background:#eef2ff;">${escHtml(fmtTrx(r.tvmTrx))}</td>
          <td style="border:1px solid #475569;padding:2.5px 4px;text-align:right;vertical-align:middle;background:#eef2ff;white-space:nowrap;">${escHtml(fmtNom(r.tvmNominal))}</td>
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:right;vertical-align:middle;background:#ecfeff;">${escHtml(fmtTrx(r.onlineTrx))}</td>
          <td style="border:1px solid #475569;padding:2.5px 4px;text-align:right;vertical-align:middle;background:#ecfeff;white-space:nowrap;">${escHtml(fmtNom(r.onlineNominal))}</td>
          <td style="border:1px solid #475569;padding:2.5px 3px;text-align:right;vertical-align:middle;font-weight:700;background:#ecfdf5;">${escHtml(fmtTrx(r.totalTrx))}</td>
          <td style="border:1px solid #475569;padding:2.5px 4px;text-align:right;vertical-align:middle;font-weight:700;background:#ecfdf5;white-space:nowrap;">${escHtml(fmtNom(r.totalNominal))}</td>
          <td style="border:1px solid #475569;padding:2.5px 4px;text-align:left;vertical-align:middle;font-style:italic;color:#334155;word-wrap:break-word;overflow-wrap:break-word;">${escHtml(safeString(r.keterangan))}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div style="width:1010px;background:#ffffff;color:#0f172a;font-family:Arial,Helvetica,sans-serif;padding:2px 4px;box-sizing:border-box;">
      <div style="margin-bottom:8px;line-height:1.35;">
        <div style="font-size:12px;font-weight:800;letter-spacing:0.2px;">REKONSILIASI PENDAPATAN REKAP SEMUA CHANNEL</div>
        <div style="font-size:10px;font-weight:700;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
        <div style="font-size:10px;font-weight:700;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        <div style="font-size:10px;font-weight:700;margin-top:2px;">BULAN ${escHtml(monthName)} ${escHtml(year)}</div>
      </div>

      <table style="width:100%;table-layout:fixed;border-collapse:collapse;font-size:8px;line-height:1.25;color:#0f172a;">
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
          <tr style="font-weight:700;">
            <th style="border:1px solid #334155;border-bottom:none;padding:4px 2px 1px 2px;text-align:center;vertical-align:bottom;background:#e2e8f0;">No</th>
            <th colspan="2" style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#e2e8f0;">Transaksi</th>
            <th colspan="2" style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#f3e8ff;color:#581c87;">Old Gate (IWM)</th>
            <th colspan="2" style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#dbeafe;color:#1e3a8a;">New Gate (3A)</th>
            <th colspan="2" style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#e0e7ff;color:#312e81;">Vending TVM (3A)</th>
            <th colspan="2" style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#cffafe;color:#164e63;">Ticket Online (3A)</th>
            <th colspan="2" style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#d1fae5;color:#064e3b;">Total Semua Channel</th>
            <th style="border:1px solid #334155;border-bottom:none;padding:4px 4px 1px 4px;text-align:center;vertical-align:bottom;background:#e2e8f0;">Keterangan</th>
          </tr>
          <tr style="font-weight:700;">
            <th style="border:1px solid #334155;border-top:none;background:#e2e8f0;padding:1px 2px 3.5px 2px;">&nbsp;</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#f1f5f9;">Hari</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#f1f5f9;">Tanggal</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#faf5ff;">Trx</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#faf5ff;">Nominal (Rp)</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#eff6ff;">Trx</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#eff6ff;">Nominal (Rp)</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#eef2ff;">Trx</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#eef2ff;">Nominal (Rp)</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#ecfeff;">Trx</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#ecfeff;">Nominal (Rp)</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#d1fae5;">Trx</th>
            <th style="border:1px solid #334155;padding:3.5px 2px;text-align:center;vertical-align:middle;background:#d1fae5;">Nominal (Rp)</th>
            <th style="border:1px solid #334155;border-top:none;background:#e2e8f0;padding:1px 4px 3.5px 4px;">&nbsp;</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRowsHtml}
          <tr style="background:#d1fae5;font-weight:800;page-break-inside:avoid;break-inside:avoid;">
            <td colspan="3" style="border:1px solid #334155;padding:4px 3px;text-align:center;vertical-align:middle;">TOTAL</td>
            <td style="border:1px solid #334155;padding:4px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.oldGateTrx))}</td>
            <td style="border:1px solid #334155;padding:4px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(fmtNom(totals.oldGateNominal))}</td>
            <td style="border:1px solid #334155;padding:4px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.gateTrx))}</td>
            <td style="border:1px solid #334155;padding:4px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(fmtNom(totals.gateNominal))}</td>
            <td style="border:1px solid #334155;padding:4px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.tvmTrx))}</td>
            <td style="border:1px solid #334155;padding:4px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(fmtNom(totals.tvmNominal))}</td>
            <td style="border:1px solid #334155;padding:4px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.onlineTrx))}</td>
            <td style="border:1px solid #334155;padding:4px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(fmtNom(totals.onlineNominal))}</td>
            <td style="border:1px solid #334155;padding:4px 3px;text-align:right;vertical-align:middle;">${escHtml(fmtTrx(totals.totalTrx))}</td>
            <td style="border:1px solid #334155;padding:4px 4px;text-align:right;vertical-align:middle;white-space:nowrap;">${escHtml(formatRp(totals.grandTotalNominal || 0))}</td>
            <td style="border:1px solid #334155;padding:4px 4px;"></td>
          </tr>
        </tbody>
      </table>

      ${renderSignatureBlockHtml(signatureDateStr, signatures)}
    </div>
  `;

  await runHtmlToPdf({
    html,
    filename,
    orientation: 'landscape',
    captureWidthPx: 1010,
    marginMm: 7
  });
};
