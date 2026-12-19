# Living Pensieve

- Direct: https://digital-pensieve.fly.dev/visualizations/living-pensieve.html
- Museum: https://digital-pensieve.fly.dev/?painting=living-pensieve.html
- Gallery: https://digital-pensieve.fly.dev/gallery.html?q=living%20pensieve

Living Pensieve is an interactive character and collection of worlds made from multicolored particles. Native WebGPU compute shaders update particle positions, velocities, colors and scale in GPU storage buffers; the render pass reads those same buffers without per-frame particle readback. The six forms are procedural sculptures, rather than reconstructions of personal memories.

## Explore

Choose **Presence**, **Memory grove**, **Inner cosmos**, **Ocean**, **Phoenix**, or **Memory map**. Drag the scene to orbit, scroll to zoom, and double-click to scatter the particles and watch them reform. The scene controls also pause animation, reset the camera, and save the current visual moment. **Take a journey** visits the six forms automatically.

Type a thought or press **Start conversation** to opt into microphone input. Example guided commands include:

- `Take me to a glowing forest.`
- `Show me a calm ocean at sunset.`
- `Turn my thoughts into a galaxy.`
- `Show me how memories connect.`
- `Freeze`, `resume`, `scatter`, or `brighter`.

Settings adjust energy, luminosity, Aurora/Moonlight/Ember colors, gentle orbit, reduced motion, and particle detail from 32,768 to 262,144. The header reports the actual renderer and particle count. If WebGPU cannot start or its device is lost, an explicitly labeled compatibility renderer uses up to 12,000 WebGL 2 particles or 3,500 Canvas 2D particles. Frame rate depends on the browser, device, driver and selected detail level.

## Voice and conversation

Guided mode recognizes local commands and uses scripted replies. The optional OpenAI backend interprets the conversation, selects from the same six supported forms, and adjusts energy, colors and memory-map labels. It does not generate arbitrary new geometry or claim to retrieve real memories.

The museum server supplies its existing `OPENAI_API_KEY` through server environment configuration. The key is never embedded in the page, saved to browser storage, or requested by the frontend. The model can be selected with `LIVING_PENSIEVE_MODEL`, falling back to `OPENAI_MODEL` or `gpt-4.1-mini`. If the backend is not configured, guided scene controls remain usable. OpenAI failures are shown as errors instead of being presented as generated replies.

The browser's speech-recognition service may process microphone audio remotely. This app does not record or persist audio. In AI mode, recognized or typed text and a bounded recent conversation are sent to OpenAI. Microphone input contributes to particle motion; synthesized replies use a visual speaking pulse. Recognition pauses during synthesized replies to avoid the character responding to itself. Hiding or leaving the page stops microphone tracks and recognition.

The active original museum iframe receives `allow="microphone; autoplay; fullscreen"`. Passive paintings and gallery thumbnails do not receive microphone permission. If the browser or an outer embedding page blocks the microphone, open the direct exhibit in its own tab, allow microphone access in that site's controls, and try again. Typed commands and scene buttons remain available.

## Saved moments

**Save this moment** stores the scene identifier, a user-chosen name, visual settings and a timestamp in local storage on the current browser. It does not save conversation transcripts or recordings. A saved moment returns to that procedural scene and atmosphere; clearing browser storage removes the collection.

## Museum integration

The entry page is `public/visualizations/living-pensieve.html`; local client assets live under `public/living-pensieve/`. Absolute asset paths keep the direct page and museum iframe on the same implementation. `/api/visualizations` discovers the HTML page automatically. `public/gallery/model.js` provides its title and searchable description, and the existing filename categorizer places it under **Memory & mind**.

The implementation has no ChatGPT runtime dependency and does not need external font, image or JavaScript CDN requests. Its optional AI call stays on the museum's server; guided particle play is browser-local.

Run the museum locally with `bun run server.ts`. Local API use requires a server-side key; the deployed Fly app's secrets are not automatically available to a local process. Do not put production credentials in committed files.

Merging into `main` triggers the existing **Deploy museum to Fly.io** workflow when public or server files change. After rollout, verify the direct page, local assets, `/api/visualizations`, gallery search metadata, museum deep link and `/healthz`. Actual microphone recognition and device performance require testing in a compatible browser with permission granted.

## Backend and checks

The museum mounts `GET /api/living-pensieve/config` and `POST /api/living-pensieve/conversation`. Browser POSTs require the museum origin. Requests and responses are validated; per-process limits cap work at 12 requests per minute per IP, 60 total per minute, 120 per hour per IP, and 1,200 total per hour, with two concurrent requests per IP and eight total. These limits reset with a process and are not a distributed billing budget.

Run focused checks with `node --test test/living-pensieve-api.test.mjs test/living-pensieve-museum.test.mjs`. After deployment, `python3 scripts/verify-living-pensieve-deployment.py` checks the frontend assets against source, catalog discovery, API configuration, and museum link without making paid AI calls.
