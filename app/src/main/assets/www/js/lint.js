/* Real-time linter: bracket/string scanner + per-language heuristics */
(function () {
  const SK = (window.SK = window.SK || {});
  const OPEN = { '(': ')', '[': ']', '{': '}' };
  const CLOSE = { ')': '(', ']': '[', '}': '{' };
  const SL = { lc: ['//'], bc: ['/*', '*/'], q: ['"', "'"] };
  const CFG = {
    javascript: { ...SL, bt: true, rx: true },
    typescript: { ...SL, bt: true, rx: true },
    python: { lc: ['#'], q: ['"', "'"], tq: ['"""', "'''"] },
    cpp: SL, c: SL,
    java: { ...SL, tq: ['"""'] }, kotlin: { ...SL, tq: ['"""'] }, swift: { ...SL, tq: ['"""'] },
    php: { lc: ['//', '#'], bc: ['/*', '*/'], q: ['"', "'"] },
    go: { lc: ['//'], bc: ['/*', '*/'], q: ['"'], bt: true, chr: true },
    rust: { lc: ['//'], bc: ['/*', '*/'], q: ['"'], chr: true },
    css: { bc: ['/*', '*/'], q: ['"', "'"] },
    ruby: { lc: ['#'], q: ['"', "'"] },
    bash: { lc: ['#'], lcws: true, q: ['"', "'"], noParen: true },
    sql: { lc: ['--'], bc: ['/*', '*/'], q: ["'", '"'] }
  };

  function scan(code, o) {
    const n = code.length, issues = [], stack = [], depthAt = [0, 0], topAt = ['', ''], clean = code.split('');
    let i = 0, line = 1, ls = 0;
    const col = () => i - ls + 1;
    const err = (l, c, msg, sev) => issues.push({ line: l, col: c, sev: sev || 'error', msg });
    const blank = (a, b) => { for (let k = a; k < b; k++) if (clean[k] !== '\n') clean[k] = ' '; };
    const nl = k => { line++; ls = k + 1; depthAt[line] = stack.length; topAt[line] = stack.length ? stack[stack.length - 1].c : ''; };
    const adv = to => { for (; i < to; i++) if (code[i] === '\n') nl(i); };

    while (i < n) {
      const ch = code[i];
      if (ch === '\n') { nl(i); i++; continue; }
      let hit = false;
      if (o.lc) for (const t of o.lc) {
        if (code.startsWith(t, i) && (!o.lcws || t !== '#' || i === ls || /\s/.test(code[i - 1]))) {
          let e = code.indexOf('\n', i); if (e < 0) e = n;
          blank(i, e); i = e; hit = true; break;
        }
      }
      if (hit) continue;
      if (o.bc && code.startsWith(o.bc[0], i)) {
        let e = code.indexOf(o.bc[1], i + 2); const sl = line, sc = col();
        if (e < 0) { err(sl, sc, 'Unterminated comment'); e = n; } else e += o.bc[1].length;
        blank(i, e); adv(e); continue;
      }
      if (o.tq) {
        const t = o.tq.find(t => code.startsWith(t, i));
        if (t) {
          let e = code.indexOf(t, i + 3); const sl = line, sc = col();
          if (e < 0) { err(sl, sc, 'Unterminated triple-quoted string'); e = n; } else e += 3;
          blank(i + 3, Math.max(i + 3, e - 3)); adv(e); continue;
        }
      }
      if (o.bt && ch === '`') {
        let k = i + 1; const sl = line, sc = col();
        while (k < n && code[k] !== '`') { if (code[k] === '\\') k++; k++; }
        if (k >= n) err(sl, sc, 'Unterminated template string');
        const e = Math.min(k + 1, n); blank(i + 1, Math.max(i + 1, e - 1)); adv(e); continue;
      }
      if (o.chr && ch === "'") {
        const m = /^'(?:\\.[^'\n]*|[^'\\\n])'/.exec(code.slice(i, i + 12));
        if (m) { blank(i + 1, i + m[0].length - 1); i += m[0].length; } else i++;
        continue;
      }
      if (o.rx && ch === '/') {
        let p = i - 1; while (p >= ls && /[ \t]/.test(code[p])) p--;
        const pc = p >= ls ? code[p] : '';
        if (pc === '' || '(,=:[!&|?{};+-*%<>~^'.includes(pc) || /\b(?:return|typeof|case|in|of)$/.test(code.slice(ls, p + 1))) {
          let k = i + 1, cls = false;
          while (k < n && code[k] !== '\n') {
            if (code[k] === '\\') { k += 2; continue; }
            if (code[k] === '[') cls = true; else if (code[k] === ']') cls = false;
            else if (code[k] === '/' && !cls) break;
            k++;
          }
          if (code[k] === '/') { blank(i + 1, k); i = k + 1; continue; }
        }
      }
      if (o.q && o.q.includes(ch)) {
        let k = i + 1; const sl = line, sc = col();
        while (k < n && code[k] !== ch && code[k] !== '\n') { if (code[k] === '\\') k++; k++; }
        let e;
        if (k >= n || code[k] !== ch) { err(sl, sc, 'Unterminated string (missing ' + ch + ')'); e = Math.min(k, n); blank(i + 1, e); }
        else { e = k + 1; blank(i + 1, k); }
        adv(Math.min(e, n)); continue;
      }
      if (OPEN[ch] && !(o.noParen && ch === '(')) { stack.push({ c: ch, line, col: col() }); i++; continue; }
      if (CLOSE[ch] && !(o.noParen && ch === ')')) {
        const top = stack[stack.length - 1];
        if (!top) err(line, col(), "Unmatched '" + ch + "'");
        else if (top.c !== CLOSE[ch]) { err(line, col(), "Mismatched '" + ch + "' - expected '" + OPEN[top.c] + "' to close '" + top.c + "' from line " + top.line); stack.pop(); }
        else stack.pop();
        i++; continue;
      }
      i++;
    }
    stack.forEach(s => err(s.line, s.col, "Unclosed '" + s.c + "'"));
    return { issues, depthAt, topAt, clean: clean.join('') };
  }

  const W = (line, col, msg) => ({ line, col, sev: 'warning', msg });
  const E = (line, col, msg) => ({ line, col, sev: 'error', msg });

  function semis(sc, withReturnRule) {
    const out = [], cl = sc.clean.split('\n');
    for (let i = 0; i < cl.length; i++) {
      if (sc.topAt[i + 1] !== '{') continue;
      const t = cl[i].trim();
      if (!t || /^(#|@|\*|if\b|else\b|elseif\b|for\b|foreach\b|while\b|do\b|switch\b|try\b|catch\b|finally\b|case\b|default\b|public:|private:|protected:)/.test(t)) continue;
      if (!/[\w)\]"']$/.test(t)) continue;
      let j = i + 1; while (j < cl.length && !cl[j].trim()) j++;
      const nt = j < cl.length ? cl[j].trim() : '';
      if (/^[{.)?:,&|+\-*\/<>=\]]/.test(nt)) continue;
      if (nt[0] === '}' && !/^(return|break|continue|throw)\b/.test(t)) continue;
      out.push(W(i + 1, cl[i].length + 1, 'Missing semicolon?'));
    }
    return out;
  }

  function balance(cl, pairs, label) {
    const out = []; const bal = pairs.map(() => 0);
    cl.forEach((s, i) => {
      pairs.forEach((p, k) => {
        const o = (s.match(p[0]) || []).length, c = (s.match(p[1]) || []).length;
        bal[k] += o - c;
        if (bal[k] < 0) { out.push(E(i + 1, 1, "Unexpected '" + label[k] + "'")); bal[k] = 0; }
      });
    });
    bal.forEach((b, k) => { if (b > 0) out.push(E(cl.length, 1, "Missing '" + label[k] + "' (" + b + ' unclosed)')); });
    return out;
  }

  const EX = {
    json(code) {
      if (!code.trim()) return [];
      try { JSON.parse(code); return []; } catch (e) {
        let line = 1, col = 1;
        const lm = /line (\d+) column (\d+)/.exec(e.message), pm = /position (\d+)/.exec(e.message);
        if (lm) { line = +lm[1]; col = +lm[2]; }
        else if (pm) { const pre = code.slice(0, +pm[1]); line = pre.split('\n').length; col = +pm[1] - pre.lastIndexOf('\n'); }
        return [E(line, col, e.message)];
      }
    },
    javascript(code, lines, sc) {
      if (sc.issues.some(x => x.sev === 'error')) return [];
      if (/^\s*(import|export)\s/m.test(code)) return [];
      let AF; try { AF = Object.getPrototypeOf(async function () {}).constructor; } catch (e) { return []; }
      try { new AF(code); return []; } catch (e) {
        if (!(e instanceof SyntaxError)) return [];
        let ln = 1; const n = Math.min(lines.length, 400);
        for (let k = 1; k <= n; k++) {
          try { new AF(lines.slice(0, k).join('\n')); } catch (e2) { if (!/end of input|Unexpected end/i.test(e2.message)) { ln = k; break; } }
        }
        return [E(ln, 1, 'SyntaxError: ' + e.message)];
      }
    },
    python(code, lines, sc) {
      const out = [];
      lines.forEach((t, i) => {
        const ln = i + 1;
        if (/^(\t+ +| +\t)/.test(t)) out.push(E(ln, 1, 'Mixed tabs and spaces in indentation'));
        if (sc.depthAt[ln] > 0) return;
        const s = sc.clean.split('\n')[i].replace(/\s+#.*$/, '').replace(/\s+$/, '');
        if (/^\s*(if|elif|else|for|while|def|class|try|except|finally|with|async\s+def)\b/.test(s) && !s.includes(':') && !/[,\\(\[{]$/.test(s) && (sc.depthAt[ln + 1] || 0) === 0)
          out.push(E(ln, s.length + 1, "Expected ':' at end of statement"));
        if (/^\s*print\s+["'\w]/.test(s)) out.push(W(ln, 1, 'print is a function in Python 3: use print(...)'));
        if (/^\s*(if|elif|while)\s+[^=!<>(\[{]*[^=!<>\s]\s*=\s*[^=]/.test(s) && s.includes(':')) out.push(E(ln, 1, "Use '==' for comparison, not '='"));
      });
      return out;
    },
    c: (c, l, sc) => semis(sc), cpp: (c, l, sc) => semis(sc), java: (c, l, sc) => semis(sc), php: (c, l, sc) => semis(sc),
    css(code, lines, sc) {
      const out = [], cl = sc.clean.split('\n');
      cl.forEach((s, i) => {
        if (sc.topAt[i + 1] !== '{') return;
        const t = s.trim(); if (!t || /[{};,]$/.test(t) || t[0] === '}') return;
        let j = i + 1; while (j < cl.length && !cl[j].trim()) j++;
        const nt = j < cl.length ? cl[j].trim() : '';
        if (!t.includes(':')) out.push(E(i + 1, 1, "Expected 'property: value'"));
        else if (nt[0] !== '}') out.push(W(i + 1, s.length + 1, "Missing ';'"));
      });
      return out;
    },
    html(code) {
      const out = [], VOID = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
      const OPT = new Set('p li td th tr dt dd option thead tbody tfoot html body head'.split(' '));
      const blank = s => s.replace(/[^\n]/g, ' ');
      let src = code.replace(/<!--[\s\S]*?-->/g, blank).replace(/(<(script|style)\b[^>]*>)([\s\S]*?)(<\/\2>)/gi, (m, a, b, c, d) => a + blank(c) + d);
      const lineOf = idx => src.slice(0, idx).split('\n').length;
      const re = /<(\/?)([A-Za-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g; let m; const st = [];
      while ((m = re.exec(src))) {
        const name = m[2].toLowerCase(), ln = lineOf(m.index);
        if (m[1] === '') { if (VOID.has(name) || /\/\s*$/.test(m[3])) continue; st.push({ name, ln }); }
        else {
          const k = st.map(s => s.name).lastIndexOf(name);
          if (k < 0) out.push(E(ln, 1, 'Unexpected closing tag </' + name + '>'));
          else { for (let z = st.length - 1; z > k; z--) if (!OPT.has(st[z].name)) out.push(E(st[z].ln, 1, 'Unclosed <' + st[z].name + '> tag')); st.length = k; }
        }
      }
      st.forEach(s => { if (!OPT.has(s.name)) out.push(E(s.ln, 1, 'Unclosed <' + s.name + '> tag')); });
      if (/<html/i.test(src) && !/<!doctype/i.test(src)) out.push(W(1, 1, 'Missing <!DOCTYPE html>'));
      return out;
    },
    yaml(code, lines) {
      const out = [], seen = {};
      lines.forEach((t, i) => {
        if (/^ *\t/.test(t)) out.push(E(i + 1, 1, 'Tabs are not allowed for YAML indentation'));
        const m = /^([A-Za-z_][\w.-]*):/.exec(t);
        if (m) { if (seen[m[1]]) out.push(W(i + 1, 1, "Duplicate key '" + m[1] + "' (first on line " + seen[m[1]] + ')')); else seen[m[1]] = i + 1; }
      });
      return out;
    },
    markdown(code, lines) {
      const f = []; lines.forEach((t, i) => { if (/^\s*```/.test(t)) f.push(i + 1); });
      return f.length % 2 ? [W(f[f.length - 1], 1, 'Unclosed code fence')] : [];
    },
    bash(code, lines, sc) {
      return balance(sc.clean.split('\n'), [[/(?<![\w$-])if(?![\w-])/g, /(?<![\w$-])fi(?![\w-])/g], [/(?<![\w$-])(?:for|while|until|select)(?![\w-])/g, /(?<![\w$-])done(?![\w-])/g], [/(?<![\w$-])case(?![\w-])/g, /(?<![\w$-])esac(?![\w-])/g]], ['fi', 'done', 'esac']);
    },
    ruby(code, lines, sc) {
      const out = []; let bal = 0, first = 0;
      sc.clean.split('\n').forEach((t, i) => {
        const s = t.trim(); let o = 0;
        if (/^(def|class|module|if|unless|while|until|case|begin|for)\b/.test(s)) o++;
        if (/\bdo(\s*\|[^|]*\|)?\s*$/.test(s) && !/^(while|until|for)\b/.test(s)) o++;
        bal += o - (s.match(/(?<![.:@\w$])end\b/g) || []).length;
        if (bal < 0 && !first) { first = i + 1; bal = 0; }
      });
      if (first) out.push(E(first, 1, "Unexpected 'end'"));
      if (bal > 0) out.push(E(code.split('\n').length, 1, "Missing 'end' (" + bal + ' block(s) not closed)'));
      return out;
    },
    sql(code, lines, sc) {
      const out = [], T = { FORM: 'FROM', SELCT: 'SELECT', SLECT: 'SELECT', WHER: 'WHERE', WEHRE: 'WHERE', UPDTE: 'UPDATE', INSRT: 'INSERT', VALEUS: 'VALUES' };
      const cl = sc.clean.split('\n');
      cl.forEach((s, i) => { (s.match(/\b[A-Za-z_]+\b/g) || []).forEach(w => { const u = w.toUpperCase(); if (T[u]) out.push(W(i + 1, s.indexOf(w) + 1, 'Did you mean ' + T[u] + '?')); }); });
      let k = cl.length - 1; while (k >= 0 && !cl[k].trim()) k--;
      if (k >= 0 && !/;\s*$/.test(cl[k])) out.push(W(k + 1, cl[k].length + 1, 'Statement is not terminated with a semicolon'));
      return out;
    }
  };

  SK.lint = function (code, id) {
    let out = []; const lines = code.split('\n'), cfg = CFG[id]; let sc = null;
    if (cfg) { sc = scan(code, cfg); out = out.concat(sc.issues); }
    if (EX[id]) { try { out = out.concat(EX[id](code, lines, sc) || []); } catch (e) { /* never let the linter crash the editor */ } }
    out.sort((a, b) => a.line - b.line || a.col - b.col);
    return out.filter((x, i) => !i || x.line !== out[i - 1].line || x.msg !== out[i - 1].msg).slice(0, 200);
  };
})();
