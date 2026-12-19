const GROUPS = [
  ['alpha', /\b(alpha|alfa|team a|squad a|group a)\b/],
  ['bravo', /\b(bravo|team b|squad b|group b)\b/],
  ['charlie', /\b(charlie|team c|squad c|group c)\b/],
];
const CONTROL_GROUP_NUMBERS = Object.freeze({
  one: 1, won: 1, two: 2, too: 2, to: 2, three: 3, tree: 3,
  four: 4, for: 4, five: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9,
});
const CONTROL_GROUP_PATTERN = /\b(?:control\s+)?group(?:\s+number)?\s*([1-9]|one|won|two|too|to|three|tree|four|for|five|six|seven|eight|ate|nine)\b/;

/** Convert a spoken command into the same actions used by the controls. */
export function parseCommand(transcript) {
  if (typeof transcript !== 'string') return null;
  const text = transcript.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return null;
  const namedGroup = GROUPS.find(([, pattern]) => pattern.test(text))?.[0];
  const controlMatch = text.match(CONTROL_GROUP_PATTERN);
  const slot = controlMatch ? Number(controlMatch[1]) || CONTROL_GROUP_NUMBERS[controlMatch[1]] : null;
  // An unknown numbered group must never fall through to an army-wide order.
  if ((!slot && /\b(?:control\s+)?group(?:\s+number)?\s*(?:\d+|zero|ten|eleven|twelve)\b/.test(text))
    || (slot && /\b(?:hundred|thousand|million)\b/.test(text))) return null;
  if (/\b(?:clear|cancel|drop)\s+(?:(?:the|my)\s+)?selection\b|\bdeselect(?:\s+all)?\b/.test(text)) {
    return { type: 'selection', action: 'clear' };
  }
  if (slot && /\b(?:add|append)\b/.test(text)) return { type: 'control-group', action: 'add', slot };
  if (slot && /\b(?:assign|make|save|store|bind|set)\b/.test(text)) return { type: 'control-group', action: 'assign', slot };
  const selecting = /\b(?:select|choose|highlight)\b/.test(text);
  if (selecting && slot) return { type: 'control-group', action: 'select', slot };
  if (selecting && namedGroup) return { type: 'selection', action: 'squad', group: namedGroup };
  if (selecting && /\b(?:all|everyone|everybody)\b/.test(text)) return { type: 'selection', action: 'all' };

  const selected = /\b(?:selected|selection|these|those)\b/.test(text);
  const army = /\b(?:clones?|shadows?|all|everyone|everybody)\b/.test(text);
  const squad = !!namedGroup || !!slot || selected || army || /\b(?:squad|team|group)\b/.test(text);
  const group = slot ? `group${slot}` : namedGroup || (selected ? 'selected' : army ? 'all' : 'current');
  const substitution = /\b(substitut\w*|replacement|replace|swap|escape)\b/.test(text);
  const henge = /\b(henge|hengey|henji|transform\w*|disguise\w*)\b/.test(text);
  const order = substitution && squad ? 'substitution'
    : henge && squad ? 'henge'
    : /\b(flank\w*|surround|encircle)\b/.test(text) ? 'flank'
    : /\b(defend\w*|guard\w*|protect\w*|shield|hold position)\b/.test(text) ? 'defend'
    : /\b(scatter|spread out|disperse|split up)\b/.test(text) ? 'scatter'
    : /\b(follow|regroup|rally|return|come back|come here|on me)\b/.test(text) ? 'follow'
    : /\b(attack|charge|strike|fight|engage|take them|go get)\b/.test(text) ? 'attack' : null;
  if (order) return { type: 'order', order, group };
  if (/\b(rasengan|rasen gan|rasingan|racing gun|rising gun|spiral sphere)\b/.test(text)) {
    return { type: 'cast', ability: 'rasengan' };
  }
  if (/\b(shuriken|shurikens|shurikenjutsu|throwing stars?|ninja stars?|shiruken|sure can)\b/.test(text)) {
    return { type: 'cast', ability: 'shuriken' };
  }
  if (/\b(fireball|fire ball|fire style|flame|flames|katon)\b/.test(text)) {
    return { type: 'cast', ability: 'fireball' };
  }
  if (substitution) return { type: 'cast', ability: 'substitution' };
  if (henge) return { type: 'cast', ability: 'henge' };
  if (/\b(shadow clones?|clone jutsu|clone technique|summon clones?|one thousand clones?|1000 clones?)\b/.test(text)) {
    return { type: 'cast', ability: 'clones' };
  }
  if (slot) return { type: 'control-group', action: 'select', slot };
  if (namedGroup || /\b(select|command|all clones|all squads|all teams)\b/.test(text) && squad) {
    return { type: 'group', group: group === 'current' ? 'all' : group };
  }
  return null;
}

/** Microphone access begins only after start()/toggle() is called by the UI. */
export class VoiceController {
  constructor({ onCommand = () => {}, onState = () => {}, onTranscript = () => {}, host = globalThis } = {}) {
    this.onCommand = onCommand;
    this.onState = onState;
    this.onTranscript = onTranscript;
    this.listening = false;
    this.recognition = null;
    this._host = host;
    this._Recognition = host.SpeechRecognition || host.webkitSpeechRecognition;
    this.supported = !!this._Recognition && host.isSecureContext !== false;
    this._wanted = false;
    this._starting = false;
    this._destroyed = false;
    this._restart = null;
    this._startTimeout = null;
    this._session = 0;
    this._setTimeout = (host.setTimeout || globalThis.setTimeout).bind(host);
    this._clearTimeout = (host.clearTimeout || globalThis.clearTimeout).bind(host);
  }

  _state(state, message, code) {
    if (!this._destroyed) this.onState({ state, message, engine: 'browser', ...(code ? { code } : {}) });
  }

  _clearTimers() {
    if (this._restart !== null) this._clearTimeout(this._restart);
    if (this._startTimeout !== null) this._clearTimeout(this._startTimeout);
    this._restart = this._startTimeout = null;
  }

  _release(recognition = this.recognition, abort = true) {
    if (!recognition) return;
    // Detach before abort: some engines synchronously emit error/end from abort().
    recognition.onstart = recognition.onresult = recognition.onerror = recognition.onend = null;
    if (this.recognition === recognition) this.recognition = null;
    if (abort) try { recognition.abort(); } catch { /* Already stopped. */ }
  }

  _current(recognition, session) {
    return this._wanted && !this._destroyed && this.recognition === recognition && this._session === session;
  }

  _fail(code, message) {
    this._wanted = false;
    this.listening = this._starting = false;
    this._session++;
    this._clearTimers();
    this._release();
    this._state('error', message, code);
  }

  _reconnect(recognition, session) {
    if (!this._current(recognition, session)) return;
    this.listening = this._starting = false;
    this._clearTimers();
    this._release(recognition);
    this._state('reconnecting', 'Reconnecting to the browser speech service…');
    this._restart = this._setTimeout(() => {
      this._restart = null;
      if (this._wanted && !this._destroyed && this._session === session) this._begin();
    }, 350);
  }

  _begin() {
    if (!this._wanted || this._destroyed || this.listening || this._starting) return false;
    const session = this._session;
    let recognition;
    try {
      recognition = new this._Recognition();
      this.recognition = recognition;
      recognition.lang = 'en-US';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => {
        if (!this._current(recognition, session)) {
          try { recognition.abort(); } catch { /* A stale start must not keep the mic open. */ }
          return;
        }
        if (this._startTimeout !== null) this._clearTimeout(this._startTimeout);
        this._startTimeout = null;
        this._starting = false;
        this.listening = true;
        this._state('listening', 'Listening. Say a jutsu or a squad command.');
      };
      recognition.onresult = event => {
        if (!this._current(recognition, session)) return;
        for (let i = event.resultIndex || 0; i < event.results.length; i++) {
          if (!event.results[i].isFinal) continue;
          const text = event.results[i][0]?.transcript?.trim();
          if (!text) continue;
          const command = parseCommand(text);
          this.onTranscript({ text, matched: !!command });
          if (command) this.onCommand(command);
        }
      };
      recognition.onerror = event => {
        if (!this._current(recognition, session)) return;
        const code = event.error || 'unknown';
        if (code === 'no-speech') { this._reconnect(recognition, session); return; }
        const messages = {
          'not-allowed': 'Microphone permission was denied. Enable it in your browser, then try again.',
          'service-not-allowed': 'This browser blocks its speech service. Use local voice if available, or open the game in Chrome or Edge.',
          'audio-capture': 'No microphone is available. Connect one, then try again.',
          network: 'The browser speech service could not connect. This can happen inside an embedded browser. Use local voice if available, or open the game in Chrome or Edge.',
          'language-not-supported': 'English recognition is unavailable from this browser speech service.',
          aborted: 'Voice casting stopped. Click the microphone to try again.',
        };
        // A missing browser speech backend is not fixed by repeatedly retrying it.
        this._fail(code, messages[code] || 'Browser voice recognition stopped. Click the microphone to try again.');
      };
      recognition.onend = () => this._reconnect(recognition, session);
      this._starting = true;
      this._state('starting', 'Connecting to the browser speech service…');
      this._startTimeout = this._setTimeout(() => {
        this._startTimeout = null;
        if (this._current(recognition, session) && this._starting) {
          this._fail('start-timeout', 'The browser speech service did not respond. Use local voice if available, or open the game in Chrome or Edge.');
        }
      }, 8000);
      recognition.start();
      return true;
    } catch {
      this._fail('start-failed', 'Could not start the browser speech service. Use local voice if available, or try Chrome or Edge.');
      return false;
    }
  }

  start() {
    if (this._destroyed) return false;
    if (!this.supported) {
      const insecure = this._host.isSecureContext === false;
      this._state('unavailable', insecure
        ? 'Microphone voice casting requires HTTPS or localhost. Open the secure game link.'
        : 'Browser voice recognition is unavailable here. Use local voice if available, or open the game in Chrome or Edge.',
      insecure ? 'insecure-context' : 'unsupported');
      return false;
    }
    if (this._wanted) return true;
    this._wanted = true;
    this._session++;
    return this._begin();
  }

  stop() {
    if (this._destroyed) return;
    this._wanted = false;
    this.listening = this._starting = false;
    this._session++;
    this._clearTimers();
    this._release();
    this._state('off', 'Voice casting off. Click the microphone to listen.');
  }

  toggle() {
    if (this._wanted) { this.stop(); return false; }
    return this.start();
  }

  destroy() {
    if (this._destroyed) return;
    this.stop();
    this._destroyed = true;
  }
}
