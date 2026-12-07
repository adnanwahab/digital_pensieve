# Symphonia · The Last Seraph

A complete browser-local fan encounter inspired by **Tales of Symphonia**: Lloyd, Genis, Colette, and Raine fight Mithos in an original floating celestial arena. All 3D models, textures, effects, audio, and encounter mechanics are original procedural work. The project does not include commercial game assets, recordings, dialogue, or music.

## Play

[Play the game](https://digital-pensieve.fly.dev/visualizations/symphonia-last-seraph.html) or [open its museum painting](https://digital-pensieve.fly.dev/?painting=symphonia-last-seraph.html).

Choose Story, Normal, or Hard, then **Enter battle**. Control one hero while the other three use role-specific AI. Open **Artes** to command any teammate; this pauses the battle while you choose. Mithos has three phases, stagger interruptions, and ground telegraphs. Step out of a marked zone before the cast completes, dodge through it, or hold guard. All four heroes must be alive to use a full Unison gauge.

| Control | Action |
| --- | --- |
| WASD / arrow keys | Move |
| Space / hold Attack | Basic attack; Lloyd approaches automatically |
| Q / E / R | Selected hero’s three quick artes |
| 1 / 2 / 3 / 4 | Lloyd / Genis / Colette / Raine |
| F | Dodge; cancels your cast and refunds half its TP |
| Hold Shift | Guard |
| U | Unison Attack |
| B / Artes button | All-character grimoire |
| V / Voice button | Optional speech commands |
| Esc | Pause / close a command screen |
| H | Field guide |

Touch devices have a movement joystick, character cards, and action buttons. Attack can be held; Guard must be held. Tap the sound button to enable original procedural audio.

The game claims the museum's shared movement keys while its frame is focused, so walking, attacking, and guarding do not move the museum camera. Click back into the hall to resume museum navigation.

## Party

- **Lloyd:** Demon Fang, Sword Rain, Tiger Blade, twin-sword pressure and stagger.
- **Genis:** Fire Ball, Aqua Edge, Wind Blade, Stone Blast, Lightning, Icicle, Eruption, Air Thrust, Stalagmite, Thunder Blade, Cyclone, Indignation. Quick slots expose Fire Ball, Thunder Blade, and Indignation; all twelve are in the grimoire or can be spoken/typed.
- **Colette:** Ring Whirlwind, Angel Feathers, Holy Song. Holy Song boosts party damage and protection temporarily.
- **Raine:** First Aid, Revitalize, Resurrection. Healing targets the party member who needs it most; Revitalize heals every conscious ally.

**Apple Gel** restores 40% HP, **Orange Gel** restores 60% TP, and **Life Bottle** revives an ally at 40% HP. Items and the three difficulty settings use original prototype balance. Normal is tuned for approximately 2–4 minutes of active play, with results depending on tactics and player commands.

## Voice

Voice is an optional browser SpeechRecognition integration, not an OpenAI voice backend. It does not require an API key. Enable it explicitly using Voice → Listen, or V. Examples: “Genis, cast Indignation”, “Raine, heal us”, “Switch to Lloyd”, “Unison attack”, “Dodge”, “Apple Gel”, and “Stop listening”. The voice screen also accepts typed commands and lets you bind custom incantations to artes.

Recognition may use the browser vendor’s online speech service. The game shows when listening is active, stops on a permission error, and stops when its document is hidden. It never records or stores audio or transcripts. Custom incantation mappings are stored only in localStorage, and can be deleted from the voice panel. Recognition availability, permissions, and service connectivity depend on the browser.

Digital Pensieve grants microphone delegation only to the active original painting. The equivalent standalone embed is:

```html
<iframe src="/visualizations/symphonia-last-seraph.html"
  title="Symphonia · The Last Seraph"
  allow="microphone; autoplay; fullscreen"
  allowfullscreen></iframe>
```

This attribute delegates an already permitted capability; it does not grant microphone access. Parent policy and browser consent still apply. The game works with keyboard/buttons/typed commands without microphone permission.

## Rendering and portability

- Three.js **0.181.2** is pinned and vendored in `public/symphonia-last-seraph/vendor/`; the deployed page does not rely on a CDN.
- `WebGPURenderer` initializes WebGPU and falls back to its WebGL2 backend when needed. It reports the actual backend in the top right.
- On WebGPU, **8,192 ambient particles** are generated and moved using a TSL compute shader and a storage buffer. WebGL2 uses a smaller CPU-compatible ambient field. Spell effects use pooled instancing plus bounded procedural geometry.
- The scene includes procedural 3D heroes, a six-winged Mithos, an original rune mosaic, crystals, cathedral ruins, floating islands, halos, weapon poses, and elemental effects.
- Performance mode lowers resolution and particle draw count. Reduced-motion preferences disable camera shake and reduce CSS animation.
- No server, analytics, authentication, account data, external textures, or AI service is needed by the game itself. Site hosting may impose its own access policy.

The existing Bun server serves the flat HTML entry under `/visualizations/` and all support files under `/symphonia-last-seraph/`. Run `bun run server.ts` from the repository root. Use HTTPS in production or localhost for development; opening the HTML through `file://` is not supported. The entry page uses museum-root asset URLs, while the JavaScript modules use relative imports.

## Source layout

| File | Responsibility |
| --- | --- |
| `public/visualizations/symphonia-last-seraph.html`, `public/symphonia-last-seraph/style.css` | Responsive HUD, menus, accessible control labels, instructions |
| `public/symphonia-last-seraph/app.js` | Input, UI, commands, dialog pause/resume, game loop |
| `public/symphonia-last-seraph/combat.js` | Pure combat model, AI, hazards, difficulty, resources, items, outcomes |
| `public/symphonia-last-seraph/scene.js` | Three.js rendering, original procedural art and effects |
| `public/symphonia-last-seraph/audio.js` | Original browser-synthesized audio, opt-in |
| `public/symphonia-last-seraph/voice.js` | Explicit-consent browser recognition and bounded reconnection |
| `test/symphonia-combat.test.mjs` | Meaningful deterministic combat and outcome checks |

Run the focused checks with `node --test test/symphonia-combat.test.mjs test/symphonia-museum.test.mjs`. No dependency install or game-specific backend is needed to serve the checked-in files. If updating Three.js, replace all three vendored modules together from the same version. The third-party MIT license is included in `public/symphonia-last-seraph/vendor/LICENSE.txt`.

## Reference fidelity

Genis’s and Mithos’s arte names were checked against the user-provided Aselia reference and its related Mithos tech page. The linked YouTube video could not be inspected during development, so this is an original battle interpretation rather than a recreation of the video’s exact animation or choreography. References: [Genis’s techs](https://aselia.fandom.com/wiki/ToS_-_Genis_Sage:_Techs), [Mithos’s techs](https://aselia.fandom.com/wiki/ToS_-_Mithos_Yggdrasill:_Techs), and [the supplied video](https://www.youtube.com/watch?v=wkhXEezZaVU).
