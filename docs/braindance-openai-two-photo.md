# Braindance · OpenAI video and multi-photo scene reconstruction

**Status:** An opt-in webcam-video / multi-photo capture modal plus a bounded OpenAI Responses API route that infers a semantic 3D scene and renders it beside the source frames in Three.js. This is **not** SLAM, calibrated photogrammetry, raw video understanding, or Gaussian-splat training.

## What to click

Open [Braindance in Digital Pensieve](https://digital-pensieve.fly.dev/visualizations/braindance-room-investigator.html) and choose **Scene reconstruction w/ OpenAI**. The modal title is **BRAINDANCE · VIDEO / MULTI-PHOTO OPENAI SCENE**.

Four local ways to supply frames:

1. **Enable webcam**, then **Capture photo** several times while moving to new positions.
2. **Enable webcam**, choose **Record video**, move slowly around the room, and choose **Stop recording**. The original clip stays local and can be downloaded from the modal; JPEG keyframes are saved about every two seconds (up to 36). No microphone is requested.
3. **Import video**: choose a browser-playable MP4/WebM file under 250 MiB and at most two minutes. The browser seeks through the clip, taking at most 36 representative screenshots. You can play the original clip in the modal. A raw video file is **not sent to OpenAI**.
4. **Import photos**: select 2–36 JPEG/PNG/WebP files; or **Use captured frames** to reuse photos and video keyframes already in the main Braindance timeline.

The keyframe strip allows checking/unchecking images. Up to **8 evenly spaced frames** are selected by default; use the timeline to change which **2–12 frames** will be uploaded. The two reference photos displayed near the strip are the first/last *selected* frames; this is an overview, not a limitation to two inputs. The original video, unselected images, and unrelated case notes are not transmitted.

Provide **Reconstruction priorities** and explicitly check the consent box before choosing **Scene reconstruction w/ OpenAI**. The generated Three.js view appears on the right. Drag to orbit, scroll to zoom, select furniture, view observed/inferred labels, export GLB or choose **Use scene in Braindance** to place clue pins.

## Where to find it in the OpenAI video modal

The Gaussian-splat loader is available in **two places** on the live Braindance page: (1) the left capture panel under **One 3D room · all frames** and (2) **inside Scene reconstruction w/ OpenAI**, directly underneath the right-hand Three.js preview under the heading **Photorealistic room · Gaussian splats**. Click **Open a trained Gaussian splat** to select a trained PLY/SPZ/SPLAT/KSPLAT file. It renders beside the left-hand video keyframes using the existing Spark + Three.js implementation. Click **Use Gaussian splat in Braindance** to transfer the original splat to the main viewer and place clue pins.

This is a **file importer**, not a training service. The separate OpenAI scene button still produces a primitive, inferred GLB room. The GPU/COLMAP service still returns an ordinary PLY point cloud. The separate Modal Splatfacto training script below remains experimental and has not been connected to either button. Because splats contain Gaussian scale, rotation, opacity and learned appearance, **Export GLB** is deliberately disabled when a splat is previewed.

## API contract and model selection

The museum's authenticated-to-provider Bun endpoint is `POST /api/braindance/openai-scene`. It accepts JSON `{images:[dataUrl,...],frameTimes:[number|null,...],notes:"..."}` with **2–12 JPEG/PNG/WebP images**, each at most **1 MiB**, and request body at most **16 MiB**. Video keyframe time offsets are optional and may be `null` for still photographs. The browser uses at most 960px JPEG images and recompresses locally before submission.

The server composes ordered `input_text` and `input_image` items for the [OpenAI Responses API](https://developers.openai.com/api/docs/guides/images-vision). It uses a supported vision-capable model (default `gpt-4.1`, configurable via `BRAINDANCE_OPENAI_SCENE_MODEL`) and strict JSON-schema output with room dimensions, furniture primitives (box/cylinder/sphere/plane), colors, positions, material labels, confidences, observations and uncertainties. It validates/clamps the scene before returning JSON. **No model-authored JavaScript or HTML is executed.** Synchronous responses are limited; no persistent job queue or raw live-video endpoint is implemented.

No `OPENAI_API_KEY` is exposed in browser code. The application performs OpenAI calls on user action only, and calls `store:false`. It does not persist videos or source photos in the application server. Avoid recording other people's private surroundings or private documents without consent. `store:false` is not a claim that OpenAI never processes or temporarily retains request data; consult their API policy.

## Usage controls

The current app uses an **in-memory** budget of one in-flight request, two requests/IP/hour, and 12 requests/server process/day. These limits reset on app restart and are not an account-wide billing cap. An optional `BRAINDANCE_SCENE_ACCESS_TOKEN` protects POSTs with a private owner code; without it the public endpoint is accessible within those limits. Set cost alerts separately for the OpenAI API, especially if enabling larger image batches.

## Accuracy and scene limitations

More frames can improve correspondence of visible objects across room viewpoints, especially when the camera translates instead of pivoting. But this endpoint is **semantic inference**, not a shared-camera-pose optimization; object dimensions and occluded surfaces remain guesses. The basic Three.js room uses primitive geometry, not textures or Gaussian splats. For a measured shared point cloud, use the separate [COLMAP all-frame reconstruction](braindance-webcam-video.md). For photographic realism, see [Gaussian splat training](braindance-gaussian-splats.md).

The default prompt takes design requirements from the accessible Braindance discussion: bed, mattress, pillows, headboard, desk, shelf/walls/window, shared room proportions, individually selectable geometry, visible source photos, and clue pins. The separate [Create Threejs Room Scene thread](https://chatgpt.com/c/6b16f01b-5ccc-83e9-8386-91a3bda0a57f) could not be read by the connected browser due its access restrictions, so any unique instructions from that thread must be pasted into **Reconstruction priorities**.

## Local development / verification

Clone the repo and install [Bun](https://bun.sh/). Then:

```bash
bun run server.ts
# Open: http://localhost:8080/visualizations/braindance-room-investigator.html
```

For paid OpenAI reconstruction locally, create an uncommitted `.env.local` with `OPENAI_API_KEY` and optionally `BRAINDANCE_OPENAI_SCENE_MODEL`; never paste keys into chat or commit them to Git. Camera access normally works at `localhost` as a trustworthy origin. To run tests:

```bash
bun test test/braindance-openai-scene.test.ts test/braindance-openai-video.test.ts test/braindance-openai-syntax.test.ts
```

Server: [braindance/openai-scene-server.ts](../braindance/openai-scene-server.ts). Browser: [public/braindance/openai-scene-client.js](../public/braindance/openai-scene-client.js), [openai-video-frames.js](../public/braindance/openai-video-frames.js). Camera video recorder: [video-capture.js](../public/braindance/video-capture.js).
