# Voice Sorcerer

- Play: https://digital-pensieve.fly.dev/visualizations/voice-sorcerer.html
- Museum: https://digital-pensieve.fly.dev/?painting=voice-sorcerer.html
- Gallery: https://digital-pensieve.fly.dev/gallery.html?q=voice%20sorcerer

Voice Sorcerer is a browser-local Three.js and WebGPU particle playground. The default WebGPU simulation updates **1,000,000 particles**, with selectable 500,000 and 250,000 quality levels. The existing Bun server serves the page and assets; no application backend, new server secret, OpenAI API key, or external runtime CDN is needed.

## Play

Click the microphone to start browser speech recognition, type a spell, or use the spellbook. Try `form a dragon`, `summon a tornado`, `shield`, `galaxy`, `ignite`, `lightning`, `freeze`, `thaw`, `scatter`, and `gather`. Say `add a tornado` to layer a vortex onto an existing form. Forms, elements, and forces compose, unlocking ten discoverable combinations. Discoveries are remembered in local storage on the current device.

Hold the scene to attract particles to the pointer. Use the intensity slider to adjust the target attraction and vortex. Space freezes/thaws, M toggles voice, R resets, and 1–4 select forms. A compound frozen recipe forms its new shape before freezing; a new cast cancels the pending transition. Optional synthesized spell sounds start muted.

The entry page is `public/visualizations/voice-sorcerer.html`. Modules, styles, and pinned Three.js 0.180.0 dependencies live under `public/voice-sorcerer/`. The module URLs are absolute to the museum origin so direct pages, museum frames, and deep links use the same assets. `public/gallery/model.js` registers the title and search terms in **Games & meaning**. The catalog API discovers the HTML file automatically.

## Microphone and embedded play

The application starts speech recognition only after a button click or keyboard shortcut. The browser's recognition service may process audio remotely. The application does not record or persist audio or transcripts. It recognizes a fixed local spell vocabulary, rather than generating arbitrary new shapes.

Only the selected original museum exhibit receives same-origin microphone delegation. Inactive paintings, gallery thumbnails, remote navigation, and editable forks remain unable to request the microphone through this integration. Closing the museum's foreground viewer unloads its document; hiding the game stops recognition.

An embedded game exposes **Open full page**. If an outer frame's Permissions Policy blocks microphone access, that link offers a direct page; the application cannot override the outer policy. On the direct page, use the browser's site controls to allow microphone access if necessary. Typed spells always remain available.

The shared [Voice Lab](/visualizations/voice-diagnostics.html) is a museum tool under Tools & craft. It checks secure context, browser microphone permission and the effective iframe policy, runs an explicit eight-second local audio meter test, and separately tests browser speech recognition. Tests stop when hidden or closed. Open the diagnostics in a direct tab to distinguish frame restrictions from browser or OS denial. It does not change permissions automatically.

## Rendering

Three.js TSL compute shaders integrate GPU-resident positions and velocities against procedural target shapes, with damping, turbulence, optional forces, and elements. A small second rendering pass adds halos around sampled particles. No JavaScript particle loop or position readback runs during WebGPU animation. Target generation happens once at startup.

The three aligned vec4 buffers have a payload of approximately 48 MB at one million particles. Lower quality reduces dispatch and draw counts while retaining the fixed-capacity allocation. Frame rate depends on the device, resolution, browser, and driver. This is a stylized simulation, without particle-to-particle collision solving.

When WebGPU is unavailable, the clearly labeled WebGL preview uses a maximum of 75,000 particles and an approximate vertex-shader animation. The header reports the actual renderer and count. If neither API can start, graphics setup guidance is shown. Chrome users can check Settings → System → Use graphics acceleration when available.

## Verification and deployment

Run the focused integration checks with:

```sh
node --test test/voice-sorcerer-museum.test.mjs
bun test
```

The original engine was validated using the pinned Three.js modules and native Dawn WebGPU with Mesa Lavapipe: ten generated WGSL modules compiled, one million particle instances rendered, and no shader, pipeline, dispatch, or rendering validation errors occurred. This confirms execution, not a device frame-rate target. Real microphone recognition still requires an appropriate browser and granted permission.

Merging the exhibit into `main` triggers the existing **Deploy museum to Fly.io** workflow. The Docker image already copies all of `public/`, so no Docker or Fly configuration changes are needed. Verify the direct route, module assets, catalog entry, gallery title, museum deep link, and `/healthz` after rollout.

Three.js is distributed under the MIT license included in `public/voice-sorcerer/vendor/LICENSE`.
