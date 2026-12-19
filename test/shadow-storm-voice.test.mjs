import { describe, expect, test } from 'bun:test';
import { VoiceController } from '../public/shadow-storm/voice.js';

function harness(options = {}) {
  const instances = [], states = [], commands = [], transcripts = [], timers = new Map();
  let time = 0, nextTimer = 0;
  class Recognition {
    constructor() {
      if (options.constructorError) throw new Error('speech unavailable');
      this.starts = 0; this.aborts = 0; instances.push(this);
    }
    start() {
      this.starts++;
      if (options.startError) throw new Error('speech start failed');
    }
    abort() {
      this.aborts++;
      this.onerror?.({ error: 'aborted' }); this.onend?.();
    }
  }
  const host = {
    SpeechRecognition: Recognition,
    isSecureContext: true,
    setTimeout(fn, delay) { const id = nextTimer++; timers.set(id, { fn, at: time + delay }); return id; },
    clearTimeout(id) { timers.delete(id); },
    ...options.host,
  };
  const voice = new VoiceController({ host, onState: state => states.push(state), onCommand: command => commands.push(command), onTranscript: transcript => transcripts.push(transcript) });
  function advance(ms) {
    const target = time + ms;
    for (;;) {
      const next = [...timers.entries()].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      time = next[1].at; timers.delete(next[0]); next[1].fn();
    }
    time = target;
  }
  function result(text, final = true) {
    const recognitionResult = [{ transcript: text }]; recognitionResult.isFinal = final;
    return { resultIndex: 0, results: [recognitionResult] };
  }
  return { voice, instances, states, commands, transcripts, timers, advance, result };
}

describe('Shadow Storm browser speech lifecycle', () => {
  test('construction does not start or allocate recognition; one explicit start is idempotent', () => {
    const h = harness();
    expect(h.voice.supported).toBe(true);
    expect(h.instances).toHaveLength(0);
    expect(h.voice.start()).toBe(true);
    expect(h.voice.start()).toBe(true);
    expect(h.instances).toHaveLength(1);
    expect(h.instances[0].starts).toBe(1);
    expect(h.states.at(-1)).toMatchObject({ state: 'starting', engine: 'browser' });
    h.instances[0].onstart();
    expect(h.voice.listening).toBe(true);
    expect(h.states.at(-1)).toMatchObject({ state: 'listening', engine: 'browser' });
    expect(h.timers.size).toBe(0);
    h.voice.stop();
  });

  test('recognized final speech dispatches the same jutsu and squad commands as typed commands', () => {
    const h = harness(); h.voice.start(); const r = h.instances[0]; r.onstart();
    r.onresult(h.result('Rasengan', false));
    expect(h.commands).toHaveLength(0);
    r.onresult(h.result('Rasengan')); r.onresult(h.result('Alpha, transform')); r.onresult(h.result('Hello there'));
    expect(h.commands).toEqual([{ type: 'cast', ability: 'rasengan' }, { type: 'order', order: 'henge', group: 'alpha' }]);
    expect(h.transcripts).toEqual([{ text: 'Rasengan', matched: true }, { text: 'Alpha, transform', matched: true }, { text: 'Hello there', matched: false }]);
    h.voice.stop();
  });

  test('network errors identify browser speech failure and release capture without retry loops', () => {
    const h = harness(); h.voice.start(); const r = h.instances[0]; r.onstart();
    r.onerror({ error: 'network' });
    expect(h.voice.listening).toBe(false);
    expect(h.states.at(-1)).toMatchObject({ state: 'error', code: 'network', engine: 'browser' });
    expect(h.states.at(-1).message).toMatch(/embedded browser/i);
    expect(h.timers.size).toBe(0); expect(r.aborts).toBe(1);
    h.advance(60000);
    expect(h.instances).toHaveLength(1);
    expect(h.voice.start()).toBe(true);
    expect(h.instances).toHaveLength(2);
    h.voice.stop();
  });

  test('permission and service denials never reopen or repeatedly request the microphone', () => {
    for (const code of ['not-allowed', 'service-not-allowed', 'audio-capture']) {
      const h = harness(); h.voice.start(); h.instances[0].onerror({ error: code }); h.advance(60000);
      expect(h.states.at(-1)).toMatchObject({ state: 'error', code });
      expect(h.voice.listening).toBe(false); expect(h.instances).toHaveLength(1); expect(h.timers.size).toBe(0);
    }
  });

  test('a normal service end updates the UI and reconnects using a fresh recognizer', () => {
    const h = harness(); h.voice.start(); const r = h.instances[0]; r.onstart(); r.onend();
    expect(h.voice.listening).toBe(false);
    expect(h.states.at(-1)).toMatchObject({ state: 'reconnecting', engine: 'browser' });
    h.advance(349); expect(h.instances).toHaveLength(1);
    h.advance(1); expect(h.instances).toHaveLength(2);
    h.instances[1].onstart(); expect(h.voice.listening).toBe(true); expect(h.timers.size).toBe(0);
    h.voice.stop();
  });

  test('stop cancels pending reconnection and detaches abort callbacks', () => {
    const h = harness(); h.voice.start(); const r = h.instances[0]; r.onstart(); r.onend(); h.voice.stop(); h.advance(60000);
    expect(h.instances).toHaveLength(1); expect(h.timers.size).toBe(0);
    expect(h.states.at(-1)).toMatchObject({ state: 'off', engine: 'browser' });
    expect(r.onerror).toBeNull(); expect(r.onend).toBeNull();
  });

  test('late events from a previous run cannot dispatch commands or stop a new run', () => {
    const h = harness(); h.voice.start(); const old = h.instances[0];
    const late = { onstart: old.onstart, onresult: old.onresult, onerror: old.onerror, onend: old.onend };
    h.voice.stop(); h.voice.start(); const current = h.instances[1]; current.onstart();
    late.onresult(h.result('Rasengan')); late.onerror({ error: 'network' }); late.onend(); late.onstart();
    expect(h.commands).toHaveLength(0); expect(h.voice.listening).toBe(true);
    expect(current.aborts).toBe(0); expect(h.states.at(-1).state).toBe('listening');
    current.onresult(h.result('Shadow clones')); expect(h.commands.at(-1)).toEqual({ type: 'cast', ability: 'clones' });
    expect(h.timers.size).toBe(0); h.voice.stop();
  });

  test('a stalled start has an eight-second bound and ignores a late start event', () => {
    const h = harness(); h.voice.start(); const r = h.instances[0], lateStart = r.onstart;
    h.advance(7999); expect(h.states.at(-1).state).toBe('starting');
    h.advance(1); expect(h.states.at(-1)).toMatchObject({ state: 'error', code: 'start-timeout' });
    expect(h.timers.size).toBe(0); expect(r.aborts).toBe(1);
    lateStart(); expect(h.voice.listening).toBe(false); expect(h.states.at(-1).state).toBe('error');
  });

  test('silence reconnects but stopping during silence cancels restart', () => {
    const h = harness(); h.voice.start(); h.instances[0].onstart(); h.instances[0].onerror({ error: 'no-speech' });
    expect(h.states.at(-1).state).toBe('reconnecting'); h.advance(350); expect(h.instances).toHaveLength(2);
    h.voice.stop(); h.advance(60000); expect(h.instances).toHaveLength(2); expect(h.timers.size).toBe(0);
  });

  test('insecure and unsupported contexts offer actionable errors without constructing recognition', () => {
    const insecure = harness({ host: { isSecureContext: false } });
    expect(insecure.voice.supported).toBe(false); expect(insecure.voice.start()).toBe(false);
    expect(insecure.states.at(-1)).toMatchObject({ state: 'unavailable', code: 'insecure-context', engine: 'browser' });
    expect(insecure.states.at(-1).message).toMatch(/HTTPS/); expect(insecure.instances).toHaveLength(0);
    const unsupported = harness({ host: { SpeechRecognition: undefined } });
    expect(unsupported.voice.start()).toBe(false); expect(unsupported.states.at(-1).code).toBe('unsupported');
    expect(unsupported.instances).toHaveLength(0);
  });

  test('constructor or start exceptions leave no capture or timers behind', () => {
    for (const option of ['constructorError', 'startError']) {
      const h = harness({ [option]: true });
      expect(h.voice.start()).toBe(false); expect(h.states.at(-1)).toMatchObject({ state: 'error', code: 'start-failed' });
      expect(h.voice.listening).toBe(false); expect(h.timers.size).toBe(0);
    }
  });

  test('destroy is final and ignores every stale recognition callback', () => {
    const h = harness(); h.voice.start(); const r = h.instances[0]; const lateResult = r.onresult, lateError = r.onerror, lateEnd = r.onend;
    h.voice.destroy(); const states = h.states.length;
    lateResult(h.result('Rasengan')); lateError({ error: 'network' }); lateEnd(); h.advance(60000);
    expect(h.commands).toHaveLength(0); expect(h.states).toHaveLength(states); expect(h.voice.start()).toBe(false);
    expect(h.timers.size).toBe(0); expect(r.aborts).toBe(1);
  });
});
