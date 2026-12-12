// In-memory stand-in for Firebase, used for demos and automated tests (?mock=1).
const INC = Symbol('inc'), NOW = Symbol('now'), DEL = Symbol('del');
export function createData(seed) {
  const store = new Map(Object.entries(seed || {}));
  const users = new Map([['ahmad', { uid: 'u-owner', pw: 'admin123' }]]);
  let cur = null; const userSubs = new Set(); const subs = new Set(); let nid = 0;
  const parent = p => p.split('/').slice(0, -1).join('/');
  const clone = v => JSON.parse(JSON.stringify(v));
  const resolve = (old, v) => {
    if (v && v[INC] !== undefined) return (typeof old === 'number' ? old : 0) + v[INC];
    if (v === NOW) return Date.now();
    return v;
  };
  const mergeInto = (base, d) => {
    const out = { ...(base || {}) };
    for (const [k, v] of Object.entries(d)) {
      if (v === DEL) { delete out[k]; continue; }
      if (v && typeof v === 'object' && !Array.isArray(v) && v[INC] === undefined) out[k] = mergeInto(out[k], v);
      else out[k] = resolve(out[k], v);
    }
    return out;
  };
  const plain = d => { const o = {}; for (const [k, v] of Object.entries(d)) { if (v === DEL) continue; o[k] = v && typeof v === 'object' && !Array.isArray(v) && v[INC] === undefined ? plain(v) : resolve(undefined, v); } return o; };
  const fire = p => { for (const s of subs) if (s.col ? parent(p) === s.path : p === s.path) setTimeout(() => s.emit(), 0); };
  const colDocs = c => [...store.keys()].filter(k => parent(k) === c).sort().map(k => ({ id: k.split('/').pop(), ...clone(store.get(k)) }));
  const api = {
    kind: 'mock', store,
    onUser(cb) { userSubs.add(cb); setTimeout(() => cb(cur), 0); return () => userSubs.delete(cb); },
    setUser(u) { cur = u; userSubs.forEach(f => f(cur)); },
    async anon() { if (!cur) api.setUser({ uid: 'anon-' + (++nid), anon: true }); return cur.uid; },
    async staffLogin(u, pw) { const x = users.get(u.toLowerCase()); if (!x || x.pw !== pw) throw { code: 'auth/invalid-credential' }; api.setUser({ uid: x.uid, anon: false }); return x.uid; },
    async createStaffAccount(u, pw) { if (users.has(u.toLowerCase())) throw { code: 'auth/email-already-in-use' }; const uid = 'u-' + (++nid); users.set(u.toLowerCase(), { uid, pw }); return uid; },
    async createOwnAccount(u, pw) { const uid = await api.createStaffAccount(u, pw); api.setUser({ uid, anon: false }); return uid; },
    async changePassword() {},
    async resetPassword(u) { if (!String(u).includes('@')) throw { code: 'no-email' }; },
    async logout() { api.setUser(null); },
    uid() { return cur ? cur.uid : null; },
    sub(path, cb) { const s = { col: true, path, emit: () => cb(colDocs(path), { cache: false }) }; subs.add(s); setTimeout(s.emit, 5); return () => subs.delete(s); },
    subDoc(path, cb) { const s = { col: false, path, emit: () => cb(store.has(path) ? { id: path.split('/').pop(), ...clone(store.get(path)) } : null, { cache: false }) }; subs.add(s); setTimeout(s.emit, 5); return () => subs.delete(s); },
    async get(path) { return store.has(path) ? { id: path.split('/').pop(), ...clone(store.get(path)) } : null; },
    async list(path) { return colDocs(path); },
    async set(path, d, merge) { if (path.startsWith('sessions/')) { const t = store.get('teams/' + d.teamId); if (!t || t.pin !== d.pin || t.active === false) throw { code: 'permission-denied' }; } store.set(path, merge ? mergeInto(store.get(path), d) : plain(d)); fire(path); },
    async update(path, d) { if (!store.has(path)) throw { code: 'not-found' }; const o = { ...store.get(path) }; for (const [k, v] of Object.entries(d)) { const ks = k.split('.'); let t = o; for (const kk of ks.slice(0, -1)) { t[kk] = { ...(t[kk] || {}) }; t = t[kk]; } const last = ks[ks.length - 1]; if (v === DEL) delete t[last]; else t[last] = resolve(t[last], v); } store.set(path, o); fire(path); },
    async del(path) { store.delete(path); fire(path); },
    async batch(ops) { for (const o of ops) { if (o.t === 'set') await api.set(o.p, o.d, o.merge); else if (o.t === 'update') await api.update(o.p, o.d); else await api.del(o.p); } },
    async tx(path, fn) { const cur = store.has(path) ? clone(store.get(path)) : null; const next = fn(cur); if (next) await api.set(path, next); },
    inc: n => ({ [INC]: n }), now: () => NOW, delField: () => DEL,
    newId: () => 'id' + Date.now().toString(36) + (++nid),
  };
  return api;
}
