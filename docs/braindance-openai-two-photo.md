# Braindance · Two-photo scene reconstruction with OpenAI

**Status:** An opt-in two-image scene-description route, visual comparison UI and GLB export. This is **semantic 3D inference**, not camera-calibrated multi-view photogrammetry, Gaussian splatting, or a substitute for measured forensic reconstruction.

## User flow

1. Open [Braindance](https://digital-pensieve.fly.dev/visualizations/braindance-room-investigator.html) directly on the museum site.
2. Capture two overlapping photos with the webcam or press **Scene reconstruction w/ OpenAI**, then upload exactly two JPEG/PNG/WebP files.
3. In the comparison, inspect **Photo A** and **Photo B** on the left. Change the dropdowns to select different captured frames. Photos remain in your browser until explicit confirmation.
4. Edit **Reconstruction priorities**. Its default is based on the accessible Braindance discussion: infer **one shared room** from two views, preserve the relative positions of furniture and surfaces, emphasize the bed/mattress/pillows/headboard, desk, shelves, window and lighting where actually visible, and expose assumptions.
5. Check the consent box and click **Scene reconstruction w/ OpenAI**. Exactly two browser-resized images (1024px maximum edge, JPEG, each under 1.5 MiB) are sent over the same-origin Bun server to the OpenAI Responses API.
6. On the right, orbit the generated Three.js scene. Click or select furniture by name to see its description, visible/inferred provenance and approximate confidence.
7. Click **Export GLB** to download editable geometry; or **Use scene in Braindance** to bring the scene into the main museum viewer and place narrative clues. The built-in room geometry and inference metadata are not physical measurements.

The compare dialog is side by side on desktop and stacked on small displays. Nothing is captured or uploaded automatically. The API request is paid and can fail, especially if images have little overlap or the account key is absent.

## What the OpenAI API returns

The backend in [braindance/openai-scene-server.ts](../braindance/openai-scene-server.ts) uses two `input_image` fields, the documented `text.format.json_schema` option and `store:false`. It returns a strictly constrained JSON scene graph, **not executable JavaScript**. The scene has:

- room `width`, `depth`, `height` and wall/floor/ceiling colors;
- up to 36 primitive objects (`box`, `cylinder`, `sphere`, `plane`) each with position, dimensions, rotation, material, confidence, evidence ('both', 'one', 'two', 'inferred') and description;
- viewing camera, observations and uncertainties.

The renderer in [public/braindance/openai-scene-client.js](../public/braindance/openai-scene-client.js) accepts only this constrained object structure and builds a Three.js scene in the browser. There is no `eval`, `Function`, model-authored JS execution, arbitrary resource loading from model output, external scripts, or handoff of the OpenAI API key.

The default server prompt represents the *accessible current Braindance conversation*, including the two-photograph room scene, editable objects, matching floor/walls/bed and improving fidelity with later captures. The separate linked [Create Threejs Room Scene conversation](https://chatgpt.com/c/6b16f01b-5ccc-83e9-8386-91a3bda0a57f) was not readable via the available browser integration, so the code **does not claim to reproduce its exact wording or details**. Use the editable priorities to supply any important specifics from that separate thread.

## Authentication, rate limits, privacy and cost

The server reads `OPENAI_API_KEY` from Fly secrets. It does not emit it to the client, and it does not log images or model-generated scene content. The POST route requires a matching browser `Origin`, JSON content type and two validated JPEG/PNG/WebP data URLs. Both input images are capped at **1.5 MiB** each and the request body at **4 MiB**. One request runs at a time, with **2 requests per IP per hour** and **12 requests per server instance per UTC day**, resetting on process restart. These in-memory caps are safeguards, not persistent authorization or a globally durable billing limit.

Set `BRAINDANCE_SCENE_ACCESS_TOKEN` in Fly secrets for an optional owner access code; the code is entered manually in the dialog and sent only to the server as an HTTP request header. The page never requests an OpenAI API token. Without the optional owner code the endpoint remains anonymously callable from the same origin within its small quotas. For broader access add proper user/session authentication and persistent quota storage, ideally with usage alerts. `BRAINDANCE_OPENAI_SCENE_MODEL` defaults to `gpt-4.1` and may be changed to a supported vision-capable structured-output model.

The application does not persist source images server-side. It sends them to the OpenAI API on explicit user action; API data handling is governed by OpenAI's API terms. Treat bedroom photographs as private content and avoid uploading sensitive material. `store:false` requests that OpenAI not store the response for stateful retrieval; it does not imply the API receives no data.

A missing `OPENAI_API_KEY` produces a non-working readiness state, without the scene being mocked as an API result. The existing local depth, all-frames Modal/COLMAP, and Gaussian-splat workflows remain independent.

## Technical limitations and improvement path

Two photos rarely constrain a complete architectural mesh, hidden surfaces, scale and furniture dimensions. This prototype prioritizes **editability and semantic coherence** with box/cylinder/sphere approximations. It cannot return a faithful dense 3D scan, photographic furniture textures or calibrated measurements from OpenAI vision alone.

For accuracy, combine structured semantic labels from OpenAI with COLMAP camera poses, dense geometry and known-size measurements; then position named scene objects against calibrated surfaces rather than trusting their guessed 3D coordinates. For photographic appearance, train Gaussian splats from multiple overlapping registered views or create textured meshes. Keep inferred details labeled as such. For legal/academic research, preserve originals, their provenance and explicit uncertainty.

## Further reading

- [OpenAI vision inputs](https://developers.openai.com/api/docs/guides/images-vision)
- [OpenAI Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs)
- [COLMAP](https://colmap.github.io/tutorial.html)
- [Braindance all-frame reconstruction](./braindance-webcam-video.md)
