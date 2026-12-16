import{d as V}from"./chunk-realisasi-data-D0HoiAY5.js";const k=l=>{if(l==null)return"";if(typeof l=="object")try{return JSON.stringify(l)}catch{return""}return String(l)},Pe=l=>{if(l===void 0)return null;let t=JSON.parse(JSON.stringify(l,(a,i)=>{if(i===void 0)return null;if(!(a==="rawSummaryTable"||a==="rawTicketTable")){if(Array.isArray(i))return i.map(o=>Array.isArray(o)?o.join(" | "):o);if(typeof i=="string"){const o=i.trim(),s=o.startsWith("http://")||o.startsWith("https://");if(o.startsWith("data:")||o.startsWith("blob:")||!s&&o.length>500||o.length>3e3)return""}return i}}));try{if(Array.isArray(t.bankRows)&&t.bankRows.length>400){const a=JSON.stringify(t);if(a.length>9e5){console.warn(`Firestore payload besar (${a.length} bytes). Memangkas baris pending lama untuk mencegah penolakan...`);const i=t.bankRows.filter(s=>s.status==="matched"||s.status==="linked"),o=t.bankRows.filter(s=>s.status!=="matched"&&s.status!=="linked");t.bankRows=[...i,...o.slice(-250)]}}}catch(a){console.warn("sanitizeForFirestore size guard warning:",a)}return t};function P(l,t=0){if(t>20)return"";const a=Number(l);if(isNaN(a)||!isFinite(a))return"";let i=Math.floor(Math.abs(a));if(i===0)return"nol";const o=["","satu","dua","tiga","empat","lima","enam","tujuh","delapan","sembilan","sepuluh","sebelas"];let s=0,d="";if(i<12)return o[i];if(i<20)return P(i-10,t+1)+" belas";if(i<100){s=Math.floor(i/10),d=o[s]+" puluh";let n=i%10;return n>0?d+" "+P(n,t+1):d}else if(i<200){let n=i-100;return n>0?"seratus "+P(n,t+1):"seratus"}else if(i<1e3){s=Math.floor(i/100),d=o[s]+" ratus";let n=i%100;return n>0?d+" "+P(n,t+1):d}else if(i<2e3){let n=i-1e3;return n>0?"seribu "+P(n,t+1):"seribu"}else if(i<1e6){s=Math.floor(i/1e3),d=P(s,t+1)+" ribu";let n=i%1e3;return n>0?d+" "+P(n,t+1):d}else if(i<1e9){s=Math.floor(i/1e6),d=P(s,t+1)+" juta";let n=i%1e6;return n>0?d+" "+P(n,t+1):d}else if(i<1e12){s=Math.floor(i/1e9),d=P(s,t+1)+" miliar";let n=i%1e9;return n>0?d+" "+P(n,t+1):d}else if(i<1e15){s=Math.floor(i/1e12),d=P(s,t+1)+" triliun";let n=i%1e12;return n>0?d+" "+P(n,t+1):d}return""}const R=l=>{const t=Number(l);return isNaN(t)||t===0?"0":t.toString().replace(/\B(?=(\d{3})+(?!\d))/g,".")},ne=(l=new Date)=>{const t=l instanceof Date?l:new Date(l);return`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,"0")}-${String(t.getDate()).padStart(2,"0")}`},Fe=l=>l?["Minggu","Senin","Selasa","Rabu","Kamis","Jumat","Sabtu"][new Date(l).getDay()]:"",Ue=l=>l?new Date(l).toLocaleDateString("id-ID",{weekday:"long",year:"numeric",month:"long",day:"numeric"}).replace(",",", tanggal"):"",De=l=>l?new Date(l).toLocaleDateString("id-ID",{weekday:"long",year:"numeric",month:"long",day:"numeric"}):"",le=l=>l?new Date(l).toLocaleDateString("id-ID",{year:"numeric",month:"long",day:"2-digit"}):"",Ce=(l,t,a,i,o,s)=>{let d=`${l}_${t}`;if(a&&(d+=`_susulan_${i}`),o&&(d+=`_date_${o}`),s){let n=0;for(let p=0;p<s.length;p++)n=(n<<5)-n+s.charCodeAt(p),n=n&n;d+=`_note_${Math.abs(n)}`}return d},ge=(l="")=>{const t=String(l).toLowerCase();return/old\s*gate/.test(t)?0:/\bonline\b/.test(t)?1:/\btvm\b|vinding\s*machine|vending\s*machine/.test(t)?2:/new\s*gate/.test(t)?3:99},ke=(l,t={},a={})=>{const i=[];a&&a.dateLabel&&i.push(`Tanggal: ${a.dateLabel}`),a&&a.itemLabel&&i.push(`Pendapatan: ${a.itemLabel}`);const o=i.length>0?`${i.join(`
`)}
`:"";if(l===0)return`${o}Tidak ada transaksi`.trim();let s=`${o}Total Digabungkan: Rp ${R(l)}

Rincian Sumber:
`;return Object.entries(t).map((n,p)=>({entry:n,idx:p,rank:ge(n[0])})).sort((n,p)=>n.rank!==p.rank?n.rank-p.rank:n.idx-p.idx).map(n=>n.entry).forEach(([n,p])=>{s+=`▸ ${n}: Rp ${R(p)}
`}),s.trim()},Ge=l=>{if(!l||typeof l!="string")return"";try{const t=l.replace(/WIB|WITA|WIT/i,"").trim(),a=t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);if(a)return`${a[3]}-${String(a[2]).padStart(2,"0")}-${String(a[1]).padStart(2,"0")}`;const i=t.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);if(i)return`${i[1]}-${String(i[2]).padStart(2,"0")}-${String(i[3]).padStart(2,"0")}`;const o=new Date(t);if(!isNaN(o.getTime())){const s=o.getFullYear(),d=String(o.getMonth()+1).padStart(2,"0"),n=String(o.getDate()).padStart(2,"0");return`${s}-${d}-${n}`}}catch{}return""},se=new TextEncoder,he=(()=>{const l=new Uint32Array(256);for(let t=0;t<256;t++){let a=t;for(let i=0;i<8;i++)a=a&1?3988292384^a>>>1:a>>>1;l[t]=a>>>0}return l})(),xe=l=>{let t=4294967295;for(let a=0;a<l.length;a++)t=he[(t^l[a])&255]^t>>>8;return(t^4294967295)>>>0},S=(l,t,a)=>l.setUint16(t,a&65535,!0),F=(l,t,a)=>l.setUint32(t,a>>>0,!0),me=l=>{const t=l.map(u=>{const m=se.encode(u.name),h=u.content instanceof Uint8Array?u.content:se.encode(String(u.content??""));return{nameBytes:m,dataBytes:h,crc:xe(h)}});let a=0,i=0;t.forEach(u=>{a+=30+u.nameBytes.length+u.dataBytes.length,i+=46+u.nameBytes.length});const o=new Uint8Array(a+i+22),s=new DataView(o.buffer),d=[];let n=0;t.forEach(u=>{d.push(n),F(s,n,67324752),S(s,n+4,20),S(s,n+6,2048),S(s,n+8,0),S(s,n+10,0),S(s,n+12,33),F(s,n+14,u.crc),F(s,n+18,u.dataBytes.length),F(s,n+22,u.dataBytes.length),S(s,n+26,u.nameBytes.length),S(s,n+28,0),o.set(u.nameBytes,n+30),o.set(u.dataBytes,n+30+u.nameBytes.length),n+=30+u.nameBytes.length+u.dataBytes.length});const p=n;return t.forEach((u,m)=>{F(s,n,33639248),S(s,n+4,20),S(s,n+6,20),S(s,n+8,2048),S(s,n+10,0),S(s,n+12,0),S(s,n+14,33),F(s,n+16,u.crc),F(s,n+20,u.dataBytes.length),F(s,n+24,u.dataBytes.length),S(s,n+28,u.nameBytes.length),S(s,n+30,0),S(s,n+32,0),S(s,n+34,0),S(s,n+36,0),F(s,n+38,0),F(s,n+42,d[m]),o.set(u.nameBytes,n+46),n+=46+u.nameBytes.length}),F(s,n,101010256),S(s,n+4,0),S(s,n+6,0),S(s,n+8,t.length),S(s,n+10,t.length),F(s,n+12,i),F(s,n+16,p),S(s,n+20,0),o},re=(l="")=>String(l??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;"),U=l=>{let t=l,a="";for(;t>0;){const i=(t-1)%26;a=String.fromCharCode(65+i)+a,t=Math.floor((t-1)/26)}return a},ye=(l="Sheet1")=>String(l||"Sheet1").replace(/[\\/?*[\]:]/g," ").trim().substring(0,31)||"Sheet1",be={TITLE:1,SUBTITLE:2,HDR_BLUE:3,HDR_YELLOW:4,HDR_GREEN:5,TEXT:6,TEXT_CENTER:7,SUB_HDR:10,GROUP_TEXT:11,GROUP_CENTER:12,GROUP_NUM:13,GROUP_VOL:14,GROUP_PCT:15,NUM:16,VOL:17,PCT:18,NUM_BOLD:19,TOTAL_TEXT:20,TOTAL_NUM:21,TOTAL_PCT:23,SIGN:24,SIGN_BOLD:25,NUM_NEG:26,NUM_POS:27},fe=()=>`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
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
</styleSheet>`,Ae=l=>{const t=(l.colWidths||[]).map((d,n)=>`<col min="${n+1}" max="${n+1}" width="${d}" customWidth="1"/>`).join(""),a=(l.rows||[]).map((d,n)=>{const p=n+1,u=d.height?` ht="${d.height}" customHeight="1"`:"",m=(d.cells||[]).map(h=>{const A=`${U(h.col)}${p}`,$=h.style!==void 0?` s="${h.style}"`:"";if(h.type==="n"){const x=Number(h.value),g=Number.isFinite(x)?x:0;return`<c r="${A}"${$}><v>${g}</v></c>`}return`<c r="${A}"${$} t="inlineStr"><is><t xml:space="preserve">${re(h.value??"")}</t></is></c>`}).join("");return`<row r="${p}"${u}>${m}</row>`}).join(""),i=l.merges||[],o=i.length>0?`<mergeCells count="${i.length}">${i.map(d=>`<mergeCell ref="${d}"/>`).join("")}</mergeCells>`:"",s=l.orientation==="portrait"?"portrait":"landscape";return`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
  <sheetViews><sheetView workbookViewId="0"/></sheetViews>
  <sheetFormatPr defaultRowHeight="18"/>
  ${t?`<cols>${t}</cols>`:""}
  <sheetData>${a}</sheetData>
  ${o}
  <pageMargins left="0.35" right="0.35" top="0.45" bottom="0.45" header="0.2" footer="0.2"/>
  <pageSetup paperSize="9" orientation="${s}" fitToWidth="1" fitToHeight="0"/>
</worksheet>`},Re=(l=[])=>{const t=l.map((n,p)=>({...n,safeName:ye(n.name||`Sheet${p+1}`)})),a=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${t.map((n,p)=>`<Override PartName="/xl/worksheets/sheet${p+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join(`
  `)}
</Types>`,i=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,o=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${t.map((n,p)=>`<sheet name="${re(n.safeName)}" sheetId="${p+1}" r:id="rId${p+1}"/>`).join(`
    `)}
  </sheets>
</workbook>`,s=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${t.map((n,p)=>`<Relationship Id="rId${p+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${p+1}.xml"/>`).join(`
  `)}
  <Relationship Id="rId${t.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,d=[{name:"[Content_Types].xml",content:a},{name:"_rels/.rels",content:i},{name:"xl/workbook.xml",content:o},{name:"xl/_rels/workbook.xml.rels",content:s},{name:"xl/styles.xml",content:fe()},...t.map((n,p)=>({name:`xl/worksheets/sheet${p+1}.xml`,content:Ae(n)}))];return me(d)},e=be,N=(l="")=>String(l??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;"),I=l=>(Number(l)||0).toLocaleString("id-ID"),Z=l=>Math.round(Number(l)||0).toLocaleString("id-ID"),G=l=>`${(Number(l)||0).toFixed(2)}%`,Q=(l="")=>String(l||"Laporan").replace(/[\\/:*?"<>|]/g,"-").replace(/\s+/g," ").trim(),ie=(l={})=>({location:k((l==null?void 0:l.location)||"Jakarta"),dateText:le(ne()),role:k((l==null?void 0:l.leftRole)||"Kepala Seksi Pelayanan dan Informasi"),name:k((l==null?void 0:l.leftName)||"Afriana Pulungan, S.Si., M.AP."),nip:k((l==null?void 0:l.leftNip)||"197304212007012021")}),_=(l,t,a,i)=>{for(let o=t;o<=a;o++)l.push({col:o,type:"s",value:"",style:i})},Te=(l,t)=>{const{meta:a,sheet1:i}=l,o=[],s=[],d=(h,A,$,x=1,g=18)=>{const L=o.length+1,y=[{col:x,type:"s",value:h,style:A}];A!==e.TITLE&&A!==e.SUBTITLE&&A!==e.SIGN&&A!==e.SIGN_BOLD&&_(y,x+1,g,A),o.push({height:$,cells:y}),g>x&&s.push(`${U(x)}${L}:${U(g)}${L}`)};d(`DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${a.periodRangeText}`,e.TITLE,24),d("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN",e.SUBTITLE,18),d("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA",e.SUBTITLE,18),o.push({height:10,cells:[]});const n=o.length+1,p=n+1;o.push({height:24,cells:[{col:1,type:"s",value:"NO.",style:e.HDR_BLUE},{col:2,type:"s",value:"BULAN",style:e.HDR_BLUE},{col:3,type:"s",value:"DEWASA",style:e.HDR_BLUE},{col:4,type:"s",value:"ANAK",style:e.HDR_BLUE},{col:5,type:"s",value:"ROMBONGAN",style:e.HDR_BLUE},{col:6,type:"s",value:"",style:e.HDR_BLUE},{col:7,type:"s",value:"JML PENGUNJUNG",style:e.HDR_BLUE},{col:8,type:"s",value:"KENDARAAN",style:e.HDR_BLUE},{col:9,type:"s",value:"",style:e.HDR_BLUE},{col:10,type:"s",value:"",style:e.HDR_BLUE},{col:11,type:"s",value:"",style:e.HDR_BLUE},{col:12,type:"s",value:"",style:e.HDR_BLUE},{col:13,type:"s",value:"JML KENDARAAN",style:e.HDR_BLUE},{col:14,type:"s",value:"PENDAPATAN RETRIBUSI (Rp.)",style:e.HDR_YELLOW},{col:15,type:"s",value:"KERJA SAMA PIHAK KETIGA (Rp.)",style:e.HDR_YELLOW},{col:16,type:"s",value:"JASA GIRO (Rp.)",style:e.HDR_YELLOW},{col:17,type:"s",value:"PENGEMBANGAN USAHA (Rp.)",style:e.HDR_YELLOW},{col:18,type:"s",value:"TOTAL PENDAPATAN (Rp.)",style:e.HDR_GREEN}]}),o.push({height:20,cells:[{col:1,type:"s",value:"",style:e.HDR_BLUE},{col:2,type:"s",value:"",style:e.HDR_BLUE},{col:3,type:"s",value:"",style:e.HDR_BLUE},{col:4,type:"s",value:"",style:e.HDR_BLUE},{col:5,type:"s",value:"DEWASA",style:e.HDR_BLUE},{col:6,type:"s",value:"ANAK",style:e.HDR_BLUE},{col:7,type:"s",value:"",style:e.HDR_BLUE},{col:8,type:"s",value:"GOL I",style:e.HDR_BLUE},{col:9,type:"s",value:"GOL II",style:e.HDR_BLUE},{col:10,type:"s",value:"GOL III",style:e.HDR_BLUE},{col:11,type:"s",value:"MOTOR",style:e.HDR_BLUE},{col:12,type:"s",value:"SEPEDA",style:e.HDR_BLUE},{col:13,type:"s",value:"",style:e.HDR_BLUE},{col:14,type:"s",value:"",style:e.HDR_YELLOW},{col:15,type:"s",value:"",style:e.HDR_YELLOW},{col:16,type:"s",value:"",style:e.HDR_YELLOW},{col:17,type:"s",value:"",style:e.HDR_YELLOW},{col:18,type:"s",value:"",style:e.HDR_GREEN}]}),[1,2,3,4,7,13,14,15,16,17,18].forEach(h=>{const A=U(h);s.push(`${A}${n}:${A}${p}`)}),s.push(`E${n}:F${n}`),s.push(`H${n}:L${n}`),i.rows.forEach(h=>{o.push({height:19,cells:[{col:1,type:"n",value:h.no,style:e.TEXT_CENTER},{col:2,type:"s",value:h.bulan,style:e.TEXT},{col:3,type:"n",value:h.dewasa,style:e.NUM},{col:4,type:"n",value:h.anak,style:e.NUM},{col:5,type:"n",value:h.rombDewasa,style:e.NUM},{col:6,type:"n",value:h.rombAnak,style:e.NUM},{col:7,type:"n",value:h.jmlPengunjung,style:e.NUM_BOLD},{col:8,type:"n",value:h.gol1,style:e.NUM},{col:9,type:"n",value:h.gol2,style:e.NUM},{col:10,type:"n",value:h.gol3,style:e.NUM},{col:11,type:"n",value:h.motor,style:e.NUM},{col:12,type:"n",value:h.sepeda,style:e.NUM},{col:13,type:"n",value:h.jmlKendaraan,style:e.NUM_BOLD},{col:14,type:"n",value:h.pendapatanRetribusi,style:e.NUM},{col:15,type:"n",value:h.kerjasama,style:e.NUM},{col:16,type:"n",value:h.jasaGiro,style:e.NUM},{col:17,type:"n",value:h.pengembanganUsaha,style:e.NUM},{col:18,type:"n",value:h.totalPendapatan,style:e.NUM_BOLD}]})});const u=i.totals,m=o.length+1;return o.push({height:22,cells:[{col:1,type:"s",value:"JUMLAH",style:e.TOTAL_TEXT},{col:2,type:"s",value:"",style:e.TOTAL_TEXT},{col:3,type:"n",value:u.dewasa,style:e.TOTAL_NUM},{col:4,type:"n",value:u.anak,style:e.TOTAL_NUM},{col:5,type:"n",value:u.rombDewasa,style:e.TOTAL_NUM},{col:6,type:"n",value:u.rombAnak,style:e.TOTAL_NUM},{col:7,type:"n",value:u.jmlPengunjung,style:e.TOTAL_NUM},{col:8,type:"n",value:u.gol1,style:e.TOTAL_NUM},{col:9,type:"n",value:u.gol2,style:e.TOTAL_NUM},{col:10,type:"n",value:u.gol3,style:e.TOTAL_NUM},{col:11,type:"n",value:u.motor,style:e.TOTAL_NUM},{col:12,type:"n",value:u.sepeda,style:e.TOTAL_NUM},{col:13,type:"n",value:u.jmlKendaraan,style:e.TOTAL_NUM},{col:14,type:"n",value:u.pendapatanRetribusi,style:e.TOTAL_NUM},{col:15,type:"n",value:u.kerjasama,style:e.TOTAL_NUM},{col:16,type:"n",value:u.jasaGiro,style:e.TOTAL_NUM},{col:17,type:"n",value:u.pengembanganUsaha,style:e.TOTAL_NUM},{col:18,type:"n",value:u.totalPendapatan,style:e.TOTAL_NUM}]}),s.push(`A${m}:B${m}`),o.push({height:14,cells:[]}),d(`${t.location}, ${t.dateText}`,e.SIGN,17,14,18),d(t.role,e.SIGN,17,14,18),d("Unit Pengelola Taman Margasatwa Ragunan",e.SIGN,17,14,18),d("Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,",e.SIGN,17,14,18),o.push({height:42,cells:[]}),d(t.name,e.SIGN_BOLD,17,14,18),d(`NIP ${t.nip}`,e.SIGN,17,14,18),{name:a.sheet1Name,orientation:"landscape",colWidths:[5,14,11,11,10,10,14,9,9,11,11,10,14,18,18,15,18,20],rows:o,merges:s}},Ne=(l,t,{includeMonthlyCols:a=!0}={})=>{const{meta:i,sheet2:o}=l,s=[],d=[],n=a?22:10,p=(b,f,H,v=1,D=n)=>{const T=s.length+1,E=[{col:v,type:"s",value:b,style:f}];f!==e.TITLE&&f!==e.SUBTITLE&&f!==e.SIGN&&f!==e.SIGN_BOLD&&_(E,v+1,D,f),s.push({height:H,cells:E}),D>v&&d.push(`${U(v)}${T}:${U(D)}${T}`)};p(`DATA REALISASI PENDAPATAN DARI ${i.periodRangeSheet2}`,e.TITLE,24,1,10),p("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA",e.SUBTITLE,18,1,10),p("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA",e.SUBTITLE,18,1,10),s.push({height:10,cells:[]});const u=s.length+1,m=u+1,h=[{col:1,type:"s",value:"KODE REKENING",style:e.HDR_BLUE},{col:2,type:"s",value:"NO",style:e.HDR_BLUE},{col:3,type:"s",value:"URAIAN",style:e.HDR_BLUE},{col:4,type:"s",value:"RENCANA",style:e.HDR_BLUE},{col:5,type:"s",value:"",style:e.HDR_BLUE},{col:6,type:"s",value:"REALISASI",style:e.HDR_YELLOW},{col:7,type:"s",value:"",style:e.HDR_YELLOW},{col:8,type:"s",value:"KURANG / LEBIH",style:e.HDR_BLUE},{col:9,type:"s",value:"",style:e.HDR_BLUE},{col:10,type:"s",value:"%",style:e.HDR_YELLOW}],A=[{col:1,type:"s",value:"",style:e.HDR_BLUE},{col:2,type:"s",value:"",style:e.HDR_BLUE},{col:3,type:"s",value:"",style:e.HDR_BLUE},{col:4,type:"s",value:"( Rp. )",style:e.HDR_BLUE},{col:5,type:"s",value:"Volume",style:e.HDR_BLUE},{col:6,type:"s",value:"( Rp. )",style:e.HDR_YELLOW},{col:7,type:"s",value:"Volume",style:e.HDR_YELLOW},{col:8,type:"s",value:"( Rp. )",style:e.HDR_BLUE},{col:9,type:"s",value:"Volume",style:e.HDR_BLUE},{col:10,type:"s",value:"",style:e.HDR_YELLOW}];a&&V.forEach((b,f)=>{h.push({col:11+f,type:"s",value:b.toUpperCase(),style:e.HDR_BLUE}),A.push({col:11+f,type:"s",value:"( Rp. )",style:e.HDR_BLUE})}),s.push({height:22,cells:h}),s.push({height:18,cells:A}),[1,2,3,10].forEach(b=>{const f=U(b);d.push(`${f}${u}:${f}${m}`)}),d.push(`D${u}:E${u}`),d.push(`F${u}:G${u}`),d.push(`H${u}:I${u}`);const $=({kode:b,no:f,name:H,rencanaRp:v,rencanaVol:D,realisasiRp:T,realisasiVol:E,selisihRp:W,selisihVol:X,persen:O,monthlyRp:M,hasVol:B=!0,variant:J="item"})=>{const C=J==="group",z=C?e.GROUP_TEXT:e.TEXT,K=C?e.GROUP_CENTER:e.TEXT_CENTER,Y=C?e.GROUP_NUM:e.NUM,q=C?e.GROUP_VOL:e.VOL,de=C?e.GROUP_PCT:e.PCT,pe=C?e.GROUP_NUM:W<0?e.NUM_NEG:e.NUM_POS,oe=[{col:1,type:"s",value:b||"",style:z},{col:2,type:"s",value:f||"",style:K},{col:3,type:"s",value:H||"",style:z},{col:4,type:"n",value:v||0,style:Y},B?{col:5,type:"n",value:D||0,style:q}:{col:5,type:"s",value:"-",style:K},{col:6,type:"n",value:T||0,style:Y},B?{col:7,type:"n",value:E||0,style:q}:{col:7,type:"s",value:"-",style:K},{col:8,type:"n",value:W||0,style:pe},B?{col:9,type:"n",value:X||0,style:q}:{col:9,type:"s",value:"-",style:K},{col:10,type:"n",value:Number((O||0).toFixed(2)),style:de}];a&&(M||Array(12).fill(0)).forEach((ce,ue)=>{oe.push({col:11+ue,type:"n",value:ce||0,style:Y})}),s.push({height:C?21:19,cells:oe})};$({kode:"4.1.02.02",no:"A",name:"Pendapatan Retribusi Jasa Usaha",...o.retribusiTotal,hasVol:!0,variant:"group"}),o.retribusiGroups.forEach(b=>{$({kode:b.kode,no:b.no,name:b.name,...b,hasVol:!0,variant:"group"}),b.items.forEach(f=>{if(f.sectionLabel){const H=s.length+1,v=[{col:1,type:"s",value:"",style:e.SUB_HDR},{col:2,type:"s",value:"",style:e.SUB_HDR},{col:3,type:"s",value:f.sectionLabel,style:e.SUB_HDR}];_(v,4,n,e.SUB_HDR),s.push({height:18,cells:v}),d.push(`C${H}:${U(n)}${H}`)}if(f.subGroupLabel){const H=s.length+1,v=[{col:1,type:"s",value:"",style:e.SUB_HDR},{col:2,type:"s",value:"",style:e.SUB_HDR},{col:3,type:"s",value:f.subGroupLabel,style:e.SUB_HDR}];_(v,4,n,e.SUB_HDR),s.push({height:18,cells:v}),d.push(`C${H}:${U(n)}${H}`)}$({kode:f.subKode,no:f.no,name:f.name,...f,hasVol:f.tarif>0,variant:"item"})})}),o.bludGroups.forEach(b=>{$({kode:b.kode,no:b.letter,name:b.name,...b,hasVol:!1,variant:"group"})});const x=o.grandTotal,g=s.length+1,L=[{col:1,type:"s",value:"JUMLAH PENDAPATAN BLUD",style:e.TOTAL_TEXT},{col:2,type:"s",value:"",style:e.TOTAL_TEXT},{col:3,type:"s",value:"",style:e.TOTAL_TEXT},{col:4,type:"n",value:x.rencanaRp,style:e.TOTAL_NUM},{col:5,type:"s",value:"",style:e.TOTAL_TEXT},{col:6,type:"n",value:x.realisasiRp,style:e.TOTAL_NUM},{col:7,type:"s",value:"",style:e.TOTAL_TEXT},{col:8,type:"n",value:x.selisihRp,style:e.TOTAL_NUM},{col:9,type:"s",value:"",style:e.TOTAL_TEXT},{col:10,type:"n",value:Number((x.persen||0).toFixed(2)),style:e.TOTAL_PCT}];a&&x.monthlyRp.forEach((b,f)=>{L.push({col:11+f,type:"n",value:b||0,style:e.TOTAL_NUM})}),s.push({height:24,cells:L}),d.push(`A${g}:C${g}`),s.push({height:14,cells:[]}),p(`${t.location}, ${t.dateText}`,e.SIGN,17,6,10),p(t.role,e.SIGN,17,6,10),p("Unit Pengelola Taman Margasatwa Ragunan",e.SIGN,17,6,10),p("Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,",e.SIGN,17,6,10),s.push({height:42,cells:[]}),p(t.name,e.SIGN_BOLD,17,6,10),p(`NIP ${t.nip}`,e.SIGN,17,6,10);const y=[18,5,42,18,12,18,12,18,12,9],w=a?Array(12).fill(15):[];return{name:i.sheet2Name,orientation:"landscape",colWidths:[...y,...w],rows:s,merges:d}},Se=(l,t)=>{const{meta:a,sheet3:i}=l,o=[],s=[],d=(h,A,$,x=1,g=6)=>{const L=o.length+1,y=[{col:x,type:"s",value:h,style:A}];A!==e.TITLE&&A!==e.SUBTITLE&&A!==e.SIGN&&A!==e.SIGN_BOLD&&_(y,x+1,g,A),o.push({height:$,cells:y}),g>x&&s.push(`${U(x)}${L}:${U(g)}${L}`)};d("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN",e.TITLE,22),d(`REALISASI PENDAPATAN ${a.periodRangeText}`,e.SUBTITLE,18),o.push({height:10,cells:[]}),o.push({height:24,cells:[{col:1,type:"s",value:"NO",style:e.HDR_BLUE},{col:2,type:"s",value:"KODE REKENING",style:e.HDR_BLUE},{col:3,type:"s",value:"URAIAN",style:e.HDR_BLUE},{col:4,type:"s",value:`APBD ${a.year} (Rp.)`,style:e.HDR_BLUE},{col:5,type:"s",value:"REALISASI (Rp.)",style:e.HDR_YELLOW},{col:6,type:"s",value:"%",style:e.HDR_YELLOW}]});const n=i.retribusiSummary;o.push({height:21,cells:[{col:1,type:"s",value:n.no,style:e.GROUP_CENTER},{col:2,type:"s",value:n.kode,style:e.GROUP_TEXT},{col:3,type:"s",value:n.name,style:e.GROUP_TEXT},{col:4,type:"n",value:n.apbd,style:e.GROUP_NUM},{col:5,type:"n",value:n.realisasi,style:e.GROUP_NUM},{col:6,type:"n",value:Number((n.persen||0).toFixed(2)),style:e.GROUP_PCT}]}),i.retribusiRows.forEach(h=>{o.push({height:22,cells:[{col:1,type:"s",value:h.no,style:e.TEXT_CENTER},{col:2,type:"s",value:h.kode,style:e.TEXT},{col:3,type:"s",value:h.name,style:e.TEXT},{col:4,type:"n",value:h.apbd,style:e.NUM},{col:5,type:"n",value:h.realisasi,style:e.NUM},{col:6,type:"n",value:Number((h.persen||0).toFixed(2)),style:e.PCT}]})});const p=i.bludSummary;o.push({height:21,cells:[{col:1,type:"s",value:p.no,style:e.GROUP_CENTER},{col:2,type:"s",value:p.kode,style:e.GROUP_TEXT},{col:3,type:"s",value:p.name,style:e.GROUP_TEXT},{col:4,type:"n",value:p.apbd,style:e.GROUP_NUM},{col:5,type:"n",value:p.realisasi,style:e.GROUP_NUM},{col:6,type:"n",value:Number((p.persen||0).toFixed(2)),style:e.GROUP_PCT}]}),i.bludRows.forEach(h=>{o.push({height:21,cells:[{col:1,type:"s",value:h.no,style:e.TEXT_CENTER},{col:2,type:"s",value:h.kode,style:e.TEXT},{col:3,type:"s",value:h.name,style:e.TEXT},{col:4,type:"n",value:h.apbd,style:e.NUM},{col:5,type:"n",value:h.realisasi,style:e.NUM},{col:6,type:"n",value:Number((h.persen||0).toFixed(2)),style:e.PCT}]})});const u=i.total,m=o.length+1;return o.push({height:24,cells:[{col:1,type:"s",value:"TOTAL",style:e.TOTAL_TEXT},{col:2,type:"s",value:"",style:e.TOTAL_TEXT},{col:3,type:"s",value:"",style:e.TOTAL_TEXT},{col:4,type:"n",value:u.apbd,style:e.TOTAL_NUM},{col:5,type:"n",value:u.realisasi,style:e.TOTAL_NUM},{col:6,type:"n",value:Number((u.persen||0).toFixed(2)),style:e.TOTAL_PCT}]}),s.push(`A${m}:C${m}`),o.push({height:16,cells:[]}),d(`${t.location}, ${t.dateText}`,e.SIGN,17,4,6),d(t.role,e.SIGN,17,4,6),d("Unit Pengelola Taman Margasatwa Ragunan",e.SIGN,17,4,6),o.push({height:42,cells:[]}),d(t.name,e.SIGN_BOLD,17,4,6),d(`NIP ${t.nip}`,e.SIGN,17,4,6),{name:a.sheet3Name,orientation:"portrait",colWidths:[6,22,48,20,20,10],rows:o,merges:s}},ae=(l,t)=>{const a=(t==null?void 0:t.meta)||{},i=a.periodRangeText||a.year||"2026";return Q(l==="sheet1"?`REALISASI Sheet1 ${a.sheet1Name||"TH"} (${i})`:l==="sheet2"?`REALISASI Sheet2 ${a.sheet2Name||"Rincian"} (${i})`:`REALISASI Sheet3 Ringkasan APBD (${i})`)},Ie=(l,t,a={},{includeMonthlyCols:i=!0}={})=>{if(!t)return null;const o=ie(a);let s=null;return l==="sheet1"?s=Te(t,o):l==="sheet2"?s=Ne(t,o,{includeMonthlyCols:i}):s=Se(t,o),Re([s])},Oe=(l,t,a={},i={includeMonthlyCols:!0})=>{const o=Ie(l,t,a,i);if(!o)return;const s=new Blob([o],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),d=URL.createObjectURL(s),n=document.createElement("a");n.href=d,n.download=`${ae(l,t)}.xlsx`,document.body.appendChild(n),n.click(),document.body.removeChild(n),setTimeout(()=>URL.revokeObjectURL(d),1e3)},ee=(l,{showDinas:t=!0}={})=>`
  <div style="display:flex;justify-content:flex-end;margin-top:20px;padding-right:12px;padding-bottom:10px;page-break-inside:avoid;">
    <div style="text-align:center;min-width:250px;font-size:10px;line-height:1.5;color:#0f172a;">
      <div>${N(l.location)}, ${N(l.dateText)}</div>
      <div style="font-weight:700;">${N(l.role)}</div>
      <div>Unit Pengelola Taman Margasatwa Ragunan</div>
      ${t?"<div>Dinas Pertamanan dan Hutan Kota Provinsi DKI Jakarta,</div>":""}
      <div style="height:52px;"></div>
      <div>
        <span style="font-weight:700;display:inline-block;border-bottom:1px solid #0f172a;padding-bottom:2px;margin-bottom:4px;">${N(l.name)}</span>
      </div>
      <div style="font-size:9.5px;">NIP ${N(l.nip)}</div>
    </div>
  </div>
`,Le=(l,t,a={},{includeMonthlyCols:i=!1}={})=>{const{meta:o,sheet1:s,sheet2:d,sheet3:n}=t,p=ie(a),u=`
    font-family: Arial, Helvetica, sans-serif;
    color: #0f172a;
    background: #ffffff;
    box-sizing: border-box;
  `;if(l==="sheet1"){const g=s.totals,L=s.rows.map(y=>`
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
      <div style="${u}width:1020px;padding:12px 14px 16px 14px;">
        <div style="text-align:center;margin-bottom:12px;line-height:1.45;">
          <div style="font-size:12.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.2px;">DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${N(o.periodRangeText)}</div>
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
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.dewasa)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.anak)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.rombDewasa)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.rombAnak)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.jmlPengunjung)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.gol1)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.gol2)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.gol3)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.motor)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.sepeda)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${I(g.jmlKendaraan)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(g.pendapatanRetribusi)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(g.kerjasama)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(g.jasaGiro)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(g.pengembanganUsaha)}</td>
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${R(g.totalPendapatan)}</td>
            </tr>
          </tbody>
        </table>
        ${ee(p,{showDinas:!0})}
      </div>
    `}if(l==="sheet2"){const g=i?22:10,L=i?"1440px":"1020px",y=i?"7.2px":"8.5px",w=(T,{kode:E,no:W,name:X,hasVol:O=!0,isGroup:M=!1})=>{const B=M?"background:#e8f0fe;font-weight:700;":"",J=M?"":T.selisihRp<0?"color:#b91c1c;":"color:#047857;",C=i?(T.monthlyRp||Array(12).fill(0)).map(z=>`<td style="border:1px solid #94a3b8;padding:2.5px 3px;text-align:right;${B}">${R(z)}</td>`).join(""):"";return`
        <tr style="page-break-inside:avoid;">
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;${B}">${N(E||"")}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 3px;text-align:center;${B}">${N(W||"")}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;${B}">${N(X||"")}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${B}">${R(T.rencanaRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${B}">${O?Z(T.rencanaVol):"-"}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${B}">${R(T.realisasiRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${B}">${O?Z(T.realisasiVol):"-"}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${B}${J}">${R(T.selisihRp)}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${B}">${O?Z(T.selisihVol):"-"}</td>
          <td style="border:1px solid #94a3b8;padding:2.5px 4px;text-align:right;${B}">${G(T.persen)}</td>
          ${C}
        </tr>`},b=[];b.push(w(d.retribusiTotal,{kode:"4.1.02.02",no:"A",name:"Pendapatan Retribusi Jasa Usaha",hasVol:!0,isGroup:!0})),d.retribusiGroups.forEach(T=>{b.push(w(T,{kode:T.kode,no:T.no,name:T.name,hasVol:!0,isGroup:!0})),T.items.forEach(E=>{E.sectionLabel&&b.push(`<tr><td colspan="2" style="border:1px solid #94a3b8;background:#f8fafc;"></td><td colspan="${g-2}" style="border:1px solid #94a3b8;padding:2.5px 4px;font-weight:700;font-style:italic;background:#f8fafc;">${N(E.sectionLabel)}</td></tr>`),E.subGroupLabel&&b.push(`<tr><td colspan="2" style="border:1px solid #94a3b8;background:#f8fafc;"></td><td colspan="${g-2}" style="border:1px solid #94a3b8;padding:2.5px 4px;font-style:italic;background:#f8fafc;">${N(E.subGroupLabel)}</td></tr>`),b.push(w(E,{kode:E.subKode,no:E.no,name:E.name,hasVol:E.tarif>0,isGroup:!1}))})}),d.bludGroups.forEach(T=>{b.push(w(T,{kode:T.kode,no:T.letter,name:T.name,hasVol:!1,isGroup:!0}))});const f=d.grandTotal,H=i?f.monthlyRp.map(T=>`<td style="border:1px solid #64748b;padding:3.5px 3px;text-align:right;">${R(T)}</td>`).join(""):"",v=i?V.map(T=>`<th style="border:1px solid #64748b;border-bottom:none;padding:4px 3px 1px 3px;background:#dce6f1;text-align:center;">${T.toUpperCase()}</th>`).join(""):"",D=i?V.map(()=>'<th style="border:1px solid #64748b;border-top:none;padding:1px 3px 4px 3px;background:#dce6f1;text-align:center;font-weight:600;">(Rp.)</th>').join(""):"";return`
      <div style="${u}width:${L};padding:10px 14px 16px 14px;">
        <div style="text-align:center;margin-bottom:10px;line-height:1.45;">
          <div style="font-size:12.5px;font-weight:800;text-transform:uppercase;">DATA REALISASI PENDAPATAN DARI ${N(o.periodRangeSheet2)}</div>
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
              <td style="border:1px solid #64748b;padding:4px;text-align:right;">${G(f.persen)}</td>
              ${H}
            </tr>
          </tbody>
        </table>
        ${ee(p,{showDinas:!0})}
      </div>
    `}const m=n.retribusiSummary,h=n.bludSummary,A=n.total,$=n.retribusiRows.map(g=>`
    <tr>
      <td style="border:1px solid #94a3b8;padding:6px 5px;text-align:center;">${N(g.no)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;font-family:monospace;">${N(g.kode)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;">${N(g.name)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;">${R(g.apbd)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:600;">${R(g.realisasi)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:700;">${G(g.persen)}</td>
    </tr>`).join(""),x=n.bludRows.map(g=>`
    <tr>
      <td style="border:1px solid #94a3b8;padding:6px 5px;text-align:center;">${N(g.no)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;font-family:monospace;">${N(g.kode)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;">${N(g.name)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;">${R(g.apbd)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:600;">${R(g.realisasi)}</td>
      <td style="border:1px solid #94a3b8;padding:6px 6px;text-align:right;font-weight:700;">${G(g.persen)}</td>
    </tr>`).join("");return`
    <div style="${u}width:690px;padding:12px 14px 18px 14px;">
      <div style="text-align:center;margin-bottom:14px;line-height:1.45;">
        <div style="font-size:13px;font-weight:800;text-transform:uppercase;">UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN</div>
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#1e293b;">REALISASI PENDAPATAN ${N(o.periodRangeText)}</div>
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:9.5px;line-height:1.35;">
        <thead>
          <tr style="background:#dce6f1;font-weight:700;">
            <th style="border:1px solid #64748b;padding:7px 4px;width:28px;text-align:center;">NO</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:116px;text-align:left;">KODE REKENING</th>
            <th style="border:1px solid #64748b;padding:7px 6px;text-align:left;">URAIAN</th>
            <th style="border:1px solid #64748b;padding:7px 6px;width:100px;text-align:right;">APBD ${o.year}</th>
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
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${G(m.persen)}</td>
          </tr>
          ${$}
          <tr style="background:#e8f0fe;font-weight:700;">
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:center;">${N(h.no)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;font-family:monospace;">${N(h.kode)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;">${N(h.name)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${R(h.apbd)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${R(h.realisasi)}</td>
            <td style="border:1px solid #64748b;padding:6px 6px;text-align:right;">${G(h.persen)}</td>
          </tr>
          ${x}
          <tr style="background:#d1fae5;font-weight:800;">
            <td colspan="3" style="border:1px solid #64748b;padding:7px 6px;text-align:center;">TOTAL</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${R(A.apbd)}</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${R(A.realisasi)}</td>
            <td style="border:1px solid #64748b;padding:7px 6px;text-align:right;">${G(A.persen)}</td>
          </tr>
        </tbody>
      </table>
      ${ee(p,{showDinas:!1})}
    </div>
  `},_e=async(l,t,a={},{includeMonthlyCols:i=!1}={})=>{if(!t||typeof document>"u")return;const o=Le(l,t,a,{includeMonthlyCols:i}),s=`${ae(l,t)}.pdf`,d=l==="sheet3",n=l==="sheet2"&&i?"a3":"a4",p=d?690:l==="sheet2"&&i?1440:1020;if(typeof window<"u"&&typeof window.html2pdf=="function"){const $=window.scrollX||window.pageXOffset||0,x=window.scrollY||window.pageYOffset||0,g=document.createElement("div");g.id="tmr-pdf-veil",g.setAttribute("data-html2canvas-ignore","true"),g.style.cssText="position:fixed;inset:0;z-index:999998;background:rgba(15,23,42,0.55);display:flex;align-items:center;justify-content:center;pointer-events:auto;";const L=document.createElement("div");L.style.cssText="background:#0f172a;color:#ffffff;font-family:Arial,sans-serif;font-size:13px;font-weight:700;padding:12px 20px;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,0.35);",L.textContent="Sedang membuat dokumen PDF, mohon tunggu...",g.appendChild(L);const y=document.createElement("div");y.style.cssText=`position:absolute;top:0;left:0;z-index:999997;background:#ffffff;width:${p}px;margin:0;padding:0;box-sizing:border-box;`,y.innerHTML=o,document.body.appendChild(y),document.body.appendChild(g);try{window.scrollTo(0,0),await new Promise(v=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(v,100))));const w=y.firstElementChild||y,b=w.getBoundingClientRect(),f=Math.ceil(b.width||p),H=Math.ceil(b.height||w.scrollHeight||800);await window.html2pdf().set({margin:[8,8,8,8],filename:s,image:{type:"jpeg",quality:.98},html2canvas:{scale:2,useCORS:!0,backgroundColor:"#ffffff",scrollX:0,scrollY:0,x:0,y:0,width:f,height:H,windowWidth:f+40,windowHeight:H+40,onclone:v=>{const D=v.getElementById("tmr-pdf-veil");D&&D.remove()}},jsPDF:{unit:"mm",format:n,orientation:d?"portrait":"landscape"},pagebreak:{mode:["css","legacy"]}}).from(w).save()}finally{g.parentNode&&g.parentNode.removeChild(g),y.parentNode&&y.parentNode.removeChild(y),window.scrollTo($,x)}return}const u=window.open("","_blank","noopener,noreferrer");if(!u){alert("Popup diblokir browser. Izinkan popup atau tunggu pustaka PDF selesai dimuat.");return}u.opener=null;const m=u.document;m.title=s;const h=m.createElement("style");h.textContent=`@page { size: ${n.toUpperCase()} ${d?"portrait":"landscape"}; margin: 8mm; } body { margin: 0; font-family: Arial, sans-serif; }`,m.head.appendChild(h);const A=m.createElement("div");A.innerHTML=o,m.body.appendChild(A),setTimeout(()=>{u.focus(),u.print()},250)},j=(l="")=>String(l??"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;"),te=(l="Sheet")=>String(l||"Sheet").replace(/[\\/?*[\]:]/g," ").trim().substring(0,31)||"Sheet",r=(l,t="Text",a=0,i=0,o=null)=>{const s=[];return o&&s.push(`ss:Index="${o}"`),t&&s.push(`ss:StyleID="${t}"`),a>0&&s.push(`ss:MergeAcross="${a}"`),i>0&&s.push(`ss:MergeDown="${i}"`),`<Cell${s.length?" "+s.join(" "):""}><Data ss:Type="String">${j(l)}</Data></Cell>`},c=(l,t="Num",a=0,i=0,o=null)=>{const s=Number(l)||0,d=[];return o&&d.push(`ss:Index="${o}"`),t&&d.push(`ss:StyleID="${t}"`),a>0&&d.push(`ss:MergeAcross="${a}"`),i>0&&d.push(`ss:MergeDown="${i}"`),`<Cell${d.length?" "+d.join(" "):""}><Data ss:Type="Number">${s}</Data></Cell>`},ve=()=>`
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
`,$e=(l,t)=>{const{meta:a,sheet1:i}=l,o=i.totals,s=[];s.push(`<Row ss:Height="20">${r(`DATA JUMLAH PENGUNJUNG DAN REALISASI PENDAPATAN DARI ${a.periodRangeText}`,"Title",17)}</Row>`),s.push(`<Row ss:Height="18">${r("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN","SubTitle",17)}</Row>`),s.push(`<Row ss:Height="18">${r("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA","SubTitle",17)}</Row>`),s.push('<Row ss:Height="10"></Row>'),s.push('<Row ss:Height="24">'+r("NO.","Hdr",0,1)+r("BULAN","Hdr",0,1)+r("DEWASA","Hdr",0,1)+r("ANAK","Hdr",0,1)+r("ROMBONGAN","Hdr",1,0)+r("JUMLAH PENGUNJUNG","Hdr",0,1)+r("KENDARAAN","Hdr",4,0)+r("JUMLAH KENDARAAN","Hdr",0,1)+r("PENDAPATAN RETRIBUSI (Rp.)","HdrYellow",0,1)+r("KERJA SAMA PIHAK KETIGA","HdrYellow",0,1)+r("JASA GIRO","HdrYellow",0,1)+r("PENGEMBANGAN USAHA","HdrYellow",0,1)+r("TOTAL PENDAPATAN (Rp.)","HdrYellow",0,1)+"</Row>"),s.push('<Row ss:Height="20">'+r("DEWASA","Hdr",0,0,5)+r("ANAK","Hdr",0,0,6)+r("GOL I","Hdr",0,0,8)+r("GOL II","Hdr",0,0,9)+r("GOL III","Hdr",0,0,10)+r("MOTOR","Hdr",0,0,11)+r("SEPEDA","Hdr",0,0,12)+"</Row>"),i.rows.forEach(p=>{s.push('<Row ss:Height="18">'+c(p.no,"TextCenter")+r(p.bulan,"Text")+c(p.dewasa,"Num")+c(p.anak,"Num")+c(p.rombDewasa,"Num")+c(p.rombAnak,"Num")+c(p.jmlPengunjung,"NumBold")+c(p.gol1,"Num")+c(p.gol2,"Num")+c(p.gol3,"Num")+c(p.motor,"Num")+c(p.sepeda,"Num")+c(p.jmlKendaraan,"NumBold")+c(p.pendapatanRetribusi,"Num")+c(p.kerjasama,"Num")+c(p.jasaGiro,"Num")+c(p.pengembanganUsaha,"Num")+c(p.totalPendapatan,"NumBold")+"</Row>")}),s.push('<Row ss:Height="22">'+r("J U M L A H","TotalText",1)+c(o.dewasa,"TotalNum")+c(o.anak,"TotalNum")+c(o.rombDewasa,"TotalNum")+c(o.rombAnak,"TotalNum")+c(o.jmlPengunjung,"TotalNum")+c(o.gol1,"TotalNum")+c(o.gol2,"TotalNum")+c(o.gol3,"TotalNum")+c(o.motor,"TotalNum")+c(o.sepeda,"TotalNum")+c(o.jmlKendaraan,"TotalNum")+c(o.pendapatanRetribusi,"TotalNum")+c(o.kerjasama,"TotalNum")+c(o.jasaGiro,"TotalNum")+c(o.pengembanganUsaha,"TotalNum")+c(o.totalPendapatan,"TotalNum")+"</Row>"),s.push('<Row ss:Height="16"></Row>'),s.push(`<Row ss:Height="16">${r(`${t.location}, ${t.dateText}`,"Sign",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r(t.role,"Sign",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r("Unit Pengelola Taman Margasatwa Ragunan","Sign",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r("Dinas Pertamanan dan Hutan Kota","Sign",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r("Provinsi DKI Jakarta,","Sign",3,0,15)}</Row>`),s.push('<Row ss:Height="44"></Row>'),s.push(`<Row ss:Height="16">${r(t.name,"SignBold",3,0,15)}</Row>`),s.push(`<Row ss:Height="16">${r(`NIP ${t.nip}`,"Sign",3,0,15)}</Row>`);const n=[32,90,66,66,62,62,76,52,52,66,66,56,76,108,102,86,98,114].map(p=>`<Column ss:Width="${p}"/>`).join("");return`<Worksheet ss:Name="${j(te(a.sheet1Name))}"><Table>${n}${s.join("")}</Table></Worksheet>`},Ee=(l,t)=>{const{meta:a,sheet2:i}=l,o=[],s=36;o.push(`<Row ss:Height="20">${r(`DATA REALISASI PENDAPATAN DARI ${a.periodRangeSheet2}`,"Title",11)}</Row>`),o.push(`<Row ss:Height="18">${r("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN PROVINSI DKI JAKARTA","SubTitle",11)}</Row>`),o.push(`<Row ss:Height="18">${r("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA","SubTitle",11)}</Row>`),o.push('<Row ss:Height="10"></Row>');let d=r("KODE REKENING","Hdr",0,1)+r("NO","Hdr",0,1)+r("KODE","Hdr",0,1)+r("URAIAN","Hdr",0,1)+r("RENCANA","Hdr",1,0)+r("REALISASI","HdrYellow",1,0)+r("KURANG / LEBIH","Hdr",1,0)+r("%","HdrYellow",0,1)+r("TARIF","Hdr",0,1);V.forEach(x=>{d+=r(`${x} ${String(a.year).slice(-2)}`,"Hdr",1,0)}),o.push(`<Row ss:Height="22">${d}</Row>`);let n=r("( Rp. )","Hdr",0,0,5)+r("Volume","Hdr",0,0,6)+r("( Rp. )","HdrYellow",0,0,7)+r("Volume","HdrYellow",0,0,8)+r("( Rp. )","Hdr",0,0,9)+r("Volume","Hdr",0,0,10);for(let x=0;x<12;x++){const g=13+x*2;n+=r("( Rp. )","Hdr",0,0,g)+r("Vol","Hdr",0,0,g+1)}o.push(`<Row ss:Height="18">${n}</Row>`);const p=(x,g,L="Num",y=!0)=>{let w="";for(let b=0;b<12;b++)w+=c(x[b]||0,L),w+=y?c(g[b]||0,L):r("","TextCenter");return w},u=i.retribusiTotal;o.push('<Row ss:Height="20">'+r("4.1.02.02","GroupHdr")+r("A","GroupHdrCenter")+r("","GroupHdr")+r("Pendapatan Retribusi Jasa Usaha","GroupHdr")+c(u.rencanaRp,"GroupNum")+c(u.rencanaVol,"GroupNum")+c(u.realisasiRp,"GroupNum")+c(u.realisasiVol,"GroupNum")+c(u.selisihRp,"GroupNum")+c(u.selisihVol,"GroupNum")+c(u.persen,"GroupPct")+r("","GroupHdr")+p(u.monthlyRp,u.monthlyVol,"GroupNum",!0)+"</Row>"),i.retribusiGroups.forEach(x=>{o.push('<Row ss:Height="22">'+r(x.kode,"TextBold")+r(x.no,"TextBoldCenter")+r("","TextBold")+r(x.name,"TextBold")+c(x.rencanaRp,"NumBold")+c(x.rencanaVol,"NumBold")+c(x.realisasiRp,"NumBold")+c(x.realisasiVol,"NumBold")+c(x.selisihRp,"NumBold")+c(x.selisihVol,"NumBold")+c(x.persen,"PctBold")+r("","TextBold")+p(x.monthlyRp,x.monthlyVol,"NumBold",!0)+"</Row>"),x.items.forEach(g=>{g.sectionLabel&&o.push(`<Row ss:Height="17">${r("","SubHdr")}${r("","SubHdr")}${r("","SubHdr")}${r(g.sectionLabel,"SubHdr",s-4)}</Row>`),g.subGroupLabel&&o.push(`<Row ss:Height="17">${r("","SubHdr")}${r("","SubHdr")}${r("","SubHdr")}${r(g.subGroupLabel,"SubHdr",s-4)}</Row>`),o.push('<Row ss:Height="18">'+r("","Text")+r(g.no||"","TextCenter")+r(g.subKode||"","TextCenter")+r(g.name,"Text")+c(g.rencanaRp,"Num")+c(g.rencanaVol,"Num")+c(g.realisasiRp,"Num")+c(g.realisasiVol,"Num")+c(g.selisihRp,"Num")+c(g.selisihVol,"Num")+c(g.persen,"Pct")+c(g.tarif,"Num")+p(g.monthlyRp,g.monthlyVol,"Num",!0)+"</Row>")})}),i.bludGroups.forEach(x=>{o.push('<Row ss:Height="20">'+r(x.kode,"GroupHdr")+r(x.letter,"GroupHdrCenter")+r("","GroupHdr")+r(x.name,"GroupHdr")+c(x.rencanaRp,"GroupNum")+r("","GroupHdr")+c(x.realisasiRp,"GroupNum")+r("","GroupHdr")+c(x.selisihRp,"GroupNum")+r("","GroupHdr")+c(x.persen,"GroupPct")+r("","GroupHdr")+p(x.monthlyRp,x.monthlyVol,"GroupNum",!1)+"</Row>")});const m=i.grandTotal;o.push('<Row ss:Height="24">'+r("JUMLAH PENDAPATAN BLUD","TotalText",3)+c(m.rencanaRp,"TotalNum")+r("","TotalText")+c(m.realisasiRp,"TotalNum")+r("","TotalText")+c(m.selisihRp,"TotalNum")+r("","TotalText")+c(m.persen,"TotalPct")+r("","TotalText")+p(m.monthlyRp,m.monthlyVol,"TotalNum",!0)+"</Row>"),o.push('<Row ss:Height="16"></Row>'),o.push(`<Row ss:Height="16">${r(`${t.location}, ${t.dateText}`,"Sign",3,0,9)}</Row>`),o.push(`<Row ss:Height="16">${r(t.role,"Sign",3,0,9)}</Row>`),o.push(`<Row ss:Height="16">${r("Unit Pengelola Taman Margasatwa Ragunan","Sign",3,0,9)}</Row>`),o.push(`<Row ss:Height="16">${r("Dinas Pertamanan dan Hutan Kota","Sign",3,0,9)}</Row>`),o.push(`<Row ss:Height="16">${r("Provinsi DKI Jakarta,","Sign",3,0,9)}</Row>`),o.push('<Row ss:Height="44"></Row>'),o.push(`<Row ss:Height="16">${r(t.name,"SignBold",3,0,9)}</Row>`),o.push(`<Row ss:Height="16">${r(`NIP. ${t.nip}`,"Sign",3,0,9)}</Row>`);const h=[115,28,56,250,98,68,98,68,98,68,52,68],A=Array.from({length:12},()=>[92,56]).flat(),$=[...h,...A].map(x=>`<Column ss:Width="${x}"/>`).join("");return`<Worksheet ss:Name="${j(te(a.sheet2Name))}"><Table>${$}${o.join("")}</Table></Worksheet>`},Be=(l,t)=>{const{meta:a,sheet3:i}=l,o=[];o.push(`<Row ss:Height="20">${r("DATA REALISASI PENDAPATAN","Title",5)}</Row>`),o.push(`<Row ss:Height="18">${r("UNIT PENGELOLA TAMAN MARGASATWA RAGUNAN","SubTitle",5)}</Row>`),o.push(`<Row ss:Height="18">${r("DINAS PERTAMANAN DAN HUTAN KOTA PROVINSI DKI JAKARTA","SubTitle",5)}</Row>`),o.push(`<Row ss:Height="18">${r(a.periodRangeSheet2,"SubTitle",5)}</Row>`),o.push('<Row ss:Height="10"></Row>'),o.push('<Row ss:Height="24">'+r("NO","Hdr")+r("KODE REKENING","Hdr")+r("JENIS RETRIBUSI","Hdr")+r(`APBD ${a.year}`,"Hdr")+r("REALISASI","HdrYellow")+r("%","HdrYellow")+"</Row>");const s=i.retribusiSummary;o.push('<Row ss:Height="20">'+r(s.no,"GroupHdrCenter")+r(s.kode,"GroupHdr")+r(s.name,"GroupHdr")+c(s.apbd,"GroupNum")+c(s.realisasi,"GroupNum")+c(s.persen,"GroupPct")+"</Row>"),i.retribusiRows.forEach(m=>{o.push('<Row ss:Height="22">'+r(m.no,"TextCenter")+r(m.kode,"Text")+r(m.name,"Text")+c(m.apbd,"Num")+c(m.realisasi,"Num")+c(m.persen,"Pct")+"</Row>")});const d=i.bludSummary;o.push('<Row ss:Height="20">'+r(d.no,"GroupHdrCenter")+r(d.kode,"GroupHdr")+r(d.name,"GroupHdr")+c(d.apbd,"GroupNum")+c(d.realisasi,"GroupNum")+c(d.persen,"GroupPct")+"</Row>"),i.bludRows.forEach(m=>{o.push('<Row ss:Height="20">'+r(m.no,"TextCenter")+r(m.kode,"Text")+r(m.name,"Text")+c(m.apbd,"Num")+c(m.realisasi,"Num")+c(m.persen,"Pct")+"</Row>")});const n=i.total;o.push('<Row ss:Height="24">'+r("TOTAL","TotalText",2)+c(n.apbd,"TotalNum")+c(n.realisasi,"TotalNum")+c(n.persen,"TotalPct")+"</Row>"),o.push('<Row ss:Height="16"></Row>'),o.push(`<Row ss:Height="16">${r(`${t.location}, ${t.dateText}`,"Sign",2,0,4)}</Row>`),o.push(`<Row ss:Height="16">${r(t.role,"Sign",2,0,4)}</Row>`),o.push(`<Row ss:Height="16">${r("Unit Pengelola Taman Margasatwa Ragunan","Sign",2,0,4)}</Row>`),o.push('<Row ss:Height="44"></Row>'),o.push(`<Row ss:Height="16">${r(t.name,"SignBold",2,0,4)}</Row>`),o.push(`<Row ss:Height="16">${r(`NIP. ${t.nip}`,"Sign",2,0,4)}</Row>`);const u=[36,130,320,120,120,64].map(m=>`<Column ss:Width="${m}"/>`).join("");return`<Worksheet ss:Name="${j(te(a.sheet3Name))}"><Table>${u}${o.join("")}</Table></Worksheet>`},we=(l,t={})=>{const a={location:k((t==null?void 0:t.location)||"Jakarta"),dateText:le(ne()),role:k((t==null?void 0:t.leftRole)||"Kepala Seksi Pelayanan dan Informasi"),name:k((t==null?void 0:t.leftName)||"Afriana Pulungan, S.Si., M.AP."),nip:k((t==null?void 0:t.leftNip)||"197304212007012021")};return`<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
`+ve()+$e(l,a)+Ee(l,a)+Be(l,a)+`
</Workbook>`},We=(l,t={})=>{var n,p;if(!l)return;const a=we(l,t),i=new Blob([a],{type:"application/vnd.ms-excel;charset=utf-8"}),o=URL.createObjectURL(i),s=document.createElement("a"),d=`REALISASI ${((n=l.meta)==null?void 0:n.periodRangeText)||((p=l.meta)==null?void 0:p.year)||"2026"}.xls`;s.setAttribute("href",o),s.setAttribute("download",d),document.body.appendChild(s),s.click(),document.body.removeChild(s),setTimeout(()=>URL.revokeObjectURL(o),1e3)};export{_e as a,Oe as b,R as c,Ue as d,We as e,ke as f,De as g,le as h,Ce as i,Fe as j,ne as k,Pe as l,Ge as p,k as s,P as t};
