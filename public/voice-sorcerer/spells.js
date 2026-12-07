/**
 * Voice Sorcerer spell grammar.
 * Commands are interpreted locally; no language-model service is required.
 * Forms, elements, and forces compose instead of replacing the entire spell.
 */

export const initialState = Object.freeze({
  form: 'dragon',
  element: 'aether',
  force: 'none',
  frozen: false,
  burst: 0,
});

export const SPELLS = Object.freeze([
  { id: 'dragon', label: 'Dragon', phrase: 'form a dragon', description: 'Give the swarm wings, a tail, and a living silhouette.', kind: 'form' },
  { id: 'tornado', label: 'Tornado', phrase: 'summon a tornado', description: 'Conjure a spiral. Say “add a vortex” to twist another form.', kind: 'force' },
  { id: 'shield', label: 'Shield', phrase: 'shield', description: 'Gather particles into a protective spherical shell.', kind: 'form' },
  { id: 'freeze', label: 'Freeze', phrase: 'freeze', description: 'Crystallize the swarm and suspend its motion.', kind: 'motion' },
  { id: 'ignite', label: 'Ignite', phrase: 'ignite', description: 'Wake the particles with heat and rising turbulence.', kind: 'element' },
  { id: 'lightning', label: 'Lightning', phrase: 'lightning', description: 'Charge the swarm with electric flicker and jitter.', kind: 'element' },
  { id: 'galaxy', label: 'Galaxy', phrase: 'form a galaxy', description: 'Stretch the swarm into a luminous spiral galaxy.', kind: 'form' },
  { id: 'scatter', label: 'Scatter', phrase: 'scatter', description: 'Release an outward impulse and a repelling force.', kind: 'force' },
  { id: 'gather', label: 'Gather', phrase: 'gather', description: 'Draw the particles inward with an attractive force.', kind: 'force' },
  { id: 'thaw', label: 'Thaw', phrase: 'thaw', description: 'Restore motion and release the ice element.', kind: 'motion' },
  { id: 'reset', label: 'Reset', phrase: 'reset', description: 'Return to an uncharged dragon with no added force.', kind: 'motion' },
]);

export const COMBOS = Object.freeze([
  { id: 'storm-dragon', name: 'Storm dragon', recipe: 'Dragon + Vortex', description: 'A winged swarm bends around a spiraling wind.', command: 'reset, form a dragon, add a vortex' },
  { id: 'ember-dragon', name: 'Ember dragon', recipe: 'Dragon + Fire', description: 'Heat lifts glowing embers away from the dragon.', command: 'reset, form a dragon, ignite' },
  { id: 'plasma-dragon', name: 'Plasma dragon', recipe: 'Dragon + Lightning', description: 'Electric disturbances ripple through the wings.', command: 'reset, form a dragon, lightning' },
  { id: 'solar-aegis', name: 'Solar aegis', recipe: 'Shield + Fire', description: 'A protective shell shimmers with heated particles.', command: 'reset, shield, ignite' },
  { id: 'tesla-cage', name: 'Tesla cage', recipe: 'Shield + Lightning', description: 'Electric jitter crackles around a spherical barrier.', command: 'reset, shield, lightning' },
  { id: 'fire-whirl', name: 'Fire whirl', recipe: 'Tornado + Fire', description: 'Rising heat and rotation feed a luminous fire spiral.', command: 'reset, summon a tornado, ignite' },
  { id: 'crystal-vortex', name: 'Crystal vortex', recipe: 'Vortex + Freeze', description: 'A frozen spiral holds its motion in midair.', command: 'reset, summon a tornado, freeze' },
  { id: 'gravity-well', name: 'Gravity well', recipe: 'Galaxy + Gather', description: 'The spiral galaxy compresses toward its center.', command: 'reset, form a galaxy, gather' },
  { id: 'supernova', name: 'Supernova', recipe: 'Galaxy + Fire + Scatter', description: 'A fiery outward impulse breaks the galaxy apart.', command: 'reset, form a galaxy, ignite, scatter' },
  { id: 'crystal-aegis', name: 'Crystal aegis', recipe: 'Shield + Freeze', description: 'An icy barrier becomes a suspended sculpture.', command: 'reset, shield, freeze' },
]);

const combosById = new Map(COMBOS.map(combo => [combo.id, combo]));

/** Most specific combination wins when several recipes are active. */
function combinationFor(state) {
  const vortex = state.force === 'vortex' || state.form === 'tornado';
  let id;
  if (state.frozen && vortex) id = 'crystal-vortex';
  else if (state.form === 'shield' && state.element === 'ice') id = 'crystal-aegis';
  else if (state.form === 'galaxy' && state.element === 'fire' && state.force === 'repel') id = 'supernova';
  else if (state.form === 'galaxy' && state.force === 'attract') id = 'gravity-well';
  else if (state.form === 'shield' && state.element === 'fire') id = 'solar-aegis';
  else if (state.form === 'shield' && state.element === 'lightning') id = 'tesla-cage';
  else if (state.form === 'dragon' && state.element === 'lightning') id = 'plasma-dragon';
  else if (state.form === 'dragon' && state.element === 'fire') id = 'ember-dragon';
  else if (state.form === 'dragon' && vortex) id = 'storm-dragon';
  else if (vortex && state.element === 'fire') id = 'fire-whirl';
  return id ? combosById.get(id) : null;
}

const formNames = { dragon: 'Dragon', orb: 'Orb', shield: 'Shield', tornado: 'Tornado', galaxy: 'Galaxy' };
const elementNames = { aether: 'Aether', fire: 'Fire', ice: 'Ice', lightning: 'Lightning' };
const forceNames = { none: 'No added force', vortex: 'Vortex', repel: 'Repulsion', attract: 'Attraction' };

export function describeState(state = initialState) {
  const combo = combinationFor(state);
  const formName = formNames[state.form] || 'Swarm';
  const title = combo?.name || (state.frozen ? `Frozen ${formName.toLowerCase()}` : state.form === 'dragon' && state.element === 'aether' ? 'Aether dragon' : formName);
  const tags = [formName, elementNames[state.element] || 'Aether'];
  if (state.force !== 'none') tags.push(forceNames[state.force] || state.force);
  if (state.frozen) tags.push('Frozen');
  let subtitle;
  if (state.frozen) subtitle = 'Motion is suspended. Say “thaw” to bring the swarm back to life.';
  else if (combo) subtitle = combo.description;
  else if (state.form === 'dragon' && state.element === 'aether') subtitle = 'A million whispers. One living constellation.';
  else subtitle = 'Layer an element or a force onto this form to discover a new spell.';
  return { title, subtitle, tags };
}

// Matching operates on clauses so “do not freeze, ignite instead” can safely
// ignore the negated command and still honor the following affirmative one.
const negated = /\b(?:do not|don'?t|dont|never|not|without|no)\b/;
const patterns = [
  { id: 'reset', re: /\b(?:reset(?: (?:all|everything|the (?:spell|scene)))?|start over|clear all|clear spells)\b/g },
  { id: 'tornado-form', re: /\b(?:(?:summon|form|make|create|conjure)(?: me)?(?: a| an| the)? (?:tornado|twister|cyclone)|(?:tornado|twister|cyclone) form)\b/g },
  { id: 'dragon', re: /\b(?:dragon|drake|wyrm)\b/g },
  { id: 'orb', re: /\b(?:orb|sphere|ball)\b/g },
  { id: 'shield', re: /\b(?:shield|barrier|aegis|force ?field)\b/g },
  { id: 'tornado', re: /\b(?:tornado|vortex|twister|cyclone|whirlwind)\b/g },
  { id: 'galaxy', re: /\b(?:galaxy|nebula|cosmos|universe|starfield)\b/g },
  { id: 'scatter', re: /\b(?:scatter|repel|explode|explosion|burst|repulsion|push(?: away)?)\b/g },
  { id: 'gather', re: /\b(?:gather|attract|attraction|pull(?: together)?|gravity well)\b/g },
  { id: 'lightning', re: /\b(?:lightning|electric(?:ity)?|electrify|thunderbolt|zap|plasma)\b/g },
  { id: 'ignite', re: /\b(?:ignite|fire|flame(?:s)?|burn|inferno|heat)\b/g },
  { id: 'freeze', re: /\b(?:freeze|frozen|ice|frost|crystallize|crystallise|pause|halt)\b/g },
  { id: 'thaw', re: /\b(?:thaw|unfreeze|resume|melt|unpause|continue)\b/g },
  { id: 'calm', re: /\b(?:calm|clear (?:the )?(?:force|forces|wind)|still (?:the )?wind)\b/g },
  { id: 'aether', re: /\b(?:aether|ether|neutral|clear (?:the )?element)\b/g },
];

function parse(text) {
  const normalized = String(text || '').toLowerCase().replace(/[’‘]/g, "'");
  const clauses = normalized.split(/\b(?:then|and|but|plus)\b|[,;.!?+]/);
  const commands = [];
  for (const clause of clauses) {
    if (negated.test(clause)) continue;
    const matches = [];
    for (const { id, re } of patterns) {
      // matchAll clones the regex, keeping the parser repeatable across calls.
      for (const match of clause.matchAll(re)) {
        matches.push({ id, start: match.index, end: match.index + match[0].length });
      }
    }
    matches.sort((a, b) => a.start - b.start || b.end - a.end);
    let consumedUntil = -1;
    for (const match of matches) {
      if (match.start < consumedUntil) continue;
      commands.push(match.id);
      consumedUntil = match.end;
    }
  }
  return commands;
}

/** Pure reducer: the caller's previous state is never mutated. */
export function applyCommand(text, currentState = initialState) {
  const commands = parse(text);
  if (!commands.length) {
    return {
      recognized: false,
      state: currentState,
      title: 'Spell not recognized',
      message: 'Try “form a dragon”, “shield”, “summon a tornado”, “ignite”, or “freeze”.',
      spellIds: [],
      combo: null,
    };
  }

  let state = { ...currentState };
  const spellIds = [];
  for (const command of commands) {
    spellIds.push(command === 'tornado-form' ? 'tornado' : command);
    switch (command) {
      case 'reset':
        // burst is an event counter, so retain monotonicity across resets.
        state = { ...initialState, burst: state.burst || 0 };
        break;
      case 'dragon': case 'orb': case 'shield': case 'galaxy':
        state.form = command;
        break;
      case 'tornado-form':
        state.form = 'tornado';
        state.force = 'vortex';
        break;
      case 'tornado':
        state.force = 'vortex';
        break;
      case 'freeze':
        state.element = 'ice';
        state.frozen = true;
        break;
      case 'thaw':
        state.frozen = false;
        if (state.element === 'ice') state.element = 'aether';
        break;
      case 'ignite':
        state.element = 'fire';
        state.frozen = false;
        break;
      case 'lightning':
        state.element = 'lightning';
        state.frozen = false;
        break;
      case 'scatter':
        state.force = 'repel';
        state.burst = (state.burst || 0) + 1;
        break;
      case 'gather':
        state.force = 'attract';
        break;
      case 'calm':
        state.force = 'none';
        break;
      case 'aether':
        state.element = 'aether';
        state.frozen = false;
        break;
    }
  }
  const description = describeState(state);
  return {
    recognized: true,
    state,
    title: description.title,
    message: description.subtitle,
    spellIds: [...new Set(spellIds)],
    combo: combinationFor(state),
  };
}
