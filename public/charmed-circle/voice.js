/* Charmed Circle voice layer.
 *
 * One file, two roles:
 *  - Host: loaded by /charmed-circle/index.html. Runs the one speech recognizer for the page, so the
 *    mic is asked for once and stays on while you switch fights. Sends what it hears into the fight frame.
 *  - Fight: loaded by each fight. The fight registers its spoken commands with CCVoice.commands([...]).
 *    Inside the Charmed Circle it listens to the host; opened on its own page it runs its own recognizer
 *    and shows a small mic button in the corner.
 *
 * A command: { say: ['blink', 'teleport'], label: 'Blink', and one of:
 *   key: 'Space'            press that key (KeyboardEvent.code) for ~90 ms
 *   key: 'KeyX', hold: 900  hold it that long (charged attacks)
 *   down: 'ShiftLeft' / up: 'ShiftLeft'   press or release and leave it (grip ... let go)
 *   click: true / mouse: 'down' | 'up'    mouse at the last cursor position
 *   run: text => {}         call game code; return false to say "not now"
 *   final: true             only on the finished phrase, not mid-sentence (for restart and the like)
 *   A phrase that starts with = matches only the whole utterance, e.g. '=1' for a bare "one".
 * }
 * Options: { freeText: text => bool, phrases: [...], hint: '...' } freeText gets any finished phrase that matched no command;
 * hint is shown first when the player says "voice help".
 *
 * Speech: the browser's Web Speech API, on-device (processLocally) where the browser has it, otherwise the
 * browser's own cloud recognizer. No speech API at all: no mic button, keys work as always.
 * Talk: voice is on by default (the browser asks for the mic once); the Voice button turns it off, and that is remembered.
 * With voice off, hold ` (the key left of 1) to talk.
 */
(function (root) {
  'use strict';

  // ---------- matching (pure, also used by the tests)
  const NUMBERS = { one: '1', won: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9' };
  function norm(s) {
    let t = String(s || '').toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9ūō ]+/g, ' ').replace(/\s+/g, ' ').trim();
    t = t.replace(/\b(one|won|two|three|four|five|six|seven|eight|nine)\b/g, w => NUMBERS[w]);
    return ' ' + t + ' ';
  }
  // Every non-overlapping command phrase in the text, in the order spoken. Longer phrases win at the same spot.
  function match(text, cmds) {
    const t = norm(text), found = [];
    cmds.forEach((c, ci) => (c.say || []).forEach(p => {
      // A phrase starting with = only counts when it is the whole utterance ("=1" for a bare "one").
      const whole = String(p).startsWith('='), n = norm(whole ? String(p).slice(1) : p);
      if (n.trim() === '' || whole && n !== t) return;
      for (let i = t.indexOf(n); i >= 0; i = t.indexOf(n, i + 1)) found.push({ ci, start: i, end: i + n.length - 1 });
    }));
    found.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    const out = []; let edge = -1;
    for (const f of found) if (f.start >= edge) { out.push(f.ci); edge = f.end; }
    return out;
  }

  const api = { match, norm };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window === 'undefined') return;

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const PTT = 'Backquote';
  const inFrame = (() => { try { return window.parent !== window; } catch (e) { return true; } })();
  const MSG = 'cc-voice';

  // ---------- recognizer (host, or a fight on its own page)
  function Engine(onText, onState) {
    let rec = null, want = false, ptt = false, sess = 0, phrases = [], local = null, live = false;
    // active: the open fight uses this recognizer. waiting: the browser wants a click or key press before the mic starts.
    let active = true, gestured = false, waiting = false;
    const state = (s, note) => onState(s, note);

    async function pickLocal() {
      if (local !== null) return local;
      local = false;
      try {
        if (SR && typeof SR.available === 'function') {
          const a = await SR.available({ langs: ['en-US'], processLocally: true });
          if (a === 'available') local = true;
          else if (a === 'downloadable' && typeof SR.install === 'function') {
            // One-time language pack. Use the browser's cloud recognizer until it lands.
            SR.install({ langs: ['en-US'], processLocally: true }).then(ok => { if (ok) local = null; }).catch(() => {});
          }
        }
      } catch (e) {}
      return local;
    }
    function applyPhrases(r) {
      if (!phrases.length || !('phrases' in r) || typeof window.SpeechRecognitionPhrase !== 'function') return;
      try { r.phrases = phrases.slice(0, 200).map(p => new window.SpeechRecognitionPhrase(p, 6)); } catch (e) {}
    }
    async function start() {
      if (!SR || live || !active || waiting) return;
      live = true;
      const r = new SR();
      r.lang = 'en-US'; r.continuous = true; r.interimResults = true; r.maxAlternatives = 1;
      if (await pickLocal()) { try { r.processLocally = true; } catch (e) {} }
      if (!active || !(want || ptt)) { live = false; return; }
      if (r.processLocally) applyPhrases(r);
      const id = ++sess;
      r.onresult = ev => {
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const res = ev.results[i];
          onText({ id: id + ':' + i, text: res[0].transcript, final: res.isFinal, conf: res[0].confidence });
        }
      };
      r.onerror = ev => {
        const c = ev.error;
        if ((c === 'not-allowed' || c === 'service-not-allowed' && !r.processLocally) && !gestured) { waiting = true; state('waiting', 'Click the fight or press any key to start listening.'); }
        else if (c === 'not-allowed' || c === 'service-not-allowed' && !r.processLocally) { want = false; ptt = false; state('denied', 'Voice is off: the microphone was not allowed. Allow it in the address bar to use voice. Keys still work.'); }
        else if (c === 'service-not-allowed' && r.processLocally) { local = false; }
        else if (c === 'phrases-not-supported') { phrases = []; }
        else if (c === 'network') state('error', 'Voice needs a connection in this browser right now.');
        else if (c === 'audio-capture') { want = false; state('error', 'No microphone found.'); }
      };
      r.onend = () => { live = false; rec = null; if ((want || ptt) && active && !waiting) setTimeout(start, 120); else if (!waiting) state('idle'); };
      try { r.start(); rec = r; state('listening', r.processLocally ? 'on this device' : 'browser speech service'); }
      catch (e) { live = false; }
    }
    function stop() { if (rec) try { rec.stop(); } catch (e) {} }
    return {
      supported: !!SR,
      get on() { return want; },
      get waiting() { return waiting; },
      toggle() { this.setOn(!want); return want; },
      setOn(v) { want = !!v; if (want) start(); else if (!ptt) stop(); },
      setActive(a) { active = !!a; if (!active) stop(); else if (want) start(); },
      // A click or key press: lets a browser that held the mic back start it now.
      gesture() { gestured = true; if (waiting) { waiting = false; if (want || ptt) start(); } },
      talk(down) { if (want) return; ptt = down; if (down) start(); else stop(); },
      setPhrases(p) { phrases = Array.from(new Set((p || []).map(x => String(x).toLowerCase()))); },
    };
  }

  // Voice is on by default; turning it off with the Voice button is remembered.
  const PREF = 'charmedCircleVoice';
  const prefOn = () => { try { return localStorage.getItem(PREF) !== 'off'; } catch (e) { return true; } };
  const savePref = on => { try { localStorage.setItem(PREF, on ? 'on' : 'off'); } catch (e) {} };

  // ---------- small UI: a mic button and a caption line
  const CSS = `.ccv{display:flex;align-items:center;gap:10px;font:14px/1.3 Rubik,system-ui,sans-serif;color:#efeaf8}
.ccv button{display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:6px 12px;border-radius:999px;border:1px solid rgba(230,220,255,.25);background:#16121f;color:inherit;font:inherit;cursor:pointer}
.ccv button[aria-pressed=true]{background:#f2c15b;color:#1a1424;border-color:#f2c15b}
.ccv button[disabled]{opacity:.45;cursor:default}
.ccv svg{width:16px;height:16px}
.ccv .cap{color:#a79fbd;max-width:46ch;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ccv .cap b{color:#efeaf8;font-weight:500}
.ccv.float{position:fixed;right:12px;bottom:12px;z-index:2147483000;background:rgba(12,10,20,.82);padding:6px 8px;border-radius:999px;backdrop-filter:blur(6px)}
.ccv.float .cap:empty{display:none}`;
  const MIC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zm-6 9h2a4 4 0 0 0 8 0h2a6 6 0 0 1-5 5.9V21h-2v-3.1A6 6 0 0 1 6 12z" fill="currentColor"/></svg>';
  function ui(mount, floating) {
    if (!document.getElementById('ccv-css')) { const s = document.createElement('style'); s.id = 'ccv-css'; s.textContent = CSS; document.head.appendChild(s); }
    const el = document.createElement('div'); el.className = 'ccv' + (floating ? ' float' : '');
    el.innerHTML = `<button type="button" aria-pressed="false" title="Turn voice on or off. With it off, hold \` to talk">${MIC}<span>Voice on</span></button><span class="cap" aria-live="polite"></span>`;
    (mount || document.body).appendChild(el);
    const btn = el.querySelector('button'), cap = el.querySelector('.cap');
    // Keep focus in the fight when the button is clicked: many fights pause when they lose focus.
    btn.addEventListener('mousedown', e => e.preventDefault());
    btn.addEventListener('pointerdown', e => e.preventDefault());
    return {
      btn,
      caption(html) { cap.innerHTML = html; },
      pressed(on) { btn.setAttribute('aria-pressed', on ? 'true' : 'false'); btn.querySelector('span').textContent = on ? 'Voice on' : 'Voice off'; },
      enable(on, why) { btn.disabled = !on; btn.title = on ? 'Turn voice on or off. With it off, hold ` to talk' : why || ''; },
    };
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function isTyping(t) { return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)); }

  // ---------- host: the Charmed Circle page
  function host(opts) {
    const frame = document.getElementById(opts.frame || 'arena');
    const mount = document.getElementById(opts.mount || 'cc-voice');
    if (!frame || !mount) return;
    const view = ui(mount, false);
    const listEl = opts.list && document.getElementById(opts.list);
    let ready = false;
    // The paragraph under the frame: every voice command for the open fight.
    const words = a => a.map(w => `“${esc(w)}”`).join(', ');
    const render = html => { if (listEl) listEl.innerHTML = html; };
    const renderCmds = (cmds, hint) => render('<b>Voice commands.</b> ' + (hint ? esc(hint) + ' ' : '') +
      cmds.map(c => `<span class="vc"><b>${esc(c.label || c.say[0])}</b>: ${words(c.say)}</span>`).join(' · ') +
      ' · <span class="vc">Say “voice help” to see them in the fight.</span> Voice is on, so just speak once the browser has the mic. Click Voice to turn it off; with it off, hold <kbd>`</kbd> to talk.');
    const renderStatic = () => {
      const v = opts.staticVoice && opts.staticVoice();
      if (v) render('<b>Voice commands.</b> ' + v);
      else render('<b>Voice commands.</b> This fight has no voice commands yet.');
    };
    if (!SR) {
      view.enable(false, 'This browser has no speech recognition. Keys still work.'); view.caption('Voice needs Chrome, Edge or Safari.');
      addEventListener('message', ev => { const d = ev.data || {}; if (ev.origin === location.origin && ev.source === frame.contentWindow && d.type === MSG + '-hello' && Array.isArray(d.commands)) renderCmds(d.commands, d.hint); });
      new MutationObserver(() => renderStatic()).observe(frame, { attributes: true, attributeFilter: ['src'] }); renderStatic();
      try { frame.contentWindow.postMessage({ type: MSG + '-ping' }, location.origin); } catch (e) {}
      return;
    }
    const eng = Engine(
      m => { if (ready) try { frame.contentWindow.postMessage({ type: MSG, ...m }, location.origin); } catch (e) {} if (m.final) view.caption(`Heard <b>“${esc(m.text.trim())}”</b>`); },
      (s, note) => { view.pressed(!!(eng && eng.on) && s !== 'denied'); if (s === 'denied') view.enable(false, note); if (note && s !== 'listening') view.caption(esc(note)); else if (s === 'listening') view.caption('Listening. Say “voice help” for this fight’s commands.'); }
    );
    const sync = () => { view.enable(ready, 'This fight has its own voice controls, or none yet.'); if (!ready) view.caption(''); eng.setActive(ready); if (ready && eng.waiting) view.caption('Click the fight or press any key to start listening.'); };
    view.btn.addEventListener('click', () => { eng.gesture(); const on = eng.toggle(); savePref(on); view.pressed(on); if (!on) view.caption('Voice off. Click Voice to turn it back on.'); frame.focus(); });
    addEventListener('pointerdown', () => eng.gesture(), true);
    addEventListener('keydown', () => eng.gesture(), true);
    const navigating = () => { ready = false; sync(); const v = opts.staticVoice && opts.staticVoice(); if (v) renderStatic(); else render('<b>Voice commands.</b> Loading…'); };
    new MutationObserver(navigating).observe(frame, { attributes: true, attributeFilter: ['src'] });
    frame.addEventListener('load', () => { if (!ready) renderStatic(); });
    if (frame.getAttribute('src')) navigating();
    try { frame.contentWindow.postMessage({ type: MSG + '-ping' }, location.origin); } catch (e) {}
    addEventListener('message', ev => {
      if (ev.origin !== location.origin || ev.source !== frame.contentWindow) return;
      const d = ev.data || {};
      if (d.type === MSG + '-hello') { ready = true; eng.setPhrases(d.phrases); sync(); if (Array.isArray(d.commands)) renderCmds(d.commands, d.hint); }
      else if (d.type === MSG + '-did') view.caption(d.html);
      else if (d.type === MSG + '-ptt') { eng.gesture(); eng.talk(!!d.down); }
      else if (d.type === MSG + '-gesture') eng.gesture();
    });
    addEventListener('keydown', e => { if (e.code === PTT && !e.repeat && ready && !isTyping(e.target)) { e.preventDefault(); eng.talk(true); } });
    addEventListener('keyup', e => { if (e.code === PTT) eng.talk(false); });
    eng.setActive(false);
    eng.setOn(prefOn()); view.pressed(prefOn());
    sync();
  }

  // ---------- fight side
  const KEYS = { Space: ' ', Enter: 'Enter', Escape: 'Escape', Tab: 'Tab', ShiftLeft: 'Shift', ShiftRight: 'Shift', Backspace: 'Backspace',
    ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', NumpadEnter: 'Enter' };
  const keyOf = code => KEYS[code] || (/^Key[A-Z]$/.test(code) ? code.slice(3).toLowerCase() : /^Digit\d$/.test(code) ? code.slice(5) : code);
  const held = new Set();
  function keyTarget() { const a = document.activeElement; return a && a !== document.body && !isTyping(a) ? a : (document.body || document.documentElement); }
  function key(type, code) {
    const ev = new KeyboardEvent(type, { key: keyOf(code), code, bubbles: true, cancelable: true, shiftKey: /^Shift/.test(code) && type === 'keydown' });
    keyTarget().dispatchEvent(ev);
  }
  function down(code) { if (held.has(code)) return; held.add(code); key('keydown', code); }
  function up(code) { if (!held.has(code)) return; held.delete(code); key('keyup', code); }
  function press(code, ms) { down(code); setTimeout(() => up(code), ms || 90); }
  let mx = innerWidth / 2, my = innerHeight / 2;
  addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; }, { passive: true, capture: true });
  addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; }, { passive: true, capture: true });
  function mouse(kind, button) {
    const t = document.elementFromPoint(mx, my) || document.body, b = button || 0;
    const o = { bubbles: true, cancelable: true, clientX: mx, clientY: my, button: b, buttons: kind === 'up' ? 0 : (b === 2 ? 2 : 1), pointerId: 1, pointerType: 'mouse', isPrimary: true };
    if (kind !== 'up') { t.dispatchEvent(new PointerEvent('pointerdown', o)); t.dispatchEvent(new MouseEvent('mousedown', o)); }
    else { t.dispatchEvent(new PointerEvent('pointerup', o)); t.dispatchEvent(new MouseEvent('mouseup', o)); if (b === 0) t.dispatchEvent(new MouseEvent('click', o)); }
  }

  let CMDS = [], OPTS = {}, report = () => {}, booted = false;
  const fired = new Map(); // utterance id -> count per command index
  const HELP = { say: ['voice help', 'what can i say', 'help voice'], label: 'Voice help', final: true, help: true };

  function run(c, text) {
    if (c.help) { report((OPTS.hint ? esc(OPTS.hint) + ' Also: ' : 'Say: ') + CMDS.filter(x => !x.help && x.label).map(x => `<b>${esc(x.say.find(w => !w.startsWith('=')) || x.say[0].slice(1))}</b>`).join(', ')); return true; }
    if (c.key) press(c.key, c.hold);
    if (c.down) down(c.down);
    if (c.up) up(c.up);
    if (c.click) { mouse('down', c.button); setTimeout(() => mouse('up', c.button), c.hold || 60); }
    if (c.mouse) mouse(c.mouse, c.button);
    if (c.run) return c.run(text) !== false;
    return true;
  }
  function hear(m) {
    if (!m || typeof m.text !== 'string') return;
    const list = CMDS, hits = match(m.text, list);
    const prev = fired.get(m.id) || {}, now = {}, done = [];
    for (const ci of hits) {
      now[ci] = (now[ci] || 0) + 1;
      if (now[ci] <= (prev[ci] || 0)) continue;
      const c = list[ci];
      if (c.final && !m.final) { now[ci]--; continue; }
      if (now[ci] > 3) continue;
      if (run(c, m.text) && !c.help) done.push(c.label || c.say[0]);
    }
    const merged = { ...prev }; for (const k in now) merged[k] = Math.max(merged[k] || 0, now[k]);
    fired.set(m.id, merged);
    if (fired.size > 60) fired.delete(fired.keys().next().value);
    const heard = esc(m.text.trim());
    if (done.length) report(`“${heard}” → <b>${done.map(esc).join(', ')}</b>`);
    if (m.final) {
      const any = Object.values(merged).some(v => v > 0);
      if (!any && OPTS.freeText) { const ok = OPTS.freeText(m.text.trim()); report(ok === false ? `Heard “${heard}”, nothing to do with it right now` : `“${heard}” → <b>sent</b>`); }
      else if (!any) report(`Heard “${heard}”, no command. Say <b>voice help</b>.`);
      fired.delete(m.id);
    }
  }

  function commands(list, opts) {
    CMDS = (list || []).filter(c => c && c.say && c.say.length).concat([HELP]);
    OPTS = opts || {};
    if (booted) return api;
    booted = true;
    const phrases = CMDS.flatMap(c => c.say).map(p => String(p).replace(/^=/, '')).concat(OPTS.phrases || []);
    if (inFrame) {
      report = html => { try { window.parent.postMessage({ type: MSG + '-did', html }, location.origin); } catch (e) {} };
      addEventListener('message', ev => { if (ev.origin !== location.origin || ev.source !== window.parent || !ev.data) return; if (ev.data.type === MSG) hear(ev.data); else if (ev.data.type === MSG + '-ping') hello(); });
      // Hold ` inside the fight: the key press lands here, so tell the page.
      addEventListener('keydown', e => { if (e.code === PTT && !e.repeat && !isTyping(e.target)) { e.preventDefault(); window.parent.postMessage({ type: MSG + '-ptt', down: true }, location.origin); } }, true);
      addEventListener('keyup', e => { if (e.code === PTT) window.parent.postMessage({ type: MSG + '-ptt', down: false }, location.origin); }, true);
      // The page may be waiting for a click or key press before the mic can start; clicks in here don't reach it.
      const gest = e => { if (!e.repeat) try { window.parent.postMessage({ type: MSG + '-gesture' }, location.origin); } catch (er) {} };
      addEventListener('pointerdown', gest, true); addEventListener('keydown', gest, true);
      const list = CMDS.filter(c => !c.help).map(c => ({ label: c.label || '', say: c.say.map(w => String(w).replace(/^=/, '')) }));
      const hello = () => { try { window.parent.postMessage({ type: MSG + '-hello', phrases, commands: list, hint: OPTS.hint || '' }, location.origin); } catch (e) {} };
      if (document.readyState === 'loading') addEventListener('DOMContentLoaded', hello); else hello();
    } else {
      const mountIt = () => {
        const view = ui(document.body, true);
        if (!SR) { view.enable(false, 'This browser has no speech recognition.'); return; }
        const eng = Engine(m => hear(m), (s, note) => { view.pressed(eng.on && s !== 'denied'); if (s === 'denied') view.enable(false, note); if (note && s !== 'listening') view.caption(esc(note)); else if (s === 'listening') view.caption(''); });
        eng.setPhrases(phrases);
        report = html => view.caption(html);
        view.btn.addEventListener('click', () => { eng.gesture(); const on = eng.toggle(); savePref(on); view.pressed(on); });
        addEventListener('pointerdown', () => eng.gesture(), true);
        addEventListener('keydown', () => eng.gesture(), true);
        eng.setOn(prefOn()); view.pressed(prefOn());
        addEventListener('keydown', e => { if (e.code === PTT && !e.repeat && !isTyping(e.target)) { e.preventDefault(); eng.talk(true); } }, true);
        addEventListener('keyup', e => { if (e.code === PTT) eng.talk(false); }, true);
      };
      if (document.readyState === 'loading') addEventListener('DOMContentLoaded', mountIt); else mountIt();
    }
    return api;
  }

  Object.assign(api, { host, commands, hear, press, down, up, mouse, supported: !!SR, list: () => CMDS.slice() });
  root.CCVoice = api;
})(typeof window !== 'undefined' ? window : globalThis);
