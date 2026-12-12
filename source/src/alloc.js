// BOM auto-allocation: read a TM "STANDARD KIT" request, match each line to inventory, pick cases.
export const CAT_ORDER = ['CAMS', 'LENS', 'TRIPOD', 'ENGG', 'VISION', 'EDIT', 'MON', 'AUDIO', 'COMMS', 'RF', 'JIB', 'MISC', 'POWER', 'CABLE'];
const NOT_TRACKED = /^(CONSUMABLES|FURNITURE)$/i;
const CAMRX = /LDX ?150|LDX ?100|LDX ?86|HDC[- ]?\d{4}|HDK-?97|HDC P1/;

// One rule per kind of BOM line: d = product descriptor, subs = inventory sub-categories, rx = brand/model/name pattern.
export const RULES = [
  { d: /^STANDARD BROADCAST CAMERA/, subs: ['cameras'], rx: CAMRX, fam: 'cam', note: 'Camera heads; one model family so CCU/RCP match' },
  { d: /^CCU$/, rx: /XCU|HDCU|CCU-?970|LDX C150/, fam: 'ccu' },
  { d: /^RCP$/, rx: /CGP ?-?500|OCP ?400|RCP-?1\d{3}|RCP-?3\d{3}|OCP ?200/, fam: 'rcp' },
  { d: /MONOCULAR/, subs: ['viewfinders'], rx: /EC 2-100|HDVF-?20A|HDVF-?200|VF421/, note: 'Often already inside the camera case' },
  { d: /LARGE VIEWFINDER/, subs: ['viewfinders'], rx: /VF ?7-100|VF ?8-100|EL75|VFL912|C950/ },
  { d: /^STUDIO HOOD/, rx: /LONG ?HOOD|LONG SUNHOOD|STUDIO HOOD/ },
  { d: /^OB HOOD/, rx: /SUNHOOD|SUN HOOD|OB HOOD/, ex: /LONG/ },
  { d: /^CAMERA PLATE/, rx: /BASEPLATE|BASE PLATE|VCT|WEDGE/ },
  { d: /SMPTE-SMF ADAPTER/, rx: /SHED|HDX|HYBRID/ },
  { d: /WORKING COVER/, subs: ['weather covers for cams'], rx: /COVER|KATA/ },
  { d: /LARGE BOX LENS/, subs: ['lens'], rx: /(UA|UJ|XJ|XA|HJ|UH)\s?(6\d|7\d|8\d|9\d|1[0-2]\d)\s?X/ },
  { d: /SLED\/HDLA/, rx: /HDLA|XPANDER|SLED|LENS SUPPORT|ELH-|SUPPORTER|CRADLE/ },
  { d: /ENG LENS \(22X\)/, subs: ['lens'], rx: /(HA|UA|HJ|CJ|XA|HL)\s?(1[8-9]|2[0-6])\s?X/ },
  { d: /ENG\/EFP LENS \(WIDE/, subs: ['lens'], rx: /(HA|UA|HJ|CJ|XA|HL)\s?(1[0-7]|[5-9])\s?(X|EX)/ },
  { d: /ZOOM\/FOCUS CONTROLS/, subs: ['lens'], rx: /ERD-|ZSD-|ZDJ-|SRD-/, note: 'Counted by zoom demands' },
  { d: /MEDIUM-DUTY TRIPOD/, rx: /MEDIUM DUTY|VISION ?250|VISION ?100|V250/ },
  { d: /HEAVY-DUTY PANHEAD/, rx: /HEAVY DUTY HEAD|VECTOR ?750|VECTOR ?700/ },
  { d: /^HEAVY-DUTY TRIPOD/, rx: /HEAVY DUTY +LEG/ },
  { d: /ROLLING BASE/, rx: /ROLLING BASE|DOLLY/ },
  { d: /MAGIC ARM/, rx: /MAGIC ?ARM|244N/ },
  { d: /JIB SYSTEM/, rx: /\bJIB\b/ },
  { d: /LOWBOY/, rx: /LOWBOY|CAMERA CORPS/ },
  { d: /SPECTRUM ANALYZER/, subs: ['spectrum-analyzer'] },
  { d: /EVS XT SERVER/, rx: /XT-?VIA|XT3|XT ?VIA/ },
  { d: /EVS XF3/, rx: /XFILE|XF3|XF ?3/ },
  { d: /EVS LSM REMOTE/, rx: /LSM RCU|LSM REMOTE|LSM VIA/ },
  { d: /EVS XHUB/, rx: /XHUB/ }, { d: /EVS XCLIENT/, rx: /XCLIENT|X-?CLIENT/ },
  { d: /EVS KEYBOARD/, subs: ['evs'], rx: /ML ?4100|CHERRY|KEYBOARD/ },
  { d: /MOUSE & KEYBOARD/, subs: ['keyboard/mouse'] },
  { d: /^KVM/, subs: ["kvm's"] },
  { d: /^SSD RECORDER/, rx: /HYPER ?DECK/ },
  { d: /^SSD ?$/, rx: /\bSSD\b/ },
  { d: /1RU ROUTER PANEL/, subs: ['router panels', 'vsm router panels with ps'] },
  { d: /17" GRADE 1/, subs: ['monitor', 'monitoring'], rx: /LMD-?A?17|PVM-?A?17|PVM-X17|LVM-?17|LVM-?18/ },
  { d: /20-24" GRADE 1/, subs: ['monitor', 'monitoring'], rx: /LVM-?24|PVM-?X?24|PVM-?A25|LMD-?24|BVM/ },
  { d: /55" LCD/, subs: ['monitor'], rx: /55/ },
  { d: /22-24" LCD/, subs: ['monitor'], rx: /P2422|SE22|S24|XU2493|24" MON|S2425|P24/ },
  { d: /27-32" LCD/, subs: ['monitor'], rx: /\b27|\b32/ },
  { d: /7-10/, subs: ['7" 12g hdr handheld mon'] },
  { d: /UHD\/4K FIELD MONITOR/, subs: ['7" 12g hdr handheld mon'] },
  { d: /MONITOR FLOOR STAND/, rx: /UNICOL STAND|UNICOL POLE|MON BRACKET/ },
  { d: /3G SDI-HDMI CONVERTER/, subs: ['sdi to hdmi conv'] },
  { d: /ANALOG VIDEO DA/, subs: ['hd da video', 'da/isolator'] },
  { d: /HUMBUCKER/, subs: ['hum eliminator'] },
  { d: /3G-SDI OVER FIBER/, subs: ['fiber transceiver with ps'] },
  { d: /ETHERNET OVER FIBER/, subs: ['media converter'] },
  { d: /UNMANAGED - 4-8/, subs: ['unmanaged switch'] },
  { d: /UNMANAGED - 16-24/, subs: ['managed switch', 'network switch with ps', 'ethernet switch'] },
  { d: /POE/, subs: ['poe'] },
  { d: /AJA FS-HDR/, rx: /FS-?HDR/ },
  { d: /HANDHELD WIRELESS MIC TX/, rx: /SKM|EW ?100|EW100/ },
  { d: /BELTPACK +WIRELESS MIC TX/, rx: /SK ?100|EW ?100|EW100/, ex: /SKM/ },
  { d: /DUAL-CHANNEL WIRELESS MIC RX/, rx: /EM ?\d|EK ?\d|EW ?100|EW100/ },
  { d: /AUDIO STAGEBOX/, subs: ['stagebox dallis'] },
  { d: /CAMERA TALKBACK HEADSET SINGLE/, rx: /DT-?108|1 MUFF|PH ?88/ },
  { d: /CAMERA TALKBACK HEADSET DOUBLE/, rx: /DT-?109|2 MUFF|HMD ?27/ },
  { d: /LIGHT WEIGHT TALKBACK/, rx: /BPHS1|LIGHTWEIGHT|HR-2/ },
  { d: /BOLERO HEADSET/, rx: /HMD ?26/ },
  { d: /UHF HEADSET/, subs: ['walkie+8 hs+1 charger w ps'], rx: /HEADSET|NHS/ },
  { d: /UHF SHOULDER MIC/, rx: /SHOULDER|SPEAKER MIC|PMMN/ },
  { d: /EAR PIECE KIT|IFB EARPIECE/, subs: ['earpiece'] },
  { d: /STEREO SHOTGUN/, subs: ['shotgun mics', 'stereo mics'] },
  { d: /FOAM WINDSCREEN/, subs: ['windshields'] },
  { d: /RYCOTE KIT/, subs: ['zeppelin'] },
  { d: /ZEPPLIN GRIP|ZEPPELIN GRIP/, subs: ['mic accesories'], rx: /GRIP|PISTOL/ },
  { d: /^HAND MICROPHONE/, subs: ['handheld mic'] },
  { d: /COMMENTARY UNIT/, subs: ['commentary unit'] },
  { d: /STEREO HEADPHONES/, subs: ['headphones'] },
  { d: /1RU INTERCOM PANEL/, rx: /KP ?-?4016/ },
  { d: /2RU INTERCOM PANEL/, rx: /KP ?-?5032/ },
  { d: /PANEL MIC/, subs: ['rts intercom panel mic'] },
  { d: /IFB BELTPACK/, subs: ['potbox'] },
  { d: /XLR4 TO XLR5/, subs: ['adapters'], rx: /XLR ?4|4 ?PIN|5 ?PIN/ },
  { d: /^UHF RADIO$/, rx: /DP4800|NX-?1300|DP4400/ },
  { d: /UHF BASESTATION/, rx: /NXR|SLR ?\d|REPEATER/ },
  { d: /UHF ANTENNA/, subs: ['antenna'] },
  { d: /LMR CABLE/, subs: ['n-type antenna cable', '50 ohm cables'] },
  { d: /UHF ADD BATTERIES/, rx: /KNB-?84|IMPRES+ BATTERY|PMNN/ },
  { d: /UHF BATTERY CHARGER/, subs: ['walkie+8 hs+1 charger w ps', 'chargers'], rx: /CHARGER|PMPN/ },
  { d: /BOLERO BELTPACK/, rx: /BL-BPK-1006|BOLERO BELTPACK/ },
  { d: /BOLERO BATTERY/, rx: /BL-BAT/ },
  { d: /BOLERO ANTENNA/, rx: /BL-ANT/ },
  { d: /BOLERO CHARGER/, rx: /RIEDEL.*(CHG|CHARG)|BL-CHG/ },
  { d: /BOLERO NSA/, rx: /\bNSA\b/ },
  { d: /ARTIST FRAME/, rx: /ARTIST/ },
  { d: /TAC12 - 400M/, subs: ['st to st 400m'] },
  { d: /^TAC12/, subs: ['tac 12 st to st', 'fibre fox'], note: 'Reel length not recorded' },
  ...[25, 50, 100, 200, 300].map(n => ({ d: new RegExp('SMPTE - ' + n + 'M'), subs: [n === 50 ? '50m-smpte cable' : n + 'm smpte cable'] })),
  ...[1, 2, 3, 5, 10, 15, 20, 25].map(n => ({ d: new RegExp('XLR SINGLE - ' + n + 'M$'), subs: [n + ' m xlr single'] })),
  { d: /XLR SINGLE - 50M/, subs: ['50m xlr single'] },
  { d: /XLR LOOM/, subs: ['xlr looms'], note: 'Loom length not recorded' },
  { d: /XLR Y CORD/, subs: ['adapters'], rx: /\bY\b/ },
  ...[1, 5, 20, 50, 80, 100].map(n => ({ d: new RegExp('3G BNC SINGLE - ' + n + 'M$'), subs: [n + 'm hd bnc singles'] })),
  { d: /CAT7 - BOX/, subs: ['50m cat7 cable', '100m cat7 cable'] },
  { d: /HDMI CABLE/, rx: /HDMI CABLE|HDMI LEAD/ },
  { d: /DB9/, rx: /DB9|RS ?422/ },
  { d: /V-MOUNT BATTERY MEDIUM/, subs: ['battery'] },
  { d: /V-MOUNT BATTERY CHARGER/, subs: ['charger'] },
  { d: /3-WAY SPLITTER/, subs: ['16 amp y'] },
];
export const FAMILIES = [
  { k: 'Grass Valley LDX', cam: /LDX|LDK/, ccu: /XCU|LDX C150/, rcp: /CGP ?-?500|OCP ?400/ },
  { k: 'Sony HDC-1500', cam: /HDC[- ]?1500/, ccu: /HDCU-?1[05]00/, rcp: /RCP-?1\d{3}/ },
  { k: 'Sony HDC-2500', cam: /HDC-?2500/, ccu: /HDCU-?2[05]00/, rcp: /RCP-?1\d{3}/ },
  { k: 'Sony HDC-3000 series', cam: /HDC-?(1700|3\d{3}|4\d{3})/, ccu: /HDCU-?3\d{3}/, rcp: /RCP-?3\d{3}/ },
  { k: 'Ikegami HDK-97', cam: /HDK-?97/, ccu: /CCU-?970/, rcp: /OCP ?200/ },
  { k: 'Sony HDC-P1', cam: /HDC P1/, ccu: /HDCE|HDCU-?P1/, rcp: /RCP/ },
];

const s = v => String(v ?? '').replace(/\s+/g, ' ').trim();
export function parseBom(XLSX, buf) {
  const wb = XLSX.read(buf, { type: 'array' });
  const info = {};
  const pi = wb.SheetNames.find(n => /project info/i.test(n));
  if (pi) for (const r of XLSX.utils.sheet_to_json(wb.Sheets[pi], { header: 1, defval: '' })) {
    const k = s(r[0]).toLowerCase(), v = s(r[1]);
    if (/project name/.test(k)) info.name = v; else if (/project solution/.test(k)) info.solution = v; else if (/^venue/.test(k)) info.venue = v;
    else if (/client:/.test(k)) info.client = v; else if (/technical manager/.test(k)) info.tm = v; else if (/tx/.test(k)) info.tx = v;
  }
  let lines = [];
  for (const n of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
    const hi = rows.findIndex(r => r.some(c => /^qty required$/i.test(s(c))));
    if (hi < 0) continue;
    const H = rows[hi].map(c => s(c).toUpperCase()); const col = k => H.indexOf(k);
    rows.slice(hi + 1).forEach((r, i) => {
      const q = parseFloat(r[col('QTY REQUIRED')]); if (!(q > 0)) return;
      lines.push({ row: hi + i + 2, cat: s(r[col('CATEGORY')]).toUpperCase(), sub: s(r[col('SUB CATEGORY')]), desc: s(r[col('PRODUCT DESCRIPTOR')]), subitem: s(r[col('SUB ITEM')]), make: s(r[col('MAKE/MODEL')]), qty: Math.round(q), crit: s(r[col('CRITICALITY')]), notes: s(r[col('NOTES')]), group: s(r[col('GROUP')]) });
    });
    if (lines.length) { info.sheet = n; break; }
  }
  return { info, lines };
}

const itemText = it => [it.b, it.m, it.n, it.sub].filter(Boolean).join(' ').toUpperCase();
function ruleFor(line) { const d = line.desc.toUpperCase(); return RULES.find(r => r.d.test(d)) || null; }
function matches(rule, it, txt) {
  if (rule.subs && !rule.subs.includes(String(it.sub || '').toLowerCase().trim())) return false;
  if (rule.rx && !rule.rx.test(txt)) return false;
  if (rule.ex && rule.ex.test(txt)) return false;
  return true;
}

// boxes: [{id, boxNo, loc, status, items:[...]}]; opts.locs: ordered locations to pick from.
export function allocate(lines, boxes, opts) {
  const locs = opts.locs || ['WH'];
  const L = lines.map((l, i) => ({ ...l, i, rule: NOT_TRACKED.test(l.cat) ? null : ruleFor(l), tracked: !NOT_TRACKED.test(l.cat) }));
  const cand = boxes.filter(b => b.status !== 'out' && locs.includes(b.loc) && (b.items || []).length);
  // which lines does each item match
  const hit = new Map(); // boxId -> array per item of line indexes
  for (const b of cand) hit.set(b.id, b.items.map(it => { const t = itemText(it); return L.filter(l => l.rule && matches(l.rule, it, t)).map(l => l.i); }));
  // camera family: the one with the most heads in the first location, enough for the request if possible
  const famLine = k => L.find(l => l.rule && l.rule.fam === k);
  const camLine = famLine('cam'), ccuLine = famLine('ccu'), rcpLine = famLine('rcp');
  // Camera chains: camera + CCU + RCP must be the same family. Use complete chains, best family first; mix families only if one can't cover it.
  let famInfo = [], quotas = [];
  if (camLine) {
    const count = (f, line, key) => { if (!line) return [1e9, 1e9]; let first = 0, all = 0; for (const b of cand) b.items.forEach((it, k) => { if (hit.get(b.id)[k].includes(line.i) && f[key].test(itemText(it))) { all += it.q || 1; if (b.loc === locs[0]) first += it.q || 1; } }); return [first, all]; };
    famInfo = FAMILIES.map(f => { const c = count(f, camLine, 'cam'), u = count(f, ccuLine, 'ccu'), r = count(f, rcpLine, 'rcp'); return { f, cams: c[1], ccus: u[1], rcps: r[1], chains: Math.min(c[1], u[1], r[1]), chainsFirst: Math.min(c[0], u[0], r[0]) }; });
    famInfo.sort((a, b) => (b.chains >= camLine.qty) - (a.chains >= camLine.qty) || b.chainsFirst - a.chainsFirst || b.chains - a.chains || b.cams - a.cams);
    let left = camLine.qty;
    for (const fi of famInfo) { if (left <= 0) break; const n = Math.min(fi.chains, left); if (n > 0) { quotas.push({ f: fi.f, n }); left -= n; } }
    if (left > 0) { const fi = [...famInfo].sort((a, b) => (b.cams - b.chains) - (a.cams - a.chains))[0]; if (fi && fi.cams > fi.chains) { const q = quotas.find(q => q.f === fi.f); const n = Math.min(left, fi.cams - fi.chains); if (q) q.n += n; else quotas.push({ f: fi.f, n }); } }
  }
  const KEY = new Set(L.filter(l => l.rule && (l.rule.fam || /LENS \(|BOX LENS/.test(l.desc.toUpperCase()))).map(l => l.i)); // expensive kit: never added as a side effect
  const picks = new Map(); // boxId -> { box, idx:Set }
  const isAcc = b => b.items.length > 12;
  const credit = () => { const c = new Array(L.length).fill(0); for (const { box, idx } of picks.values()) for (const k of idx) for (const li of hit.get(box.id)[k]) c[li] += box.items[k].q || 1; return c; };
  const creditRx = (li, rx) => { let n = 0; for (const { box, idx } of picks.values()) for (const k of idx) if (hit.get(box.id)[k].includes(li) && rx.test(itemText(box.items[k]))) n += box.items[k].q || 1; return n; };
  let cr = credit();
  const pickFor = (l, target, famRx) => {
    const got = () => famRx ? creditRx(l.i, famRx) : cr[l.i];
    let need = target - got(); if (need <= 0) return;
    const opts2 = [];
    for (const b of cand) {
      const h = hit.get(b.id), p = picks.get(b.id);
      if (p && !isAcc(b)) continue;
      let n = 0, nf = 0, excess = 0, keyX = false;
      b.items.forEach((it, k) => {
        if (h[k].includes(l.i) && !(p && p.idx.has(k))) { if (famRx && !famRx.test(itemText(it))) return; n += it.q || 1; nf += it.q || 1; }
        else if (!isAcc(b) && h[k].some(j => j !== l.i && cr[j] >= L[j].qty)) { excess += it.q || 1; if (h[k].some(j => j !== l.i && KEY.has(j))) keyX = true; }
      });
      if (n && !keyX) opts2.push({ b, n, excess, li: locs.indexOf(b.loc), share: n / b.items.length });
    }
    opts2.sort((a, c) => a.li - c.li || (a.excess > 0) - (c.excess > 0) || ((a.b.kind === 'item') - (c.b.kind === 'item')) || (isAcc(a.b) - isAcc(c.b)) || a.excess - c.excess || c.share - a.share || String(a.b.boxNo).localeCompare(String(c.b.boxNo), undefined, { numeric: true }));
    for (const o of opts2) {
      if (need <= 0) break;
      const h = hit.get(o.b.id); const p = picks.get(o.b.id) || { box: o.b, idx: new Set() };
      if (isAcc(o.b)) o.b.items.forEach((it, k) => { if (need > 0 && h[k].includes(l.i) && !p.idx.has(k) && (!famRx || famRx.test(itemText(it)))) { p.idx.add(k); need -= it.q || 1; } });
      else o.b.items.forEach((it, k) => p.idx.add(k));
      picks.set(o.b.id, p); cr = credit(); need = target - got();
    }
  };
  for (const l of L) {
    if (!l.rule) continue;
    if (l.rule.fam && quotas.length) { let base = 0; for (const q of quotas) { pickFor(l, Math.min(q.n, l.qty), q.f[l.rule.fam]); } }
    else pickFor(l, l.qty, null);
  }
  const fam = quotas.length ? quotas[0].f : null;
  return { L, picks, hit, fam, famInfo, quotas, locs, cand };
}

export function summarize(A) {
  const cr = new Array(A.L.length).fill(0), boxesFor = A.L.map(() => new Set());
  for (const { box, idx } of A.picks.values()) for (const k of idx) for (const li of A.hit.get(box.id)[k]) { cr[li] += box.items[k].q || 1; boxesFor[li].add(box.boxNo); }
  return A.L.map(l => {
    const got = cr[l.i], short = Math.max(0, l.qty - got);
    const status = !l.tracked ? 'nottracked' : !l.rule ? 'manual' : got >= l.qty ? 'ok' : got > 0 ? 'part' : 'short';
    return { ...l, got, short, status, boxes: [...boxesFor[l.i]] };
  });
}
// candidates not yet picked for one line (for manual adding)
export function candidatesFor(A, li, limit = 20) {
  const out = [];
  for (const b of A.cand) { const p = A.picks.get(b.id); if (p && b.items.length <= 12) continue; let n = 0; A.hit.get(b.id).forEach((h, k) => { if (h.includes(li) && !(p && p.idx.has(k))) n += b.items[k].q || 1; }); if (n) out.push({ b, n }); }
  return out.sort((a, c) => A.locs.indexOf(a.b.loc) - A.locs.indexOf(c.b.loc) || c.n - a.n).slice(0, limit);
}
export function addBox(A, b, li) {
  const h = A.hit.get(b.id); const p = A.picks.get(b.id) || { box: b, idx: new Set() };
  if (b.items.length > 12) { const S = summarize(A)[li]; let need = Math.max(1, S.short); b.items.forEach((it, k) => { if (need > 0 && h[k].includes(li) && !p.idx.has(k)) { p.idx.add(k); need -= it.q || 1; } }); }
  else b.items.forEach((it, k) => p.idx.add(k));
  A.picks.set(b.id, p);
}
export function removeBox(A, boxNo) { for (const [id, p] of A.picks) if (p.box.boxNo === boxNo) A.picks.delete(id); }

// The picked kit as packing-list boxes: whole cases, or only the picked items of accessory boxes.
export function pickedBoxes(A) {
  const rank = c => { const i = CAT_ORDER.indexOf(c); return i < 0 ? 99 : i; };
  return [...A.picks.values()].map(({ box, idx }) => ({ ...box, items: box.items.filter((it, k) => idx.has(k)), partial: idx.size < box.items.length }))
    .sort((a, b) => rank(a.cat) - rank(b.cat) || String(a.boxNo).localeCompare(String(b.boxNo), undefined, { numeric: true }));
}

const BOM_CAT = { CAMS: 'CAMS', LENS: 'LENS', GRIP: 'TRIPOD', TRIPOD: 'TRIPOD', ENGG: 'ENGG', VISION: 'VISION', EVS: 'EDIT', EDIT: 'EDIT', MON: 'MON', MONITORS: 'MON', AUDIO: 'AUDIO', COMMS: 'COMMS', RF: 'RF', JIB: 'JIB', POWER: 'POWER', CABLES: 'CABLE', CABLE: 'CABLE' };
const plCat = c => BOM_CAT[String(c || '').toUpperCase()] || 'MISC';
const catIdx = c => { const i = CAT_ORDER.indexOf(c); return i < 0 ? 99 : i; };
const dimsOf = d => { const m = String(d || '').match(/(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)/i); return m ? [+m[1], +m[2], +m[3]] : null; };

// Packing-list rows in Ahmad's MASTER layout: picked boxes, then SHORTAGE / CHECK MANUALLY / NOT IN INVENTORY lines, by category.
export function toEntries(A, { event = '', format = '' } = {}) {
  const S = summarize(A), out = [];
  for (const b of pickedBoxes(A)) {
    const cat = CAT_ORDER.includes(b.cat) ? b.cat : plCat(b.cat);
    const owner = /^ME01/i.test(b.loc || '') ? 'ME01' : 'UAE';
    const single = b.kind === 'item' && b.items.length === 1;
    out.push({
      cat, kind: 'box', remark: format, qty: 1, owner, src: b.loc || '', serial: b.boxNo,
      desc: single ? b.items[0].n : (b.desc || b.items[0]?.n || 'CASE') + (b.partial ? ' (PART)' : ''),
      dims: dimsOf(b.dims), kg: +b.kg || '', notes: [b.loc, event].filter(Boolean).join(' → '),
      items: single ? [] : b.items.map(it => ({ q: it.q || 1, n: it.n, s: it.s || '' })),
    });
  }
  for (const l of S) {
    let src = '', q = 0;
    if (l.status === 'nottracked') { src = 'NOT IN INVENTORY'; q = l.qty; }
    else if (l.status === 'manual') { src = 'CHECK MANUALLY'; q = l.qty; }
    else if (l.short > 0) { src = 'SHORTAGE'; q = l.short; }
    if (!q) continue;
    out.push({ cat: plCat(l.cat), kind: 'short', remark: format, qty: q, src, owner: 'UAE', desc: [l.desc, l.subitem && '(' + l.subitem + ')'].filter(Boolean).join(' '), notes: l.make || l.notes || '' });
  }
  const order = { box: 0, short: 1 };
  out.forEach((e, i) => e._i = i);
  return out.sort((a, b) => catIdx(a.cat) - catIdx(b.cat) || order[a.kind] - order[b.kind] || a._i - b._i);
}
