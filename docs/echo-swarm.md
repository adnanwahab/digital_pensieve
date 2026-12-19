# Echo Swarm

Echo Swarm is a voice-controlled particle game in Digital Pensieve. The frontend is a single static HTML file with inline styles and JavaScript. The museum's existing Bun/Fly.io process serves both the frontend and the OpenAI gateway, so no separate hosting account or frontend build service is needed.

- Direct game: https://digital-pensieve.fly.dev/visualizations/echo-swarm.html
- Museum deep link: https://digital-pensieve.fly.dev/?painting=echo-swarm.html
- API health: https://digital-pensieve.fly.dev/api/echo-swarm/health

## Play

Click **Connect voice**, allow the microphone, and try “three blue galaxies, then a butterfly made of fire.” Spoken requests can produce up to six successive scenes. Speech loudness also affects the particle energy. Use the text box, formation buttons, and **Surprise me** without a microphone. **Echo trials** adds five objectives and scoring.

The renderer uses WebGL when available and falls back to Canvas 2D. Settings offer 6,000, 12,000, or 24,000 particles; the Canvas fallback samples fewer particles to keep the interface responsive. Formations include galaxy, sphere, rings, helix, heart, butterfly, wave, vortex, cube, and short text. A command can split the scene into up to five swarms and change speed, size, spin, turbulence, color, position, glow, and duration.

## Frontend and backend

Editable frontend sources are under `echo-swarm/client/`. Run:

```sh
node echo-swarm/build.mjs
bun run dev
```

The build writes `public/visualizations/echo-swarm.html`. Commit both the sources and generated HTML; CI checks that they agree. Open `http://localhost:8080/visualizations/echo-swarm.html` for local development.

`server.ts` mounts the dependency-free `echo-swarm/server.mjs` adapter before other museum routes. The adapter intercepts only these exact paths:

| Route | Purpose |
| --- | --- |
| `GET /api/echo-swarm/health` | Report configuration booleans and model names. Never return credentials. |
| `POST /api/echo-swarm/session` | Exchange a browser WebRTC SDP offer with OpenAI and return its answer. |
| `POST /api/echo-swarm/command` | Interpret a typed command into validated choreography JSON. |

The frontend defaults to this same-origin namespace. Leave the backend URL blank in Voice settings when using the museum deployment. A separately hosted frontend can specify the backend origin, with that exact frontend origin configured as `ALLOWED_ORIGIN` on the backend.

The server keeps `OPENAI_API_KEY` private and uses the existing museum secret. Realtime voice defaults to `gpt-realtime-2.1`; typed commands default to `gpt-6.1-terra`. Override these with `OPENAI_REALTIME_MODEL` and `OPENAI_COMMAND_MODEL` if needed. The browser receives structured `conduct_swarm` tool calls and validates them against supported game controls. It never executes generated code. Typed requests use the Responses API with a strict JSON schema.

When no server key exists, local typed commands and supported browser speech recognition still work. Browser speech may use the browser vendor's speech service. The status label distinguishes **OPENAI LIVE**, **BROWSER VOICE**, and **LOCAL PLAY**; microphone audio is sent only after the user connects. Disconnecting, leaving the page, or hiding it stops capture.

## Deployment and configuration

Merging to `main` runs the existing **Deploy museum to Fly.io** workflow. The repository's `FLY_API_TOKEN` deploys the `digital-pensieve` app. The Docker image includes the standalone frontend and `echo-swarm/` backend. The workflow verifies the exact deployed HTML bytes, museum discovery, and backend health.

An existing valid `OPENAI_API_KEY` on the Fly app is reused automatically. If health returns `configured: false`, add that secret through the Fly app's secret management; never paste the key into the HTML, browser settings, or a commit. A successful health response confirms configuration presence, not model access or remaining API balance.

On Fly, the adapter derives its public HTTPS origin from `FLY_APP_NAME`. For a custom domain, configure `PUBLIC_BASE_URL` with the canonical HTTPS origin. It does not treat arbitrary forwarded headers or the request's `Origin` as trusted server configuration.

Optional private access uses `SWARM_ACCESS_CODE`; visitors enter this code in Voice settings, where it stays in memory. `SWARM_REQUIRE_ACCESS_CODE=true` additionally refuses paid requests until a code is configured. Public museum play does not require this optional code by default.

The server bounds request bodies and validates origins, state, and choreography. Each process limits sessions to 8 per caller per minute, typed commands to 30, and admitted paid-route attempts to 120 total per minute. The caller map is bounded and cleared each minute. These are instance-level request controls, not a distributed rate limiter, authenticated identity system, session-duration limit, or OpenAI billing cap.

## Microphone recovery in Chrome

1. Open the direct game URL in its own tab. An embedded preview can prohibit the microphone independently of the site's permission.
2. Click the controls icon to the left of the address bar, open **Site settings**, set **Microphone** to **Allow**, then reload and reconnect.
3. If needed, open `chrome://settings/content/microphone`, select the intended input device, and check that the site is not blocked.
4. On macOS, open **System Settings → Privacy & Security → Microphone** and allow **Google Chrome**, then restart Chrome if requested.

No experimental Chrome flag is needed. The game diagnoses an insecure page, iframe policy restrictions, blocked access, missing devices, and busy devices separately when the browser exposes that information. A generic `NotAllowedError` can come from browser, operating-system, or embedding restrictions, so the UI does not assume that the person clicked Deny. The help dialog includes the direct game link and a retry button. Local typed commands remain available.

Within the museum, only the selected original Echo Swarm frame receives microphone delegation. Gallery thumbnails, inactive frames, and editable forks do not. Closing the foreground viewer unloads its document. Delegation permits a browser prompt; it does not grant permission on the user's behalf, and it cannot override an outer site's Permissions Policy.

## Verification

```sh
node --test test/echo-swarm-*.test.mjs
bun test
```

Focused coverage exercises command parsing, API isolation and authorization, proxy origins, structured plans, request limits, cancellation, microphone error diagnosis, and museum iframe delegation. A real microphone/WebRTC conversation still needs browser permission and a usable server key.

References: [OpenAI WebRTC integration](https://developers.openai.com/api/docs/guides/realtime-webrtc), [Chrome microphone permissions](https://support.google.com/chrome/answer/2693767?co=GENIE.Platform%3DDesktop&hl=en), and [Chrome Permissions Policy](https://developer.chrome.com/docs/privacy-security/permissions-policy).
