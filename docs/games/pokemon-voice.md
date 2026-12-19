# Kanto Voice Particles

Play at `/visualizations/pokemon-voice-particles.html`, or open the selected exhibit with
`/?painting=pokemon-voice-particles.html` in Digital Pensieve. This includes National
Pokédex numbers 001–150, Bulbasaur through Mewtwo, as recognizable animated particle
silhouettes. The roster intentionally stops at 150. Attribution is in
`pokemon-voice-attribution.md`; vendored Three.js includes its MIT license.

## Playing

Choose a Pokémon in the roster or say/type “Pikachu, I choose you!” Commands include
evolve, elemental attacks, scatter, gather, spin, next, previous, hint, skip and stop
listening. A ten-encounter mystery run tracks score and streaks; the collection and
best score are saved locally in the browser. Typed commands and buttons work without
any microphone or API key.

Three.js uses WebGPU compute when available, then WebGL2 and Canvas fallbacks.
Desktop high quality uses 16,000 particles. Reduced-motion preferences are respected.
The complete roster and sprite images are bundled; runtime PokeAPI access is not needed.

## Voice and microphone permissions

Browser voice uses the browser's speech-recognition service. OpenAI voice records a
single clip after explicit consent, stops at eight seconds or when finished, and sends
it through this server for transcription. The game executes recognized commands with
its local parser. Both choices require microphone permission; an API key cannot bypass
a browser, operating-system, or embedding restriction.

If Chrome reports microphone permission denied:

1. Open the site's controls beside the address, then **Site settings → Microphone → Allow**.
2. Reload and press **Enable mic** again. Check that the intended input device is selected.
3. On macOS, enable Chrome in **System Settings → Privacy & Security → Microphone**.
   On Windows, check **Settings → Privacy & security → Microphone** for desktop-app access.
4. If an embedding page blocks capture, use the game's direct page. The museum delegates
   microphone permission only to its selected, original, trusted voice exhibit. Thumbnail
   previews, background frames, remote sources and edited forks remain denied.

Browser speech-recognition service errors are shown separately from capture permission
errors. OpenAI can replace an unavailable recognition service after capture is allowed.

## Server configuration

Set `OPENAI_API_KEY` as a Fly runtime secret. It is never a frontend setting, query
parameter, local-storage value, checked-in file, or browser access code. The deployment
uses the existing Fly runtime secret directly; no copy in GitHub is required. Fly secrets
are preserved by the production deployment. If a secret was staged without restarting
machines, the next deployment applies it.

For a local development server, put the key in an untracked `.env` file and run
`bun run server.ts`. In production, set the secret on the existing `digital-pensieve`
Fly app, then deploy or restart its machines to apply it. The existing **Deploy museum
to Fly.io** workflow on `main` publishes both frontend and backend.

Optional variables:

| Variable | Purpose |
| --- | --- |
| `KANTO_TRANSCRIBE_MODEL` | File transcription model; defaults to `gpt-transcribe`. |
| `KANTO_VOICE_ACCESS_CODE` | A private game code for callers; distinct from the provider key. |
| `KANTO_REQUIRE_ACCESS_CODE` | Set `true` to fail closed when the private code is missing. |
| `PUBLIC_BASE_URL` | Canonical HTTPS origin when using a custom domain. Fly otherwise supplies `FLY_APP_NAME`. |

`GET /api/kanto-voice/config` returns a key-presence boolean, model, clip limits and
whether a game code is required. `configured: true` is not a live provider/billing check.
No paid request is made by deployment verification.

`POST /api/kanto-voice/transcribe` accepts a multipart `file` and optional
`X-Kanto-Access-Code` header. The server requires an exact same-origin request, permits
only known audio content types, enforces 512 KiB of audio and 528 KiB total multipart
bytes including streamed bodies, and holds at most four requests concurrently. Clips
stop at eight seconds in the browser; the backend bounds bytes rather than decoding
and measuring media duration. It uses a fixed OpenAI endpoint and a server-owned model
and vocabulary prompt. It returns only `{text, provider: "openai"}` or a sanitized error.

Audio stays in memory and is not written to disk or logged. It is sent to OpenAI for
transcription when that mode is chosen; the provider's own data handling applies.
The client releases microphone tracks before uploading and cancels recording/upload
on tab hiding, provider changes or explicit stop. The optional game code stays in page
memory and is not persisted.

Per-process request limits are 8/minute and 60/hour per caller, and 48/minute and
300/hour globally. These are bounded in-memory limits, not an account-wide spending
cap; restarts and additional machines have separate counters. Configure provider
project budgets and/or a private game code for tighter access control.

## Verification

- `bun test` includes API, microphone lifecycle, roster, catalog and museum permission tests.
- `bun run scripts/test-pokemon-game-state.mjs` exercises the actual app's mystery-run state transitions.
- `python3 scripts/verify-pokemon-deployment.py` compares deployed frontend assets with
  the checkout, confirms museum discovery and reads the backend configuration.

The deployment workflow publishes the frontend and backend together in the existing
`digital-pensieve` Fly app. API tests mock OpenAI; real microphone use and paid provider
transcription require a consenting browser user and a configured project key.
