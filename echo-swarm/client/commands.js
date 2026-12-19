/* Echo Swarm: bounded command data and an intentionally small offline vocabulary. */
(function (root) {
  'use strict';

  const formations = Object.freeze(['galaxy', 'torus', 'sphere', 'helix', 'heart', 'butterfly', 'wave', 'vortex', 'cube', 'text']);
  const palettes = Object.freeze(['aurora', 'fire', 'ocean', 'rose', 'rainbow', 'silver']);
  const defaults = Object.freeze({
    formation: 'galaxy', palette: 'aurora', groups: 1, speed: 1, scale: 1,
    turbulence: 0.18, spin: 0.3, glow: 1, text: 'ECHO', x: 0, y: 0, holdSeconds: 4
  });
  const bounds = Object.freeze({
    groups: [1, 5], speed: [0, 3], scale: [0.4, 2], turbulence: [0, 1],
    spin: [-2, 2], glow: [0.3, 2], x: [-1, 1], y: [-1, 1], holdSeconds: [1, 12]
  });
  const stepKeys = new Set(Object.keys(defaults));
  const planKeys = new Set(['title', 'say', 'steps']);
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const cleanText = (value, limit) => Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, limit).join('');

  function baseState(current) {
    const state = { ...defaults };
    if (!record(current)) return state;
    for (const [key, limits] of Object.entries(bounds)) {
      const value = current[key];
      if (typeof value === 'number' && Number.isFinite(value)) {
        state[key] = clamp(key === 'groups' ? Math.round(value) : value, limits[0], limits[1]);
      }
    }
    if (formations.includes(current.formation)) state.formation = current.formation;
    if (palettes.includes(current.palette)) state.palette = current.palette;
    if (typeof current.text === 'string') state.text = cleanText(current.text, 18);
    return state;
  }

  function normalizePlan(plan, current) {
    if (!record(plan)) throw new TypeError('A swarm plan must be an object.');
    for (const key of Object.keys(plan)) {
      if (!planKeys.has(key)) throw new TypeError('Unsupported plan field: ' + key);
    }
    if (!Array.isArray(plan.steps) || plan.steps.length === 0) {
      throw new TypeError('A swarm plan needs at least one step.');
    }
    for (const key of ['title', 'say']) {
      if (plan[key] !== undefined && typeof plan[key] !== 'string') {
        throw new TypeError('Plan ' + key + ' must be text.');
      }
    }
    let previous = baseState(current);
    const steps = plan.steps.slice(0, 6).map((input, index) => {
      if (!record(input)) throw new TypeError('Step ' + (index + 1) + ' must be an object.');
      const state = { ...previous };
      for (const key of Object.keys(input)) {
        if (!stepKeys.has(key)) throw new TypeError('Unsupported swarm field: ' + key);
        const value = input[key];
        if (key === 'formation' || key === 'palette') {
          const options = key === 'formation' ? formations : palettes;
          if (!options.includes(value)) throw new TypeError('Unsupported ' + key + '.');
          state[key] = value;
        } else if (key === 'text') {
          if (typeof value !== 'string') throw new TypeError('Particle text must be a string.');
          state.text = cleanText(value, 18);
        } else {
          if (typeof value !== 'number' || !Number.isFinite(value)) {
            throw new TypeError('Swarm ' + key + ' must be a finite number.');
          }
          const limits = bounds[key];
          state[key] = clamp(key === 'groups' ? Math.round(value) : value, limits[0], limits[1]);
        }
      }
      previous = state;
      return state;
    });
    return {
      title: cleanText(plan.title || (steps.length > 1 ? 'Swarm sequence' : 'New formation'), 60),
      say: cleanText(plan.say || 'Swarm updated.', 160),
      steps
    };
  }

  const numbers = { one: 1, two: 2, three: 3, four: 4, five: 5 };
  function numberWord(word) { return numbers[word] || Number(word); }

  function interpretStep(raw, previous) {
    const phrase = raw.trim();
    if (!phrase) return null;
    // A tiny keyword parser cannot reliably infer negation. Leave these requests to AI.
    if (/\b(?:don['’]?t|do not|never|not)\b/i.test(phrase)) return null;
    let text = phrase.toLowerCase();
    const state = { ...previous };
    let recognized = false;
    const set = values => { Object.assign(state, values); recognized = true; };

    // Pull text out first so "spell BLUE" does not also recolor the swarm.
    const textMatch = phrase.match(/\b(?:spell(?:\s+out)?|write|say|text(?:\s+saying)?)\s+["“']([^"”']+)["”']/i)
      || phrase.match(/\b(?:spell(?:\s+out)?|write|text(?:\s+saying)?)\s+(.+?)(?=\s+(?:in|with|for|and\s+(?:make|turn|go|move|spin))\b|$)/i);
    if (textMatch) {
      const word = cleanText(textMatch[1], 18);
      if (!word) return null;
      set({ formation: 'text', text: word });
      text = text.replace(textMatch[0].toLowerCase(), ' ');
    }

    if (/\b(?:nebula|nebulae|stardust|cosmic\s+cloud)\b/.test(text)) {
      set({ formation: 'galaxy', scale: 1.35, turbulence: 0.5, speed: 0.55, spin: 0.15, glow: 1.3 });
    }
    if (/\b(?:supernova|fireworks?|explode|explosion|burst)\b/.test(text)) {
      set({ formation: 'vortex', scale: 1.9, turbulence: 0.95, speed: 2.5, spin: 1.3, glow: 1.8, palette: 'fire' });
    }
    const shapeRules = [
      [/\b(?:galax(?:y|ies)|stars?|spiral\s+arms?)\b/g, 'galaxy'],
      [/\b(?:torus|tori|rings?|donuts?|doughnuts?|halo(?:es|s)?)\b/g, 'torus'],
      [/\b(?:spheres?|balls?|orbs?|globes?|bubbles?)\b/g, 'sphere'],
      [/\b(?:helix|helices|helixes|dna|double\s+spiral)\b/g, 'helix'],
      [/\b(?:hearts?|love)\b/g, 'heart'],
      [/\b(?:butterfly|butterflies|wings?)\b/g, 'butterfly'],
      [/\b(?:waves?|ripples?|sine\s+wave)\b/g, 'wave'],
      [/\b(?:vortex|vortices|vortexes|tornado(?:es|s)?|whirlpool|black\s+hole)\b/g, 'vortex'],
      [/\b(?:cubes?|boxes|box)\b/g, 'cube']
    ];
    let shapePosition = -1;
    for (const [pattern, formation] of shapeRules) {
      for (const match of text.matchAll(pattern)) {
        if (match.index > shapePosition) { shapePosition = match.index; set({ formation }); }
      }
    }

    const colorRules = [
      [/\b(?:aurora|green|purple|violet|northern\s+lights)\b/g, 'aurora'],
      [/\b(?:fire|fiery|red|orange|gold(?:en)?|yellow|warm|ember(?:s)?)\b/g, 'fire'],
      [/\b(?:ocean|blue|cyan|teal|aqua|ice|icy|cool)\b/g, 'ocean'],
      [/\b(?:rose|pink|magenta|fuchsia)\b/g, 'rose'],
      [/\b(?:rainbow|prismatic|multicolor(?:ed)?|all\s+(?:the\s+)?colou?rs)\b/g, 'rainbow'],
      [/\b(?:silver|white|gr[ae]y|metal(?:lic)?|chrome)\b/g, 'silver']
    ];
    let colorPosition = -1;
    for (const [pattern, palette] of colorRules) {
      for (const match of text.matchAll(pattern)) {
        if (match.index > colorPosition) { colorPosition = match.index; set({ palette }); }
      }
    }

    const count = text.match(/\b(one|two|three|four|five|[1-5])\s+(?:(?:small|big|separate|different|blue|red|pink|green|purple|violet|cyan|teal|aqua|orange|gold(?:en)?|yellow|white|gr[ae]y|metallic|chrome|aurora|fire|ocean|rose|rainbow|silver|glowing)\s+){0,3}(?:swarms?|groups?|flocks?|galax(?:y|ies)|hearts?|butterfl(?:y|ies)|rings?|torus|tori|spheres?|cubes?|waves?|vortex|vortices|vortexes|helix|helices|helixes|dna)\b/)
      || text.match(/\b(?:split|divide|separate)(?:\s+(?:it|them|the\s+swarm))?\s+(?:into\s+)?(one|two|three|four|five|[1-5])\b/);
    if (count) set({ groups: numberWord(count[1]) });
    if (/\b(?:merge|unite|reunite|recombine|one\s+swarm)\b/.test(text)) set({ groups: 1 });

    if (/\b(?:dance|dancing|energetic|wild)\b/.test(text)) set({ speed: 1.7, turbulence: 0.6, spin: 0.7 });
    if (/\b(?:calm|gentle|peaceful|serene|relax(?:ed)?|settle)\b/.test(text)) set({ speed: 0.3, turbulence: 0.03, spin: 0.08 });
    if (/\b(?:faster|speed\s+up|accelerate|quicker)\b/.test(text)) set({ speed: state.speed * 1.5 + 0.15 });
    if (/\b(?:slower|slow\s+down|decelerate)\b/.test(text)) set({ speed: state.speed * 0.65 });
    if (/\b(?:fast|quickly|rapidly)\b/.test(text)) set({ speed: 2 });
    if (/\b(?:slow|slowly)\b/.test(text) && !/\bslow\s+down\b/.test(text)) set({ speed: 0.35 });
    const speed = text.match(/\bspeed\s*(?:(?:to|at|of)\s*)?(-?\d+(?:\.\d+)?)/);
    if (speed) set({ speed: Number(speed[1]) });
    if (/\b(?:freeze|frozen|still|stationary|stop\s+moving)\b/.test(text)) set({ speed: 0, turbulence: 0, spin: 0 });
    if (/\b(?:resume|unfreeze|wake\s+up)\b/.test(text)) set({ speed: 1, spin: 0.3, turbulence: 0.18 });

    if (/\b(?:bigger|larger|expand|grow)\b/.test(text)) set({ scale: state.scale * 1.35 });
    if (/\b(?:smaller|shrink)\b/.test(text)) set({ scale: state.scale * 0.7 });
    if (/\b(?:huge|giant|massive|enormous)\b/.test(text)) set({ scale: 2 });
    if (/\b(?:tiny|miniature)\b/.test(text)) set({ scale: 0.4 });
    if (/\b(?:gather|compress|contract|implode|tight|compact)\b/.test(text)) set({ scale: 0.65, turbulence: 0.06 });
    if (/\b(?:scatter|spread\s+out|disperse)\b/.test(text)) set({ scale: 1.7, turbulence: 0.75 });
    const scale = text.match(/\b(?:scale|size)\s*(?:(?:to|at|of)\s*)?(-?\d+(?:\.\d+)?)/);
    if (scale) set({ scale: Number(scale[1]) });

    if (/\b(?:counter[ -]?clockwise|anti[ -]?clockwise)\b/.test(text)) set({ spin: -Math.max(0.5, Math.abs(state.spin)) });
    else if (/\bclockwise\b/.test(text)) set({ spin: Math.max(0.5, Math.abs(state.spin)) });
    else if (/\b(?:spin|spinning|rotate|rotating|orbit|orbiting|twirl)\b/.test(text)) set({ spin: state.spin || 0.5 });
    if (/\b(?:reverse|opposite\s+direction)\b/.test(text)) set({ spin: state.spin ? -state.spin : -0.5 });
    if (/\b(?:stop\s+(?:spinning|rotating|the\s+spin|rotation)|no\s+(?:spin|rotation))\b/.test(text)) set({ spin: 0 });
    const spin = text.match(/\b(?:spin|rotation)\s*(?:(?:to|at|of)\s*)?(-?\d+(?:\.\d+)?)/);
    if (spin) set({ spin: Number(spin[1]) });

    if (/\b(?:left|west)\b/.test(text)) set({ x: -0.65 });
    if (/\b(?:right|east)\b/.test(text)) set({ x: 0.65 });
    if (/\b(?:up|upward|upwards|top|north)\b/.test(text) && !/\b(?:speed|wake|light)\s+up\b/.test(text)) set({ y: 0.55 });
    if (/\b(?:down|downward|downwards|bottom|south)\b/.test(text) && !/\bslow\s+down\b/.test(text)) set({ y: -0.55 });
    if (/\b(?:cent(?:er|re)|middle|home)\b/.test(text)) set({ x: 0, y: 0 });

    if (/\b(?:glowing|luminous|radiant|light\s+up)\b/.test(text)) set({ glow: 1.4 });
    if (/\b(?:brighter|brighten|more\s+glow)\b/.test(text)) set({ glow: state.glow * 1.3 });
    if (/\b(?:dim|dimmer|darker|less\s+glow)\b/.test(text)) set({ glow: state.glow * 0.65 });
    if (/\b(?:chaotic|chaos|turbulent)\b/.test(text)) set({ turbulence: 0.8 });
    if (/\b(?:smooth|orderly|organized)\b/.test(text)) set({ turbulence: 0.03 });
    const duration = text.match(/\bfor\s+(\d+(?:\.\d+)?)\s*(?:seconds?|secs?|s)\b/);
    if (duration && recognized) set({ holdSeconds: Number(duration[1]) });

    return recognized ? state : null;
  }

  function interpret(command, current) {
    if (typeof command !== 'string' || command.length > 1200 || !command.trim()) return null;
    // Only sequence words outside quoted particle text should create stages.
    const stages = [];
    let quote = null;
    let start = 0;
    for (let index = 0; index < command.length; index++) {
      const char = command[index];
      if (!quote && (char === '"' || char === '“')) { quote = char === '“' ? '”' : '"'; continue; }
      if (quote) { if (char === quote) quote = null; continue; }
      const remaining = command.slice(index);
      const separator = remaining.match(/^(?:\s*[,;]?\s+)(?:and\s+then|then|after\s+that|followed\s+by)\s+/i);
      if (separator) {
        stages.push(command.slice(start, index));
        index += separator[0].length - 1;
        start = index + 1;
      }
    }
    stages.push(command.slice(start));
    if (stages.length > 6) return null;
    let state = baseState(current);
    const steps = [];
    for (const stage of stages) {
      const next = interpretStep(stage, state);
      if (!next) return null;
      const normalized = normalizePlan({ steps: [next] }, state).steps[0];
      steps.push(normalized);
      state = normalized;
    }
    if (!steps.length) return null;
    const final = steps[steps.length - 1];
    const label = final.formation === 'text' ? 'Particle lettering' : final.formation.charAt(0).toUpperCase() + final.formation.slice(1);
    return normalizePlan({
      title: steps.length > 1 ? steps.length + '-stage choreography' : label,
      say: steps.length > 1 ? 'Local command: ' + steps.length + ' stages queued.' : 'Local command applied.',
      steps
    }, current);
  }

  const api = Object.freeze({ defaults, formations, palettes, normalizePlan, interpret });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.SwarmCommands = api;
})(typeof window !== 'undefined' ? window : globalThis);
