/**
 * Exporter PDF Siap Cetak untuk seluruh Laporan Rekonsiliasi:
 *  1. Rekonsiliasi Per Channel / Jenis (Old Gate, New Gate, TVM, Ticket Online, E-Car, Foto Satwa, dll.) — A4 Portrait
 *  2. Rekonsiliasi Rekap Semua Channel — A4 Landscape
 *
 * Menggunakan pola stage in-flow di (0, 0) + veil overlay pada html2pdf.js agar hasil PDF
 * selalu tajam, proporsional, dan tidak pernah menghasilkan halaman putih kosong.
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
  <div style="margin-top:16px;display:flex;justify-content:flex-end;page-break-inside:avoid;break-inside:avoid;">
    <div style="width:255px;text-align:center;font-size:10px;line-height:1.4;color:#0f172a;">
      <div>Jakarta, ${escHtml(formatTanggalTtd(signatureDateStr))}</div>
      <div style="font-weight:700;margin-top:4px;">${escHtml(safeString(signatures.leftRole || 'Kepala Seksi Pelayanan dan Informasi'))}</div>
      <div style="height:56px;"></div>
      <div style="font-weight:700;text-decoration:underline;">${escHtml(safeString(signatures.leftName || ''))}</div>
      <div>NIP. ${escHtml(safeString(signatures.leftNip || ''))}</div>
    </div>
  </div>
`;

const runHtmlToPdf = async ({ html, filename, orientation = 'portrait', captureWidthPx = 720, marginMm = 8 }) => {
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

  const bodyRowsHtml = rows
    .map((r) => {
      const isSus = Boolean(r.isSusulan || r.uraian === 'Susulan');
      const bgStyle = isSus ? 'background:#fffbeb;' : '';
      const pelimpahanText = r.nominal > 0 || r.uraian === 'Susulan' ? safeString(r.pelimpahan) : '';
      return `
        <tr style="${bgStyle}page-break-inside:avoid;break-inside:avoid;">
          <td style="border:1px solid #64748b;padding:3px 4px;text-align:center;">${escHtml(r.no)}</td>
          <td style="border:1px solid #64748b;padding:3px 4px;text-align:center;">${escHtml(safeString(r.hari))}</td>
          <td style="border:1px solid #64748b;padding:3px 4px;text-align:center;white-space:nowrap;">${escHtml(safeString(r.tanggal))}</td>
          <td style="border:1px solid #64748b;padding:3px 5px;text-align:center;">${escHtml(safeString(r.uraian))}</td>
          ${
            isChannelTarget
              ? `<td style="border:1px solid #64748b;padding:3px 5px;text-align:right;font-weight:700;color:#312e81;background:#eef2ff;">${
                  r.trxQty > 0 ? escHtml(r.trxQty.toLocaleString('id-ID')) : '-'
                }</td>`
              : ''
          }
          <td style="border:1px solid #64748b;padding:3px 5px;text-align:right;font-weight:600;white-space:nowrap;">${
            r.nominal > 0 ? escHtml(formatRp(r.nominal)) : ''
          }</td>
          <td style="border:1px solid #64748b;padding:3px 4px;text-align:center;white-space:nowrap;">${escHtml(pelimpahanText)}</td>
          <td style="border:1px solid #64748b;padding:3px 5px;text-align:left;font-style:italic;color:#334155;">${escHtml(safeString(r.keterangan))}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div style="width:720px;background:#ffffff;color:#0f172a;font-family:Arial,Helvetica,sans-serif;padding:4px 2px;box-sizing:border-box;">
      <div style="margin-bottom:10px;line-height:1.35;">
        <div style="font-size:12.5px;font-weight:800;letter-spacing:0.2px;">REKONSILIASI PENDAPATAN ${escHtml(titleCat)}</div>
        <div style="font-size:10.5px;font-weight:700;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
        <div style="font-size:10.5px;font-weight:700;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        <div style="font-size:10.5px;font-weight:700;margin-top:2px;">BULAN ${escHtml(monthName)} ${escHtml(year)}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:9px;color:#0f172a;">
        <thead>
          <tr style="background:#e2e8f0;font-weight:700;">
            <th rowspan="2" style="border:1px solid #475569;padding:4px 3px;text-align:center;width:28px;">No</th>
            <th colspan="2" style="border:1px solid #475569;padding:4px 4px;text-align:center;">Transaksi</th>
            <th rowspan="2" style="border:1px solid #475569;padding:4px 4px;text-align:center;width:62px;">Uraian</th>
            <th colspan="${isChannelTarget ? 3 : 2}" style="border:1px solid #475569;padding:4px 4px;text-align:center;">Pelimpahan</th>
            <th rowspan="2" style="border:1px solid #475569;padding:4px 5px;text-align:center;min-width:130px;">Keterangan</th>
          </tr>
          <tr style="background:#f1f5f9;font-weight:700;">
            <th style="border:1px solid #475569;padding:4px 4px;text-align:center;width:54px;">Hari</th>
            <th style="border:1px solid #475569;padding:4px 4px;text-align:center;width:68px;">Tanggal</th>
            ${
              isChannelTarget
                ? '<th style="border:1px solid #475569;padding:4px 4px;text-align:right;background:#e0e7ff;color:#1e1b4b;width:82px;">Jumlah Transaksi (Trx)</th>'
                : ''
            }
            <th style="border:1px solid #475569;padding:4px 5px;text-align:right;width:88px;">Nominal ( RP )</th>
            <th style="border:1px solid #475569;padding:4px 4px;text-align:center;width:68px;">Tanggal</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRowsHtml}
          <tr style="background:#e0e7ff;font-weight:800;page-break-inside:avoid;break-inside:avoid;">
            <td colspan="4" style="border:1px solid #475569;padding:5px 6px;text-align:right;color:#1e1b4b;">TOTAL</td>
            ${
              isChannelTarget
                ? `<td style="border:1px solid #475569;padding:5px 5px;text-align:right;color:#1e1b4b;background:#c7d2fe;">${
                    grandTotalTrx > 0 ? `${escHtml(grandTotalTrx.toLocaleString('id-ID'))} Trx` : '-'
                  }</td>`
                : ''
            }
            <td style="border:1px solid #475569;padding:5px 5px;text-align:right;color:#1e1b4b;white-space:nowrap;">${escHtml(formatRp(grandTotal))}</td>
            <td colspan="2" style="border:1px solid #475569;padding:5px 5px;"></td>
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
    captureWidthPx: 720,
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
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:center;">${escHtml(r.no)}</td>
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:center;">${escHtml(safeString(r.hari))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:center;white-space:nowrap;">${escHtml(safeString(r.tanggal))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:right;background:#faf5ff;">${escHtml(fmtTrx(r.oldGateTrx))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 4px;text-align:right;background:#faf5ff;white-space:nowrap;">${escHtml(fmtNom(r.oldGateNominal))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:right;background:#eff6ff;">${escHtml(fmtTrx(r.gateTrx))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 4px;text-align:right;background:#eff6ff;white-space:nowrap;">${escHtml(fmtNom(r.gateNominal))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:right;background:#eef2ff;">${escHtml(fmtTrx(r.tvmTrx))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 4px;text-align:right;background:#eef2ff;white-space:nowrap;">${escHtml(fmtNom(r.tvmNominal))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:right;background:#ecfeff;">${escHtml(fmtTrx(r.onlineTrx))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 4px;text-align:right;background:#ecfeff;white-space:nowrap;">${escHtml(fmtNom(r.onlineNominal))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:right;font-weight:700;background:#ecfdf5;">${escHtml(fmtTrx(r.totalTrx))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 4px;text-align:right;font-weight:700;background:#ecfdf5;white-space:nowrap;">${escHtml(fmtNom(r.totalNominal))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 3px;text-align:center;white-space:nowrap;">${escHtml(safeString(r.pelimpahan))}</td>
          <td style="border:1px solid #64748b;padding:2.5px 4px;text-align:left;font-style:italic;color:#334155;">${escHtml(safeString(r.keterangan))}</td>
        </tr>
      `;
    })
    .join('');

  const html = `
    <div style="width:1040px;background:#ffffff;color:#0f172a;font-family:Arial,Helvetica,sans-serif;padding:4px 2px;box-sizing:border-box;">
      <div style="margin-bottom:8px;line-height:1.35;">
        <div style="font-size:12.5px;font-weight:800;letter-spacing:0.2px;">REKONSILIASI PENDAPATAN REKAP SEMUA CHANNEL</div>
        <div style="font-size:10px;font-weight:700;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
        <div style="font-size:10px;font-weight:700;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        <div style="font-size:10px;font-weight:700;margin-top:2px;">BULAN ${escHtml(monthName)} ${escHtml(year)}</div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:8px;color:#0f172a;">
        <thead>
          <tr style="font-weight:700;">
            <th rowspan="2" style="border:1px solid #475569;padding:3px 2px;text-align:center;background:#e2e8f0;width:22px;">No</th>
            <th colspan="2" style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#e2e8f0;">Transaksi</th>
            <th colspan="2" style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#f3e8ff;color:#581c87;">Old Gate (IWM)</th>
            <th colspan="2" style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#dbeafe;color:#1e3a8a;">New Gate (3A)</th>
            <th colspan="2" style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#e0e7ff;color:#312e81;">Vending TVM (3A)</th>
            <th colspan="2" style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#cffafe;color:#164e63;">Ticket Online (3A)</th>
            <th colspan="2" style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#d1fae5;color:#064e3b;">Total Semua Channel</th>
            <th rowspan="2" style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#e2e8f0;width:58px;">Tgl Pelimpahan</th>
            <th rowspan="2" style="border:1px solid #475569;padding:3px 4px;text-align:center;background:#e2e8f0;min-width:95px;">Keterangan</th>
          </tr>
          <tr style="font-weight:700;">
            <th style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#f1f5f9;">Hari</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:center;background:#f1f5f9;">Tanggal</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#faf5ff;">Trx</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#faf5ff;">Nominal (Rp)</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#eff6ff;">Trx</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#eff6ff;">Nominal (Rp)</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#eef2ff;">Trx</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#eef2ff;">Nominal (Rp)</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#ecfeff;">Trx</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#ecfeff;">Nominal (Rp)</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#d1fae5;">Trx</th>
            <th style="border:1px solid #475569;padding:3px 3px;text-align:right;background:#d1fae5;">Nominal (Rp)</th>
          </tr>
        </thead>
        <tbody>
          ${bodyRowsHtml}
          <tr style="background:#d1fae5;font-weight:800;page-break-inside:avoid;break-inside:avoid;">
            <td colspan="3" style="border:1px solid #475569;padding:4px 4px;text-align:center;">TOTAL</td>
            <td style="border:1px solid #475569;padding:4px 3px;text-align:right;">${escHtml(fmtTrx(totals.oldGateTrx))}</td>
            <td style="border:1px solid #475569;padding:4px 4px;text-align:right;white-space:nowrap;">${escHtml(fmtNom(totals.oldGateNominal))}</td>
            <td style="border:1px solid #475569;padding:4px 3px;text-align:right;">${escHtml(fmtTrx(totals.gateTrx))}</td>
            <td style="border:1px solid #475569;padding:4px 4px;text-align:right;white-space:nowrap;">${escHtml(fmtNom(totals.gateNominal))}</td>
            <td style="border:1px solid #475569;padding:4px 3px;text-align:right;">${escHtml(fmtTrx(totals.tvmTrx))}</td>
            <td style="border:1px solid #475569;padding:4px 4px;text-align:right;white-space:nowrap;">${escHtml(fmtNom(totals.tvmNominal))}</td>
            <td style="border:1px solid #475569;padding:4px 3px;text-align:right;">${escHtml(fmtTrx(totals.onlineTrx))}</td>
            <td style="border:1px solid #475569;padding:4px 4px;text-align:right;white-space:nowrap;">${escHtml(fmtNom(totals.onlineNominal))}</td>
            <td style="border:1px solid #475569;padding:4px 3px;text-align:right;">${escHtml(fmtTrx(totals.totalTrx))}</td>
            <td style="border:1px solid #475569;padding:4px 4px;text-align:right;white-space:nowrap;">${escHtml(formatRp(totals.grandTotalNominal || 0))}</td>
            <td colspan="2" style="border:1px solid #475569;padding:4px 4px;"></td>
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
    captureWidthPx: 1040,
    marginMm: 7
  });
};
