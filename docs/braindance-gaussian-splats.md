# Braindance Gaussian splats · experimental upgrade

**What works in the museum after this change:** Import a **trained** Gaussian-splat scene (`.ply`, `.spz`, `.splat`, `.ksplat`) using a lazy-loaded [Spark 2.4.0](https://sparkjs.dev/docs/splat-mesh/) renderer inside the existing Three.js scene. Orbit and place clue markers by ray-splat intersections. Scene import, save-on-device, export-case, and reload all preserve the splat file and scene-level clues. A normal COLMAP PLY must still use **Import scan**.

**What this does NOT do:** The existing Fly gateway and Modal L4 worker still perform COLMAP sparse+dense reconstruction to an **ordinary** colored PLY point cloud. They do not train, store, or return Gaussian splats. Simply changing the viewer cannot turn that point cloud into a photorealistic splat. Training requires a *separate* GPU operation using the original overlapping images and registered camera poses. The experimental Modal training function below has been added as source, **not deployed or GPU-smoke-tested**. No live splat endpoint or automatic browser-to-Modal connection is claimed.

## Where to find it in the OpenAI video modal

The Gaussian-splat loader is available in **two places** on the live Braindance page: (1) the left capture panel under **One 3D room · all frames** and (2) **inside Scene reconstruction w/ OpenAI**, directly underneath the right-hand Three.js preview under the heading **Photorealistic room · Gaussian splats**. Click **Open a trained Gaussian splat** to select a trained PLY/SPZ/SPLAT/KSPLAT file. It renders beside the left-hand video keyframes using the existing Spark + Three.js implementation. Click **Use Gaussian splat in Braindance** to transfer the original splat to the main viewer and place clue pins.

This is a **file importer**, not a training service. The separate OpenAI scene button still produces a primitive, inferred GLB room. The GPU/COLMAP service still returns an ordinary PLY point cloud. The separate Modal Splatfacto training script below remains experimental and has not been connected to either button. Because splats contain Gaussian scale, rotation, opacity and learned appearance, **Export GLB** is deliberately disabled when a splat is previewed.

## Capture and viewing

1. In [Braindance](https://digital-pensieve.fly.dev/visualizations/braindance-room-investigator.html), enable the webcam, capture a steady video of the same scene, and stop it. Move the camera, don't just pivot it.
2. Choose **One 3D room · all frames** to prepare a ZIP of overlapping JPEG images. Keep your original video locally.
3. If you have a GPU-capable computer with Nerfstudio and COLMAP, train Splatfacto using those images. Or use the experimental separate Modal trainer described below.
4. Return to Braindance, select **Import Gaussian splat**, and choose the trained `splat.ply` (or a compatible compressed splat).
5. Orbit and add clues. Splat ray picking is approximate; the scene is a learned appearance reconstruction, not calibrated forensic measurement.

Spark is distinct from the ordinary Three.js PLYLoader. A trained splat PLY contains `opacity`, `scale_0`, `rot_0`, and spherical-harmonic color fields. A normal point-cloud PLY contains spatial positions/colors and cannot render as a true Gaussian splat without fitting Gaussian parameters and optimizing appearances.

## Optional Modal GPU trainer (prototype, not deployed)

The [training function](../scripts/modal_braindance_splat.py) is a separate, intentionally authenticated-by-CLI worker. It validates a bounded input ZIP and limits the number and size of JPEGs, runs Nerfstudio's `ns-process-data images` (including COLMAP camera registration), trains `splatfacto`, and uses `ns-export gaussian-splat` to return a PLY to your computer. It creates no public GPU endpoint, published scan URL, or durable cloud storage.

On a computer already signed into the correct Modal workspace:

```bash
python3 -m pip install modal
modal run -e braindance scripts/modal_braindance_splat.py \
  --archive path/to/braindance-one-room.zip \
  --output ./my-bedroom-splat.ply \
  --steps 3000
```

The function requests **one L4** with `min_containers=0`, `max_containers=1`, and `scaledown_window=3600` seconds. A warm GPU may incur costs up to that idle window; heavy first-build image downloads/CUDA compilation can materially increase time and cost. The Python image, COLMAP environment, and Nerfstudio dependencies need a live GPU smoke test before relying on this command. In particular, the distribution's COLMAP build must support the feature-extraction and stereo settings used by your dataset. If training fails, keep the existing point-cloud path; the museum continues working.

If the output exceeds 80 MiB, convert it to a supported compressed splat format, or lower the training configuration; do not silently trim the file. Do not add the room images or trained splat to a public repository.

### Future production integration

Upgrade the **private** Fly CPU gateway and Modal job contract with an optional `output_format=gaussian_splat` (default remains ordinary point-cloud PLY). Allow the GPU pipeline to reuse the registered COLMAP cameras/images rather than run SfM twice. Persist the original image set/poses and trained splat with a retention policy. Use authenticated job/status/result endpoints and per-case ownership and rate limits; validate file sizes and output types, and expose a separate splat-Ply download. Only display a Gaussian-splat reconstruction option in the public museum if the owner has authorized the transfer. A regular PLY and a Gaussian-splat PLY must not share the same misleading loader.

### Quality and trustworthy interpretation

The result can look photorealistic from covered viewpoints but cannot magically recover unseen room surfaces. Matte textured furniture, stable lighting, camera translation, sharp images, calibrated intrinsics, and good coverage matter more than simply raising training steps. If a bed or wall is absent, record additional views. A photographic-looking splat can hallucinate or interpolate geometry and is not appropriate as an unqualified legal measurement. Keep source footage and model provenance separate from guesses and authored clues.

Sources: [Nerfstudio Splatfacto](https://docs.nerf.studio/nerfology/methods/splat.html) · [Nerfstudio custom datasets](https://docs.nerf.studio/quickstart/custom_dataset.html) · [Spark renderer](https://sparkjs.dev/docs/splat-mesh/) · [Modal autoscaling](https://modal.com/docs/guide/scale).
