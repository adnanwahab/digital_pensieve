# Battleground Commander

Two playable, voice-controlled 10-versus-10 battlegrounds for Digital Pensieve. Command ten autonomous party members against ten CPU opponents, using voice, typed commands, the mouse, or the hotbar. Both modes share the same combat engine and all 100 class spells.

The ten classes are **Warrior, Paladin, Hunter, Rogue, Priest, Shaman, Mage, Warlock, Druid, and Death Knight**. Each has ten distinct spells, cooldowns, and resource costs. Open the in-game spellbook for descriptions and casting controls. Automatic spell use can be toggled while manual commands remain available.

The 3D scene uses original procedural characters, terrain, buildings, and spell effects. A Canvas tactical view remains playable if WebGL or the local Three.js module cannot load. This is a fan-made prototype with simplified rules and a 10-versus-10 adaptation of Arathi Basin.

## Battlegrounds and routes

| Mode | Objective | Direct game |
| --- | --- | --- |
| Warsong Gulch | Carry the enemy flag home while your own flag is at base. First to three captures wins. | [Play Warsong Gulch](https://digital-pensieve.fly.dev/visualizations/voice-warsong-gulch.html) |
| Arathi Basin | Capture and hold Stables, Farm, Blacksmith, Lumber Mill, and Gold Mine. First to 1,500 resources wins. | [Play Arathi Basin](https://digital-pensieve.fly.dev/visualizations/voice-arathi-basin.html) |

Both matches have a ten-minute limit. The higher score wins at the limit; equal scores produce a draw. Fallen heroes respawn. In Arathi, nearby opposing teams contest a base and freeze capture progress. A base under assault or contested does not generate resources, and holding more secure bases increases the resource rate.

Both entries appear under **Games & meaning** in the gallery. Permanent museum links use their filenames:

- [Warsong Gulch in the museum](https://digital-pensieve.fly.dev/?painting=voice-warsong-gulch.html)
- [Arathi Basin in the museum](https://digital-pensieve.fly.dev/?painting=voice-arathi-basin.html)

The battleground tabs start a fresh match in the chosen mode. Rematch keeps the current battleground. Saying or typing `Arathi Basin` or `Warsong Gulch` switches modes during preparation or after a match; those commands are rejected during a running or paused match.

## Controls

| Control | Action |
| --- | --- |
| Click a party member or friendly hero | Select that hero |
| Shift + click | Add or remove a hero from the selection |
| `A` or Select all | Select all ten party members |
| Click terrain | Move selected heroes to that point |
| Click an enemy | Focus that enemy with selected heroes |
| Click an Arathi base, objective card, or minimap base marker | Capture it, or defend it if already friendly |
| `1`–`9`, then `0` | Cast the selected hero's ten spells |
| `Space` | Start, pause, or resume; orders and manual casts remain available during tactical pause |
| `V` or Enable voice | Toggle browser speech recognition |
| `Enter` | Focus the typed-command field |
| `Escape` | Clear the focus target |
| Drag / right-drag | Pan / orbit the 3D camera |
| Mouse wheel or `+` / `−` buttons | Zoom |

Keyboard shortcuts do not interrupt typing or an open dialog. The first selected hero supplies the hotbar when several are selected. Mouse targets are optional: the engine chooses appropriate targets when a spell has no explicit target.

Example spoken or typed commands:

```text
Everyone capture the flag
Everyone attack enemy flag carrier
Rogue go north
Everyone attack Blacksmith
Tanks defend Stables
Rogue capture Gold Mine
Mage cast Blizzard at Blacksmith
Priest heal Warrior
Paladin cast Divine Shield
Everyone retreat
Pause
Resume
```

Named-base orders apply to Arathi Basin; flag orders apply to Warsong Gulch. Commands can address a class, hero name, selected heroes, or groups such as everyone, tanks, and healers. Parsing and gameplay run in the browser.

## Recovering from “microphone permission was declined”

1. Open the direct game link above, or use **Open Full Screen** from its museum viewer. Gallery previews intentionally deny microphone access. The selected original museum exhibit can request same-origin microphone access; background exhibits, editable forks, and remote frame sources cannot.
2. In Chrome, open **Settings → Privacy and security → Site settings → Microphone**. Find the museum under blocked sites and change its microphone permission to **Allow**. Select the intended input device in the same settings. See [Google's microphone instructions](https://support.google.com/chrome/answer/2693767?hl=en).
3. On macOS, open **System Settings → Privacy & Security → Microphone** and enable **Google Chrome**. Restart Chrome if prompted. See [Apple's microphone access guide](https://support.apple.com/en-gw/guide/mac-help/mchla1b1e1fe/mac).
4. Reload the game, choose **Test microphone**, then **Enable browser voice**. The test requests access and releases the microphone immediately afterward; it does not record or upload audio.

Use HTTPS for the deployed game or localhost for development. Browser, operating-system, and embedding permissions all apply. The game cannot override a denied permission or a parent frame's microphone policy. Managed Chrome installations may require an administrator to change access.

Browser speech recognition needs **no OpenAI key and no configured game backend**. It depends on browser support and its speech service, which may transmit audio to that service. If access succeeds but browser recognition cannot connect, typed commands and buttons work, and **Record command** offers a separate transcription path when the server is configured. Recorded commands still require microphone permission.

## Build and run

Run from the repository root. The museum server uses Bun. Node.js 20 or newer can run the build script and focused tests.

```sh
node battlegrounds/build.mjs
bun run server.ts
```

Open either local route:

- `http://localhost:8080/visualizations/voice-warsong-gulch.html`
- `http://localhost:8080/visualizations/voice-arathi-basin.html`

Edit `battlegrounds/src/`, then rebuild. The build writes both HTML entries to `public/visualizations/`, embedding the shared scripts and styles and setting each page's initial mode. The 3D renderer imports `/vendor/three-r170/three.module.min.js` from the same server. Commit the generated pages with source changes; CI checks that they are current. `PORT` changes the server's default port of 8080.

Focused tests:

```sh
node battlegrounds/qa/engine-tests.cjs
node battlegrounds/qa/arathi-tests.cjs
node battlegrounds/qa/voice-tests.cjs
node --test test/battlegrounds-api.test.mjs test/battlegrounds-museum.test.mjs
```

Run the repository's complete suite with `bun test`. The simulation checks cover flag play, all 100 spells, base capture and contesting, resource wins, and command routing. API tests use mocked audio and provider responses. Museum tests cover discoverability, permanent routes, and iframe microphone policy. Actual browser permission prompts and visual rendering still require browser checks.

## Optional recorded-command backend

The museum's existing Bun server mounts `battlegrounds/server.mjs` at `/api/battlegrounds`. Browser voice, typed commands, buttons, and gameplay work without this optional OpenAI transcription service.

| Server environment variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Enables recorded transcription. Store it as a deployment/server secret. It is never embedded in either game page or returned by the health endpoint. |
| `BATTLEGROUNDS_TRANSCRIPTION_MODEL` | Optional model override. Falls back to `OPENAI_TRANSCRIPTION_MODEL`, then the server's default `gpt-transcribe`. |
| `BATTLEGROUNDS_ACCESS_CODE` | Optional access code for recorded commands. Falls back to the museum's `GAME_ACCESS_CODE`. Players enter this code in Microphone help; it is separate from the server API key. |
| `PUBLIC_BASE_URL` | Optional trusted public origin, such as `https://digital-pensieve.fly.dev`. Use the origin without a path, credentials, query, or fragment. |
| `FLY_APP_NAME` | Supplies `https://<app>.fly.dev` as the trusted origin when `PUBLIC_BASE_URL` is absent. Fly supplies this for the deployed app. Local development otherwise uses the request's own origin. |

`GET /api/battlegrounds/health` reports availability and public limits. With no server API key, its response includes:

```json
{
  "service": "battlegrounds",
  "configured": false,
  "browserVoiceAvailableWithoutBackend": true
}
```

In this state the **Record command** button stays disabled and explains that recorded transcription is not configured. Live browser voice, the microphone test, and typed commands remain available. `configured: true` means a server key is present; the health endpoint does not verify that key against OpenAI or test provider availability.

After the player chooses **Record command**, the client records one clip and stops on **Stop & send** or its twelve-second timer. It then sends the clip to `POST /api/battlegrounds/transcribe` as multipart form data. The microphone is off during transcription. The returned text goes through the same local command parser as typed input. Leaving the page or hiding the tab cancels recording; recording does not start automatically.

The backend enforces a **4 MiB audio-file limit**, a **4 MiB + 64 KiB total multipart request limit**, accepted audio types and file signatures, same-origin requests, and a request timeout of at most 28 seconds. A supplied `duration_ms` must be numeric and between 100 and 13,500 milliseconds, allowing timing tolerance for the twelve-second client recorder. **That duration is a client assertion: the backend does not decode audio to measure its actual duration.** The byte limits are enforced independently of that assertion.

Request limits are per server instance: eight admissions per client and forty total per minute, with at most three concurrent requests and one in flight per client. These are application limits; they are not a distributed quota or an OpenAI account spending limit. The handler forwards audio directly to OpenAI and does not add audio files or transcripts to museum storage.
