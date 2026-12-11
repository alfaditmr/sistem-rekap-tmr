/**
 * xlsxZipBuilder.js
 * Generator file Excel modern (.xlsx / Office Open XML) murni tanpa dependensi eksternal.
 * Menghasilkan arsip ZIP valid sesuai spesifikasi OOXML yang langsung terbuka mulus di
 * Microsoft Excel, Google Sheets, dan LibreOffice Calc lengkap dengan:
 *  - Styling penuh (warna header, border tipis, font Arial, bold/italic, alignment)
 *  - Format angka (#,##0), desimal (#,##0.##), dan persentase (0.00"%")
 *  - Merge cells & lebar kolom (col widths)
 *  - Pengaturan cetak kertas A4 Portrait / Landscape fit-to-1-page-wide
 */

const textEncoder = new TextEncoder();

// Tabel CRC-32 standar IEEE 802.3 untuk header arsip ZIP
const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

const crc32 = (bytes) => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const writeU16 = (view, offset, val) => view.setUint16(offset, val & 0xffff, true);
const writeU32 = (view, offset, val) => view.setUint32(offset, val >>> 0, true);

/**
 * Mengemas array { name, content } menjadi Uint8Array file ZIP valid (method STORE = 0).
 */
export const buildZipBytes = (entries) => {
  const prepared = entries.map((entry) => {
    const nameBytes = textEncoder.encode(entry.name);
    const dataBytes = entry.content instanceof Uint8Array
      ? entry.content
      : textEncoder.encode(String(entry.content ?? ''));
    return {
      nameBytes,
      dataBytes,
      crc: crc32(dataBytes)
    };
  });

  let localTotal = 0;
  let centralTotal = 0;
  prepared.forEach((p) => {
    localTotal += 30 + p.nameBytes.length + p.dataBytes.length;
    centralTotal += 46 + p.nameBytes.length;
  });

  const out = new Uint8Array(localTotal + centralTotal + 22);
  const view = new DataView(out.buffer);

  const offsets = [];
  let ptr = 0;

  // Local file headers + data
  prepared.forEach((p) => {
    offsets.push(ptr);
    writeU32(view, ptr, 0x04034b50); // Local file header signature
    writeU16(view, ptr + 4, 20); // Version needed (2.0)
    writeU16(view, ptr + 6, 0x0800); // UTF-8 filename flag
    writeU16(view, ptr + 8, 0); // Compression method: STORE
    writeU16(view, ptr + 10, 0); // Mod time
    writeU16(view, ptr + 12, 0x21); // Mod date
    writeU32(view, ptr + 14, p.crc);
    writeU32(view, ptr + 18, p.dataBytes.length);
    writeU32(view, ptr + 22, p.dataBytes.length);
    writeU16(view, ptr + 26, p.nameBytes.length);
    writeU16(view, ptr + 28, 0);
    out.set(p.nameBytes, ptr + 30);
    out.set(p.dataBytes, ptr + 30 + p.nameBytes.length);
    ptr += 30 + p.nameBytes.length + p.dataBytes.length;
  });

  const centralStart = ptr;

  // Central directory headers
  prepared.forEach((p, idx) => {
    writeU32(view, ptr, 0x02014b50); // Central directory signature
    writeU16(view, ptr + 4, 20); // Version made by
    writeU16(view, ptr + 6, 20); // Version needed
    writeU16(view, ptr + 8, 0x0800); // UTF-8 flag
    writeU16(view, ptr + 10, 0); // STORE
    writeU16(view, ptr + 12, 0);
    writeU16(view, ptr + 14, 0x21);
    writeU32(view, ptr + 16, p.crc);
    writeU32(view, ptr + 20, p.dataBytes.length);
    writeU32(view, ptr + 24, p.dataBytes.length);
    writeU16(view, ptr + 28, p.nameBytes.length);
    writeU16(view, ptr + 30, 0);
    writeU16(view, ptr + 32, 0);
    writeU16(view, ptr + 34, 0);
    writeU16(view, ptr + 36, 0);
    writeU32(view, ptr + 38, 0);
    writeU32(view, ptr + 42, offsets[idx]);
    out.set(p.nameBytes, ptr + 46);
    ptr += 46 + p.nameBytes.length;
  });

  // End of central directory record (EOCD)
  writeU32(view, ptr, 0x06054b50);
  writeU16(view, ptr + 4, 0);
  writeU16(view, ptr + 6, 0);
  writeU16(view, ptr + 8, prepared.length);
  writeU16(view, ptr + 10, prepared.length);
  writeU32(view, ptr + 12, centralTotal);
  writeU32(view, ptr + 16, centralStart);
  writeU16(view, ptr + 20, 0);

  return out;
};

export const escXml = (val = '') =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export const colIndexToLetter = (colIdx1Based) => {
  let n = colIdx1Based;
  let str = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    str = String.fromCharCode(65 + rem) + str;
    n = Math.floor((n - 1) / 26);
  }
  return str;
};

export const sanitizeSheetName = (name = 'Sheet1') =>
  String(name || 'Sheet1')
    .replace(/[\\/?*[\]:]/g, ' ')
    .trim()
    .substring(0, 31) || 'Sheet1';

/**
 * Daftar Style Index (cellXfs) tetap untuk xl/styles.xml:
 *  0: Default
 *  1: Title (Arial 12 Bold Center)
 *  2: SubTitle (Arial 10 Bold Center)
 *  3: HdrBlue (Bold Center Wrap, Fill #DCE6F1, Border)
 *  4: HdrYellow (Bold Center Wrap, Fill #FFF2CC, Border)
 *  5: HdrGreen (Bold Center Wrap, Fill #D1FAE5, Border)
 *  6: Text (Left Wrap, Border)
 *  7: TextCenter (Center Wrap, Border)
 *  8: TextBold (Bold Left Wrap, Fill #F3F4F6, Border)
 *  9: TextBoldCenter (Bold Center Wrap, Fill #F3F4F6, Border)
 * 10: SubHdrItalic (Bold Italic Left, Fill #FAFAFA, Border)
 * 11: GroupText (Bold Left Wrap, Fill #E8F0FE, Border)
 * 12: GroupCenter (Bold Center, Fill #E8F0FE, Border)
 * 13: GroupNum (Bold Right #,##0, Fill #E8F0FE, Border)
 * 14: GroupVol (Bold Right #,##0.##, Fill #E8F0FE, Border)
 * 15: GroupPct (Bold Right 0.00"%", Fill #E8F0FE, Border)
 * 16: Num (Right #,##0, Border)
 * 17: Vol (Right #,##0.##, Border)
 * 18: Pct (Right 0.00"%", Border)
 * 19: NumBold (Bold Right #,##0, Fill #F3F4F6, Border)
 * 20: TotalText (Bold Center, Fill #D1FAE5, Border)
 * 21: TotalNum (Bold Right #,##0, Fill #D1FAE5, Border)
 * 22: TotalVol (Bold Right #,##0.##, Fill #D1FAE5, Border)
 * 23: TotalPct (Bold Right 0.00"%", Fill #D1FAE5, Border)
 * 24: Sign (Center, Arial 10, no border)
 * 25: SignBold (Bold Underline Center, Arial 10, no border)
 * 26: NumNeg (Right #,##0, Red #B91C1C, Border)
 * 27: NumPos (Right #,##0, Green #047857, Border)
 */
export const XLSX_STYLES = {
  DEFAULT: 0,
  TITLE: 1,
  SUBTITLE: 2,
  HDR_BLUE: 3,
  HDR_YELLOW: 4,
  HDR_GREEN: 5,
  TEXT: 6,
  TEXT_CENTER: 7,
  TEXT_BOLD: 8,
  TEXT_BOLD_CENTER: 9,
  SUB_HDR: 10,
  GROUP_TEXT: 11,
  GROUP_CENTER: 12,
  GROUP_NUM: 13,
  GROUP_VOL: 14,
  GROUP_PCT: 15,
  NUM: 16,
  VOL: 17,
  PCT: 18,
  NUM_BOLD: 19,
  TOTAL_TEXT: 20,
  TOTAL_NUM: 21,
  TOTAL_VOL: 22,
  TOTAL_PCT: 23,
  SIGN: 24,
  SIGN_BOLD: 25,
  NUM_NEG: 26,
  NUM_POS: 27
};

const buildStylesXml = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="3">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0.##"/>
    <numFmt numFmtId="166" formatCode="0.00&quot;%&quot;"/>
  </numFmts>
  <fonts count="8">
    <font><sz val="9"/><name val="Arial"/><color rgb="FF000000"/></font>
    <font><b/><sz val="12"/><name val="Arial"/><color rgb="FF000000"/></font>
    <font><b/><sz val="10"/><name val="Arial"/><color rgb="FF000000"/></font>
    <font><b/><sz val="9"/><name val="Arial"/><color rgb="FF000000"/></font>
    <font><b/><i/><sz val="9"/><name val="Arial"/><color rgb="FF334155"/></font>
    <font><b/><u/><sz val="10"/><name val="Arial"/><color rgb="FF000000"/></font>
    <font><sz val="9"/><name val="Arial"/><color rgb="FFB91C1C"/></font>
    <font><sz val="9"/><name val="Arial"/><color rgb="FF047857"/></font>
  </fonts>
  <fills count="8">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F1"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD1FAE5"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF3F4F6"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE8F0FE"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFAFAFA"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="thin"><color rgb="FF94A3B8"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="28">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="4" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="3" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="3" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="3" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="165" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="166" fontId="3" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="5" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="6" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <xf numFmtId="164" fontId="7" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
  </cellXfs>
</styleSheet>`;

/**
 * Membangun XML untuk 1 Worksheet OOXML.
 * sheetDef = {
 *   name: string,
 *   colWidths: number[],
 *   orientation: 'landscape' | 'portrait',
 *   rows: Array<{ height?: number, cells: Array<{ col: number (1-based), type: 's'|'n', value: any, style?: number }> }>,
 *   merges: Array<string> // contoh: ['A1:R1', 'A5:A6']
 * }
 */
const buildWorksheetXml = (sheetDef) => {
  const colsXml = (sheetDef.colWidths || [])
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const rowsXml = (sheetDef.rows || [])
    .map((row, rowIdx) => {
      const rNum = rowIdx + 1;
      const htAttr = row.height ? ` ht="${row.height}" customHeight="1"` : '';
      const cellsXml = (row.cells || [])
        .map((cell) => {
          const ref = `${colIndexToLetter(cell.col)}${rNum}`;
          const sAttr = cell.style !== undefined ? ` s="${cell.style}"` : '';
          if (cell.type === 'n') {
            const num = Number(cell.value);
            const safeNum = Number.isFinite(num) ? num : 0;
            return `<c r="${ref}"${sAttr}><v>${safeNum}</v></c>`;
          }
          return `<c r="${ref}"${sAttr} t="inlineStr"><is><t xml:space="preserve">${escXml(cell.value ?? '')}</t></is></c>`;
        })
        .join('');
      return `<row r="${rNum}"${htAttr}>${cellsXml}</row>`;
    })
    .join('');

  const merges = sheetDef.merges || [];
  const mergeXml =
    merges.length > 0
      ? `<mergeCells count="${merges.length}">${merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>`
      : '';

  const orientation = sheetDef.orientation === 'portrait' ? 'portrait' : 'landscape';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  ${colsXml ? `<cols>${colsXml}</cols>` : ''}
  <sheetData>${rowsXml}</sheetData>
  ${mergeXml}
  <pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="${orientation}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
};

/**
 * Membangun file .xlsx (Uint8Array) yang valid dari 1 atau banyak worksheet.
 */
export const buildXlsxBytes = (sheets = []) => {
  const safeSheets = sheets.map((sh, i) => ({
    ...sh,
    safeName: sanitizeSheetName(sh.name || `Sheet${i + 1}`)
  }));

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${safeSheets
    .map((_, idx) => `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`)
    .join('\n  ')}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${safeSheets
      .map((sh, idx) => `<sheet name="${escXml(sh.safeName)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`)
      .join('\n    ')}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${safeSheets
    .map((_, idx) => `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`)
    .join('\n  ')}
  <Relationship Id="rId${safeSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const entries = [
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: buildStylesXml() },
    ...safeSheets.map((sh, idx) => ({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      content: buildWorksheetXml(sh)
    }))
  ];

  return buildZipBytes(entries);
};
