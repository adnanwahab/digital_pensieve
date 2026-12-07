import { normalizeColor, validateActions } from './validation.js';

export const STORAGE_KEY = 'pensieve.voice-decorator.v2';
export const DEFAULT_STYLE = Object.freeze({ brightness: 1, saturation: 1, hue: 0, animationSpeed: 1, css: [], controls: {} });
export const emptyStyle = () => ({ ...DEFAULT_STYLE, css: [], controls: {} });

export function splitCommands(input) {
  const text = String(input || '').trim();
  if (!text || text.length > 6000) throw Error('Enter a command or a list under 6,000 characters.');
  const lines = text.split(/\r?\n|;|\s+(?:and\s+)?then\s+|\s+and\s+(?=(?:show|open|select|make|set|change|switch|undo|reset|reload|turn)\b)/i)
    .map(line => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);
  if (lines.length > 30) throw Error('Run up to 30 commands at a time.');
  return lines;
}

export function normalizeName(value) {
  return String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\.html?$/i, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function findPainting(query, items) {
  const name = normalizeName(query).replace(/^(?:the|a|an) /, '');
  if (!name) return { matches: [] };
  const exact = items.filter(item => normalizeName(item.path) === name || normalizeName(item.title) === name || normalizeName(item.path.split('/').pop()) === name);
  if (exact.length) return { item: exact.length === 1 ? exact[0] : undefined, matches: exact };
  const terms = name.split(' ');
  const matches = items.filter(item => terms.every(term => normalizeName(`${item.title} ${item.path}`).includes(term)));
  return { item: matches.length === 1 ? matches[0] : undefined, matches };
}

const color = value => { try { return normalizeColor(value.trim().replace(/[.!?]$/, '').replace(/\s+/g, '')); } catch { return null; } };
const number = value => {
  const n = Number.parseFloat(value);
  return value.includes('%') ? n / 100 : n;
};

/** A deterministic fast path: these operations need no model or network request. */
export function parseLocalCommand(input) {
  const text = String(input).trim().replace(/[.!?]+$/, '');
  const namedTarget = /\bmuseum\b/i.test(text) ? 'museum' : /\bgallery\b/i.test(text) ? 'gallery' : null;
  const targeted = action => namedTarget ? { ...action, target: namedTarget } : action;
  let m;
  if (/^(?:show|open|view|go to|back to|return to)?\s*(?:the\s+)?(?:museum|all paintings|museum view|museum view all paintings)$/i.test(text)) return { type: 'view', view: 'museum' };
  if (/^(?:show|open|view|go to)?\s*(?:the\s+)?(?:gallery|collection|painting grid|paintings grid|collection grid)$/i.test(text)) return { type: 'view', view: 'gallery' };
  if (/^(?:show|open|view)\s+(?:the\s+)?(?:selected|current|this)\s+painting$/i.test(text)) return { type: 'view', view: 'painting' };
  if (/^(?:next|previous|prev)\s+(?:painting|artwork|exhibit)$/i.test(text)) return { type: 'step', delta: /^next/i.test(text) ? 1 : -1 };
  if (/^undo(?: last(?: change| command)?)?$/i.test(text)) return { type: 'undo' };
  if (/^redo(?: last(?: change| command)?)?$/i.test(text)) return { type: 'redo' };
  if (/^(?:reset|restore)(?: (?:this|the|current))?(?: (?:view|painting|museum|changes|original))?$/i.test(text)) return { type: 'reset', ...( /museum/i.test(text) ? { target: 'museum' } : {}) };
  if (/^(?:reload|refresh)(?: (?:this|the|current))?(?: (?:preview|painting|museum|view))?$/i.test(text)) return { type: 'reload' };
  if ((m = text.match(/^(?:edit|repaint|redesign)\s+(?:(?:this|the|selected|current)\s+)?painting\s*[:,-]?\s+(.+)$/i)) || (m = text.match(/^\/(?:edit|add)\s+(.+)$/i))) return { type: 'code', instruction: m[1] };
  if ((m = text.match(/^(?:open|show|select|find|visit|go to)\s+(?:(?:the\s+)?(?:painting|artwork|exhibit)\s+)?[“"']?(.+?)[”"']?$/i))) return { type: 'select', query: m[1] };
  if ((m = text.match(/^(?:(?:set|use|switch to|change to|make it|make (?:the )?(?:museum|gallery|painting))\s+)?(?:a\s+)?(dark|light|warm|midnight|forest)(?:\s+(?:theme|mode))?$/i)) || (m = text.match(/^(?:set|change)\s+(?:the\s+)?(?:(?:museum|gallery)\s+)?theme\s+(?:to\s+)?(dark|light|warm|midnight|forest)$/i))) return targeted({ type: 'theme', value: m[1].toLowerCase() });
  if ((m = text.match(/^(?:make|set|change|paint)\s+(?:the\s+)?(?:(?:museum|gallery|painting)\s+)?(walls?|floor|background|accent)(?:\s+(?:color|colour))?\s+(?:to\s+)?(.+)$/i))) {
    const value = color(m[2]);
    if (value) return targeted({ type: /wall/i.test(m[1]) ? 'wallColor' : /floor/i.test(m[1]) ? 'floorColor' : m[1].toLowerCase(), value });
  }
  if ((m = text.match(/^(?:set|make|change|turn)\s+(?:the\s+)?(?:museum\s+)?(lights?|lighting|brightness|saturation|hue|animation speed|frame size|frames)(?:\s+(?:to|at))?\s+(-?\d+(?:\.\d+)?\s*%?)(?:\s*(?:x|times|degrees?))?$/i))) {
    const types = { light: 'lightIntensity', lights: 'lightIntensity', lighting: 'lightIntensity', brightness: 'brightness', saturation: 'saturation', hue: 'hue', 'animation speed': 'animationSpeed', 'frame size': 'frameScale', frames: 'frameScale' };
    return validateActions([{ type: types[m[1].toLowerCase()], value: number(m[2]) }])[0];
  }
  if (/^(?:pause|stop)\s+(?:css\s+)?animations?$/i.test(text)) return { type: 'animationSpeed', value: 0 };
  if (/^(?:resume|play)\s+(?:css\s+)?animations?$/i.test(text)) return { type: 'animationSpeed', value: 1 };
  if ((m = text.match(/^(?:set|change)\s+(.+?)\s+to\s+(.+)$/i))) return { type: 'control', name: m[1], value: m[2] };
  return null;
}

export function reduceStyle(style, action) {
  const next = { ...emptyStyle(), ...style, css: [...(style?.css || [])], controls: { ...(style?.controls || {}) } };
  if (action.type === 'css') {
    next.css.push(action.css);
    if (next.css.length > 30 || next.css.join('\n').length > 60000) throw Error('This draft has many style changes. Export it, then reset before adding more.');
  } else if (action.type === 'control') {
    next.controls[action.name] = action.value;
  } else next[action.type] = action.value;
  return next;
}

export function normalizeSavedState(value) {
  const result = {};
  if (!value || typeof value !== 'object' || Array.isArray(value)) return result;
  for (const [key, candidate] of Object.entries(value).slice(0, 100)) {
    if (!['museum', 'gallery'].includes(key) && !/^painting:.{1,250}$/.test(key)) continue;
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) continue;
    let state = emptyStyle();
    const actions = [];
    for (const [type, val] of Object.entries(candidate)) {
      if (type === 'css' && Array.isArray(val)) for (const css of val.slice(0,30)) actions.push({ type: 'css', css });
      else if (type === 'controls' && val && typeof val === 'object' && !Array.isArray(val)) for (const [name,v] of Object.entries(val).slice(0,40)) actions.push({type:'control',name,value:v});
      else if (type !== 'css' && type !== 'controls') actions.push({type,value:val});
    }
    try { for (const entry of actions) for (const action of validateActions([entry])) state = reduceStyle(state, action); result[key] = state; } catch { /* A corrupt draft must not prevent startup. */ }
  }
  return result;
}

/** One consumer, no dropped commands. A failure is surfaced but later commands still run. */
export function createCommandQueue(run, onChange = () => {}, onError = () => {}) {
  let pending = [], running = false, controller = null;
  const update = () => onChange({ pending: pending.length, running });
  async function drain() {
    if (running) return;
    running = true; update();
    while (pending.length) {
      const item = pending.shift(); controller = new AbortController(); update();
      try { await run(item, controller.signal); } catch (error) { onError(error, item); }
    }
    controller = null; running = false; update();
  }
  return {
    add(items) { if (pending.length + items.length > 60) throw Error('The queue is full. Wait for commands to finish.'); pending.push(...items); void drain(); },
    cancel() { pending = []; controller?.abort(); update(); },
    get busy() { return running; },
  };
}
