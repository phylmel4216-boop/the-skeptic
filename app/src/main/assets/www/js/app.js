/* The Skeptic - main application: explorer, tabs, editor, linter UI, terminal, panels */
(function () {
  'use strict';
  const SK = window.SK, FS = SK.FS, NB = window.Native || null;
  const $ = id => document.getElementById(id);
  const esc = SK.escapeHtml;

  // ---------- state ----------
  const DEF = { theme: 'dark', fontSize: 13, tabSize: 4, provider: 'claude', apiKey: '', model: '', baseUrl: 'https://api.openai.com/v1' };
  const S = { tabs: [], active: null, tree: [], index: {}, open: new Set(), sel: '', cwd: '', issues: [], cfg: Object.assign({}, DEF), hist: [], hpos: 0, panelOpen: true, panelTab: 'terminal', big: false, termux: false };
  try { Object.assign(S.cfg, JSON.parse(localStorage.getItem('sk.cfg') || '{}')); } catch (e) {}
  const saveCfg = () => { try { localStorage.setItem('sk.cfg', JSON.stringify(S.cfg)); } catch (e) {} };
  const LH = () => Math.round(S.cfg.fontSize * 1.6);
  const cur = () => S.tabs.find(t => t.path === S.active) || null;
  const langOfPath = p => SK.langOf(p);
  const langOfTab = t => (t && (t.lang || langOfPath(t.path))) || 'markdown';
  const dirname = p => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
  const basename = p => p.split('/').pop();
  const ICON = { python: ['PY', '#3b8eea'], javascript: ['JS', '#e5c07b'], typescript: ['TS', '#3178c6'], cpp: ['C+', '#519aba'], c: ['C', '#6d8bd0'], java: ['J', '#e8833a'], kotlin: ['K', '#a97bff'], rust: ['RS', '#dea584'], go: ['GO', '#00add8'], html: ['<>', '#e34c26'], css: ['#', '#42a5f5'], php: ['PH', '#8892bf'], ruby: ['RB', '#e0474c'], swift: ['SW', '#f05138'], sql: ['SQ', '#dad8d8'], bash: ['$', '#89d185'], json: ['{}', '#cbcb41'], markdown: ['M↓', '#519aba'], yaml: ['Y', '#cb171e'] };
  const fileIcon = p => { const i = ICON[langOfPath(p)] || ['•', '#888']; return '<i class="fi" style="color:' + i[1] + '">' + i[0] + '</i>'; };

  // ---------- UI helpers ----------
  const UI = {
    toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('on'); clearTimeout(UI._t); UI._t = setTimeout(() => t.classList.remove('on'), 2200); },
    modal(html) { $('modalbox').innerHTML = html; $('modal').hidden = false; },
    close() { $('modal').hidden = true; $('modalbox').innerHTML = ''; if (UI._cancel) { const c = UI._cancel; UI._cancel = null; c(); } },
    prompt(title, val, ph) {
      return new Promise(res => {
        UI.modal('<h3>' + esc(title) + '</h3><input id="mi" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" autocapitalize="off" autocomplete="off" spellcheck="false"><div class="mb"><button id="mc">Cancel</button><button id="mo" class="pri">OK</button></div>');
        const i = $('mi'); setTimeout(() => { i.focus(); i.select(); }, 30);
        const done = v => { UI._cancel = null; UI.close(); res(v); };
        UI._cancel = () => res(null);
        $('mc').onclick = () => done(null); $('mo').onclick = () => done(i.value.trim());
        i.onkeydown = e => { if (e.key === 'Enter') done(i.value.trim()); };
      });
    },
    confirm(msg, label) {
      return new Promise(res => {
        UI.modal('<h3>Confirm</h3><p>' + esc(msg) + '</p><div class="mb"><button id="mc">Cancel</button><button id="mo" class="danger">' + esc(label || 'OK') + '</button></div>');
        const done = v => { UI._cancel = null; UI.close(); res(v); };
        UI._cancel = () => res(false);
        $('mc').onclick = () => done(false); $('mo').onclick = () => done(true);
      });
    },
    menu(title, items) {
      UI.modal('<h3>' + esc(title) + '</h3><div class="mlist">' + items.map((it, i) => '<button data-i="' + i + '" class="' + (it.cls || '') + '">' + esc(it.label) + '</button>').join('') + '</div>');
      $('modalbox').onclick = e => { const b = e.target.closest('button[data-i]'); if (!b) return; const it = items[+b.dataset.i]; UI.close(); it.fn && it.fn(); };
    }
  };
  $('modal').addEventListener('click', e => { if (e.target.id === 'modal') UI.close(); });
  const copyText = t => { if (NB && NB.copy) NB.copy(t); else { try { navigator.clipboard.writeText(t); } catch (e) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); } } };

  // ---------- output / terminal sinks ----------
  function addLine(box, text, cls) {
    const d = document.createElement('div'); if (cls) d.className = 'l-' + cls; d.textContent = text; box.appendChild(d);
    while (box.childElementCount > 800) box.firstChild.remove();
    box.scrollTop = box.scrollHeight;
  }
  const out = (t, c) => addLine($('p-output'), t, c);
  const term = (t, c) => addLine($('termout'), t, c);

  // ---------- panel ----------
  function openPanel(name) {
    S.panelOpen = true; $('panel').classList.remove('closed');
    if (name) S.panelTab = name;
    document.querySelectorAll('#panelbar button[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === S.panelTab));
    ['terminal', 'output', 'problems'].forEach(n => ($('p-' + n).hidden = n !== S.panelTab));
    $('panel').style.setProperty('--ph', S.big ? '60vh' : '28vh');
    $('pClear').style.visibility = S.panelTab === 'problems' ? 'hidden' : 'visible';
  }
  function closePanel() { S.panelOpen = false; $('panel').classList.add('closed'); }

  // ---------- file tree ----------
  function walk(nodes, fn) { nodes.forEach(n => { fn(n); if (n.children) walk(n.children, fn); }); }
  async function loadTree() {
    try { S.tree = await FS.tree(); } catch (e) { S.tree = []; UI.toast(e.message); }
    S.index = {}; walk(S.tree, n => (S.index[n.path] = n));
    renderTree();
  }
  function renderTree() {
    const row = (n, d) => {
      const open = S.open.has(n.path), pad = 8 + d * 14;
      let h = '<div class="row' + (S.sel === n.path || S.active === n.path ? ' sel' : '') + '" data-p="' + esc(n.path) + '" data-d="' + (n.dir ? 1 : 0) + '" style="padding-left:' + pad + 'px">' +
        '<span class="c">' + (n.dir ? (open ? '▼' : '▶') : '') + '</span>' + (n.dir ? '<span>' + (d === 0 ? '📦' : '📁') + '</span>' : fileIcon(n.path)) +
        '<span class="n">' + esc(n.name) + '</span><button class="m" data-m="1" aria-label="Actions">⋯</button></div>';
      if (n.dir && open) (n.children || []).forEach(c => (h += row(c, d + 1)));
      return h;
    };
    $('tree').innerHTML = S.tree.length ? S.tree.map(n => row(n, 0)).join('') : '<p class="hint" style="padding:14px">No projects yet. Tap 📦+ to create one.</p>';
  }
  $('tree').addEventListener('click', e => {
    const r = e.target.closest('.row'); if (!r) return;
    const p = r.dataset.p, isDir = r.dataset.d === '1';
    if (e.target.closest('[data-m]')) return nodeMenu(p, isDir);
    if (isDir) { S.sel = p; S.open.has(p) ? S.open.delete(p) : S.open.add(p); renderTree(); }
    else { openFile(p); closeSidebar(); }
  });
  function nodeMenu(p, isDir) {
    const items = [];
    if (isDir) items.push({ label: '📄 New file here', fn: () => newFile(p) }, { label: '📁 New folder here', fn: () => newFolder(p) });
    else items.push({ label: '↗ Open', fn: () => { openFile(p); closeSidebar(); } }, { label: '▶ Run', fn: () => { closeSidebar(); SK.run(p); } }, { label: '📤 Share', fn: () => shareFile(p) });
    items.push({ label: '✏️ Rename', fn: () => renameNode(p) }, { label: '🗑 Delete', cls: 'danger', fn: () => deleteNode(p, isDir) });
    UI.menu(basename(p), items);
  }
  const joinp = (d, n) => (d ? d + '/' : '') + n;
  const validName = n => n && !/[\\:*?"<>|]/.test(n) && !n.split('/').includes('..') && !n.startsWith('/');
  async function newFile(dir) {
    dir = dir === undefined ? (S.sel && S.index[S.sel] && S.index[S.sel].dir ? S.sel : S.active ? dirname(S.active) : '') : dir;
    if (!dir) { UI.toast('Create a project first (📦+), then add files inside it'); return; }
    const n = await UI.prompt('New file in ' + dir, '', 'main.py'); if (!n) return;
    if (!validName(n)) return UI.toast('Invalid name');
    const p = joinp(dir, n);
    if (await FS.exists(p)) return UI.toast('Already exists');
    await FS.write(p, ''); S.open.add(dir); await loadTree(); openFile(p); closeSidebar();
  }
  async function newFolder(dir) {
    dir = dir === undefined ? (S.sel && S.index[S.sel] && S.index[S.sel].dir ? S.sel : '') : dir;
    const n = await UI.prompt('New folder' + (dir ? ' in ' + dir : ''), '', 'src'); if (!n) return;
    if (!validName(n)) return UI.toast('Invalid name');
    await FS.mkdir(joinp(dir, n)); if (dir) S.open.add(dir); await loadTree();
  }
  async function newProject() {
    const n = await UI.prompt('New project name', '', 'my-project'); if (!n) return;
    if (!validName(n) || n.includes('/')) return UI.toast('Invalid name');
    if (await FS.exists(n)) return UI.toast('A project with that name exists');
    UI.menu('Starter language', Object.values(SK.LANGS).filter(l => !['css', 'json', 'markdown', 'yaml'].includes(l.id)).map(l => ({
      label: l.name, fn: async () => {
        const f = n + '/main.' + l.ext[0];
        await FS.mkdir(n); await FS.write(f, SK.TEMPLATES[l.id]); await FS.write(n + '/README.md', '# ' + n + '\n\nCreated with The Skeptic.\n');
        S.open.add(n); S.cwd = n; updatePrompt(); await loadTree(); openFile(f); closeSidebar();
      }
    })));
  }
  async function renameNode(p) {
    const n = await UI.prompt('Rename', basename(p)); if (!n || n === basename(p)) return;
    if (!validName(n) || n.includes('/')) return UI.toast('Invalid name');
    const np = joinp(dirname(p), n);
    try { await FS.rename(p, np); } catch (e) { return UI.toast(e.message); }
    S.tabs.forEach(t => { if (t.path === p) t.path = np; else if (t.path.startsWith(p + '/')) t.path = np + t.path.slice(p.length); });
    if (S.active === p) S.active = np; else if (S.active && S.active.startsWith(p + '/')) S.active = np + S.active.slice(p.length);
    if (S.open.has(p)) { S.open.delete(p); S.open.add(np); }
    persist(); await loadTree(); renderTabs();
  }
  async function deleteNode(p, isDir) {
    if (!(await UI.confirm('Delete ' + (isDir ? 'folder and everything in it: ' : '') + p + '?', 'Delete'))) return;
    try { await FS.remove(p); } catch (e) { return UI.toast(e.message); }
    S.tabs.filter(t => t.path === p || t.path.startsWith(p + '/')).forEach(t => closeTab(t.path, true));
    if (S.cwd === p || S.cwd.startsWith(p + '/')) { S.cwd = ''; updatePrompt(); }
    await loadTree();
  }
  function shareFile(p) { FS.read(p).then(t => { if (NB && NB.share) NB.share(basename(p), t); else { copyText(t); UI.toast('Copied to clipboard'); } }); }

  // ---------- sidebar ----------
  function openSidebar(which) {
    $('sidebar').classList.add('open'); $('scrim').classList.add('on');
    if (which) sbTab(which);
  }
  function closeSidebar() { $('sidebar').classList.remove('open'); if (!SK.ai.isOpen()) $('scrim').classList.remove('on'); }
  function sbTab(n) {
    document.querySelectorAll('#sbtabs button[data-s]').forEach(b => b.classList.toggle('on', b.dataset.s === n));
    ['explorer', 'search', 'settings'].forEach(s => ($('s-' + s).hidden = s !== n));
    if (n === 'search') setTimeout(() => $('searchq').focus(), 250);
  }
  document.querySelectorAll('#sbtabs button[data-s]').forEach(b => (b.onclick = () => sbTab(b.dataset.s)));
  $('sbClose').onclick = closeSidebar;
  $('scrim').onclick = () => { closeSidebar(); SK.ai.close(); $('scrim').classList.remove('on'); };

  async function doSearch() {
    const q = $('searchq').value.trim(), box = $('searchres'); if (!q) { box.innerHTML = ''; return; }
    const ql = q.toLowerCase(); let html = '', n = 0;
    const files = []; walk(S.tree, x => { if (!x.dir) files.push(x.path); });
    for (const f of files) {
      let t; try { t = await FS.read(f); } catch (e) { continue; }
      if (t.length > 400000) continue;
      const ls = t.split('\n');
      for (let i = 0; i < ls.length && n < 150; i++) {
        const k = ls[i].toLowerCase().indexOf(ql);
        if (k >= 0) { n++; html += '<div class="hit" data-p="' + esc(f) + '" data-l="' + (i + 1) + '"><b>' + esc(basename(f)) + '</b> :' + (i + 1) + '<small>' + esc(ls[i].trim().slice(0, 120)) + '</small></div>'; }
      }
    }
    box.innerHTML = html || '<p class="hint">No results.</p>';
  }
  let searchT; $('searchq').addEventListener('input', () => { clearTimeout(searchT); searchT = setTimeout(doSearch, 300); });
  $('searchres').addEventListener('click', e => { const h = e.target.closest('.hit'); if (h) { openFile(h.dataset.p, { line: +h.dataset.l }); closeSidebar(); } });

  // ---------- tabs ----------
  function persist() { try { localStorage.setItem('sk.tabs', JSON.stringify({ tabs: S.tabs.map(t => t.path), active: S.active, cwd: S.cwd })); } catch (e) {} }
  function renderTabs() {
    $('tabs').innerHTML = S.tabs.map(t => '<div class="tab' + (t.path === S.active ? ' on' : '') + '" data-p="' + esc(t.path) + '">' + fileIcon(t.path) + '<span>' + esc(basename(t.path)) + '</span>' + (t.dirty ? '<span class="dot">●</span>' : '') + '<button class="x" aria-label="Close">×</button></div>').join('');
    const on = $('tabs').querySelector('.tab.on'); if (on) on.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  $('tabs').addEventListener('click', e => { const t = e.target.closest('.tab'); if (!t) return; if (e.target.closest('.x')) closeTab(t.dataset.p); else setActive(t.dataset.p); });
  async function openFile(path, opts) {
    opts = opts || {};
    let t = S.tabs.find(x => x.path === path);
    if (!t) {
      let text; try { text = await FS.read(path); } catch (e) { return UI.toast(e.message); }
      t = { path, text, dirty: false, scroll: [0, 0], sel: [0, 0] }; S.tabs.push(t);
    }
    setActive(path);
    if (opts.line) Ed.goto(opts.line, 1);
  }
  function setActive(path) {
    const c = cur(); if (c && Ed.ready) Ed.saveView(c);
    S.active = path; const t = cur();
    if (t) { S.sel = dirname(path); const top = path.split('/')[0]; S.open.add(top); if (dirname(path)) S.open.add(dirname(path)); }
    $('welcome').hidden = !!t; $('editor').hidden = !t; $('keys').hidden = !t;
    if (t) Ed.load(t);
    else { S.issues = []; updateIssueUI(); setStatus(); }
    renderTabs(); renderTree(); persist();
  }
  async function closeTab(path, skipSave) {
    const i = S.tabs.findIndex(t => t.path === path); if (i < 0) return;
    if (!skipSave && S.tabs[i].dirty) { try { await FS.write(path, S.tabs[i].text); } catch (e) {} }
    S.tabs.splice(i, 1);
    if (S.active === path) { const n = S.tabs[Math.min(i, S.tabs.length - 1)]; S.active = null; setActive(n ? n.path : null); }
    else { renderTabs(); persist(); }
  }
  let saveT;
  const scheduleSave = () => { clearTimeout(saveT); saveT = setTimeout(flush, 700); };
  async function flush() {
    clearTimeout(saveT);
    for (const t of S.tabs) if (t.dirty) { try { await FS.write(t.path, t.text); t.dirty = false; } catch (e) { UI.toast('Save failed: ' + e.message); } }
    renderTabs();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('pagehide', flush);

  // ---------- editor ----------
  const PAIRS = { '(': ')', '[': ']', '{': '}' };
  const Ed = {
    ready: false, busy: false, lang: 'markdown', raf: 0, lintT: 0,
    init() {
      this.ta = $('ta'); this.hl = $('hl'); this.gut = $('gutter'); this.box = $('editor');
      this.ta.addEventListener('input', e => this.onInput(e));
      this.ta.addEventListener('keydown', e => {
        if (e.key === 'Tab') { e.preventDefault(); this.indent(); }
      });
      ['keyup', 'click', 'focus'].forEach(ev => this.ta.addEventListener(ev, () => this.caret()));
      document.addEventListener('selectionchange', () => { if (document.activeElement === this.ta) this.caret(); });
      this.ta.addEventListener('focus', () => $('app').classList.add('editing'));
      this.ta.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== this.ta) $('app').classList.remove('editing'); }, 120));
      this.ready = true;
    },
    unit() { return this.lang === 'go' ? '\t' : ' '.repeat(S.cfg.tabSize); },
    load(t) {
      this.lang = langOfTab(t); this.ta.value = t.text; this.ta.style.tabSize = S.cfg.tabSize; this.hl.style.tabSize = S.cfg.tabSize;
      this.render(); this.lint();
      requestAnimationFrame(() => { this.box.scrollLeft = t.scroll[0]; this.box.scrollTop = t.scroll[1]; });
      try { this.ta.setSelectionRange(t.sel[0], t.sel[1]); } catch (e) {}
      this.caret(); setStatus();
    },
    saveView(t) { t.scroll = [this.box.scrollLeft, this.box.scrollTop]; t.sel = [this.ta.selectionStart, this.ta.selectionEnd]; },
    insert(text) { this.ta.focus(); this.busy = true; if (!document.execCommand('insertText', false, text)) this.ta.setRangeText(text, this.ta.selectionStart, this.ta.selectionEnd, 'end'); this.busy = false; this.changed(); },
    del() { this.busy = true; document.execCommand('delete'); this.busy = false; },
    onInput(e) {
      if (!this.busy) {
        this.busy = true;
        try { this.smart(e); } catch (err) {}
        this.busy = false;
      }
      this.changed();
    },
    smart(e) {
      const ta = this.ta, v = ta.value, pos = ta.selectionStart;
      if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') {
        const ls = v.lastIndexOf('\n', pos - 2) + 1, prev = v.slice(ls, pos - 1);
        let ind = /^[ \t]*/.exec(prev)[0];
        const opens = /[{(\[]\s*$/.test(prev) || (/^(python|yaml)$/.test(this.lang) && /:\s*$/.test(prev)) || (this.lang === 'bash' && /\b(then|do)\s*$/.test(prev)) || (this.lang === 'html' && /<(div|ul|ol|body|head|section|nav|main|table|tr|form|html)\b[^>]*>\s*$/i.test(prev));
        let ins = ind + (opens ? this.unit() : '');
        const nx = v[pos], closes = nx && /[}\])]/.test(nx) && /[{(\[]\s*$/.test(prev);
        if (closes) { ins += '\n' + ind; if (document.execCommand('insertText', false, ins)) ta.setSelectionRange(pos + ind.length + this.unit().length, pos + ind.length + this.unit().length); }
        else if (ins) document.execCommand('insertText', false, ins);
        return;
      }
      if (e.inputType !== 'insertText' || !e.data || e.data.length !== 1 || this.lang === 'markdown') return;
      const ch = e.data, nx = v[pos], pv = v[pos - 2] || '';
      if (')]}'.includes(ch) && nx === ch) { ta.setSelectionRange(pos, pos + 1); document.execCommand('delete'); return; }
      if (PAIRS[ch] && (!nx || /[\s)\]}>,;]/.test(nx))) { document.execCommand('insertText', false, PAIRS[ch]); ta.setSelectionRange(pos, pos); return; }
      if ((ch === '"' || ch === '`' || (ch === "'" && this.lang !== 'rust' && this.lang !== 'sql' && this.lang !== 'ruby')) && !(this.lang === 'sql' && ch === '"')) {
        if (nx === ch) { ta.setSelectionRange(pos, pos + 1); document.execCommand('delete'); return; }
        if (!/\w/.test(pv) && (!nx || /[\s)\]};,]/.test(nx))) { document.execCommand('insertText', false, ch); ta.setSelectionRange(pos, pos); }
        return;
      }
      if (ch === '>' && this.lang === 'html') {
        const m = /<([A-Za-z][\w-]*)(?:\s[^<>]*)?>$/.exec(v.slice(Math.max(0, pos - 200), pos));
        if (m && !/^(br|hr|img|input|meta|link|area|base|col|embed|source|track|wbr)$/i.test(m[1]) && !/\/>$/.test(m[0])) { const c = '</' + m[1] + '>'; document.execCommand('insertText', false, c); ta.setSelectionRange(pos, pos); }
      }
    },
    indent() {
      const ta = this.ta, a = ta.selectionStart, b = ta.selectionEnd, v = ta.value;
      if (a === b || !v.slice(a, b).includes('\n')) return this.insert(this.unit());
      const s = v.lastIndexOf('\n', a - 1) + 1, block = v.slice(s, b), u = this.unit();
      ta.setSelectionRange(s, b); this.insert(block.split('\n').map(l => u + l).join('\n'));
    },
    changed() {
      const t = cur(); if (!t) return;
      t.text = this.ta.value; t.dirty = true; scheduleSave();
      if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.render(); this.caret(); });
      clearTimeout(this.lintT); this.lintT = setTimeout(() => this.lint(), 450);
      this.suggest();
    },
    render() {
      const v = this.ta.value;
      this.hl.innerHTML = (v.length < 250000 ? SK.highlight(v, this.lang) : esc(v)) + '\n ';
      const n = v.split('\n').length, mark = {};
      S.issues.forEach(x => { if (mark[x.line] !== 'e') mark[x.line] = x.sev === 'error' ? 'e' : 'w'; });
      let g = ''; for (let i = 1; i <= n; i++) g += '<div' + (mark[i] ? ' class="' + mark[i] + '"' : '') + '>' + i + '</div>';
      this.gut.innerHTML = g;
      const lh = LH(), seen = {}; let el = '';
      S.issues.forEach(x => { if (!seen[x.line] || x.sev === 'error') { seen[x.line] = x.sev; } });
      Object.keys(seen).forEach(l => (el += '<div class="eline ' + (seen[l] === 'error' ? 'e' : 'w') + '" style="top:' + (8 + (l - 1) * lh) + 'px"></div>'));
      $('elines').innerHTML = el;
    },
    lint() {
      const t = cur(); if (!t) return;
      S.issues = SK.lint(t.text, this.lang); updateIssueUI(); this.render();
    },
    pos() { const v = this.ta.value, p = this.ta.selectionStart, pre = v.slice(0, p); return { line: pre.split('\n').length, col: p - pre.lastIndexOf('\n'), p }; },
    caret() {
      const c = this.pos(); S.pos = c; $('stPos').textContent = 'Ln ' + c.line + ', Col ' + c.col;
      $('curline').style.top = 8 + (c.line - 1) * LH() + 'px';
    },
    goto(line, col) {
      const ls = this.ta.value.split('\n'); line = Math.max(1, Math.min(line, ls.length));
      let p = 0; for (let i = 0; i < line - 1; i++) p += ls[i].length + 1;
      p += Math.min((col || 1) - 1, ls[line - 1].length);
      this.ta.setSelectionRange(p, p); this.caret();
      requestAnimationFrame(() => { this.box.scrollTop = Math.max(0, (line - 1) * LH() - this.box.clientHeight / 3); });
    },
    move(dx, dy) {
      const ta = this.ta, v = ta.value; let p = ta.selectionStart;
      if (dx) p = Math.max(0, Math.min(v.length, p + dx));
      if (dy) {
        const ls = v.lastIndexOf('\n', p - 1) + 1, col = p - ls;
        if (dy < 0) { if (ls === 0) p = 0; else { const ps = v.lastIndexOf('\n', ls - 2) + 1; p = ps + Math.min(col, ls - 1 - ps); } }
        else { const ne = v.indexOf('\n', p); if (ne < 0) p = v.length; else { const nn = v.indexOf('\n', ne + 1), end = nn < 0 ? v.length : nn; p = ne + 1 + Math.min(col, end - ne - 1); } }
      }
      ta.focus(); ta.setSelectionRange(p, p); this.caret();
    },
    // --- autocomplete ---
    suggest() {
      const box = $('sugg'), v = this.ta.value, p = this.ta.selectionStart;
      if (this.ta.selectionEnd !== p) { box.innerHTML = ''; return; }
      const m = /[A-Za-z_$][\w$]*$/.exec(v.slice(Math.max(0, p - 40), p));
      if (!m) { box.innerHTML = ''; return; }
      const pre = m[0], L = SK.LANGS[this.lang] || {}, low = pre.toLowerCase(), items = [], seen = new Set();
      (SK.SNIPPETS[this.lang] || []).forEach(s => { if (s[0].toLowerCase().startsWith(low) && s[0] !== pre) items.push({ t: s[0], body: s[1], snip: 1 }); });
      if (pre.length >= 2) {
        [].concat(L.kw || [], L.types || [], L.bi || []).forEach(w => { if (w.toLowerCase().startsWith(low) && w !== pre && !seen.has(w)) { seen.add(w); items.push({ t: w }); } });
        const ids = v.match(/[A-Za-z_$][\w$]{2,}/g) || [];
        ids.forEach(w => { if (w.startsWith(pre) && w !== pre && !seen.has(w)) { seen.add(w); items.push({ t: w }); } });
      }
      const top = items.slice(0, 10); this.sug = { pre, items: top };
      box.innerHTML = top.map((it, i) => '<button data-i="' + i + '" class="' + (it.snip ? 'snip' : '') + '">' + (it.snip ? '⌘ ' : '') + esc(it.t) + '</button>').join('');
    },
    pickSuggestion(i) {
      const it = this.sug.items[i], ta = this.ta, p = ta.selectionStart; if (!it) return;
      ta.setSelectionRange(p - this.sug.pre.length, p);
      if (it.snip) {
        const v = ta.value, ls = v.lastIndexOf('\n', p - 1) + 1, ind = /^[ \t]*/.exec(v.slice(ls, p))[0], u = this.unit();
        let body = it.body.replace(/\t/g, u).replace(/\n/g, '\n' + ind); const k = body.indexOf('$0'); body = body.replace('$0', '');
        const start = p - this.sug.pre.length; this.insert(body);
        if (k >= 0) { ta.setSelectionRange(start + k, start + k); this.caret(); }
      } else this.insert(it.t);
      $('sugg').innerHTML = '';
    }
  };

  // ---------- extra key row ----------
  (function buildKeys() {
    const keys = ['Tab', '◀', '▶', '▲', '▼', '{', '}', '(', ')', '[', ']', '<', '>', ';', ':', '"', "'", '=', '+', '-', '*', '/', '\\', '|', '&', '!', '?', '#', '$', '%', '_', '.', ',', '~', '`', '@', '^'];
    $('keyrow').innerHTML = keys.map(k => '<button data-k="' + esc(k) + '">' + esc(k) + '</button>').join('');
    const bar = $('keys');
    bar.addEventListener('mousedown', e => e.preventDefault());
    bar.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.i !== undefined) return Ed.pickSuggestion(+b.dataset.i);
      const k = b.dataset.k;
      if (k === 'Tab') Ed.indent(); else if (k === '◀') Ed.move(-1, 0); else if (k === '▶') Ed.move(1, 0); else if (k === '▲') Ed.move(0, -1); else if (k === '▼') Ed.move(0, 1); else Ed.insert(k);
    });
  })();

  // ---------- issues / banner / status ----------
  function updateIssueUI() {
    const e = S.issues.filter(x => x.sev === 'error').length, w = S.issues.length - e;
    $('stProblems').textContent = '⊗ ' + e + '  ⚠ ' + w;
    $('pcount').textContent = S.issues.length || '';
    const b = $('banner');
    if (S.issues.length) {
      const f = S.issues.find(x => x.sev === 'error') || S.issues[0];
      b.hidden = false; b.className = f.sev === 'error' ? 'e' : 'w';
      b.innerHTML = '<span>' + (f.sev === 'error' ? '✖ ' + e + ' error' + (e > 1 ? 's' : '') : '⚠ ' + w + ' warning' + (w > 1 ? 's' : '')) + ' · Line ' + f.line + ': ' + esc(f.msg) + '</span><button id="bGo">Go</button><button id="bAI">Fix ✦</button>';
      $('bGo').onclick = () => Ed.goto(f.line, f.col);
      $('bAI').onclick = () => SK.ai.open('Explain and fix the problem on line ' + f.line + ': "' + f.msg + '". Show the corrected code.');
    } else b.hidden = true;
    const list = $('p-problems');
    list.innerHTML = S.issues.length ? S.issues.map(x => '<div class="prob" data-l="' + x.line + '" data-c="' + x.col + '"><i class="' + (x.sev === 'error' ? 'e' : 'w') + '">' + (x.sev === 'error' ? '✖' : '⚠') + '</i><div>' + esc(x.msg) + '<small>' + esc(S.active ? basename(S.active) : '') + ' [' + x.line + ':' + x.col + ']</small></div></div>').join('') : '<p class="hint" style="padding:10px">✔ No problems detected in the active file.</p>';
  }
  $('p-problems').addEventListener('click', e => { const p = e.target.closest('.prob'); if (p) Ed.goto(+p.dataset.l, +p.dataset.c); });
  function setStatus() {
    const t = cur();
    $('stLang').textContent = t ? SK.LANGS[langOfTab(t)].name : 'No file';
    $('stTab').textContent = (Ed.lang === 'go' ? 'Tabs: ' : 'Spaces: ') + S.cfg.tabSize;
    if (!t) $('stPos').textContent = 'Ln –, Col –';
    $('stTermux').textContent = 'Termux ' + (S.termux ? '●' : '○');
  }

  // ---------- previews ----------
  function preview(title, content, kind) {
    $('pvTitle').textContent = title; const body = $('pvBody'); body.innerHTML = '';
    if (kind === 'html') { const f = document.createElement('iframe'); f.setAttribute('sandbox', 'allow-scripts allow-forms allow-modals'); f.srcdoc = content; body.appendChild(f); }
    else { const d = document.createElement('div'); d.className = 'md'; d.innerHTML = content; body.appendChild(d); }
    $('preview').hidden = false;
  }
  $('pvClose').onclick = () => { $('preview').hidden = true; $('pvBody').innerHTML = ''; };

  // ---------- terminal ----------
  function updatePrompt() { $('prompt').textContent = 'skeptic@android:~' + (S.cwd ? '/' + S.cwd : '') + '$'; }
  function resolve(p) {
    const parts = (p && p[0] === '/' ? [] : S.cwd ? S.cwd.split('/') : []);
    (p || '').split('/').forEach(s => { if (!s || s === '.') return; if (s === '..') parts.pop(); else parts.push(s); });
    return parts.join('/');
  }
  const HELP = ['Commands:', '  help                 show this list', '  ls [path]  tree [path]   list files', '  cd <path>  pwd       change / show directory', '  cat <file>           print a file', '  touch <f>  mkdir <d>  create', '  rm [-r] <p>  mv <a> <b>  cp <a> <b>', '  echo text [> file]   print or write', '  open <file>          open in editor', '  run [file]           run active/given file', '  lint [file]          list linter problems', '  history  clear       terminal history / clear', '  theme dark|monokai   switch theme', '  setup                Termux packages for all runtimes', '  !<cmd>               run a real shell command in Termux', '  ai <question>        ask the AI assistant', '  version  date  whoami'];
  async function exec(line) {
    line = line.trim(); if (!line) return;
    S.hist.push(line); S.hpos = S.hist.length;
    term('$ ' + line, 'cmd');
    const a = line.match(/"[^"]*"|'[^']*'|\S+/g).map(s => s.replace(/^(["'])(.*)\1$/, '$2')), c = a[0], args = a.slice(1);
    try {
      switch (c) {
        case 'help': HELP.forEach(l => term(l, 'dim')); break;
        case 'clear': $('termout').innerHTML = ''; break;
        case 'pwd': term('/' + S.cwd); break;
        case 'date': term(new Date().toString()); break;
        case 'whoami': term('skeptic'); break;
        case 'version': term('The Skeptic 1.0.0 · ' + (FS.native ? 'Android' : 'browser') + ' build · Termux ' + (S.termux ? 'linked' : 'not found')); break;
        case 'history': S.hist.forEach((h, i) => term(' ' + (i + 1) + '  ' + h, 'dim')); break;
        case 'ls': case 'tree': {
          const p = resolve(args.filter(x => x[0] !== '-')[0] || ''), nodes = p ? (S.index[p] && S.index[p].children) : S.tree;
          if (!nodes) { term(p && S.index[p] ? p : 'ls: no such directory: ' + p, p && S.index[p] ? '' : 'err'); break; }
          const show = (ns, d) => ns.forEach(n => { term('  '.repeat(d) + n.name + (n.dir ? '/' : ''), n.dir ? 'dir' : ''); if (c === 'tree' && n.children) show(n.children, d + 1); });
          show(nodes, 0); break;
        }
        case 'cd': { const p = resolve(args[0] || ''); if (p && !(S.index[p] && S.index[p].dir)) term('cd: no such directory: ' + args[0], 'err'); else { S.cwd = p; updatePrompt(); persist(); } break; }
        case 'cat': { if (!args[0]) { term('usage: cat <file>', 'err'); break; } term(await FS.read(resolve(args[0]))); break; }
        case 'touch': { const p = resolve(args[0] || ''); if (!p) { term('usage: touch <file>', 'err'); break; } if (!(await FS.exists(p))) await FS.write(p, ''); await loadTree(); break; }
        case 'mkdir': { if (!args[0]) { term('usage: mkdir <dir>', 'err'); break; } await FS.mkdir(resolve(args[0])); await loadTree(); break; }
        case 'rm': { const r = args.filter(x => x[0] !== '-'), p = resolve(r[0] || ''); if (!p) { term('usage: rm [-r] <path>', 'err'); break; } if (S.index[p] && S.index[p].dir && !args.includes('-r')) { term('rm: ' + r[0] + ' is a directory (use -r)', 'err'); break; } await FS.remove(p); S.tabs.filter(t => t.path === p || t.path.startsWith(p + '/')).forEach(t => closeTab(t.path, true)); await loadTree(); break; }
        case 'mv': { if (args.length < 2) { term('usage: mv <from> <to>', 'err'); break; } await FS.rename(resolve(args[0]), resolve(args[1])); await loadTree(); break; }
        case 'cp': { if (args.length < 2) { term('usage: cp <from> <to>', 'err'); break; } await FS.write(resolve(args[1]), await FS.read(resolve(args[0]))); await loadTree(); break; }
        case 'echo': {
          const i = args.findIndex(x => x === '>' || x === '>>');
          if (i < 0) { term(args.join(' ')); break; }
          const p = resolve(args[i + 1] || ''), txt = args.slice(0, i).join(' ');
          let old = ''; if (args[i] === '>>') { try { old = await FS.read(p); } catch (e) {} }
          await FS.write(p, old + txt + '\n'); await loadTree(); break;
        }
        case 'open': { if (!args[0]) { term('usage: open <file>', 'err'); break; } await openFile(resolve(args[0])); break; }
        case 'run': { const p = args[0] ? resolve(args[0]) : S.active; if (!p) { term('Nothing to run', 'err'); break; } SK.run(p); break; }
        case 'lint': { const p = args[0] ? resolve(args[0]) : S.active; if (!p) { term('Nothing to lint', 'err'); break; } const r = SK.lint(await FS.read(p), langOfPath(p)); if (!r.length) term('✔ ' + basename(p) + ': no problems', 'ok'); r.forEach(x => term(basename(p) + ':' + x.line + ':' + x.col + ' ' + (x.sev === 'error' ? 'error' : 'warning') + ': ' + x.msg, x.sev === 'error' ? 'err' : 'warn')); break; }
        case 'theme': { if (!['dark', 'monokai'].includes(args[0])) { term('usage: theme dark|monokai', 'err'); break; } S.cfg.theme = args[0]; saveCfg(); applyCfg(); break; }
        case 'setup': term('Run this once in Termux itself (it installs every runtime):', 'dim'); term('  ' + SK.PKG); term('  echo "allow-external-apps=true" >> ~/.termux/termux.properties && termux-reload-settings', 'dim'); break;
        case 'ai': { if (!args.length) { term('usage: ai <question>', 'err'); break; } SK.ai.open(args.join(' ')); break; }
        case 'termux': await SK.termuxExec(args.join(' ')); break;
        default:
          if (c[0] === '!') await SK.termuxExec(line.slice(1)); else term(c + ': command not found. Try "help", or prefix with ! to run it in Termux.', 'err');
      }
    } catch (e) { term(e.message, 'err'); }
  }
  $('terminp').addEventListener('keydown', e => {
    if (e.key === 'Enter') { const v = e.target.value; e.target.value = ''; exec(v); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); histNav(-1); } else if (e.key === 'ArrowDown') { e.preventDefault(); histNav(1); }
  });
  function histNav(d) { if (!S.hist.length) return; S.hpos = Math.max(0, Math.min(S.hist.length, S.hpos + d)); $('terminp').value = S.hist[S.hpos] || ''; }
  $('hUp').onclick = () => histNav(-1); $('hDn').onclick = () => histNav(1);

  // ---------- menus / settings ----------
  function applyCfg() {
    const r = document.documentElement; r.dataset.theme = S.cfg.theme;
    r.style.setProperty('--fs', S.cfg.fontSize + 'px'); r.style.setProperty('--lh', LH() + 'px');
    if (NB) { /* status bar colors follow the native theme; keep dark */ }
    if (Ed.ready && cur()) { Ed.ta.style.tabSize = S.cfg.tabSize; Ed.hl.style.tabSize = S.cfg.tabSize; Ed.render(); Ed.caret(); }
    setStatus();
  }
  function bindCfg() {
    const map = { cfgTheme: 'theme', cfgFont: 'fontSize', cfgTab: 'tabSize', cfgProv: 'provider', cfgKey: 'apiKey', cfgModel: 'model', cfgBase: 'baseUrl' };
    Object.entries(map).forEach(([id, k]) => {
      const el = $(id); el.value = S.cfg[k];
      el.addEventListener('change', () => { let v = el.value; if (k === 'fontSize') v = Math.max(10, Math.min(22, +v || 13)); if (k === 'tabSize') v = Math.max(2, Math.min(8, +v || 4)); S.cfg[k] = v; saveCfg(); applyCfg(); });
    });
  }
  async function goToLine() { const n = await UI.prompt('Go to line', ''); if (n && +n > 0) Ed.goto(+n, 1); }
  function moreMenu() {
    const t = cur(), items = [
      { label: '📄 New file', fn: () => newFile() }, { label: '📦 New project', fn: newProject },
      { label: '⤓ Import file…', fn: importFile }, { label: '💾 Save now', fn: async () => { await flush(); UI.toast('Saved'); } },
      { label: '🔍 Search in files', fn: () => openSidebar('search') }, { label: '↧ Go to line…', fn: goToLine }
    ];
    if (t && langOfTab(t) === 'json') items.push({ label: '✨ Format JSON', fn: () => { try { Ed.ta.value = JSON.stringify(JSON.parse(Ed.ta.value), null, S.cfg.tabSize); Ed.changed(); } catch (e) { UI.toast('Invalid JSON: ' + e.message); } } });
    if (t) items.push({ label: '📤 Share file', fn: () => shareFile(t.path) });
    items.push({ label: '🌓 Toggle theme', fn: () => { S.cfg.theme = S.cfg.theme === 'dark' ? 'monokai' : 'dark'; saveCfg(); $('cfgTheme').value = S.cfg.theme; applyCfg(); } },
      { label: '⚙️ Settings', fn: () => openSidebar('settings') }, { label: 'ℹ️ About', fn: () => UI.modal('<h3>◈ The Skeptic 1.0</h3><p>A VS Code-style mobile IDE: 19 languages, live linter, AI assistant, terminal and Termux run engine.</p><div class="mb"><button class="pri" id="mc">Close</button></div>') || ($('mc').onclick = () => UI.close()) });
    UI.menu('Menu', items);
  }
  function importFile() {
    if (!NB || !NB.pickFile) return UI.toast('Import is available in the Android app');
    NB.pickFile();
  }
  SK.onImport = async o => {
    if (o.error) return UI.toast(o.error);
    const dir = S.sel && S.index[S.sel] && S.index[S.sel].dir ? S.sel : S.active ? dirname(S.active) : '';
    if (!dir) return UI.toast('Create a project first, then import into it');
    let p = joinp(dir, o.name.replace(/[\\/:*?"<>|]/g, '_'));
    if (await FS.exists(p)) p = joinp(dir, 'imported-' + basename(p));
    await FS.write(p, o.text); S.open.add(dir); await loadTree(); openFile(p);
  };

  // ---------- wiring ----------
  $('btnMenu').onclick = () => openSidebar('explorer');
  $('btnRun').onclick = () => { if (S.active) SK.run(S.active); else UI.toast('Open a file to run'); };
  $('btnAI').onclick = () => SK.ai.open();
  $('btnMore').onclick = moreMenu;
  $('btnUndo').onmousedown = e => e.preventDefault(); $('btnRedo').onmousedown = e => e.preventDefault();
  $('btnUndo').onclick = () => { Ed.ta.focus(); document.execCommand('undo'); Ed.changed(); };
  $('btnRedo').onclick = () => { Ed.ta.focus(); document.execCommand('redo'); Ed.changed(); };
  $('wNewFile').onclick = () => newFile(); $('wNewProj').onclick = newProject; $('wExplorer').onclick = () => openSidebar('explorer'); $('wAI').onclick = () => SK.ai.open();
  $('exProj').onclick = newProject; $('exFile').onclick = () => newFile(); $('exDir').onclick = () => newFolder(); $('exImport').onclick = importFile; $('exRefresh').onclick = loadTree;
  document.querySelectorAll('#panelbar button[data-p]').forEach(b => (b.onclick = () => openPanel(b.dataset.p)));
  $('pClose').onclick = closePanel;
  $('pSize').onclick = () => { S.big = !S.big; openPanel(); };
  $('pClear').onclick = () => { if (S.panelTab === 'terminal') $('termout').innerHTML = ''; else if (S.panelTab === 'output') $('p-output').innerHTML = ''; };
  $('stPanel').onclick = () => (S.panelOpen ? closePanel() : openPanel());
  $('stProblems').onclick = () => openPanel('problems');
  $('stPos').onclick = goToLine;
  $('stBranch').onclick = () => UI.toast('Git: use Termux - see README (scripts/push_to_github.sh)');
  $('stTermux').onclick = () => UI.toast(S.termux ? 'Termux detected - code runs with real compilers' : 'Termux not found - JS, HTML, Markdown and JSON still run built-in');
  $('stTab').onclick = () => UI.menu('Indent size', [2, 4, 8].map(n => ({ label: n + ' spaces', fn: () => { S.cfg.tabSize = n; saveCfg(); $('cfgTab').value = n; applyCfg(); } })));
  $('stLang').onclick = () => { const t = cur(); if (!t) return; UI.menu('Language mode', Object.values(SK.LANGS).map(l => ({ label: l.name, fn: () => { t.lang = l.id; Ed.lang = l.id; Ed.render(); Ed.lint(); setStatus(); } }))); };

  SK.onBack = () => {
    if (!$('modal').hidden) { UI.close(); return true; }
    if (!$('preview').hidden) { $('pvClose').onclick(); return true; }
    if (SK.ai.isOpen()) { SK.ai.close(); return true; }
    if ($('sidebar').classList.contains('open')) { closeSidebar(); return true; }
    if (document.activeElement === Ed.ta) { Ed.ta.blur(); return true; }
    return false;
  };

  SK.app = {
    get cfg() { return S.cfg; }, flush, preview, openPanel, out, term, toast: UI.toast, copy: copyText, langOfPath,
    clearOut: () => ($('p-output').innerHTML = ''), issues: () => S.issues,
    activeName: () => (S.active ? basename(S.active) : ''), activeText: () => (cur() ? cur().text : ''), activeLang: () => (cur() ? langOfTab(cur()) : ''),
    insertAtCursor: text => { if (!cur()) return UI.toast('Open a file first'); Ed.insert(text); },
    replaceAll: text => { if (!cur()) return UI.toast('Open a file first'); Ed.ta.value = text; Ed.changed(); Ed.lint(); UI.toast('File replaced - use ↶ to undo'); }
  };

  // ---------- boot ----------
  async function seed() {
    if (S.tree.length || localStorage.getItem('sk.seeded')) return;
    const P = 'hello-world';
    await FS.mkdir(P);
    for (const l of Object.values(SK.LANGS)) await FS.write(P + '/hello.' + l.ext[0], SK.TEMPLATES[l.id]);
    await FS.write(P + '/broken.js', '// Open me: the linter flags this file in real time\nfunction greet(name {\n  console.log("Hello " + name;\n}\n');
    await FS.write(P + '/README.md', '# hello-world\n\nOne starter file per language. Tap ▶ to run (JS, HTML, Markdown and JSON run built-in; other languages use Termux).\n');
    localStorage.setItem('sk.seeded', '1'); S.open.add(P);
  }
  async function boot() {
    Ed.init(); bindCfg(); applyCfg(); SK.ai.init(); openPanel('terminal');
    try { if (NB) S.termux = !!JSON.parse(NB.info()).data.termux; } catch (e) {}
    await loadTree(); await seed(); await loadTree();
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('sk.tabs') || '{}'); } catch (e) {}
    S.cwd = saved.cwd && S.index[saved.cwd] ? saved.cwd : ''; updatePrompt();
    for (const p of saved.tabs || []) { if (S.index[p] && !S.index[p].dir) { try { S.tabs.push({ path: p, text: await FS.read(p), dirty: false, scroll: [0, 0], sel: [0, 0] }); } catch (e) {} } }
    if (saved.active && S.tabs.some(t => t.path === saved.active)) setActive(saved.active);
    else if (S.tabs.length) setActive(S.tabs[0].path); else setActive(null);
    term('◈ The Skeptic 1.0 - type "help" for commands.', 'ok');
    term(S.termux ? 'Termux detected: run any language with ▶, or use !<cmd>.' : 'Termux not found: JS, HTML, Markdown and JSON run built-in. See README for the full run engine.', 'dim');
    setStatus();
  }
  boot();
})();
