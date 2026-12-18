/* Regex-driven syntax highlighter: one combined sticky-free regex per language */
(function () {
  const SK = (window.SK = window.SK || {});
  const END = '(?![\\s\\S])';
  const CONTROL = new Set('if else elif for foreach while do switch case break continue return try catch except finally throw throws raise yield await async import from export default goto match when guard defer then fi done esac in'.split(' '));
  const esc = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
  const ci = s => s.replace(/[a-z]/gi, c => '[' + c.toLowerCase() + c.toUpperCase() + ']');
  const h = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const qs = c => c + '(?:[^' + c + '\\\\\\n]|\\\\.)*(?:' + c + '|$)';
  const NUM = '\\b(?:0[xX][\\da-fA-F_]+|0[bB][01_]+|\\d[\\d_]*\\.?\\d*(?:[eE][+-]?\\d+)?[fFlLuUn]*)\\b';

  function build(L) {
    if (L._b) return L._b;
    const P = [];
    if (L.rules) {
      P.push(...L.rules);
    } else {
      P.push(...(L.extra || []));
      (L.tq || []).forEach(t => P.push(['str', esc(t) + '[\\s\\S]*?(?:' + esc(t) + '|' + END + ')']));
      if (L.bt) P.push(['str', '`(?:[^`\\\\]|\\\\[\\s\\S])*(?:`|' + END + ')']);
      if (L.bc) P.push(['cmt', '\\/\\*[\\s\\S]*?(?:\\*\\/|' + END + ')']);
      (L.lc || []).forEach(t => P.push(['cmt', esc(t) + '[^\\n]*']));
      (L.sq || []).forEach(c => P.push(['str', qs(c)]));
      if (L.chr) P.push(['str', "'(?:\\\\.|[^'\\\\\\n])'"]);
      P.push(['num', NUM]);
      const word = x => (L.ci ? ci(x) : esc(x));
      const list = (cls, arr) => arr && arr.length && P.push([cls, '\\b(?:' + arr.map(word).join('|') + ')\\b']);
      list('kw', L.kw);
      list('type', L.types);
      list('bi', L.bi);
      if (!L.noType) P.push(['type', '\\b[A-Z][A-Za-z0-9_]*\\b']);
      P.push(['fn', '\\b[A-Za-z_]\\w*(?=\\s*\\()']);
    }
    L._b = { re: new RegExp(P.map(p => '(' + p[1] + ')').join('|'), 'gm'), cls: P.map(p => p[0]) };
    return L._b;
  }

  SK.highlight = function (code, id) {
    const L = SK.LANGS[id];
    if (!L) return h(code);
    const { re, cls } = build(L);
    re.lastIndex = 0;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      if (m[0] === '') { re.lastIndex++; continue; }
      let g = 1;
      while (g < m.length && m[g] === undefined) g++;
      let c = cls[g - 1];
      if (c === 'kw' && CONTROL.has(m[0].toLowerCase())) c = 'ctl';
      out += h(code.slice(last, m.index)) + '<span class="t-' + c + '">' + h(m[0]) + '</span>';
      last = re.lastIndex;
    }
    return out + h(code.slice(last));
  };
  SK.escapeHtml = h;
})();
