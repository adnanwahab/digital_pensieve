// A small state protocol, not code evaluation: the parent can change only these
// display properties and select a catalog painting. It cannot send scripts/URLs.
import { normalizeColor } from '../voice-decorator/validation.js';
export const MUSEUM_THEMES = Object.freeze({
  dark: { wall: '#1e292f', wing: '#1d272d', floor: '#ffffff', ceiling: '#121619', pilaster: '#24313a', fog: '#0b0f14', background: '#0a1426', sky: '#9db8ff', mode: 'moon' },
  light: { wall: '#d5d1c7', wing: '#cdc9be', floor: '#ffffff', ceiling: '#e2dfd8', pilaster: '#b9b3a5', fog: '#a5b4c5', background: '#bfd0e2', sky: '#fff2d5', mode: 'sun' },
  warm: { wall: '#73503d', wing: '#624636', floor: '#f5d9b3', ceiling: '#36291f', pilaster: '#8b664b', fog: '#1a100c', background: '#291b12', sky: '#ffd49b', mode: 'moon' },
  midnight: { wall: '#171d43', wing: '#141a37', floor: '#bcc9f4', ceiling: '#0a1027', pilaster: '#2e3561', fog: '#080d21', background: '#080d24', sky: '#91adff', mode: 'moon' },
  forest: { wall: '#294b3d', wing: '#243f34', floor: '#d9e7c6', ceiling: '#14261f', pilaster: '#3d6652', fog: '#0b1c15', background: '#102a21', sky: '#bce2ba', mode: 'moon' },
});
function color(value, fallback, name) {
  if (value == null) return fallback;
  let result;
  try { result = normalizeColor(value); }
  catch { throw new Error(`${name} must be a hex color or a supported color name.`); }
  if (/^#[a-f\d]{3}$/i.test(result)) result = '#' + [...result.slice(1)].map(c => c + c).join('');
  // The shared validator accepts standard CSS color names. Three.Color supports
  // that same set, including spoken names normalized to e.g. "midnightblue".
  return result;
}
function number(value, fallback, min, max, name) {
  if (value == null) return fallback;
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`${name} must be a finite number.`);
  return Math.max(min, Math.min(max, value));
}
export function normalizeMuseumState(input = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Museum state must be an object.');
  const theme = input.theme ?? 'dark';
  if (typeof theme !== 'string' || !Object.hasOwn(MUSEUM_THEMES, theme)) throw new Error('Choose dark, light, warm, midnight, or forest.');
  const palette = MUSEUM_THEMES[theme];
  return {
    theme,
    wallColor: color(input.wallColor, palette.wall, 'Wall color'),
    floorColor: color(input.floorColor, palette.floor, 'Floor color'),
    lightIntensity: number(input.lightIntensity, 1, .1, 3, 'Light intensity'),
    frameScale: number(input.frameScale, 1, .6, 1.5, 'Frame size'),
  };
}

export function installMuseumDecoratorBridge({ host = window, applyState, selectPainting, getSelection }) {
  let state = normalizeMuseumState();
  const parent = host.parent;
  const origin = host.location.origin;
  if (!parent || parent === host || !/^https?:\/\//.test(origin)) return { notifySelection() {}, dispose() {} };
  const post = message => parent.postMessage(message, origin);
  const notifySelection = painting => {
    if (typeof painting === 'string' && painting) post({ type: 'pensieve:decorator:selection', painting });
  };
  function receive(event) {
    if (event.source !== parent || event.origin !== origin) return;
    const data = event.data;
    if (!data || data.type !== 'pensieve:decorator' || typeof data.requestId !== 'string' || data.requestId.length > 160) return;
    try {
      const action = data.action;
      if (!action || typeof action !== 'object') throw new Error('Missing museum action.');
      let summary;
      if (action.type === 'apply' || action.type === 'reset') {
        // Replacement state: omitted fields reset instead of leaking old styles
        // into the next undo/redo snapshot.
        const next = normalizeMuseumState(action.type === 'reset' ? {} : action.state);
        applyState(next, MUSEUM_THEMES[next.theme]);
        state = next;
        summary = action.type === 'reset' ? 'Museum appearance reset.' : 'Museum appearance updated live.';
      } else if (action.type === 'select') {
        if (typeof action.painting !== 'string' || !action.painting || action.painting.length > 1024) throw new Error('Choose a catalog painting.');
        if (!selectPainting(action.painting)) throw new Error('That painting is not in the museum catalog.');
        summary = 'Selected ' + action.painting + '.';
      } else if (action.type === 'getState') {
        summary = 'Museum is ready.';
      } else throw new Error('Unsupported museum action.');
      post({ type: 'pensieve:decorator:result', requestId: data.requestId, ok: true, summary, state: { ...state }, painting: getSelection() || null });
    } catch (error) {
      post({ type: 'pensieve:decorator:result', requestId: data.requestId, ok: false, summary: 'Museum change was not applied.', error: error.message || String(error) });
    }
  }
  host.addEventListener('message', receive);
  post({ type: 'pensieve:decorator:ready', state: { ...state }, painting: getSelection() || null });
  return { notifySelection, dispose() { host.removeEventListener('message', receive); } };
}
