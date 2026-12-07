# Sonic Water — Voice Ripple Lab

- Direct exhibit: https://digital-pensieve.fly.dev/visualizations/sonic-water.html
- Museum painting: https://digital-pensieve.fly.dev/?painting=sonic-water.html
- Collection search: https://digital-pensieve.fly.dev/gallery.html?q=sonic%20water

Speak, hum or play music near the microphone, then drag the speaker pucks around the water to explore interference. The three starting speakers respond to bass, mids and treble. Add up to eight sources, change their frequency routing and strength, or mute individual speakers. A silent synthetic signal works immediately; **Listen** explicitly enables a quiet audible test tone.

Drag empty water to orbit, scroll to zoom, choose **Overhead**, or click the water to drop a pebble. Water, Spectrum and Mesh appearances make different features of the simulation visible. Speaker list buttons support arrow-key movement and Shift for larger steps.

## Implementation

The exhibit is one self-contained file, `public/visualizations/sonic-water.html`, with inline CSS and bundled JavaScript. It has no CDN dependencies, chat runtime, sign-in requirement, backend service or API key. The existing museum server and Fly Docker image serve it directly.

AudioWorklet captures 1,024-sample PCM windows. Native WebGPU applies a Hann-windowed 512-bin DFT, aggregates 64 display bands, and computes RMS and smoothed bass/mid/treble envelopes. Those feature buffers feed the 256 × 256 finite-difference water simulation directly on the GPU. The water runs fixed 120 Hz simulation steps with bounded catch-up, damping and absorbing edges; an indexed mesh reconstructs normals and renders procedural reflections. Sound frequencies drive slower visible oscillators, so this is an expressive water instrument rather than calibrated acoustic measurement.

When no WebGPU adapter is available, the header clearly reports **CPU preview**. A smaller 64 × 64 wave simulation, Canvas 2D rendering and a radix-2 FFT preserve the interaction. Audio remains local in both modes.

## Microphone and embedding

Click **Enable microphone** and grant browser permission. The active original museum painting receives `allow="microphone; autoplay; fullscreen"` through the museum's existing frame helper. Passive gallery previews do not request microphone permission. The exhibit also sends `Permissions-Policy: microphone=(self)`.

If an outer frame or browser setting blocks access, use the direct exhibit link in its own tab. The app provides a direct-open link and distinguishes denied access, missing devices and unreadable input. The browser needs a real or forwarded audio input; a cloud browser without one cannot capture the local computer's microphone. Captured samples are never recorded, uploaded or monitored through the speakers.

## Verification

The source's five WGSL modules and six GPU pipelines were compiled and executed using native wgpu on a software adapter. All 512 audio spectrum bins matched a NumPy FFT reference within 0.00000323 in the tested signals, including high treble at 44.1 and 48 kHz. Water remained finite across 240 GPU steps with three sources; Water, Spectrum and Mesh renders were visually checked. Browser checks covered the compatibility path, speaker dragging, adding/routing sources, keyboard movement, camera controls and missing-microphone recovery.

Actual physical microphone capture and browser hardware-GPU performance require an appropriately equipped browser. These checks do not establish a hardware frame-rate guarantee.

## Attribution

Inspired by [three.js Compute Water](https://threejs.org/examples/webgpu_compute_water.html). The wave solver and renderer are an independent native WebGPU/WGSL implementation; no copy of Three.js or its assets is required.
