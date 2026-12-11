/* AI Front Desk - embeddable chat + estimate-request widget.
   One-line embed (paste before </body> on the customer's site):
     <script src="https://YOUR-HOST/frontdesk.js" data-client="crown-plumbing"
             data-endpoint="https://script.google.com/macros/s/XXX/exec" defer></script>
   Talks only to data-endpoint (the Apps Script web app). Requests are JSON sent as text/plain,
   so the browser sends no CORS preflight. UI adapted from hq-ai-front-desk/ai-front-desk/public/widget.js (copied, not edited). */
(function () {
  'use strict';
  if (window.FrontDesk && window.FrontDesk.loaded) return; // embedded twice: keep the first
  // Some site builders inject scripts in ways that leave currentScript null: fall back to the tag itself.
  var script = document.currentScript ||
    (document.querySelector ? document.querySelector('script[data-client][data-endpoint]') : null);
  var CLIENT = script && script.getAttribute('data-client');
  var ENDPOINT = script && script.getAttribute('data-endpoint');
  var MAX_MSG = 1000, MAX_TURNS = 20;
  var MAX_HISTORY_CHARS = 15000; // server rejects request bodies over 20000 characters

  /** Last MAX_TURNS turns, each capped at MAX_MSG, oldest dropped until the JSON fits the server's size limit. */
  function trimHistory(list) {
    var out = list.slice(-MAX_TURNS).map(function (m) { return { role: m.role, content: String(m.content).slice(0, MAX_MSG) }; });
    while (out.length > 1 && JSON.stringify(out).length > MAX_HISTORY_CHARS) out.shift();
    return out;
  }
  window.FrontDesk = { loaded: true, version: '1.0.0' };
  if (!CLIENT || !ENDPOINT) { console.warn('[FrontDesk] add data-client and data-endpoint to the <script> tag'); return; }

  function sessionId() {
    var id = null;
    try { id = sessionStorage.getItem('fd_session'); } catch (e) {}
    if (!id) {
      var a = new Uint8Array(12);
      (window.crypto || window.msCrypto).getRandomValues(a);
      id = Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
      try { sessionStorage.setItem('fd_session', id); } catch (e) {}
    }
    return id;
  }
  var SESSION = sessionId();

  function post(payload) {
    payload.client = CLIENT; payload.session = SESSION;
    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      redirect: 'follow',
      credentials: 'omit'
    }).then(function (r) { return r.json(); });
  }

  var CSS = '.fd-root,.fd-root *{box-sizing:border-box}' +
    '.fd-launch{position:fixed;right:20px;bottom:20px;z-index:2147483000;background:var(--fd);color:#fff;border:0;border-radius:999px;padding:14px 20px;font:600 15px system-ui,Segoe UI,Arial,sans-serif;box-shadow:0 10px 30px rgba(15,31,46,.2);cursor:pointer;display:flex;align-items:center;gap:8px}' +
    '.fd-dot{width:9px;height:9px;border-radius:50%;background:#5ef2c6}' +
    '.fd-chat{position:fixed;right:20px;bottom:84px;z-index:2147483001;width:min(380px,calc(100vw - 24px));height:min(580px,calc(100vh - 110px));background:#fff;border-radius:18px;box-shadow:0 10px 30px rgba(15,31,46,.2);display:none;flex-direction:column;overflow:hidden;border:1px solid #dbe4ec;font:14.5px/1.45 system-ui,Segoe UI,Arial,sans-serif;color:#0f1f2e;text-align:left}' +
    '.fd-chat.fd-open{display:flex}.fd-head{background:var(--fd);color:#fff;padding:14px 16px;display:flex;justify-content:space-between;align-items:center}' +
    '.fd-head b{display:block}.fd-head small{color:rgba(255,255,255,.85)}.fd-x{background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;line-height:1}' +
    '.fd-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#f8fbfd}' +
    '.fd-m{max-width:85%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}.fd-bot{background:#fff;border:1px solid #dbe4ec;align-self:flex-start;border-bottom-left-radius:4px}' +
    '.fd-me{background:var(--fd);color:#fff;align-self:flex-end;border-bottom-right-radius:4px}' +
    '.fd-typing{align-self:flex-start;color:#44566a;font-size:13px;padding:4px 6px}.fd-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px 0;background:#f8fbfd}' +
    '.fd-chip{border:1px solid var(--fd);color:var(--fd);background:#fff;border-radius:999px;padding:5px 11px;font-size:13px;cursor:pointer}' +
    '.fd-cta{margin:8px 12px 0;background:#fff;color:var(--fd);border:2px solid var(--fd);border-radius:10px;padding:8px;font-weight:600;cursor:pointer}' +
    '.fd-send{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #dbe4ec;background:#fff;margin-top:8px}.fd-send input{flex:1;border:1px solid #dbe4ec;border-radius:999px;padding:10px 14px;font:inherit;min-width:0}' +
    '.fd-send input:focus,.fd-form input:focus,.fd-form textarea:focus{outline:2px solid var(--fd);outline-offset:1px}.fd-send button,.fd-form button[type=submit]{background:var(--fd);color:#fff;border:0;border-radius:999px;padding:0 16px;font-weight:600;cursor:pointer}' +
    '.fd-fine{font-size:11px;color:#44566a;text-align:center;padding:0 12px 8px;background:#fff}' +
    '.fd-form{display:none;flex:1;overflow-y:auto;padding:14px;background:#f8fbfd;flex-direction:column;gap:8px}.fd-form.fd-open{display:flex}' +
    '.fd-form label{font-size:13px;font-weight:600;display:flex;flex-direction:column;gap:3px}.fd-form input,.fd-form textarea{border:1px solid #dbe4ec;border-radius:8px;padding:8px 10px;font:inherit;font-weight:400}' +
    '.fd-form textarea{min-height:64px;resize:vertical}.fd-form .fd-row{display:flex;gap:8px;margin-top:4px}.fd-form button{padding:10px 16px!important}' +
    '.fd-back{background:transparent;border:1px solid #dbe4ec;border-radius:999px;cursor:pointer;color:#0f1f2e}' +
    '.fd-err{color:#b42318;font-size:13px;min-height:1em}.fd-priv{font-size:11.5px;color:#44566a}.fd-hp{position:absolute!important;left:-9999px!important;height:1px;width:1px;overflow:hidden}';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function mount(c) {
    var history = [], started = false, busy = false;
    var style = el('style'); style.textContent = CSS; document.head.appendChild(style);
    var root = el('div', 'fd-root'); root.style.setProperty('--fd', c.brandColor || '#0b6fa4');
    var shortName = c.name.replace(/\s+(Co\.|LLC|Inc\.?)$/i, '');

    var launch = el('button', 'fd-launch'); launch.type = 'button';
    launch.setAttribute('aria-expanded', 'false'); launch.appendChild(el('span', 'fd-dot')); launch.appendChild(document.createTextNode('Questions? Chat with us'));
    var chat = el('div', 'fd-chat'); chat.setAttribute('role', 'dialog'); chat.setAttribute('aria-label', c.name + ' assistant');
    var head = el('div', 'fd-head'), title = el('div');
    title.appendChild(el('b', null, shortName + ' assistant'));
    title.appendChild(el('small', null, (c.liveAI ? 'AI assistant' : 'Automated assistant') + ' · replies instantly'));
    var x = el('button', 'fd-x', '×'); x.type = 'button'; x.setAttribute('aria-label', 'Close chat');
    head.appendChild(title); head.appendChild(x);

    var msgs = el('div', 'fd-msgs'); msgs.setAttribute('aria-live', 'polite');
    var chips = el('div', 'fd-chips');
    var cta = el('button', 'fd-cta', 'Request a free estimate'); cta.type = 'button';
    var send = el('form', 'fd-send'), input = el('input');
    input.setAttribute('aria-label', 'Message'); input.placeholder = 'Type a question…'; input.autocomplete = 'off'; input.maxLength = MAX_MSG;
    var sendBtn = el('button', null, 'Send'); sendBtn.type = 'submit'; send.appendChild(input); send.appendChild(sendBtn);

    // Estimate request form
    var form = el('form', 'fd-form'); form.noValidate = true;
    form.appendChild(el('b', null, 'Free estimate request'));
    form.appendChild(el('div', 'fd-priv', c.ownerFirstName.charAt(0).toUpperCase() + c.ownerFirstName.slice(1) + ' will call you to confirm a time.'));
    function field(name, label, type, opts) {
      var l = el('label', null, label), f = el(type === 'textarea' ? 'textarea' : 'input');
      f.name = name; if (type !== 'textarea') f.type = type;
      for (var k in (opts || {})) f.setAttribute(k, opts[k]);
      l.appendChild(f); form.appendChild(l); return f;
    }
    var fName = field('name', 'Name', 'text', { maxlength: 80, autocomplete: 'name', required: '' });
    var fPhone = field('phone', 'Phone (with area code)', 'tel', { maxlength: 30, autocomplete: 'tel', required: '' });
    var fEmail = field('email', 'Email (optional)', 'email', { maxlength: 120, autocomplete: 'email' });
    var fCity = field('city', 'City', 'text', { maxlength: 60, autocomplete: 'address-level2', required: '' });
    var dl = el('datalist'); dl.id = 'fd-cities-' + c.id;
    c.area.forEach(function (a) { var o = el('option'); o.value = a; dl.appendChild(o); });
    form.appendChild(dl); fCity.setAttribute('list', dl.id);
    var fNeed = field('need', 'What do you need help with?', 'textarea', { maxlength: 300, required: '' });
    var fWhen = field('preferred_time', 'Best time for a call or visit (optional)', 'text', { maxlength: 80 });
    var hpWrap = el('div', 'fd-hp'); hpWrap.setAttribute('aria-hidden', 'true');
    var fHp = el('input'); fHp.name = 'website'; fHp.tabIndex = -1; fHp.autocomplete = 'off'; hpWrap.appendChild(fHp); form.appendChild(hpWrap);
    var err = el('div', 'fd-err'); err.setAttribute('role', 'alert'); form.appendChild(err);
    form.appendChild(el('div', 'fd-priv', "Please don't send passwords, card or bank numbers. We only use these details to call you back about this request."));
    var row = el('div', 'fd-row'), back = el('button', 'fd-back', 'Back to chat'), submit = el('button', null, 'Send request');
    back.type = 'button'; submit.type = 'submit'; row.appendChild(back); row.appendChild(submit); form.appendChild(row);

    var fine = el('div', 'fd-fine', (c.liveAI ? "I'm an AI assistant. " : "I'm an automated assistant. ") +
      c.ownerFirstName.charAt(0).toUpperCase() + c.ownerFirstName.slice(1) + ' confirms all prices and times.');
    [head, msgs, form, chips, cta, send, fine].forEach(function (n) { chat.appendChild(n); });
    root.appendChild(launch); root.appendChild(chat); document.body.appendChild(root);

    function add(text, who) { var m = el('div', 'fd-m ' + who, text); msgs.appendChild(m); msgs.scrollTop = msgs.scrollHeight; }
    function setChips(list) {
      chips.innerHTML = '';
      (list || []).forEach(function (t) {
        var b = el('button', 'fd-chip', t); b.type = 'button';
        b.onclick = function () { ask(t); }; chips.appendChild(b);
      });
    }
    function botSay(text, list) { add(text, 'fd-bot'); history.push({ role: 'assistant', content: text }); setChips(list); }
    function callUs() { return 'Sorry, I had trouble answering. You can call us at ' + (c.phoneDisplay || 'our main number') + '.'; }

    function showForm(on) {
      form.classList.toggle('fd-open', on);
      [msgs, chips, cta, send].forEach(function (n) { n.style.display = on ? 'none' : ''; });
      if (on) { err.textContent = ''; setTimeout(function () { fName.focus(); }, 30); } else { setTimeout(function () { input.focus(); }, 30); }
    }

    function ask(text) {
      text = String(text || '').trim(); if (!text || busy) return;
      if (text.length > MAX_MSG) text = text.slice(0, MAX_MSG);
      add(text, 'fd-me'); history.push({ role: 'user', content: text });
      busy = true; var t = el('div', 'fd-typing', 'typing…'); msgs.appendChild(t); setChips([]);
      post({ action: 'chat', messages: trimHistory(history) })
        .then(function (r) {
          t.remove(); busy = false;
          if (!r || !r.reply) { add(r && /too long/.test(r.error || '') ? 'That message is too long. Could you shorten it?' : callUs(), 'fd-bot'); return; }
          botSay(r.reply, r.chips);
          if (r.form) setTimeout(function () { showForm(true); }, 700);
        })
        .catch(function () { t.remove(); busy = false; add(callUs(), 'fd-bot'); });
    }

    function localCheck() {
      if (fName.value.trim().length < 2) return [fName, 'Please enter your name.'];
      var d = fPhone.value.replace(/\D/g, '');
      if (d.length < 10 || d.length > 11 || (d.length === 11 && d[0] !== '1')) return [fPhone, 'Please enter a 10-digit phone number with area code.'];
      if (fEmail.value.trim() && !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(fEmail.value.trim())) return [fEmail, "That email address doesn't look right."];
      if (!fCity.value.trim()) return [fCity, 'Please enter the city the job is in.'];
      if (fNeed.value.trim().length < 3) return [fNeed, 'Please tell us what you need help with.'];
      return null;
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault(); if (busy) return;
      var bad = localCheck(); if (bad) { err.textContent = bad[1]; bad[0].focus(); return; }
      busy = true; submit.disabled = true; err.textContent = ''; submit.textContent = 'Sending…';
      post({ action: 'lead', website: fHp.value, lead: {
        name: fName.value, phone: fPhone.value, email: fEmail.value, city: fCity.value,
        need: fNeed.value, preferred_time: fWhen.value, notes: ''
      } }).then(function (r) {
        busy = false; submit.disabled = false; submit.textContent = 'Send request';
        if (!r || !r.ok) {
          err.textContent = (r && r.error ? r.error.charAt(0).toUpperCase() + r.error.slice(1) + '.' : '') ||
            ('Something went wrong. Please call ' + (c.phoneDisplay || 'us') + '.');
          return;
        }
        form.reset(); showForm(false);
        botSay(r.reply || "Thanks! We'll call you soon.", []);
      }).catch(function () {
        busy = false; submit.disabled = false; submit.textContent = 'Send request';
        err.textContent = 'Something went wrong. Please call ' + (c.phoneDisplay || 'us') + '.';
      });
    });

    function open() {
      chat.classList.add('fd-open'); launch.setAttribute('aria-expanded', 'true');
      if (!started) { started = true; botSay(c.greeting, ['Book a free estimate', 'Prices', 'Do you serve my city?', 'Hours']); }
      setTimeout(function () { input.focus(); }, 50);
    }
    function close() { chat.classList.remove('fd-open'); launch.setAttribute('aria-expanded', 'false'); launch.focus(); }
    send.addEventListener('submit', function (e) { e.preventDefault(); var v = input.value; input.value = ''; ask(v); });
    cta.addEventListener('click', function () { showForm(true); });
    back.addEventListener('click', function () { showForm(false); });
    launch.addEventListener('click', function () { chat.classList.contains('fd-open') ? close() : open(); });
    x.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && chat.classList.contains('fd-open')) close(); });
    window.FrontDesk.open = open; window.FrontDesk.close = close; window.FrontDesk.ask = ask; window.FrontDesk.showForm = showForm;
  }

  function start() {
    post({ action: 'config' })
      .then(function (r) {
        if (!r || !r.ok || !r.config) { console.warn('[FrontDesk] not available for "' + CLIENT + '": ' + (r && r.error)); return; }
        mount(r.config);
        window.FrontDesk.ready = true;
      })
      .catch(function (e) { console.warn('[FrontDesk] could not reach the assistant', e); });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
