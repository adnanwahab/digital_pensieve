# Braindance as a JavaScript library

**Status: proposed extraction, December 7, 2026.** The application and reconstruction HTTP service exist. The package names, factory functions, and TypeScript interfaces below are design proposals; they have not been implemented or published. The current [package.json](../public/braindance/braindance-source.zip) is private and contains no library build.

Server-source links below open the complete source ZIP. Browser-module links point to the museum copy.

## Recommendation

Yes: expose the existing browser workflow as a small JavaScript library, while retaining the reconstruction service behind an authenticated server. Start with a headless HTTP client and the existing standalone Three.js viewer. Add capture and local inference through separate, lazy entry points. An adapter for an application's existing Three.js scene can follow when DigitalPensieve needs that tighter integration.

The first public Digital Pensieve exhibit includes the full local workflow: webcam/photo/video capture, depth previews, MediaPipe object selection and manual refinement, the Three.js viewer, and clue authoring. Its public sample is the fictional demo room. Private room scans are not published as part of this integration. GPU reconstruction is an explicit handoff to the existing owner-private studio: export a case ZIP, open it in the signed-in studio, reconstruct there, and import the resulting PLY back into the museum exhibit. The public museum has no reconstruction proxy and does not authenticate to the private gateway.

This is an extraction of usable components, not a browser port of COLMAP. A JavaScript API can orchestrate a remote computation without implementing its reconstruction algorithm in JavaScript.

## What already exists

These are current source interfaces, not proposed package exports.

| Source | Current interface or responsibility | Extraction work |
| --- | --- | --- |
| [dist/cloud-client.js](../public/braindance/cloud-client.js) | `installCloudPanel({ getFrames, buildArchive, loadModel, notify })`; returns `{ refresh }`. HTTP, recovery, polling, and DOM controls are in one closure. | Separate a headless client from the UI. Add instance cleanup and injectable authentication/fetch. |
| [dist/viewer.js](../public/braindance/viewer.js) | `new BraindanceViewer(container, { onPlace, onSelect, onStats })`; `loadModel(file)`, `setFrame(...)`, `setClues(...)`, `setPinMode(...)`, `dispose()`. Owns its scene, renderer, camera, controls, and render loop. | Reuse as a standalone viewer first. Remove the assumption that selection utilities live in a UI module. |
| [dist/app.js](../public/braindance/app.js) | Camera acquisition, frame capture, video sampling, case import/export, IndexedDB save, and clue editing. Uses page IDs and module state. | Extract capture, archive creation, and case validation into instance-based modules. Keep the page editor in the application. |
| [dist/depth-client.js](../public/braindance/depth-client.js) | `new DepthEstimator()`, `estimate(dataUrl, onProgress)`, `terminate()`. Worker-backed relative depth. | Add common cancellation/lifecycle conventions and configurable asset URLs. |
| [dist/selection-client.js](../public/braindance/selection-client.js) | `ObjectSegmenter.segment(image, uv, onProgress)`, `cancel()`, `encodeSelection`, `decodeSelection`; `SelectionDialog` is page-specific UI. | Export the segmenter and mask codec independently; keep the dialog optional. |
| [worker/index.js](../public/braindance/braindance-source.zip) | Same-origin Sites proxy. Keeps the gateway service bearer on the server and relies on the private Site's identity/access policy. | Retain it in the owner-private studio. The public museum uses a file handoff and does not deploy this proxy. |
| [backend/gateway.py](../public/braindance/braindance-source.zip) | Authenticated asynchronous jobs, durable request IDs, cancellation, results, CPU polling. One global active-job slot. | HTTP transport is already reusable. Visitor ownership is a separate server change. |
| [backend/modal_worker.py](../public/braindance/braindance-source.zip), [backend/gpu_runtime.py](../public/braindance/braindance-source.zip), [dist/reconstruct.py](../public/braindance/reconstruct.py) | Actual multi-view COLMAP reconstruction and bounded GPU execution. | Keep these server-side; no browser provider credentials. |

The generated `dist/server/index.js` embeds the site assets. Change `worker/index.js` and source assets, then rebuild it; it is not a library source entry.

## What runs where

| Operation | Current execution | What it produces |
| --- | --- | --- |
| Webcam permission, capture, video sampling | Browser | A bounded set of images. No automatic upload. |
| Manual clue placement and mask painting | Browser | Authored annotations and source-image masks. |
| MediaPipe object selection | Browser worker | A mask around a clicked object in one paused image. The current SDK/model pair is pinned. |
| Depth Anything V2 preview | Browser worker; WebGPU when available, WASM fallback | Independently normalized relative inverse depth for one image. |
| PLY/GLB rendering, orbiting, clue interaction | Browser | An interactive view of supplied geometry. |
| Camera registration and sparse geometry | Native COLMAP in the service, or the local Python/COLMAP workflow | Shared relative coordinates for registered views. The helper currently chooses CPU feature extraction/matching. |
| Dense stereo and fusion | Compatible GPU COLMAP build; the deployed service uses a Modal L4 | A colored PLY point cloud, or a preserved sparse result when dense processing fails. |

Local inference still downloads runtime/model assets. It does not imply that a first visit works offline. The browser's GPU and the billable Modal GPU are different resources. The current browser depth implementation uses Transformers.js; it does not use MediaPipe to reconstruct a room. See the [current local workers](../public/braindance/depth-worker.js), [selection worker](../public/braindance/selection-worker.js), and [Transformers.js WebGPU documentation](https://huggingface.co/docs/transformers.js/en/guides/webgpu).

MediaPipe is useful for selecting an object as a clue. Its image mask does not supply camera poses, measured depth, or the object's room coordinates. Google's [Interactive Segmenter documentation](https://developers.google.com/edge/mediapipe/solutions/vision/interactive_segmenter?tab=Web) describes image selection; COLMAP's [reconstruction tutorial](https://colmap.github.io/legacy/3.13/tutorial.html) describes the separate structure-from-motion and multi-view stereo stages. Keep the pinned MediaPipe SDK and model together: the current Google examples use a newer interface than this prototype's `0.10.32` keypoint API.

Room capture needs overlapping views from different camera positions. Rotating a webcam in one position supplies weak depth information. A successful job also does not establish complete coverage of the bedroom. These capture and output limits are covered in [RECONSTRUCTION.md](RECONSTRUCTION.md).

## Proposed package boundaries

Use one package with separate exports first. `@digitalpensieve/braindance` is a suggested name only; no registry availability, ownership, or publication is claimed.

| Proposed import | Scope | Dependencies loaded by this entry |
| --- | --- | --- |
| `@digitalpensieve/braindance/core` | HTTP jobs, request recovery, polling, typed status/error data | Platform `fetch`; no Three.js, camera, model, or DOM startup |
| `@digitalpensieve/braindance/capture` | Explicit camera sessions, video sampling, image-only ZIP creation | Browser media APIs; ZIP implementation when needed |
| `@digitalpensieve/braindance/viewer` | Standalone `BraindanceViewer`, owning its canvas | Three.js and relevant loaders/controls |
| `@digitalpensieve/braindance/three` | Later: PLY/GLB parsing, an owned `Object3D` group, raycast/clue helpers | Host-compatible Three.js peer dependency |
| `@digitalpensieve/braindance/depth` | Optional relative depth worker | Transformers.js/model assets, lazily |
| `@digitalpensieve/braindance/mediapipe` | Optional object segmenter | MediaPipe/model assets, lazily |
| `@digitalpensieve/braindance/case` | Versioned clue/frame schemas, mask codec, case serialization | No inference engine |

The core and schema modules should import safely without `window` or `document`, including in a server-rendered application. Camera permission, worker creation, model downloads, and GPU warm-up happen only in explicit method calls. A React/Vue wrapper can manage the same objects; it need not become a separate implementation.

Ship worker files, WASM/model asset resolution, and TypeScript declarations with the package. Keep the existing tested dependency versions for the first extraction: Three.js `0.180.0`, Transformers.js `3.8.1`, MediaPipe Tasks Vision `0.10.32`, and fflate `0.8.2`. A later dependency upgrade should be intentional. Do not bundle a second Three.js instance into an adapter attached to the museum's existing scene. Let hosts configure asset locations for their CSP or self-hosted deployment.

## Proposed headless client

The minimum useful extraction is this API. Every method in this section is proposed.

```ts
type JobStatus =
  | "queued" | "starting" | "reconstructing" | "cancelling"
  | "ready" | "partial" | "failed" | "cancelled";

type Submission = {
  requestId: string;       // UUID, generated and saved before upload
  archive: Blob;           // immutable image-only ZIP
  dense: boolean;
  singleCamera: boolean;
};

const client = createReconstructionClient({
  baseURL: "/api",         // existing same-origin proxy route
  credentials: "same-origin",
  fetch: globalThis.fetch,
});

await client.capabilities();
await client.submit(submission, { signal });
await client.getJob(jobId, { signal });
await client.getRequest(requestId, { signal });
await client.wait(jobId, { signal, intervalMs: 5000, onStatus });
await client.result(jobId, { signal }); // bounded PLY Blob
await client.cancel(jobId);            // can return "cancelling"
await client.cancelRequest(requestId); // also handles an ambiguous upload
await client.warm();                   // explicit authorized action only
client.dispose();                      // local resource cleanup only
```

Methods should return the gateway's actual job state and report. Preserve `partial` as distinct from `ready`, `resultReady` as distinct from status, and the reported registration/scale limitations. Do not invent a percentage from stage names. Represent HTTP errors, upload acceptance uncertainty, and local aborts separately so the host can offer the right recovery action.

For an operator-only external gateway, allow an injected request-header callback that reads a case access token from memory. Do not supply a shared service token to visitors, store it in browser storage, or put a Modal credential in any browser API. This proposed client's `/api` example applies to an authorized studio or a future host with its own server authorization; the current public museum uses the explicit private-studio handoff instead.

### Proposed host workflow

This is illustrative future package usage for an authorized reconstruction host, not runnable code from this repository or the public museum's current connection path. `pendingStore`, `setStatus`, and `viewer` below are host-owned objects. The host must explain and explicitly enable local persistence of private image blobs if it uses IndexedDB for recovery.

```js
import { createReconstructionClient } from "@digitalpensieve/braindance/core";
import { createImageArchive } from "@digitalpensieve/braindance/capture";

const client = createReconstructionClient({ baseURL: "/api" });

async function reconstructSelectedFrames(frames, sameCamera) {
  const limits = await client.capabilities(); // CPU only
  const submission = {
    requestId: crypto.randomUUID(),
    archive: await createImageArchive(frames, {
      maxFrames: limits.maxFrames,
      maxBytes: limits.maxUploadBytes,
    }),
    dense: true,
    singleCamera: sameCamera,
  };

  // Save the exact immutable Blob and options, not just frame filenames.
  // The UI invokes this function only after an explicit upload action.
  await pendingStore.put(submission);
  const job = await client.submit(submission);
  await pendingStore.setJobId(submission.requestId, job.id);

  const finished = await client.wait(job.id, {
    intervalMs: 5000,
    onStatus: setStatus,
  });
  if (!finished.resultReady) throw new Error(finished.error || finished.status);

  const ply = await client.result(job.id);
  await viewer.loadModel(new File([ply], "room.ply"));
  return { job: finished, report: finished.report };
}
```

The surrounding UI must keep the saved submission when `submit` times out. It can recover through `getRequest(requestId)`. A retry reuses the original ZIP, options, and UUID. Rebuilding a ZIP can change its bytes even if it contains the same images; therefore a saved UUID must not be reused with a newly generated archive unless the original payload is reproduced exactly.

### Existing HTTP contract to wrap

The library does not need a new cloud API for the current single-owner workflow. Source: [backend/README.md](../public/braindance/braindance-source.zip) and [backend/gateway.py](../public/braindance/braindance-source.zip).

| Request | Behavior |
| --- | --- |
| `GET /api/capabilities` | CPU-only readiness, limits, retention, current active job. The current active-job field is private-owner data. |
| `POST /api/jobs?dense=true&singleCamera=false` | Raw ZIP body and UUID `Idempotency-Key`; returns HTTP 202 and durable job record. |
| `GET /api/requests/{uuid}` | Recover an admitted upload; 404 can mean its original upload is still in flight. Cancelled/expired requests can return 410. |
| `DELETE /api/requests/{uuid}` | Persist a cancellation tombstone for an unrecorded upload, or cancel its known job. A completed result is retained. |
| `GET /api/jobs/{id}` | Current job/report; polling does not invoke GPU methods. |
| `GET /api/jobs/{id}/result` | PLY for a `ready` or `partial` result. |
| `DELETE /api/jobs/{id}` | Request cancellation; wait for acknowledgement rather than assuming the GPU has stopped. |
| `POST /api/activity` | Explicit GPU warm-up. Never call from mount, health checks, or routine polling. |

Current limits include 3–60 images, 64 MiB compressed upload, 80 MiB result, one admitted reconstruction, and a 30-minute reconstruction processing limit. Read capability values rather than duplicating them throughout the UI. There is no automatic queued multi-user service today. The one-hour idle window is a worker scaling setting; it does not mean that a browser must send hourly activity or that a page visit should start a GPU.

## Three.js integration and clue coordinates

For a self-contained exhibit, the existing `BraindanceViewer` is the quickest integration. It already loads PLY and self-contained GLB files, raycasts visible geometry, accepts a clue list, and disposes its owned renderer. The host supplies the container, imported file, clue persistence, and the Three.js import map or bundler setup. Do not import all of `app.js` as a library: it immediately assumes the complete page DOM exists.

For a museum that already has a Three.js scene, extract a smaller adapter that returns a group instead of creating a second renderer. A proposed later interface is:

```js
// Proposed adapter; these exports do not exist yet.
const room = await parseRoom(plyBytes, {
  format: "ply",
  sceneId: "museum-room-01",
  modelSha256,
});
museumScene.add(room.object3D);
room.setClues(clues);

// The host owns camera, renderer, controls, and pointer events.
const hit = room.pick(raycaster);
if (hit) saveClue({ title: "An object of interest", anchor: room.anchorForHit(hit) });

// During route teardown:
museumScene.remove(room.object3D);
room.dispose(); // only resources created/owned by this room
```

The adapter should store room-local anchors and convert raycast world positions through the room transform. Give every anchor a scene ID and geometry/version identity so replacing or repositioning a scan does not silently move clues onto unrelated geometry. The existing standalone viewer stores imported scene positions without a host transform; preserving that behavior is sufficient for the first extraction.

Keep source-image anchors separate: `frameId`, normalized `uv`, and optional selection mask. Each local depth preview has independent relative coordinates. The current service returns PLY and a report, not the calibration, per-image camera poses, and visibility/depth correspondence needed to project all source masks into its reconstruction. A future transfer feature must export and use those relationships; until then, author new scene clues after opening the reconstructed room. Meshes, point clouds, and Gaussian splats also need explicit format handling; the existing PLY loader is not a Gaussian-splat renderer.

The current case manifest is version 1. If a package introduces a discriminated image-anchor/room-anchor schema, version it and supply a migration rather than silently changing existing exported cases.

## Recovery, cancellation, and disposal

These are necessary API semantics, not optional presentation details.

1. **Save before sending.** Persist or expose the request UUID before the upload. After admission, expose the job ID immediately. Host storage keys should include endpoint and authenticated principal; the current page's fixed session-storage key is not a multi-user library design.
2. **An aborted fetch is ambiguous.** `AbortSignal` stops local upload/polling/download work. It does not prove that an already accepted GPU job stopped. Preserve the ID and expose recovery. Never create a fresh UUID automatically after a network error.
3. **A 404 does not settle a racing upload.** Before forgetting an unknown request, call the request cancellation endpoint and receive its durable acknowledgement. If it reveals a known job, continue tracking that job. A later arrival of the old upload must remain rejected.
4. **Cancellation has two phases.** `cancel` may return `cancelling`. Continue CPU polling until terminal acknowledgement. Do not release the UI's active-job state on a local button click. A completion racing with cancellation can leave a valid completed result.
5. **Disposal is local by default.** `client.dispose()` aborts its outstanding HTTP requests, stops timers, removes listeners, and rejects pending promises once. It does not send a cancellation request or warm the GPU. An application that wants remote cancellation must request and track it explicitly before teardown.
6. **Release owned browser resources.** Camera sessions stop tracks they opened; an injected stream needs an explicit ownership policy. Inference modules terminate workers and release owned image bitmaps/model state. Viewer teardown removes observers/listeners, stops its render loop, and disposes owned geometry, materials, and textures. An adapter must leave the host renderer and shared assets intact. Three.js documents the required explicit resource disposal in its [official guide](https://threejs.org/manual/pages/how-to-dispose-of-objects.html).

The current viewer already has `dispose`, depth has `terminate`, and the segmenter has `cancel`. The cloud panel returns only `refresh` and registers window listeners; add a real disposal contract during extraction. Also remove page-specific global IDs from any optional UI wrapper so two exhibits can coexist.

Webcam capture needs a secure browser context and user permission. An embedded exhibit also depends on the parent's camera Permissions Policy and iframe permission delegation. Provide an “open capture in its own tab” route for environments where embedding blocks access. See [MDN's browser media documentation](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia).

## Public DigitalPensieve access boundary

### Current limitation

The current proxy checks for a Sites-injected authenticated user ID and then forwards one shared gateway bearer. That is appropriate only in combination with the existing owner-private Site access policy. The gateway's `jobs` table has no owner/tenant column. Its job and request lookups are global, and capabilities can return the globally active job. A valid service bearer can operate on any known job.

Consequently, making the page public or admitting every signed-in museum visitor does not create private visitor workspaces. Job UUIDs and CORS are not object authorization. OWASP's [object authorization guidance](https://api-security.owasp.org/editions/2023/en/0xa1-broken-object-level-authorization/) requires checking permission for each accessed record.

### Public exhibit and private-studio handoff

The museum exposes the fictional demo and the full local capture, depth, selection, viewer, and clue tools. Visitors can open their own images, videos, case ZIPs, PLYs, and GLBs in their browser. Importing a private scan does not publish it to other visitors. Local save and file export remain explicit actions.

The GPU path is a file handoff:

1. Capture or import room views in Digital Pensieve and select **Save case for GPU studio** to download a case ZIP.
2. Open the trusted owner-private GPU studio in its own tab. Sign in there, then use **Open a case ZIP** to open the downloaded file. This link does not grant visitors access to the owner's account.
3. Explicitly upload selected views and reconstruct inside that private studio. Opening the studio alone does not start the GPU.
4. Export the reconstructed PLY and import it into the museum's local viewer to explore and place scene clues. Keep the case ZIP for images and existing source-frame notes; PLY alone does not carry those notes or transfer their image anchors into the reconstructed room.

The public page does not upload frames to the reconstruction service, expose its access token, or proxy GPU routes. Its studio badge describes the handoff, rather than claiming an authenticated GPU connection. A missing or invalid studio configuration should preserve local tools and explain that reconstruction is unavailable from this page. It must not turn into an unauthenticated reconstruction path.

Public builds mark their main page and setup guide with `data-gpu-access="private-studio"` on the HTML element. The client reads that marker before fetching configuration, keeps direct cloud controls hidden and inert, and adds a studio link only after validating its exact trusted destination. This keeps the public mode independent of a successful configuration download; standalone and private-studio deployments can retain their own connection workflow.

There is no cross-origin session bridge, automatic file transfer, or private-room publication in this integration. The existing owner-private studio retains the gateway and Modal credential boundary.

### Future direct visitor uploads, if separately requested

This is a later server feature, not a prerequisite for the current local exhibit or file handoff. Add server-side ownership before enabling direct museum uploads:

- Derive a stable principal from DigitalPensieve's verified server session. For anonymous sessions, create a high-entropy server-issued session with an appropriate expiry; do not treat an arbitrary browser header, local-storage user ID, or IP address as identity.
- Record `owner_id` on every job and pending/cancelled/expired request. Use an owner-scoped idempotency constraint such as `(owner_id, request_id)`. Bind ownership before accepting uploads so late-arriving requests and cancellation tombstones remain in the same scope.
- Authorize submission, status, request recovery, cancellation, and result download for that owner. Verify any forwarded principal at a trusted server boundary. If the private gateway stays behind a museum proxy, either put ownership checks in the gateway or maintain a durable authorization mapping in that proxy; filtering the interface alone is insufficient.
- Return only the caller's job details. Replace another visitor's `activeJob`, conflict `jobId`, or warm-up response details with an aggregate busy state. A global capacity of one GPU can coexist with private per-visitor jobs.
- Set admission limits per visitor and a global cost budget on the server. Keep the global one-worker bound. Restrict or omit visitor warm-up; repeated warm requests can sustain paid idle time even without uploads.
- Keep cookie-authenticated mutations protected against cross-site requests. The current proxy checks the request origin for POST and DELETE; adapt that to the host's authentication and CSRF design rather than trusting CORS alone.
- Keep raw scan results private unless their owner explicitly publishes them. The current 24-hour result cleanup is performed when the CPU gateway is awake and provider access works; it is not an exact wall-clock erasure guarantee. Publishing should create a deliberate, durable exhibit artifact outside transient job storage.

In that possible future design, the browser would authenticate to Digital Pensieve, its server would authenticate to the CPU gateway, and the CPU gateway would authenticate to Modal. Today, only the private studio follows that server-mediated reconstruction path. Neither a browser package nor a downloadable case archive should contain either service credential.

## Concrete extraction order

1. Extract and validate the headless client against the existing HTTP service, retaining UUID recovery and confirmed cancellation. Keep the current panel as one consumer of it.
2. Package the existing viewer and pure case/mask codecs with declarations and an explicit lifecycle. Use the public Digital Pensieve local workflow and fictional demo as the first consumer, retaining the private-studio file handoff.
3. Extract optional capture, depth, and object-selection modules. Lazy-load model assets and provide manual/image-import fallbacks.
4. Add a shared-renderer Three.js adapter only when the museum needs objects in its own scene graph.
5. Publish an npm package only after the API, licenses, asset delivery, and consumer integration are ready. If direct cloud uploads for multiple museum visitors are later requested, first implement visitor ownership and server quotas.

Focused acceptance checks should cover local capture/import/export, the explicit case ZIP/PLY handoff, missing or invalid public configuration, and repeated mount/unmount releasing camera/worker/render resources. The proposed authorized client also needs reload-after-upload recovery, idempotent retry, and cancellation-before-admission checks. Direct multi-user service work would require cross-visitor access-denial checks. Existing cloud smoke proof validates the reconstruction service; it does not establish a packaged SDK or visitor isolation.
