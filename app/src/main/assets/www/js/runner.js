/* Sandbox execution: JS in a Worker, HTML/Markdown previews, everything else through Termux */
(function () {
  const SK = (window.SK = window.SK || {});
  const NB = window.Native || null;
  const A = () => SK.app;
  const pending = {};
  let nid = 1;

  SK.onTermux = (id, o) => { const p = pending[id]; if (p) { delete pending[id]; p(o); } };

  function termux(script) {
    return new Promise((resolve, reject) => {
      if (!NB) return reject(new Error('Termux execution needs the Android app (this is a plain browser).'));
      const id = nid++;
      pending[id] = resolve;
      let r;
      try { r = JSON.parse(NB.runTermux(id, script)); } catch (e) { delete pending[id]; return reject(e); }
      if (!r.ok) { delete pending[id]; return reject(new Error(r.error)); }
      setTimeout(() => { if (pending[id]) { delete pending[id]; reject(new Error('Timed out waiting for Termux (120 s)')); } }, 120000);
    });
  }

  const RUN = {
    python: 'python3 {f}',
    cpp: 'g++ -std=c++17 {f} -o skeptic.out && ./skeptic.out',
    c: 'gcc {f} -o skeptic.out -lm && ./skeptic.out',
    kotlin: 'kotlinc {f} -include-runtime -d skeptic.jar && java -jar skeptic.jar',
    java: 'java {f}',
    typescript: 'npx --yes tsx {f}',
    rust: 'rustc {f} -o skeptic.out && ./skeptic.out',
    go: 'go run {f}',
    php: 'php {f}',
    ruby: 'ruby {f}',
    sql: 'sqlite3 :memory: < {f}',
    bash: 'bash {f}'
  };
  const PKG = 'pkg install -y python clang kotlin openjdk-17 nodejs rust golang php ruby sqlite';

  function wrap(name, text, cmd) {
    const b = btoa(unescape(encodeURIComponent(text)));
    const f = "'" + name.replace(/'/g, "'\\''") + "'";
    return "mkdir -p ~/.skeptic/run && cd ~/.skeptic/run && echo '" + b + "' | base64 -d > " + f + ' && ' + cmd.replace(/\{f\}/g, f);
  }

  async function runTermux(name, text, lang) {
    const a = A(), cmd = RUN[lang];
    if (!cmd) { a.out('Swift cannot run on Android/Termux. The editor still highlights and lints it.', 'warn'); return; }
    a.out('$ [termux] ' + cmd.replace(/\{f\}/g, name) + '\n', 'dim');
    try {
      const r = await termux(wrap(name.replace(/[^\w.-]/g, '_'), text, cmd));
      if (r.errmsg) a.out(r.errmsg, 'err');
      if (r.stdout) a.out(r.stdout.replace(/\n$/, ''));
      if (r.stderr) a.out(r.stderr.replace(/\n$/, ''), 'err');
      a.out('\n[process exited with code ' + r.exitCode + ']', r.exitCode === 0 ? 'ok' : 'err');
    } catch (e) {
      a.out(e.message, 'err');
      if (/not installed|allow|Permission|RUN_COMMAND/i.test(e.message)) a.out('See README > "Enable the real run engine": install Termux, set allow-external-apps=true, then ' + PKG, 'dim');
    }
  }

  function runJS(code) {
    const a = A();
    return new Promise(resolve => {
      const pre = "const fmt=a=>{try{return typeof a==='string'?a:(a instanceof Error?(a.stack||String(a)):JSON.stringify(a,(k,v)=>typeof v==='bigint'?v+'n':typeof v==='function'?'[Function]':v,2))}catch(e){return String(a)}};\n" +
        "['log','info','warn','error','debug'].forEach(k=>console[k]=(...x)=>postMessage({t:k,m:x.map(fmt).join(' ')}));\n" +
        "(async()=>{try{";
      const post = "\n}catch(e){postMessage({t:'error',m:e&&e.stack?e.stack:String(e)})}postMessage({t:'done'})})();";
      const off = (pre.match(/\n/g) || []).length + 1;
      let url, w;
      try { url = URL.createObjectURL(new Blob([pre + '\n' + code + post], { type: 'text/javascript' })); w = new Worker(url); } catch (e) { w = null; }
      if (!w) {
        const logs = [];
        const con = { log: (...x) => a.out(x.map(String).join(' ')), error: (...x) => a.out(x.map(String).join(' '), 'err'), warn: (...x) => a.out(x.map(String).join(' '), 'warn') };
        con.info = con.log; con.debug = con.log;
        try {
          const AF = Object.getPrototypeOf(async function () {}).constructor;
          new AF('console', code)(con).then(() => resolve(), e => { a.out(String(e && e.stack || e), 'err'); resolve(); });
        } catch (e) { a.out(String(e), 'err'); resolve(); }
        return;
      }
      const finish = () => { clearTimeout(timer); w.terminate(); URL.revokeObjectURL(url); resolve(); };
      const timer = setTimeout(() => { a.out('Timed out after 10 s (possible infinite loop). Execution stopped.', 'err'); finish(); }, 10000);
      w.onmessage = e => {
        const d = e.data;
        if (d.t === 'done') { a.out('\n[finished]', 'ok'); finish(); }
        else a.out(d.m, d.t === 'error' ? 'err' : d.t === 'warn' ? 'warn' : '');
      };
      w.onerror = e => { e.preventDefault(); a.out('SyntaxError/Error: ' + e.message + (e.lineno ? ' (line ' + Math.max(1, e.lineno - off) + ')' : ''), 'err'); finish(); };
    });
  }

  function md2html(src) {
    const E = SK.escapeHtml;
    const inline = s => E(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*]+)\*/g, '<i>$1</i>').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
    const out = []; let inCode = false, list = false, code = [];
    const close = () => { if (list) { out.push('</ul>'); list = false; } };
    src.split('\n').forEach(l => {
      if (/^```/.test(l)) { if (inCode) { out.push('<pre><code>' + E(code.join('\n')) + '</code></pre>'); code = []; } inCode = !inCode; return; }
      if (inCode) { code.push(l); return; }
      let m;
      if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { close(); out.push('<h' + m[1].length + '>' + inline(m[2]) + '</h' + m[1].length + '>'); }
      else if ((m = /^\s*(?:[-*+]|\d+\.)\s+(?:\[( |x)\]\s+)?(.*)$/.exec(l))) { if (!list) { out.push('<ul>'); list = true; } out.push('<li>' + (m[1] ? (m[1] === 'x' ? '☑ ' : '☐ ') : '') + inline(m[2]) + '</li>'); }
      else if (/^>\s?/.test(l)) { close(); out.push('<blockquote>' + inline(l.replace(/^>\s?/, '')) + '</blockquote>'); }
      else if (/^---+$/.test(l)) { close(); out.push('<hr>'); }
      else if (!l.trim()) close();
      else { close(); out.push('<p>' + inline(l) + '</p>'); }
    });
    close();
    return out.join('\n');
  }
  SK.md2html = md2html;

  async function htmlPreview(path, text) {
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
    const rd = async r => { try { return await SK.FS.read(dir + r.replace(/^\.\//, '')); } catch (e) { return null; } };
    const reps = [];
    for (const m of text.matchAll(/<link[^>]+href=["']([^"':]+\.css)["'][^>]*>/gi)) reps.push([m[0], m[1], 'css']);
    for (const m of text.matchAll(/<script[^>]+src=["']([^"':]+\.js)["'][^>]*>\s*<\/script>/gi)) reps.push([m[0], m[1], 'js']);
    for (const [tag, file, kind] of reps) {
      const c = await rd(file);
      if (c != null) text = text.replace(tag, kind === 'css' ? '<style>' + c + '</style>' : '<script>' + c.replace(/<\/script/gi, '<\\/script') + '<\/script>');
    }
    A().preview(path.split('/').pop(), text, 'html');
  }

  SK.run = async function (path) {
    const a = A();
    if (!path) return a.toast('Open a file first');
    await a.flush();
    let text;
    try { text = await SK.FS.read(path); } catch (e) { return a.out(e.message, 'err'); }
    const lang = a.langOfPath(path), name = path.split('/').pop();
    a.openPanel('output'); a.clearOut();
    a.out('▶ Running ' + name + ' (' + SK.LANGS[lang].name + ')', 'dim');
    const errs = SK.lint(text, lang).filter(x => x.sev === 'error');
    if (errs.length && lang !== 'markdown') {
      a.out(errs.length + ' error(s) found by the linter - fix them first:', 'err');
      errs.slice(0, 8).forEach(x => a.out('  ' + name + ':' + x.line + ':' + x.col + '  ' + x.msg, 'err'));
      return;
    }
    if (lang === 'javascript') return runJS(text);
    if (lang === 'html') { a.out('Opening live preview…', 'ok'); return htmlPreview(path, text); }
    if (lang === 'markdown') { a.out('Opening rendered preview…', 'ok'); return a.preview(name, md2html(text), 'md'); }
    if (lang === 'json') { try { a.out(JSON.stringify(JSON.parse(text), null, 2)); a.out('\n✔ Valid JSON', 'ok'); } catch (e) { a.out(e.message, 'err'); } return; }
    if (lang === 'yaml' || lang === 'css') { a.out('✔ No lint errors. ' + SK.LANGS[lang].name + ' is not executable - use it from an HTML page.', 'ok'); return; }
    return runTermux(name, text, lang);
  };

  SK.termuxExec = async function (cmd) {
    const a = A();
    try {
      const r = await termux(cmd);
      if (r.errmsg) a.term(r.errmsg, 'err');
      if (r.stdout) a.term(r.stdout.replace(/\n$/, ''));
      if (r.stderr) a.term(r.stderr.replace(/\n$/, ''), 'err');
      if (r.exitCode) a.term('[exit ' + r.exitCode + ']', 'err');
    } catch (e) { a.term(e.message, 'err'); }
  };
  SK.PKG = PKG;
  SK.RUNNABLE = RUN;
})();
