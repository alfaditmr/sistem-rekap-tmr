import{d as V}from"./chunk-realisasi-data-D0HoiAY5.js";const G=n=>{if(n==null)return"";if(typeof n=="object")try{return JSON.stringify(n)}catch{return""}return String(n)},He=n=>{if(n===void 0)return null;let o=JSON.parse(JSON.stringify(n,(d,a)=>{if(a===void 0)return null;if(!(d==="rawSummaryTable"||d==="rawTicketTable")){if(Array.isArray(a))return a.map(t=>Array.isArray(t)?t.join(" | "):t);if(typeof a=="string"){const t=a.trim(),s=t.startsWith("http://")||t.startsWith("https://");if(t.startsWith("data:")||t.startsWith("blob:")||!s&&t.length>500||t.length>3e3)return""}return a}}));try{if(Array.isArray(o.bankRows)&&o.bankRows.length>400){const d=JSON.stringify(o);if(d.length>9e5){console.warn(`Firestore payload besar (${d.length} bytes). Memangkas baris pending lama untuk mencegah penolakan...`);const a=o.bankRows.filter(s=>s.status==="matched"||s.status==="linked"),t=o.bankRows.filter(s=>s.status!=="matched"&&s.status!=="linked");o.bankRows=[...a,...t.slice(-250)]}}}catch(d){console.warn("sanitizeForFirestore size guard warning:",d)}return o};function F(n,o=0){if(o>20)return"";const d=Number(n);if(isNaN(d)||!isFinite(d))return"";let a=Math.floor(Math.abs(d));if(a===0)return"nol";const t=["","satu","dua","tiga","empat","lima","enam","tujuh","delapan","sembilan","sepuluh","sebelas"];let s=0,i="";if(a<12)return t[a];if(a<20)return F(a-10,o+1)+" belas";if(a<100){s=Math.floor(a/10),i=t[s]+" puluh";let l=a%10;return l>0?i+" "+F(l,o+1):i}else if(a<200){let l=a-100;return l>0?"seratus "+F(l,o+1):"seratus"}else if(a<1e3){s=Math.floor(a/100),i=t[s]+" ratus";let l=a%100;return l>0?i+" "+F(l,o+1):i}else if(a<2e3){let l=a-1e3;return l>0?"seribu "+F(l,o+1):"seribu"}else if(a<1e6){s=Math.floor(a/1e3),i=F(s,o+1)+" ribu";let l=a%1e3;return l>0?i+" "+F(l,o+1):i}else if(a<1e9){s=Math.floor(a/1e6),i=F(s,o+1)+" juta";let l=a%1e6;return l>0?i+" "+F(l,o+1):i}else if(a<1e12){s=Math.floor(a/1e9),i=F(s,o+1)+" miliar";let l=a%1e9;return l>0?i+" "+F(l,o+1):i}else if(a<1e15){s=Math.floor(a/1e12),i=F(s,o+1)+" triliun";let l=a%1e12;return l>0?i+" "+F(l,o+1):i}return""}const R=n=>{const o=Number(n);return isNaN(o)||o===0?"0":o.toString().replace(/\B(?=(\d{3})+(?!\d))/g,".")},ne=(n=new Date)=>{const o=n instanceof Date?n:new Date(n);return`${o.getFullYear()}-${String(o.getMonth()+1).padStart(2,"0")}-${String(o.getDate()).padStart(2,"0")}`},Fe=n=>n?["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"][new Date(n).getDay()]:"",Pe=n=>n?new Date(n).toLocaleDateString("id-ID",{weekday:"long",year:"numeric",month:"long",day:"numeric"}).replace(",",", tanggal"):"",Ue=n=>n?new Date(n).toLocaleDateString("id-ID",{weekday:"long",year:"numeric",month:"long",day:"numeric"}):"",le=n=>n?new Date(n).toLocaleDateString("id-ID",{year:"numeric",month:"long",day:"2-digit"}):"",De=(n,o,d,a,t,s)=>{let i=`${n}_${o}`;if(d&&(i+=`_susulan_${a}`),t&&(i+=`_date_${t}`),s){let l=0;for(let g=0;g<s.length;g++)l=(l<<5)-l+s.charCodeAt(g),l=l&l;i+=`_note_${Math.abs(l)}`}return i},Ce=(n,o={})=>{if(n===0)return"Tidak ada transaksi";let d=`Total Digabungkan: Rp ${R(n)}

Rincian Sumber:
`;return Object.entries(o).forEach(([a,t])=>{d+=`▸ ${a}: Rp ${R(t)}
`}),d.trim()},Ge=n=>{if(!n||typeof n!="string")return"";try{const o=n.replace(/WIB|WITA|WIT/i,"").trim(),d=o.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);if(d)return`${d[3]}-${String(d[2]).padStart(2,"0")}-${String(d[1]).padStart(2,"0")}`;const a=o.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);if(a)return`${a[1]}-${String(a[2]).padStart(2,"0")}-${String(a[3]).padStart(2,"0")}`;const t=new Date(o);if(!isNaN(t.getTime())){const s=t.getFullYear(),i=String(t.getMonth()+1).padStart(2,"0"),l=String(t.getDate()).padStart(2,"0");return`${s}-${i}-${l}`}}catch{}return""},se=new TextEncoder,ge=(()=>{const n=new Uint32Array(256);for(let o=0;o<256;o++){let d=o;for(let a=0;a<8;a++)d=d&1?3988292384^d>>>1:d>>>1;n[o]=d>>>0}return n})(),he=n=>{let o=4294967295;for(let d=0;d<n.length;d++)o=ge[(o^n[d])&255]^o>>>8;return(o^4294967295)>>>0},S=(n,o,d)=>n.setUint16(o,d&65535,!0),P=(n,o,d)=>n.setUint32(o,d>>>0,!0),xe=n=>{const o=n.map(c=>{const m=se.encode(c.name),h=c.content instanceof Uint8Array?c.content:se.encode(String(c.content??""));return{nameBytes:m,dataBytes:h,crc:he(h)}});let d=0,a=0;o.forEach(c=>{d+=30+c.nameBytes.length+c.dataBytes.length,a+=46+c.nameBytes.length});const t=new Uint8Array(d+a+22),s=new DataView(t.buffer),i=[];let l=0;o.forEach(c=>{i.push(l),P(s,l,67324752),S(s,l+4,20),S(s,l+6,2048),S(s,l+8,0),S(s,l+10,0),S(s,l+12,33),P(s,l+14,c.crc),P(s,l+18,c.dataBytes.length),P(s,l+22,c.dataBytes.length),S(s,l+26,c.nameBytes.length),S(s,l+28,0),t.set(c.nameBytes,l+30),t.set(c.dataBytes,l+30+c.nameBytes.length),l+=30+c.nameBytes.length+c.dataBytes.length});const g=l;return o.forEach((c,m)=>{P(s,l,33639248),S(s,l+4,20),S(s,l+6,20),S(s,l+8,2048),S(s,l+10,0),S(s,l+12,0),S(s,l+14,33),P(s,l+16,c.crc),P(s,l+20,c.dataBytes.length),P(s,l+24,c.dataBytes.length),S(s,l+28,c.nameBytes.length),S(s,l+30,0),S(s,l+32,0),S(s,l+34,0),S(s,l+36,0),P(s,l+38,0),P(s,l+42,i[m]),t.set(c.nameBytes,l+46),l+=46+c.nameBytes.length}),P(s,l,101010256),S(s,l+4,0),S(s,l+6,0),S(s,l+8,o.length),S(s,l+10,o.length),P(s,l+12,a),P(s,l+16,g),S(s,l+20,0),t},re=(n="")=>String(n??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;"),U=n=>{let o=n,d="";for(;o>0;){const a=(o-1)%26;d=String.fromCharCode(65+a)+d,o=Math.floor((o-1)/26)}return d},me=(n="Sheet1")=>String(n||"Sheet1").replace(/[\\/?*[\]:]/g," ").trim().substring(0,31)||"Sheet1",ye={TITLE:1,SUBTITLE:2,HDR_BLUE:3,HDR_YELLOW:4,HDR_GREEN:5,TEXT:6,TEXT_CENTER:7,SUB_HDR:10,GROUP_TEXT:11,GROUP_CENTER:12,GROUP_NUM:13,GROUP_VOL:14,GROUP_PCT:15,NUM:16,VOL:17,PCT:18,NUM_BOLD:19,TOTAL_TEXT:20,TOTAL_NUM:21,TOTAL_PCT:23,SIGN:24,SIGN_BOLD:25,NUM_NEG:26,NUM_POS:27},be=()=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="3">
    <numFmt numFmtId="164" formatCode="#,##0"/>
    <numFmt numFmtId="165" formatCode="#,##0"/>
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
</styleSheet>`,fe=n=>{const o=(n.colWidths||[]).map((i,l)=>`<col min="${l+1}" max="${l+1}" width="${i}" customWidth="1"/>`).join(""),d=(n.rows||[]).map((i,l)=>{const g=l+1,c=i.height?` ht="${i.height}" customHeight="1"`:"",m=(i.cells||[]).map(h=>{const A=`${U(h.col)}${g}`,E=h.style!==void 0?` s="${h.style}"`:"";if(h.type==="n"){const x=Number(h.value),u=Number.isFinite(x)?x:0;return`<c r="${A}"${E}><v>${u}</v></c>`}return`<c r="${A}"${E} t="inlineStr"><is><t xml:space="preserve">${re(h.value??"")}</t></is></c>`}).join("");return`<row r="${g}"${c}>${m}</row>`}).join(""),a=n.merges||[],t=a.length>0?`<mergeCells count="${a.length}">${a.map(i=>`<mergeCell ref="${i}"/>`).join("")}</mergeCells>`:"",s=n.orientation==="portrait"?"portrait":"landscape";return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  ${o?`<cols>${o}</cols>`:""}
  <sheetData>${d}</sheetData>
  ${t}
  <pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="${s}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`},Ae=(n=[])=>{const o=n.map((l,g)=>({...l,safeName:me(l.name||`Sheet${g+1}`)})),d=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${o.map((l,g)=>`<Override PartName="/xl/worksheets/sheet${g+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join(`
  `)}
</Types>`,a=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,t=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${o.map((l,g)=>`<sheet name="${re(l.safeName)}" sheetId="${g+1}" r:id="rId${g+1}"/>`).join(`
    `)}
  </sheets>
</workbook>`,s=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${o.map((l,g)=>`<Relationship Id="rId${g+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${g+1}.xml"/>`).join(`
  `)}
  <Relationship Id="rId${o.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,i=[{name:"[Content_Types].xml",content:d},{name:"_rels/.rels",content:a},{name:"xl/workbook.xml",content:t},{name:"xl/_rels/workbook.xml.rels",content:s},{name:"xl/styles.xml",content:be()},...o.map((l,g)=>({name:`xl/worksheets/sheet${g+1}.xml`,content:fe(l)}))];return xe(i)},e=ye,N=(n="")=>String(n??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"),I=n=>(Number(n)||0).toLocaleString("id-ID"),Z=n=>Math.round(Number(n)||0).toLocaleString("id-ID"),k=n=>`${(Number(n)||0).toFixed(2)}%`,Q=(n="")=>String(n||"Laporan").replace(/[\\/:*?"<>|]/g,"-").replace(/\s+/g," ").trim(),ae=(n={})=>({location:G((n==null?void 0:n.location)||"Jakarta"),dateText:le(ne()),role:G((n==null?void 0:n.leftRole)||"Kepala Seksi Pelayanan dan Informasi"),name:G((n==null?void 0:n.leftName)||"Afriana Pulungan, S.Si., M.AP."),nip:G((n==null?void 0:n.leftNip)||"197304212007012021")}),_=(n,o,d,a)=>{for(let t=o;t<=d;t++)n.push({col:t,type:"s",value:"",style:a})},Re=(n,o)=>{const{meta:d,sheet1:a}=n,t=[],s=[],i=(h,A,E,x=1,u=18)=>{const L=t.length+1,y=[{col:x,type:"s",value:h,style:A}];A!==e.TITLE&&A!==e.SUBTITLE&&A!==e.SIGN&&A!==e.SIGN_BOLD&&_(y,x+1,u,A),t.push({height:E,cells:y}),u>x&&s.push(`${U(x)}${L}:${U(u)}${L}`)};i(`DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${d.periodRangeText}`,e.TITLE,24),i("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN",e.SUBTITLE,18),i("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA",e.SUBTITLE,18),t.push({height:10,cells:[]});const l=t.length+1,g=l+1;t.push({height:24,cells:[{col:1,type:"s",value:"NO.",style:e.HDR_BLUE},{col:2,type:"s",value:"BULAN",style:e.HDR_BLUE},{col:3,type:"s",value:"DEWASA",style:e.HDR_BLUE},{col:4,type:"s",value:"ANAK",style:e.HDR_BLUE},{col:5,type:"s",value:"ROMBONGAN",style:e.HDR_BLUE},{col:6,type:"s",value:"",style:e.HDR_BLUE},{col:7,type:"s",value:"JML PENGUNJUNG",style:e.HDR_BLUE},{col:8,type:"s",value:"KENDARAAN",style:e.HDR_BLUE},{col:9,type:"s",value:"",style:e.HDR_BLUE},{col:10,type:"s",value:"",style:e.HDR_BLUE},{col:11,type:"s",value:"",style:e.HDR_BLUE},{col:12,type:"s",value:"",style:e.HDR_BLUE},{col:13,type:"s",value:"JML KENDARAAN",style:e.HDR_BLUE},{col:14,type:"s",value:"PENDAPATAN RETRIBUSI (Rp.)",style:e.HDR_YELLOW},{col:15,type:"s",value:"KERJA SAMA PIHAK KETIGA (Rp.)",style:e.HDR_YELLOW},{col:16,type:"s",value:"JASA GIRO (Rp.)",style:e.HDR_YELLOW},{col:17,type:"s",value:"PENGEMBANGAN USAHA (Rp.)",style:e.HDR_YELLOW},{col:18,type:"s",value:"TOTAL PENDAPATAN (Rp.)",style:e.HDR_GREEN}]}),t.push({height:20,cells:[{col:1,type:"s",value:"",style:e.HDR_BLUE},{col:2,type:"s",value:"",style:e.HDR_BLUE},{col:3,type:"s",value:"",style:e.HDR_BLUE},{col:4,type:"s",value:"",style:e.HDR_BLUE},{col:5,type:"s",value:"DEWASA",style:e.HDR_BLUE},{col:6,type:"s",value:"ANAK",style:e.HDR_BLUE},{col:7,type:"s",value:"",style:e.HDR_BLUE},{col:8,type:"s",value:"GOL I",style:e.HDR_BLUE},{col:9,type:"s",value:"GOL II",style:e.HDR_BLUE},{col:10,type:"s",value:"GOL III",style:e.HDR_BLUE},{col:11,type:"s",value:"MOTOR",style:e.HDR_BLUE},{col:12,type:"s",value:"SEPEDA",style:e.HDR_BLUE},{col:13,type:"s",value:"",style:e.HDR_BLUE},{col:14,type:"s",value:"",style:e.HDR_YELLOW},{col:15,type:"s",value:"",style:e.HDR_YELLOW},{col:16,type:"s",value:"",style:e.HDR_YELLOW},{col:17,type:"s",value:"",style:e.HDR_YELLOW},{col:18,type:"s",value:"",style:e.HDR_GREEN}]}),[1,2,3,4,7,13,14,15,16,17,18].forEach(h=>{const A=U(h);s.push(`${A}${l}:${A}${g}`)}),s.push(`E${l}:F${l}`),s.push(`H${l}:L${l}`),a.rows.forEach(h=>{t.push({height:19,cells:[{col:1,type:"n",value:h.no,style:e.TEXT_CENTER},{col:2,type:"s",value:h.bulan,style:e.TEXT},{col:3,type:"n",value:h.dewasa,style:e.NUM},{col:4,type:"n",value:h.anak,style:e.NUM},{col:5,type:"n",value:h.rombDewasa,style:e.NUM},{col:6,type:"n",value:h.rombAnak,style:e.NUM},{col:7,type:"n",value:h.jmlPengunjung,style:e.NUM_BOLD},{col:8,type:"n",value:h.gol1,style:e.NUM},{col:9,type:"n",value:h.gol2,style:e.NUM},{col:10,type:"n",value:h.gol3,style:e.NUM},{col:11,type:"n",value:h.motor,style:e.NUM},{col:12,type:"n",value:h.sepeda,style:e.NUM},{col:13,type:"n",value:h.jmlKendaraan,style:e.NUM_BOLD},{col:14,type:"n",value:h.pendapatanRetribusi,style:e.NUM},{col:15,type:"n",value:h.kerjasama,style:e.NUM},{col:16,type:"n",value:h.jasaGiro,style:e.NUM},{col:17,type:"n",value:h.pengembanganUsaha,style:e.NUM},{col:18,type:"n",value:h.totalPendapatan,style:e.NUM_BOLD}]})});const c=a.totals,m=t.length+1;return t.push({height:22,cells:[{col:1,type:"s",value:"JUMLAH",style:e.TOTAL_TEXT},{col:2,type:"s",value:"",style:e.TOTAL_TEXT},{col:3,type:"n",value:c.dewasa,style:e.TOTAL_NUM},{col:4,type:"n",value:c.anak,style:e.TOTAL_NUM},{col:5,type:"n",value:c.rombDewasa,style:e.TOTAL_NUM},{col:6,type:"n",value:c.rombAnak,style:e.TOTAL_NUM},{col:7,type:"n",value:c.jmlPengunjung,style:e.TOTAL_NUM},{col:8,type:"n",value:c.gol1,style:e.TOTAL_NUM},{col:9,type:"n",value:c.gol2,style:e.TOTAL_NUM},{col:10,type:"n",value:c.gol3,style:e.TOTAL_NUM},{col:11,type:"n",value:c.motor,style:e.TOTAL_NUM},{col:12,type:"n",value:c.sepeda,style:e.TOTAL_NUM},{col:13,type:"n",value:c.jmlKendaraan,style:e.TOTAL_NUM},{col:14,type:"n",value:c.pendapatanRetribusi,style:e.TOTAL_NUM},{col:15,type:"n",value:c.kerjasama,style:e.TOTAL_NUM},{col:16,type:"n",value:c.jasaGiro,style:e.TOTAL_NUM},{col:17,type:"n",value:c.pengembanganUsaha,style:e.TOTAL_NUM},{col:18,type:"n",value:c.totalPendapatan,style:e.TOTAL_NUM}]}),s.push(`A${m}:B${m}`),t.push({height:14,cells:[]}),i(`${o.location}, ${o.dateText}`,e.SIGN,17,14,18),i(o.role,e.SIGN,17,14,18),i("Unit Pengelola Taman Margasatwa Ragunan",e.SIGN,17,14,18),i("Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,",e.SIGN,17,14,18),t.push({height:42,cells:[]}),i(o.name,e.SIGN_BOLD,17,14,18),i(`NIP ${o.nip}`,e.SIGN,17,14,18),{name:d.sheet1Name,orientation:"landscape",colWidths:[5,14,11,11,10,10,14,9,9,11,11,10,14,18,18,15,18,20],rows:t,merges:s}},Te=(n,o,{includeMonthlyCols:d=!0}={})=>{const{meta:a,sheet2:t}=n,s=[],i=[],l=d?22:10,g=(b,f,H,v=1,D=l)=>{const T=s.length+1,B=[{col:v,type:"s",value:b,style:f}];f!==e.TITLE&&f!==e.SUBTITLE&&f!==e.SIGN&&f!==e.SIGN_BOLD&&_(B,v+1,D,f),s.push({height:H,cells:B}),D>v&&i.push(`${U(v)}${T}:${U(D)}${T}`)};g(`DATA REALISASI PENDAPATAN DARI ${a.periodRangeSheet2}`,e.TITLE,24,1,10),g("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA",e.SUBTITLE,18,1,10),g("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA",e.SUBTITLE,18,1,10),s.push({height:10,cells:[]});const c=s.length+1,m=c+1,h=[{col:1,type:"s",value:"KODE REKENING",style:e.HDR_BLUE},{col:2,type:"s",value:"NO",style:e.HDR_BLUE},{col:3,type:"s",value:"URAIAN",style:e.HDR_BLUE},{col:4,type:"s",value:"RENCANA",style:e.HDR_BLUE},{col:5,type:"s",value:"",style:e.HDR_BLUE},{col:6,type:"s",value:"REALISASI",style:e.HDR_YELLOW},{col:7,type:"s",value:"",style:e.HDR_YELLOW},{col:8,type:"s",value:"KURANG / LEBIH",style:e.HDR_BLUE},{col:9,type:"s",value:"",style:e.HDR_BLUE},{col:10,type:"s",value:"%",style:e.HDR_YELLOW}],A=[{col:1,type:"s",value:"",style:e.HDR_BLUE},{col:2,type:"s",value:"",style:e.HDR_BLUE},{col:3,type:"s",value:"",style:e.HDR_BLUE},{col:4,type:"s",value:"( Rp. )",style:e.HDR_BLUE},{col:5,type:"s",value:"Volume",style:e.HDR_BLUE},{col:6,type:"s",value:"( Rp. )",style:e.HDR_YELLOW},{col:7,type:"s",value:"Volume",style:e.HDR_YELLOW},{col:8,type:"s",value:"( Rp. )",style:e.HDR_BLUE},{col:9,type:"s",value:"Volume",style:e.HDR_BLUE},{col:10,type:"s",value:"",style:e.HDR_YELLOW}];d&&V.forEach((b,f)=>{h.push({col:11+f,type:"s",value:b.toUpperCase(),style:e.HDR_BLUE}),A.push({col:11+f,type:"s",value:"( Rp. )",style:e.HDR_BLUE})}),s.push({height:22,cells:h}),s.push({height:18,cells:A}),[1,2,3,10].forEach(b=>{const f=U(b);i.push(`${f}${c}:${f}${m}`)}),i.push(`D${c}:E${c}`),i.push(`F${c}:G${c}`),i.push(`H${c}:I${c}`);const E=({kode:b,no:f,name:H,rencanaRp:v,rencanaVol:D,realisasiRp:T,realisasiVol:B,selisihRp:W,selisihVol:j,persen:O,monthlyRp:M,hasVol:$=!0,variant:J="item"})=>{const C=J==="group",z=C?e.GROUP_TEXT:e.TEXT,K=C?e.GROUP_CENTER:e.TEXT_CENTER,Y=C?e.GROUP_NUM:e.NUM,q=C?e.GROUP_VOL:e.VOL,de=C?e.GROUP_PCT:e.PCT,pe=C?e.GROUP_NUM:W<0?e.NUM_NEG:e.NUM_POS,oe=[{col:1,type:"s",value:b||"",style:z},{col:2,type:"s",value:f||"",style:K},{col:3,type:"s",value:H||"",style:z},{col:4,type:"n",value:v||0,style:Y},$?{col:5,type:"n",value:D||0,style:q}:{col:5,type:"s",value:"-",style:K},{col:6,type:"n",value:T||0,style:Y},$?{col:7,type:"n",value:B||0,style:q}:{col:7,type:"s",value:"-",style:K},{col:8,type:"n",value:W||0,style:pe},$?{col:9,type:"n",value:j||0,style:q}:{col:9,type:"s",value:"-",style:K},{col:10,type:"n",value:Number((O||0).toFixed(2)),style:de}];d&&(M||Array(12).fill(0)).forEach((ce,ue)=>{oe.push({col:11+ue,type:"n",value:ce||0,style:Y})}),s.push({height:C?21:19,cells:oe})};E({kode:"4.1.02.02",no:"A",name:"Pendapatan Retribusi Jasa Usaha",...t.retribusiTotal,hasVol:!0,variant:"group"}),t.retribusiGroups.forEach(b=>{E({kode:b.kode,no:b.no,name:b.name,...b,hasVol:!0,variant:"group"}),b.items.forEach(f=>{if(f.sectionLabel){const H=s.length+1,v=[{col:1,type:"s",value:"",style:e.SUB_HDR},{col:2,type:"s",value:"",style:e.SUB_HDR},{col:3,type:"s",value:f.sectionLabel,style:e.SUB_HDR}];_(v,4,l,e.SUB_HDR),s.push({height:18,cells:v}),i.push(`C${H}:${U(l)}${H}`)}if(f.subGroupLabel){const H=s.length+1,v=[{col:1,type:"s",value:"",style:e.SUB_HDR},{col:2,type:"s",value:"",style:e.SUB_HDR},{col:3,type:"s",value:f.subGroupLabel,style:e.SUB_HDR}];_(v,4,l,e.SUB_HDR),s.push({height:18,cells:v}),i.push(`C${H}:${U(l)}${H}`)}E({kode:f.subKode,no:f.no,name:f.name,...f,hasVol:f.tarif>0,variant:"item"})})}),t.bludGroups.forEach(b=>{E({kode:b.kode,no:b.letter,name:b.name,...b,hasVol:!1,variant:"group"})});const x=t.grandTotal,u=s.length+1,L=[{col:1,type:"s",value:"JUMLAH PENDAPATAN BLUD",style:e.TOTAL_TEXT},{col:2,type:"s",value:"",style:e.TOTAL_TEXT},{col:3,type:"s",value:"",style:e.TOTAL_TEXT},{col:4,type:"n",value:x.rencanaRp,style:e.TOTAL_NUM},{col:5,type:"s",value:"",style:e.TOTAL_TEXT},{col:6,type:"n",value:x.realisasiRp,style:e.TOTAL_NUM},{col:7,type:"s",value:"",style:e.TOTAL_TEXT},{col:8,type:"n",value:x.selisihRp,style:e.TOTAL_NUM},{col:9,type:"s",value:"",style:e.TOTAL_TEXT},{col:10,type:"n",value:Number((x.persen||0).toFixed(2)),style:e.TOTAL_PCT}];d&&x.monthlyRp.forEach((b,f)=>{L.push({col:11+f,type:"n",value:b||0,style:e.TOTAL_NUM})}),s.push({height:24,cells:L}),i.push(`A${u}:C${u}`),s.push({height:14,cells:[]}),g(`${o.location}, ${o.dateText}`,e.SIGN,17,6,10),g(o.role,e.SIGN,17,6,10),g("Unit Pengelola Taman Margasatwa Ragunan",e.SIGN,17,6,10),g("Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,",e.SIGN,17,6,10),s.push({height:42,cells:[]}),g(o.name,e.SIGN_BOLD,17,6,10),g(`NIP ${o.nip}`,e.SIGN,17,6,10);const y=[18,5,42,18,12,18,12,18,12,9],w=d?Array(12).fill(15):[];return{name:a.sheet2Name,orientation:"landscape",colWidths:[...y,...w],rows:s,merges:i}},Ne=(n,o)=>{const{meta:d,sheet3:a}=n,t=[],s=[],i=(h,A,E,x=1,u=6)=>{const L=t.length+1,y=[{col:x,type:"s",value:h,style:A}];A!==e.TITLE&&A!==e.SUBTITLE&&A!==e.SIGN&&A!==e.SIGN_BOLD&&_(y,x+1,u,A),t.push({height:E,cells:y}),u>x&&s.push(`${U(x)}${L}:${U(u)}${L}`)};i("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN",e.TITLE,22),i(`REALISASI PENDAPATAN ${d.periodRangeText}`,e.SUBTITLE,18),t.push({height:10,cells:[]}),t.push({height:24,cells:[{col:1,type:"s",value:"NO",style:e.HDR_BLUE},{col:2,type:"s",value:"KODE REKENING",style:e.HDR_BLUE},{col:3,type:"s",value:"URAIAN",style:e.HDR_BLUE},{col:4,type:"s",value:`APBD ${d.year} (Rp.)`,style:e.HDR_BLUE},{col:5,type:"s",value:"REALISASI (Rp.)",style:e.HDR_YELLOW},{col:6,type:"s",value:"%",style:e.HDR_YELLOW}]});const l=a.retribusiSummary;t.push({height:21,cells:[{col:1,type:"s",value:l.no,style:e.GROUP_CENTER},{col:2,type:"s",value:l.kode,style:e.GROUP_TEXT},{col:3,type:"s",value:l.name,style:e.GROUP_TEXT},{col:4,type:"n",value:l.apbd,style:e.GROUP_NUM},{col:5,type:"n",value:l.realisasi,style:e.GROUP_NUM},{col:6,type:"n",value:Number((l.persen||0).toFixed(2)),style:e.GROUP_PCT}]}),a.retribusiRows.forEach(h=>{t.push({height:22,cells:[{col:1,type:"s",value:h.no,style:e.TEXT_CENTER},{col:2,type:"s",value:h.kode,style:e.TEXT},{col:3,type:"s",value:h.name,style:e.TEXT},{col:4,type:"n",value:h.apbd,style:e.NUM},{col:5,type:"n",value:h.realisasi,style:e.NUM},{col:6,type:"n",value:Number((h.persen||0).toFixed(2)),style:e.PCT}]})});const g=a.bludSummary;t.push({height:21,cells:[{col:1,type:"s",value:g.no,style:e.GROUP_CENTER},{col:2,type:"s",value:g.kode,style:e.GROUP_TEXT},{col:3,type:"s",value:g.name,style:e.GROUP_TEXT},{col:4,type:"n",value:g.apbd,style:e.GROUP_NUM},{col:5,type:"n",value:g.realisasi,style:e.GROUP_NUM},{col:6,type:"n",value:Number((g.persen||0).toFixed(2)),style:e.GROUP_PCT}]}),a.bludRows.forEach(h=>{t.push({height:21,cells:[{col:1,type:"s",value:h.no,style:e.TEXT_CENTER},{col:2,type:"s",value:h.kode,style:e.TEXT},{col:3,type:"s",value:h.name,style:e.TEXT},{col:4,type:"n",value:h.apbd,style:e.NUM},{col:5,type:"n",value:h.realisasi,style:e.NUM},{col:6,type:"n",value:Number((h.persen||0).toFixed(2)),style:e.PCT}]})});const c=a.total,m=t.length+1;return t.push({height:24,cells:[{col:1,type:"s",value:"TOTAL",style:e.TOTAL_TEXT},{col:2,type:"s",value:"",style:e.TOTAL_TEXT},{col:3,type:"s",value:"",style:e.TOTAL_TEXT},{col:4,type:"n",value:c.apbd,style:e.TOTAL_NUM},{col:5,type:"n",value:c.realisasi,style:e.TOTAL_NUM},{col:6,type:"n",value:Number((c.persen||0).toFixed(2)),style:e.TOTAL_PCT}]}),s.push(`A${m}:C${m}`),t.push({height:16,cells:[]}),i(`${o.location}, ${o.dateText}`,e.SIGN,17,4,6),i(o.role,e.SIGN,17,4,6),i("Unit Pengelola Taman Margasatwa Ragunan",e.SIGN,17,4,6),t.push({height:42,cells:[]}),i(o.name,e.SIGN_BOLD,17,4,6),i(`NIP ${o.nip}`,e.SIGN,17,4,6),{name:d.sheet3Name,orientation:"portrait",colWidths:[6,22,48,20,20,10],rows:t,merges:s}},ie=(n,o)=>{const d=(o==null?void 0:o.meta)||{},a=d.periodRangeText||d.year||"2026";return Q(n==="sheet1"?`REALISASI Sheet1 ${d.sheet1Name||"TH"} (${a})`:n==="sheet2"?`REALISASI Sheet2 ${d.sheet2Name||"Rincian"} (${a})`:`REALISASI Sheet3 Ringkasan APBD (${a})`)},Se=(n,o,d={},{includeMonthlyCols:a=!0}={})=>{if(!o)return null;const t=ae(d);let s=null;return n==="sheet1"?s=Re(o,t):n==="sheet2"?s=Te(o,t,{includeMonthlyCols:a}):s=Ne(o,t),Ae([s])},ke=(n,o,d={},a={includeMonthlyCols:!0})=>{const t=Se(n,o,d,a);if(!t)return;const s=new Blob([t],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),i=URL.createObjectURL(s),l=document.createElement("a");l.href=i,l.download=`${ie(n,o)}.xlsx`,document.body.appendChild(l),l.click(),document.body.removeChild(l),setTimeout(()=>URL.revokeObjectURL(i),1e3)},ee=(n,{showDinas:o=!0}={})=>`
  <div style="display:flex;justify-content:flex-end;margin-top:20px;padding-right:12px;padding-bottom:10px;page-break-inside:avoid;">
    <div style="text-align:center;min-width:250px;font-size:10px;line-height:1.5;color:#0f172a;">
      <div>${N(n.location)}, ${N(n.dateText)}</div>
      <div style="font-weight:700;">${N(n.role)}</div>
      <div>Unit Pengelola Taman Margasatwa Ragunan</div>
      ${o?"<div>Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,</div>":""}
      <div style="height:52px;"></div>
      <div>
        <span style="font-weight:700;display:inline-block;border-bottom:1px solid #0f172a;padding-bottom:2px;margin-bottom:4px;">${N(n.name)}</span>
      </div>
      <div style="font-size:9.5px;">NIP ${N(n.nip)}</div>
    </div>
  </div>
`,Ie=(n,o,d={},{includeMonthlyCols:a=!1}={})=>{const{meta:t,sheet1:s,sheet2:i,sheet3:l}=o,g=ae(d),c=`
    font-family: Arial, Helvetica, sans-serif;
    color: #0f172a;
    background: #ffffff;
    box-sizing: border-box;
  `;if(n==="sheet1"){const u=s.totals,L=s.rows.map(y=>`
      <tr>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:center;">${y.no}</td>
        <td style="border:1px solid #94a3b8;padding:3px 5px;font-weight:600;">${N(y.bulan)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.dewasa)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.anak)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.rombDewasa)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.rombAnak)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;font-weight:700;background:#eff6ff;">${I(y.jmlPengunjung)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.gol1)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.gol2)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.gol3)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.motor)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${I(y.sepeda)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;font-weight:700;background:#eff6ff;">${I(y.jmlKendaraan)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${R(y.pendapatanRetribusi)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${R(y.kerjasama)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${R(y.jasaGiro)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 4px;text-align:right;">${R(y.pengembanganUsaha)}</td>
        <td style="border:1px solid #94a3b8;padding:3px 5px;text-align:right;font-weight:700;background:#ecfdf5;">${R(y.totalPendapatan)}</td>
      </tr>`).join("");return`
      <div style="${c}width:1020px;padding:12px 14px 16px 14px;">
        <div style="text-align:center;margin-bottom:12px;line-height:1.45;">
          <div style="font-size:12.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.2px;">DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${N(t.periodRangeText)}</div>
          <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
          <div style="font-size:10px;font-weight:600;text-transform:uppercase;color:#334155;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:7.8px;line-height:1.3;">
          <thead>
            <tr style="background:#dce6f1;font-weight:700;">
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 2px 1px 2px;text-align:center;vertical-align:bottom;">NO.</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 4px 1px 4px;text-align:left;vertical-align:bottom;">BULAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;vertical-align:bottom;">DEWASA</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;vertical-align:bottom;">ANAK</th>
              <th colspan="2" style="border:1px solid #64748b;padding:4px 3px;text-align:center;">ROMBONGAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#bfdbfe;vertical-align:bottom;">JML</th>
              <th colspan="5" style="border:1px solid #64748b;padding:4px 3px;text-align:center;">KENDARAAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#bfdbfe;vertical-align:bottom;">JML</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#fef3c7;vertical-align:bottom;">PENDAPATAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#fef3c7;vertical-align:bottom;">KERJA SAMA</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#fef3c7;vertical-align:bottom;">JASA</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#fef3c7;vertical-align:bottom;">PENGEMBANGAN</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:5px 3px 1px 3px;text-align:center;background:#d1fae5;vertical-align:bottom;">TOTAL</th>
            </tr>
            <tr style="background:#dce6f1;font-weight:700;">
              <th style="border:1px solid #64748b;border-top:none;padding:1px 2px 5px 2px;">&nbsp;</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 4px 5px 4px;">&nbsp;</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;">&nbsp;</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;">&nbsp;</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">DEWASA</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">ANAK</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#bfdbfe;text-align:center;vertical-align:top;">PENGUNJUNG</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">GOL I</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">GOL II</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">GOL III</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">MOTOR</th>
              <th style="border:1px solid #64748b;padding:4px 2px;background:#eff6ff;text-align:center;">SEPEDA</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#bfdbfe;text-align:center;vertical-align:top;">KENDARAAN</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#fef3c7;text-align:center;vertical-align:top;">RETRIBUSI (Rp.)</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#fef3c7;text-align:center;vertical-align:top;">PIHAK KETIGA</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#fef3c7;text-align:center;vertical-align:top;">GIRO</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#fef3c7;text-align:center;vertical-align:top;">USAHA</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 5px 3px;background:#d1fae5;text-align:center;vertical-align:top;">PENDAPATAN (Rp.)</th>
            </tr>
          </thead>
          <tbody>
            ${L}
            <tr style="background:#d1fae5;font-weight:800;">
              <td colspan="2" style="border:1px solid #64748b;padding:4px;text-align:center;">JUMLAH</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.dewasa)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.anak)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.rombDewasa)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.rombAnak)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.jmlPengunjung)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.gol1)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.gol2)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.gol3)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.motor)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.sepeda)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(u.jmlKendaraan)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(u.pendapatanRetribusi)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(u.kerjasama)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(u.jasaGiro)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(u.pengembanganUsaha)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(u.totalPendapatan)}</td>
            </tr>
          </tbody>
        </table>
        ${ee(g,{showDinas:!0})}
      </div>
    `}if(n==="sheet2"){const u=a?22:10,L=a?"1440px":"1020px",y=a?"7.2px":"8.5px",w=(T,{kode:B,no:W,name:j,hasVol:O=!0,isGroup:M=!1})=>{const $=M?"background:#e8f0fe;font-weight:700;":"",J=M?"":T.selisihRp<0?"color:#b91c1c;":"color:#047857;",C=a?(T.monthlyRp||Array(12).fill(0)).map(z=>`<td style="border:1px solid #94a3b8;padding:2.5px 3px;text-align:right;${$}">${R(z)}</td>`).join(""):"";return`
        <tr style="page-break-inside:avoid;">
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;${$}">${N(B||"")}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 3px;text-align:center;${$}">${N(W||"")}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;${$}">${N(j||"")}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${$}">${R(T.rencanaRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${$}">${O?Z(T.rencanaVol):"-"}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${$}">${R(T.realisasiRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${$}">${O?Z(T.realisasiVol):"-"}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${$}${J}">${R(T.selisihRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${$}">${O?Z(T.selisihVol):"-"}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${$}">${k(T.persen)}</td>
          ${C}
        </tr>`},b=[];b.push(w(i.retribusiTotal,{kode:"4.1.02.02",no:"A",name:"Pendapatan Retribusi Jasa Usaha",hasVol:!0,isGroup:!0})),i.retribusiGroups.forEach(T=>{b.push(w(T,{kode:T.kode,no:T.no,name:T.name,hasVol:!0,isGroup:!0})),T.items.forEach(B=>{B.sectionLabel&&b.push(`<tr><td colspan="2" style="border:1px solid #94a3b8;background:#f8fafc;"></td><td colspan="${u-2}" style="border:1px solid #94a3b8;padding:2.5px 4px;font-weight:700;font-style:italic;background:#f8fafc;">${N(B.sectionLabel)}</td></tr>`),B.subGroupLabel&&b.push(`<tr><td colspan="2" style="border:1px solid #94a3b8;background:#f8fafc;"></td><td colspan="${u-2}" style="border:1px solid #94a3b8;padding:2.5px 4px;font-style:italic;background:#f8fafc;">${N(B.subGroupLabel)}</td></tr>`),b.push(w(B,{kode:B.subKode,no:B.no,name:B.name,hasVol:B.tarif>0,isGroup:!1}))})}),i.bludGroups.forEach(T=>{b.push(w(T,{kode:T.kode,no:T.letter,name:T.name,hasVol:!1,isGroup:!0}))});const f=i.grandTotal,H=a?f.monthlyRp.map(T=>`<td style="border:1px solid #64748b;padding:3.5px 3px;text-align:right;">${R(T)}</td>`).join(""):"",v=a?V.map(T=>`<th style="border:1px solid #64748b;border-bottom:none;padding:4px 3px 1px 3px;background:#dce6f1;text-align:center;">${T.toUpperCase()}</th>`).join(""):"",D=a?V.map(()=>'<th style="border:1px solid #64748b;border-top:none;padding:1px 3px 4px 3px;background:#dce6f1;text-align:center;font-weight:600;">(Rp.)</th>').join(""):"";return`
      <div style="${c}width:${L};padding:10px 14px 16px 14px;">
        <div style="text-align:center;margin-bottom:10px;line-height:1.45;">
          <div style="font-size:12.5px;font-weight:800;text-transform:uppercase;">DATA REALISASI PENDAPATAN DARI ${N(t.periodRangeSheet2)}</div>
          <div style="font-size:10.5px;font-weight:700;text-transform:uppercase;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA</div>
          <div style="font-size:10px;font-weight:600;text-transform:uppercase;color:#334155;">DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:${y};line-height:1.3;">
          <thead>
            <tr style="background:#dce6f1;font-weight:700;">
              <th style="border:1px solid #64748b;border-bottom:none;padding:4px 3px 1px 3px;width:96px;text-align:center;vertical-align:bottom;">KODE</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:4px 2px 1px 2px;width:24px;text-align:center;vertical-align:bottom;">NO</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:4px 5px 1px 5px;text-align:left;vertical-align:bottom;">URAIAN</th>
              <th colspan="2" style="border:1px solid #64748b;padding:4px 3px;text-align:center;">RENCANA</th>
              <th colspan="2" style="border:1px solid #64748b;padding:4px 3px;background:#fef3c7;text-align:center;">REALISASI</th>
              <th colspan="2" style="border:1px solid #64748b;padding:4px 3px;text-align:center;">KURANG / LEBIH</th>
              <th style="border:1px solid #64748b;border-bottom:none;padding:4px 3px 1px 3px;background:#fef3c7;width:46px;text-align:center;vertical-align:bottom;">%</th>
              ${v}
            </tr>
            <tr style="background:#dce6f1;font-weight:700;">
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 4px 3px;text-align:center;vertical-align:top;">REKENING</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 2px 4px 2px;">&nbsp;</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 5px 4px 5px;">&nbsp;</th>
              <th style="border:1px solid #64748b;padding:3px;background:#eff6ff;text-align:center;">( Rp. )</th>
              <th style="border:1px solid #64748b;padding:3px;background:#eff6ff;text-align:center;">Volume</th>
              <th style="border:1px solid #64748b;padding:3px;background:#fef9c3;text-align:center;">( Rp. )</th>
              <th style="border:1px solid #64748b;padding:3px;background:#fef9c3;text-align:center;">Volume</th>
              <th style="border:1px solid #64748b;padding:3px;background:#eff6ff;text-align:center;">( Rp. )</th>
              <th style="border:1px solid #64748b;padding:3px;background:#eff6ff;text-align:center;">Volume</th>
              <th style="border:1px solid #64748b;border-top:none;padding:1px 3px 4px 3px;background:#fef3c7;">&nbsp;</th>
              ${D}
            </tr>
          </thead>
          <tbody>
            ${b.join("")}
            <tr style="background:#d1fae5;font-weight:800;">
              <td colspan="3" style="border:1px solid #64748b;padding:4px;text-align:center;">JUMLAH PENDAPATAN BLUD</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(f.rencanaRp)}</td>
              <td style="border:1px solid #64748b;padding:4px;"></td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(f.realisasiRp)}</td>
              <td style="border:1px solid #64748b;padding:4px;"></td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(f.selisihRp)}</td>
              <td style="border:1px solid #64748b;padding:4px;"></td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${k(f.persen)}</td>
              ${H}
            </tr>
          </tbody>
        </table>
        ${ee(g,{showDinas:!0})}
      </div>
    `}const m=l.retribusiSummary,h=l.bludSummary,A=l.total,E=l.retribusiRows.map(u=>`
    <tr>
      <td style="border:1px solid #94a3b8;padding:6px 5px;text-align:center;">${N(u.no)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;font-family:monospace;">${N(u.kode)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;">${N(u.name)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;">${R(u.apbd)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:600;">${R(u.realisasi)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:700;">${k(u.persen)}</td>
    </tr>`).join(""),x=l.bludRows.map(u=>`
    <tr>
      <td style="border:1px solid #94a3b8;padding:6px 5px;text-align:center;">${N(u.no)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;font-family:monospace;">${N(u.kode)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;">${N(u.name)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;">${R(u.apbd)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:600;">${R(u.realisasi)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:700;">${k(u.persen)}</td>
    </tr>`).join("");return`
    <div style="${c}width:690px;padding:12px 14px 18px 14px;">
      <div style="text-align:center;margin-bottom:14px;line-height:1.45;">
        <div style="font-size:13px;font-weight:800;text-transform:uppercase;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#1e293b;">REALISASI PENDAPATAN ${N(t.periodRangeText)}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:9.5px;line-height:1.35;">
        <thead>
          <tr style="background:#dce6f1;font-weight:700;">
            <th style="border:1px solid #64748b;padding:7px 4px;width:28px;text-align:center;">NO</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:116px;text-align:left;">KODE REKENING</th>
            <th style="border:1px solid #64748b;padding:7px 6px;text-align:left;">URAIAN</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:100px;text-align:right;">APBD ${t.year}</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:100px;text-align:right;background:#fef3c7;">REALISASI</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:52px;text-align:right;background:#fef3c7;">%</th>
          </tr>
        </thead>
        <tbody>
          <tr style="background:#e8f0fe;font-weight:700;">
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:center;">${N(m.no)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;font-family:monospace;">${N(m.kode)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;">${N(m.name)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${R(m.apbd)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${R(m.realisasi)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${k(m.persen)}</td>
          </tr>
          ${E}
          <tr style="background:#e8f0fe;font-weight:700;">
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:center;">${N(h.no)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;font-family:monospace;">${N(h.kode)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;">${N(h.name)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${R(h.apbd)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${R(h.realisasi)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${k(h.persen)}</td>
          </tr>
          ${x}
          <tr style="background:#d1fae5;font-weight:800;">
            <td colspan="3" style="border:1px solid #64748b;padding:7px 6px;text-align:center;">TOTAL</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${R(A.apbd)}</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${R(A.realisasi)}</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${k(A.persen)}</td>
          </tr>
        </tbody>
      </table>
      ${ee(g,{showDinas:!1})}
    </div>
  `},Oe=async(n,o,d={},{includeMonthlyCols:a=!1}={})=>{if(!o||typeof document>"u")return;const t=Ie(n,o,d,{includeMonthlyCols:a}),s=`${ie(n,o)}.pdf`,i=n==="sheet3",l=n==="sheet2"&&a?"a3":"a4",g=i?690:n==="sheet2"&&a?1440:1020;if(typeof window<"u"&&typeof window.html2pdf=="function"){const E=window.scrollX||window.pageXOffset||0,x=window.scrollY||window.pageYOffset||0,u=document.createElement("div");u.id="tmr-pdf-veil",u.setAttribute("data-html2canvas-ignore","true"),u.style.cssText="position:fixed;inset:0;z-index:999998;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;pointer-events:auto;";const L=document.createElement("div");L.style.cssText="background:#0f172a;color:#ffffff;font-family:Arial,sans-serif;font-size:13px;font-weight:700;padding:12px 20px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,0.35);",L.textContent="Sedang membuat dokumen PDF, mohon tunggu...",u.appendChild(L);const y=document.createElement("div");y.style.cssText=`position:absolute;top:0;left:0;z-index:999997;background:#ffffff;width:${g}px;margin:0;padding:0;box-sizing:border-box;`,y.innerHTML=t,document.body.appendChild(y),document.body.appendChild(u);try{window.scrollTo(0,0),await new Promise(v=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(v,100))));const w=y.firstElementChild||y,b=w.getBoundingClientRect(),f=Math.ceil(b.width||g),H=Math.ceil(b.height||w.scrollHeight||800);await window.html2pdf().set({margin:[8,8,8,8],filename:s,image:{type:"jpeg",quality:.98},html2canvas:{scale:2,useCORS:!0,backgroundColor:"#ffffff",scrollX:0,scrollY:0,x:0,y:0,width:f,height:H,windowWidth:f+40,windowHeight:H+40,onclone:v=>{const D=v.getElementById("tmr-pdf-veil");D&&D.remove()}},jsPDF:{unit:"mm",format:l,orientation:i?"portrait":"landscape"},pagebreak:{mode:["css","legacy"]}}).from(w).save()}finally{u.parentNode&&u.parentNode.removeChild(u),y.parentNode&&y.parentNode.removeChild(y),window.scrollTo(E,x)}return}const c=window.open("","_blank","noopener,noreferrer");if(!c){alert("Popup diblokir browser. Izinkan popup atau tunggu pustaka PDF selesai dimuat.");return}c.opener=null;const m=c.document;m.title=s;const h=m.createElement("style");h.textContent=`@page { size: ${l.toUpperCase()} ${i?"portrait":"landscape"}; margin: 8mm; } body { margin: 0; font-family: Arial, sans-serif; }`,m.head.appendChild(h);const A=m.createElement("div");A.innerHTML=t,m.body.appendChild(A),setTimeout(()=>{c.focus(),c.print()},250)},X=(n="")=>String(n??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;"),te=(n="Sheet")=>String(n||"Sheet").replace(/[\\/?*[\]:]/g," ").trim().substring(0,31)||"Sheet",r=(n,o="Text",d=0,a=0,t=null)=>{const s=[];return t&&s.push(`ss:Index="${t}"`),o&&s.push(`ss:StyleID="${o}"`),d>0&&s.push(`ss:MergeAcross="${d}"`),a>0&&s.push(`ss:MergeDown="${a}"`),`<Cell${s.length?" "+s.join(" "):""}><Data ss:Type="String">${X(n)}</Data></Cell>`},p=(n,o="Num",d=0,a=0,t=null)=>{const s=Number(n)||0,i=[];return t&&i.push(`ss:Index="${t}"`),o&&i.push(`ss:StyleID="${o}"`),d>0&&i.push(`ss:MergeAcross="${d}"`),a>0&&i.push(`ss:MergeDown="${a}"`),`<Cell${i.length?" "+i.join(" "):""}><Data ss:Type="Number">${s}</Data></Cell>`},Le=()=>`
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
`,ve=(n,o)=>{const{meta:d,sheet1:a}=n,t=a.totals,s=[];s.push(`<Row ss:Height="20">${r(`DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${d.periodRangeText}`,"Title",17)}</Row>`),s.push(`<Row ss:Height="18">${r("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN","SubTitle",17)}</Row>`),s.push(`<Row ss:Height="18">${r("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA","SubTitle",17)}</Row>`),s.push('<Row ss:Height="10"></Row>'),s.push('<Row ss:Height="24">'+r("NO.","Hdr",0,1)+r("BULAN","Hdr",0,1)+r("DEWASA","Hdr",0,1)+r("ANAK","Hdr",0,1)+r("ROMBONGAN","Hdr",1,0)+r("JUMLAH PENGUNJUNG","Hdr",0,1)+r("KENDARAAN","Hdr",4,0)+r("JUMLAH KENDARAAN","Hdr",0,1)+r("PENDAPATAN RETRIBUSI (Rp.)","HdrYellow",0,1)+r("KERJA SAMA PIHAK KETIGA","HdrYellow",0,1)+r("JASA GIRO","HdrYellow",0,1)+r("PENGEMBANGAN USAHA","HdrYellow",0,1)+r("TOTAL PENDAPATAN (Rp.)","HdrYellow",0,1)+"</Row>"),s.push('<Row ss:Height="20">'+r("DEWASA","Hdr",0,0,5)+r("ANAK","Hdr",0,0,6)+r("GOL I","Hdr",0,0,8)+r("GOL II","Hdr",0,0,9)+r("GOL III","Hdr",0,0,10)+r("MOTOR","Hdr",0,0,11)+r("SEPEDA","Hdr",0,0,12)+"</Row>"),a.rows.forEach(g=>{s.push('<Row ss:Height="18">'+p(g.no,"TextCenter")+r(g.bulan,"Text")+p(g.dewasa,"Num")+p(g.anak,"Num")+p(g.rombDewasa,"Num")+p(g.rombAnak,"Num")+p(g.jmlPengunjung,"NumBold")+p(g.gol1,"Num")+p(g.gol2,"Num")+p(g.gol3,"Num")+p(g.motor,"Num")+p(g.sepeda,"Num")+p(g.jmlKendaraan,"NumBold")+p(g.pendapatanRetribusi,"Num")+p(g.kerjasama,"Num")+p(g.jasaGiro,"Num")+p(g.pengembanganUsaha,"Num")+p(g.totalPendapatan,"NumBold")+"</Row>")}),s.push('<Row ss:Height="22">'+r("J U M L A H","TotalText",1)+p(t.dewasa,"TotalNum")+p(t.anak,"TotalNum")+p(t.rombDewasa,"TotalNum")+p(t.rombAnak,"TotalNum")+p(t.jmlPengunjung,"TotalNum")+p(t.gol1,"TotalNum")+p(t.gol2,"TotalNum")+p(t.gol3,"TotalNum")+p(t.motor,"TotalNum")+p(t.sepeda,"TotalNum")+p(t.jmlKendaraan,"TotalNum")+p(t.pendapatanRetribusi,"TotalNum")+p(t.kerjasama,"TotalNum")+p(t.jasaGiro,"TotalNum")+p(t.pengembanganUsaha,"TotalNum")+p(t.totalPendapatan,"TotalNum")+"</Row>"),s.push('<Row ss:Height="16"></Row>'),s.push(`<Row ss:Height="16">${r(`${o.location}, ${o.dateText}`,"Sign",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r(o.role,"Sign",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r("Unit Pengelola Taman Margasatwa Ragunan","Sign",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r("Dinas Pertamanan dan Hutan Kota","Sign",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r("Provinsi DKI Jakarta,","Sign",3,0,15)}</Row>`),s.push('<Row ss:Height="44"></Row>'),s.push(`<Row ss:Height="16">${r(o.name,"SignBold",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r(`NIP ${o.nip}`,"Sign",3,0,15)}</Row>`);const l=[32,90,66,66,62,62,76,52,52,66,66,56,76,108,102,86,98,114].map(g=>`<Column ss:Width="${g}"/>`).join("");return`<Worksheet ss:Name="${X(te(d.sheet1Name))}"><Table>${l}${s.join("")}</Table></Worksheet>`},Ee=(n,o)=>{const{meta:d,sheet2:a}=n,t=[],s=36;t.push(`<Row ss:Height="20">${r(`DATA REALISASI PENDAPATAN DARI ${d.periodRangeSheet2}`,"Title",11)}</Row>`),t.push(`<Row ss:Height="18">${r("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA","SubTitle",11)}</Row>`),t.push(`<Row ss:Height="18">${r("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA","SubTitle",11)}</Row>`),t.push('<Row ss:Height="10"></Row>');let i=r("KODE REKENING","Hdr",0,1)+r("NO","Hdr",0,1)+r("KODE","Hdr",0,1)+r("URAIAN","Hdr",0,1)+r("RENCANA","Hdr",1,0)+r("REALISASI","HdrYellow",1,0)+r("KURANG / LEBIH","Hdr",1,0)+r("%","HdrYellow",0,1)+r("TARIF","Hdr",0,1);V.forEach(x=>{i+=r(`${x} ${String(d.year).slice(-2)}`,"Hdr",1,0)}),t.push(`<Row ss:Height="22">${i}</Row>`);let l=r("( Rp. )","Hdr",0,0,5)+r("Volume","Hdr",0,0,6)+r("( Rp. )","HdrYellow",0,0,7)+r("Volume","HdrYellow",0,0,8)+r("( Rp. )","Hdr",0,0,9)+r("Volume","Hdr",0,0,10);for(let x=0;x<12;x++){const u=13+x*2;l+=r("( Rp. )","Hdr",0,0,u)+r("Vol","Hdr",0,0,u+1)}t.push(`<Row ss:Height="18">${l}</Row>`);const g=(x,u,L="Num",y=!0)=>{let w="";for(let b=0;b<12;b++)w+=p(x[b]||0,L),w+=y?p(u[b]||0,L):r("","TextCenter");return w},c=a.retribusiTotal;t.push('<Row ss:Height="20">'+r("4.1.02.02","GroupHdr")+r("A","GroupHdrCenter")+r("","GroupHdr")+r("Pendapatan Retribusi Jasa Usaha","GroupHdr")+p(c.rencanaRp,"GroupNum")+p(c.rencanaVol,"GroupNum")+p(c.realisasiRp,"GroupNum")+p(c.realisasiVol,"GroupNum")+p(c.selisihRp,"GroupNum")+p(c.selisihVol,"GroupNum")+p(c.persen,"GroupPct")+r("","GroupHdr")+g(c.monthlyRp,c.monthlyVol,"GroupNum",!0)+"</Row>"),a.retribusiGroups.forEach(x=>{t.push('<Row ss:Height="22">'+r(x.kode,"TextBold")+r(x.no,"TextBoldCenter")+r("","TextBold")+r(x.name,"TextBold")+p(x.rencanaRp,"NumBold")+p(x.rencanaVol,"NumBold")+p(x.realisasiRp,"NumBold")+p(x.realisasiVol,"NumBold")+p(x.selisihRp,"NumBold")+p(x.selisihVol,"NumBold")+p(x.persen,"PctBold")+r("","TextBold")+g(x.monthlyRp,x.monthlyVol,"NumBold",!0)+"</Row>"),x.items.forEach(u=>{u.sectionLabel&&t.push(`<Row ss:Height="17">${r("","SubHdr")}${r("","SubHdr")}${r("","SubHdr")}${r(u.sectionLabel,"SubHdr",s-4)}</Row>`),u.subGroupLabel&&t.push(`<Row ss:Height="17">${r("","SubHdr")}${r("","SubHdr")}${r("","SubHdr")}${r(u.subGroupLabel,"SubHdr",s-4)}</Row>`),t.push('<Row ss:Height="18">'+r("","Text")+r(u.no||"","TextCenter")+r(u.subKode||"","TextCenter")+r(u.name,"Text")+p(u.rencanaRp,"Num")+p(u.rencanaVol,"Num")+p(u.realisasiRp,"Num")+p(u.realisasiVol,"Num")+p(u.selisihRp,"Num")+p(u.selisihVol,"Num")+p(u.persen,"Pct")+p(u.tarif,"Num")+g(u.monthlyRp,u.monthlyVol,"Num",!0)+"</Row>")})}),a.bludGroups.forEach(x=>{t.push('<Row ss:Height="20">'+r(x.kode,"GroupHdr")+r(x.letter,"GroupHdrCenter")+r("","GroupHdr")+r(x.name,"GroupHdr")+p(x.rencanaRp,"GroupNum")+r("","GroupHdr")+p(x.realisasiRp,"GroupNum")+r("","GroupHdr")+p(x.selisihRp,"GroupNum")+r("","GroupHdr")+p(x.persen,"GroupPct")+r("","GroupHdr")+g(x.monthlyRp,x.monthlyVol,"GroupNum",!1)+"</Row>")});const m=a.grandTotal;t.push('<Row ss:Height="24">'+r("JUMLAH PENDAPATAN BLUD","TotalText",3)+p(m.rencanaRp,"TotalNum")+r("","TotalText")+p(m.realisasiRp,"TotalNum")+r("","TotalText")+p(m.selisihRp,"TotalNum")+r("","TotalText")+p(m.persen,"TotalPct")+r("","TotalText")+g(m.monthlyRp,m.monthlyVol,"TotalNum",!0)+"</Row>"),t.push('<Row ss:Height="16"></Row>'),t.push(`<Row ss:Height="16">${r(`${o.location}, ${o.dateText}`,"Sign",3,0,9)}</Row>`),t.push(`<Row ss:Height="16">${r(o.role,"Sign",3,0,9)}</Row>`),t.push(`<Row ss:Height="16">${r("Unit Pengelola Taman Margasatwa Ragunan","Sign",3,0,9)}</Row>`),t.push(`<Row ss:Height="16">${r("Dinas Pertamanan dan Hutan Kota","Sign",3,0,9)}</Row>`),t.push(`<Row ss:Height="16">${r("Provinsi DKI Jakarta,","Sign",3,0,9)}</Row>`),t.push('<Row ss:Height="44"></Row>'),t.push(`<Row ss:Height="16">${r(o.name,"SignBold",3,0,9)}</Row>`),t.push(`<Row ss:Height="16">${r(`NIP. ${o.nip}`,"Sign",3,0,9)}</Row>`);const h=[115,28,56,250,98,68,98,68,98,68,52,68],A=Array.from({length:12},()=>[92,56]).flat(),E=[...h,...A].map(x=>`<Column ss:Width="${x}"/>`).join("");return`<Worksheet ss:Name="${X(te(d.sheet2Name))}"><Table>${E}${t.join("")}</Table></Worksheet>`},Be=(n,o)=>{const{meta:d,sheet3:a}=n,t=[];t.push(`<Row ss:Height="20">${r("DATA REALISASI PENDAPATAN","Title",5)}</Row>`),t.push(`<Row ss:Height="18">${r("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN","SubTitle",5)}</Row>`),t.push(`<Row ss:Height="18">${r("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA","SubTitle",5)}</Row>`),t.push(`<Row ss:Height="18">${r(d.periodRangeSheet2,"SubTitle",5)}</Row>`),t.push('<Row ss:Height="10"></Row>'),t.push('<Row ss:Height="24">'+r("NO","Hdr")+r("KODE REKENING","Hdr")+r("JENIS RETRIBUSI","Hdr")+r(`APBD ${d.year}`,"Hdr")+r("REALISASI","HdrYellow")+r("%","HdrYellow")+"</Row>");const s=a.retribusiSummary;t.push('<Row ss:Height="20">'+r(s.no,"GroupHdrCenter")+r(s.kode,"GroupHdr")+r(s.name,"GroupHdr")+p(s.apbd,"GroupNum")+p(s.realisasi,"GroupNum")+p(s.persen,"GroupPct")+"</Row>"),a.retribusiRows.forEach(m=>{t.push('<Row ss:Height="22">'+r(m.no,"TextCenter")+r(m.kode,"Text")+r(m.name,"Text")+p(m.apbd,"Num")+p(m.realisasi,"Num")+p(m.persen,"Pct")+"</Row>")});const i=a.bludSummary;t.push('<Row ss:Height="20">'+r(i.no,"GroupHdrCenter")+r(i.kode,"GroupHdr")+r(i.name,"GroupHdr")+p(i.apbd,"GroupNum")+p(i.realisasi,"GroupNum")+p(i.persen,"GroupPct")+"</Row>"),a.bludRows.forEach(m=>{t.push('<Row ss:Height="20">'+r(m.no,"TextCenter")+r(m.kode,"Text")+r(m.name,"Text")+p(m.apbd,"Num")+p(m.realisasi,"Num")+p(m.persen,"Pct")+"</Row>")});const l=a.total;t.push('<Row ss:Height="24">'+r("TOTAL","TotalText",2)+p(l.apbd,"TotalNum")+p(l.realisasi,"TotalNum")+p(l.persen,"TotalPct")+"</Row>"),t.push('<Row ss:Height="16"></Row>'),t.push(`<Row ss:Height="16">${r(`${o.location}, ${o.dateText}`,"Sign",2,0,4)}</Row>`),t.push(`<Row ss:Height="16">${r(o.role,"Sign",2,0,4)}</Row>`),t.push(`<Row ss:Height="16">${r("Unit Pengelola Taman Margasatwa Ragunan","Sign",2,0,4)}</Row>`),t.push('<Row ss:Height="44"></Row>'),t.push(`<Row ss:Height="16">${r(o.name,"SignBold",2,0,4)}</Row>`),t.push(`<Row ss:Height="16">${r(`NIP. ${o.nip}`,"Sign",2,0,4)}</Row>`);const c=[36,130,320,120,120,64].map(m=>`<Column ss:Width="${m}"/>`).join("");return`<Worksheet ss:Name="${X(te(d.sheet3Name))}"><Table>${c}${t.join("")}</Table></Worksheet>`},$e=(n,o={})=>{const d={location:G((o==null?void 0:o.location)||"Jakarta"),dateText:le(ne()),role:G((o==null?void 0:o.leftRole)||"Kepala Seksi Pelayanan dan Informasi"),name:G((o==null?void 0:o.leftName)||"Afriana Pulungan, S.Si., M.AP."),nip:G((o==null?void 0:o.leftNip)||"197304212007012021")};return`<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
`+Le()+ve(n,d)+Ee(n,d)+Be(n,d)+`
</Workbook>`},_e=(n,o={})=>{var l,g;if(!n)return;const d=$e(n,o),a=new Blob([d],{type:"application/vnd.ms-excel;charset=utf-8"}),t=URL.createObjectURL(a),s=document.createElement("a"),i=`REALISASI ${((l=n.meta)==null?void 0:l.periodRangeText)||((g=n.meta)==null?void 0:g.year)||"2026"}.xls`;s.setAttribute("href",t),s.setAttribute("download",i),document.body.appendChild(s),s.click(),document.body.removeChild(s),setTimeout(()=>URL.revokeObjectURL(t),1e3)};export{Oe as a,ke as b,R as c,Pe as d,_e as e,Ce as f,Ue as g,le as h,De as i,Fe as j,ne as k,He as l,Ge as p,G as s,F as t};
