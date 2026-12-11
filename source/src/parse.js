// Reads packing-list style workbooks: boxes (header row) followed by their contents, blank row between boxes.
export const CATS = ['CAMS', 'LENS', 'TRIPOD', 'ENGG', 'VISION', 'EDIT', 'MON', 'AUDIO', 'COMMS', 'RF', 'JIB', 'MISC', 'POWER', 'CABLE'];
const SKIP_SHEET = /front|tick|glance|shortfall|return|→|->|divider|definition|todo|database|weight|dimension/i;
const H = {
  box: /^(box|case|box\s*(no|#|number)\.?|case\s*(no|#|number)\.?|crate|box\s*id|pl\s*box)$/i,
  cat: /^(cat|category|dept|department|class)$/i,
  desc: /(desc|item|equipment|contents?|product|name|kit)/i,
  model: /(model|make|manufacturer|brand)/i,
  serial: /(serial|s\/n|^sn$|asset)/i,
  qty: /^(qty|q'?ty|quantity|count|units?|no\.?\s*of)/i,
  weight: /(weight|\bkg\b|wt)/i,
  dims: /(dim|size|l\s*x\s*w|lxwxh|measure)/i,
  caseType: /(case\s*type|flight\s*case|container|packaging|case\s*desc)/i,
  notes: /(note|remark|route|comment)/i,
};
const s = v => String(v ?? '').replace(/\s+/g, ' ').trim();

function findHeader(rows) {
  let best = null;
  for (let r = 0; r < Math.min(rows.length, 40); r++) {
    const map = {}; let score = 0;
    rows[r].forEach((cell, c) => {
      const t = s(cell); if (!t || t.length > 40) return;
      for (const k of Object.keys(H)) if (map[k] === undefined && H[k].test(t)) { map[k] = c; score++; break; }
    });
    const key = (map.desc !== undefined) + (map.qty !== undefined) + (map.serial !== undefined) + (map.box !== undefined);
    if (key >= 2 && (!best || score > best.score)) best = { row: r, map, score };
  }
  return best;
}

export function parseSheet(name, rows) {
  const h = findHeader(rows);
  if (!h) return { name, boxes: [], warn: 'No header row found (needs columns like Box, Description, Qty, Serial).' };
  const m = h.map, g = (row, k) => (m[k] === undefined ? '' : s(row[m[k]]));
  const boxes = []; let cur = null, lastCat = '', auto = 0;
  const close = () => { if (cur && (cur.items.length || cur.boxNo)) boxes.push(cur); cur = null; };
  for (let r = h.row + 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const blank = !row.some(v => s(v));
    if (blank) { close(); continue; }
    const boxNo = g(row, 'box'), desc = g(row, 'desc'), qtyRaw = g(row, 'qty');
    const cat = g(row, 'cat').toUpperCase();
    const looksHeader = boxNo || ((g(row, 'weight') || g(row, 'dims') || g(row, 'caseType')) && !qtyRaw);
    if (looksHeader && (!cur || boxNo)) {
      close();
      cur = { boxNo: boxNo || ('G' + (++auto)), cat: cat || lastCat, desc: g(row, 'caseType') || desc, weight: g(row, 'weight'), dims: g(row, 'dims'), notes: g(row, 'notes'), sheet: name, items: [] };
      if (cat) lastCat = cat;
      // A header row that also carries a quantity is itself an item.
      if (qtyRaw && desc && g(row, 'caseType')) cur.items.push(item(row));
      continue;
    }
    if (!desc && !g(row, 'serial')) continue;
    if (!cur) cur = { boxNo: 'G' + (++auto), cat: cat || lastCat, desc: '', weight: '', dims: '', notes: '', sheet: name, items: [] };
    if (cat && !cur.cat) cur.cat = cat;
    cur.items.push(item(row));
  }
  close();
  function item(row) { let q = parseFloat(String(g(row, 'qty')).replace(/[^0-9.]/g, '')); if (!(q > 0)) q = 1; return { n: g(row, 'desc') || g(row, 'model') || g(row, 'serial'), m: g(row, 'model'), s: g(row, 'serial'), q: Math.round(q), r: g(row, 'notes') }; }
  for (const b of boxes) { if (!b.cat) b.cat = 'MISC'; b.cat = normCat(b.cat); }
  return { name, boxes, header: h.row + 1 };
}

export function normCat(c) {
  const u = s(c).toUpperCase();
  const alias = { CAMERA: 'CAMS', CAMERAS: 'CAMS', CAM: 'CAMS', LENSES: 'LENS', TRIPODS: 'TRIPOD', MONITOR: 'MON', MONITORS: 'MON', CABLES: 'CABLE', ENG: 'ENGG' };
  return alias[u] || u || 'MISC';
}
export const catRank = c => { const i = CATS.indexOf(normCat(c)); return i < 0 ? 99 : i; };

export function parseWorkbook(XLSX, buf) {
  const wb = XLSX.read(buf, { type: 'array' });
  const sheets = wb.SheetNames.map(n => {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '', raw: false, blankrows: true });
    const p = parseSheet(n, rows); p.skip = SKIP_SHEET.test(n); return p;
  }).filter(p => p.boxes.length || !p.skip);
  const pls = sheets.filter(p => p.boxes.length && !p.skip && !/master/i.test(p.name));
  const master = sheets.find(p => /master/i.test(p.name) && p.boxes.length);
  const def = pls.length ? pls.map(p => p.name) : master ? [master.name] : sheets.filter(p => p.boxes.length).map(p => p.name);
  return { sheets, defaultSheets: def };
}

export const boxKey = b => 'b-' + String(b.boxNo).toUpperCase().replace(/[^A-Z0-9_-]/g, '_').slice(0, 60);
