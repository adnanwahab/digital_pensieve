import { handleApi } from './api-core.mjs';

export const ECHO_SWARM_PREFIX = '/api/echo-swarm';
export const ECHO_SWARM_LIMITS = Object.freeze({
  windowMs: 60_000, session: 8, command: 30, total: 120, maxClients: 128
});
const ROUTES = new Set(['health', 'session', 'command']);
const RUNTIME_ENV = typeof process !== 'undefined' ? process.env : {};

function isLocal(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

/** Fly terminates TLS before Bun. Only server-owned configuration fixes that origin. */
function externalOrigin(request, env) {
  const base = typeof env.PUBLIC_BASE_URL === 'string' ? env.PUBLIC_BASE_URL.trim() : '';
  if (base) {
    const configured = new URL(base);
    if (!['http:', 'https:'].includes(configured.protocol) || configured.username || configured.password
      || configured.search || configured.hash || configured.pathname !== '/'
      || (configured.protocol !== 'https:' && !isLocal(configured.hostname))) {
      throw new Error('invalid_public_origin');
    }
    return configured.origin;
  }
  const app = typeof env.FLY_APP_NAME === 'string' ? env.FLY_APP_NAME.trim() : '';
  if (app) {
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(app)) throw new Error('invalid_fly_app');
    return `https://${app}.fly.dev`;
  }
  // Local Bun requests already carry their actual origin. Never use Origin or
  // x-forwarded-* as authority: both can be supplied by the requesting client.
  return new URL(request.url).origin;
}

function jsonError(status, code, error, extraHeaders = {}) {
  return Response.json({ error, code }, { status, headers: {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...extraHeaders
  } });
}

function pairedOriginHeaders(request, env) {
  const paired = typeof env.ALLOWED_ORIGIN === 'string' ? env.ALLOWED_ORIGIN.trim() : '';
  if (!paired || paired !== request.headers.get('origin')) return {};
  try {
    if (new URL(paired).origin !== paired || !/^https?:/.test(paired)) return {};
    return { 'Access-Control-Allow-Origin': paired, Vary: 'Origin' };
  } catch { return {}; }
}

/**
 * One handler per Bun process. Fixed 60-second windows cap each caller and all
 * admitted paid-route requests together. Windows clear the Map, and the global
 * 120-request ceiling plus a 128-client hard ceiling keeps memory bounded.
 * This is an instance-level budget, not a distributed or OpenAI billing limit.
 * clientIp must come from the host's trusted network metadata, never a form.
 */
export function createEchoSwarmHandler({ env = RUNTIME_ENV, fetch: fetchImpl = globalThis.fetch, now = Date.now } = {}) {
  let windowStart = null;
  let total = 0;
  const clients = new Map();

  function takeSlot(route, clientIp) {
    const time = now();
    if (windowStart === null || time < windowStart || time - windowStart >= ECHO_SWARM_LIMITS.windowMs) {
      windowStart = time;
      total = 0;
      clients.clear();
    }
    const retryAfter = Math.max(1, Math.ceil((windowStart + ECHO_SWARM_LIMITS.windowMs - time) / 1000));
    const key = typeof clientIp === 'string' && clientIp.length > 0 && clientIp.length <= 128 ? clientIp : 'unknown';
    const counts = clients.get(key) || { session: 0, command: 0 };
    if (total >= ECHO_SWARM_LIMITS.total || counts[route] >= ECHO_SWARM_LIMITS[route]
      || (!clients.has(key) && clients.size >= ECHO_SWARM_LIMITS.maxClients)) return retryAfter;
    counts[route]++;
    clients.set(key, counts);
    total++;
    return 0;
  }

  const handler = async (request, { clientIp = 'unknown', env: perRequestEnv } = {}) => {
    const incoming = new URL(request.url);
    if (!incoming.pathname.startsWith(`${ECHO_SWARM_PREFIX}/`)) return null;
    const route = incoming.pathname.slice(ECHO_SWARM_PREFIX.length + 1);
    if (!ROUTES.has(route)) return null;
    const currentEnv = perRequestEnv || env;
    let origin;
    try { origin = externalOrigin(request, currentEnv); }
    catch { return jsonError(503, 'origin_configuration', 'Set a valid HTTPS PUBLIC_BASE_URL for this game backend.'); }

    if (request.method === 'POST' && route !== 'health') {
      const retryAfter = takeSlot(route, clientIp);
      if (retryAfter) return jsonError(429, 'game_rate_limit', 'Too many game commands. Please wait a moment and try again.', {
        'Retry-After': String(retryAfter), ...pairedOriginHeaders(request, currentEnv)
      });
    }

    const rewrittenUrl = new URL(`/api/${route}`, origin);
    rewrittenUrl.search = incoming.search;
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    const rewritten = new Request(rewrittenUrl, {
      method: request.method, headers: request.headers, signal: request.signal,
      ...(hasBody && request.body ? { body: request.body, duplex: 'half' } : {})
    });
    // A configured game code is enforced by the core. Requiring that a code be
    // configured at all is an explicit server setting, not a hostname default.
    // Public museum play uses the same origin checks and instance-level limits.
    return handleApi(rewritten, currentEnv, { fetch: fetchImpl });
  };

  // Operational/test metadata only. No caller IDs or credentials are exposed.
  handler.getRateLimitStats = () => ({ clients: clients.size, admitted: total, windowStart });
  return handler;
}

const defaultHandler = createEchoSwarmHandler();
export function handleEchoSwarmRequest(request, { clientIp = 'unknown', env } = {}) {
  return defaultHandler(request, { clientIp, env });
}
