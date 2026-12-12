import { parseWorkbook, boxKey, CATS, normCat, catRank } from './parse.js';

/* ---------------- helpers ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
const tms = v => v && v.toMillis ? v.toMillis() : (typeof v === 'number' ? v : 0);
const hhmm = v => { const t = tms(v); if (!t) return ''; const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const norm = v => String(v ?? '').trim().toUpperCase().replace(/\s+/g, '');
const KIND = { out: { t: 'Send out', c: 'k-out' }, in: { t: 'Receive in', c: 'k-in' }, stock: { t: 'Stock count', c: 'k-stock' } };
const ROLE = { owner: 'Admin (owner)', admin: 'Admin', supervisor: 'Supervisor', viewer: 'Viewer', crew: 'Crew' };
const ICON = {
  back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  home: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 11l9-7 9 7v9H3z"/></svg>',
  counts: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/></svg>',
  inv: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/></svg>',
  team: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.6c1.8.8 3 2.6 3.5 5.4"/></svg>',
  cam: '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M7 12h10"/></svg>',
  check: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" aria-hidden="true"><path d="M5 12l5 5L20 7"/></svg>',
  up: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M4 20h16"/></svg>',
  down: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M12 4v12M7 11l5 5 5-5M4 20h16"/></svg>',
};

const S = {
  me: null, counts: new Map(), boxes: new Map(), teamsPub: [], teams: new Map(), staff: [], sessions: [],
  plans: new Map(), states: new Map(), extras: new Map(), subs: new Map(), countSubs: new Map(),
  view: '', q: '', iq: '', ifilter: 'all', cfilter: 'todo', owner: undefined, ready: false,
};
let D = null;
const can = {
  write: () => S.me && ['owner', 'admin', 'supervisor'].includes(S.me.role),
  admin: () => S.me && ['owner', 'admin'].includes(S.me.role),
  owner: () => S.me && S.me.role === 'owner',
  scan: () => S.me && ['owner', 'admin', 'supervisor', 'crew'].includes(S.me.role),
  staff: () => S.me && S.me.type === 'staff',
};
const errText = e => {
  const c = (e && (e.code || e.message)) || String(e);
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return 'Wrong username or password.';
  if (/permission/.test(c)) return 'Not allowed with your access.';
  if (/email-already-in-use/.test(c)) return 'That username is already taken.';
  if (/weak-password/.test(c)) return 'Password must be at least 6 characters.';
  if (/network|unavailable/.test(c)) return 'No connection. Try again when you have signal.';
  if (/too-many/.test(c)) return 'Too many attempts. Wait a minute and try again.';
  return 'Something went wrong (' + c + ').';
};

/* ---------------- feedback ---------------- */
let AC = null, toastT = 0;
function beep(kind) {
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const seq = kind === 'ok' ? [[1320, .08]] : kind === 'warn' ? [[760, .08], [760, .08]] : [[260, .3]]; let t = AC.currentTime; for (const [f, d] of seq) { const o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = f; o.type = 'square'; g.gain.value = .05; o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d); t += d + .05; } } catch (e) {}
  try { navigator.vibrate && navigator.vibrate(kind === 'ok' ? 35 : kind === 'warn' ? [40, 60, 40] : [180, 80, 180]); } catch (e) {}
}
function toast(msg, bad) { const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, 2800); }
function flash(type, title, sub) { S.lastFlash = { type, title, sub, t: Date.now() }; const f = $('#flash'); if (!f) { toast(title, type === 'bad' || type === 'dup'); return; } f.className = 'flash ' + type; f.innerHTML = `<span class="ic">${{ ok: '✓', warn: '+', dup: '!', bad: '×' }[type] || '›'}</span><div><b>${esc(title)}</b><span class="meta">${esc(sub || '')}</span></div>`; void f.offsetWidth; f.classList.add('pop'); beep(type === 'ok' ? 'ok' : type === 'warn' ? 'warn' : 'bad'); }
const bg = p => p.catch(e => toast(errText(e), true));

/* ---------------- sheets (dialogs) ---------------- */
function sheet(html) { $('#sheetIn').innerHTML = html; $('#sheet').hidden = false; const f = $('#sheetIn').querySelector('input:not([type=file]),select,textarea'); if (f && matchMedia('(pointer:fine)').matches) f.focus(); return $('#sheetIn'); }
function closeSheet() { $('#sheet').hidden = true; $('#sheetIn').innerHTML = ''; }
document.addEventListener('click', e => { if (e.target.id === 'sheet' || e.target.closest('[data-close]')) closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

/* ---------------- computing progress ---------------- */
function planOf(id) { const ch = S.plans.get(id); if (!ch) return null; return ch.slice().sort((a, b) => a.n - b.n).flatMap(c => c.boxes || []); }
function boxProg(b, st) {
  let exp = 0, got = 0, flagged = 0;
  b.items.forEach((it, i) => { const g = Math.max(0, +(st && st.got && st.got[i]) || 0); exp += it.q; got += Math.min(g, it.q); if (st && st.flag && st.flag[i]) flagged++; });
  return { exp, got, flagged, done: exp > 0 && got >= exp, started: got > 0 || flagged > 0 };
}
function countProg(id) {
  const plan = planOf(id); if (!plan) return null;
  const st = S.states.get(id) || new Map();
  let exp = 0, got = 0, boxesDone = 0, flagged = 0;
  for (const b of plan) { const p = boxProg(b, st.get(b.k)); exp += p.exp; got += p.got; if (p.done) boxesDone++; flagged += p.flagged; }
  const extras = (S.extras.get(id) || []).length;
  return { exp, got, boxes: plan.length, boxesDone, flagged, extras, missing: exp - got };
}

/* ---------------- inventory storage: boxes kept in 24 compact documents (keeps daily reads tiny) ---------------- */
const NCH = 24;
const invKey = boxNo => { let k = String(boxNo).trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_').slice(0, 80); if (!/^[A-Z]/.test(k)) k = 'B_' + k; return k; };
const chunkOf = k => { let h = 0; for (const ch of k) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return 'c' + String(h % NCH).padStart(2, '0'); };
function loadChunks(docs) { const m = new Map(); for (const d of docs) { let o = {}; try { o = JSON.parse(d.data || '{}'); } catch (e) {} for (const [k, b] of Object.entries(o)) m.set(k, { ...b, id: k }); } S.boxes = m; }
const bare = b => { const o = { ...b }; delete o.id; return o; };
// changes: [[key, box | null (delete) | fn(box) => box]]
async function invWrite(changes, onProgress) {
  const by = new Map(); for (const [k, b] of changes) { const c = chunkOf(k); if (!by.has(c)) by.set(c, []); by.get(c).push([k, b]); }
  let done = 0;
  for (const [c, list] of by) {
    await D.tx('boxes/' + c, cur => { let o = {}; try { o = cur && cur.data ? JSON.parse(cur.data) : {}; } catch (e) {} for (const [k, b] of list) { if (b === null) delete o[k]; else if (typeof b === 'function') { if (o[k]) o[k] = b(o[k]); } else o[k] = bare(b); } return { data: JSON.stringify(o), n: Object.keys(o).length, at: D.now() }; });
    done++; onProgress && onProgress(done, by.size);
  }
}

/* ---------------- subscriptions ---------------- */
function sub(key, fn) { if (S.subs.has(key)) return; S.subs.set(key, fn()); }
function unsubAll() { for (const u of S.subs.values()) try { u(); } catch (e) {} S.subs.clear(); for (const u of S.countSubs.values()) u.forEach(f => { try { f(); } catch (e) {} }); S.countSubs.clear(); }
function watchCount(id) {
  if (S.countSubs.has(id)) return;
  const err = e => { if (/permission/.test(e.code || '')) sessionLost(); };
  const u = [
    D.sub('counts/' + id + '/plan', docs => { S.plans.set(id, docs); render(); }, err),
    D.sub('counts/' + id + '/state', docs => { S.states.set(id, new Map(docs.map(d => [d.id, d]))); render(); }, err),
    D.sub('counts/' + id + '/extras', docs => { S.extras.set(id, docs); render(); }, err),
  ];
  S.countSubs.set(id, u);
}
function syncCountSubs() {
  const want = new Set([...S.counts.values()].filter(c => c.status === 'open').sort((a, b) => tms(b.createdAt) - tms(a.createdAt)).slice(0, 6).map(c => c.id));
  const r = route(); if (r.id) want.add(r.id);
  for (const [id, u] of S.countSubs) if (!want.has(id)) { u.forEach(f => f()); S.countSubs.delete(id); S.plans.delete(id); S.states.delete(id); S.extras.delete(id); }
  want.forEach(watchCount);
}
function startData() {
  const err = e => { if (/permission/.test(e.code || '')) sessionLost(); };
  sub('counts', () => D.sub('counts', docs => { S.counts = new Map(docs.map(d => [d.id, d])); S.ready = true; syncCountSubs(); render(); }, err));
  if (can.staff()) {
    sub('boxes', () => D.sub('boxes', docs => { loadChunks(docs); render(); }));
    sub('staff', () => D.sub('staff', docs => { S.staff = docs; render(); }));
    sub('teamsPub', () => D.sub('teamsPublic', docs => { S.teamsPub = docs; render(); }));
  }
  if (can.admin()) {
    sub('teams', () => D.sub('teams', docs => { S.teams = new Map(docs.map(d => [d.id, d])); render(); }));
    sub('sessions', () => D.sub('sessions', docs => { S.sessions = docs; render(); }));
  }
}
let lostShown = false;
function sessionLost() { if (lostShown || !S.me || S.me.type !== 'crew') return; lostShown = true; toast('Your team PIN was changed. Please sign in again.', true); setTimeout(() => logout(), 1500); }

/* ---------------- auth ---------------- */
async function onUser(u) {
  if (S.settingUp) return;
  unsubAll(); S.me = null; lostShown = false;
  if (!u) { S.me = null; showLogin(); return; }
  try {
    if (u.anon) {
      const s = await D.get('sessions/' + u.uid).catch(() => null);
      if (!s) { showLogin(); return; }
      S.me = { uid: u.uid, type: 'crew', role: 'crew', name: s.name, teamId: s.teamId };
      const t = await D.get('teamsPublic/' + s.teamId).catch(() => null); S.me.team = t ? t.name : '';
    } else {
      const [own, st] = await Promise.all([D.get('config/owner').catch(() => null), D.get('staff/' + u.uid).catch(() => null)]);
      const isOwner = own && own.uid === u.uid;
      if (!isOwner && (!st || !st.active)) { await D.logout(); loginMsg = 'This login is not active. Ask your admin.'; return; }
      S.me = { uid: u.uid, type: 'staff', role: isOwner ? 'owner' : st.role, name: (st && st.name) || 'Admin', username: st && st.username };
    }
  } catch (e) { loginMsg = errText(e); go('login'); return; }
  startData();
  const r = route(); if (r.v === 'login' || r.v === '') go(S.me.type === 'crew' ? 'counts' : 'home'); else render(true);
}
let loginMsg = '';
function showLogin() { if (route().v !== 'login') go('login'); else if (!$('#fCrew')) render(true); }
async function logout() { unsubAll(); S.counts.clear(); S.boxes.clear(); try { localStorage.removeItem('kc-crew'); } catch (e) {} await D.logout(); }

/* ---------------- routing ---------------- */
function route() { const h = location.hash.slice(1); const [v, id, k] = h.split('~'); return { v: v || '', id: id || '', k: k || '' }; }
function go(v, id, k) { const h = '#' + [v, id, k].filter(Boolean).join('~'); if (location.hash === h) render(true); else location.hash = h; }
window.addEventListener('hashchange', () => { syncCountSubs(); render(true); window.scrollTo(0, 0); });

/* ---------------- rendering ---------------- */
let lastView = '';
function render(full) {
  const r = route();
  if (!S.me && r.v !== 'login') { if (D) go('login'); return; }
  if (S.me && S.me.type === 'crew' && !['counts', 'count', 'box', 'report'].includes(r.v)) { go('counts'); return; }
  const key = r.v + '|' + r.id + '|' + r.k;
  const fresh = full || key !== lastView; lastView = key;
  topbar(r); tabs(r); if (fresh) main().onclick = null;
  const V = { login: vLogin, home: vHome, counts: vCounts, count: vCount, box: vBox, report: vReport, new: vNew, inventory: vInventory, team: vTeam, alloc: vAlloc }[r.v] || vHome;
  V(r, fresh);
}
function topbar(r) {
  const back = { count: ['counts'], box: ['count', r.id], report: ['count', r.id], new: ['counts'], alloc: ['home'] }[r.v];
  const me = S.me;
  $('#top').innerHTML = (back ? `<button class="back" id="backBtn">${ICON.back}Back</button>` : r.v === 'login' ? '' : '<span class="logo">GEAR FLOW</span>') +
    `<span class="sync"><span class="dot ${navigator.onLine ? 'on' : 'off'}"></span>${navigator.onLine ? 'Live' : 'Offline · saving on phone'}</span>` +
    (me ? `<button class="who" id="whoBtn" aria-label="Account">${esc((me.name || '?').split(' ').map(x => x[0]).join('').slice(0, 2).toUpperCase())}</button>` : '');
  const b = $('#backBtn'); if (b) b.onclick = () => go(...back);
  const w = $('#whoBtn'); if (w) w.onclick = accountSheet;
}
function tabs(r) {
  const n = $('#tabs');
  if (!S.me || S.me.type === 'crew' || r.v === 'login') { n.hidden = true; document.body.classList.remove('has-tabs'); return; }
  const t = [['home', ICON.home, 'Home'], ['counts', ICON.counts, 'Counts'], ['inventory', ICON.inv, 'Inventory']];
  if (can.admin()) t.push(['team', ICON.team, 'Team']);
  const on = ['count', 'box', 'report', 'new'].includes(r.v) ? 'counts' : r.v;
  n.style.gridTemplateColumns = `repeat(${t.length},minmax(0,1fr))`;
  n.innerHTML = t.map(([v, i, l]) => `<a href="#${v}" class="${on === v ? 'on' : ''}">${i}${l}</a>`).join('');
  n.hidden = false; document.body.classList.add('has-tabs');
}
function accountSheet() {
  const me = S.me;
  const el = sheet(`<h2>${esc(me.name)}</h2><p class="meta">${esc(ROLE[me.role] || me.role)}${me.team ? ' · ' + esc(me.team) : ''}${me.username ? ' · username ' + esc(me.username) : ''}</p>
  ${me.type === 'staff' ? `<label class="fld">New password<input id="np" type="password" autocomplete="new-password" minlength="6"></label><button class="btn" id="npGo" style="margin-top:10px">Change my password</button>` : ''}
  <div class="row" style="margin-top:18px"><button class="btn dark" id="outGo" style="flex:1">Sign out</button><button class="btn" data-close>Close</button></div>`);
  el.querySelector('#outGo').onclick = () => { closeSheet(); logout(); };
  const np = el.querySelector('#npGo'); if (np) np.onclick = async () => { const v = $('#np').value; if (v.length < 6) { toast('At least 6 characters', true); return; } try { await D.changePassword(v); closeSheet(); toast('Password changed'); } catch (e) { toast(/recent/.test(e.code || '') ? 'Sign out and in again, then change it.' : errText(e), true); } };
}
const main = () => $('#main');

/* ---------- login ---------- */
async function vLogin(r, fresh) {
  if (!fresh) return;
  let crewSaved = {}; try { crewSaved = JSON.parse(localStorage.getItem('kc-crew-last') || '{}'); } catch (e) {}
  main().innerHTML = `<section class="hero"><span class="logo big">GEAR FLOW</span><h1>Equipment &amp; Asset Management</h1><p>Track every item. Manage every movement. Maintain complete inventory control.</p></section>
  <section class="wrap narrow">
    <div class="seg2" role="tablist"><button role="tab" id="tCrew" class="on" aria-selected="true">Crew</button><button role="tab" id="tStaff" aria-selected="false">Admin / Supervisor</button></div>
    <form id="fCrew" class="stack" autocomplete="off">
      <label class="fld">Your name<input id="cName" required maxlength="40" value="${esc(crewSaved.name || '')}" autocomplete="name"></label>
      <label class="fld">Team<select id="cTeam" required><option value="">Loading teams…</option></select></label>
      <label class="fld">Team PIN<input id="cPin" required inputmode="numeric" pattern="[0-9]*" maxlength="8" class="pin" autocomplete="off"></label>
      <button class="btn pri big" id="cGo">Start counting</button>
      <p class="meta center">No email or account needed. Your admin gives each team its PIN.</p>
    </form>
    <form id="fStaff" class="stack" hidden>
      <label class="fld">Username or email<input id="sUser" required autocapitalize="none" autocomplete="username"></label>
      <label class="fld">Password<input id="sPw" type="password" required autocomplete="current-password"></label>
      <button class="btn pri big" id="sGo">Sign in</button>
      <button type="button" class="btn" id="sForgot">Forgot password?</button>
    </form>
    <div id="setup"></div>
    <p class="note" id="lMsg" ${loginMsg ? '' : 'hidden'}>${esc(loginMsg)}</p>
  </section>`;
  loginMsg = '';
  const tab = crew => { $('#fCrew').hidden = !crew; $('#fStaff').hidden = crew; $('#tCrew').classList.toggle('on', crew); $('#tStaff').classList.toggle('on', !crew); $('#tCrew').setAttribute('aria-selected', crew); $('#tStaff').setAttribute('aria-selected', !crew); };
  $('#tCrew').onclick = () => tab(true); $('#tStaff').onclick = () => tab(false);
  const msg = t => { const m = $('#lMsg'); m.textContent = t; m.hidden = !t; };
  // Anonymous sign-in lets the login screen read team names and the setup state.
  try {
    await D.anon();
    const [teams, own] = await Promise.all([D.list('teamsPublic'), D.get('config/owner')]);
    const sel = $('#cTeam'); if (!sel) return;
    const act = teams.filter(t => t.active !== false).sort((a, b) => a.name.localeCompare(b.name));
    sel.innerHTML = act.length ? act.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('') : '<option value="">No teams yet: ask your admin</option>';
    if (crewSaved.teamId) sel.value = crewSaved.teamId;
    if (!own) setupOwner();
  } catch (e) { msg(errText(e)); }
  $('#fCrew').onsubmit = async e => {
    e.preventDefault(); const name = $('#cName').value.trim(), teamId = $('#cTeam').value, pin = $('#cPin').value.trim();
    if (!name || !teamId || !pin) return; $('#cGo').disabled = true; $('#cGo').textContent = 'Checking…';
    try {
      const uid = await D.anon();
      await D.set('sessions/' + uid, { teamId, pin, name, at: D.now() });
      try { localStorage.setItem('kc-crew-last', JSON.stringify({ name, teamId })); } catch (x) {}
      await onUser({ uid, anon: true });
    } catch (x) { msg(/permission/.test(x.code || '') ? 'Wrong PIN for this team, or the team is paused.' : errText(x)); $('#cGo').disabled = false; $('#cGo').textContent = 'Start counting'; }
  };
  $('#sForgot').onclick = async () => {
    const u = $('#sUser').value.trim(); if (!u) { msg('Type your email address in the first box, then tap Forgot password.'); return; }
    try { await D.resetPassword(u); msg('Reset link sent to ' + u + '. Check your inbox (and spam).'); }
    catch (x) { msg(x && x.code === 'no-email' ? 'This login has no email. Ask your admin to remove it and create a new one.' : errText(x)); }
  };
  $('#fStaff').onsubmit = async e => {
    e.preventDefault(); $('#sGo').disabled = true; $('#sGo').textContent = 'Signing in…';
    try { await D.staffLogin($('#sUser').value, $('#sPw').value); } catch (x) { msg(errText(x)); $('#sGo').disabled = false; $('#sGo').textContent = 'Sign in'; }
  };
}
function setupOwner() {
  const el = $('#setup'); if (!el) return;
  el.innerHTML = `<div class="card setup"><h2>First-time setup</h2><p class="meta">Create the owner Admin account. It has full access and can never be removed or demoted.</p>
  <form id="fOwn" class="stack"><label class="fld">Your name<input id="oName" required value=""></label>
  <label class="fld">Your email (used to sign in and to reset a forgotten password)<input id="oUser" type="email" required autocapitalize="none" autocomplete="email"></label>
  <label class="fld">Password (min 8)<input id="oPw" type="password" required minlength="8" autocomplete="new-password"></label>
  <button class="btn dark big" id="oGo">Create owner account</button></form></div>`;
  $('#fOwn').onsubmit = async e => {
    e.preventDefault(); const b = $('#oGo'); b.disabled = true; b.textContent = 'Creating…';
    try {
      const user = $('#oUser').value.trim().toLowerCase(), name = $('#oName').value.trim();
      S.settingUp = true;
      const uid = await D.createOwnAccount(user, $('#oPw').value);
      await D.batch([{ t: 'set', p: 'config/owner', d: { uid, at: D.now() } }, { t: 'set', p: 'staff/' + uid, d: { name, username: user, role: 'admin', active: true, createdAt: D.now() } }]);
      S.settingUp = false; await onUser({ uid, anon: false });
    } catch (x) { S.settingUp = false; const m = $('#lMsg'); m.textContent = errText(x); m.hidden = false; b.disabled = false; b.textContent = 'Create owner account'; }
  };
}

/* ---------- home (staff) ---------- */
function vHome(r, fresh) {
  const boxes = [...S.boxes.values()], out = boxes.filter(b => b.status === 'out');
  const units = bs => bs.reduce((a, b) => a + (b.items || []).reduce((x, i) => x + (+i.q || 1), 0), 0);
  const open = [...S.counts.values()].filter(c => c.status === 'open').sort((a, b) => tms(b.createdAt) - tms(a.createdAt));
  const month = Date.now() - 30 * 864e5;
  const missing = [...S.counts.values()].filter(c => c.kind === 'in' && c.status === 'closed' && tms(c.closedAt) > month).reduce((a, c) => a + ((c.summary && c.summary.missing) || 0), 0);
  const hr = new Date().getHours();
  main().innerHTML = `<section class="wrap">
    <h1 class="h1">Good ${hr < 12 ? 'morning' : hr < 17 ? 'afternoon' : 'evening'}, ${esc((S.me.name || '').split(' ')[0])}</h1>
    <div class="stats four">
      <div><b class="ok">${boxes.length - out.length}</b><span>cases &amp; items in stock<br>${units(boxes.filter(b => b.status !== 'out'))} units (warehouse + trucks)</span></div>
      <div><b class="warn">${out.length}</b><span>out on shows<br>${units(out)} units</span></div>
      <div><b>${open.length}</b><span>counts running now</span></div>
      <div class="${missing ? 'alert' : ''}"><b class="${missing ? 'bad' : ''}">${missing}</b><span>missing after returns (30 days)</span></div>
    </div>
    ${can.write() ? `<a class="btn pri big" href="#alloc">${ICON.up}Allocate kit from TM BOM</a><a class="btn big" href="#new" style="margin-top:8px">Upload packing list to count</a>` : ''}
    <div class="sec-t">LIVE NOW</div>
    <div id="homeCounts">${open.length ? open.map(countCard).join('') : `<div class="empty">${S.ready ? 'No counts running.' : 'Loading…'}</div>`}</div>
    ${!boxes.length && can.write() ? `<div class="card"><b>Inventory is empty.</b><p class="meta">Open Inventory → Import to load the inventory file, so the app knows what is in the warehouse and what is out.</p></div>` : ''}
  </section>`;
}
function countCard(c) {
  const p = countProg(c.id);
  const fig = p ? `<b>${p.got}<small>/${p.exp}</small></b><span>${p.exp - p.got ? (p.exp - p.got) + ' to find' : 'complete'}</span>` : `<b>${c.nUnits || 0}</b><span>units</span>`;
  return `<a class="card jc" href="#count~${esc(c.id)}"><div class="jc-t"><div><span class="pill ${KIND[c.kind]?.c || ''}">${esc(KIND[c.kind]?.t || '')}</span>${c.status === 'closed' ? ' <span class="pill p-closed">Closed</span>' : ''}<h3>${esc(c.name)}</h3><div class="meta">${esc([c.truck, c.date].filter(Boolean).join(' · '))} · ${c.nBoxes || 0} boxes</div></div><div class="jc-n">${fig}</div></div>${p && p.exp ? `<div class="meter"><i style="width:${Math.round(p.got / p.exp * 100)}%"></i></div>` : ''}</a>`;
}

/* ---------- counts list ---------- */
function vCounts(r, fresh) {
  const all = [...S.counts.values()].sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || tms(b.createdAt) - tms(a.createdAt));
  const list = S.me.type === 'crew' ? all.filter(c => c.status === 'open') : all;
  let html = '', closedHead = false;
  for (const c of list) { if (c.status === 'closed' && !closedHead) { html += '<div class="sec-t">CLOSED</div>'; closedHead = true; } html += countCard(c); }
  main().innerHTML = `<section class="wrap">
    ${S.me.type === 'crew' ? `<p class="meta" style="margin:0">Signed in as <b>${esc(S.me.name)}</b> · ${esc(S.me.team || 'crew')}</p>` : ''}
    <h1 class="h1">Counts</h1>
    ${can.write() ? '<a class="btn pri big" href="#new">+ New count</a>' : ''}
    <div>${html || `<div class="empty">${S.ready ? (S.me.type === 'crew' ? 'No counts are open. Your supervisor starts one.' : 'No counts yet.') : 'Loading…'}</div>`}</div>
  </section>`;
}

/* ---------- one count ---------- */
function vCount(r, fresh) {
  const c = S.counts.get(r.id);
  if (!c) { main().innerHTML = `<section class="wrap"><div class="empty">${S.ready ? 'Count not found.' : 'Loading…'}</div></section>`; return; }
  const plan = planOf(r.id), p = countProg(r.id);
  if (fresh || !$('#cHead')) {
    main().innerHTML = `<section class="wrap">
      <div id="cHead"></div>
      <div class="scan" id="scanArea">
        <form class="scanbox" id="scanF" autocomplete="off"><input id="scanIn" placeholder="Box number, serial or scan" aria-label="Box number or serial" enterkeyhint="go" autocapitalize="characters" spellcheck="false"><button type="button" class="ib" id="camBtn" aria-label="Scan with camera">${ICON.cam}</button></form>
        <div class="flash" id="flash"><span class="ic">›</span><div><b>Find a box</b><span class="meta">Type its number, scan its QR label, or scan a serial barcode.</span></div></div>
      </div>
      <div class="chips" id="chips"></div>
      <div id="boxList"></div>
      <div class="row" style="margin-top:18px"><a class="btn dark" href="#report~${esc(r.id)}">Summary &amp; report</a></div>
    </section>`;
    $('#scanF').onsubmit = e => { e.preventDefault(); const v = $('#scanIn').value; $('#scanIn').value = ''; handleCode(v, r.id, null); };
    $('#camBtn').onclick = () => camera(code => handleCode(code, r.id, null));
    $('#chips').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { S.cfilter = b.dataset.f; vCount(r, false); } };
  }
  $('#cHead').innerHTML = `<div class="jh"><div><span class="pill ${KIND[c.kind]?.c}">${esc(KIND[c.kind]?.t)}</span>${c.status === 'closed' ? ' <span class="pill p-closed">Closed</span>' : ''}<h2>${esc(c.name)}</h2><div class="meta">${esc([c.truck, c.date].filter(Boolean).join(' · '))}</div></div>
    <div class="big-n">${p ? p.got : '…'}<small>/${p ? p.exp : c.nUnits || 0}</small><span class="lbl">units counted</span></div></div>
    <div class="meter"><i style="width:${p && p.exp ? Math.round(p.got / p.exp * 100) : 0}%"></i></div>
    <div class="meta" style="margin-top:6px">${p ? `${p.boxesDone} of ${p.boxes} boxes complete${p.flagged ? ' · ' + p.flagged + ' flagged' : ''}${p.extras ? ' · ' + p.extras + ' extra' : ''}` : 'Loading list…'}</div>
    ${c.status === 'closed' ? '<p class="note">This count is closed. Ask a supervisor to reopen it to make changes.</p>' : ''}`;
  if (!plan) { $('#boxList').innerHTML = '<div class="empty">Loading list…</div>'; return; }
  const st = S.states.get(r.id) || new Map();
  const rows = plan.map(b => ({ b, p: boxProg(b, st.get(b.k)) }));
  const F = [['todo', 'To do', rows.filter(x => !x.p.done).length], ['done', 'Complete', rows.filter(x => x.p.done && !x.p.flagged).length], ['flag', 'Flagged', rows.filter(x => x.p.flagged).length], ['all', 'All', rows.length]];
  $('#chips').innerHTML = F.map(([k, t, n]) => `<button class="chip ${S.cfilter === k ? 'on' : ''}" data-f="${k}">${t} · ${n}</button>`).join('');
  const show = rows.filter(x => S.cfilter === 'all' || (S.cfilter === 'todo' && !x.p.done) || (S.cfilter === 'done' && x.p.done && !x.p.flagged) || (S.cfilter === 'flag' && x.p.flagged));
  let html = '', cat = null;
  for (const { b, p } of show) {
    if (b.cat !== cat) { cat = b.cat; html += `<div class="cat">${esc(cat)}</div>`; }
    const stt = st.get(b.k);
    html += `<a class="ln ${p.flagged ? 'over' : p.done ? 'done' : p.started ? 'part' : ''}" href="#box~${esc(r.id)}~${esc(b.k)}"><div><b>${/^[A-Z]-/i.test(b.boxNo) ? '' : 'Box '}${esc(b.boxNo)}${b.desc ? ' · ' + esc(b.desc) : ''}</b><small>${b.loc ? esc(b.loc) + ' · ' : ''}${b.items.length} lines${stt && stt.by ? ' · ' + esc(stt.by) + ' ' + hhmm(stt.at) : ''}${p.flagged ? ' · ' + p.flagged + ' flagged' : ''}</small></div><span class="cnt">${p.got}<span>/${p.exp}</span></span></a>`;
  }
  const ex = S.extras.get(r.id) || [];
  if (ex.length && (S.cfilter === 'flag' || S.cfilter === 'all')) { html += '<div class="cat">EXTRA / NOT ON LIST</div>' + ex.map(e => `<div class="ln over"><div><b>${esc(e.text)}</b><small>${esc([e.boxNo && 'Found in box ' + e.boxNo, e.by, hhmm(e.at)].filter(Boolean).join(' · '))}</small></div><span class="cnt">${e.qty || 1}</span></div>`).join(''); }
  $('#boxList').innerHTML = html || `<div class="empty">${S.cfilter === 'todo' ? 'Every box is complete.' : 'Nothing here.'}</div>`;
}

function handleCode(raw, countId, boxK) {
  let code = String(raw || '').trim(); if (!code) return;
  const m = /^(?:GF|KC)\|BOX\|(.+)$/i.exec(code); if (m) code = m[1];
  const c = S.counts.get(countId), plan = planOf(countId); if (!c || !plan) return;
  const n = norm(code);
  const box = plan.find(b => norm(b.boxNo) === n);
  if (box) { flash('ok', 'Box ' + box.boxNo, box.desc || ''); go('box', countId, box.k); return; }
  let found = null;
  for (const b of plan) b.items.forEach((it, i) => { if (!found && ((it.inv && norm(it.inv) === n) || (it.s && norm(it.s) === n))) found = { b, i, it }; });
  if (found) {
    const st = (S.states.get(countId) || new Map()).get(found.b.k);
    if (st && st.got && +st.got[found.i] >= found.it.q) { flash('dup', 'Already counted', found.it.n + ' · ' + (found.it.inv || found.it.s) + ' · ' + found.b.boxNo); return; }
    if (c.status === 'closed') { flash('bad', 'Count is closed', ''); return; }
    writeState(countId, found.b.k, { got: { [found.i]: found.it.q }, ser: { [found.i]: true } });
    flash('ok', found.it.n, [found.it.inv, found.it.s].filter(Boolean).join(' · ') + ' · ' + found.b.boxNo);
    if (found.b.k !== boxK) go('box', countId, found.b.k);
    return;
  }
  flash('warn', 'Not on this list: ' + code, boxK ? 'Tap “Add extra” to record it.' : 'Check the box number, or open a box and add it as extra.');
  S.lastUnknown = code;
}
function writeState(countId, k, d) {
  const c = S.counts.get(countId); if (!c || c.status === 'closed' || !can.scan()) { toast('Not allowed', true); return; }
  bg(D.set(`counts/${countId}/state/${k}`, { ...d, by: S.me.name, uid: S.me.uid, at: D.now() }, true));
}

/* ---------- one box ---------- */
function vBox(r, fresh) {
  const c = S.counts.get(r.id), plan = planOf(r.id);
  if (!c || !plan) { main().innerHTML = '<section class="wrap"><div class="empty">Loading…</div></section>'; return; }
  const idx = plan.findIndex(b => b.k === r.k), b = plan[idx];
  if (!b) { main().innerHTML = '<section class="wrap"><div class="empty">Box not found.</div></section>'; return; }
  const st = (S.states.get(r.id) || new Map()).get(b.k) || {}, p = boxProg(b, st), closed = c.status === 'closed';
  if (fresh || !$('#bHead')) {
    main().innerHTML = `<section class="wrap">
      <form class="scanbox" id="scanF" autocomplete="off"><input id="scanIn" placeholder="Next box number, or scan serial" aria-label="Box number or serial" enterkeyhint="go" autocapitalize="characters" spellcheck="false"><button type="button" class="ib" id="camBtn" aria-label="Scan with camera">${ICON.cam}</button></form>
      <div class="flash" id="flash" hidden></div>
      <div id="bHead"></div><div id="items" class="list"></div><div id="bActs"></div>
    </section>`;
    $('#scanF').onsubmit = e => { e.preventDefault(); const v = $('#scanIn').value; $('#scanIn').value = ''; $('#flash').hidden = false; handleCode(v, r.id, r.k); };
    $('#camBtn').onclick = () => camera(code => { $('#flash').hidden = false; handleCode(code, r.id, r.k); });
    $('#items').onclick = e => itemClick(e, r);
    const lf = S.lastFlash; if (lf && Date.now() - lf.t < 4000) { const f = $('#flash'); f.hidden = false; f.className = 'flash ' + lf.type; f.innerHTML = `<span class="ic">${{ ok: '✓', warn: '+', dup: '!', bad: '×' }[lf.type] || '›'}</span><div><b>${esc(lf.title)}</b><span class="meta">${esc(lf.sub || '')}</span></div>`; }
  }
  $('#bHead').innerHTML = `<div class="card"><div class="jh"><div><div class="meta">${esc(b.cat)}${b.sheet ? ' · ' + esc(b.sheet) : ''} · box ${idx + 1} of ${plan.length}</div><h2>${/^[A-Z]-/i.test(b.boxNo) ? '' : 'Box '}${esc(b.boxNo)}</h2><div class="meta">${esc([b.desc, b.loc, b.dims, b.weight && b.weight + (/kg/i.test(b.weight) ? '' : ' kg')].filter(Boolean).join(' · '))}</div></div><div class="big-n">${p.got}<small>/${p.exp}</small></div></div>${st.by ? `<div class="meta">Last: ${esc(st.by)} ${hhmm(st.at)}</div>` : ''}${st.note ? `<p class="note">${esc(st.note)}</p>` : ''}</div>`;
  $('#items').innerHTML = b.items.map((it, i) => {
    const g = +(st.got && st.got[i]) || 0, ok = g >= it.q, fl = st.flag && st.flag[i], ser = st.ser && st.ser[i];
    const sub = [it.inv, it.m && !it.n.includes(String(it.m).toUpperCase()) ? it.m : '', it.s ? 'S/N ' + it.s + (ser ? ' ✓ checked' : '') : '', it.r].filter(Boolean).join(' · ');
    return `<div class="it ${ok ? 'ok' : ''} ${fl ? 'fl' : ''}" data-i="${i}">
      <button class="tick" data-a="tick" aria-label="${ok ? 'Untick' : 'Tick'} ${esc(it.n)}" ${closed ? 'disabled' : ''}>${ok ? ICON.check : ''}</button>
      <div class="it-t"><b>${esc(it.n)}</b><small>${esc(sub)}${fl ? ` · <span class="bad">${esc(fl)}</span>` : ''}</small>${it.s && !ser && !closed ? '<button class="mini" data-a="ser">Check serial</button>' : ''}</div>
      ${it.q > 1 ? `<div class="stp"><button class="pm" data-a="dec" aria-label="Minus one" ${closed ? 'disabled' : ''}>−</button><button class="cnt" data-a="set" ${closed ? 'disabled' : ''}>${g}<span>/${it.q}</span></button><button class="pm add" data-a="inc" aria-label="Plus one" ${closed ? 'disabled' : ''}>+</button></div>` : `<span class="cnt">${g}<span>/1</span></span>`}
    </div>`;
  }).join('');
  const next = plan.slice(idx + 1).concat(plan.slice(0, idx)).find(x => !boxProg(x, (S.states.get(r.id) || new Map()).get(x.k)).done);
  $('#bActs').innerHTML = closed ? '' : `<div class="acts"><button class="btn pri big" id="allGo">${p.done ? 'Next box' : 'All present: next box'}</button><button class="btn danger" id="flagGo">Missing / damaged</button></div>
    <div class="row" style="margin-top:10px"><button class="btn" id="extraGo">+ Add extra item</button>${S.lastUnknown ? `<span class="meta">Last unknown: ${esc(S.lastUnknown)}</span>` : ''}</div>`;
  if (closed) return;
  $('#allGo').onclick = () => {
    if (!p.done) { const got = {}; b.items.forEach((it, i) => got[i] = it.q); writeState(r.id, b.k, { got, done: true }); flash('ok', 'Box ' + b.boxNo + ' complete', ''); }
    if (next && next.k !== b.k) go('box', r.id, next.k); else go('count', r.id);
  };
  $('#flagGo').onclick = () => flagSheet(r, b, st);
  $('#extraGo').onclick = () => extraSheet(r, b);
}
function itemClick(e, r) {
  const btn = e.target.closest('[data-a]'); if (!btn) return;
  const i = +btn.closest('[data-i]').dataset.i, plan = planOf(r.id), b = plan.find(x => x.k === r.k), it = b.items[i];
  const st = (S.states.get(r.id) || new Map()).get(b.k) || {}, g = +(st.got && st.got[i]) || 0;
  const a = btn.dataset.a;
  if (a === 'tick') { const v = g >= it.q ? 0 : it.q; writeState(r.id, b.k, { got: { [i]: v } }); if (v) beep('ok'); }
  else if (a === 'inc') { writeState(r.id, b.k, { got: { [i]: D.inc(1) } }); beep('ok'); }
  else if (a === 'dec') { if (g > 0) writeState(r.id, b.k, { got: { [i]: D.inc(-1) } }); }
  else if (a === 'set') {
    const el = sheet(`<h2>How many?</h2><p class="meta">${esc(it.n)} · expected ${it.q}</p><label class="fld">Counted<input id="nVal" type="number" inputmode="numeric" min="0" value="${g}"></label><div class="row" style="margin-top:14px"><button class="btn pri" id="nOk" style="flex:1">Save</button><button class="btn" data-close>Cancel</button></div>`);
    const save = () => { const v = Math.max(0, Math.round(+$('#nVal').value || 0)); closeSheet(); writeState(r.id, b.k, { got: { [i]: v } }); };
    el.querySelector('#nOk').onclick = save; el.querySelector('#nVal').onkeydown = ev => { if (ev.key === 'Enter') save(); }; el.querySelector('#nVal').select();
  }
  else if (a === 'ser') {
    const el = sheet(`<h2>Check serial</h2><p class="meta">${esc(it.n)}. Type the last 4 characters printed on the unit's label.</p><label class="fld">Last 4<input id="sVal" maxlength="6" autocapitalize="characters" spellcheck="false"></label><p class="note" id="sMsg" hidden></p><div class="row" style="margin-top:14px"><button class="btn pri" id="sOk" style="flex:1">Check</button><button class="btn" data-close>Cancel</button></div>`);
    const chk = () => {
      const v = norm($('#sVal').value); if (!v) return;
      if (norm(it.s).endsWith(v)) { closeSheet(); writeState(r.id, b.k, { got: { [i]: 1 }, ser: { [i]: true } }); flash('ok', 'Serial matches', it.n); $('#flash') && ($('#flash').hidden = false); }
      else { const m = $('#sMsg'); m.hidden = false; m.innerHTML = `Doesn't match the list (ends …${esc(it.s.slice(-4))}). This may be a different unit. <button class="mini" id="sFlag">Record as different unit</button>`; beep('bad'); $('#sFlag').onclick = () => { closeSheet(); writeState(r.id, b.k, { got: { [i]: 1 }, flag: { [i]: 'different serial …' + v } }); }; }
    };
    el.querySelector('#sOk').onclick = chk; el.querySelector('#sVal').onkeydown = ev => { if (ev.key === 'Enter') chk(); };
  }
}
function flagSheet(r, b, st) {
  const el = sheet(`<h2>Missing or damaged</h2><p class="meta">Box ${esc(b.boxNo)}. Mark the items with a problem.</p>
  <div class="list">${b.items.map((it, i) => `<label class="flagrow"><span>${esc(it.n)}${it.s ? ' <small class="meta">' + esc(it.s) + '</small>' : ''}</span><select data-i="${i}"><option value="">OK</option><option value="missing" ${st.flag && st.flag[i] === 'missing' ? 'selected' : ''}>Missing</option><option value="damaged" ${st.flag && st.flag[i] === 'damaged' ? 'selected' : ''}>Damaged</option></select></label>`).join('')}</div>
  <label class="fld">Note<textarea id="fNote" rows="2" placeholder="What happened?">${esc(st.note || '')}</textarea></label>
  <div class="row" style="margin-top:14px"><button class="btn pri" id="fOk" style="flex:1">Save</button><button class="btn" data-close>Cancel</button></div>`);
  el.querySelector('#fOk').onclick = () => {
    const flag = {}, got = {};
    el.querySelectorAll('select[data-i]').forEach(s => { const i = +s.dataset.i; flag[i] = s.value || D.delField(); if (s.value === 'missing') got[i] = 0; });
    const note = el.querySelector('#fNote').value.trim(); closeSheet(); writeState(r.id, b.k, { flag, got, note }); toast('Saved');
  };
}
function extraSheet(r, b) {
  const el = sheet(`<h2>Add extra item</h2><p class="meta">Something in box ${esc(b.boxNo)} that is not on the list.</p><label class="fld">What is it? (name, serial)<input id="xText" value="${esc(S.lastUnknown || '')}"></label><label class="fld">Quantity<input id="xQty" type="number" inputmode="numeric" min="1" value="1"></label><div class="row" style="margin-top:14px"><button class="btn pri" id="xOk" style="flex:1">Add</button><button class="btn" data-close>Cancel</button></div>`);
  el.querySelector('#xOk').onclick = () => {
    const text = $('#xText').value.trim(), qty = Math.max(1, +$('#xQty').value || 1); if (!text) return; closeSheet(); S.lastUnknown = '';
    bg(D.set(`counts/${r.id}/extras/${D.newId()}`, { text, qty, boxNo: b.boxNo, by: S.me.name, uid: S.me.uid, at: D.now() }));
    toast('Extra item recorded');
  };
}

/* ---------- camera ---------- */
let camStop = null;
async function camera(onCode) {
  const ov = document.createElement('div'); ov.className = 'cam';
  ov.innerHTML = `<video playsinline muted></video><div class="vf"></div><div class="camtop"><button class="btn dark" id="camX">Close</button><span id="camMsg">Point at a barcode or QR label</span></div>`;
  document.body.appendChild(ov);
  const video = ov.querySelector('video'); let last = '', lastT = 0, stopped = false;
  const stop = () => { stopped = true; try { camStop && camStop(); } catch (e) {} camStop = null; ov.remove(); };
  ov.querySelector('#camX').onclick = stop;
  const hit = code => { const t = Date.now(); if (code === last && t - lastT < 2500) return; last = code; lastT = t; stop(); onCode(code); };
  try {
    if ('BarcodeDetector' in window) {
      const det = new BarcodeDetector();
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream; await video.play();
      camStop = () => stream.getTracks().forEach(t => t.stop());
      const loop = async () => { if (stopped) return; try { const r = await det.detect(video); if (r && r.length) { hit(r[0].rawValue); return; } } catch (e) {} setTimeout(loop, 120); };
      loop();
    } else {
      const { BrowserMultiFormatReader } = await import('@zxing/browser');
      const reader = new BrowserMultiFormatReader();
      const ctl = await reader.decodeFromConstraints({ video: { facingMode: 'environment' } }, video, (res) => { if (res && !stopped) hit(res.getText()); });
      camStop = () => ctl.stop();
    }
  } catch (e) { ov.querySelector('#camMsg').textContent = 'Camera not available: allow camera access for this site, or type the code.'; }
}

/* ---------- report ---------- */
function reportData(id) {
  const c = S.counts.get(id), plan = planOf(id) || [], st = S.states.get(id) || new Map(), ex = S.extras.get(id) || [];
  const rows = [], missing = []; let exp = 0, got = 0;
  for (const b of plan) { const s = st.get(b.k) || {}; b.items.forEach((it, i) => { const g = +(s.got && s.got[i]) || 0, fl = (s.flag && s.flag[i]) || ''; exp += it.q; got += Math.min(g, it.q); const row = { b, it, g, fl, by: s.by || '', note: s.note || '' }; rows.push(row); if (g < it.q || fl) missing.push(row); }); }
  return { c, plan, rows, missing, extras: ex, exp, got };
}
function vReport(r, fresh) {
  const R = reportData(r.id); if (!R.c) { main().innerHTML = '<section class="wrap"><div class="empty">Loading…</div></section>'; return; }
  const short = R.missing.filter(x => x.g < x.it.q).reduce((a, x) => a + x.it.q - x.g, 0);
  main().innerHTML = `<section class="wrap">
    <span class="pill ${KIND[R.c.kind]?.c}">${esc(KIND[R.c.kind]?.t)}${R.c.status === 'closed' ? ' · closed ' + hhmm(R.c.closedAt) : ''}</span>
    <h1 class="h1">${esc(R.c.name)}</h1><div class="meta">${esc([R.c.truck, R.c.date, R.c.source].filter(Boolean).join(' · '))}</div>
    <div class="stats"><div><b>${R.exp}</b><span>expected</span></div><div><b class="ok">${R.got}</b><span>counted</span></div><div class="${short ? 'alert' : ''}"><b class="${short ? 'bad' : ''}">${short}</b><span>missing</span></div></div>
    <div class="sec-t">MISSING / FLAGGED (${R.missing.length} LINES)</div>
    <div class="card tight">${R.missing.slice(0, 80).map(x => `<div class="rrow"><div><b>${esc(x.it.n)}</b><small>Box ${esc(x.b.boxNo)}${x.it.s ? ' · ' + esc(x.it.s) : ''}${x.fl ? ' · ' + esc(x.fl) : ''}</small></div><b class="bad">${x.g}/${x.it.q}</b></div>`).join('') || '<p class="meta">Nothing missing.</p>'}${R.missing.length > 80 ? `<p class="meta">…and ${R.missing.length - 80} more in the Excel file.</p>` : ''}</div>
    ${R.extras.length ? `<div class="sec-t">EXTRA / NOT ON LIST</div><div class="card tight">${R.extras.map(e => `<div class="rrow"><div><b>${esc(e.text)}</b><small>${esc([e.boxNo && 'Box ' + e.boxNo, e.by].filter(Boolean).join(' · '))}</small></div><b class="warn">${e.qty || 1}</b></div>`).join('')}</div>` : ''}
    <div class="stack" style="margin-top:14px">
      <button class="btn pri big" id="xlsGo">${ICON.down}Excel report (packing-list format)</button>
      <button class="btn" id="copyGo">Copy summary for WhatsApp / email</button>
      ${can.write() ? `<button class="btn dark" id="closeGo">${R.c.status === 'closed' ? 'Reopen count' : 'Close count and update inventory'}</button>` : ''}
      ${can.write() && R.c.status === 'closed' && R.c.kind === 'out' ? `<button class="btn" id="retGo">Start receive-in from this count</button>` : ''}
      ${can.admin() ? '<button class="btn danger" id="delGo">Delete this count</button>' : ''}
    </div><textarea id="copyTxt" hidden class="copytxt"></textarea>
  </section>`;
  $('#xlsGo').onclick = () => excelReport(r.id);
  $('#copyGo').onclick = () => { const t = summaryText(R, short); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => toast('Summary copied'), () => { const a = $('#copyTxt'); a.hidden = false; a.value = t; a.select(); }); };
  const cg = $('#closeGo'); if (cg) cg.onclick = () => closeCount(r.id, R, short);
  const rg = $('#retGo'); if (rg) rg.onclick = () => { S.newFrom = r.id; go('new'); };
  const dg = $('#delGo'); if (dg) dg.onclick = async () => { if (dg.dataset.arm !== '1') { dg.dataset.arm = '1'; dg.textContent = 'Tap again to delete for everyone'; return; } dg.disabled = true; try { const ops = []; for (const sc of ['plan', 'state', 'extras']) (await D.list(`counts/${r.id}/${sc}`)).forEach(d => ops.push({ t: 'del', p: `counts/${r.id}/${sc}/${d.id}` })); ops.push({ t: 'del', p: 'counts/' + r.id }); await D.batch(ops); toast('Count deleted'); go('counts'); } catch (e) { toast(errText(e), true); dg.disabled = false; } };
}
function summaryText(R, short) {
  let s = `${KIND[R.c.kind].t.toUpperCase()}: ${R.c.name}${R.c.truck ? ' (' + R.c.truck + ')' : ''} · ${R.c.date || ''}\nCounted ${R.got}/${R.exp} · missing ${short} · extra ${R.extras.length}\n`;
  if (R.missing.length) s += '\nMISSING / FLAGGED:\n' + R.missing.map(x => `- Box ${x.b.boxNo}: ${x.it.n}${x.it.s ? ' [' + x.it.s + ']' : ''} ${x.g}/${x.it.q}${x.fl ? ' (' + x.fl + ')' : ''}`).join('\n') + '\n';
  if (R.extras.length) s += '\nEXTRA:\n' + R.extras.map(e => `- ${e.text}${e.boxNo ? ' (box ' + e.boxNo + ')' : ''} x${e.qty || 1}`).join('\n') + '\n';
  return s;
}
async function closeCount(id, R, short) {
  const c = R.c, reopen = c.status === 'closed';
  try {
    if (reopen) { await D.update('counts/' + id, { status: 'open' }); toast('Count reopened'); return; }
    const ops = [{ t: 'update', p: 'counts/' + id, d: { status: 'closed', closedAt: D.now(), closedBy: S.me.name, summary: { exp: R.exp, got: R.got, missing: short, extras: R.extras.length } } }];
    const moves = [];
    if (c.kind !== 'stock') {
      const st = S.states.get(id) || new Map(), now = Date.now();
      for (const b of R.plan) { const key = invKey(b.boxNo); if (!S.boxes.has(key)) continue; if (!boxProg(b, st.get(b.k)).got) continue; moves.push([key, x => ({ ...x, status: c.kind === 'out' ? 'out' : 'in', show: c.kind === 'out' ? c.name : '', countId: id, movedAt: now })]); }
    }
    await D.batch(ops); if (moves.length) await invWrite(moves);
    toast(moves.length ? `Closed · ${moves.length} boxes marked ${c.kind === 'out' ? 'out' : 'in'}` : 'Count closed');
  } catch (e) { toast(errText(e), true); }
}
async function excelReport(id) {
  const XLSX = await import('xlsx'); const R = reportData(id), c = R.c;
  const head = [['GEAR FLOW REPORT'], [KIND[c.kind].t + ': ' + c.name], ['Truck', c.truck || '', 'Date', c.date || '', 'Status', c.status], ['Expected', R.exp, 'Counted', R.got, 'Missing', R.exp - R.got], []];
  const rows = [...head, ['Box No', 'Category', 'Description / Item', 'Model', 'Serial', 'Qty', 'Counted', 'Status', 'Remarks', 'Checked by']];
  let lastBox = null;
  for (const x of R.rows) {
    if (x.b !== lastBox) { if (lastBox) rows.push([]); rows.push([x.b.boxNo, x.b.cat, x.b.desc, '', '', '', '', '', [x.b.dims, x.b.weight].filter(Boolean).join(' · '), x.by]); lastBox = x.b; }
    rows.push(['', '', x.it.n, x.it.m, x.it.s, x.it.q, x.g, x.fl ? x.fl.toUpperCase() : x.g >= x.it.q ? 'OK' : 'MISSING', [x.it.r, x.note].filter(Boolean).join(' · '), '']);
  }
  const short = [['Box No', 'Category', 'Item', 'Model', 'Serial', 'Expected', 'Counted', 'Short', 'Flag', 'Note', 'Checked by'], ...R.missing.map(x => [x.b.boxNo, x.b.cat, x.it.n, x.it.m, x.it.s, x.it.q, x.g, Math.max(0, x.it.q - x.g), x.fl, x.note, x.by])];
  const extras = [['Item', 'Qty', 'Found in box', 'Recorded by'], ...R.extras.map(e => [e.text, e.qty || 1, e.boxNo || '', e.by || ''])];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = [8, 10, 34, 18, 16, 6, 8, 10, 26, 12].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, 'COUNT');
  const ws2 = XLSX.utils.aoa_to_sheet(short); ws2['!cols'] = [8, 10, 30, 16, 16, 9, 9, 7, 12, 24, 12].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws2, 'SHORTFALLS+RETURNS');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(extras), 'EXTRAS');
  const name = (c.name + ' ' + KIND[c.kind].t + ' ' + (c.date || today())).replace(/[^\p{L}\p{N} ._-]/gu, '').trim() + '.xlsx';
  XLSX.writeFile(wb, name); toast('Report downloaded');
}

/* ---------- new count ---------- */
let NEW = null;
function vNew(r, fresh) {
  if (!can.write()) { go('counts'); return; }
  if (fresh) NEW = { kind: S.newFrom ? 'in' : 'out', src: S.newFrom ? 'count' : 'file', fromId: S.newFrom || '', parsed: null, sheets: [], fileName: '' };
  S.newFrom = '';
  const outs = [...S.counts.values()].filter(c => c.kind === 'out').sort((a, b) => tms(b.createdAt) - tms(a.createdAt));
  if (fresh) {
    main().innerHTML = `<section class="wrap narrow"><h1 class="h1">New count</h1>
    <div class="seg3" id="nKind">${Object.entries(KIND).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === NEW.kind ? 'on' : ''}">${v.t}</button>`).join('')}</div>
    <label class="fld">Expected list<select id="nSrc">
      <option value="file">Upload packing list (Excel)</option>
      ${outs.length ? '<option value="count">What was counted on a send-out</option>' : ''}
      ${S.boxes.size ? '<option value="inv">Boxes in Inventory</option>' : ''}
    </select></label>
    <div id="nFile"><label class="drop" id="drop"><input type="file" id="nXls" accept=".xlsx,.xlsm,.xls,.csv" hidden>${ICON.up}<b>Choose packing list file</b><span class="meta">.xlsx from your packing list template</span></label><div id="nSheets"></div></div>
    <label class="fld" id="nFromW" hidden>Send-out count<select id="nFrom">${outs.map(c => `<option value="${esc(c.id)}">${esc(c.name)} · ${esc(c.date || '')}${c.status === 'closed' ? ' (closed)' : ''}</option>`).join('')}</select></label>
    <label class="fld" id="nInvW" hidden>Which boxes<select id="nInv"><option value="in">Boxes in the warehouse</option><option value="all">All boxes</option><option value="out">Boxes marked out</option></select><select id="nLoc" style="margin-top:8px"><option value="">All locations</option>${[...new Set([...S.boxes.values()].map(b => b.loc).filter(Boolean))].sort().map(l => `<option>${esc(l)}</option>`).join('')}</select></label>
    <div class="grid2"><label class="fld">Show / job name<input id="nName" required placeholder="e.g. EMAAR Fireworks 2026"></label><label class="fld">Truck / location<input id="nTruck" placeholder="e.g. ME01"></label></div>
    <label class="fld">Date<input id="nDate" type="date" value="${today()}"></label>
    <div id="nPrev" class="card" hidden></div>
    <button class="btn pri big" id="nGo" style="margin-top:12px">Create count</button>
    </section>`;
    const sync = () => { const v = $('#nSrc').value; NEW.src = v; $('#nFile').hidden = v !== 'file'; $('#nFromW').hidden = v !== 'count'; $('#nInvW').hidden = v !== 'inv'; preview(); };
    $('#nSrc').value = NEW.src; $('#nSrc').onchange = sync; $('#nFrom').onchange = preview; $('#nInv').onchange = preview; $('#nLoc').onchange = preview;
    if (NEW.fromId) { $('#nFrom').value = NEW.fromId; const fc = S.counts.get(NEW.fromId); if (fc) { $('#nName').value = fc.name; $('#nTruck').value = fc.truck || ''; } }
    $('#nKind').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; NEW.kind = b.dataset.k; [...$('#nKind').children].forEach(x => x.classList.toggle('on', x === b)); };
    $('#nXls').onchange = async e => { const f = e.target.files[0]; if (!f) return; await readPL(f, true); };
    $('#nGo').onclick = createCount;
    sync();
  }
}
async function readPL(f, forCount) {
  const box = forCount ? $('#nSheets') : $('#iSheets'); box.innerHTML = '<p class="meta">Reading file…</p>';
  try {
    const XLSX = await import('xlsx'); const P = parseWorkbook(XLSX, await f.arrayBuffer());
    const st = forCount ? NEW : IMP; st.parsed = P; st.fileName = f.name; st.sheets = P.defaultSheets.slice();
    if (forCount && !$('#nName').value) $('#nName').value = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
    const withBoxes = P.sheets.filter(s => s.boxes.length);
    if (!withBoxes.length) { box.innerHTML = `<p class="note">No boxes found in this file. ${esc((P.sheets[0] && P.sheets[0].warn) || '')} Send the file to Claude to adjust the reader.</p>`; return; }
    box.innerHTML = `<p class="meta"><b>${esc(f.name)}</b>: tick the tabs to include.</p>` + withBoxes.map(s => `<label class="flagrow"><span><input type="checkbox" data-s="${esc(s.name)}" ${st.sheets.includes(s.name) ? 'checked' : ''}> ${esc(s.name)}</span><span class="meta">${s.boxes.length} boxes · ${s.boxes.reduce((a, b) => a + b.items.reduce((x, i) => x + i.q, 0), 0)} units</span></label>`).join('');
    box.onchange = e => { const c = e.target.closest('[data-s]'); if (!c) return; st.sheets = [...box.querySelectorAll('[data-s]:checked')].map(x => x.dataset.s); forCount ? preview() : impPreview(); };
    forCount ? preview() : impPreview();
  } catch (e) { box.innerHTML = `<p class="note">Could not read this file (${esc(e.message || e)}).</p>`; }
}
function selectedBoxes(P, names) { return P.sheets.filter(s => names.includes(s.name)).flatMap(s => s.boxes); }
async function newBoxes() {
  if (NEW.src === 'file') return NEW.parsed ? selectedBoxes(NEW.parsed, NEW.sheets) : [];
  if (NEW.src === 'inv') { const w = $('#nInv').value, loc = $('#nLoc').value; return [...S.boxes.values()].filter(b => (!loc || b.loc === loc) && (b.items || []).length && (w === 'all' || (w === 'in' ? b.status !== 'out' : b.status === 'out'))).sort((a, b) => catRank(a.cat) - catRank(b.cat) || String(a.boxNo).localeCompare(String(b.boxNo), undefined, { numeric: true })).map(b => ({ boxNo: b.boxNo, cat: b.cat, desc: b.desc, weight: b.weight, dims: b.dims, sheet: b.loc || b.sheet, items: b.items || [] })); }
  if (NEW.src === 'count') {
    const id = $('#nFrom').value; const [plan, state] = await Promise.all([D.list(`counts/${id}/plan`), D.list(`counts/${id}/state`)]);
    const st = new Map(state.map(s => [s.id, s])); const boxes = plan.sort((a, b) => a.n - b.n).flatMap(c => c.boxes || []);
    return boxes.map(b => { const s = st.get(b.k) || {}; const items = b.items.map((it, i) => ({ ...it, q: Math.min(it.q, +(s.got && s.got[i]) || 0) })).filter(it => it.q > 0); return { ...b, items }; }).filter(b => b.items.length);
  }
  return [];
}
async function preview() {
  const pv = $('#nPrev'); if (!pv) return;
  const bx = await newBoxes().catch(() => []);
  if (!bx.length) { pv.hidden = true; return; }
  const units = bx.reduce((a, b) => a + b.items.reduce((x, i) => x + i.q, 0), 0), ser = bx.reduce((a, b) => a + b.items.filter(i => i.s).length, 0);
  pv.hidden = false;
  pv.innerHTML = `<div class="stats"><div><b>${bx.length}</b><span>boxes</span></div><div><b>${units}</b><span>units</span></div><div><b>${ser}</b><span>serials</span></div></div>` +
    bx.slice(0, 5).map(b => `<div class="rrow"><div><b>${esc(b.boxNo)}${b.desc ? ' · ' + esc(b.desc) : ''}</b><small>${esc(b.cat)} · ${b.items.length} lines${b.items[0] ? ' · ' + esc(b.items[0].n) + (b.items.length > 1 ? '…' : '') : ''}</small></div><span class="meta">${esc(b.weight || '')}</span></div>`).join('') + (bx.length > 5 ? `<p class="meta">…and ${bx.length - 5} more boxes.</p>` : '');
}
async function createCount() {
  const name = $('#nName').value.trim(); if (!name) { toast('Add a show name', true); $('#nName').focus(); return; }
  const btn = $('#nGo'); btn.disabled = true; btn.textContent = 'Creating…';
  try {
    const bx = await newBoxes(); if (!bx.length) throw { message: 'No boxes in the expected list.' };
    const seen = new Map();
    const boxes = bx.map((b, i) => { let k = boxKey(b); const n = (seen.get(k) || 0) + 1; seen.set(k, n); if (n > 1) k += '-' + n; return { k, boxNo: String(b.boxNo), cat: normCat(b.cat), desc: b.desc || '', weight: b.weight || '', dims: b.dims || '', sheet: b.sheet || '', items: b.items.map(it => ({ n: it.n || '', m: it.m || '', s: it.s || '', q: +it.q || 1, r: it.r || '', ...(it.inv ? { inv: it.inv } : {}) })) }; });
    const id = D.newId();
    const ops = [{ t: 'set', p: 'counts/' + id, d: { name, kind: NEW.kind, truck: $('#nTruck').value.trim(), date: $('#nDate').value || today(), status: 'open', createdAt: D.now(), createdBy: S.me.name, source: NEW.src === 'file' ? NEW.fileName : NEW.src === 'count' ? 'from send-out' : 'from inventory', fromCount: NEW.src === 'count' ? $('#nFrom').value : '', nBoxes: boxes.length, nUnits: boxes.reduce((a, b) => a + b.items.reduce((x, i) => x + i.q, 0), 0) } }];
    for (let i = 0; i * 80 < boxes.length; i++) ops.push({ t: 'set', p: `counts/${id}/plan/p${i}`, d: { n: i, boxes: boxes.slice(i * 80, i * 80 + 80) } });
    await D.batch(ops); toast('Count created. Crew can start now.'); go('count', id);
  } catch (e) { toast(e.message && !e.code ? e.message : errText(e), true); btn.disabled = false; btn.textContent = 'Create count'; }
}


/* ---------- allocate kit from a TM BOM ---------- */
let AL = null;
const ST_T = { ok: 'Picked', part: 'Part picked', short: 'Shortage', manual: 'Check manually', nottracked: 'Not in inventory' };
const ST_C = { ok: 'st-in', part: 'st-warn', short: 'st-bad', manual: 'st-warn', nottracked: 'st-mute' };
function allocLocs() { return [...new Set([...S.boxes.values()].map(b => b.loc).filter(Boolean))].sort((a, b) => (a === 'WH' ? -1 : b === 'WH' ? 1 : a.localeCompare(b))); }
function vAlloc(r, fresh) {
  if (!can.write()) { go('home'); return; }
  if (fresh && !AL) AL = { bom: null, locs: ['WH'], A: null, open: '', filter: 'need', hdr: {} };
  const locs = allocLocs();
  main().innerHTML = `<section class="wrap narrow"><h1 class="h1">Allocate from BOM</h1>
    <p class="meta">Upload the TM's kit request. Gear Flow picks whole cases from inventory, you review, then export the packing list in the NEP template.</p>
    <label class="drop"><input type="file" id="aBom" accept=".xlsx,.xlsm,.xls" hidden>${ICON.up}<b>${AL.bom ? esc(AL.bom.file) : 'Choose TM BOM file'}</b><span class="meta">${AL.bom ? AL.bom.lines.length + ' lines with a quantity' : 'STANDARD KIT request (.xlsx)'}</span></label>
    ${AL.bom ? `<div class="grid2"><label class="fld">Show name<input id="hEvent" value="${esc(AL.hdr.event || '')}"></label><label class="fld">Event code<input id="hCode" value="${esc(AL.hdr.code || '')}"></label></div>
    <div class="grid2"><label class="fld">Event dates<input id="hDates" value="${esc(AL.hdr.dates || '')}" placeholder="26 Dec 2026 - 01 Jan 2027"></label><label class="fld">Format (column B)<select id="hFmt">${['', 'HD', '3G', '12G', 'Dolby', 'RF', 'Wired'].map(v => `<option ${AL.hdr.format === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <div class="fld">Take kit from <span class="meta">(WH first, then in this order)</span></div>
    <div class="chips" id="aLocs" style="flex-wrap:wrap">${locs.map(l => `<button class="chip ${AL.locs.includes(l) ? 'on' : ''}" data-l="${esc(l)}">${esc(l)}${AL.locs.includes(l) ? ' · ' + (AL.locs.indexOf(l) + 1) : ''}</button>`).join('')}</div>
    <button class="btn pri big" id="aGo" style="margin-top:12px">${AL.A ? 'Pick again' : 'Pick kit'}</button>` : ''}
    <div id="aRes"></div></section>`;
  $('#aBom').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const XLSX = await import('xlsx'); const { parseBom } = await import('./alloc.js'); const b = parseBom(XLSX, await f.arrayBuffer()); if (!b.lines.length) { toast('No BOM lines with "QTY REQUIRED" found in this file', true); return; } AL.bom = { ...b, file: f.name }; AL.A = null; AL.hdr = { event: [b.info.name, b.info.solution].filter(Boolean).join(' ') || f.name.replace(/\.[^.]+$/, ''), code: '', dates: b.info.tx || '', format: '' }; vAlloc(r, false); } catch (err) { toast('Could not read this file (' + (err.message || err) + ')', true); } };
  if (!AL.bom) return;
  const keep = () => { AL.hdr = { event: $('#hEvent').value.trim(), code: $('#hCode').value.trim(), dates: $('#hDates').value.trim(), format: $('#hFmt').value }; };
  ['hEvent', 'hCode', 'hDates', 'hFmt'].forEach(id => $('#' + id).onchange = keep);
  $('#aLocs').onclick = e => { const b = e.target.closest('[data-l]'); if (!b) return; keep(); const l = b.dataset.l; AL.locs = AL.locs.includes(l) ? AL.locs.filter(x => x !== l) : [...AL.locs, l]; vAlloc(r, false); };
  $('#aGo').onclick = async () => {
    keep(); if (!AL.locs.length) { toast('Choose at least one location', true); return; }
    if (!S.boxes.size) { toast('Inventory is empty. Import it first.', true); return; }
    $('#aGo').disabled = true; $('#aGo').textContent = 'Picking…';
    const { allocate } = await import('./alloc.js');
    const boxes = [...S.boxes.values()].map(b => ({ ...b, items: b.items || [] }));
    setTimeout(() => { AL.A = allocate(AL.bom.lines, boxes, { locs: AL.locs }); AL.open = ''; vAlloc(r, false); }, 30);
  };
  if (AL.A) allocResults(r);
}
async function allocResults(r) {
  const M = await import('./alloc.js'); const A = AL.A; const L = M.summarize(A);
  const cnt = k => L.filter(l => l.status === k).length;
  const picked = M.pickedBoxes(A), kg = picked.reduce((a, b) => a + (+b.kg || 0), 0);
  const F = [['need', 'Needs attention', L.filter(l => l.status !== 'ok').length], ['ok', 'Picked', cnt('ok')], ['part', 'Part', cnt('part')], ['short', 'Shortage', cnt('short')], ['manual', 'Check manually', cnt('manual')], ['nottracked', 'Not in inventory', cnt('nottracked')], ['all', 'All lines', L.length]];
  const show = L.filter(l => AL.filter === 'all' ? true : AL.filter === 'need' ? l.status !== 'ok' : l.status === AL.filter);
  const chains = (A.quotas || []).map(q => q.f.k + ' ×' + q.n).join(', ');
  $('#aRes').innerHTML = `<div class="stats four"><div><b class="ok">${cnt('ok')}</b><span>lines fully picked</span></div><div><b class="warn">${cnt('part') + cnt('short')}</b><span>part / shortage</span></div><div><b>${cnt('manual') + cnt('nottracked')}</b><span>to source by hand</span></div><div><b>${picked.length}</b><span>cases &amp; items · ${Math.round(kg)} kg</span></div></div>
    ${chains ? `<p class="meta">Camera chains (camera + CCU + RCP of one family): ${esc(chains)}</p>` : ''}
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn pri" id="aXls" style="flex:1">${ICON.down}Export packing list</button><button class="btn" id="aCount" style="flex:1">Create send-out count</button></div>
    <p class="meta" style="margin-top:6px">Template: ${savedTemplate() ? esc(savedTemplate().name) : 'not chosen yet'} · <a href="#" id="aTpl">${savedTemplate() ? 'change' : 'choose'}</a></p>
    <div class="chips" id="aChips">${F.map(([k, t, n]) => `<button class="chip ${AL.filter === k ? 'on' : ''}" data-f="${k}">${t} · ${n}</button>`).join('')}</div>
    <div class="card tight">${show.map(l => `<div class="rrow" data-i="${l.i}" style="cursor:pointer"><div><b>${esc(l.desc)}${l.subitem ? ' <span class="meta">(' + esc(l.subitem) + ')</span>' : ''}</b><small>${esc(l.cat)} · need ${l.qty}${l.tracked && l.rule ? ' · picked ' + l.got : ''}${l.boxes.length ? ' · ' + esc(l.boxes.slice(0, 4).join(', ')) + (l.boxes.length > 4 ? ' +' + (l.boxes.length - 4) : '') : ''}</small></div><span class="pill ${ST_C[l.status]}">${ST_T[l.status]}${l.short && l.status !== 'manual' && l.status !== 'nottracked' ? ' −' + l.short : ''}</span></div>`).join('') || '<div class="empty">Nothing here.</div>'}</div>`;
  $('#aChips').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { AL.filter = b.dataset.f; allocResults(r); } };
  $('#aRes').querySelector('.card').onclick = e => { const row = e.target.closest('[data-i]'); if (row) allocLine(r, +row.dataset.i); };
  $('#aXls').onclick = () => allocExport();
  $('#aTpl').onclick = e => { e.preventDefault(); templateSheet(() => allocResults(r)); };
  $('#aCount').onclick = () => allocCount();
}
async function allocLine(r, li) {
  const M = await import('./alloc.js'); const A = AL.A; const l = M.summarize(A)[li];
  const cands = l.rule ? M.candidatesFor(A, li, 25) : [];
  const el = sheet(`<h2>${esc(l.desc)}</h2><p class="meta">${esc(l.cat)} · need ${l.qty} · picked ${l.got}${l.notes ? ' · TM note: ' + esc(l.notes) : ''}</p>
    ${!l.rule ? `<p class="note">${l.tracked ? 'No matching rule yet. Source this line by hand; it goes on the packing list as CHECK MANUALLY.' : 'Consumables / furniture are not in the inventory records. It goes on the packing list as NOT IN INVENTORY.'}</p>` : ''}
    ${l.boxes.length ? `<div class="sec-t">PICKED</div>${l.boxes.map(n => `<div class="rrow"><div><b>${esc(n)}</b><small>${esc(([...A.picks.values()].find(p => p.box.boxNo === n) || {}).box?.desc || '')} · ${esc(([...A.picks.values()].find(p => p.box.boxNo === n) || {}).box?.loc || '')}</small></div><button class="btn sm" data-rm="${esc(n)}">Remove</button></div>`).join('')}` : ''}
    ${cands.length ? `<div class="sec-t">ALSO AVAILABLE</div>${cands.map(c => `<div class="rrow"><div><b>${esc(c.b.boxNo)} · ${esc(c.b.desc || c.b.items[0]?.n || '')}</b><small>${esc(c.b.loc)} · ${c.n} matching · ${c.b.items.length} items in case</small></div><button class="btn sm" data-add="${esc(c.b.id)}">Add</button></div>`).join('')}` : (l.rule ? '<p class="meta">Nothing else available in the chosen locations.</p>' : '')}
    <button class="btn big" data-close style="width:100%;margin-top:14px">Done</button>`);
  el.onclick = e => {
    const rm = e.target.closest('[data-rm]'), add = e.target.closest('[data-add]');
    if (rm) { M.removeBox(A, rm.dataset.rm); allocLine(r, li); allocResults(r); }
    if (add) { const b = A.cand.find(x => x.id === add.dataset.add); if (b) { M.addBox(A, b, li); allocLine(r, li); allocResults(r); } }
  };
}
const TPL_KEY = 'gf-pl-template';
const b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
function savedTemplate() { try { const o = JSON.parse(localStorage.getItem(TPL_KEY) || 'null'); return o && o.b ? { bytes: unb64(o.b), meta: o.meta, name: o.name, at: o.at } : null; } catch (e) { return null; } }
function templateSheet(then) {
  const cur = savedTemplate();
  const el = sheet(`<h2>Packing list template</h2><p class="meta">Choose one of your packing list workbooks that has a <b>MASTER</b> tab (for example your EMAAR file). Gear Flow copies its header, logo, footer, styles and formulas, and leaves out the boxes. The file stays on this computer only. It is not uploaded anywhere.</p>
    ${cur ? `<p class="meta">In use now: <b>${esc(cur.name)}</b></p>` : ''}
    <label class="drop"><input type="file" id="tplF" accept=".xlsx,.xlsm" hidden>${ICON.up}<b>Choose workbook</b><span class="meta">.xlsx with a MASTER tab</span></label>
    <button class="btn big" data-close style="width:100%;margin-top:12px">Cancel</button>`);
  el.querySelector('#tplF').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const { prepareTemplate } = await import('./pltemplate.js');
      const t = prepareTemplate(await f.arrayBuffer());
      localStorage.setItem(TPL_KEY, JSON.stringify({ b: b64(t.bytes), meta: t.meta, name: f.name, at: Date.now() }));
      closeSheet(); toast('Template saved on this computer'); if (then) then();
    } catch (err) { toast('Could not use this file (' + (err.message || err) + ')', true); }
  };
}
async function allocExport() {
  const tpl = savedTemplate(); if (!tpl) { templateSheet(allocExport); return; }
  const btn = $('#aXls'); btn.disabled = true; btn.textContent = 'Building…';
  try {
    const [M, E] = await Promise.all([import('./alloc.js'), import('./plexport.js')]);
    const h = AL.hdr; const entries = M.toEntries(AL.A, { event: h.event, format: h.format });
    const out = await E.buildPackingList(tpl.bytes, tpl.meta, { header: { event: h.event, code: h.code, dates: h.dates, date: today(), author: S.me.name || '' }, entries });
    const name = (h.event || 'Packing list').replace(/[^\w\- ]+/g, ' ').replace(/\s+/g, ' ').trim() + ' - Packing List.xlsx';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast('Packing list exported');
  } catch (e) { toast('Export failed (' + (e.message || e) + ')', true); }
  btn.disabled = false; btn.innerHTML = ICON.down + 'Export packing list';
}
async function allocCount() {
  const M = await import('./alloc.js'); const picked = M.pickedBoxes(AL.A);
  if (!picked.length) { toast('Nothing picked yet', true); return; }
  const name = AL.hdr.event || 'Send-out';
  if (!confirm(`Create a send-out count "${name}" with ${picked.length} cases & items?`)) return;
  try {
    const seen = new Map();
    const boxes = picked.map(b => { let k = boxKey(b); const n = (seen.get(k) || 0) + 1; seen.set(k, n); if (n > 1) k += '-' + n; return { k, boxNo: String(b.boxNo), cat: normCat(b.cat), desc: b.desc || '', weight: b.kg ? b.kg + ' kg' : '', dims: b.dims || '', sheet: b.loc || '', items: b.items.map(it => ({ n: it.n || '', m: it.m || '', s: it.s || '', q: +it.q || 1, r: it.r || '', ...(it.inv ? { inv: it.inv } : {}) })) }; });
    const id = D.newId();
    const ops = [{ t: 'set', p: 'counts/' + id, d: { name, kind: 'out', truck: '', date: today(), status: 'open', createdAt: D.now(), createdBy: S.me.name, source: 'BOM: ' + AL.bom.file, fromCount: '', nBoxes: boxes.length, nUnits: boxes.reduce((a, b) => a + b.items.reduce((x, i) => x + i.q, 0), 0) } }];
    for (let i = 0; i * 80 < boxes.length; i++) ops.push({ t: 'set', p: `counts/${id}/plan/p${i}`, d: { n: i, boxes: boxes.slice(i * 80, i * 80 + 80) } });
    await D.batch(ops); toast('Send-out count created'); go('count', id);
  } catch (e) { toast(errText(e), true); }
}

/* ---------- inventory ---------- */
let IMP = null;
const sortBoxes = (a, b) => catRank(a.cat) - catRank(b.cat) || String(a.boxNo).localeCompare(String(b.boxNo), undefined, { numeric: true });
function vInventory(r, fresh) {
  const all = [...S.boxes.values()];
  const locs = [...new Set(all.map(b => b.loc).filter(Boolean))].sort();
  if (fresh || !$('#iList')) {
    main().innerHTML = `<section class="wrap"><h1 class="h1">Inventory</h1><p class="meta" style="margin:0">Every case and item with its sticker code. Closing a send-out marks cases Out; closing a receive-in marks them In.</p>
    <div class="stats" id="iStats"></div>
    ${can.write() ? '<div class="row"><button class="btn pri" id="impGo">Import</button><button class="btn" id="lblGo">Print QR labels</button><button class="btn" id="expGo">Export Excel</button></div>' : '<div class="row"><button class="btn" id="expGo">Export Excel</button></div>'}
    <form class="scanbox" id="iScan" style="margin-top:12px" autocomplete="off"><input id="iFind" type="search" placeholder="Search or scan: code, serial, name, show" aria-label="Search inventory" value="${esc(S.iq)}" autocapitalize="characters" spellcheck="false"><button type="button" class="ib" id="iCam" aria-label="Scan a sticker with the camera">${ICON.cam}</button></form>
    <div class="row" style="margin-top:8px"><select id="iLoc" class="find" style="margin:0;flex:1"><option value="">All locations</option></select></div>
    <div class="chips" id="iChips"></div><div id="iList"></div></section>`;
    $('#iFind').oninput = e => { S.iq = e.target.value; vInventory(r, false); };
    $('#iScan').onsubmit = e => { e.preventDefault(); openCode($('#iFind').value); };
    $('#iCam').onclick = () => camera(code => { $('#iFind').value = code; S.iq = code; vInventory(r, false); openCode(code); });
    $('#iLoc').onchange = e => { S.iloc = e.target.value; vInventory(r, false); };
    $('#iChips').onclick = e => { const b = e.target.closest('[data-f]'); if (b) { S.ifilter = b.dataset.f; vInventory(r, false); } };
    $('#iList').onclick = e => { const b = e.target.closest('[data-id]'); if (b) boxSheet(b.dataset.id); };
    const ig = $('#impGo'); if (ig) ig.onclick = importSheet;
    const lg = $('#lblGo'); if (lg) lg.onclick = () => printLabels(filtered().filter(b => b.kind !== 'item').slice(0, 600));
    $('#expGo').onclick = exportInventory;
  }
  const ls = $('#iLoc'); if (ls && ls.options.length !== locs.length + 1) { ls.innerHTML = '<option value="">All locations</option>' + locs.map(l => `<option>${esc(l)}</option>`).join(''); ls.value = S.iloc || ''; }
  const out = all.filter(b => b.status === 'out'), items = all.reduce((a, b) => a + (b.items || []).length, 0);
  $('#iStats').innerHTML = `<div><b>${all.length}</b><span>cases &amp; loose items<br>${items} items in total</span></div><div><b class="ok">${all.length - out.length}</b><span>in</span></div><div><b class="warn">${out.length}</b><span>out on shows</span></div>`;
  $('#iChips').innerHTML = [['all', 'All'], ['in', 'In'], ['out', 'Out'], ['draft', 'Names to check'], ['empty', 'Empty cases']].map(([k, t]) => `<button class="chip ${S.ifilter === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('');
  function filtered() {
    const q = norm(S.iq), ql = S.iq.trim().toLowerCase();
    return all.filter(b => (!S.iloc || b.loc === S.iloc) && (S.ifilter === 'all' || (S.ifilter === 'out' ? b.status === 'out' : S.ifilter === 'in' ? b.status !== 'out' : S.ifilter === 'draft' ? (b.items || []).some(i => i.draft) : !(b.items || []).length && b.kind === 'case'))
      && (!ql || norm(b.boxNo).includes(q) || (b.items || []).some(i => (i.inv && norm(i.inv) === q) || (i.s && norm(i.s).includes(q))) || [b.desc, b.cat, b.show, b.loc, b.home, ...(b.items || []).flatMap(i => [i.n, i.m, i.b])].join(' ').toLowerCase().includes(ql))).sort(sortBoxes);
  }
  const L = filtered(); let html = '', cat = null;
  for (const b of L.slice(0, 250)) {
    if (b.cat !== cat) { cat = b.cat; html += `<div class="cat">${esc(cat)}</div>`; }
    const n = (b.items || []).length;
    html += `<button class="irow" data-id="${esc(b.id)}"><div><b>${esc(b.boxNo)}${b.desc ? ' · ' + esc(b.desc) : ''}</b><small>${esc([b.loc, b.home, b.kind === 'item' ? 'single item' : n + ' item' + (n === 1 ? '' : 's')].filter(Boolean).join(' · '))}${(b.items || []).some(i => i.draft) ? ' · name to check' : ''}</small></div><span class="pill ${b.status === 'out' ? 'st-out' : 'st-in'}">${b.status === 'out' ? 'Out' + (b.show ? ': ' + esc(b.show) : '') : 'In'}</span></button>`;
  }
  if (L.length > 250) html += `<p class="meta">Showing 250 of ${L.length}. Search, scan or pick a location to narrow.</p>`;
  $('#iList').innerHTML = html || `<div class="empty">${all.length ? 'No matches.' : 'No inventory yet. Tap Import to load the inventory file.'}</div>`;
}
function findCode(raw) {
  let code = String(raw || '').trim(); const m = /^(?:GF|KC)\|BOX\|(.+)$/i.exec(code); if (m) code = m[1];
  const n = norm(code); if (!n) return null;
  for (const b of S.boxes.values()) { if (norm(b.boxNo) === n) return { b }; }
  for (const b of S.boxes.values()) for (const i of b.items || []) if ((i.inv && norm(i.inv) === n) || (i.s && norm(i.s) === n)) return { b, i };
  return null;
}
function openCode(raw) { const f = findCode(raw); if (!f) { if (String(raw).trim()) toast('No case or item with code ' + raw, true); return; } beep('ok'); boxSheet(f.b.id, f.i && f.i.inv); }
function boxSheet(id, hiInv) {
  const b = S.boxes.get(id); if (!b) return;
  const el = sheet(`<h2>${esc(b.boxNo)}</h2><p class="meta">${esc([b.cat, b.desc, b.loc && 'Location ' + b.loc, b.home && 'Shelf ' + b.home, b.inside && 'Inside ' + b.inside, b.dims, b.weight, b.notes].filter(Boolean).join(' · '))}</p>
  <p><span class="pill ${b.status === 'out' ? 'st-out' : 'st-in'}">${b.status === 'out' ? 'Out: ' + esc(b.show || '') : 'In'}</span></p>
  <div class="card tight">${(b.items || []).map(i => `<div class="rrow" ${hiInv && i.inv === hiInv ? 'style="background:var(--okbg)"' : ''}><div><b>${esc(i.n)}${i.draft ? ' <span class="pill st-out">name to check</span>' : ''}</b><small>${esc([i.inv, i.b, i.m, i.s ? 'S/N ' + i.s : (i.sr ? 'serial recorded as "' + i.sr + '"' : ''), i.st, i.r].filter(Boolean).join(' · '))}</small></div><b>${i.q || 1}</b></div>`).join('') || '<p class="meta">Nothing recorded inside this case yet.</p>'}</div>
  <div class="row" style="margin-top:14px">${can.write() ? `<button class="btn" id="bxSt">Mark ${b.status === 'out' ? 'In' : 'Out'}…</button>${b.kind !== 'item' ? '<button class="btn" id="bxLbl">Print label</button>' : ''}` : ''}<button class="btn" data-close>Close</button></div>
  ${can.admin() ? '<button class="btn danger" id="bxDel" style="margin-top:14px;width:100%">Remove from inventory</button>' : ''}`);
  const s = el.querySelector('#bxSt'); if (s) s.onclick = () => { const show = b.status === 'out' ? '' : (prompt2('Show name') || ''); closeSheet(); bg(invWrite([[id, x => ({ ...x, status: b.status === 'out' ? 'in' : 'out', show, movedAt: Date.now() })]])); };
  const l = el.querySelector('#bxLbl'); if (l) l.onclick = () => printLabels([b]);
  const d = el.querySelector('#bxDel'); if (d) d.onclick = () => { if (d.dataset.arm !== '1') { d.dataset.arm = '1'; d.textContent = 'Tap again to remove'; return; } closeSheet(); bg(invWrite([[id, null]])); };
}
function prompt2(label) { const v = window.prompt ? window.prompt(label) : ''; return v; }
function importSheet() {
  IMP = { parsed: null, sheets: [], fileName: '', json: null };
  const el = sheet(`<h2>Import inventory</h2><p class="meta">Choose the <b>Gear Flow inventory file</b> (.json) prepared for you, or a packing list (.xlsx). Existing cases are updated; their In/Out status is kept.</p>
  <label class="drop"><input type="file" id="iXls" accept=".json,.xlsx,.xlsm,.xls,.csv" hidden>${ICON.up}<b>Choose file</b></label><div id="iSheets"></div><div id="iPrev"></div>
  <label class="flagrow" id="iRepW" hidden><span><input type="checkbox" id="iRep"> Also remove cases that are not in this file</span></label>
  <div class="row" style="margin-top:14px"><button class="btn pri" id="iGo" style="flex:1" disabled>Import</button><button class="btn" data-close>Cancel</button></div>`);
  el.querySelector('#iXls').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (/\.json$/i.test(f.name)) {
      try { const j = JSON.parse(await f.text()); if (j.format !== 'gearflow-inventory' || !Array.isArray(j.boxes)) throw 0; IMP.json = j; IMP.fileName = f.name;
        const items = j.boxes.reduce((a, b) => a + b.items.length, 0);
        $('#iSheets').innerHTML = `<p class="meta"><b>${esc(f.name)}</b><br>${j.boxes.length} cases &amp; loose items · ${items} items · ${esc(j.source || '')}</p>`; $('#iRepW').hidden = !S.boxes.size; $('#iGo').disabled = false;
      } catch (x) { $('#iSheets').innerHTML = '<p class="note">This is not a Gear Flow inventory file.</p>'; }
    } else readPL(f, false);
  };
  el.querySelector('#iGo').onclick = async () => {
    const btn = $('#iGo'); btn.disabled = true; btn.textContent = 'Importing…';
    try {
      const changes = new Map(); const now = Date.now();
      const incoming = IMP.json ? IMP.json.boxes.map(b => ({ ...b, source: IMP.fileName })) : selectedBoxes(IMP.parsed, IMP.sheets).map(b => ({ boxNo: String(b.boxNo), kind: 'case', cat: normCat(b.cat), desc: b.desc || '', weight: b.weight || '', dims: b.dims || '', loc: '', sheet: b.sheet || '', source: IMP.fileName, items: b.items }));
      for (const b of incoming) { let k = invKey(b.boxNo); if (changes.has(k)) k = invKey(b.boxNo + '_' + (b.sheet || changes.size)); const ex = S.boxes.get(k); const o = { ...b, status: (ex && ex.status) || 'in', show: (ex && ex.show) || '', updatedAt: now }; delete o.k; changes.set(k, o); }
      if ($('#iRep') && $('#iRep').checked) for (const k of S.boxes.keys()) if (!changes.has(k)) changes.set(k, null);
      await invWrite([...changes], (d, n) => { btn.textContent = `Importing… ${Math.round(d / n * 100)}%`; });
      closeSheet(); toast(changes.size + ' cases & items imported');
    } catch (e) { toast(errText(e), true); btn.disabled = false; btn.textContent = 'Import'; }
  };
}
function impPreview() { const bx = IMP.parsed ? selectedBoxes(IMP.parsed, IMP.sheets) : []; const p = $('#iPrev'); if (p) p.innerHTML = bx.length ? `<p class="meta">${bx.length} boxes · ${bx.reduce((a, b) => a + b.items.length, 0)} lines ready.</p>` : ''; const g = $('#iGo'); if (g) g.disabled = !bx.length; }
async function exportInventory() {
  const XLSX = await import('xlsx'); const rows = [['Case / code', 'Category', 'Description', 'Location', 'Shelf', 'Status', 'Show', 'Item code', 'Item', 'Brand', 'Model', 'Serial', 'Qty', 'Name check']];
  for (const b of [...S.boxes.values()].sort(sortBoxes)) { rows.push([b.boxNo, b.cat, b.desc, b.loc || '', b.home || '', b.status === 'out' ? 'OUT' : 'IN', b.show || '', '', '', '', '', '', '', '']); for (const i of b.items || []) rows.push(['', '', '', '', '', '', '', i.inv || '', i.n, i.b || '', i.m || '', i.s || i.sr || '', i.q || 1, i.draft ? 'CHECK' : '']); rows.push([]); }
  const wb = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = [14, 9, 28, 10, 9, 7, 16, 10, 40, 12, 18, 18, 5, 9].map(w => ({ wch: w })); XLSX.utils.book_append_sheet(wb, ws, 'INVENTORY');
  XLSX.writeFile(wb, 'Gear Flow inventory ' + today() + '.xlsx');
}
async function printLabels(boxes) {
  if (!boxes.length) { toast('No boxes to print', true); return; }
  const w = window.open('', '_blank'); if (!w) { toast('Allow pop-ups to print labels', true); return; }
  w.document.write('<p style="font:16px sans-serif">Preparing labels…</p>');
  const QR = await import('qrcode');
  const imgs = await Promise.all(boxes.map(b => QR.toDataURL(String(b.boxNo), { margin: 1, width: 240 })));
  w.document.open();
  w.document.write(`<!doctype html><title>Box labels</title><style>@page{size:A4;margin:8mm}body{margin:0;font-family:Arial,sans-serif}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:0}.l{height:37mm;box-sizing:border-box;padding:3mm;display:flex;gap:3mm;align-items:center;border:1px dashed #bbb;break-inside:avoid}.l img{width:30mm;height:30mm}.l b{font-size:22pt;display:block}.l span{font-size:9pt;color:#333}</style><div class="g">${boxes.map((b, i) => `<div class="l"><img src="${imgs[i]}" alt=""><div><b>${esc(b.boxNo)}</b><span>${esc(b.cat || '')}<br>${esc((b.desc || '').slice(0, 40))}</span></div></div>`).join('')}</div><script>setTimeout(()=>print(),400)<\/script>`);
  w.document.close();
}

/* ---------- team & access (admin) ---------- */
function vTeam(r, fresh) {
  if (!can.admin()) { go('home'); return; }
  const teams = S.teamsPub.slice().sort((a, b) => a.name.localeCompare(b.name));
  const staff = S.staff.slice().sort((a, b) => (a.role > b.role ? 1 : -1));
  const recent = S.sessions.filter(s => Date.now() - tms(s.at) < 7 * 864e5);
  main().innerHTML = `<section class="wrap"><h1 class="h1">Team &amp; access</h1>
  <div class="card darkcard"><b>${esc(S.me.name)} · ${esc(ROLE[S.me.role])}</b><div class="meta">${S.me.role === 'owner' ? 'Full access. This account can never be removed or demoted.' : 'Admin access.'}</div></div>
  <div class="sec-t">CREW TEAMS · SIGN IN WITH NAME + TEAM PIN</div>
  <div class="card tight">${teams.map(t => { const full = S.teams.get(t.id) || {}; const n = recent.filter(s => s.teamId === t.id).length; return `<div class="rrow"><div><b>${esc(t.name)}</b><small>${t.active === false ? '<span class="warn">Paused</span>' : 'PIN <span class="mono">' + esc(full.pin || '••••••') + '</span>'} · ${n} sign-in${n === 1 ? '' : 's'} this week</small></div><div class="row tightrow"><button class="mini" data-pin="${esc(t.id)}">New PIN</button><button class="mini" data-pause="${esc(t.id)}">${t.active === false ? 'Turn on' : 'Pause'}</button></div></div>`; }).join('') || '<p class="meta">No teams yet.</p>'}</div>
  <button class="btn pri" id="addTeam" style="margin-top:10px">+ Add crew team</button>
  <div class="sec-t">PERSONAL LOGINS</div>
  <div class="card tight">${staff.map(s => `<div class="rrow"><div><b>${esc(s.name)}</b><small>${esc(ROLE[s.id === S.ownerUid ? 'owner' : s.role] || s.role)} · username ${esc(s.username || '')}</small></div>${s.id === S.me.uid || s.id === S.ownerUid ? '<span class="pill st-in">You' + (s.id === S.ownerUid && s.id !== S.me.uid ? ' (owner)' : '') + '</span>' : `<button class="mini" data-act="${esc(s.id)}">${s.active ? 'Deactivate' : 'Activate'}</button>`}</div>`).join('')}</div>
  <button class="btn" id="addLogin" style="margin-top:10px">+ Add login (supervisor / viewer${can.owner() ? ' / admin' : ''})</button>
  <p class="meta" style="margin-top:14px">Someone leaves the crew? Tap <b>New PIN</b>: everyone on that team is signed out at once and needs the new PIN. Every scan keeps the name it was made under.</p>
  </section>`;
  $('#addTeam').onclick = () => {
    const el = sheet(`<h2>Add crew team</h2><label class="fld">Team name<input id="tName" placeholder="e.g. Dubai warehouse crew"></label><p class="meta">A 6-digit PIN is created for you.</p><div class="row" style="margin-top:14px"><button class="btn pri" id="tOk" style="flex:1">Create team</button><button class="btn" data-close>Cancel</button></div>`);
    el.querySelector('#tOk').onclick = async () => { const name = $('#tName').value.trim(); if (!name) return; const id = 't' + D.newId().slice(0, 10), pin = newPin(); try { await D.batch([{ t: 'set', p: 'teams/' + id, d: { name, pin, active: true } }, { t: 'set', p: 'teamsPublic/' + id, d: { name, active: true } }]); showPin(name, pin); } catch (e) { toast(errText(e), true); } };
  };
  main().onclick = async e => {
    const p = e.target.closest('[data-pin]'), pa = e.target.closest('[data-pause]'), ac = e.target.closest('[data-act]');
    try {
      if (p) { const t = S.teamsPub.find(x => x.id === p.dataset.pin); const pin = newPin(); await D.update('teams/' + t.id, { pin }); showPin(t.name, pin); }
      if (pa) { const t = S.teamsPub.find(x => x.id === pa.dataset.pause); const on = t.active === false; await D.batch([{ t: 'update', p: 'teams/' + t.id, d: { active: on } }, { t: 'update', p: 'teamsPublic/' + t.id, d: { active: on } }]); toast(on ? 'Team turned on' : 'Team paused: their sign-ins stop working'); }
      if (ac) { const s = S.staff.find(x => x.id === ac.dataset.act); await D.update('staff/' + s.id, { active: !s.active }); toast(s.active ? 'Login deactivated' : 'Login activated'); }
    } catch (x) { toast(errText(x), true); }
  };
  $('#addLogin').onclick = () => {
    const el = sheet(`<h2>Add login</h2><label class="fld">Name<input id="lName"></label><label class="fld">Username<input id="lUser" autocapitalize="none" placeholder="e.g. imran.k"></label><label class="fld">Role<select id="lRole"><option value="supervisor">Supervisor: counts, inventory, reports</option><option value="viewer">Viewer: dashboard and reports only</option>${can.owner() ? '<option value="admin">Admin: everything incl. team</option>' : ''}</select></label><label class="fld">Temporary password (min 6)<input id="lPw" type="text" autocomplete="off"></label><p class="meta">Give them the username and password. They can change the password after signing in.</p><div class="row" style="margin-top:14px"><button class="btn pri" id="lOk" style="flex:1">Create login</button><button class="btn" data-close>Cancel</button></div>`);
    el.querySelector('#lOk').onclick = async () => {
      const name = $('#lName').value.trim(), user = $('#lUser').value.trim().toLowerCase(), role = $('#lRole').value, pw = $('#lPw').value;
      if (!name || !/^[a-z0-9._-]{3,30}$/.test(user)) { toast('Add a name and a username (3–30 letters/digits)', true); return; }
      const b = $('#lOk'); b.disabled = true; b.textContent = 'Creating…';
      try { const uid = await D.createStaffAccount(user, pw); await D.set('staff/' + uid, { name, username: user, role, active: true, createdAt: D.now(), createdBy: S.me.name }); closeSheet(); toast('Login created for ' + name); }
      catch (x) { toast(errText(x), true); b.disabled = false; b.textContent = 'Create login'; }
    };
  };
}
function newPin() { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(100000 + (a[0] % 900000)); }
function showPin(name, pin) { sheet(`<h2>${esc(name)}</h2><p class="meta">New team PIN. Share it with the crew (it replaces any old PIN).</p><div class="pinshow">${esc(pin)}</div><button class="btn pri big" data-close style="width:100%">Done</button>`); }

/* ---------------- boot ---------------- */
export async function boot(data) {
  D = data;
  window.addEventListener('online', () => render()); window.addEventListener('offline', () => render());
  D.get('config/owner').then(o => { S.ownerUid = o && o.uid; }).catch(() => {});
  D.onUser(u => { onUser(u).then(() => D.get('config/owner').then(o => { S.ownerUid = o && o.uid; }).catch(() => {})); });
  if (!location.hash) go('login');
}
