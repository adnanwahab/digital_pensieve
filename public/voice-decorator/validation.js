// Shared boundary validation for model responses and restored browser drafts.
// These are visual operations, never JavaScript to evaluate in a trusted frame.
export const THEMES = Object.freeze(['dark', 'light', 'warm', 'midnight', 'forest']);
export const MAX_DRAFT_CHARS = 200000;
export const ACTION_LIMITS = Object.freeze({
  brightness: [0.2, 3], saturation: [0, 3], hue: [-360, 360],
  animationSpeed: [0, 4], lightIntensity: [0.1, 3], frameScale: [0.6, 1.5]
});
const COLORS = new Set(('black white red green blue yellow orange purple pink cyan magenta teal navy gold silver gray grey ' +
  'brown coral salmon tomato violet indigo lime olive maroon aqua fuchsia turquoise beige ivory snow wheat ' +
  'lavender plum orchid khaki crimson chocolate sienna tan skyblue steelblue royalblue dodgerblue midnightblue ' +
  'darkblue lightblue darkgreen lightgreen forestgreen seagreen springgreen darkred lightcoral darkorange ' +
  'darkgray darkgrey lightgray lightgrey dimgray dimgrey slategray slategrey lightslategray lightslategrey ' +
  'slateblue darkslateblue darkslategray darkslategrey rebeccapurple hotpink deeppink lightpink palegoldenrod ' +
  'darkgoldenrod goldenrod whitesmoke aliceblue mintcream honeydew lemonchiffon peachpuff papayawhip').split(' '));
const plain = value => !!value && typeof value === 'object' && !Array.isArray(value);

export function normalizeColor(value) {
  if (typeof value !== 'string') throw new Error('Use a hex color or a supported color name.');
  // Speech recognizers separate compound CSS names: "midnight blue", "light-grey".
  const color = value.trim().toLowerCase().replace(/[\s-]+/g, '');
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/.test(color) || COLORS.has(color)) return color;
  throw new Error('Use a hex color or a supported color name.');
}

export function validateCss(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 12000) {
    throw new Error('A CSS update must contain 1–12,000 characters.');
  }
  // Removing comments before inspecting identifiers catches u/**/rl(...).
  // Escapes and at-rules are intentionally excluded from this live-style format.
  const css = value.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  if (/[/][*]|[*][/]|[\\@<\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(css)
      || /(?:url|image-set|image|src|paint|expression)\s*\(/i.test(css)
      || /(?:behavior\s*:|-moz-binding|javascript\s*:|https?\s*:|data\s*:|blob\s*:|file\s*:|\/\/)/i.test(css)) {
    throw new Error('Live CSS cannot load URLs, contain imports, escapes, markup or executable expressions.');
  }
  const stack = [];
  let quote = '', blocks = 0;
  for (const char of css) {
    if (quote) { if (char === quote) quote = ''; continue; }
    if (char === '"' || char === "'") { quote = char; continue; }
    if ('{(['.includes(char)) { stack.push(char); if (char === '{') blocks++; }
    else if ('})]'.includes(char)) {
      const opening = { '}': '{', ')': '(', ']': '[' }[char];
      if (stack.pop() !== opening) throw new Error('The CSS update contains unbalanced punctuation.');
    }
  }
  if (quote || stack.length || !blocks) throw new Error('The CSS update must contain complete, balanced rules.');
  return css;
}

function validateControl(action, controls) {
  if (typeof action.name !== 'string' || !action.name.trim() || action.name.length > 100
      || !['string', 'number', 'boolean'].includes(typeof action.value)
      || (typeof action.value === 'number' && !Number.isFinite(action.value))
      || (typeof action.value === 'string' && action.value.length > 200)) {
    throw new Error('The painting control update is invalid.');
  }
  const name = action.name.trim();
  if (controls) {
    const matches = controls.filter(control => control.name === name);
    if (matches.length !== 1) throw new Error('Choose a named control exposed by this painting.');
    const control = matches[0];
    if (control.type === 'checkbox' && typeof action.value !== 'boolean') throw new Error('A checkbox needs true or false.');
    if (['range', 'number'].includes(control.type)) {
      if (typeof action.value !== 'number' || (Number.isFinite(control.min) && action.value < control.min)
          || (Number.isFinite(control.max) && action.value > control.max)) throw new Error('The control value is outside its range.');
    }
    if (control.type === 'select' && !control.options?.some(option => String(plain(option) ? option.value : option) === String(action.value))) {
      throw new Error('Choose an existing control option.');
    }
    if (control.type === 'color' && (typeof action.value !== 'string' || !/^#[0-9a-f]{6}$/i.test(action.value))) {
      throw new Error('A color input needs a six-digit hex color.');
    }
  }
  return { type: 'control', name, value: action.value };
}

export function validateActions(actions, { target, controls, allowDraft = false } = {}) {
  if (!Array.isArray(actions) || actions.length > 20) throw new Error('A command may contain at most 20 visual updates.');
  return actions.map(action => {
    if (!plain(action) || typeof action.type !== 'string') throw new Error('Invalid visual update.');
    const { type, value } = action;
    if (type === 'theme') {
      if (!THEMES.includes(value)) throw new Error('Unknown theme.');
      return { type, value };
    }
    if (['background', 'accent', 'wallColor', 'floorColor'].includes(type)) {
      if (target && target !== 'museum' && ['wallColor', 'floorColor'].includes(type)) throw new Error('Walls and floors belong to the museum view.');
      return { type, value: normalizeColor(value) };
    }
    if (Object.hasOwn(ACTION_LIMITS, type)) {
      if (target && target !== 'museum' && ['lightIntensity', 'frameScale'].includes(type)) throw new Error('Lights and frame sizes belong to the museum view.');
      const [min, max] = ACTION_LIMITS[type];
      if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) throw new Error(`${type} must be between ${min} and ${max}.`);
      return { type, value };
    }
    if (type === 'control') return validateControl(action, controls);
    if (type === 'css') return { type, css: validateCss(action.css) };
    if (type === 'draft' && allowDraft) {
      if (typeof action.html !== 'string' || !action.html.trim() || action.html.length > MAX_DRAFT_CHARS
          || typeof action.painting !== 'string' || !action.painting || action.painting.length > 240
          || action.painting.startsWith('/') || action.painting.includes('\\')
          || action.painting.split('/').some(part => !part || part === '.' || part === '..')
          || !/\.html?$/i.test(action.painting)) throw new Error('Invalid painting draft.');
      return { type, html: action.html, painting: action.painting, summary: String(action.summary || '').slice(0, 600) };
    }
    throw new Error(`Unsupported visual update: ${type}.`);
  });
}
