/* File-system facade: Android native workspace, or localStorage when opened in a plain browser */
(function () {
  const SK = (window.SK = window.SK || {});
  const NB = window.Native || null;
  const unwrap = s => { const r = JSON.parse(s); if (!r.ok) throw new Error(r.error); return r.data; };

  let web = null;
  const loadWeb = () => {
    if (web) return web;
    try { web = JSON.parse(localStorage.getItem('sk.webfs') || 'null'); } catch (e) { web = null; }
    if (!web) web = { files: {}, dirs: [] };
    return web;
  };
  const saveWeb = () => localStorage.setItem('sk.webfs', JSON.stringify(web));
  const parents = p => { const a = p.split('/'); a.pop(); const r = []; while (a.length) { r.push(a.join('/')); a.pop(); } return r; };

  const FS = {
    native: !!NB,
    async tree() {
      if (NB) return unwrap(NB.tree());
      const w = loadWeb(), dirs = new Set(w.dirs);
      Object.keys(w.files).forEach(f => parents(f).forEach(d => dirs.add(d)));
      const mk = prefix => {
        const names = new Map();
        dirs.forEach(d => { if (d.startsWith(prefix) && !d.slice(prefix.length).includes('/') && d.length > prefix.length) names.set(d.slice(prefix.length), true); });
        Object.keys(w.files).forEach(f => { if (f.startsWith(prefix) && !f.slice(prefix.length).includes('/')) names.set(f.slice(prefix.length), false); });
        return [...names.entries()].sort((a, b) => (b[1] - a[1]) || a[0].toLowerCase().localeCompare(b[0].toLowerCase())).map(([n, d]) =>
          d ? { name: n, path: prefix + n, dir: true, children: mk(prefix + n + '/') } : { name: n, path: prefix + n, dir: false });
      };
      return mk('');
    },
    async read(p) { if (NB) return unwrap(NB.read(p)); const w = loadWeb(); if (!(p in w.files)) throw new Error('Not found: ' + p); return w.files[p]; },
    async write(p, t) { if (NB) return unwrap(NB.write(p, t)); loadWeb().files[p] = t; saveWeb(); return true; },
    async mkdir(p) { if (NB) return unwrap(NB.mkdir(p)); const w = loadWeb(); if (!w.dirs.includes(p)) w.dirs.push(p); saveWeb(); return true; },
    async remove(p) {
      if (NB) return unwrap(NB.remove(p));
      const w = loadWeb();
      Object.keys(w.files).forEach(f => { if (f === p || f.startsWith(p + '/')) delete w.files[f]; });
      w.dirs = w.dirs.filter(d => d !== p && !d.startsWith(p + '/')); saveWeb(); return true;
    },
    async rename(a, b) {
      if (NB) return unwrap(NB.rename(a, b));
      const w = loadWeb(), nf = {};
      Object.keys(w.files).forEach(f => { nf[f === a ? b : f.startsWith(a + '/') ? b + f.slice(a.length) : f] = w.files[f]; });
      w.files = nf; w.dirs = w.dirs.map(d => (d === a ? b : d.startsWith(a + '/') ? b + d.slice(a.length) : d)); saveWeb(); return true;
    },
    async exists(p) { if (NB) return unwrap(NB.exists(p)); const w = loadWeb(); return p in w.files || w.dirs.includes(p) || Object.keys(w.files).some(f => f.startsWith(p + '/')); }
  };
  SK.FS = FS;
})();
