# Braindance · Webcam video to a shared 3D room

## One Three.js scene from the whole video

The museum has two deliberately different depth workflows. **Give it depth · one frame** is an immediate browser-local visual preview; its relative-depth geometry does not share coordinates with other frames. **One 3D room · all frames** prepares *every real captured/imported view in the current case* as a single compact case ZIP. Here **all frames means all sampled keyframes held in the case (currently at most 60), not every raw 30 FPS video frame**. Sampling redundant frames is standard for photogrammetry, but the camera must move slowly enough to retain overlap between samples. Fictional demonstration views are excluded. Do not combine unrelated rooms in one case.

Capture at least three overlapping images (for a full video walkthrough, typically many more), stop the recording, and click **Prepare all N frames for one 3D room**. The browser preserves the original frame count; it does not silently discard frames. It uses the original high-quality camera JPEGs when they fit the private gateway's upload budget (60 MiB safety target below the 64 MiB maximum). If necessary it progressively re-encodes all frames at 1600, 1280, or 1024 pixels with an explicit resolution notice. Original footage and the full case remain untouched on your device. If even the optimized ZIP will not fit, split the walkthrough and reconstruct smaller captures separately.

Click **Open private GPU studio**, sign in, **Open a case ZIP**, and choose **Upload frames and reconstruct**. Fly's authenticated CPU gateway submits the selected images to Modal COLMAP, which estimates camera poses and performs dense multi-view stereo on the images it can register. Select **Open reconstructed room** in the private studio. To see the same shared PLY in the public museum, export the point cloud from the private studio and use **Import scan** in the museum. This is one spatially registered point cloud rendered in Three.js, not many arbitrarily stacked independent depth planes. A poor scan may register only some frames, and the reconstruction has arbitrary scale unless calibrated.

**No recording is uploaded merely by opening the page or clicking Prepare.** The public museum has no private token. The actual GPU job is only started by an explicit authenticated upload in the private studio. Direct server-side video ingestion, cross-origin automatic case transfer, and live multi-frame fusion are not yet implemented. The GPU returns geometry, not an automatic production-quality textured mesh or Gaussian-splat scene.

## Current behavior (December 2026)

The public [Digital Pensieve exhibit](https://digital-pensieve.fly.dev/visualizations/braindance-room-investigator.html) now has a **Record room video** control. The browser records a video-only clip (no microphone) for at most 75 seconds. While recording, it captures **camera-source keyframes** directly from the live camera about every 1.25 seconds, capped by the case's 60-frame limit, saving them as JPEG (up to 1920 px on the longest edge). It avoids relying on video-file duration metadata or seeking, and the keyframes can be sharper than frames decoded from compressed recordings. The original video remains local and can be downloaded separately; it is not included in the case ZIP. No automatic upload occurs.

The workflow is: record video and capture overlapping images -> review selected images -> Export case -> open the owner's private Braindance GPU studio -> import the case ZIP -> explicitly upload the selected images -> Fly-authenticated CPU gateway -> Modal L4/COLMAP multi-view reconstruction -> return a unified colored PLY point cloud -> import into the museum's Three.js viewer and annotate.

**Important:** As deployed, the server consumes the *extracted images*, not a raw WebM/MP4. The public museum has no authenticated direct upload and intentionally does not proxy GPU jobs. A raw-video server endpoint would be a separate, protected change to the private gateway.

### Why the local Give it depth preview remains independent

Depth Anything V2 estimates relative depth for **one image**. It has no shared scale, camera pose, or registered surfaces across frames. The FOV slider is a visualization parameter, not calibration. Do not average depth maps from unrelated frames: that would produce ghosted surfaces. To fuse images, recover the relative camera poses and a shared coordinate frame using structure from motion (COLMAP), then run multi-view stereo or an alternative aligned reconstruction backend.

### How to obtain the best scan

1. Scan a static, well-lit room. Stop fans and moving people; limit camera autofocus/exposure changes.
2. Move around the room and sideways around furniture, keeping substantial overlap (aim to see each important object from at least three different camera positions). Rotating in place mostly creates a panorama, not depth triangulation.
3. Move slowly enough to avoid motion blur and rolling-shutter distortions. Use a phone rear camera if a built-in laptop webcam makes this awkward.
4. Keep your camera/lens/zoom/resolution settings fixed throughout a sweep. If they really are identical, check the same-camera option in the private studio.
5. Cover hidden sides by moving to new viewpoints. Blank walls, glass, mirrors, dark areas, and repeated patterns are difficult for photogrammetry.
6. Capture **sharp photos**, not only compressed video, when fine measurements or high-detail texture are important. More frames do not necessarily mean better registration; choose diverse, sharp views.
7. For metric scale and legal inspection, capture a known-size calibration target, measure camera intrinsics or use a depth-sensing device, and preserve original recordings and metadata. The demo is not a calibrated forensic tool.

### How to increase visual realism

- **Already implemented:** COLMAP estimates cameras and fuses visible colored geometry into a PLY point cloud. This fixes the independent-frame problem, but points may look sparse and surfaces can have gaps.
- **Next:** export a textured mesh (with cleaning and UV textures) for stable game collision, surfaces, and editable objects.
- **For the most photographic novel views:** train 3D Gaussian splatting from COLMAP-aligned photos (e.g., Nerfstudio Splatfacto). It adds a GPU training pipeline and a splat-specific Three.js viewer; the current point-cloud PLY loader must not be confused with a Gaussian-splat PLY loader. Splats can look photographic but do not automatically become editable 3D meshes or collision models.
- Use a **hybrid representation** for Braindance: splats for appearance, a simplified mesh for collision/picking, and a stable clue/object metadata layer.
- Improvements to quality should be measured with registered-view rate, reprojection error, scene coverage, held-out novel-view render quality, and, where scale is calibrated, geometric distance error.

### Proposed direct server video upload (not implemented)

On the private authenticated gateway: accept a bounded WebM/MP4 upload, enforce a strict byte/duration/frame-rate limit, use FFmpeg in a quarantined environment to validate and decode the recording, select sharp/diverse frames, and pass a normalized image archive to the existing idempotent GPU job endpoint. Never upload automatically because camera permission was granted. Preserve explicit consent and access control for each video, status and result. Avoid CPU-gateway request timeouts by using asynchronous jobs and bounded durable storage with a deletion/retention policy. This change requires redeploying the private gateway, not just publishing the museum HTML.

This plan separates transport from the actual reconstruction method and does not add idle GPU cost for viewing the exhibit.

Reference: [COLMAP capture guidance](https://colmap.github.io/tutorial.html), [MDN MediaRecorder](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder), [Nerfstudio Splatfacto](https://docs.nerf.studio/nerfology/methods/splat).
