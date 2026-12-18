/* Built-in AI Code Assistant (bring-your-own key: Claude, Gemini or any OpenAI-compatible API) */
(function () {
  const SK = (window.SK = window.SK || {});
  const NB = window.Native || null;
  const A = () => SK.app;
  const $ = id => document.getElementById(id);
  const waiters = {};
  let nid = 1;
  const hist = [];       // {role, content(for API), shown}
  const blocks = [];     // code blocks of rendered replies
  let busy = false;

  SK.onHttp = (id, o) => { const f = waiters[id]; if (f) { delete waiters[id]; f(o); } };

  function post(url, headers, body) {
    if (NB && NB.http) return new Promise(res => { const id = nid++; waiters[id] = res; NB.http(id, url, JSON.stringify(headers), body); });
    return fetch(url, { method: 'POST', headers, body }).then(async r => ({ status: r.status, body: await r.text() })).catch(e => ({ status: 0, body: String(e) }));
  }

  const SYSTEM = 'You are the built-in coding assistant of "The Skeptic", a mobile IDE on Android. The user is on a phone: be concise. ' +
    'Always return complete, runnable code in fenced blocks tagged with the language. When fixing a bug, name the root cause in one or two sentences before the fix. ' +
    'When the user shares an active file, treat it as the file they are editing.';

  const DEFAULTS = { claude: 'claude-sonnet-5-5', gemini: 'gemini-3.5-flash-lite', openai: 'gpt-4o-mini' };

  async function call(messages) {
    const c = A().cfg, key = (c.apiKey || '').trim(), prov = c.provider, model = (c.model || '').trim() || DEFAULTS[prov];
    let r, text;
    if (prov === 'claude') {
      r = await post('https://api.anthropic.com/v1/messages', { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        JSON.stringify({ model, max_tokens: 2500, system: SYSTEM, messages: messages.map(m => ({ role: m.role, content: m.content })) }));
    } else if (prov === 'gemini') {
      r = await post('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(key), { 'content-type': 'application/json' },
        JSON.stringify({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: messages.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })) }));
    } else {
      const base = (c.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
      r = await post(base + '/chat/completions', { 'content-type': 'application/json', authorization: 'Bearer ' + key },
        JSON.stringify({ model, messages: [{ role: 'system', content: SYSTEM }].concat(messages.map(m => ({ role: m.role, content: m.content }))) }));
    }
    let j; try { j = JSON.parse(r.body); } catch (e) { j = null; }
    if (r.status < 200 || r.status >= 300 || !j) {
      const msg = (j && (j.error && (j.error.message || j.error) )) || r.body || 'Network error';
      throw new Error('HTTP ' + r.status + ': ' + String(msg).slice(0, 300));
    }
    if (prov === 'claude') text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n');
    else if (prov === 'gemini') text = ((((j.candidates || [])[0] || {}).content || {}).parts || []).map(p => p.text || '').join('');
    else text = (((j.choices || [])[0] || {}).message || {}).content || '';
    return text || '(empty response)';
  }

  function offline(prompt) {
    const a = A(), probs = a.issues();
    let t = '**Offline mode** - add an API key in Settings ⚙️ → AI to chat with a real model (Claude, Gemini or any OpenAI-compatible API).\n\n';
    if (probs.length) {
      t += 'The linter found ' + probs.length + ' problem(s) in `' + (a.activeName() || 'your file') + '`:\n';
      probs.slice(0, 8).forEach(p => { t += '- line ' + p.line + ': ' + p.msg + '\n'; });
      t += '\nTap a problem in the PROBLEMS tab to jump straight to it.';
    } else t += 'The linter reports no problems in the active file.';
    return t;
  }

  function render() {
    const box = $('aimsgs'); blocks.length = 0;
    const E = SK.escapeHtml;
    const fmt = s => {
      const parts = s.split(/```/);
      return parts.map((p, i) => {
        if (i % 2 === 0) return E(p).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>');
        const nl = p.indexOf('\n'); const lang = nl >= 0 ? p.slice(0, nl).trim() : ''; const code = (nl >= 0 ? p.slice(nl + 1) : p).replace(/\n$/, '');
        blocks.push(code); const k = blocks.length - 1;
        return '<div class="cb"><div class="cbh"><span>' + E(lang || 'code') + '</span><span class="spacer"></span><button data-a="ins" data-k="' + k + '">Insert</button><button data-a="rep" data-k="' + k + '">Replace file</button><button data-a="cp" data-k="' + k + '">Copy</button></div><pre>' + E(code) + '</pre></div>';
      }).join('');
    };
    box.innerHTML = hist.length ? hist.map(m => '<div class="msg ' + m.role + '">' + (m.role === 'user' ? E(m.shown) : fmt(m.content)) + '</div>').join('') +
      (busy ? '<div class="msg assistant dots">Thinking…</div>' : '') :
      '<div class="aiwelcome"><div style="font-size:34px">✦</div><b>Skeptic AI</b><p>Ask me to write, explain, debug or refactor code. I can see your active file and its linter problems.</p></div>';
    box.scrollTop = box.scrollHeight;
  }

  async function ask(text, withCtx) {
    if (busy || !text.trim()) return;
    const a = A(); let api = text;
    if (withCtx !== false && a.activeName()) {
      const code = a.activeText(), probs = a.issues();
      api = 'Active file: ' + a.activeName() + ' (' + a.activeLang() + ')\n```' + a.activeLang() + '\n' + code.slice(0, 14000) + '\n```\n' +
        (probs.length ? 'Linter problems:\n' + probs.slice(0, 10).map(p => '- line ' + p.line + ': ' + p.msg).join('\n') + '\n' : '') + '\nRequest: ' + text;
    }
    hist.push({ role: 'user', content: api, shown: text });
    busy = true; render();
    try {
      const reply = (a.cfg.apiKey || '').trim() ? await call(hist.slice(-12)) : offline(text);
      hist.push({ role: 'assistant', content: reply });
    } catch (e) { hist.push({ role: 'assistant', content: '⚠️ ' + e.message }); }
    busy = false;
    // keep API history light: older turns lose their embedded file context
    hist.slice(0, -2).forEach(m => { if (m.role === 'user') m.content = m.shown; });
    render();
  }

  SK.ai = {
    open(prompt) { $('aipanel').classList.add('open'); $('scrim').classList.add('on'); render(); if (prompt) ask(prompt); },
    close() { $('aipanel').classList.remove('open'); if (!$('sidebar').classList.contains('open')) $('scrim').classList.remove('on'); },
    isOpen: () => $('aipanel').classList.contains('open'),
    ask,
    init() {
      $('aiClose').onclick = () => SK.ai.close();
      $('aiClear').onclick = () => { hist.length = 0; render(); };
      const send = () => { const v = $('aiinput').value; $('aiinput').value = ''; ask(v); };
      $('aiSend').onclick = send;
      $('aiinput').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
      $('aichips').onclick = e => { const b = e.target.closest('button[data-q]'); if (b) ask(b.dataset.q); };
      $('aimsgs').onclick = e => {
        const b = e.target.closest('button[data-a]'); if (!b) return;
        const code = blocks[+b.dataset.k], a = A();
        if (b.dataset.a === 'cp') { a.copy(code); a.toast('Copied'); }
        else if (b.dataset.a === 'ins') { SK.ai.close(); a.insertAtCursor(code); }
        else if (b.dataset.a === 'rep') { SK.ai.close(); a.replaceAll(code); }
      };
      render();
    }
  };
})();
