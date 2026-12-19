import * as THREE from './vendor/three.module.min.js';
import { Game, ABILITIES } from './core.js?v=4';
import { createWorld } from './world.js';
import { createCharacters } from './characters.js?v=4';
import { VoiceController, parseCommand } from './voice.js?v=3';
import { LocalVoiceController } from './local-voice.js?v=3';
import { cloneAtPoint, clonesInRectangle } from './selection.js?v=4';
import { GameAudio } from './audio.js';

const $ = id => document.getElementById(id);
const game = new Game();
const audio = new GameAudio();
const keys = new Set();
let started = false, helpWasPaused = false, toastTimer, bannerTimer;
let cameraYaw = 0, cameraPitch = .48, cameraDistance = 18, dragging = false;
let pointerGesture = null, assignMode = false, touchSelect = false;
let lastPointer = { x: 0, y: 0 }, touchMove = { x: 0, z: 0 }, jumpTouch = false, dashTouch = false;
let shake = 0, frameTime = 0, renderTime = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function toast(message, duration = 3000) {
  $('toast').textContent = message; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, duration);
}
function banner(message, color = '#7de9ed') {
  const el = $('cast-banner'); el.textContent = message; el.style.color = color;
  el.classList.add('show'); clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), 1350);
}
function command(action) {
  if (!action) { toast('Try “Rasengan”, “Shadow clones”, or “Alpha, flank”.'); return false; }
  if (!started) { toast('Enter the arena to begin casting.'); return false; }
  if (game.paused || game.won || game.lost) return false;
  if (action.type === 'cast') return game.cast(action.ability);
  if (action.type === 'selection') {
    if (action.action === 'clear') return game.clearSelection();
    return game.setGroup(action.action === 'all' ? 'all' : action.group);
  }
  if (action.type === 'control-group') {
    if (action.action === 'select') return game.selectControlGroup(action.slot);
    return game.assignControlGroup(action.slot, { append: action.action === 'add' });
  }
  if (action.type === 'order') {
    const group = !action.group || action.group === 'current' ? game.group : action.group;
    if (['all', 'alpha', 'bravo', 'charlie'].includes(group) && group !== game.group) game.setGroup(group);
    return game.setOrder(action.order, group);
  }
  return game.setGroup(action.group);
}
let voiceEngine = 'local', voiceWasPaused = false;
try { voiceEngine = localStorage.getItem('shadow-storm-voice-engine') === 'browser' ? 'browser' : 'local'; } catch {}
const voiceCallbacks = {
  onCommand: command,
  onTranscript: ({ text, matched }) => {
    $('voice-caption').textContent = `“${text}”${matched ? '' : ' · command not recognized'}`;
  },
  onState: ({ state, message, engine, code, progress }) => {
    if (engine !== voiceEngine) return;
    const active = state === 'listening';
    $('mic').classList.toggle('active', active); $('mic').setAttribute('aria-pressed', String(active));
    $('voice-label').textContent = active ? 'Listening…' : state === 'loading' ? 'Loading voice…' : state === 'starting' || state === 'reconnecting' ? 'Connecting…' : 'Voice off';
    $('intro-voice').textContent = active ? 'Voice casting enabled' : 'Enable voice casting';
    $('voice-caption').textContent = message;
    $('voice-setup-status').textContent = message;
    $('voice-download-progress').hidden = state !== 'loading';
    if (typeof progress === 'number') $('voice-download-progress').value = progress;
    if (state === 'error' || state === 'unavailable') {
      toast(message, 6500);
      if (engine === 'browser' && ['network', 'service-not-allowed', 'start-timeout', 'unsupported'].includes(code)) {
        $('voice-setup-explanation').textContent = 'This browser’s speech service is unavailable. On-device voice bypasses that service and keeps your audio on this device.';
        showVoiceSettings();
      }
    }
  },
};
const browserVoice = new VoiceController(voiceCallbacks);
const localVoice = new LocalVoiceController(voiceCallbacks);
function currentVoice() { return voiceEngine === 'local' ? localVoice : browserVoice; }
const voice = {
  stop() { browserVoice.stop(); localVoice.stop(); },
  toggle() {
    if (currentVoice().listening || currentVoice().loading || currentVoice()._wanted) return currentVoice().stop();
    if (voiceEngine === 'local' && !localVoice._model) { showVoiceSettings(); return; }
    return currentVoice().start();
  },
  get listening() { return currentVoice().listening; },
  get supported() { return currentVoice().supported; },
};
function showVoiceSettings() {
  if ($('voice-settings').hidden) { voiceWasPaused = game.paused; if (started) game.paused = true; }
  keys.clear(); $('voice-settings').hidden = false;
  $('start-local-voice').focus();
}
function closeVoiceSettings(cancelLoading = true) {
  if (cancelLoading && localVoice.loading) localVoice.stop();
  $('start-local-voice').disabled = false; $('start-browser-voice').disabled = false;
  $('voice-settings').hidden = true; if (started) game.paused = voiceWasPaused;
  if (started) $('arena').focus({ preventScroll: true });
}
async function chooseVoice(engine) {
  voice.stop(); voiceEngine = engine;
  try { localStorage.setItem('shadow-storm-voice-engine', engine); } catch {}
  $('start-local-voice').disabled = true; $('start-browser-voice').disabled = true;
  $('voice-setup-status').textContent = engine === 'local' ? 'Loading on-device voice…' : 'Connecting to browser speech…';
  try {
    const ready = await currentVoice().start();
    if (ready && (engine === 'browser' || localVoice.listening)) closeVoiceSettings(false);
  } finally { $('start-local-voice').disabled = false; $('start-browser-voice').disabled = false; }
}

const icons = {
  rasengan: '<circle cx="20" cy="20" r="13"/><path d="M12 12c16-7 22 11 10 16-10 4-16-9-8-13 7-4 14 6 7 9-5 2-7-4-3-5M8 23c1 9 13 14 20 5M13 7c7-5 19 0 20 8"/>',
  clones: '<path d="M13 33v-7c0-5 14-5 14 0v7M6 30v-7c0-3 4-5 7-4m21 11v-7c0-3-4-5-7-4"/><circle cx="20" cy="13" r="6"/><path d="M9 8a5 5 0 0 0 0 10m22-10a5 5 0 0 1 0 10"/>',
  shuriken: '<path d="m20 3 4 12 12-3-8 10 6 12-14-5-9 8 1-14-10-7 14-2Z"/><circle cx="20" cy="21" r="4"/>',
  substitution: '<path d="m12 12 17 17M10 15l5-5 19 19-5 5Z"/><path d="M5 23c-5-9 0-16 8-18m-2 24c3 7 13 8 19 4M21 5l-8-1 2 8m15 13 2 8 6-6"/>',
  henge: '<path d="M13 18c-4-14 17-17 17-3v10M13 18v9m2-11c0 11 11 11 11 0M14 14c5 2 9-2 10-5l4 7M10 35c1-11 20-11 21 0M16 23v5m8-5v5M17 18h1m5 0h1m-6 4h4"/><path d="m6 5 1 3 3 1-3 1-1 3-1-3-3-1 3-1Zm27 21 1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>',
  fireball: '<path d="M21 3c3 12 14 11 12 24-1 9-17 13-23 3-4-7 1-12 4-16 0 7 4 7 5 1 1-4-1-8 2-12Z"/><path d="M21 20c0 5-7 6-5 11 2 5 11 3 10-3-1-3-4-3-5-8Z"/>',
};
const colors = { rasengan: '#7de9ed', clones: '#ffb375', shuriken: '#d7e2e0', substitution: '#acd396', henge: '#d4b2f7', fireball: '#ff8053' };
for (const ability of Object.values(ABILITIES)) {
  const button = document.createElement('button'); button.className = 'skill';
  button.id = `skill-${ability.id}`; button.style.setProperty('--skill-color', colors[ability.id]);
  button.title = `${ability.key} · ${ability.description} ${ability.cost} chakra.`;
  button.setAttribute('aria-label', button.title);
  button.innerHTML = `<kbd>${ability.key}</kbd><svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[ability.id]}</svg><span class="skill-name">${ability.name}</span><span class="skill-cost">${ability.cost} CHAKRA</span><span class="cooldown-fill"></span><span class="cooldown-number"></span>`;
  button.addEventListener('click', () => game.cast(ability.id));
  $('skills').append(button);
}

let renderer, scene, camera, world, characters;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('arena'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(52, innerWidth / innerHeight, .1, 280);
  scene.add(new THREE.HemisphereLight(0xffe5c9, 0x5c7978, 2.3));
  const sun = new THREE.DirectionalLight(0xffd4a1, 3.5);
  sun.position.set(-28, 48, 18); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -58, right: 58, top: 58, bottom: -58, near: 1, far: 145 });
  sun.shadow.normalBias = .06; sun.shadow.bias = -.0003; scene.add(sun);
  world = createWorld(scene); characters = createCharacters(scene);
  camera.position.set(20, 11, 30); camera.lookAt(0, 2, 8);
  $('loading').hidden = true;
} catch (error) {
  $('loading').hidden = true; $('fallback').hidden = false;
  console.error('Unable to initialize the arena:', error);
}

function begin(restart = false) {
  if (!renderer) return;
  if (restart) game.reset();
  game.start(); started = true; keys.clear();
  cancelPointerSelection(); assignMode = false;
  $('intro').hidden = true; $('location').hidden = true; $('hud').hidden = false;
  $('ending').hidden = true; $('pause-screen').hidden = true; $('pause').hidden = false;
  $('pause').innerHTML = 'Pause <kbd>Esc</kbd>';
  $('help-panel').hidden = true; $('command-form').hidden = true;
  document.body.classList.remove('menu-open'); cameraYaw = 0;
  audio.unlock(); $('arena').focus({ preventScroll: true }); updateHUD();
}
function pause(value = !game.paused) {
  if (!started || game.won || game.lost) return;
  game.paused = value; keys.clear(); touchMove = { x: 0, z: 0 };
  cancelPointerSelection();
  $('pause-screen').hidden = !value; $('pause').textContent = value ? 'Resume' : 'Pause';
  if (value) { voice.stop(); $('resume').focus(); } else $('arena').focus({ preventScroll: true });
}
function showHelp() {
  helpWasPaused = game.paused; if (started) game.paused = true;
  keys.clear(); $('help-panel').hidden = false; $('close-help').focus();
}
function closeHelp() {
  $('help-panel').hidden = true; if (started) game.paused = helpWasPaused;
  $('help').focus();
}
function showEnding(won) {
  voice.stop(); keys.clear();
  $('ending-eyebrow').textContent = won ? 'RANK A · TRIAL COMPLETE' : 'YOUR STORY ISN’T OVER';
  $('ending-title').innerHTML = won ? 'A thousand shadows.<br>One shinobi.' : 'Even shadows<br>rise again.';
  $('ending-copy').textContent = won ? 'The scrolls are safe. The captain has fallen. Your shadows moved as one.' : 'The rogues got the upper hand. Try a defensive formation, keep moving, and substitute when the red circles appear.';
  const minutes = Math.floor(game.time / 60), seconds = Math.floor(game.time % 60).toString().padStart(2, '0');
  $('ending-stats').innerHTML = `<span><strong>${game.stats.kills}</strong>Rogues defeated</span><span><strong>${minutes}:${seconds}</strong>Trial time</span><span><strong>${game.stats.orders}</strong>Squad orders</span>`;
  $('ending').hidden = false; $('restart').focus(); if (won) audio.play('win');
}
game.onEvent = event => {
  if (event.type === 'cast') {
    audio.play(event.ability || 'summon');
    banner(event.ability ? ABILITIES[event.ability].name.toUpperCase() : 'SHADOW CLONE JUTSU', colors[event.ability] || '#ffb375');
    if (!reducedMotion) shake = event.ability === 'rasengan' ? .35 : .12;
  } else if (event.type === 'victory') showEnding(true);
  else if (event.type === 'defeat') showEnding(false);
  else if (event.type === 'damage') { audio.play('hit'); if (!reducedMotion) shake = .25; }
  else if (event.type === 'kill') audio.play('hit');
  else if (event.type === 'order') { audio.play('order'); toast(event.message); }
  else if (event.type === 'scroll') { audio.play('scroll'); banner('SCROLL RECOVERED', '#ffcc7a'); toast(event.message); }
  else if (event.type === 'boss') { audio.play('enemy'); banner(event.message.includes('defeated') ? 'CAPTAIN DEFEATED' : 'THE ROGUE CAPTAIN', '#ff8053'); toast(event.message, 5000); }
  else toast(event.message);
};

$('start').onclick = () => begin(); $('restart').onclick = () => begin(true); $('restart-pause').onclick = () => begin(true);
$('pause').onclick = () => pause(); $('resume').onclick = () => pause(false);
$('help').onclick = showHelp; $('close-help').onclick = closeHelp; $('help-done').onclick = closeHelp;
$('sound').onclick = () => { const enabled = audio.toggle(); $('sound-state').textContent = enabled ? 'on' : 'off'; $('sound').setAttribute('aria-pressed', String(enabled)); };
$('mic').onclick = () => voice.toggle(); $('intro-voice').onclick = showVoiceSettings;
$('voice-settings-toggle').onclick = showVoiceSettings;
$('close-voice-settings').onclick = () => closeVoiceSettings();
$('start-local-voice').onclick = () => chooseVoice('local');
$('start-browser-voice').onclick = () => chooseVoice('browser');
$('group').onchange = () => { game.setGroup($('group').value); updateHUD(); };
$('select-all-clones').onclick = () => { game.setGroup('all'); updateHUD(); };
$('clear-clone-selection').onclick = () => { game.clearSelection(); updateHUD(); };
$('assign-control-group').onclick = () => { assignMode = !assignMode; updateHUD(); };
$('selection-mode').onclick = () => {
  touchSelect = !touchSelect;
  $('selection-mode').setAttribute('aria-pressed', String(touchSelect));
  $('selection-mode').textContent = touchSelect ? 'Touch: select' : 'Touch: orbit';
};
for (let slot = 1; slot <= 9; slot++) {
  const button = document.createElement('button'); button.className = 'control-group-slot'; button.dataset.slot = slot;
  button.innerHTML = `<strong>${slot}</strong><span>—</span>`;
  button.onclick = event => {
    if (assignMode || event.shiftKey) { if (game.assignControlGroup(slot, { append: event.altKey })) assignMode = false; }
    else game.selectControlGroup(slot);
    updateHUD();
  };
  $('control-group-slots').append(button);
}
document.querySelectorAll('[data-order]').forEach(button => button.onclick = () => { game.setOrder(button.dataset.order); updateHUD(); });
$('command-toggle').onclick = () => { $('command-form').hidden = !$('command-form').hidden; keys.clear(); if (!$('command-form').hidden) $('command-text').focus(); };
$('command-form').onsubmit = event => {
  event.preventDefault(); const text = $('command-text').value;
  $('voice-caption').textContent = `“${text}”`; command(parseCommand(text)); $('command-text').value = '';
  $('command-form').hidden = true; $('arena').focus({ preventScroll: true }); updateHUD();
};
const shortcuts = { Digit1: 'rasengan', Digit2: 'clones', Digit3: 'shuriken', Digit4: 'substitution', Digit5: 'henge', Digit6: 'fireball', KeyE: 'rasengan', KeyQ: 'clones', KeyR: 'shuriken', KeyF: 'substitution', KeyT: 'henge', KeyC: 'fireball' };
addEventListener('keydown', event => {
  const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  if (event.code === 'Escape') {
    event.preventDefault(); if (!$('voice-settings').hidden) closeVoiceSettings();
    else if (!$('help-panel').hidden) closeHelp();
    else if (!$('command-form').hidden) { $('command-form').hidden = true; $('arena').focus(); }
    else pause(); return;
  }
  if (!$('voice-settings').hidden) return;
  if (typing) return;
  if (event.key === '?') { event.preventDefault(); showHelp(); return; }
  if (!started) { if (event.code === 'Enter' && !event.repeat) begin(); return; }
  if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  const slot = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
  if (slot && (event.ctrlKey || event.metaKey || event.altKey)) {
    event.preventDefault();
    if (!event.repeat && !game.paused) {
      if (event.ctrlKey || event.metaKey) game.assignControlGroup(slot, { append: event.shiftKey });
      else game.selectControlGroup(slot, { additive: event.shiftKey });
      updateHUD();
    }
    return;
  }
  keys.add(event.code);
  if (!event.repeat && !game.paused) {
    if (shortcuts[event.code]) game.cast(shortcuts[event.code]);
    if (event.code === 'Tab') game.cycleTarget();
  }
});
addEventListener('keyup', event => keys.delete(event.code));
addEventListener('blur', () => { keys.clear(); touchMove = { x: 0, z: 0 }; cancelPointerSelection(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && started && !game.paused && !game.won && !game.lost) pause(true); });
const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
function cancelPointerSelection() {
  pointerGesture = null; dragging = false; $('selection-box').hidden = true;
}
$('arena').addEventListener('contextmenu', event => event.preventDefault());
$('arena').addEventListener('pointerdown', event => {
  if (!started || game.paused || game.won || game.lost || ![0, 1, 2].includes(event.button)) return;
  const orbit = event.button !== 0 || event.altKey || event.pointerType === 'touch' && !touchSelect;
  dragging = orbit; lastPointer = { x: event.clientX, y: event.clientY };
  pointerGesture = { start: { ...lastPointer }, end: { ...lastPointer }, orbit, additive: event.shiftKey, toggle: event.ctrlKey || event.metaKey, moved: false };
  $('arena').setPointerCapture(event.pointerId); $('arena').focus({ preventScroll: true });
});
$('arena').addEventListener('pointermove', event => {
  if (!pointerGesture || !started || game.paused) return;
  pointerGesture.end = { x: event.clientX, y: event.clientY };
  if (Math.hypot(event.clientX - pointerGesture.start.x, event.clientY - pointerGesture.start.y) > 5) pointerGesture.moved = true;
  if (pointerGesture.orbit) {
    cameraYaw -= (event.clientX - lastPointer.x) * .006;
    cameraPitch = THREE.MathUtils.clamp(cameraPitch + (event.clientY - lastPointer.y) * .004, .18, .95);
  } else if (pointerGesture.moved) {
    const box = $('selection-box'); box.hidden = false;
    box.style.left = Math.min(event.clientX, pointerGesture.start.x) + 'px';
    box.style.top = Math.min(event.clientY, pointerGesture.start.y) + 'px';
    box.style.width = Math.abs(event.clientX - pointerGesture.start.x) + 'px';
    box.style.height = Math.abs(event.clientY - pointerGesture.start.y) + 'px';
  }
  lastPointer = { x: event.clientX, y: event.clientY };
});
$('arena').addEventListener('pointerup', event => {
  const gesture = pointerGesture; cancelPointerSelection();
  if (!gesture || !started || game.paused || !camera || !characters) return;
  if (gesture.orbit && gesture.moved) return;
  const end = { x: event.clientX, y: event.clientY }, viewport = $('arena').getBoundingClientRect();
  if (!gesture.orbit && gesture.moved) {
    game.selectClones(clonesInRectangle(game.clones, camera, viewport, gesture.start, end), { additive: gesture.additive, toggle: gesture.toggle });
    updateHUD(); return;
  }
  pointer.set(event.clientX / innerWidth * 2 - 1, -(event.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointer, camera);
  const found = raycaster.intersectObjects(characters.getEnemyMeshes(), true).find(hit => hit.object.userData.enemyId != null);
  if (found && !gesture.additive && !gesture.toggle) game.targetId = found.object.userData.enemyId;
  else {
    const clone = cloneAtPoint(game.clones, camera, viewport, end);
    if (clone !== null) game.selectClones([clone], { additive: gesture.additive, toggle: gesture.toggle });
    else if (!gesture.orbit && !gesture.additive && !gesture.toggle) game.clearSelection();
  }
  updateHUD();
});
$('arena').addEventListener('pointercancel', cancelPointerSelection);
$('arena').addEventListener('wheel', event => { event.preventDefault(); cameraDistance = THREE.MathUtils.clamp(cameraDistance + event.deltaY * .015, 10, 35); }, { passive: false });
$('arena').addEventListener('webglcontextlost', event => { event.preventDefault(); if (started) pause(true); $('fallback').hidden = false; $('fallback-message').textContent = 'The graphics context was interrupted. Reload to return to the arena.'; });
const joystick = $('joystick');
function moveStick(event) {
  const rect = joystick.getBoundingClientRect(); const dx = event.clientX - rect.left - rect.width / 2, dy = event.clientY - rect.top - rect.height / 2;
  const len = Math.hypot(dx, dy), limit = 29, scale = len > limit ? limit / len : 1;
  $('stick').style.transform = `translate(${dx * scale}px,${dy * scale}px)`;
  touchMove = { x: dx * scale / limit, z: dy * scale / limit };
}
joystick.addEventListener('pointerdown', event => { joystick.setPointerCapture(event.pointerId); moveStick(event); });
joystick.addEventListener('pointermove', event => { if (joystick.hasPointerCapture(event.pointerId)) moveStick(event); });
for (const type of ['pointerup', 'pointercancel']) joystick.addEventListener(type, () => { touchMove = { x: 0, z: 0 }; $('stick').style.transform = ''; });
for (const [id, setter] of [['touch-jump', v => jumpTouch = v], ['touch-dash', v => dashTouch = v]]) {
  $(id).addEventListener('pointerdown', event => { $(id).setPointerCapture(event.pointerId); setter(true); });
  for (const type of ['pointerup', 'pointercancel']) $(id).addEventListener(type, () => setter(false));
}

let lastQuest = '';
function updateHUD() {
  const p = game.player;
  $('hp').value = p.hp; $('hp-text').textContent = `${Math.ceil(p.hp)} / ${p.maxHp}`;
  $('chakra').value = p.chakra; $('chakra-text').textContent = `${Math.floor(p.chakra)} / ${p.maxChakra}`;
  $('player-mode').textContent = p.henge ? '· Disguised' : p.invulnerable > .1 ? '· Evading' : p.moving ? '· Moving' : '· Ready';
  $('clone-count').textContent = game.clones.filter(c => c.alive).length.toLocaleString();
  for (const group of ['alpha', 'bravo', 'charlie']) $(group + '-count').textContent = game.clones.filter(c => c.alive && c.group === group).length;
  $('group').value = game.group; $('current-order').textContent = game.order;
  const selected = game.selectedClones.length;
  $('selected-clone-count').textContent = selected.toLocaleString();
  $('selection-target').textContent = game.activeControlGroup ? `Control group ${game.activeControlGroup}` : game.group === 'selected' ? 'Mouse selection' : game.group === 'all' ? 'All shadows' : `Squad ${game.group}`;
  $('selected-option').textContent = `Selected clones · ${selected.toLocaleString()}`;
  $('assign-control-group').classList.toggle('selected', assignMode);
  $('assign-control-group').setAttribute('aria-pressed', String(assignMode));
  $('assign-control-group').textContent = assignMode ? 'Choose a slot…' : 'Assign group';
  $('control-group-tip').textContent = assignMode ? 'Click a numbered slot to save this selection.' : 'Ctrl + 1–9 assign · Alt + 1–9 recall';
  for (const button of $('control-group-slots').children) {
    const slot = button.dataset.slot, count = game.controlGroups[slot].length;
    button.querySelector('span').textContent = count || '—';
    button.classList.toggle('filled', count > 0); button.classList.toggle('active', game.activeControlGroup === slot);
    button.setAttribute('aria-pressed', String(game.activeControlGroup === slot));
    button.setAttribute('aria-label', `Control group ${slot}, ${count} clones. ${assignMode ? 'Assign current selection' : 'Recall group; Shift click to assign'}.`);
    button.title = `Group ${slot} · ${count} clones. Click to recall, Shift-click to assign.`;
  }
  document.querySelectorAll('[data-order]').forEach(button => button.classList.toggle('selected', button.dataset.order === game.order));
  const quest = JSON.stringify(game.quest.steps);
  if (quest !== lastQuest) {
    lastQuest = quest; $('quest-steps').replaceChildren(...game.quest.steps.map(step => {
      const li = document.createElement('li'); li.textContent = step.label; li.className = step.done ? 'done' : ''; return li;
    }));
  }
  $('quest-progress').textContent = `${game.quest.progress} / ${game.quest.total}`;
  $('quest-description').textContent = game.scrolls.every(s => s.collected) ? 'The captain awaits. Bring your shadows together.' : 'Follow the golden scrolls on your map.';
  for (const [id, ability] of Object.entries(ABILITIES)) {
    const button = $('skill-' + id), cooldown = game.cooldowns[id];
    button.classList.toggle('cooling', cooldown > 0); button.disabled = cooldown > 0 || game.paused;
    button.querySelector('.cooldown-fill').style.height = `${cooldown / ability.cooldown * 100}%`;
    button.querySelector('.cooldown-number').textContent = cooldown > 0 ? cooldown.toFixed(cooldown < 1 ? 1 : 0) : '';
    button.style.opacity = p.chakra < ability.cost && cooldown <= 0 ? '.5' : '1';
  }
  const target = game.target; $('target').hidden = !target;
  if (target) { $('target-name').textContent = target.boss ? 'ROGUE CAPTAIN' : 'ROGUE SHINOBI'; $('target-hp').max = target.maxHp; $('target-hp').value = target.hp; }
  drawMap();
}
const map = $('minimap').getContext('2d');
function drawMap() {
  const size = 180, center = size / 2, scale = 1.45;
  map.clearRect(0, 0, size, size); map.strokeStyle = '#bee6d52a'; map.lineWidth = 1;
  for (const radius of [25, 50, 75]) { map.beginPath(); map.arc(center, center, radius, 0, Math.PI * 2); map.stroke(); }
  map.beginPath(); map.moveTo(90, 10); map.lineTo(90, 170); map.moveTo(10, 90); map.lineTo(170, 90); map.stroke();
  map.font = '9px Instrument'; map.fillStyle = '#e1ece0aa'; map.textAlign = 'center'; map.fillText('N', 90, 13);
  for (const clone of game.clones) {
    if (!clone.alive) continue;
    const selected = game.selectedCloneIds.has(clone.id);
    map.fillStyle = selected ? '#bafff0' : clone.group === 'alpha' ? '#7de9ed55' : clone.group === 'bravo' ? '#d4b2f755' : '#fdd28d55';
    map.fillRect(center + clone.x * scale, center + clone.z * scale, selected ? 1.8 : 1.3, selected ? 1.8 : 1.3);
  }
  for (const scroll of game.scrolls) if (!scroll.collected) {
    const x = center + scroll.x * scale, y = center + scroll.z * scale;
    map.fillStyle = '#ffce73'; map.save(); map.translate(x, y); map.rotate(Math.PI / 4); map.fillRect(-3, -3, 6, 6); map.restore();
  }
  for (const enemy of game.enemies) if (enemy.hp > 0) {
    map.fillStyle = enemy.boss ? '#ff4f57' : '#ff8c7e'; map.beginPath(); map.arc(center + enemy.x * scale, center + enemy.z * scale, enemy.boss ? 4 : 2.5, 0, Math.PI * 2); map.fill();
  }
  const p = game.player; map.save(); map.translate(center + p.x * scale, center + p.z * scale); map.rotate(-p.yaw);
  map.fillStyle = '#ffffff'; map.strokeStyle = '#152b31'; map.lineWidth = 1.5; map.beginPath(); map.moveTo(0, 6); map.lineTo(-4, -4); map.lineTo(0, -2); map.lineTo(4, -4); map.closePath(); map.fill(); map.stroke(); map.restore();
}
const cameraTarget = new THREE.Vector3(), cameraPosition = new THREE.Vector3();
let previous = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  if (!renderer || !characters) return;
  const dt = Math.min((now - previous) / 1000, .05); previous = now; renderTime += dt;
  if (started && !game.paused && !game.won && !game.lost) {
    const mx = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) + touchMove.x;
    const mz = (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0) - (keys.has('KeyW') || keys.has('ArrowUp') ? 1 : 0) + touchMove.z;
    game.update(dt, { x: mx * Math.cos(cameraYaw) + mz * Math.sin(cameraYaw), z: -mx * Math.sin(cameraYaw) + mz * Math.cos(cameraYaw), jump: keys.has('Space') || jumpTouch, dash: keys.has('ShiftLeft') || keys.has('ShiftRight') || dashTouch });
  }
  const time = started ? game.time : renderTime;
  if (!game.paused) { world.update(dt, time); characters.update(game, dt, time, !started); }
  if (started) {
    const p = game.player;
    cameraTarget.set(p.x, 1.5 + p.y * .35, p.z);
    cameraPosition.set(p.x + Math.sin(cameraYaw) * cameraDistance * Math.cos(cameraPitch), 1.5 + cameraDistance * Math.sin(cameraPitch) + p.y * .4, p.z + Math.cos(cameraYaw) * cameraDistance * Math.cos(cameraPitch));
    camera.position.lerp(cameraPosition, 1 - Math.exp(-dt * 7)); camera.lookAt(cameraTarget);
  } else {
    const turn = reducedMotion ? 0 : Math.sin(time * .12) * 2;
    camera.position.set(20 + turn, 10.5, 31); camera.lookAt(-1, 1.8, 6);
  }
  if (shake > 0) {
    shake = Math.max(0, shake - dt); camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake;
  }
  renderer.render(scene, camera); frameTime += dt;
  if (frameTime > .1) { if (started) updateHUD(); frameTime = 0; }
}
if (renderer) requestAnimationFrame(frame);
addEventListener('resize', () => {
  if (!renderer) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight);
});
addEventListener('pagehide', () => voice.stop());
// Useful to inspect a local run without changing the combat simulation.
window.shadowStorm = { game, voice, command, cast: id => game.cast(id), snapshot: () => game.snapshot(), renderStats: () => ({ ...renderer?.info.render }), voiceEngine: () => voiceEngine };
