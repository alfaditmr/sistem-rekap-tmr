/**
 * realisasiExcelExporter.js
 * Mengekspor Laporan Realisasi Pendapatan & Pengunjung TMR ke dalam 1 file Excel (.xls)
 * berbasis SpreadsheetML XML dengan 3 Sheet asli sekaligus:
 *   1. Sheet 1: TH 2026 (Rekap Bulanan Pengunjung, Kendaraan, & Pendapatan Jan–Des)
 *   2. Sheet 2: Desember 26 (Realisasi vs Rencana + Breakdown Bulanan Jan–Des)
 *   3. Sheet 3: 1 jan s.d 7 des (Ringkasan Eksekutif APBD vs Realisasi per Kode Rekening)
 */

import { formatTanggalTtd, getLocalYMD, safeString } from './formatters';
import { REALISASI_MONTH_SHORT } from '../data/realisasiBaseline2026';

const escXml = (val = '') =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const sanitizeSheetName = (name = 'Sheet') =>
  String(name || 'Sheet')
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .substring(0, 31) || 'Sheet';

const sCell = (val, style = 'Text', mergeAcross = 0, mergeDown = 0, index = null) => {
  const attrs = [];
  if (index) attrs.push(`ss:Index="${index}"`);
  if (style) attrs.push(`ss:StyleID="${style}"`);
  if (mergeAcross > 0) attrs.push(`ss:MergeAcross="${mergeAcross}"`);
  if (mergeDown > 0) attrs.push(`ss:MergeDown="${mergeDown}"`);
  return `<Cell${attrs.length ? ' ' + attrs.join(' ') : ''}><Data ss:Type="String">${escXml(val)}</Data></Cell>`;
};

const nCell = (val, style = 'Num', mergeAcross = 0, mergeDown = 0, index = null) => {
  const num = Number(val) || 0;
  const attrs = [];
  if (index) attrs.push(`ss:Index="${index}"`);
  if (style) attrs.push(`ss:StyleID="${style}"`);
  if (mergeAcross > 0) attrs.push(`ss:MergeAcross="${mergeAcross}"`);
  if (mergeDown > 0) attrs.push(`ss:MergeDown="${mergeDown}"`);
  return `<Cell${attrs.length ? ' ' + attrs.join(' ') : ''}><Data ss:Type="Number">${num}</Data></Cell>`;
};

const buildStylesXml = () => `
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal">
      <Alignment ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="10" ss:Color="#000000"/>
    </Style>
    <Style ss:ID="Title">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="12" ss:Bold="1" ss:Color="#000000"/>
    </Style>
    <Style ss:ID="SubTitle">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="11" ss:Bold="1" ss:Color="#000000"/>
    </Style>
    <Style ss:ID="Hdr">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1" ss:Color="#000000"/>
      <Interior ss:Color="#DCE6F1" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="HdrYellow">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1" ss:Color="#000000"/>
      <Interior ss:Color="#FFF2CC" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="Text">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9"/>
    </Style>
    <Style ss:ID="TextCenter">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9"/>
    </Style>
    <Style ss:ID="TextBold">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#F3F4F6" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="TextBoldCenter">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#F3F4F6" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="GroupHdr">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#E8F0FE" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="GroupHdrCenter">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#E8F0FE" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="GroupNum">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#E8F0FE" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="GroupPct">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#E8F0FE" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="0.00"/>
    </Style>
    <Style ss:ID="SubHdr">
      <Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1" ss:Italic="1"/>
      <Interior ss:Color="#FAFAFA" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="Num">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="NumBold">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#F3F4F6" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="Pct">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9"/>
      <NumberFormat ss:Format="0.00"/>
    </Style>
    <Style ss:ID="PctBold">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#F3F4F6" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="0.00"/>
    </Style>
    <Style ss:ID="TotalText">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#D9EAD3" ss:Pattern="Solid"/>
    </Style>
    <Style ss:ID="TotalNum">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#D9EAD3" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="#,##0"/>
    </Style>
    <Style ss:ID="TotalPct">
      <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
      <Borders>
        <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2"/>
        <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1"/>
        <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2"/>
      </Borders>
      <Font ss:FontName="Arial" ss:Size="9" ss:Bold="1"/>
      <Interior ss:Color="#D9EAD3" ss:Pattern="Solid"/>
      <NumberFormat ss:Format="0.00"/>
    </Style>
    <Style ss:ID="Sign">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="10"/>
    </Style>
    <Style ss:ID="SignBold">
      <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
      <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Underline="Single"/>
    </Style>
  </Styles>
`;

const buildSheet1Xml = (reportData, sig) => {
  const { meta, sheet1 } = reportData;
  const t = sheet1.totals;
  const rowsXml = [];

  rowsXml.push(`<Row ss:Height="20">${sCell(`DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${meta.periodRangeText}`, 'Title', 17)}</Row>`);
  rowsXml.push(`<Row ss:Height="18">${sCell('UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN', 'SubTitle', 17)}</Row>`);
  rowsXml.push(`<Row ss:Height="18">${sCell('DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA', 'SubTitle', 17)}</Row>`);
  rowsXml.push(`<Row ss:Height="10"></Row>`);

  // Header baris 1
  rowsXml.push(
    `<Row ss:Height="24">` +
      sCell('NO.', 'Hdr', 0, 1) +
      sCell('BULAN', 'Hdr', 0, 1) +
      sCell('DEWASA', 'Hdr', 0, 1) +
      sCell('ANAK', 'Hdr', 0, 1) +
      sCell('ROMBONGAN', 'Hdr', 1, 0) +
      sCell('JUMLAH PENGUNJUNG', 'Hdr', 0, 1) +
      sCell('KENDARAAN', 'Hdr', 4, 0) +
      sCell('JUMLAH KENDARAAN', 'Hdr', 0, 1) +
      sCell('PENDAPATAN RETRIBUSI (Rp.)', 'HdrYellow', 0, 1) +
      sCell('KERJA SAMA PIHAK KETIGA', 'HdrYellow', 0, 1) +
      sCell('JASA GIRO', 'HdrYellow', 0, 1) +
      sCell('PENGEMBANGAN USAHA', 'HdrYellow', 0, 1) +
      sCell('TOTAL PENDAPATAN (Rp.)', 'HdrYellow', 0, 1) +
    `</Row>`
  );

  // Header baris 2 (sub-kolom E,F dan H..L)
  rowsXml.push(
    `<Row ss:Height="20">` +
      sCell('DEWASA', 'Hdr', 0, 0, 5) +
      sCell('ANAK', 'Hdr', 0, 0, 6) +
      sCell('GOL I', 'Hdr', 0, 0, 8) +
      sCell('GOL II', 'Hdr', 0, 0, 9) +
      sCell('GOL III', 'Hdr', 0, 0, 10) +
      sCell('MOTOR', 'Hdr', 0, 0, 11) +
      sCell('SEPEDA', 'Hdr', 0, 0, 12) +
    `</Row>`
  );

  // 12 Bulan
  sheet1.rows.forEach((r) => {
    rowsXml.push(
      `<Row ss:Height="18">` +
        nCell(r.no, 'TextCenter') +
        sCell(r.bulan, 'Text') +
        nCell(r.dewasa, 'Num') +
        nCell(r.anak, 'Num') +
        nCell(r.rombDewasa, 'Num') +
        nCell(r.rombAnak, 'Num') +
        nCell(r.jmlPengunjung, 'NumBold') +
        nCell(r.gol1, 'Num') +
        nCell(r.gol2, 'Num') +
        nCell(r.gol3, 'Num') +
        nCell(r.motor, 'Num') +
        nCell(r.sepeda, 'Num') +
        nCell(r.jmlKendaraan, 'NumBold') +
        nCell(r.pendapatanRetribusi, 'Num') +
        nCell(r.kerjasama, 'Num') +
        nCell(r.jasaGiro, 'Num') +
        nCell(r.pengembanganUsaha, 'Num') +
        nCell(r.totalPendapatan, 'NumBold') +
      `</Row>`
    );
  });

  // Baris JUMLAH
  rowsXml.push(
    `<Row ss:Height="22">` +
      sCell('J U M L A H', 'TotalText', 1) +
      nCell(t.dewasa, 'TotalNum') +
      nCell(t.anak, 'TotalNum') +
      nCell(t.rombDewasa, 'TotalNum') +
      nCell(t.rombAnak, 'TotalNum') +
      nCell(t.jmlPengunjung, 'TotalNum') +
      nCell(t.gol1, 'TotalNum') +
      nCell(t.gol2, 'TotalNum') +
      nCell(t.gol3, 'TotalNum') +
      nCell(t.motor, 'TotalNum') +
      nCell(t.sepeda, 'TotalNum') +
      nCell(t.jmlKendaraan, 'TotalNum') +
      nCell(t.pendapatanRetribusi, 'TotalNum') +
      nCell(t.kerjasama, 'TotalNum') +
      nCell(t.jasaGiro, 'TotalNum') +
      nCell(t.pengembanganUsaha, 'TotalNum') +
      nCell(t.totalPendapatan, 'TotalNum') +
    `</Row>`
  );

  // Blok TTD
  rowsXml.push(`<Row ss:Height="16"></Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(`${sig.location}, ${sig.dateText}`, 'Sign', 3, 0, 15)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(sig.role, 'Sign', 3, 0, 15)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell('Unit Pengelola Taman Margasatwa Ragunan', 'Sign', 3, 0, 15)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell('Dinas Pertamanan dan Hutan Kota', 'Sign', 3, 0, 15)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell('Provinsi DKI Jakarta,', 'Sign', 3, 0, 15)}</Row>`);
  rowsXml.push(`<Row ss:Height="44"></Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(sig.name, 'SignBold', 3, 0, 15)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(`NIP ${sig.nip}`, 'Sign', 3, 0, 15)}</Row>`);

  const widths = [32, 90, 66, 66, 62, 62, 76, 52, 52, 66, 66, 56, 76, 108, 102, 86, 98, 114];
  const colsXml = widths.map((w) => `<Column ss:Width="${w}"/>`).join('');

  return `<Worksheet ss:Name="${escXml(sanitizeSheetName(meta.sheet1Name))}"><Table>${colsXml}${rowsXml.join('')}</Table></Worksheet>`;
};

const buildSheet2Xml = (reportData, sig) => {
  const { meta, sheet2 } = reportData;
  const rowsXml = [];
  // Kolom:
  // 1:Kode Rek | 2:No | 3:SubKode | 4:Uraian | 5:Rencana Rp | 6:Rencana Vol | 7:Realisasi Rp | 8:Realisasi Vol | 9:Selisih Rp | 10:Selisih Vol | 11:% | 12:Tarif | 13..36: Jan..Des (Rp, Vol)
  const totalCols = 12 + 24;

  rowsXml.push(`<Row ss:Height="20">${sCell(`DATA REALISASI PENDAPATAN DARI ${meta.periodRangeSheet2}`, 'Title', 11)}</Row>`);
  rowsXml.push(`<Row ss:Height="18">${sCell('UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA', 'SubTitle', 11)}</Row>`);
  rowsXml.push(`<Row ss:Height="18">${sCell('DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA', 'SubTitle', 11)}</Row>`);
  rowsXml.push(`<Row ss:Height="10"></Row>`);

  // Header baris 1
  let h1 =
    sCell('KODE REKENING', 'Hdr', 0, 1) +
    sCell('NO', 'Hdr', 0, 1) +
    sCell('KODE', 'Hdr', 0, 1) +
    sCell('URAIAN', 'Hdr', 0, 1) +
    sCell('RENCANA', 'Hdr', 1, 0) +
    sCell('REALISASI', 'HdrYellow', 1, 0) +
    sCell('KURANG / LEBIH', 'Hdr', 1, 0) +
    sCell('%', 'HdrYellow', 0, 1) +
    sCell('TARIF', 'Hdr', 0, 1);

  REALISASI_MONTH_SHORT.forEach((mLabel) => {
    h1 += sCell(`${mLabel} ${String(meta.year).slice(-2)}`, 'Hdr', 1, 0);
  });
  rowsXml.push(`<Row ss:Height="22">${h1}</Row>`);

  // Header baris 2
  let h2 =
    sCell('( Rp. )', 'Hdr', 0, 0, 5) +
    sCell('Volume', 'Hdr', 0, 0, 6) +
    sCell('( Rp. )', 'HdrYellow', 0, 0, 7) +
    sCell('Volume', 'HdrYellow', 0, 0, 8) +
    sCell('( Rp. )', 'Hdr', 0, 0, 9) +
    sCell('Volume', 'Hdr', 0, 0, 10);

  for (let m = 0; m < 12; m++) {
    const colStart = 13 + m * 2;
    h2 += sCell('( Rp. )', 'Hdr', 0, 0, colStart) + sCell('Vol', 'Hdr', 0, 0, colStart + 1);
  }
  rowsXml.push(`<Row ss:Height="18">${h2}</Row>`);

  const appendMonthlyCells = (monthlyRp, monthlyVol, numStyle = 'Num', showVol = true) => {
    let out = '';
    for (let m = 0; m < 12; m++) {
      out += nCell(monthlyRp[m] || 0, numStyle);
      out += showVol ? nCell(monthlyVol[m] || 0, numStyle) : sCell('', 'TextCenter');
    }
    return out;
  };

  // Row A: Pendapatan Retribusi Jasa Usaha
  const rt = sheet2.retribusiTotal;
  rowsXml.push(
    `<Row ss:Height="20">` +
      sCell('4.1.02.02', 'GroupHdr') +
      sCell('A', 'GroupHdrCenter') +
      sCell('', 'GroupHdr') +
      sCell('Pendapatan Retribusi Jasa Usaha', 'GroupHdr') +
      nCell(rt.rencanaRp, 'GroupNum') +
      nCell(rt.rencanaVol, 'GroupNum') +
      nCell(rt.realisasiRp, 'GroupNum') +
      nCell(rt.realisasiVol, 'GroupNum') +
      nCell(rt.selisihRp, 'GroupNum') +
      nCell(rt.selisihVol, 'GroupNum') +
      nCell(rt.persen, 'GroupPct') +
      sCell('', 'GroupHdr') +
      appendMonthlyCells(rt.monthlyRp, rt.monthlyVol, 'GroupNum', true) +
    `</Row>`
  );

  // 4 Sub-groups Retribusi
  sheet2.retribusiGroups.forEach((grp) => {
    rowsXml.push(
      `<Row ss:Height="22">` +
        sCell(grp.kode, 'TextBold') +
        sCell(grp.no, 'TextBoldCenter') +
        sCell('', 'TextBold') +
        sCell(grp.name, 'TextBold') +
        nCell(grp.rencanaRp, 'NumBold') +
        nCell(grp.rencanaVol, 'NumBold') +
        nCell(grp.realisasiRp, 'NumBold') +
        nCell(grp.realisasiVol, 'NumBold') +
        nCell(grp.selisihRp, 'NumBold') +
        nCell(grp.selisihVol, 'NumBold') +
        nCell(grp.persen, 'PctBold') +
        sCell('', 'TextBold') +
        appendMonthlyCells(grp.monthlyRp, grp.monthlyVol, 'NumBold', true) +
      `</Row>`
    );

    grp.items.forEach((it) => {
      if (it.sectionLabel) {
        rowsXml.push(`<Row ss:Height="17">${sCell('', 'SubHdr')}${sCell('', 'SubHdr')}${sCell('', 'SubHdr')}${sCell(it.sectionLabel, 'SubHdr', totalCols - 4)}</Row>`);
      }
      if (it.subGroupLabel) {
        rowsXml.push(`<Row ss:Height="17">${sCell('', 'SubHdr')}${sCell('', 'SubHdr')}${sCell('', 'SubHdr')}${sCell(it.subGroupLabel, 'SubHdr', totalCols - 4)}</Row>`);
      }

      rowsXml.push(
        `<Row ss:Height="18">` +
          sCell('', 'Text') +
          sCell(it.no || '', 'TextCenter') +
          sCell(it.subKode || '', 'TextCenter') +
          sCell(it.name, 'Text') +
          nCell(it.rencanaRp, 'Num') +
          nCell(it.rencanaVol, 'Num') +
          nCell(it.realisasiRp, 'Num') +
          nCell(it.realisasiVol, 'Num') +
          nCell(it.selisihRp, 'Num') +
          nCell(it.selisihVol, 'Num') +
          nCell(it.persen, 'Pct') +
          nCell(it.tarif, 'Num') +
          appendMonthlyCells(it.monthlyRp, it.monthlyVol, 'Num', true) +
        `</Row>`
      );
    });
  });

  // Rows B, C, D: BLUD Lain-Lain
  sheet2.bludGroups.forEach((bg) => {
    rowsXml.push(
      `<Row ss:Height="20">` +
        sCell(bg.kode, 'GroupHdr') +
        sCell(bg.letter, 'GroupHdrCenter') +
        sCell('', 'GroupHdr') +
        sCell(bg.name, 'GroupHdr') +
        nCell(bg.rencanaRp, 'GroupNum') +
        sCell('', 'GroupHdr') +
        nCell(bg.realisasiRp, 'GroupNum') +
        sCell('', 'GroupHdr') +
        nCell(bg.selisihRp, 'GroupNum') +
        sCell('', 'GroupHdr') +
        nCell(bg.persen, 'GroupPct') +
        sCell('', 'GroupHdr') +
        appendMonthlyCells(bg.monthlyRp, bg.monthlyVol, 'GroupNum', false) +
      `</Row>`
    );
  });

  // Grand Total BLUD
  const gt = sheet2.grandTotal;
  rowsXml.push(
    `<Row ss:Height="24">` +
      sCell('JUMLAH PENDAPATAN BLUD', 'TotalText', 3) +
      nCell(gt.rencanaRp, 'TotalNum') +
      sCell('', 'TotalText') +
      nCell(gt.realisasiRp, 'TotalNum') +
      sCell('', 'TotalText') +
      nCell(gt.selisihRp, 'TotalNum') +
      sCell('', 'TotalText') +
      nCell(gt.persen, 'TotalPct') +
      sCell('', 'TotalText') +
      appendMonthlyCells(gt.monthlyRp, gt.monthlyVol, 'TotalNum', true) +
    `</Row>`
  );

  // Blok TTD
  rowsXml.push(`<Row ss:Height="16"></Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(`${sig.location}, ${sig.dateText}`, 'Sign', 3, 0, 9)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(sig.role, 'Sign', 3, 0, 9)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell('Unit Pengelola Taman Margasatwa Ragunan', 'Sign', 3, 0, 9)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell('Dinas Pertamanan dan Hutan Kota', 'Sign', 3, 0, 9)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell('Provinsi DKI Jakarta,', 'Sign', 3, 0, 9)}</Row>`);
  rowsXml.push(`<Row ss:Height="44"></Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(sig.name, 'SignBold', 3, 0, 9)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(`NIP. ${sig.nip}`, 'Sign', 3, 0, 9)}</Row>`);

  const baseWidths = [115, 28, 56, 250, 98, 68, 98, 68, 98, 68, 52, 68];
  const monthWidths = Array.from({ length: 12 }, () => [92, 56]).flat();
  const colsXml = [...baseWidths, ...monthWidths].map((w) => `<Column ss:Width="${w}"/>`).join('');

  return `<Worksheet ss:Name="${escXml(sanitizeSheetName(meta.sheet2Name))}"><Table>${colsXml}${rowsXml.join('')}</Table></Worksheet>`;
};

const buildSheet3Xml = (reportData, sig) => {
  const { meta, sheet3 } = reportData;
  const rowsXml = [];

  rowsXml.push(`<Row ss:Height="20">${sCell('DATA REALISASI PENDAPATAN', 'Title', 5)}</Row>`);
  rowsXml.push(`<Row ss:Height="18">${sCell('UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN', 'SubTitle', 5)}</Row>`);
  rowsXml.push(`<Row ss:Height="18">${sCell('DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA', 'SubTitle', 5)}</Row>`);
  rowsXml.push(`<Row ss:Height="18">${sCell(meta.periodRangeSheet2, 'SubTitle', 5)}</Row>`);
  rowsXml.push(`<Row ss:Height="10"></Row>`);

  rowsXml.push(
    `<Row ss:Height="24">` +
      sCell('NO', 'Hdr') +
      sCell('KODE REKENING', 'Hdr') +
      sCell('JENIS RETRIBUSI', 'Hdr') +
      sCell(`APBD ${meta.year}`, 'Hdr') +
      sCell('REALISASI', 'HdrYellow') +
      sCell('%', 'HdrYellow') +
    `</Row>`
  );

  // Section A
  const rs = sheet3.retribusiSummary;
  rowsXml.push(
    `<Row ss:Height="20">` +
      sCell(rs.no, 'GroupHdrCenter') +
      sCell(rs.kode, 'GroupHdr') +
      sCell(rs.name, 'GroupHdr') +
      nCell(rs.apbd, 'GroupNum') +
      nCell(rs.realisasi, 'GroupNum') +
      nCell(rs.persen, 'GroupPct') +
    `</Row>`
  );

  sheet3.retribusiRows.forEach((r) => {
    rowsXml.push(
      `<Row ss:Height="22">` +
        sCell(r.no, 'TextCenter') +
        sCell(r.kode, 'Text') +
        sCell(r.name, 'Text') +
        nCell(r.apbd, 'Num') +
        nCell(r.realisasi, 'Num') +
        nCell(r.persen, 'Pct') +
      `</Row>`
    );
  });

  // Section B
  const bs = sheet3.bludSummary;
  rowsXml.push(
    `<Row ss:Height="20">` +
      sCell(bs.no, 'GroupHdrCenter') +
      sCell(bs.kode, 'GroupHdr') +
      sCell(bs.name, 'GroupHdr') +
      nCell(bs.apbd, 'GroupNum') +
      nCell(bs.realisasi, 'GroupNum') +
      nCell(bs.persen, 'GroupPct') +
    `</Row>`
  );

  sheet3.bludRows.forEach((r) => {
    rowsXml.push(
      `<Row ss:Height="20">` +
        sCell(r.no, 'TextCenter') +
        sCell(r.kode, 'Text') +
        sCell(r.name, 'Text') +
        nCell(r.apbd, 'Num') +
        nCell(r.realisasi, 'Num') +
        nCell(r.persen, 'Pct') +
      `</Row>`
    );
  });

  // TOTAL
  const tot = sheet3.total;
  rowsXml.push(
    `<Row ss:Height="24">` +
      sCell('TOTAL', 'TotalText', 2) +
      nCell(tot.apbd, 'TotalNum') +
      nCell(tot.realisasi, 'TotalNum') +
      nCell(tot.persen, 'TotalPct') +
    `</Row>`
  );

  // TTD
  rowsXml.push(`<Row ss:Height="16"></Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(`${sig.location}, ${sig.dateText}`, 'Sign', 2, 0, 4)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(sig.role, 'Sign', 2, 0, 4)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell('Unit Pengelola Taman Margasatwa Ragunan', 'Sign', 2, 0, 4)}</Row>`);
  rowsXml.push(`<Row ss:Height="44"></Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(sig.name, 'SignBold', 2, 0, 4)}</Row>`);
  rowsXml.push(`<Row ss:Height="16">${sCell(`NIP. ${sig.nip}`, 'Sign', 2, 0, 4)}</Row>`);

  const widths = [36, 130, 320, 120, 120, 64];
  const colsXml = widths.map((w) => `<Column ss:Width="${w}"/>`).join('');

  return `<Worksheet ss:Name="${escXml(sanitizeSheetName(meta.sheet3Name))}"><Table>${colsXml}${rowsXml.join('')}</Table></Worksheet>`;
};

/**
 * Membangun string XML workbook SpreadsheetML 3 sheet (juga dapat dipakai untuk pengujian unit).
 */
export const buildRealisasiWorkbookXml = (reportData, signatures = {}) => {
  const sig = {
    location: safeString(signatures?.location || 'Jakarta'),
    dateText: formatTanggalTtd(getLocalYMD()),
    role: safeString(signatures?.leftRole || 'Kepala Seksi Pelayanan dan Informasi'),
    name: safeString(signatures?.leftName || 'Afriana Pulungan, S.Si., M.AP.'),
    nip: safeString(signatures?.leftNip || '197304212007012021')
  };

  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<?mso-application progid="Excel.Sheet"?>\n` +
    `<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n` +
    ` xmlns:o="urn:schemas-microsoft-com:office:office"\n` +
    ` xmlns:x="urn:schemas-microsoft-com:office:excel"\n` +
    ` xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n` +
    buildStylesXml() +
    buildSheet1Xml(reportData, sig) +
    buildSheet2Xml(reportData, sig) +
    buildSheet3Xml(reportData, sig) +
    `\n</Workbook>`
  );
};

/**
 * Mengunduh 1 file Excel (.xls) multi-sheet berisi ke-3 sheet Realisasi Pendapatan.
 */
export const exportRealisasiMultiSheetExcel = (reportData, signatures = {}) => {
  if (!reportData) return;
  const xml = buildRealisasiWorkbookXml(reportData, signatures);
  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const fileTitle = `REALISASI ${reportData.meta?.periodRangeText || reportData.meta?.year || '2026'}.xls`;
  link.setAttribute('href', url);
  link.setAttribute('download', fileTitle);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
