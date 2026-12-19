import { validateSimulationOptions } from './simulation.js';
import { validateId } from './db-schema.js';

export const HELP_TEXT = `PENSIEVE COMMANDS

pensieve worlds list
pensieve simulate --seed 42 --runs 100 --years 10
pensieve compare baseline flood-policy
pensieve memories search "gravity"
pensieve remember "A thought worth keeping"
pensieve open experiment-42
pensieve export experiment-42
pensieve export collection
pensieve import
pensieve sync connect
pensieve sync
pensieve storage
pensieve persist
pensieve offline
pensieve clear
pensieve help

The "pensieve" prefix is optional. Simulations accept 1–1000 futures,
1–30 years, and an integer seed from 0 to 4294967295.

You can also say:
“run 100 futures”
“compare those two futures”
“search memories for gravity”
“remember I want to try lower gravity”
“connect folder” or “sync my collection”

Every command uses the same operations as the buttons. This terminal
runs Pensieve commands; it does not execute shell commands or scripts.`;

function normalizeInput(input) {
  if (typeof input !== 'string') throw new TypeError('Enter a command as text.');
  if (input.length > 4096) throw new RangeError('Commands can contain at most 4096 characters.');
  return input.normalize('NFC')
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u00a0/g, ' ')
    .trim();
}

/** Small tokenizer, not a shell: no expansion, substitution, or evaluation. */
function tokenize(input) {
  const tokens = [];
  let value = '', quote = '', active = false;
  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (char === '\\') {
      const next = input[i + 1];
      if (next != null && (next === '\\' || next === '"' || next === "'" || (!quote && /\s/.test(next)))) {
        value += next; active = true; i++; continue;
      }
      value += char; active = true; continue;
    }
    if (quote) {
      if (char === quote) quote = '';
      else value += char;
      continue;
    }
    // Apostrophes inside ordinary words are text, e.g. "remember don't forget".
    if (char === '"' || (char === "'" && (!active || value.endsWith('=')))) {
      quote = char; active = true; continue;
    }
    if (/\s/.test(char)) {
      if (active) { tokens.push(value); value = ''; active = false; }
    } else { value += char; active = true; }
  }
  if (quote) throw new SyntaxError('Unclosed quote. Close the quoted text and try again.');
  if (active) tokens.push(value);
  return tokens;
}

function exact(tokens, variants, result) {
  const phrase = tokens.map(token => token.toLowerCase()).join(' ');
  return variants.includes(phrase) ? result : null;
}

function requiredText(tokens, start, label) {
  const value = tokens.slice(start).join(' ').trim();
  if (!value) throw new Error(`${label} needs some text.`);
  return value;
}

function exportIdentifier(value) {
  try {
    validateId(value);
  } catch {
    throw new Error('Use an experiment identifier such as experiment-42, or collection.');
  }
  return value.toLowerCase() === 'collection' ? 'collection' : value;
}

function simulate(overrides, defaults) {
  const values = validateSimulationOptions({
    seed: defaults?.seed ?? 42,
    runs: defaults?.runs ?? 100,
    years: defaults?.years ?? 10,
    ...overrides,
  });
  return { type: 'simulate', ...values };
}

function parseSimulationFlags(tokens, defaults) {
  const overrides = {};
  for (let index = 1; index < tokens.length; index++) {
    const match = /^--(seed|runs|years)(?:=(.*))?$/i.exec(tokens[index]);
    if (!match) throw new Error(`Unknown simulation argument "${tokens[index]}". Use --seed, --runs, or --years.`);
    const key = match[1].toLowerCase();
    if (Object.hasOwn(overrides, key)) throw new Error(`Provide --${key} only once.`);
    const raw = match[2] == null ? tokens[++index] : match[2];
    if (raw == null || !/^-?\d+$/.test(raw)) throw new Error(`--${key} requires a whole number.`);
    overrides[key] = Number(raw);
  }
  return simulate(overrides, defaults);
}

function compare(tokens) {
  const phrase = tokens.slice(1).map(token => token.toLowerCase()).join(' ')
    .replace(/flood\s+policy/g, 'flood-policy')
    .replace(/\s+(?:and|with|versus|vs\.?|to)\s+/g, ' ');
  if (!phrase || ['those two futures', 'the two futures', 'two futures', 'worlds', 'the worlds'].includes(phrase)) {
    return { type: 'compare', left: 'baseline', right: 'flood-policy' };
  }
  const worlds = phrase.split(/\s+/);
  if (worlds.length !== 2 || worlds.some(world => !['baseline', 'flood-policy'].includes(world)) || worlds[0] === worlds[1]) {
    throw new Error('Compare two different worlds: baseline and flood-policy.');
  }
  return { type: 'compare', left: worlds[0], right: worlds[1] };
}

/** Turn a typed or spoken instruction into a validated application action. */
export function parseCommand(input, defaults = {}) {
  const normalized = normalizeInput(input);
  const prefixed = /^pensieve(?:\s|$)/i.test(normalized);
  const body = normalized.replace(/^pensieve(?:\s+|$)/i, '').trim();
  if (!body) return { type: 'help' };
  // Dictation adds sentence punctuation; literal CLI flags retain strict parsing.
  const isTextCommand = /^(?:remember|search|memories\s+search)(?:\s|$)/i.test(body);
  const command = !prefixed && !body.includes('--') && !isTextCommand && body !== '?'
    ? body.replace(/[.!?]+$/, '').trim() : body;
  const tokens = tokenize(command);
  const lower = tokens.map(token => token.toLowerCase());
  const verb = lower[0];

  const simple =
    exact(tokens, ['help', '?', 'commands', 'show commands'], { type: 'help' }) ||
    exact(tokens, ['worlds', 'worlds list', 'list worlds', 'show worlds', 'show my worlds'], { type: 'worlds' }) ||
    exact(tokens, ['storage', 'storage status', 'show storage', 'show storage usage'], { type: 'storage' }) ||
    exact(tokens, ['persist', 'storage persist', 'protect storage', 'keep on this device'], { type: 'persist' }) ||
    exact(tokens, ['offline', 'make available offline', 'download offline app', 'cache app'], { type: 'offline' }) ||
    exact(tokens, ['clear', 'clear terminal'], { type: 'clear' }) ||
    exact(tokens, ['import', 'import collection', 'import my collection'], { type: 'import' }) ||
    exact(tokens, ['sync connect', 'sync-connect', 'connect folder', 'connect a folder', 'connect sync folder'], { type: 'sync-connect' }) ||
    exact(tokens, ['sync', 'sync collection', 'sync my collection', 'synchronize my collection'], { type: 'sync' });
  if (simple) return simple;

  if (verb === 'remember') return { type: 'remember', text: requiredText(tokens, 1, 'Remember') };
  if (verb === 'memories' && lower[1] === 'search') return { type: 'search', query: requiredText(tokens, 2, 'Memory search') };
  if (verb === 'search') {
    if (lower[1] === 'memories') {
      return { type: 'search', query: requiredText(tokens, lower[2] === 'for' ? 3 : 2, 'Memory search') };
    }
    return { type: 'search', query: requiredText(tokens, 1, 'Memory search') };
  }
  if (verb === 'compare') return compare(tokens);
  if (verb === 'open') {
    if (tokens.length !== 2) throw new Error('Open accepts one saved experiment identifier, such as experiment-42.');
    return { type: 'open', id: exportIdentifier(tokens[1]) };
  }
  if (verb === 'export') {
    if (tokens.length === 1) return { type: 'export', id: 'collection' };
    if (tokens.length !== 2) throw new Error('Export accepts one experiment identifier, or collection.');
    return { type: 'export', id: exportIdentifier(tokens[1]) };
  }
  if (verb === 'simulate' && (tokens.length === 1 || tokens[1].startsWith('--'))) {
    return parseSimulationFlags(tokens, defaults);
  }
  if (verb === 'run' || verb === 'simulate') {
    const natural = /^(?:run|simulate)(?:\s+(\d+)\s+(?:futures?|runs?|simulations?))?(?:\s+(?:with\s+)?seed\s+(\d+))?(?:\s+(?:for\s+)?(\d+)\s+years?)?$/i.exec(command);
    if (natural) {
      const overrides = {};
      if (natural[1] != null) overrides.runs = Number(natural[1]);
      if (natural[2] != null) overrides.seed = Number(natural[2]);
      if (natural[3] != null) overrides.years = Number(natural[3]);
      return simulate(overrides, defaults);
    }
    throw new Error('Try "run 100 futures" or "pensieve simulate --seed 42 --runs 100".');
  }
  throw new Error(`Unknown command "${tokens[0]}". Type pensieve help for available commands.`);
}
