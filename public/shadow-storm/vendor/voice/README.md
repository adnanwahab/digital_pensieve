# Local voice assets

Pinned Vosk Browser 0.0.8 and Alpha Cephei small English US 0.15.
Load `vosk.js` as a classic script to expose `window.Vosk`. Fetch
`manifest.json`, concatenate its `parts` in order, verify SHA-256,
and pass a Blob URL for the resulting gzip archive to `Vosk.Model`.
The tar extractor strips the first `model/` path component.

Model loading does not require a speech-service connection. Audio
recognition runs in a local Web Worker; nothing uploads recordings.
The app still needs normal microphone permission. The first load
downloads approximately 45 MB of library and model assets.

Use `new Vosk.Model(blobUrl, -1)`, listen to `load` and `error`, then
`new model.KaldiRecognizer(audioContext.sampleRate, grammarJSON)`.
The upstream `createModel()` helper misses error rejection; use an
explicit error handler and timeout. Keep the model between commands.
Call `recognizer.remove()` and stop media tracks on microphone-off.

Rebuild with `python3 scripts/prepare-shadow-storm-voice.py` from the
repository root. Sources are checksum-verified before packaging.
