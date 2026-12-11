// Sample data for the offline demo (?mock=1). Never used with the real database.
export function seed() {
  const L = [
    ['1001', 'CAMS', 'Camera channel kit', '32 kg', [['Sony HDC-3500 camera head', 'HDC-3500', '50416', 1], ['HDVF-EL20 viewfinder', 'HDVF-EL20', '', 1], ['Lens adaptor plate', '', '', 1], ['Rain cover', '', '', 1]]],
    ['1002', 'CAMS', 'Camera channel kit', '32 kg', [['Sony HDC-3500 camera head', 'HDC-3500', '50417', 1], ['HDVF-EL20 viewfinder', 'HDVF-EL20', '', 1], ['Rain cover', '', '', 1]]],
    ['1003', 'CAMS', 'CCU case', '28 kg', [['Sony HDCU-3500 CCU', 'HDCU-3500', '70211', 1], ['Sony HDCU-3500 CCU', 'HDCU-3500', '70212', 1], ['Power lead IEC', '', '', 2]]],
    ['2001', 'LENS', 'Box lens case', '30 kg', [['Canon UJ90x9.1B box lens', 'UJ90x9.1B', 'LNS-0007', 1], ['Lens supporter', '', '', 1]]],
    ['2003', 'LENS', 'ENG lens case', '9 kg', [['Canon CJ20ex7.8B ENG lens', 'CJ20ex7.8B', 'LNS-0031', 1], ['Zoom demand', '', '', 1], ['Focus demand', '', '', 1]]],
    ['4001', 'MON', '17in monitor case', '24 kg', [['Sony LMD-A170 17in monitor', 'LMD-A170', 'MON-0044', 1], ['Sony LMD-A170 17in monitor', 'LMD-A170', 'MON-0045', 1], ['Power supply', '', '', 2]]],
    ['5001', 'COMMS', 'Beltpack case', '14 kg', [['Riedel Bolero beltpack', 'Bolero', 'BOL-201', 1], ['Riedel Bolero beltpack', 'Bolero', 'BOL-202', 1], ['Headset single-muff', '', '', 4], ['Lanyard', '', '', 4]]],
    ['3002', 'CABLE', 'SDI cable trunk', '41 kg', [['SDI cable BNC 50m', '', '', 12], ['SDI cable BNC 10m', '', '', 8]]],
  ].map(([boxNo, cat, desc, weight, items], i) => ({ k: 'b-' + boxNo, boxNo, cat, desc, weight, dims: '', sheet: 'SAMPLE', items: items.map(([n, m, s, q]) => ({ n, m, s, q, r: '' })) }));
  const now = Date.now();
  const st = {
    'b-1001': { got: { 0: 1, 1: 1, 2: 1, 3: 1 }, ser: { 0: true }, done: true, by: 'Ravi', at: now - 900000 },
    'b-1002': { got: { 0: 1, 1: 1 }, by: 'Imran', at: now - 600000 },
    'b-3002': { got: { 0: 8, 1: 8 }, by: 'Ravi', at: now - 300000 },
  };
  const o = {
    'config/owner': { uid: 'u-owner', at: now },
    'staff/u-owner': { name: 'Ahmad', username: 'ahmad', role: 'admin', active: true },
    'teams/tdubai': { name: 'Dubai warehouse crew', pin: '123456', active: true },
    'teamsPublic/tdubai': { name: 'Dubai warehouse crew', active: true },
    'counts/csample': { name: 'SAMPLE · EMAAR Fireworks 2026', kind: 'out', truck: 'ME01', date: '2026-12-11', status: 'open', createdAt: now - 3600000, createdBy: 'Ahmad', source: 'sample', nBoxes: L.length, nUnits: L.reduce((a, b) => a + b.items.reduce((x, i) => x + i.q, 0), 0) },
    'counts/csample/plan/p0': { n: 0, boxes: L },
  };
  for (const [k, v] of Object.entries(st)) o['counts/csample/state/' + k] = v;
  for (const b of L) o['boxes/' + b.k] = { boxNo: b.boxNo, cat: b.cat, desc: b.desc, weight: b.weight, dims: '', sheet: 'SAMPLE', items: b.items, status: 'in', show: '' };
  return o;
}
