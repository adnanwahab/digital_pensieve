# Braindance — Room Investigator

[Open the exhibit](https://digital-pensieve.fly.dev/visualizations/braindance-room-investigator.html) · [Visit in the museum](https://digital-pensieve.fly.dev/?painting=braindance-room-investigator.html) · [Private GPU studio](https://braindance-room-investigator.shel-bernstein123.chatgpt.site)

Capture overlapping webcam frames, import photos or video, estimate a frame's relative depth, select objects with MediaPipe or a manual brush, and place spatial clues in Three.js. A fictional procedural room is available before camera access. Imported PLY scans and self-contained GLB scenes can be explored and annotated. Case ZIPs preserve frames, masks, notes, and imported geometry.

## Capture and reconstruct

1. Open the exhibit full screen, choose **Enable camera**, and allow the browser's camera request. Camera capture contains no audio. Move slowly with overlapping views and avoid motion blur.
2. Capture frames or import photos/video. Local depth gives each frame an independent relative preview; it does not register cameras or fuse the room.
3. Choose **Save case for GPU studio**, then **Open private GPU studio**. Only its authorized owner can use the existing reconstruction account. Open the exported case there, choose the overlapping photographs, and explicitly submit reconstruction.
4. When reconstruction completes, open it in the studio and export its PLY. Back in this public exhibit, choose **Import scan** and add clues on the reconstructed geometry. Frame clues keep their original frame coordinates; they are not automatically transferred to a reconstructed room.

The public exhibit does not make reconstruction API calls or contain service credentials. All local tools remain usable without a cloud account. The GPU studio uses its existing server-authenticated connection to the Fly CPU gateway and Modal worker. A successful authenticated check there shows **Modal connected** and emits a sanitized transition-only console message. This confirms connectivity, not a running GPU.

## Runtime and cost behavior

The existing Modal worker is capped at one L4, with minimum zero and a 3,600-second idle window. An explicit reconstruction or warm-up starts demand. Viewing, editing clues, downloading a finished scan, and status polling do not invoke the GPU. Warm idle time is billable. No additional worker or public GPU proxy is deployed by the museum integration.

The museum has no owner session boundary suitable for the current single-owner queue. Public visitor reconstruction requires server-side job ownership, authorization on recovery/status/result/cancellation, and admission budgets. The library plan describes that separate extension.

## Source and maintenance

The museum's canonical frontend is `public/braindance/`. Run `node scripts/sync-braindance.mjs` after editing its HTML to regenerate the discoverable painting. The `<base href="/braindance/">` preserves module, worker, style, guide, and configuration URLs when the app runs inside the museum.

[The complete source download](../public/braindance/braindance-source.zip) includes the original application, private proxy, Fly gateway, Modal worker, reconstruction helper, and verification notes. It contains no runtime credentials. [The JavaScript library design](braindance-library.md) describes a proposed extraction; no npm package has been published.

Three.js, fflate, MediaPipe, and Transformers.js are pinned in the source. Model assets download when their optional feature is first used. The exhibit has no ChatGPT runtime dependency; only its optional private GPU studio link uses the separate hosted app.

## Verification

Run `bun test test/braindance.test.mjs test/gallery.test.js test/aurora-karaoke-iframe.test.js` for asset routing, catalog metadata, the status indicator, and active-frame camera delegation. Run `python3 scripts/verify-braindance-deployment.py` to compare production assets with the checkout without starting a GPU.

The existing backend smoke test reconstructed nine synthetic views into 60,605 dense colored points. That validates the deployed native reconstruction path, not the completeness or metric accuracy of an arbitrary bedroom scan. Hardware camera, WebGL2 selection, and WebGPU performance still depend on the visitor's browser and device.
