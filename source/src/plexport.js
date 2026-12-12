// Fills Ahmad's NEP packing-list template (MASTER layout) at the XML level, so logo, styles, checkboxes, footer and formulas stay intact.
import { unzipSync, zipSync, strToU8, strFromU8 } from 'fflate';

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const COLS = 'ABCDEFGHIJKLMNOPQRS'.split('');
// Cell styles copied from the template's own rows: box header (row 23), contents (24), blank in category (33), blank at category end (319), shortage header (243)
const STD = {
  head: { A: 68, B: 235, C: 18, D: 303, E: 272, F: 324, G: 179, H: 285, I: 17, J: 17, K: 17, L: 17, M: 346, N: 346, O: 346, P: 305, Q: 83, R: 392, S: 1 },
  item: { A: 68, B: 67, C: 18, D: 17, E: 135, F: 234, G: 179, H: 285, I: 17, J: 17, K: 17, L: 17, M: 17, N: 17, O: 17, P: 17, Q: 58, R: 230, S: 1 },
  short: { A: 68, B: 235, C: 18, D: 445, E: 446, F: 449, G: 448, H: 285, I: 17, J: 17, K: 17, L: 17, M: 17, N: 17, O: 17, P: 17, Q: 58, R: 230, S: 1 },
};
STD.blank = STD.item; STD.end = { ...STD.item, A: 92, D: 231 };
const ROWATTR = 'spans="1:20" ht="12.75" customHeight="1" x14ac:dyDescent="0.2"';

function cell(ref, s, v) {
  if (v === undefined || v === null || v === '') return `<c r="${ref}" s="${s}"/>`;
  if (typeof v === 'object' && v.f) return `<c r="${ref}" s="${s}"${v.array ? ' cm="1"' : ''}><f${v.array ? ` t="array" ref="${ref}"` : ''}>${esc(v.f)}</f></c>`;
  if (typeof v === 'number') return `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}
const num = v => { const s = String(v ?? '').trim(); return /^[1-9]\d{0,14}$/.test(s) ? Number(s) : s; };

// entries: [{cat, kind:'box'|'short'|'note', desc, qty, src, serial, owner, remark, dims:[L,W,H], kg, notes, items:[{q,n,s}]}] already in packing-list order
function buildRows(entries, ST, FIRST) {
  const rows = []; let r = FIRST, firstBox = true;
  const put = (style, vals) => { rows.push(`<row r="${r}" ${ROWATTR}>` + COLS.map(c => cell(c + r, ST[style][c], vals[c])).join('') + '</row>'); r++; };
  entries.forEach((e, i) => {
    const box = firstBox ? 1 : { f: `IFERROR(LOOKUP(2,1/(ISNUMBER(C$${FIRST}:C${r - 1})),C$${FIRST}:C${r - 1})+1,"")`, array: true };
    firstBox = false;
    const [L, W, H] = e.dims || [];
    put(e.kind === 'box' ? 'head' : 'short', {
      A: e.cat, B: e.remark || '', C: box, D: e.qty ?? 1, E: e.desc, F: e.src || '', G: num(e.serial), H: e.owner || '',
      M: L || '', N: W || '', O: H || '', P: e.kind === 'box' ? { f: `PRODUCT(M${r}:O${r})/1000000` } : '', Q: e.kg || '', R: e.notes || '',
    });
    for (const it of e.items || []) put('item', { A: e.cat, D: it.q || 1, E: it.n, G: num(it.s || 'NSN'), H: e.owner || '' });
    const lastOfCat = !entries[i + 1] || entries[i + 1].cat !== e.cat;
    put(lastOfCat ? 'end' : 'blank', { A: lastOfCat ? '' : e.cat, H: e.owner || '' });
  });
  return { xml: rows.join(''), last: r - 1 };
}

function setCell(xml, ref, v) {
  const re = new RegExp(`<c r="${ref}"([^>]*?)(/>|>.*?</c>)`);
  const m = xml.match(re); if (!m) return xml;
  const s = (m[1].match(/ s="(\d+)"/) || [])[1] || '0';
  return xml.replace(re, cell(ref, s, v));
}
const stripCached = xml => xml.replace(/(<c [^>]*>)(<f[^>]*>[^<]*<\/f>|<f[^>]*\/>)<v>[^<]*<\/v>/g, '$1$2');

export async function buildPackingList(templateBuf, meta, { header = {}, entries }) {
  const FIRST = meta.first || 23, OLD_LAST = meta.oldLast || 2003, OLD_FOOT = meta.oldFoot || 2004;
  const L = meta.styles || {}, ST = { ...STD };
  if (L.head) { ST.head = { ...STD.head, ...L.head }; ST.short = { ...ST.head }; }
  if (L.item) ST.item = { ...STD.item, ...L.item };
  ST.blank = L.blank ? { ...ST.item, ...L.blank } : ST.item;
  ST.end = L.end ? { ...ST.item, ...L.end } : { ...ST.item, A: STD.end.A, D: STD.end.D };
  const z = unzipSync(new Uint8Array(templateBuf));
  const T = n => strFromU8(z[n]);
  let wb = T('xl/workbook.xml'); const rels = T('xl/_rels/workbook.xml.rels');
  const part = name => { const id = wb.match(new RegExp(`<sheet name="${name}" [^>]*r:id="(rId\\d+)"`))[1]; return 'xl/' + rels.match(new RegExp(`Id="${id}" [^>]*Target="([^"]+)"`))[1]; };
  const mp = part('MASTER'), fp = part('FRONT');
  let s = T(mp);
  const { xml, last } = buildRows(entries, ST, FIRST);
  const end = Math.max(last, FIRST);
  const d = end + 1 - OLD_FOOT; // footer shift
  const shiftRow = n => (n >= OLD_FOOT ? n + d : n);
  // footer rows
  s = s.replace(/<row r="(\d+)"([^>]*)>(.*?)<\/row>/gs, (m0, r, a, body) => {
    r = +r; if (r < OLD_FOOT) return m0;
    body = body.replace(/ r="([A-Z]+)(\d+)"/g, (_, c, n) => ` r="${c}${shiftRow(+n)}"`).replace(new RegExp(`\\$D${FIRST}:\\$D${OLD_LAST}`, 'g'), `$D${FIRST}:$D${end}`);
    return `<row r="${r + d}"${a}>${body}</row>`;
  });
  { let at = -1; for (const m of s.matchAll(/<row r="(\d+)"[^>]*>.*?<\/row>|<row r="(\d+)"[^>]*\/>/gs)) { if (+(m[1] || m[2]) < FIRST) at = m.index + m[0].length; } s = s.slice(0, at) + xml + s.slice(at); }
  // header: totals and show details
  s = setCell(s, 'N16', { f: `COUNT(C${FIRST}:C${end})` });
  s = setCell(s, 'N17', { f: `SUM($Q${FIRST}:$Q${end})` });
  s = setCell(s, 'R16', { f: `SUM($P${FIRST}:$P${end})` });
  const H = { D16: header.event, D18: header.route, D19: header.code, G19: header.dates, N19: header.mode, F3: header.date, F4: header.ref, F5: header.author, F6: '' };
  for (const [k, v] of Object.entries(H)) if (v !== undefined) s = setCell(s, k, v);
  // merges, filters, validations, anchors that sit in the footer
  s = s.replace(/<mergeCell ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"\/>/g, (_, a, r1, b, r2) => `<mergeCell ref="${a}${shiftRow(+r1)}:${b}${shiftRow(+r2)}"/>`);
  s = s.replace(/<autoFilter ref="A22:T\d+"/, `<autoFilter ref="A22:T${end}"`);
  s = s.replace(/<dimension ref="A1:T(\d+)"\/>/, (_, n) => `<dimension ref="A1:T${shiftRow(+n)}"/>`);
  s = s.replace(new RegExp(`sqref="H${FIRST}:H\\d+"`), `sqref="H${FIRST}:H${end}"`);
  s = s.replace(/<xm:sqref>[^<]*<\/xm:sqref>/, `<xm:sqref>B${FIRST}:B${end}</xm:sqref>`);
  s = s.replace(/<xdr:row>(\d+)<\/xdr:row>/g, (_, n) => `<xdr:row>${+n >= OLD_FOOT - 1 ? +n + d : n}</xdr:row>`);
  s = s.replace(/<brk id="(\d+)" max="(\d+)"/g, (m0, i, n) => `<brk id="${i}" max="${Math.max(+n + d, end)}"`);
  z[mp] = strToU8(stripCached(s));
  // checkbox shapes (VML) live next to the sheet
  const mrels = T(mp.replace('worksheets/', 'worksheets/_rels/') + '.rels');
  for (const [, tgt] of mrels.matchAll(/Target="\.\.\/drawings\/(vmlDrawing\d+\.vml)"/g)) {
    const vp = 'xl/drawings/' + tgt; if (!z[vp]) continue;
    z[vp] = strToU8(T(vp).replace(/<x:Anchor>([^<]*)<\/x:Anchor>/g, (m0, a) => { const p = a.split(',').map(x => x.trim()); if (p.length !== 8) return m0; p[2] = +p[2] >= OLD_FOOT - 1 ? +p[2] + d : p[2]; p[6] = +p[6] >= OLD_FOOT - 1 ? +p[6] + d : p[6]; return `<x:Anchor>\n    ${p.join(', ')}</x:Anchor>`; }));
  }
  wb = wb.replace(/(MASTER!\$A\$1:\$O\$)(\d+)/, (_, a, n) => a + shiftRow(+n)).replace(/(MASTER!\$A\$22:\$T\$)(\d+)/, (_, a) => a + end);
  z['xl/workbook.xml'] = strToU8(wb);
  // FRONT page
  let f = T(fp);
  if (header.event) f = setCell(f, 'B4', header.event);
  if (header.code !== undefined) f = setCell(f, 'C9', header.code);
  if (header.route) f = setCell(f, 'C11', header.route);
  z[fp] = strToU8(stripCached(f));
  return zipSync(z, { level: 6 });
}
