// Flirt Flow: mints LiveKit access tokens so the static pages in public/flirt-flow
// never hold the API secret. Plain HS256 JWT via Web Crypto, no dependency needed.
//
// Env: LIVEKIT_URL (wss://...), LIVEKIT_API_KEY, LIVEKIT_API_SECRET.
// Optional FLIRT_FLOW_PUBLISH_KEY: if set, the sender page must pass ?key=<it> to publish.
// Without it, only requests from localhost may publish; anyone may view.

export const FLIRT_FLOW_DEFAULT_ROOM = "flirt-flow";
const TOKEN_TTL_SECONDS = 6 * 60 * 60;

type Env = Record<string, string | undefined>;

function b64url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function mintLiveKitToken(opts: {
  apiKey: string;
  apiSecret: string;
  room: string;
  identity: string;
  canPublish: boolean;
  now?: number;
}): Promise<string> {
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    iss: opts.apiKey,
    sub: opts.identity,
    name: opts.identity,
    nbf: now - 10,
    exp: now + TOKEN_TTL_SECONDS,
    video: {
      room: opts.room,
      roomJoin: true,
      canSubscribe: true,
      canPublish: opts.canPublish,
      canPublishData: opts.canPublish,
    },
  };
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(opts.apiSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(unsigned)));
  return `${unsigned}.${b64url(sig)}`;
}

function cleanName(input: string | null, fallback: string): string {
  const v = (input ?? "").trim();
  return /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : fallback;
}

function isLocalRequest(req: Request, url: URL): boolean {
  const host = url.hostname;
  if (req.headers.get("fly-client-ip")) return false; // behind Fly's proxy = public
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]" || host === "::1";
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

// GET /api/flirt-flow/token?role=viewer|publisher&room=flirt-flow[&key=...]
export async function handleFlirtFlowToken(req: Request, url: URL, env: Env = process.env): Promise<Response | null> {
  if (url.pathname !== "/api/flirt-flow/token") return null;
  if (req.method !== "GET") return json({ error: "Use GET." }, 405);

  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET, FLIRT_FLOW_PUBLISH_KEY } = env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return json({ error: "LiveKit is not configured. Set LIVEKIT_URL, LIVEKIT_API_KEY and LIVEKIT_API_SECRET in .env." }, 503);
  }

  const role = url.searchParams.get("role") === "publisher" ? "publisher" : "viewer";
  const room = cleanName(url.searchParams.get("room"), FLIRT_FLOW_DEFAULT_ROOM);

  if (role === "publisher") {
    const allowed = FLIRT_FLOW_PUBLISH_KEY
      ? url.searchParams.get("key") === FLIRT_FLOW_PUBLISH_KEY
      : isLocalRequest(req, url);
    if (!allowed) return json({ error: "Publishing needs the publish key (or run the sender on localhost)." }, 403);
  }

  const identity = `${role}-${crypto.randomUUID().slice(0, 8)}`;
  const token = await mintLiveKitToken({
    apiKey: LIVEKIT_API_KEY,
    apiSecret: LIVEKIT_API_SECRET,
    room,
    identity,
    canPublish: role === "publisher",
  });
  return json({ url: LIVEKIT_URL, token, room, identity });
}
