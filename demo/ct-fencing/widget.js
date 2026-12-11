/* AI Front Desk chat widget.
   Embed:  <script src="/widget.js" data-client="clearwater" data-api="/api/chat"></script>
   Without data-api (or if the live server says AI is off) it runs in demo mode: scripted sample answers,
   clearly labeled, with the same booking rules as the live assistant. */
(function (root) {
  'use strict';

  /* ---------- Demo brain (no network). Mirrors the live rules: only config facts, hand off unknowns. ---------- */
  function createBrain(c) {
    var flow = null, lead = {};
    var areaRe = function (city) { return new RegExp('\\b' + city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i'); };
    var cityIn = function (t) { for (var i = 0; i < c.area.length; i++) if (areaRe(c.area[i]).test(t)) return c.area[i]; return null; };
    var chipsDefault = ['Book a free estimate', 'Prices', 'Do you serve my city?', 'Hours'];
    var out = function (text, chips, extra) { var r = { text: text, chips: chips === undefined ? (flow ? [] : chipsDefault) : chips }; if (extra) for (var k in extra) r[k] = extra[k]; return r; };
    var STOP = { what: 1, does: 1, your: 1, have: 1, with: 1, that: 1, this: 1, they: 1, there: 1, about: 1, would: 1, could: 1, should: 1, much: 1, many: 1, from: 1, will: 1 };
    var words = function (s) { return (s.toLowerCase().match(/[a-z]{4,}/g) || []).filter(function (w) { return !STOP[w]; }); };
    // Two words match if they share their first 5 letters (insured/insurance), or are equal when shorter.
    var same = function (x, y) { return x.length >= 5 && y.length >= 5 ? x.slice(0, 5) === y.slice(0, 5) : x === y; };
    var overlap = function (a, b) { var wb = words(b); return words(a).some(function (w) { return wb.some(function (v) { return same(w, v); }); }); };

    function startBooking() { flow = 'name'; lead = {}; return out("Great! I just need a few details. What's your first and last name?", []); }

    function booking(v) {
      v = String(v).trim();
      if (flow === 'name') {
        if (v.length < 2) return out('Could you type your name?', []);
        lead.name = v.slice(0, 80); flow = 'phone';
        return out('Thanks, ' + lead.name.split(/\s+/)[0] + "! What's the best phone number for " + c.ownerFirstName + ' to reach you?', []);
      }
      if (flow === 'phone') {
        var d = v.replace(/\D/g, '');
        if (d.length < 10 || d.length > 11) return out("That doesn't look like a full phone number. Could you include the area code?", []);
        lead.phone = v.slice(0, 30); flow = 'city';
        return out('Which city is the job in?', c.area.slice(0, 4));
      }
      if (flow === 'city') {
        var hit = cityIn(v); lead.city = hit || v.slice(0, 60); lead.outside = !hit; flow = 'need';
        return out((hit ? '' : 'Thanks. ' + lead.city + " may be outside our usual area, but I'll let " + c.ownerFirstName + ' decide. ') + 'What do you need help with?',
          c.services.map(function (s) { return s.name; }));
      }
      if (flow === 'need') { lead.need = v.slice(0, 300); flow = 'when'; return out('When works best for a free estimate visit?', ['This week', 'Next week', 'Weekend', 'Not sure yet']); }
      if (flow === 'when') {
        lead.preferred_time = v.slice(0, 80); flow = null;
        var done = lead; lead = {};
        return out("You're all set, " + done.name.split(/\s+/)[0] + '! I sent your request to ' + c.ownerFirstName + ', who will call ' + done.phone +
          ' to confirm a time. Anything else?', undefined, { lead: done });
      }
    }

    function reply(text) {
      if (flow) return booking(text);
      var t = String(text).toLowerCase();
      if (/^yes\b.*(book|look|contact|estimate)/.test(t) || /(book|estimate|quote|schedule|appointment|come out)/.test(t)) return startBooking();
      if (/(price|cost|how much|charge|rate)/.test(t)) {
        return out(c.services.map(function (s) { return '• ' + s.name + ': ' + s.price; }).join('\n') + '\n\n' + c.ownerFirstName + ' confirms every price before any work. Want a free estimate?', ['Book a free estimate', 'Do you serve my city?']);
      }
      var city = cityIn(text);
      if (city) return out('Yes, we serve ' + city + '! Want me to set up a free estimate?', ['Book a free estimate', 'Prices']);
      if (/(serve|area|city|near|location|come to)/.test(t)) return out('We serve ' + c.area.join(', ') + '. Which city are you in?');
      if (/(hour|open|when are you|weekend|sunday|saturday)/.test(t)) return out(c.hours);
      for (var i = 0; i < (c.askOwner || []).length; i++) {
        if (overlap(text, c.askOwner[i])) return out("That's a great question for " + c.ownerFirstName + " directly. Want me to have them contact you?", ['Yes, have them contact me', 'Prices']);
      }
      for (var j = 0; j < c.services.length; j++) {
        var s = c.services[j];
        if (overlap(text, s.name + ' ' + s.desc)) return out(s.name + ': ' + s.desc + ' ' + s.price + '. Want a free estimate?', ['Book a free estimate', 'Prices']);
      }
      for (var k = 0; k < (c.facts || []).length; k++) if (overlap(text, c.facts[k])) return out(c.facts[k]);
      if (/\b(hi|hello|hey)\b/.test(t)) return out('Hi there! What can I help with?');
      if (/(thank|thanks)/.test(t)) return out('Happy to help! Anything else?');
      if (/(not right now|no thanks|nope)/.test(t)) return out("No problem. I'm here any time if you have questions.");
      return out("I don't want to guess on that one. I can pass your question to " + c.ownerFirstName + ', the owner, who will get back to you. Want to leave your name and number?',
        ['Yes, have them contact me', 'Prices', 'Hours']);
    }

    return { reply: reply, greeting: function () { return out("Hi! I'm the " + c.name + ' assistant (an AI). I can answer questions or set up a free estimate. What can I help with?'); } };
  }

  /* ---------- Chat UI ---------- */
  var CSS = '.fd-launch{position:fixed;right:20px;bottom:20px;z-index:2147483000;background:var(--fd);color:#fff;border:0;border-radius:999px;padding:14px 20px;font:600 15px system-ui,Segoe UI,Arial,sans-serif;box-shadow:0 10px 30px rgba(15,31,46,.2);cursor:pointer;display:flex;align-items:center;gap:8px}' +
    '.fd-dot{width:9px;height:9px;border-radius:50%;background:#5ef2c6}' +
    '.fd-chat{position:fixed;right:20px;bottom:84px;z-index:2147483001;width:min(380px,calc(100vw - 24px));height:min(560px,calc(100vh - 110px));background:#fff;border-radius:18px;box-shadow:0 10px 30px rgba(15,31,46,.2);display:none;flex-direction:column;overflow:hidden;border:1px solid #dbe4ec;font:14.5px/1.45 system-ui,Segoe UI,Arial,sans-serif;color:#0f1f2e}' +
    '.fd-chat.fd-open{display:flex}.fd-head{background:var(--fd);color:#fff;padding:14px 16px;display:flex;justify-content:space-between;align-items:center}' +
    '.fd-head b{display:block}.fd-head small{color:rgba(255,255,255,.8)}.fd-x{background:transparent;border:0;color:#fff;font-size:22px;cursor:pointer;line-height:1}' +
    '.fd-msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:8px;background:#f8fbfd}' +
    '.fd-m{max-width:85%;padding:9px 12px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}.fd-bot{background:#fff;border:1px solid #dbe4ec;align-self:flex-start;border-bottom-left-radius:4px}' +
    '.fd-me{background:var(--fd);color:#fff;align-self:flex-end;border-bottom-right-radius:4px}.fd-note{align-self:center;color:#44566a;font-size:12px;text-align:center}' +
    '.fd-typing{align-self:flex-start;color:#44566a;font-size:13px;padding:4px 6px}.fd-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px 0;background:#f8fbfd}' +
    '.fd-chip{border:1px solid var(--fd);color:var(--fd);background:#fff;border-radius:999px;padding:5px 11px;font-size:13px;cursor:pointer}' +
    '.fd-send{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #dbe4ec;background:#fff}.fd-send input{flex:1;border:1px solid #dbe4ec;border-radius:999px;padding:10px 14px;font:inherit}' +
    '.fd-send input:focus{outline:2px solid var(--fd);outline-offset:1px}.fd-send button{background:var(--fd);color:#fff;border:0;border-radius:999px;padding:0 16px;font-weight:600;cursor:pointer}' +
    '.fd-fine{font-size:11px;color:#44566a;text-align:center;padding:0 12px 8px;background:#fff}';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function mount(opts) {
    var c = opts.config, api = opts.api || null, onLead = opts.onLead || function () {};
    var brain = createBrain(c), history = [], started = false, demo = !api, busy = false;
    var style = el('style'); style.textContent = CSS; document.head.appendChild(style);
    var color = c.brandColor || '#0b6fa4';

    var launch = el('button', 'fd-launch'); launch.style.setProperty('--fd', color);
    launch.setAttribute('aria-expanded', 'false'); launch.appendChild(el('span', 'fd-dot')); launch.appendChild(document.createTextNode('Questions? Chat with us'));
    var chat = el('div', 'fd-chat'); chat.style.setProperty('--fd', color);
    chat.setAttribute('role', 'dialog'); chat.setAttribute('aria-label', c.name + ' assistant');
    var head = el('div', 'fd-head'), title = el('div');
    title.appendChild(el('b', null, c.name.replace(/\s+(Co\.|LLC|Inc\.?)$/i, '') + ' assistant')); title.appendChild(el('small', null, 'AI assistant · replies instantly'));
    var x = el('button', 'fd-x', '×'); x.setAttribute('aria-label', 'Close chat');
    head.appendChild(title); head.appendChild(x);
    var msgs = el('div', 'fd-msgs'); msgs.setAttribute('aria-live', 'polite');
    var chips = el('div', 'fd-chips');
    var form = el('form', 'fd-send'), input = el('input'); input.setAttribute('aria-label', 'Message'); input.placeholder = 'Type a question…'; input.autocomplete = 'off'; input.maxLength = 1000;
    var sendBtn = el('button', null, 'Send'); sendBtn.type = 'submit'; form.appendChild(input); form.appendChild(sendBtn);
    var fine = el('div', 'fd-fine', "I'm an AI assistant. " + c.ownerFirstName + ' confirms all prices and times.');
    [head, msgs, chips, form, fine].forEach(function (n) { chat.appendChild(n); });
    document.body.appendChild(launch); document.body.appendChild(chat);

    function add(text, who) { var m = el('div', 'fd-m ' + who, text); msgs.appendChild(m); msgs.scrollTop = msgs.scrollHeight; }
    function note(text) { var n = el('div', 'fd-note', text); msgs.appendChild(n); }
    function setChips(list) {
      chips.innerHTML = '';
      (list || []).forEach(function (t) { var b = el('button', 'fd-chip', t); b.type = 'button'; b.onclick = function () { send(t); }; chips.appendChild(b); });
    }
    function botSay(r) {
      add(r.text, 'fd-bot'); history.push({ role: 'assistant', content: r.text }); setChips(r.chips);
      if (r.lead) onLead(r.lead);
    }
    function demoReply(text, delay) {
      var t = el('div', 'fd-typing', 'typing…'); msgs.appendChild(t); setChips([]);
      var r = brain.reply(text);
      var ms = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : (delay != null ? delay : Math.min(900, 300 + r.text.length * 6));
      setTimeout(function () { t.remove(); botSay(r); }, ms);
    }
    function liveReply() {
      busy = true; var t = el('div', 'fd-typing', 'typing…'); msgs.appendChild(t); setChips([]);
      fetch(api, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client: c.id, messages: history.slice(-30) }) })
        .then(function (res) { return res.json().then(function (j) { return { status: res.status, body: j }; }); })
        .then(function (r) {
          t.remove(); busy = false;
          if (r.status === 503 && r.body && r.body.demo) {   // live AI switched off: fall back to labeled demo mode
            demo = true; note('Demo mode: sample answers.'); demoReply(history[history.length - 1].content, 0); return;
          }
          if (r.status !== 200 || !r.body || !r.body.reply) throw new Error('bad reply');
          botSay({ text: r.body.reply, chips: r.body.lead ? [] : undefined, lead: r.body.lead });
        })
        .catch(function () {
          t.remove(); busy = false;
          add('Sorry, I had trouble answering. You can call us at ' + (c.phoneDisplay || 'our main number') + '.', 'fd-bot');
        });
    }
    function send(text) {
      text = String(text || '').trim(); if (!text || busy) return;
      add(text, 'fd-me'); history.push({ role: 'user', content: text.slice(0, 1000) });
      if (demo) demoReply(text); else liveReply();
    }
    function open() {
      chat.classList.add('fd-open'); launch.setAttribute('aria-expanded', 'true');
      if (!started) {
        started = true;
        if (demo) note('Demo mode: sample answers.');
        var g = brain.greeting(); add(g.text, 'fd-bot'); history.push({ role: 'assistant', content: g.text }); setChips(g.chips);
      }
      setTimeout(function () { input.focus(); }, 50);
    }
    function close() { chat.classList.remove('fd-open'); launch.setAttribute('aria-expanded', 'false'); launch.focus(); }
    form.addEventListener('submit', function (e) { e.preventDefault(); var v = input.value; input.value = ''; send(v); });
    launch.addEventListener('click', function () { chat.classList.contains('fd-open') ? close() : open(); });
    x.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && chat.classList.contains('fd-open')) close(); });
    return { open: open, close: close, send: send };
  }

  root.FrontDesk = { createBrain: createBrain, mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
