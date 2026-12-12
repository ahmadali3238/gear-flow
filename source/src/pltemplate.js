// Turns one of Ahmad's packing-list workbooks (any file with a MASTER tab) into an empty export template.
// Runs in the browser; the file never leaves the device.
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';

const KEEP = ['FRONT', 'MASTER', 'Data'];
const norm = p => { const out = []; for (const s of p.split('/')) { if (s === '..') out.pop(); else if (s && s !== '.') out.push(s); } return out.join('/'); };
const relsFor = p => { const i = p.lastIndexOf('/'); return p.slice(0, i + 1) + '_rels/' + p.slice(i + 1) + '.rels'; };
const dir = p => p.slice(0, p.lastIndexOf('/') + 1);

export function prepareTemplate(buf) {
  const z = unzipSync(new Uint8Array(buf));
  const T = n => strFromU8(z[n]);
  let wb = T('xl/workbook.xml'); let rels = T('xl/_rels/workbook.xml.rels');
  const sheets = [...wb.matchAll(/<sheet name="([^"]+)" sheetId="\d+"(?: state="\w+")? r:id="(rId\d+)"\/>/g)].map(m => ({ name: m[1].replace(/&amp;/g, '&'), raw: m[0], rid: m[2] }));
  if (!sheets.some(s => s.name === 'MASTER')) throw new Error('This workbook has no MASTER tab');
  const order = sheets.map(s => s.name), kept = order.filter(n => KEEP.includes(n));
  for (const s of sheets) if (!KEEP.includes(s.name)) { wb = wb.replace(s.raw, ''); rels = rels.replace(new RegExp(`<Relationship Id="${s.rid}" [^>]*/>`), ''); }
  wb = wb.replace(/<externalReferences>.*?<\/externalReferences>/s, '');
  wb = wb.replace(/<definedName [^>]*>[^<]*<\/definedName>/g, full => {
    if (/#REF|\[\d+\]/.test(full)) return '';
    const m = full.match(/localSheetId="(\d+)"/); if (!m) return full;
    const name = order[+m[1]]; if (!KEEP.includes(name)) return '';
    return full.replace(m[0], `localSheetId="${kept.indexOf(name)}"`);
  });
  wb = wb.replace(/activeTab="\d+"/, `activeTab="${kept.indexOf('MASTER')}"`).replace(/firstSheet="\d+"/, 'firstSheet="0"').replace(/<x15ac:absPath[^>]*\/>/, '');
  wb = wb.replace(/<calcPr([^>]*?)\/>/, (m, a) => `<calcPr${a.replace(/ fullCalcOnLoad="\d"/, '')} fullCalcOnLoad="1"/>`);
  rels = rels.replace(/<Relationship [^>]*(externalLink|calcChain)[^>]*\/>/g, '');
  z['xl/workbook.xml'] = strToU8(wb); z['xl/_rels/workbook.xml.rels'] = strToU8(rels);
  const part = name => { const rid = sheets.find(s => s.name === name).rid; return norm('xl/' + rels.match(new RegExp(`Id="${rid}" [^>]*Target="([^"]+)"`))[1]); };
  const mp = part('MASTER');
  let s = T(mp);
  // where the data ends: the footer's TOTAL ITEMS formula SUM($D23:$Dnnnn)
  const tot = s.match(/<f>SUM\(\$D(\d+):\$D(\d+)\)<\/f>/);
  const first = tot ? +tot[1] : 23, oldLast = tot ? +tot[2] : 2003, oldFoot = oldLast + 1;
  // learn the row styles from the workbook's own boxes
  const rows = new Map([...s.matchAll(/<row r="(\d+)"[^>]*>(.*?)<\/row>/gs)].map(m => [+m[1], m[2]]));
  const stylesOf = r => { const b = rows.get(r); if (!b) return null; const o = {}; for (const m of b.matchAll(/<c r="([A-Z]+)\d+"[^>]*? s="(\d+)"/g)) o[m[1]] = +m[2]; return o; };
  const val = (r, c) => { const b = rows.get(r) || ''; const m = b.match(new RegExp(`<c r="${c}${r}"[^>]*?(?:/>|>(.*?)</c>)`)); return m && m[1] ? m[1] : ''; };
  const has = (r, c) => /<v>|<f|<is>/.test(val(r, c));
  const st = {};
  for (let r = first; r <= oldLast && !(st.head && st.item && st.blank && st.end); r++) {
    if (!rows.has(r)) continue;
    if (has(r, 'C') && !st.head) { st.head = stylesOf(r); continue; }
    if (st.head && !st.item && !has(r, 'C') && has(r, 'E')) { st.item = stylesOf(r); continue; }
    if (st.head && !has(r, 'C') && !has(r, 'E')) { if (has(r, 'A')) st.blank = st.blank || stylesOf(r); else st.end = st.end || stylesOf(r); }
  }
  s = s.replace(/<row r="(\d+)"[^>]*>.*?<\/row>/gs, (m, r) => (+r >= first && +r <= oldLast ? '' : m));
  s = s.replace(/<row r="(\d+)"[^>]*\/>/g, (m, r) => (+r >= first && +r <= oldLast ? '' : m));
  s = s.replace(/<conditionalFormatting.*?<\/conditionalFormatting>/gs, '');
  s = s.replace(/<sheetView ([^>]*?)(\/>|>.*?<\/sheetView>)/s, (m, a) => '<sheetView ' + a.replace(/ (topLeftCell|tabSelected)="[^"]*"/g, '') + '/>');
  z[mp] = strToU8(s);
  const mrel = relsFor(mp);
  if (z[mrel]) z[mrel] = strToU8(T(mrel).replace(/<Relationship [^>]*namedSheetView[^>]*\/>/g, ''));
  // keep only the parts the remaining sheets use
  const reach = new Set(['[Content_Types].xml']); const todo = ['_rels/.rels'];
  while (todo.length) {
    const r = todo.pop(); if (reach.has(r) || !z[r]) continue; reach.add(r);
    const base = dir(r.replace(/_rels\/[^/]+$/, ''));
    for (const m of T(r).matchAll(/Target="([^"]+)"(?: TargetMode="(\w+)")?/g)) {
      if (m[2] === 'External') continue;
      const p = m[1].startsWith('/') ? norm(m[1].slice(1)) : norm(base + m[1]);
      if (z[p] && !reach.has(p)) { reach.add(p); todo.push(relsFor(p)); }
    }
  }
  let ct = T('[Content_Types].xml').replace(/<Override PartName="\/([^"]+)"[^>]*\/>/g, (m, p) => (reach.has(p) ? m : ''));
  z['[Content_Types].xml'] = strToU8(ct);
  if (z['docProps/app.xml']) {
    reach.add('docProps/app.xml');
    z['docProps/app.xml'] = strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>Microsoft Excel</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>${kept.length}</vt:i4></vt:variant></vt:vector></HeadingPairs><TitlesOfParts><vt:vector size="${kept.length}" baseType="lpstr">${kept.map(n => `<vt:lpstr>${n}</vt:lpstr>`).join('')}</vt:vector></TitlesOfParts><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc><HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0300</AppVersion></Properties>`);
  }
  const out = {}; for (const n of Object.keys(z)) if (reach.has(n)) out[n] = z[n];
  return { bytes: zipSync(out, { level: 6 }), meta: { first, oldLast, oldFoot, styles: st } };
}
