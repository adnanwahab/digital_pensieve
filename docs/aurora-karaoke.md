# Aurora Karaoke

A browser karaoke game made with Web Audio, Three.js 0.170.0 and D3 7.9.0. The three practice songs, lyrics, note charts and synthesized backing are original. Everything runs locally in the browser; the only persistent state is the player's best score in local storage.

## Play

Choose **Try the demo** for a clearly labeled simulated singer. For microphone play, use headphones, select a comfortable vocal range, press **Start singing**, and grant the browser microphone permission. The song counts in for four beats. The mint trail is the measured pitch; the purple bars are the melody. Humming works; words are not recognized or graded.

Song selection stops the previous song and releases the microphone. Pause stops backing audio, Stop releases the microphone, and finishing or hiding the page also releases it. Resume reopens the microphone if necessary. Space pauses or resumes when a form control or dialog is not focused.

| Original song | Length | Tempo | Notes |
| --- | --- | --- | --- |
| Neon Rising | 48.9 seconds | 108 BPM | 60 |
| Moonlight Echo | 54 seconds | 80 BPM | 40 |
| Star Sprint | 47.3 seconds | 132 BPM | 96 |

## Pitch detection

`getUserMedia` feeds a high-pass filter, low-pass filter, and `AnalyserNode` with a 4096-sample window. An RMS and periodicity gate rejects silence or noise. A YIN cumulative mean normalized difference function with parabolic interpolation estimates a single fundamental frequency, from 65–1100 Hz. The application runs analysis at approximately 30 updates per second; visual animation runs independently. The timestamp uses the center of the analysis window. The extra input delay control can compensate additional device delay.

The reference comparison is `1200 * log2(measuredHz / targetHz)` cents. The default correct-pitch window is ±50 cents; one semitone is 100 cents. Octave friendly permits the same musical note in another octave and projects the measured trace into the target register. Turn it off for strict register matching. Pitch detection is monophonic: use headphones because the algorithm cannot distinguish the singer from loud backing audio entering the mic.

No microphone samples are saved, recorded, logged, or transmitted. No audio processing backend or API key is required. Native browser microphone access requires a secure context, normally HTTPS or localhost. An embedding page must grant microphone permission to its iframe; open the game in its own tab if the embed disallows it.

## Points

- Notes score in proportion to the time sung in tune, with a brief consonant/onset allowance. Silence counts against accuracy.
- A note contributes up to 1,000 base points before multipliers.
- A perfect note needs at least 90% on-pitch coverage and an average error no larger than 25 cents; it adds 150 points before multipliers.
- At least 70% on-pitch coverage maintains the streak. Multipliers rise to ×2 at five notes, ×3 at ten, and ×4 at fifteen.
- Streak bonuses arrive at 5, 10, 20, and every subsequent 20 notes.
- One accurate second of continuous sustain on an eligible long note grants a one-time 250-point bonus before multipliers.
- Eight accurate seconds charges star power: six seconds of double points, stacking with the streak multiplier up to ×8.
- Demo results never replace a microphone personal best. Personal best spans all songs and settings; it is a local arcade score, not a ranked leaderboard.

## Visuals

The Three.js stage animates 5,800 aurora particles, 620 stars, a glowing nucleus, orbit rings, and 480 reusable burst particles. Pitch, volume, accuracy, streak, and star power influence the scene. Three color themes and gentle-motion mode are included. WebGL failure produces a labeled 2D fallback without disabling audio or scoring.

D3 renders the scrolling musical pitch/time chart and the final per-note accuracy bars. Layouts reflow for phone, tablet, and desktop.

## Run and verify

This is buildless static HTML. Serve `public/` using any static web server; for microphone access use HTTPS or a localhost server. All dependencies are vendored alongside their licenses, so no CDN is required at runtime. The existing Bun museum server serves the HTML and assets; the existing Fly workflow deploys them together.

```sh
bun run server.ts
bun test
node --test test/aurora-*.mjs
```

The deterministic tests cover known tones at 44.1/48 kHz, harmonics, noise, silence, cents and octave conversion, scoring, rests, timing abuse, frame-rate stability, and synthesized PCM through the detector into the scoring model. These tests do not substitute for acoustic calibration on a physical microphone.

## Files

- `public/visualizations/aurora-karaoke.html`, `public/aurora-karaoke/styles.css`: responsive game interface.
- `public/aurora-karaoke/app.js`: playback clock, controls, lyrics, scoring integration and result screen.
- `public/aurora-karaoke/audio-engine.js`: microphone lifecycle, YIN detector and synth backing.
- `public/aurora-karaoke/game-model.js`: original songs and frame-rate independent scoring.
- `public/aurora-karaoke/stage.js`: Three.js scene and 2D fallback.
- `public/aurora-karaoke/pitch-chart.js`: D3 visualization.
- `test/aurora-*.mjs`, `test/aurora-karaoke*.test.js`: detector, score model and integration checks.

## Technical references

- [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
- [Microphone permissions and secure contexts](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [YIN: a fundamental frequency estimator for speech and music](https://pubmed.ncbi.nlm.nih.gov/12002874/)
- [Three.js ShaderMaterial](https://threejs.org/docs/pages/ShaderMaterial.html)
- [D3 linear scales](https://d3js.org/d3-scale/linear)

## Museum routes and browser troubleshooting

- Direct: `/visualizations/aurora-karaoke.html` (also `/karaoke`).
- In the museum: `/mueseum-mode/?painting=aurora-karaoke.html`.
- The game appears automatically in `/api/visualizations` and in the Games & meaning gallery category.
- The opened first-party karaoke viewer delegates microphone permission. Passive karaoke previews do not. Closing its museum dialog unloads the frame and releases the microphone.
- Permission requests can be cancelled using **Cancel mic request** or **Stop**. The app releases a late-granted stream. Browser prompts themselves cannot be dismissed by page code.
- The game detects known iframe policy restrictions and distinguishes permission denial, missing device and unavailable device. In an unsupported embed, choose **Open in its own tab**.

If Chrome blocks the microphone, open the site controls beside the address, choose Site settings, and allow Microphone for Digital Pensieve. Check the selected input under Chrome Settings → Privacy and security → Site settings → Microphone. On macOS, System Settings → Privacy & Security → Microphone must also permit Google Chrome.

If the error specifically says WebGL is unavailable, check Chrome Settings → System → Use graphics acceleration when available, then relaunch Chrome. The game retains a labeled 2D fallback. No experimental security flags are needed.

Sources: [Chrome microphone permissions](https://support.google.com/chrome/answer/2693767), [macOS microphone permissions](https://support.apple.com/guide/mac-help/mchla1b1e1fe/mac), [Google guidance on graphics acceleration](https://support.google.com/meet/answer/9302964), [iframe microphone permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).
