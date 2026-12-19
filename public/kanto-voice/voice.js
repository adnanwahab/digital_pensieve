/**
 * Browser-native voice input. This controller creates no audio recordings.
 * SpeechRecognition may send audio to the browser provider's speech service.
 * The analyser only measures the microphone locally and is never connected
 * to an audio output. Every acquired MediaStreamTrack is stopped on stop().
 * References: https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition
 * https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/stop
 */

export function normalizeSpeech(value = '') {
  return String(value)
    .replace(/♀/g, ' female ')
    .replace(/♂/g, ' male ')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’'`]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SPEECH_ALIASES = {
  1: ['bulba saur', 'bulba sore', 'bulbasore'],
  2: ['ivy saur', 'ivy sore'],
  3: ['venus saur', 'venus sore'],
  4: ['char mander'],
  5: ['char meleon', 'char million'],
  6: ['char izard', 'char lizard'],
  7: ['squirt all', 'squirtle'],
  8: ['war tortle'],
  9: ['blast oise', 'blast toys'],
  10: ['cater pee', 'cater pie'],
  12: ['butter free'],
  15: ['bee drill'],
  19: ['rat tata'],
  25: ['pika chu', 'peek a chew', 'peek at you', 'picachu'],
  26: ['rai chu', 'rye chew'],
  29: ['nidoran female', 'female nidoran', 'nidoran f', 'nidoran girl'],
  30: ['nido rina'],
  31: ['nido queen'],
  32: ['nidoran male', 'male nidoran', 'nidoran m', 'nidoran boy'],
  33: ['nido rino'],
  34: ['nido king'],
  38: ['nine tails'],
  39: ['jiggly puff'],
  40: ['wiggly tuff'],
  43: ['odd ish'],
  49: ['veno moth'],
  52: ['meowth', 'meow th'],
  54: ['psy duck', 'sigh duck'],
  55: ['gold duck'],
  59: ['arca nine'],
  60: ['poli wag'],
  61: ['poli whirl'],
  62: ['poli wrath'],
  65: ['ala kazam'],
  66: ['ma chop'],
  67: ['ma choke'],
  68: ['ma champ'],
  69: ['bell sprout'],
  72: ['tenta cool'],
  73: ['tenta cruel'],
  74: ['geo dude'],
  77: ['pony ta'],
  78: ['rapid ash'],
  79: ['slow poke'],
  80: ['slow bro'],
  81: ['magna mite'],
  83: ['farfetchd', 'far fetched', 'farfetch d', 'far fetched pokemon'],
  84: ['do duo'],
  85: ['do drio'],
  91: ['cloister'],
  92: ['ghastly'],
  94: ['gen gar'],
  95: ['onyx'],
  102: ['ex egg cute'],
  103: ['ex egg utor'],
  104: ['cue bone'],
  106: ['hit mon lee'],
  107: ['hit mon chan'],
  108: ['licky tongue'],
  109: ['coughing'],
  110: ['wheezing'],
  111: ['rye horn'],
  112: ['rye don'],
  113: ['chan see'],
  118: ['gold een'],
  120: ['star you'],
  121: ['star me'],
  122: ['mr mime', 'mister mime', 'mister mine'],
  123: ['scyther', 'sigh ther'],
  124: ['jinx'],
  125: ['electa buzz'],
  126: ['mag mar'],
  127: ['pin sir'],
  129: ['magic carp', 'magi carp'],
  130: ['gyara dos', 'gyrados'],
  131: ['lap rass'],
  133: ['ee vee', 'e v', 'evie'],
  134: ['vapor eon'],
  135: ['jolt eon'],
  136: ['flare eon'],
  137: ['pory gon', 'polygon'],
  138: ['oma nyte'],
  140: ['ka buto'],
  143: ['snore lax'],
  144: ['arti cuno'],
  145: ['zap dos'],
  147: ['dra tini'],
  148: ['dragon air'],
  149: ['dragon night'],
  150: ['mew two', 'mew 2', 'me too'],
};

const pokemonIndexCache = new WeakMap();

function getPokemonIndex(pokemonList) {
  if (!Array.isArray(pokemonList)) return [];
  if (pokemonIndexCache.has(pokemonList)) return pokemonIndexCache.get(pokemonList);
  const index = pokemonList.map(pokemon => {
    const names = [pokemon.name, ...(pokemon.aliases || []), ...(SPEECH_ALIASES[pokemon.id] || [])];
    const aliases = [...new Set(names.map(normalizeSpeech).filter(Boolean))];
    // "Nidoran" alone cannot identify a gender and is deliberately ambiguous.
    if (pokemon.id === 29 || pokemon.id === 32) aliases.push('nidoran');
    return {pokemon, aliases};
  });
  pokemonIndexCache.set(pokemonList, index);
  return index;
}

function editDistance(a, b) {
  if (a.length > b.length) [a, b] = [b, a];
  let row = Array.from({length: a.length + 1}, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    const next = [j];
    for (let i = 1; i <= a.length; i++) {
      next[i] = Math.min(next[i - 1] + 1, row[i] + 1, row[i - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[a.length];
}

function stripSummonWords(text) {
  return text
    .replace(/^(?:hey (?:pokedex|pokemon)\s+)?(?:please\s+)?/, '')
    .replace(/^(?:i choose you|i choose|choose|summon|show me|show|bring out|send out|go|its|it is|is it|my guess is|i think its|i think it is|pokemon|number|no)\s+/, '')
    .replace(/\s+(?:please|i choose you|pokemon)$/, '')
    .trim();
}

/** Return one unambiguous Pokémon, or null. Never default to a random species. */
export function matchPokemon(text, pokemonList) {
  const normalized = normalizeSpeech(text);
  if (!normalized || !Array.isArray(pokemonList)) return null;
  const query = stripSummonWords(normalized);
  const numeric = query.match(/^(?:(?:pokemon|number|no|dex)\s+)?(\d{1,3})$/);
  if (numeric) return pokemonList.find(p => p.id === Number(numeric[1])) || null;

  const index = getPokemonIndex(pokemonList);
  const fullMatches = index.filter(entry => entry.aliases.includes(query) || entry.aliases.includes(normalized));
  if (fullMatches.length === 1) return fullMatches[0].pokemon;
  if (fullMatches.length > 1) return null;

  // Whole-word matching accepts "Pikachu, I choose you!" and prevents e.g.
  // "mew" from matching "mewtwo". Prefer the gendered Nidoran alias.
  const phrase = ` ${normalized} `;
  const contained = index.map(entry => ({
    pokemon: entry.pokemon,
    length: Math.max(0, ...entry.aliases.filter(a => phrase.includes(` ${a} `)).map(a => a.length)),
  })).filter(entry => entry.length > 0);
  if (contained.length === 1) return contained[0].pokemon;
  if (contained.length > 1) {
    const maxLength = Math.max(...contained.map(entry => entry.length));
    const longest = contained.filter(entry => entry.length === maxLength);
    if (longest.length === 1 && contained.every(entry => [29, 32].includes(entry.pokemon.id))) {
      return longest[0].pokemon;
    }
    return null;
  }

  // Conservative spelling tolerance is applied only to short name-like input.
  // Longer unrelated speech is never interpreted as a Pokémon guess.
  const compact = query.replace(/\s/g, '');
  if (compact.length < 5 || compact.length > 14 || query.split(' ').length > 3) return null;
  const threshold = compact.length >= 9 ? 2 : 1;
  let best = null;
  let bestDistance = threshold + 1;
  let ambiguous = false;
  for (const entry of index) {
    let distance = threshold + 1;
    for (const alias of entry.aliases) {
      if (alias === 'nidoran') continue;
      const candidate = alias.replace(/\s/g, '');
      if (Math.abs(candidate.length - compact.length) <= threshold) {
        distance = Math.min(distance, editDistance(compact, candidate));
      }
    }
    if (distance < bestDistance) {
      best = entry.pokemon;
      bestDistance = distance;
      ambiguous = false;
    } else if (distance === bestDistance && best?.id !== entry.pokemon.id) {
      ambiguous = true;
    }
  }
  return bestDistance <= threshold && !ambiguous ? best : null;
}

const ATTACKS = [
  {pattern: /\b(?:thunderbolt|thunder bolt|thunder shock|thundershock|lightning|electro ball)\b/, move: 'Thunderbolt', element: 'electric'},
  {pattern: /\b(?:flamethrower|flame thrower|fire blast|ember|flame burst)\b/, move: 'Flamethrower', element: 'fire'},
  {pattern: /\b(?:hydro pump|water gun|surf|water blast|bubble beam)\b/, move: 'Hydro Pump', element: 'water'},
  {pattern: /\b(?:razor leaf|vine whip|solar beam|leaf storm)\b/, move: 'Razor Leaf', element: 'grass'},
  {pattern: /\bpoison cloud\b/, move: 'Poison Cloud', element: 'poison'},
  {pattern: /\bsilver wind\b/, move: 'Silver Wind', element: 'bug'},
  {pattern: /\bgust\b/, move: 'Gust', element: 'flying'},
  {pattern: /\b(?:earthquake|earth quake)\b/, move: 'Earthquake', element: 'ground'},
  {pattern: /\brock slide\b/, move: 'Rock Slide', element: 'rock'},
  {pattern: /\bfocus blast\b/, move: 'Focus Blast', element: 'fighting'},
  {pattern: /\b(?:psychic|psybeam|psy beam|confusion|psystrike)\b/, move: 'Psychic', element: 'psychic'},
  {pattern: /\b(?:ice beam|blizzard|ice blast)\b/, move: 'Ice Beam', element: 'ice'},
  {pattern: /\b(?:shadow ball|night shade)\b/, move: 'Shadow Ball', element: 'ghost'},
  {pattern: /\b(?:hyper beam|tackle|quick attack|swift)\b/, move: 'Hyper Beam', element: 'normal'},
  {pattern: /\bdragon pulse\b/, move: 'Dragon Pulse', element: 'dragon'},
  {pattern: /\b(?:moonblast|moon blast)\b/, move: 'Moonblast', element: 'fairy'},
  {pattern: /\bflash cannon\b/, move: 'Flash Cannon', element: 'steel'},
];

/** Commands can include a Pokémon, e.g. "Pikachu, use thunderbolt". */
export function parseCommand(text, pokemonList) {
  const normalized = normalizeSpeech(text);
  if (!normalized) return null;
  if (/\b(?:stop listening|microphone off|turn off (?:the )?microphone|mute (?:the )?microphone)\b/.test(normalized)) {
    return {type: 'stop', target: 'voice'};
  }
  const pokemon = matchPokemon(text, pokemonList);
  for (const attack of ATTACKS) {
    if (attack.pattern.test(normalized)) return {type: 'attack', move: attack.move, element: attack.element, pokemon};
  }
  const commands = [
    ['challenge', /\b(?:whos that pokemon|who is that pokemon|challenge|quiz)\b/],
    ['explore', /\b(?:explore|free play|freeplay|playground|explore mode|summon mode)\b/],
    ['evolve', /\b(?:evolve|evolution|power up)\b/],
    ['catch', /\b(?:catch|capture|poke ball|pokeball)\b/],
    ['hint', /\b(?:hint|clue|help me guess)\b/],
    ['skip', /\b(?:skip|pass|give up|reveal|show answer)\b/],
    ['random', /\b(?:random|surprise me|any pokemon)\b/],
    ['previous', /\b(?:previous|go back|last pokemon)\b/],
    ['next', /\b(?:next|another one)\b/],
    ['burst', /\b(?:burst|explode|explosion|scatter)\b/],
    ['gather', /\b(?:gather|reform|come together|assemble|reset particles)\b/],
    ['stop', /\b(?:stop|freeze|pause)\b/],
    ['spin', /\b(?:spin|rotate|orbit)\b/],
    ['attack', /\b(?:attack|use attack|special move)\b/],
  ];
  for (const [type, pattern] of commands) {
    if (pattern.test(normalized)) return {type, ...(pokemon ? {pokemon} : {})};
  }
  return pokemon ? {type: 'summon', pokemon} : null;
}

const noop = () => {};

/** Read-only checks; this never asks the browser for microphone permission. */
export function getMicrophonePreflight() {
  if (globalThis.isSecureContext === false) return {stage: 'capture', code: 'insecure-context', message: 'Microphone access needs HTTPS. Open the direct game link on its secure site.'};
  const policy = globalThis.document?.permissionsPolicy || globalThis.document?.featurePolicy;
  try {
    if (policy?.allowsFeature && !policy.allowsFeature('microphone')) return {stage: 'capture', code: 'permissions-policy', message: 'This embedded page is not allowed to use the microphone. Open the game in a new tab.'};
  } catch {}
  if (!globalThis.navigator?.mediaDevices?.getUserMedia) return {stage: 'capture', code: 'capture-unsupported', message: 'This browser cannot open a microphone here. Open the direct game link in a supported browser, or type a command.'};
  return null;
}

export function microphoneCaptureError(error) {
  const code = error?.name || 'capture-error';
  const messages = {
    NotAllowedError: 'Microphone capture was denied by the browser, operating system, or embedded-page permissions. See the microphone recovery steps.',
    SecurityError: 'Microphone capture is blocked by this browser or page security policy. Open the direct game and review its microphone permission.',
    NotFoundError: 'No microphone was found. Connect one, or type a command.',
    DevicesNotFoundError: 'No microphone was found. Connect one, or type a command.',
    NotReadableError: 'The microphone could not be read. Close other apps using it and check your system microphone settings.',
    TrackStartError: 'The microphone is busy or unavailable. Check the selected input device and other apps.',
    OverconstrainedError: 'The selected microphone does not support the requested capture settings. Choose another input device.',
  };
  return {stage: 'capture', code, message: messages[code] || 'The microphone could not start. Check its device and browser permissions, or type a command.'};
}

export class VoiceController {
  constructor({onTranscript = noop, onState = noop, onEnergy = noop} = {}) {
    this.onTranscript = onTranscript;
    this.onState = onState;
    this.onEnergy = onEnergy;
    this.Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition || null;
    this._wanted = false;
    this._starting = false;
    this._destroyed = false;
    this._generation = 0;
    this._recognition = null;
    this._stream = null;
    this._context = null;
    this._source = null;
    this._analyser = null;
    this._frame = null;
    this._restartTimer = null;
    this._restartTimes = [];
    this._energy = 0;
    this._visibilityHandler = () => {
      if (globalThis.document?.hidden && this.active) this.stop('Microphone off while the game is in the background.');
    };
    this._pageHideHandler = () => this.stop();
    globalThis.document?.addEventListener('visibilitychange', this._visibilityHandler);
    globalThis.addEventListener?.('pagehide', this._pageHideHandler);
  }

  get supported() { return Boolean(this.Recognition); }
  get active() { return this._wanted || this._starting; }

  _emit(state, message, details = {}) { this.onState({state, message, provider: 'browser', ...details}); }

  async start() {
    if (this._destroyed || this.active) return false;
    if (!this.supported) {
      this._emit('unsupported', 'Browser speech recognition is unavailable. Select OpenAI voice if available, or type a command.', {stage: 'recognition', code: 'recognition-unsupported'});
      return false;
    }
    const preflight = getMicrophonePreflight();
    if (preflight) {
      this._emit('error', preflight.message, preflight);
      return false;
    }
    const generation = ++this._generation;
    this._wanted = true;
    this._starting = true;
    this._restartTimes = [];
    this._emit('starting', 'Allow the microphone, then say a Pokémon name.');
    try {
      await this._startMeter(generation);
      if (!this._wanted || generation !== this._generation) return false;
    } catch (error) {
      if (generation !== this._generation) return false;
      const details = microphoneCaptureError(error);
      this._fail(details.message, details);
      return false;
    }
    try {
      this._createRecognition(generation);
      return true;
    } catch (error) {
      this._fail('Microphone access succeeded, but browser speech recognition could not start. Try OpenAI voice, or type a command.', {stage: 'recognition', code: error?.name || 'recognition-start-failed'});
      return false;
    }
  }

  async _startMeter(generation) {
    const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
    let context = null;
    try { if (AudioContextClass) {
      context = new AudioContextClass();
      this._context = context;
      // Resume in the original gesture so Safari does not require a second tap.
      context.resume().catch(noop);
    }
    } catch {
      // Microphone capture still checks permission when metering is unavailable.
      context = null;
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {echoCancellation: true, noiseSuppression: true, autoGainControl: true},
      video: false,
    });
    if (!this._wanted || generation !== this._generation || context?.state === 'closed') {
      stream.getTracks().forEach(track => track.stop());
      if (context && context.state !== 'closed') context.close().catch(noop);
      return;
    }
    this._stream = stream;
    if (!context) return;
    try {
      this._source = context.createMediaStreamSource(stream);
      this._analyser = context.createAnalyser();
      this._analyser.fftSize = 1024;
      this._source.connect(this._analyser);
      const samples = new Float32Array(this._analyser.fftSize);
      const tick = () => {
        if (!this._wanted || generation !== this._generation || !this._analyser) return;
        this._analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
        const rms = Math.sqrt(sum / samples.length);
        const level = Math.min(1, Math.max(0, rms - 0.008) * 10);
        this._energy = this._energy * 0.72 + level * 0.28;
        this.onEnergy(this._energy);
        this._frame = requestAnimationFrame(tick);
      };
      tick();
      for (const track of stream.getAudioTracks()) {
        track.addEventListener('ended', () => {
          if (this._wanted && generation === this._generation) this._fail('The microphone disconnected. Reconnect it, or type a command.', {stage: 'capture', code: 'device-disconnected'});
        }, {once: true});
      }
    } catch {
      // Never keep a second microphone stream if the optional analyser fails.
      this._releaseMeter();
    }
  }

  _createRecognition(generation) {
    const recognition = new this.Recognition();
    this._recognition = recognition;
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    const current = () => this._wanted && generation === this._generation && this._recognition === recognition;
    recognition.onstart = () => {
      if (!current()) {
        try { recognition.abort(); } catch {}
        return;
      }
      this._starting = false;
      this._emit('listening', 'Listening. Say “Pikachu” or “use thunderbolt.”');
    };
    recognition.onresult = event => {
      if (!current()) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript?.trim();
        if (!transcript) continue;
        if (result.isFinal) this.onTranscript(transcript, true);
        else interim += `${transcript} `;
      }
      if (interim.trim()) this.onTranscript(interim.trim(), false);
    };
    recognition.onerror = event => {
      if (!current()) return;
      const messages = {
        'not-allowed': 'Microphone access succeeded, but browser speech recognition was denied. Try OpenAI voice or review the browser speech settings.',
        'service-not-allowed': 'The browser speech service is unavailable. Try OpenAI voice or type a command.',
        'audio-capture': 'The microphone is unavailable or busy. Check the device, or type a command.',
        network: 'The browser speech service could not connect. Check your connection, or type a command.',
        'language-not-supported': 'English speech recognition is unavailable in this browser. You can type commands.',
      };
      if (event.error === 'no-speech') {
        this._emit('listening', 'Still listening. Try a Pokémon name, or type below.');
      } else if (event.error === 'aborted') {
        // Browser interruptions can restart through onend; a user stop clears wanted.
      } else {
        this._fail(messages[event.error] || 'Browser speech recognition stopped. Tap the microphone to retry, or type a command.', {stage: 'recognition', code: event.error || 'recognition-error'});
      }
    };
    recognition.onend = () => {
      if (!current()) return;
      const now = Date.now();
      this._restartTimes = this._restartTimes.filter(time => now - time < 10000);
      if (this._restartTimes.length >= 5) {
        this._fail('The speech service keeps stopping. Tap the microphone to retry, or type a command.', {stage: 'recognition', code: 'repeated-service-stop'});
        return;
      }
      this._restartTimes.push(now);
      this._starting = true;
      this._restartTimer = setTimeout(() => {
        this._restartTimer = null;
        if (!current()) return;
        try { recognition.start(); }
        catch { this._fail('Speech recognition stopped. Tap the microphone to retry, or type a command.', {stage: 'recognition', code: 'restart-failed'}); }
      }, 300);
    };
    recognition.start();
  }

  _releaseMeter() {
    if (this._frame !== null) cancelAnimationFrame(this._frame);
    this._frame = null;
    try { this._source?.disconnect(); } catch {}
    try { this._analyser?.disconnect(); } catch {}
    this._source = null;
    this._analyser = null;
    this._stream?.getTracks().forEach(track => track.stop());
    this._stream = null;
    if (this._context && this._context.state !== 'closed') this._context.close().catch(noop);
    this._context = null;
    this._energy = 0;
    this.onEnergy(0);
  }

  _cleanup() {
    this._wanted = false;
    this._starting = false;
    ++this._generation;
    if (this._restartTimer !== null) clearTimeout(this._restartTimer);
    this._restartTimer = null;
    const recognition = this._recognition;
    this._recognition = null;
    if (recognition) {
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try { recognition.abort(); } catch {}
    }
    this._releaseMeter();
  }

  _fail(message, details = {}) {
    this._cleanup();
    this._emit('error', message, details);
  }

  stop(message = 'Microphone off. Tap to listen again, or type a command.') {
    this._cleanup();
    if (!this._destroyed) this._emit('idle', message);
  }

  destroy() {
    this._destroyed = true;
    this._cleanup();
    globalThis.document?.removeEventListener('visibilitychange', this._visibilityHandler);
    globalThis.removeEventListener?.('pagehide', this._pageHideHandler);
  }
}
