# CatCam Atlas · 100 virtual cameras + real multi-camera reconstruction

[Open the CatCam exhibit](https://digital-pensieve.fly.dev/visualizations/catcam-neighborhood.html) · [Museum painting](https://digital-pensieve.fly.dev/?painting=catcam-neighborhood.html)

## What is implemented

CatCam combines the original 100-cat, orbitable Three.js neighborhood with four simulation views:

- **100 Cat Cameras:** GPU-composited, time-sliced gallery of the 100 synthetic cat-mounted cameras.
- **Stitch Lab:** synthetic RGB-D rays aligned with known virtual poses, a fused occupancy/color map, and overlapping-view candidates.
- **Holo Data Field:** all 100 camera frusta, illustrative upload lines, spatial coverage density, and coverage history.
- **Live World:** neighborhood with moving cats and a growing, synthetic point cloud.

The fifth **Real Video / SLAM** tab is a separate, deliberately real-data workflow:

1. Click **Enable / add webcam** to grant camera-only permission, or add recorded video files and photos. Each selected file is a distinct input camera. A browser can access only the physical webcams the visitor has, not 100 remote feeds automatically.
2. On each video card click **Sample video** to extract up to ten spaced keyframes from the actual video pixels. Live cameras support **Capture** and **Auto scan · 2s**. No microphone is requested.
3. Watch the per-camera capture timeline. Its dots mean actual video frames captured, **not** geometrically registered 3D points.
4. Click **Export compatible Braindance / COLMAP ZIP** when at least three overlapping keyframes are available. The ZIP is created and downloaded locally with a dependency-free ZIP writer. It contains `case.json` (Braindance v1), `images/frame-0001.jpg` …, `catcam-capture.json` (source ID + capture timestamps) and `README.txt`.
5. Open the authenticated [private Braindance GPU studio](https://braindance-room-investigator.shel-bernstein123.chatgpt.site/), import the ZIP, and **explicitly upload** the selected images for COLMAP reconstruction. The museum does not transmit or automatically submit the source footage.
6. Import the resulting **ordinary colored PLY** back into CatCam to see a real registered point cloud. If you also have a text-exported COLMAP `images.txt`, import that to draw 3D camera frusta and path from the recovered world-to-camera quaternion/translation. Color-coded frusta indicate cameras where this tab can match registered filenames to local capture source metadata.
7. To view a **trained Gaussian splat**, produce a `.ply` / `.spz` splat with a separate GPU training step and import it in CatCam. Three.js and Spark 2.4 display the Gaussian model in an orbitable 3D viewer, independent of the ordinary PLY point representation. Existing optional trainer source: [`scripts/modal_braindance_splat.py`](../scripts/modal_braindance_splat.py); see [Gaussian splatting research notes](./braindance-gaussian-splats.md).

**Limit:** A single GPU case currently supports at most **60** real keyframes and a **60 MiB** ZIP. CatCam can list up to 100 source cameras, but cannot yet ingest 100 high-frame-rate RTSP streams or fuse disjoint batches into one guaranteed coordinate system. If you exceed this, start a new capture and align runs externally with shared visual landmarks.

## Technical boundary: SLAM vs COLMAP

- CatCam's 100-cat map has known synthetic camera poses and **does not prove** video reconstruction.
- The real-camera tab extracts **actual RGB video frames**, not synthetic ray casts. These images initially have *unknown* camera poses.
- The private studio uses **offline structure-from-motion (COLMAP)** to estimate camera intrinsics, extrinsics, and sparse/dense 3D geometry from matching visual features. Its pose-estimation components overlap those used in visual SLAM, but it is **not a live visual-SLAM implementation**. Importing COLMAP `images.txt` shows recovered camera paths, not simulated positions.
- Splat training (Nerfstudio Splatfacto) is a **separate GPU process** consuming overlapping real images and registered cameras. A standard RGB PLY does not automatically become an optimized Gaussian splat. There is no deployed public `Train splats` button.
- Real-time, synchronized 100-camera SLAM, loop closure, shared global origin across independent capture jobs, textured meshes, semantic motion tracking and automatic splat training remain future backend work.

## Privacy, security and provenance

- No camera permission until an explicit click; audio is disabled. A museum iframe may restrict camera permission, so open the painting in its own HTTPS tab to capture.
- Imported video files, sample frames and trained splat files stay in the browser unless **you** explicitly export and then submit the case from the private studio. Browser exports produce an offline local file, not an upload.
- Video scenes should be stationary while cameras translate; multiple unrelated rooms, time-separated changing objects or low-overlap cameras will not yield one reliable reconstruction.
- The capture manifest keeps per-image source ID, original filename/source label and sample timestamp. The results retain the distinction between **recorded**, **estimated/registered**, **generated/optimized** and **simulated** data. Synthetic fields are not presented as legal or forensic evidence.
- Camera poses have arbitrary metric scale without calibration; no claim is made that the reconstructed scene proves a past event independently of source data.

## Quality checks

- Source code is a single standalone HTML painting in `public/visualizations/catcam-neighborhood.html`. It uses CDN Three.js 0.180.0 and lazy-imports Spark 2.4.0 when loading splats.
- Tested locally: JavaScript syntax for both browser modules, expected UI element IDs and dependency-free ZIP archive opened successfully with Python `zipfile` and passed CRC integrity checking.
- Not yet GPU-smoke-tested in this environment: real webcams, CSP/frame permission behavior on deployed museum, large COLMAP scans, and live Spark rendering; deployment should be verified from an HTTPS browser before relying on those functions.

**References:** [COLMAP tutorial](https://colmap.github.io/tutorial.html) · [Spark loader](https://sparkjs.dev/docs/splat-mesh/) · [Braindance GPU integration](./braindance-webcam-video.md) · [Optional splat trainer](./braindance-gaussian-splats.md).
