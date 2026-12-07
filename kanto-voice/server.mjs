import { createHash, timingSafeEqual } from 'node:crypto';
import { POKEMON } from '../public/kanto-voice/data/pokemon.js';

export const KANTO_VOICE_PREFIX = '/api/kanto-voice';
export const KANTO_VOICE_LIMITS = Object.freeze({
  maxAudioBytes: 524_288, maxBodyBytes: 540_672, maxSeconds: 8,
  bodyTimeoutMs: 10_000, upstreamTimeoutMs: 20_000, concurrent: 4,
  perMinute: 8, totalPerMinute: 48, perHour: 60, totalPerHour: 300, maxClients: 512,
});
const AUDIO_TYPES = new Map([
  ['audio/webm', 'webm'], ['video/webm', 'webm'], ['audio/ogg', 'ogg'],
  ['audio/mp4', 'mp4'], ['video/mp4', 'mp4'], ['audio/m4a', 'm4a'],
  ['audio/x-m4a', 'm4a'], ['audio/mpeg', 'mp3'], ['audio/mp3', 'mp3'],
  ['audio/wav', 'wav'], ['audio/x-wav', 'wav'], ['audio/flac', 'flac'],
]);
const PROMPT = 'Transcribe a short spoken command for a Pokémon game. Common commands: I choose you, evolve, attack, flamethrower, thunderbolt, water gun, scatter, gather, spin, next, previous, hint, skip, start game, stop listening. Pokémon names: '
  + POKEMON.map(pokemon => pokemon.name).join(', ') + '.';

function json(data, status = 200, extraHeaders = {}) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    ...extraHeaders,
  } });
}
function error(status, code, message, headers) {
  return json({ error: message, code }, status, headers);
}
function local(hostname) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
}
function publicOrigin(request, env) {
  if (env.PUBLIC_BASE_URL?.trim()) {
    const url = new URL(env.PUBLIC_BASE_URL.trim());
    if (url.username || url.password || url.search || url.hash || url.pathname !== '/'
      || (url.protocol !== 'https:' && !(url.protocol === 'http:' && local(url.hostname)))) {
      throw new Error('invalid_origin');
    }
    return url.origin;
  }
  if (env.FLY_APP_NAME?.trim()) {
    const name = env.FLY_APP_NAME.trim();
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(name)) throw new Error('invalid_app');
    return `https://${name}.fly.dev`;
  }
  const url = new URL(request.url);
  if (env.NODE_ENV === 'production' && !local(url.hostname)) throw new Error('missing_public_origin');
  return url.origin;
}
function configuredKey(env) {
  const key = typeof env.OPENAI_API_KEY === 'string' ? env.OPENAI_API_KEY.trim() : '';
  return key && !/replace[_ -]?me|your[_ -]?(?:api[_ -]?)?key/i.test(key) ? key : '';
}
function sameCode(given, expected) {
  if (!given || given.length > 1024) return false;
  return timingSafeEqual(createHash('sha256').update(given).digest(), createHash('sha256').update(expected).digest());
}
class BodyError extends Error {
  constructor(code) { super(code); this.code = code; }
}

// Count the bytes actually read: Content-Length alone cannot bound chunked uploads.
async function boundedBody(request, signal) {
  const advertised = request.headers.get('content-length');
  if (advertised && (!/^\d+$/.test(advertised) || Number(advertised) > KANTO_VOICE_LIMITS.maxBodyBytes)) {
    throw new BodyError('audio_too_large');
  }
  if (!request.body) throw new BodyError('missing_audio');
  const reader = request.body.getReader();
  const chunks = [];
  let bytes = 0;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener('abort', cancel, { once: true });
  try {
    if (signal.aborted) throw new BodyError('upload_cancelled');
    while (true) {
      const { done, value } = await reader.read();
      if (signal.aborted) throw new BodyError('upload_cancelled');
      if (done) break;
      bytes += value.byteLength;
      if (bytes > KANTO_VOICE_LIMITS.maxBodyBytes) {
        cancel();
        throw new BodyError('audio_too_large');
      }
      chunks.push(value);
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
  const body = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
  return body;
}

/** One instance per server process. Limits bound in-memory work and paid calls;
 * they are not a distributed billing budget. Audio is never written to disk. */
export function createKantoVoiceHandler({ env = process.env, fetch: fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  let active = 0;
  const windows = [
    { ms: 60_000, perClient: KANTO_VOICE_LIMITS.perMinute, max: KANTO_VOICE_LIMITS.totalPerMinute, start: null, total: 0, clients: new Map() },
    { ms: 3_600_000, perClient: KANTO_VOICE_LIMITS.perHour, max: KANTO_VOICE_LIMITS.totalPerHour, start: null, total: 0, clients: new Map() },
  ];
  function takeSlot(clientIp) {
    const time = now();
    const key = typeof clientIp === 'string' && clientIp.length > 0 && clientIp.length <= 128 ? clientIp : 'unknown';
    for (const window of windows) {
      if (window.start === null || time < window.start || time - window.start >= window.ms) {
        window.start = time; window.total = 0; window.clients.clear();
      }
      if (window.total >= window.max || (window.clients.get(key) || 0) >= window.perClient
        || (!window.clients.has(key) && window.clients.size >= KANTO_VOICE_LIMITS.maxClients)) {
        return Math.max(1, Math.ceil((window.start + window.ms - time) / 1000));
      }
    }
    for (const window of windows) { window.total++; window.clients.set(key, (window.clients.get(key) || 0) + 1); }
    return 0;
  }

  return async function handleKantoVoice(request, { clientIp = 'unknown' } = {}) {
    const pathname = new URL(request.url).pathname;
    if (!pathname.startsWith(`${KANTO_VOICE_PREFIX}/`)) return null;
    const route = pathname.slice(KANTO_VOICE_PREFIX.length + 1);
    if (!['config', 'transcribe'].includes(route)) return error(404, 'not_found', 'Unknown voice endpoint.');
    const method = route === 'config' ? 'GET' : 'POST';
    if (request.method !== method) return error(405, 'method_not_allowed', `Use ${method} for this endpoint.`, { Allow: method });
    const apiKey = configuredKey(env);
    const accessCode = typeof env.KANTO_VOICE_ACCESS_CODE === 'string' ? env.KANTO_VOICE_ACCESS_CODE.trim() : '';
    const requireCode = env.KANTO_REQUIRE_ACCESS_CODE === 'true' || Boolean(accessCode);
    const requestedModel = env.KANTO_TRANSCRIBE_MODEL?.trim() || 'gpt-transcribe';
    const model = /^[a-zA-Z0-9._-]{1,100}$/.test(requestedModel) ? requestedModel : 'gpt-transcribe';
    if (route === 'config') return json({
      configured: Boolean(apiKey) && (!requireCode || Boolean(accessCode)), model,
      maxAudioBytes: KANTO_VOICE_LIMITS.maxAudioBytes, maxSeconds: KANTO_VOICE_LIMITS.maxSeconds,
      accessCodeRequired: requireCode,
    });
    let origin;
    try { origin = publicOrigin(request, env); }
    catch { return error(503, 'origin_configuration', 'The server needs a valid PUBLIC_BASE_URL for voice.'); }
    if (request.headers.get('origin') !== origin || request.headers.get('sec-fetch-site') === 'cross-site') {
      return error(403, 'origin_not_allowed', 'Open the game directly on Digital Pensieve to use OpenAI voice.');
    }
    if (!apiKey) return error(503, 'not_configured', 'OpenAI voice is not configured on the server. Browser voice and typed commands are available.');
    if (requireCode && !accessCode) return error(503, 'access_code_configuration', 'The server needs its voice access code configured.');
    if (requireCode && !sameCode(request.headers.get('x-kanto-access-code'), accessCode)) {
      return error(401, 'access_code_required', 'Enter the private game access code.');
    }
    if (!/^multipart\/form-data\s*;/i.test(request.headers.get('content-type') || '')) {
      return error(415, 'invalid_audio', 'Send a short microphone recording as multipart form data.');
    }
    if (active >= KANTO_VOICE_LIMITS.concurrent) return error(429, 'voice_busy', 'Voice is busy. Try again in a moment.', { 'Retry-After': '5' });
    const retry = takeSlot(clientIp);
    if (retry) return error(429, 'voice_rate_limit', 'Too many voice commands. Please wait, or use browser voice or typing.', { 'Retry-After': String(retry) });
    active++;
    let phase = 'upload';
    try {
      const uploadSignal = AbortSignal.any([request.signal, AbortSignal.timeout(KANTO_VOICE_LIMITS.bodyTimeoutMs)]);
      const bytes = await boundedBody(request, uploadSignal);
      const parsed = await new Request(request.url, { method: 'POST', headers: { 'Content-Type': request.headers.get('content-type') }, body: bytes }).formData();
      const files = parsed.getAll('file');
      const file = files[0];
      if (files.length !== 1 || !(file instanceof Blob) || file.size === 0) return error(400, 'missing_audio', 'No microphone audio was recorded. Try again.');
      if (file.size > KANTO_VOICE_LIMITS.maxAudioBytes) return error(413, 'audio_too_large', 'Keep each recording under eight seconds.');
      const type = file.type.toLowerCase().split(';')[0].trim();
      const extension = AUDIO_TYPES.get(type);
      if (!extension) return error(415, 'unsupported_audio', 'This recording format is not supported. Try Chrome or browser voice.');
      if (request.signal.aborted) return error(408, 'upload_cancelled', 'Recording cancelled.');
      const form = new FormData();
      // Re-wrap the bytes so Bun 1.2 cannot retain the client's filename when
      // FormData.append is given a replacement filename as its third argument.
      form.append('file', new File([file], `pokemon-command.${extension}`, { type }));
      form.append('model', model);
      form.append('prompt', PROMPT);
      phase = 'provider';
      const response = await fetchImpl('https://api.openai.com/v1/audio/transcriptions', {
        method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form,
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(KANTO_VOICE_LIMITS.upstreamTimeoutMs)]),
      });
      if (!response.ok) {
        // Do not relay provider bodies: they can contain request or account details.
        if (response.body) await response.body.cancel();
        if (response.status === 401 || response.status === 403) return error(502, 'provider_credentials', 'The server’s OpenAI key needs attention. Browser voice and typing still work.');
        if (response.status === 429) return error(429, 'provider_limit', 'OpenAI’s usage or rate limit was reached. Try browser voice or typing.', { 'Retry-After': '30' });
        return error(502, 'provider_unavailable', 'OpenAI voice is unavailable right now. Try again or use browser voice.');
      }
      const result = await response.json();
      if (typeof result?.text !== 'string') return error(502, 'invalid_transcript', 'The voice service did not return a transcript. Please try again.');
      const text = result.text.trim().slice(0, 2000);
      if (!text) return error(422, 'no_speech', 'No speech was heard. Try a Pokémon name or a short command.');
      return json({ text, provider: 'openai' });
    } catch (cause) {
      if (cause?.code === 'audio_too_large') return error(413, 'audio_too_large', 'Keep each recording under eight seconds.');
      if (cause?.code === 'missing_audio') return error(400, 'missing_audio', 'No microphone audio was recorded.');
      if (cause?.code === 'upload_cancelled' || request.signal.aborted) return error(408, 'upload_cancelled', 'Recording cancelled or upload timed out.');
      if (cause?.name === 'TimeoutError' || cause?.name === 'AbortError') return error(504, 'voice_timeout', 'Voice took too long. Please try again.');
      if (phase === 'upload' && (cause instanceof TypeError || cause instanceof SyntaxError)) return error(400, 'invalid_audio', 'The recording could not be read. Please try again.');
      return error(502, 'voice_unavailable', 'Voice could not connect. Try again or use browser voice.');
    } finally { active--; }
  };
}
