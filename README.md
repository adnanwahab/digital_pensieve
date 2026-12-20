| Your project | Responsibility |
| --- | --- |
| Digital Pensieve | Record and reconstruct past events |
| Helios | Deliberate, interpret and propose improvements to laws |
| Civic Synthesis | Review and decide proposed legal changes |
| HappyBearLandia | Simulate possible future consequences |

![Past: Pensieve reconstructs; present: Helios deliberates; future: HappyBearLandia simulates. Together they support evidence-informed decision-making.](docs/images/evidence-informed-decision-making.png)

## Applications

| Industry | Application |
| --- | --- |
| Software engineering | Replay coding sessions and reconstruct bugs |
| Meetings | Revisit discussions and trace decisions |
| Medicine | Review procedures and train practitioners |
| Manufacturing | Reconstruct failures and identify bottlenecks |
| Education | Replay expert demonstrations from different perspectives |
| Insurance | Document damage and resolve factual disputes |
| Science | Reproduce experiments with synchronized measurements |
| Government | Trace policy decisions to evidence and deliberation |
| Law | Compare testimony against authenticated recordings |

## Braindance — three scenes

**Aim:** Reduce factual uncertainty, improve accountability and make well-supported decisions significantly easier to reach.

1. Following a cat around.
2. Cooking with Mom.
3. Talking to a computer and using an iframe for productivity improvements, including keybindings and Day9 feedback.

**Future research:** Explore aligning ambient sensors and other available, consented sensor streams with existing hippocampal recordings, where such research data is available. A suitable brain–computer interface, including a possible future Neuralink interface, could help navigate or study these aligned records. Current [Neuralink Telepathy](https://neuralink.com/trials/device-control/) supports movement-based computer control; it does not provide a readable archive of hippocampal memories. See the [Braindance research proposal](https://adnanwahab.com/blog/braindance-sensors-memory).

### Science-fiction memory systems: inspirations and roadmap

**Vision:** Combine the **Pensieve** (explorable recollections), **Braindance** (sensor replay), **Holodeck** (interactive simulation), and **Minority Report** (alternative future scenarios) in a *Living Memory Engine*. Preserve the critical distinction between what was **recorded**, what a person **remembers**, what a model **inferred**, and what was **simulated**.

| Fictional memory system | Work | Capability to learn from | Important limitation |
| --- | --- | --- | --- |
| Pensieve | Harry Potter | Walk through and interrogate a spatial memory | Recollection can be incomplete or edited |
| Braindance | Cyberpunk 2077 | Synchronized audio/video/sensor timeline with selectable clues and viewpoints | Unseen details cannot be observed directly |
| The Grain | Black Mirror: *The Entire History of You* | Search and replay personal audiovisual history | Privacy, consent, obsessive replay, surveillance |
| Animus | Assassin's Creed | Interactive historical reconstruction | DNA does not encode cinematic ancestral memories |
| Precognition archive | Minority Report | Explore competing future scenarios | Forecasts are not facts |
| Rekall | Total Recall | Simulate vivid experiences | Vividness does not prove authenticity |
| Selective erasure | Eternal Sunshine of the Spotless Mind | Let people forget, archive and revoke access | Deletion and consent matter as much as retention |
| Cortical stacks | Altered Carbon | Portable identities and versioned histories | Copying data is not proven continuity of consciousness |
| Holodeck | Star Trek | Explorable collaborative simulations | Generated environments must carry source labels |
| SQUID | Strange Days | First-person immersive experience recordings | Capturing another person's subjectivity is not established |
| Imago | A Memory Called Empire | Expert mentorship and externalized knowledge | An assistant is not an actual transferred personality |
| Memory remixing | Remember Me | Explore how altered narratives affect beliefs | Editing a narrative does not change historical truth |
| Partitioned memory | Severance | Compartmentalized access and identity | Strict privacy and autonomy concerns |
| Other Memory | Dune | Compare perspectives spanning generations | Inherited autobiographical memory is fiction |
| Mind scanning | SOMA | Question digital identity and copying | A digital replica is not proven conscious |

#### What is plausible, and when?

These are **speculative forecasts as of December 2026**, not guarantees or product schedules:

- **Now / 2026–2029:** Searchable personal archives, speech/transcript indexing, multimodal timelines, camera-based 3D reconstruction (e.g. photogrammetry, radiance fields / Gaussian splatting), and exploratory Three.js/WebGPU memory rooms.
- **2028–2035 (possible):** More seamless multi-sensor capture, collaborative immersive replay, and better reconstruction from moving cameras. Completeness still depends on sensor coverage and calibration.
- **2035–2050+ (highly uncertain):** More capable neural sensory decoding and targeted memory interventions. Existing brain-computer interfaces and memory-stimulation studies do **not** amount to reading out arbitrary remembered experiences.
- **Unknown / perhaps impossible:** Full first-person subjective memory transfer, ancestral genetic memory playback, reliable implantation of detailed autobiographical experiences, or consciousness copying.

Relevant starting points: [Meta Project Aria](https://www.projectaria.com/), [COLMAP](https://colmap.github.io/), [3D Gaussian Splatting research](https://repo-sam.inria.fr/fungraph/3d-gaussian-splatting/), and the local [Braindance video capture](docs/braindance-webcam-video.md) / [Gaussian splat upgrade](docs/braindance-gaussian-splats.md) designs.

#### Living Memory Engine — proposed architecture

```text
Opt-in capture: video / audio / photos / sensors / documents
    → Timestamp, authenticate, preserve originals and consent metadata
    → Synchronize and index observations, transcripts and events
    → Reconstruct 3D geometry and time-varying objects (with uncertainty)
    → Explore: Three.js/WebGPU first-person scene + D3 timeline / evidence graph
    → Ask questions / compare witnesses / challenge interpretations
    → Simulate alternative explanations and possible futures in a separate mode
    → Export provenance-linked findings, not an artificially certain narrative
```

**Five product capabilities:**

1. **Memory theater:** Navigate reconstructed places, select whole semantic objects and inspect evidence for each item's geometry, label, timestamp and inferred properties.
2. **Sensory timeline:** Scrub all available frames and toggle synchronized audio, tracked objects, cameras, sensor measurements, transcripts and documents.
3. **Truth inspector:** Label each assertion **recorded / witness-reported / inferred / simulated**, with citations or frame ranges, uncertainty, model version and editable corrections.
4. **Alternative histories:** Compare competing explanations and policy scenarios without overwriting source observations or presenting simulation as fact.
5. **Shared memory room:** Consent-based multi-user annotation, granular sharing, access revocation and export or deletion controls.

**Design safeguards:** Preserve immutable source originals where appropriate and lawful; maintain chain of custody for evidentiary workflows; separate raw evidence from model-generated reconstructions; display missing views and ambiguous geometry; allow privacy-sensitive retention settings and consent withdrawal; never imply that a plausible 3D render proves an event occurred. Recorded dialogue may verify words without proving intention, tone or motive. These tools aid investigation and understanding, not replace independent verification or legal judgment.

**North star:** *Remember what was recorded. Show what was inferred. Explore what might have happened. Never confuse the three.*

### Webcam video and multi-photo reconstruction with OpenAI

[Open the Braindance museum exhibit](https://digital-pensieve.fly.dev/visualizations/braindance-room-investigator.html) and choose **Scene reconstruction w/ OpenAI**. The **BRAINDANCE · VIDEO / MULTI-PHOTO OPENAI SCENE** modal accepts **live webcam capture**, **webcam video recording (no audio)**, **an imported local MP4/WebM**, **2–36 imported photographs**, or **previously captured Braindance frames**.

**Video → selected keyframes → one editable Three.js room:** The modal previews the webcam or local video without uploading it. Webcam video recording extracts local frames approximately every **2 seconds**, up to **36** per clip. Video-file import samples up to 36 seekable frames across a clip of at most **2 minutes**. You can select or deselect frames in a thumbnail timeline; the default chooses up to **8 evenly spaced views**, and the OpenAI API accepts **2–12 checked frames** per reconstruction. Click the explicit consent checkbox and **Scene reconstruction w/ OpenAI** to upload *only those selected JPEG images*. The original video is never included in the API request, and can be downloaded locally after webcam recording.

The comparison remains **side by side**: first and last selected reference images, the selectable keyframe strip and playable original video are on the left, while the OpenAI-inferred, orbitable **Three.js geometry** is on the right. Click a furniture part to inspect its label and observed/inferred description, export a self-contained GLB, or choose **Use scene in Braindance** to add clue pins.

**Gaussian splats are included in that same video modal.** On the right, immediately below the Three.js viewport, find the **Photorealistic room · Gaussian splats** section and choose **Open a trained Gaussian splat**. Import an existing trained `.ply`, `.spz`, `.splat`, or `.ksplat` to preview it with the Spark renderer next to the selected video frames. Then choose **Use Gaussian splat in Braindance** to open the same splat in the main room viewer and place clue pins. **Export GLB** is for the OpenAI-generated primitive geometry, not for trained Gaussian splats. The original splat remains in its supported file format.

The separate **Photorealistic room · Gaussian splats** importer is still visible in the left capture panel, below **One 3D room · all frames**. Both buttons use the same existing local renderer. The OpenAI button does **not** train splats; first use a separate Gaussian-splat training workflow from registered views. See [training and supported formats](docs/braindance-gaussian-splats.md).

The Bun/Fly backend calls the OpenAI **Responses API** with multiple `input_image` items in chronological order and optional capture timestamps, producing a *schema-validated* room/object description (rather than model-authored executable JavaScript). Room materials, primitive furniture parts, approximate dimensions, camera defaults, uncertainty and evidence provenance are constrained before being converted into Three.js. Preserve the bed/mattress, pillows, headboard, desk, shelves, floor, walls, windows and relative layout **only when supported by the source views**.

**Security and cost:** The browser must explicitly authorize the selected images. The API key stays in the Fly/Bun server (`OPENAI_API_KEY`, never the browser). The server accepts at most 12 JPEG/PNG/WebP frames (1 MiB per image, 16 MiB request), blocks cross-site POSTs, permits one concurrent request, and limits use to **2 requests per IP per hour / 12 per process per UTC day**. The optional `BRAINDANCE_SCENE_ACCESS_TOKEN` configures an owner-only access code; otherwise the endpoint is available to museum visitors within these in-memory quotas. Video processing and unselected frames remain local.

**Accuracy:** This is **AI semantic scene approximation**, *not* continuous video streaming to the Responses API, metric SLAM, COLMAP registration, Gaussian splatting, an accurate scan, or forensic measurement. More viewpoints can help the model understand object identity and room layout, but do not automatically recover accurate camera poses or hidden surfaces. Use **One 3D room · all frames** and the separate Modal/COLMAP GPU reconstruction for geometric registration; use trained Gaussian splats for photographic appearance.

The default prompt reuses this accessible Braindance conversation's goal of a coherent, revisitable room with selectable furniture and clues. The separate linked [Create Threejs Room Scene conversation](https://chatgpt.com/c/6b16f01b-5ccc-83e9-8386-91a3bda0a57f) could not be read through the available browser connection; paste any unique instructions from it into **Reconstruction priorities**.

**Local development:** run `bun run server.ts` in the repository with your own `OPENAI_API_KEY` in `.env.local` (never commit it), then open `http://localhost:8080/visualizations/braindance-room-investigator.html`. Browser camera permissions normally work on localhost. See [video and OpenAI scene architecture](docs/braindance-openai-two-photo.md) and [multi-view GPU scanning](docs/braindance-webcam-video.md).


## CatCam Atlas — 100 cats reconstruct one neighborhood

[Open CatCam Atlas](https://digital-pensieve.fly.dev/visualizations/catcam-neighborhood.html) · [See the museum painting](https://digital-pensieve.fly.dev/?painting=catcam-neighborhood.html)

A Three.js neighborhood has **100 independently roaming simulated cats and 100 virtual camera views**, plus a live synthetic RGB-D stitch map and a holographic field showing camera cones, observation overlap and coverage. Choose **Real Video / SLAM** to attach **actual local webcam feeds, uploaded video clips or photos**: extract overlapping real video keyframes, browse their per-camera capture timeline, and export a Braindance v1 ZIP that the existing **private COLMAP GPU studio** can import. After private reconstruction, import a COLMAP colored PLY, text-exported `images.txt` camera trajectories, or a separately trained Gaussian-splat PLY/SPZ and orbit the real scene.

**Grounding:** The original 100-camera scene uses known simulated poses; the real-media input does not acquire 3D geometry in-browser. Registered geometry is estimated by **offline COLMAP structure-from-motion**, not live SLAM. Gaussian-splat training requires a separate authorized GPU step and is **not automatically deployed** by this static exhibit. Real camera source footage never uploads without the user's explicit action in the private studio. Capture is capped at 60 sample frames per job. [Implementation, privacy, source limits and setup](docs/catcam-multicamera-reconstruction.md).


# Emberdeep — cellular spellcraft exploration

Open `/emberdeep/` or its museum painting at `/visualizations/emberdeep.html` for a Noita-inspired pixel cavern. Recover three sigils and awaken the far gate. Five spells change the actual material grid: fire burns timber and oil, water flows and quenches flame into steam, frost freezes pools, lightning conducts through connected water and crystal, and Burrow excavates stone with falling sand debris.

Move with A/D or arrows, levitate with Space/W, aim and hold the mouse to cast, select spells with 1–5 or the wheel, and press E near a sigil or gate. H opens the field guide; P pauses. Touch controls are available on narrow screens and touch devices. The simulation is a simplified cellular game model, with no external services or keys required.

Source is in `sites/emberdeep/dist/`. Run `node scripts/sync-emberdeep.mjs` after edits to refresh the museum copy. Run `node --test test/emberdeep.test.mjs test/emberdeep-game.test.mjs` for material rules, movement, flight, casting, checkpoints, and the complete expedition flow.

# Symphonia · The Last Seraph

[Play the Symphonia battle](https://digital-pensieve.fly.dev/visualizations/symphonia-last-seraph.html) or [open its museum painting](https://digital-pensieve.fly.dev/?painting=symphonia-last-seraph.html). Command Lloyd, Genis, Colette, and Raine against Mithos through three phases, with elemental artes, party switching, Unison attacks, and optional voice incantations.

Three.js WebGPU with a WebGL2 fallback, original procedural art and audio, and locally bundled assets. No API key or game-specific backend is needed. See [controls, party abilities, voice, and development](docs/symphonia-last-seraph.md).

# Pensieve Terminal

[Open the local workspace](https://digital-pensieve.fly.dev/pensieve-lab/) or [visit its museum painting](https://digital-pensieve.fly.dev/mueseum-mode/?painting=pensieve-terminal.html). A terminal, voice adapter, and graphical controls share a real WebAssembly simulation engine and SQLite collection persisted through OPFS. Compare matched synthetic futures, search memories, select a 1–5 GB collection budget, export experiments, and synchronize a folder you control.

The budget is a cap, not reserved storage. Folder synchronization uses your chosen files and existing provider; the model is explicitly synthetic. See [commands, architecture, storage limits, synchronization, offline use, and tests](docs/pensieve-lab/README.md).

# Aurora Karaoke

[Sing in Aurora Karaoke](https://digital-pensieve.fly.dev/visualizations/aurora-karaoke.html) or [open its museum painting](https://digital-pensieve.fly.dev/mueseum-mode/?painting=aurora-karaoke.html). Three original songs combine local Web Audio pitch detection, a Three.js particle stage, a D3 melody timeline, streaks, sustain bonuses, and star power.

The existing Bun backend serves the game and its local assets. No API key or audio upload is needed. Use headphones, allow the microphone when prompted, or choose the simulated demo. See [gameplay, implementation, and Chrome troubleshooting](docs/aurora-karaoke.md).

# Echo Swarm

[Play Echo Swarm](https://digital-pensieve.fly.dev/visualizations/echo-swarm.html) or [find it in the museum](https://digital-pensieve.fly.dev/?painting=echo-swarm.html). Speak or type to choreograph up to 24,000 particles, combine formations and colors, or complete five Echo Trials.

The frontend is one standalone HTML file. The existing Bun server hosts the OpenAI Realtime and typed-command endpoints at `/api/echo-swarm/*`, using its server-side `OPENAI_API_KEY`. See [Echo Swarm setup, development, and microphone troubleshooting](docs/echo-swarm.md).

# Charmed Circle voice input

Plan for review: [Charmed Circle: Voice input plan](https://claude.ai/artifact/P73SFuynQ5ooChp68AVWPL). Code: [`public/charmed-circle/voice.js`](public/charmed-circle/voice.js) plus a command table at the bottom of each fight.

**How to use it.** Open `/charmed-circle/` and allow the microphone when the browser asks (if it waits for you, click the fight or press any key). Voice is on by default, so just speak. **Voice** in the header turns it off, and the page remembers that; with it off, hold <kbd>`</kbd> (the key left of 1) to talk. Say "voice help" in any fight to see its commands. The paragraph under the game lists every voice command for the selected fight. A fight opened on its own page has a small Voice button in the corner. Keys always work; voice adds to them.

**How it works.**

1. The Charmed Circle page runs one speech recognizer (the browser's Web Speech API), so the mic is asked for once and stays on as you switch fights. It uses on-device recognition where the browser has it (Chrome and Edge 139+, Firefox 160+ desktop) and the browser's own cloud service otherwise (Safari, older Chrome).
2. The fight's phrases are loaded as recognition hints. Each partial transcript goes into the fight frame, where a matcher fires a command as soon as its word appears, without waiting for the sentence to finish.
3. A command presses the key the player would press, or calls a small game function. The caption under the header shows what was heard and what it did.

**Defaults chosen** (the plan's open questions; change any of them):

| Question | Default |
| --- | --- |
| Push-to-talk or always listening? | Always listening by default (asked for 2026-12-06), remembered if turned off. With it off, hold <kbd>`</kbd> to talk. <kbd>V</kbd> was taken by Hoshikaze Front. |
| Unwritten | Incantation: saying a glyph's name while drawing lets a rougher drawing cast it. No damage bonus yet. |
| Audio to Google or Apple when on-device is unavailable? | Allowed, since that is the browser's default. On-device is used whenever available. |
| Hosted speech service (Deepgram, Cartesia, ElevenLabs) | Not now. Add only if the browser engine disappoints. |

**Fights and their commands** (say "voice help" in a fight for the full list):

| Fight | Voice role | Example commands |
| --- | --- | --- |
| The Warden | Drives the whole turn | "volt lance on the warden", "restore Lark", "guard", "confirm", "back" |
| Thousand-Voice Comlink | Your spoken order goes into the vote | "douse the seed vault", "faster", "consensus" |
| One Million Voices | Your spoken thought goes to the crowd | "sing to the void", "thought 3", "call out" |
| Shadow Clone Wars | RTS orders | "select all", "summon", "explode", "charge the leader", "end turn" |
| Meridian | Raid calls | "lance", "sear", "silence", "aegis", "hymn", "target boss" |
| Hoshikaze Front | Vehicles and kit | "pull Kujira", "give me a tank", "get in", "grenade", "reload", "map" |
| Hushwood | All six spells | "ember lance", "flare", "blink", "starfall", "stone", "shroud" |
| The Drowned Mind | Support casts | "sigil", "mend", "bolt" / "stop" |
| Hollow Orrery, Undertow, Tangle | Abilities and toggles | "blink", "wisp", "auto fire", "dash" |
| Gull Rock, Veilwarden, Lanternjaw | Slow choices | "tonic", "lock on", "heavy", "harpoon", "dash" |
| Sky Serpent | Mode switches | "mount", "whistle", "aim", "grip" / "let go" |
| The Understudy, Mindweaver | Spells only | "ember", "frost", "ward", "cast", "charge" |
| Unwritten | Incantation | "kindle", "tide", "thunder", "ward" while drawing |
| Pensieve Duel | Runes and strikes | "refuge", "stillness", "strike brain", "jump" |
| Pensieve Arena, Starcrossed | Their own voice controls; the page lists them too | "Ember fireball the brain", "I love you", "shield" |

**Known limits.** Speech takes a few hundred milliseconds, so dodges stay on the keys. The Voice button keeps focus in the fight, so clicking it no longer pauses fights that pause on blur. Game audio through speakers can trigger commands when always listening, so use headphones or push-to-talk. Firefox on Android has no speech recognition, so the button is disabled there.

---

# Documenting Pensieve : Pensieve arena?

shadows of the collossus / elden ring - 13 boss fights platformer

bossfights, story, minigames
story: defeat the bosses to get your ex back?
bosses may represent concepts to learn to get her back.
or each boss may have a concept.
mystery story
golden saucer
http://localhost:8080/charmed-circle#warden
play games simulatenously - swap while waiting on mana

voice controls and keyboard / mouse / touch input simulatenous

celestial being game - roleplay as aeolia schenberg - make recordings and send them to future -- and see how people respond

multi screen games - 3 iframes
  - do stuff in one screen and then the other
  - have paralell awareness



1. voice boss fights?
2. voice puzzles
3. voice conversational puzzles / etc
penseive in each bossfight, or each bossfight a memory/dream??

analyze pensieve memories -> figure which dream to send? 
graviy platformer - gravity wells
pensieve of puzzles?

platformer rpg ..?
have all seeing eye observe you fight bosses and learn from you and then you fight mirror clones
spell casting combos like dota
crypt of necrodancer

You most likely need something like unanimous consensus or helios to expedtite approvals of yhings like pensieve.

> **Implemented: comments that fork a painting** ([PR #2](https://github.com/adnanwahab/digital_pensieve/pull/2))
>
> - **Trigger.** Start a comment with `/edit` or `/add`, or tick **✦ Fork this painting**.
> - **Painting.** OpenAI moderation screens the comment first.
>   - HTML and SVG paintings: Claude rewrites the source with find/replace edits, and OpenAI takes over if Claude is down.
>   - Still paintings (PNG/JPEG/WebP): Claude art-directs and `gpt-image-2` repaints.
> - **Where forks live.** Each fork is committed to its own branch, `edits/<id>`, with `edits/<id>.json` recording the comment behind it. It's live at once at `/edits/<id>`: the hall walks to the painting with the fork hung in place. `main` is never touched.
> - **Browsing.** The **/edits** button shows each painting's possibility tree: original → forks → forks of forks. It swaps forks into the frame in place, and **Choose** votes for one. `/edits/<id>/compare` shows a fork side by side with what it branched from.
> - **Code.**
>   - `edits.ts`: pipeline and routes
>   - `server.ts`: comment hook and `/edits` pages
>   - `public/mueseum-mode/index.html`: navigator, in-place swap and the "✦ n forks" badge
>   - `public/mueseum-mode/edit-compare.html`: side-by-side page
>   - `public/mueseum-mode/image-frame.html?edit=<id>`: still forks
>   - `test/`: end-to-end tests against stand-in APIs; `bun run dev:edits` runs the museum on them
> - **Turn it on.** `fly secrets set GITHUB_TOKEN=… ANTHROPIC_API_KEY=… OPENAI_API_KEY=…`. Details are in [Edits: comments that fork a painting](#edits-comments-that-fork-a-painting).

# primary themes are spies(deus ex), pensieve, rainbow brain
- figure out more larping
- primarily voice driven game
- opencorporates - visualize all companies
- https://digital-pensieve.fly.dev/visualizations/intention-scroll-motion-study.html?utm_source=chatgpt.com

2. https://app.notion.com/p/Digital-Pensieve-mirrorworld-c8a0781d5a114c11b6599de4578e3893?source=copy_link - digital constituion
file:///Users/wahabma/Downloads/hand-plane-v4.html


I've been living in a simulator for 6 years. since july 2021~
# Pensieve can show what lead up to a discovery so its more replicable to do great work!
# pensieve is funny
we have 4 properties - digital-pensieve(3.js+neuralink+d3), heliosHTML(landing_pages_mini_game), civic-synthesis,happybearlandia?
# cool thanks
dream is a visualization of what could be
we're always dreaming - everyone in a shared simulation made from sensory input and thoughts
past is sealed

# Creativity is the combination of two things
# Design is grids and typography?


Each painting is an idea a society runs on. Vote to change how it works.

# great unlock
# Could get systemic-updates in a day instead of decades
# Dr. stork has been plotting for 6 years since they use visualization in the military to make good decisions.



-----------

A three.js meadow. You ride the wind as a petal, wake sleeping buds, and turn grey hills green. The page is plain static HTML, CSS and an ES module, served by a small Bun server and deployed on Fly.io.

## Layout

```
public/
  index.html             page shell and HUD
  style.css              HUD styling
  main.js                the scene (ES module)
  favicon.svg
  vendor/three.module.js three.js r128, pinned and served locally
server.ts                Bun.serve static server: gzip, cache headers, /healthz
edits.ts                 comments that fork a painting (see "Edits" below)
test/                    bun tests; edits.test.ts runs against stand-in Claude, OpenAI and GitHub APIs
Dockerfile               oven/bun:1.2-alpine image
fly.toml                 Fly app config (port 8080, scales to zero)
```

## Run locally

```sh
bun run dev        # http://localhost:8080, restarts when server.ts changes
```

Edits to files in `public/` show up on the next browser reload.

## Contraption Lab — Voice Workshop

The 57-part Rube Goldberg workshop from the [source ChatGPT conversation](https://chatgpt.com/c/6b1611f1-6cc8-83ea-8887-9d79cb39cff7) is available at [the live workshop](https://digital-pensieve.fly.dev/visualizations/contraption-voice-workshop.html) or [its museum painting](https://digital-pensieve.fly.dev/?painting=contraption-voice-workshop.html). For local development, open `http://localhost:8080/contraption-voice-workshop/`. It also appears in the searchable gallery under **Games & meaning**. The standalone painting is `/visualizations/contraption-voice-workshop.html`.

Press **Run machine** to watch the starter contraption. The three starters are **The domino effect**, **Air mail**, and **The cheese-powered cannon**; **Empty workbench** starts a new invention. Jolt handles rigid bodies and constraints, while Three.js draws the workshop. Parts can be placed, dragged, rotated, and connected with ropes or belts.

Type commands such as `Place a bowling ball at minus 10 16`, `Add five dominoes at 0 5`, or `Run the machine` into the command field. The microphone accepts the same commands in browsers with speech recognition, usually Chrome or Edge, after microphone permission is granted. The browser's speech service may process audio remotely. Typed commands remain available when voice recognition cannot start.

The editable source is `sites/contraption-voice-workshop/dist/`. After changes, run `node scripts/sync-contraption-voice-workshop.mjs` to refresh `public/contraption-voice-workshop/` and `/visualizations/contraption-voice-workshop.html`.

## Deploy to Fly.io

```sh
fly auth login
fly launch --no-deploy --copy-config --name <your-app-name>   # or edit `app` in fly.toml
fly deploy
fly open
```

- `fly.toml` sets the region to `dfw` (Dallas). Change `primary_region` to move it.
- Machines stop when nobody is visiting and start again on the next request, so idle cost is close to zero. The first visit after an idle period takes a second or two.
- To add a custom domain, run `fly certs add petalwind.example.com` and point a CNAME at `<app>.fly.dev`.

## Server behavior

| Path | Response |
|---|---|
| `/healthz` | `ok`. Fly's health check uses it. |
| `/vendor/*` | Cached for one year as immutable, since three.js is pinned. |
| `*.js`, `*.css`, `*.svg` | Cached for one hour. Gzipped when the browser asks for it. |
| `index.html` | `no-cache`, so a deploy shows up right away. |
| Unknown paths with no extension | Fall back to `index.html`. |
| Unknown files | 404. |

## Controls

Press and hold, or hold space or the up arrow, to fly. Steer with the pointer or the arrow keys.

## The Digital Pensieve and the memory rooms

The hall at `/` has a **Visit the Digital Pensieve** button. It opens a 3D journal calendar: one sheet per month, and a glowing thread rising from each day for every memory on it. It's built with CSS 3D, not WebGL, so it opens in any browser, including when the hall itself can't start. `/#pensieve=our` (or `your`, `my`, `everyone`) opens it directly.

The other way in is on foot. Turn around at the entrance: a doorway leads up a staircase to a gallery of doors, each signed "View … memories in a pensieve". Every room has a pensieve. Click it, or press E beside it, to open that room's calendar.

| Room | Where its memories come from |
|---|---|
| Our memories | `memories` in `public/memories/rooms.json`, plus any file in `public/visualizations/pours/YYYY-MM-DD/`, on that date |
| Your memories | The visitor's own browser (`localStorage`, the same store as the Pensieve Journal). Nobody else sees them. |
| My memories | `memories` in `public/memories/rooms.json` |
| Everyone's memories | Comments left on paintings (`/api/ballot`). These reset whenever the server restarts. |

Add, rename or reorder rooms in `public/memories/rooms.json`; `slot` sets the order of the doors from left to right. The calendar is `public/mueseum-mode/pensieve-calendar.js` and `.css`; the stairs and rooms are built in `public/mueseum-mode/index.html`.

### Memento (2000): Memory, identity, and the reliability of external memory

[Memento](https://en.wikipedia.org/wiki/Memento_(film)) offers a philosophical design reference for the Digital Pensieve.

| Concept | Meaning in Memento |
| --- | --- |
| Memory | Our recollection of reality is imperfect. |
| Identity | Who are we without our memories? |
| Self-deception | We can selectively preserve information that supports our preferred beliefs. |
| Confirmation bias | We interpret evidence according to existing assumptions. |
| Purpose | Leonard needs a mission more than he needs its resolution. |
| Free will | His past self controls his future self through recorded information. |
| External memory | Recording information does not guarantee its truthfulness. |

## Permanent painting links and searchable gallery

Browse `/gallery.html` for search, inferred categories, thumbnails, and visualization counts. Every work has Copy Link and Open Full Screen controls. HTML thumbnails are labeled illustrations; image paintings use their own image.

Share a museum work with `/?painting=<encoded-filename>`, for example `/?painting=Giza%20in%20Particles.html` or `/?painting=periodic-table-3d.html`. The viewer opens immediately and the 3D hall positions itself at the work. The filename is its durable ID; keep existing paths or compatibility files when renaming. Nested paths and special characters are supported. Unknown paintings display an error without loading an arbitrary iframe.

Add an HTML or image file anywhere under `public/visualizations/` to discover it automatically. JS, JSON and GLB support assets are excluded. The gallery refreshes on demand and every visible minute. Existing `/api/visualizations` clients retain the `{ files: string[] }` contract.

Still images (PNG, JPG, GIF, WebP, AVIF, SVG) load into hall frames and the painting viewer through `/mueseum-mode/image-frame.html`, which fits the whole image inside the frame. Browsers show an image at full size inside an iframe, so a large image used to be cropped. Open Full Screen still goes to the file itself.

The complete periodic table is at `/visualizations/periodic-table-3d.html`. It uses a locally bundled PubChem snapshot for all 118 elements, Three.js, D3 comparisons and illustrative electron shells. See [scientific provenance](public/periodic-table/SOURCES.md). Missing numeric values stay null and appear as Unavailable; zero remains zero.

Run `bun test` for catalog integration, URL encoding, gallery filtering and scientific-data invariants. These tests start a local server on port 18097. Browser acceptance evidence is recorded in `docs/implementation-plan.md`.

## HappyBearLandia civic comics

Fourteen four-panel comics hang in the hall from `public/visualizations/happybearlandia-civic-comics/`, one concept each: Goodhart's law, consent, who gets a vote, listening versus surveillance, keeping history, and more. They are 2400×1800 WebP images, so the hall and gallery discover them like any other painting.

- The two-digit prefix keeps them in reading order. "civic" in the folder name keeps all fourteen together in the hall with the society and law works, and files them under Society & democracy in the gallery. Keep both if you add more.
- Gallery titles and descriptions live in `public/gallery/model.js`. Each description ends with the comic's concept, so search finds them by idea as well as by title.
- Everyone in them is an original HappyBearLandia character except three public-domain guests: Goldilocks (the folk tale), Eeyore (A. A. Milne, 1926) and Baloo (Rudyard Kipling, 1894–95).

## The Clip Museum

`public/visualizations/The Clip Museum.html` is a walkable gallery inside the museum: a hall of thirteen screens that visitors fill with YouTube clips. Paste a link at an empty screen and it goes up and starts playing.

- Clips start muted, since browsers only autoplay muted video. Sound fades in through the YouTube player's postMessage API as you walk up to a screen.
- It uses the hall's own trick: each clip is an iframe on a CSS3D layer behind the WebGL canvas, which draws a transparent hole where the screen is.
- What a visitor hangs is saved in their browser (`localStorage`), so everyone curates their own copy. Nothing is shared or moderated.
- YouTube refuses embeds that send no referrer (Error 153). The server's `strict-origin-when-cross-origin` policy covers it; opening the file straight from disk doesn't.
- In a hall frame it skips pointer lock, and once you click Enter it sets `window.claimsMuseumKeys`, which tells the hall to leave W A S D to the painting. Click outside the frame to walk the hall again. Any walkable painting can do the same.
- Three.js r170 is vendored in `public/vendor/three-r170/` for it (see the README there).

## The Six Factions

`public/visualizations/the-six-factions.html` is a playable faction ring: mushrooms (the Mycelium), weed (the Green Room), yoga (Stillpoint), bioreactors (the Vat Guild), README editors (the Order of the README) and video games (the Arcade). Each faction pays its own token for its own deeds. A deed raises your standing with that faction and costs 3 standing with the rival directly across the ring. Neighbors share an ally quest that takes 3 of each of their tokens. Your standing is drawn as a shape inside the ring, from 0 at the center to 100 at the rim.

- Until a visitor clicks, it plays itself, like an arcade attract screen. With reduced motion on, it shows a still sample instead.
- A visitor's own game is kept in their browser (`localStorage`), so it survives walking away from the frame.
- In the Long Hall, the frame's Copy Link bar covers the bottom 64px of every painting. This one notices it is hanging in a hall frame and stops above the bar.
- Factions, deeds, rewards and quests live in the rules block at the top of the page's script. `test/visualizations.test.mjs` runs that block on its own, so keep DOM code out of it.
- Ring neighbors' colors were checked for color-vision deficiency. If you reorder the factions or change a color, check them again.
- The fonts (Grenze Gotisch, Atkinson Hyperlegible, IBM Plex Mono; SIL Open Font License) are embedded as Latin subsets, so the page needs no network.

## Edits: comments that fork a painting

Each painting is an idea a society runs on, and a comment can now propose a new version of it. Start a comment with `/edit` or `/add` (or tick **✦ Fork this painting with my comment** in the Open Ballot), and the server:

1. screens the request with OpenAI's moderation model,
2. paints it:
   - **live paintings** (HTML/SVG): Claude writes find/replace edits to the painting's source. If Claude is unavailable, an OpenAI model does the same job.
   - **still paintings** (PNG/JPEG/WebP): Claude looks at the image and writes the art direction, then OpenAI's image model repaints it.
3. commits the result to its own branch, `edits/<id>`, together with `edits/<id>.json`, a record of the comment that led to it,
4. links the comment to the fork's preview, which is live as soon as the commit lands.

Press **/edits** in the hall (or open `/edits`) to browse every fork. Picking one walks you to the painting and swaps that frame's iframe to the fork's file in place. **Original / Fork** flips between the two, `[` and `]` step through every fork in the hall, and **Choose** marks the fork you'd keep. A comment posted while a fork hangs branches from that fork, so each painting grows a possibility tree: original → forks → forks of forks. Paintings with forks get a **✦ n forks** badge under the frame.

| Path | What it is |
|---|---|
| `/edits` | The hall with the edits navigator open |
| `/edits/<id>` | The hall, walked to the painting with that fork hung in place. This is the link to share. |
| `/edits/<id>/compare` | The fork next to what it branched from, plus every branch of that painting. Works without WebGL. |
| `/edits/<id>/file` | The forked painting itself, read from its branch |
| `/api/edits`, `/api/edits/<id>`, `/api/edits/config` | JSON for the above. `POST /api/edits/<id>/vote` records a Choose. |

### Turning it on

```sh
fly secrets set GITHUB_TOKEN=github_pat_… ANTHROPIC_API_KEY=sk-ant-… OPENAI_API_KEY=sk-…
```

- `GITHUB_TOKEN` needs Contents read and write on this repo, plus Pull requests read and write if you set `EDITS_OPEN_PR=true`.
- Edits need the GitHub token and at least one painter key. Still paintings also need `OPENAI_API_KEY`.
- To keep edits off the main repo, set `GITHUB_FORK_OWNER` to a user or org. The server creates a real GitHub fork there on first use and puts the branches in it. You can't fork a repo into the account that owns it, which is why the default is branches here.
- Edit branches never touch `main`. To adopt a fork, open its **Diff** link and turn it into a pull request, or set `EDITS_OPEN_PR=true` to get a draft PR for every edit.
- The other settings are in `.env.example`: models, image quality, and rate limits (4 per visitor and 30 in total per hour by default).

### Safety

- Previews are served with a `Content-Security-Policy: sandbox` header, so a fork runs in an opaque origin. It can't read the hall's storage (the "Your memories" journal lives there), can't submit forms, and can only `fetch` hosts the painting already used. Sandboxed forks get an in-memory `localStorage` so they don't crash, and they pass movement keys back to the hall so WASD still works.
- A painter's edits are rejected if they load anything from a new host. Claude gets the error back and tries again.
- Comments are untrusted input: moderation screens them first, and both painters are told to decline anything that isn't a change to the painting.
- A merged fork runs **unsandboxed** on the main hall like every other painting, so read the diff before you merge.

### Notes

- Forks are read back from GitHub with one GraphQL query, so they survive restarts. Comments and Choose votes are still in memory, like the rest of the ballot.
- A fork takes from a few seconds up to a couple of minutes to paint. The status shown on the comment follows it through every step. On Fly, status checks are replayed to the machine that is doing the painting.
- Machines stop when idle (`auto_stop_machines`). If nobody keeps the page open while a fork is painting, the job can be cut off; post the comment again.

### Try it locally without keys

```sh
bun run dev:edits   # http://localhost:8080 with stand-in Claude, OpenAI and GitHub
bun test            # end-to-end tests against the same stand-ins
```

## Voice Dispatch

`public/visualizations/voice-dispatch.html` is a voice agent in charge of twenty AI agents, from the "Voice Dispatch" Claude chat. Say an order and the dispatcher splits it into tasks on a strip board. Agents hand follow-up work to each other: with Autopilot on, up to a set number per order and two hand-offs deep; anything past that waits for an OK.

- On claude.ai it uses Claude's own dictation, voice, model calls and per-account storage. On this site it uses the browser's speech recognition and voices, and runs the agents on the visitor's own Anthropic API key, sent straight from the browser to `api.anthropic.com`. The museum server never sees the key and spends nothing.
- The key stays in memory unless the visitor ticks "Remember on this browser", which puts it in `localStorage`. Every page on this site shares that storage, so it is opt-in. Settings has Forget my API key.
- The board is saved in the visitor's browser (`localStorage`, keys starting `voice-dispatch/`). Results over 40 KB are cut there to leave room for other exhibits.
- Without a key it shows a sample board, so the hall frame never sits empty.
- In a hall frame, Space belongs to the hall, so talking is the mic button only. Opened full screen, holding Space also talks.
- Speech recognition works in Chrome, Edge and Safari; elsewhere visitors type.

## Point Cloud Walk

`public/visualizations/point-cloud-walk.html` is a walkable point cloud from a Claude chat: about 457,000 points of a small plaza, generated in the page, with a two-story building and its stairs, a ring sculpture, a domed pavilion, a twisted tower, trees and parked cars. A laser-red slice follows you, and the white sheet beside the scene draws that slice as a 2D section: red for what is in the slice, gray for what lies below or beyond it.

- Three cuts. Plan is horizontal, 1.2 m above your feet, so climbing the stairs turns it into the upper floor's plan. Cross is vertical, a set distance ahead of you. Long is vertical, along your view. The wheel or the slider moves the cut.
- Raw WebGL 2 with no library. The sheet is a second WebGL context that draws the same points through an orthographic camera and keeps only the slab around the cut.
- In a hall frame it takes its own tour until someone clicks, at about 30 fps, and stays still with reduced motion. It claims W A S D (`window.claimsMuseumKeys`) only after a click on the scene and hands them back when focus leaves the frame. Its controls sit above the Copy Link bar.
- It redraws only when something moves, so an idle frame costs nothing.
- Inter and Space Grotesk are vendored in `public/vendor/fonts/`, so the page loads nothing from outside the museum.

## Courtroom Clash

`public/visualizations/courtroom-clash.html` is an anime courtroom drama in three.js, from the "anime courtroom in three.js" Claude chat. It is a short playable case, The Midnight Croissant: a pastry chef swears he saw the defendant steal a bake-off trophy, and the visitor cross-examines him.

- The cast is original: Juno Park for the defense, Rex Valentine for the prosecution, Judge Hale and the witness Basil Crumb. Their faces are drawn on canvas and swapped as textures, so they blink, talk and change expression.
- Each cross-examination steps through statements. Press asks for details; Present opens the case file. The right evidence on the right statement triggers OBJECTION!, and wrong evidence costs one of five pips of the judge's patience. Losing all five stamps GUILTY and restarts that cross-examination.
- The look comes from MeshToonMaterial with a three-step gradient and the OutlineEffect pass for ink lines. Static set pieces are merged into one mesh per material to keep draw calls low. Speed lines are a shader plane parented to the camera, just behind the character in shot.
- Sound is synthesized with Web Audio, including three music loops, and the shouts use the browser's speech synthesis where it exists. Nothing is downloaded.
- In a hall frame, Space and the arrow keys walk the hall, so the case advances on click or Enter, and the dialogue box stops above the frame's link bar. Free cam leaves right-drag to the hall.
- Three.js r170 and its add-ons are vendored in `public/vendor/three-r170/`, and its three fonts in `public/vendor/fonts/` (see the READMEs there).

## Helios: Global Civic Identity and Planetary Participation

A design concept for making civic participation broadly accessible, privacy-preserving, voluntary, and independently verifiable. The long-term thought experiment is a system capable of serving a population measured in billions; that is a capacity goal, not a claim that universal identity, connectivity, eligibility, or participation already exists.

### Core principles

- **Universal access, voluntary participation.** People should be able to access civic information and participate without being compelled to create an account or vote every day.
- **Separate identity from communication.** A legal identity is not an email address. Email is one optional notification channel; it must not become the root of trust or a prerequisite for civic participation.
- **Privacy by design.** Keep names, birth records, contact details, biometrics, and identifiable ballot records off public blockchains.
- **Accessible alternatives.** Support web and mobile applications, email digests, SMS/USSD where available, telephone, assisted public terminals, and paper/offline pathways.
- **Verifiable outcomes.** Publish cryptographic evidence that lets independent observers check election or consultation integrity without exposing individual choices.
- **Meaningful deliberation.** Let people inspect assumptions, compare policy scenarios, read competing arguments, propose revisions, and abstain.

### A possible lifelong identity lifecycle

1. **Birth registration:** A civil authority records a birth and issues the legally recognized identity under the applicable jurisdiction's law. Do not automatically create a public blockchain identity or require a child to have an email account.
2. **Childhood:** Where lawful and appropriate, provide protected, age-appropriate access to education and public services. Guardian authority must be limited, reviewable, and consistent with child-protection rules.
3. **Civic learning:** Offer nonbinding civic education, policy simulations, and age-appropriate consultations.
4. **Eligible adulthood:** A person may choose to activate a civic account and obtain a privacy-preserving eligibility credential. Eligibility rules remain jurisdiction-specific and must be determined by the relevant election authority.
5. **Participation:** Use the credential to prove eligibility for a particular process without disclosing identity to the public tally. Provide accessible ways to participate or abstain.
6. **Credential recovery and retirement:** Support lost-device recovery, revocation, replacement, and end-of-life handling without linking a person's identity to their historical secret ballot.

A government-issued digital identity and a civic platform account are distinct. A civic platform should accept multiple trusted credential issuers where possible and should not become a global identity authority.

### Reaching people

No single channel reaches everyone. Design for:
- Email invitations or digests for people who opt in.
- Web and mobile experiences, with low-bandwidth modes.
- SMS/USSD and telephone interfaces where supported.
- Libraries, community centers, and assisted public-access terminals.
- Paper and other offline channels, with transparent procedures for secure reconciliation.

Do not assume that every person has an email address, a smartphone, reliable connectivity, government-issued identification, or the legal right to vote in every process. Access and eligibility are different questions.

### Privacy-preserving authentication

A possible flow is:

1. A trusted, jurisdictionally authorized issuer verifies a person's identity and eligibility under applicable law.
2. The person receives a private, revocable digital credential.
3. For a particular ballot, the client proves eligibility and uniqueness using a cryptographic protocol designed for that election.
4. The voting system accepts an anonymous ballot and prevents duplicate participation without publishing identity.
5. Independent auditors verify the tally and the cryptographic evidence.

Technologies to investigate include W3C Verifiable Credentials, passkeys, Semaphore-style anonymous group proofs, zero-knowledge proofs, and MACI (Minimal Anti-Collusion Infrastructure). These are building blocks, not a turnkey guarantee of a secure election. Credential issuance, recovery, coercion resistance, duplicate prevention, accessibility, and cross-jurisdiction interoperability all require careful threat modeling and independent review.

### Ethereum's role

Use Ethereum as a public verification and timestamping layer, not as a database of citizens or individual votes.

- Keep personal data and ballot choices off-chain.
- Aggregate encrypted ballots and publish appropriately designed commitments, such as Merkle roots.
- Use validity proofs and independent verification so a commitment is not mistaken for proof that a tally is correct.
- Ensure the underlying data needed to audit a result remains available; a hash alone is insufficient.
- Evaluate L2 networks, data-availability designs, privacy properties, fees, governance, and long-term operational dependencies.

For private voting research, study MACI and related academic work. A production system needs an explicit trust model, independent security audits, transparent software, reproducible builds, and legally valid election procedures.

### Meaningful participation experience

A Helios civic experience could let a participant:
- Read a plain-language proposal and inspect its source.
- Compare a baseline with simulated policy alternatives.
- See assumptions, uncertainty, distributional effects, and who may be affected.
- Read arguments for and against, including minority viewpoints.
- Ask questions, propose amendments, and explain a vote if they choose.
- Return later to inspect outcomes and whether decision-makers followed through.

Simulations are exploratory tools, not predictions or substitutes for democratic deliberation. Clearly label synthetic data, disclose model assumptions, and avoid presenting a simulated consensus as a real public mandate.

### Scale and cost: model, don't promise

A hypothetical eight-billion-person system receiving one ballot per person per day would average about 92,593 submissions per second over 24 hours. That is a demanding global distributed-systems workload, before retries, abuse prevention, identity checks, storage, auditing, or peak traffic.

A useful architecture batches encrypted ballots off-chain and anchors periodic cryptographic commitments or proofs to Ethereum. This avoids treating every ballot as an individual mainnet transaction. It does not eliminate the costs of email delivery, connectivity, credential issuance, proof generation, data availability, storage, customer support, or independent oversight.

Any cost estimate must state its assumptions: participation rate, messages per participant, provider pricing and sending limits, average payload size, retention period, compute duration, database operations, proof design, chain/L2, gas price, and data-availability strategy. Provider list prices should not be extrapolated into a guaranteed global service quote.

### Suggested implementation stages

1. Prototype with synthetic data and a small, explicitly consenting pilot.
2. Test accessibility, usability, privacy, threat models, and credential recovery.
3. Run nonbinding consultations with transparent moderation and independent observers.
4. Add cryptographic auditability and publish reproducible verification tooling.
5. Partner with legally authorized institutions before attempting any binding election use.
6. Scale only after independent load tests, security reviews, governance agreements, and sustainable funding.

**Design north star:** universal access, voluntary participation, private choices, meaningful deliberation, and verifiable collective outcomes.

## Particle Universe Laboratory

[Open Particle Universe](https://digital-pensieve.fly.dev/visualizations/particle-universe.html) · [Museum painting](https://digital-pensieve.fly.dev/mueseum-mode/?painting=particle-universe.html) · [Rules and measured evidence](https://digital-pensieve.fly.dev/particle-universe/guide.html)

Explore 50 WebGPU simulations, including all 30 original Particle Compute Atlas demos. A source-backed catalog describes 100 governing mechanisms and 1,000 explicit seeded presets, each with four real GPU preview frames. Compose 16 rule layers, edit a 1–8 species interaction matrix, compare independent experiments, and export PNG or JSON. Three.js renders the actual compute buffers on the same GPU; D3 displays measured populations, traits, energy and model state.

The original [Emergence Engine](https://digital-pensieve.fly.dev/visualizations/emergent-particle-lab.html) and [30-demo atlas](https://digital-pensieve.fly.dev/visualizations/particle-compute-atlas.html) remain separate museum entries. WebGPU is required; unsupported devices receive a clear message. Numerical assumptions and the device-specific verification results are inspectable in the guide and validation manifest.

Run `bun test`, then use the reproducible browser checks under `test/particle-atlas-*` and `test/particle-universe-*`. The browser tests require Playwright 1.63.0 and pngjs 7.0.0; `PARTICLE_ATLAS_BASE` selects the local or production museum and `PARTICLE_ATLAS_CHROMIUM` can select an installed Chromium binary. Native GPU and software WebGPU evidence are labeled separately. The existing Fly.io workflow verifies health, every exhibit asset, discovery, gallery and museum routes against the deployed source.
