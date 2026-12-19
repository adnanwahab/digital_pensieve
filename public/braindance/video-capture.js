// Local video recording. Only extracted frames enter the explicit private GPU upload.
export const MAX_RECORDING_SECONDS = 75;
export const MAX_RECORDING_BYTES = 180 * 1024 * 1024;
export function chooseRecordingMime(isSupported = globalThis.MediaRecorder?.isTypeSupported?.bind(globalThis.MediaRecorder)) {
  if (typeof isSupported !== 'function') return '';
  for (const mime of ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']) {
    if (isSupported(mime)) return mime;
  }
  return '';
}
export function videoSampleTimes(durationSeconds, remainingFrames, intervalSeconds = 1.25) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) throw new Error('Video duration is unavailable.');
  if (!Number.isFinite(intervalSeconds) || intervalSeconds <= 0) throw new Error('Invalid sampling interval.');
  if (!Number.isInteger(remainingFrames) || remainingFrames < 1) return [];
  const count = Math.min(remainingFrames, Math.max(1, Math.ceil(durationSeconds / intervalSeconds)));
  const start = Math.min(0.15, durationSeconds / 2);
  const end = Math.max(start, durationSeconds - 0.15);
  return Array.from({ length: count }, (_, index) => count === 1 ? durationSeconds / 2 : start + (end - start) * index / (count - 1));
}

export class RoomVideoRecorder {
  constructor({ onProgress = () => {}, onComplete = () => {}, onError = () => {} } = {}) {
    this.onProgress = onProgress; this.onComplete = onComplete; this.onError = onError;
    this.recorder = null; this.chunks = []; this.startedAt = 0;
    this.bytes = 0; this.timer = null; this.stopping = false; this.failed = false;
  }
  get active() { return Boolean(this.recorder); }
  start(stream) {
    if (this.active) throw new Error('A video is already being recorded.');
    if (!globalThis.MediaRecorder || !stream?.getVideoTracks?.().length) throw new Error('This camera or browser does not support video recording. Try the still-frame sweep instead.');
    const mimeType = chooseRecordingMime();
    // Video-only recording, even if a future stream has audio tracks.
    const videoOnly = new MediaStream(stream.getVideoTracks());
    const options = { videoBitsPerSecond: 6_000_000, ...(mimeType ? { mimeType } : {}) };
    const recorder = new MediaRecorder(videoOnly, options);
    this.recorder = recorder; this.chunks = []; this.bytes = 0; this.failed = false;
    this.stopping = false; this.startedAt = Date.now();
    recorder.ondataavailable = ({ data }) => {
      if (!data?.size) return;
      this.chunks.push(data); this.bytes += data.size;
      if (this.bytes >= MAX_RECORDING_BYTES) this.stop();
    };
    recorder.onerror = event => {
      this.failed = true;
      this.onError(new Error(event.error?.message || 'The browser could not continue recording video.'));
      this.stop();
    };
    recorder.onstop = () => {
      clearInterval(this.timer); this.timer = null;
      const durationSeconds = (Date.now() - this.startedAt) / 1000;
      const chunks = this.chunks; const failed = this.failed;
      const recordedType = recorder.mimeType.split(';')[0] || 'video/webm';
      this.recorder = null; this.chunks = []; this.stopping = false;
      if (failed) return;
      if (!chunks.length) { this.onError(new Error('The recording contained no playable video.')); return; }
      const extension = recordedType === 'video/mp4' ? 'mp4' : 'webm';
      const name = `braindance-room-${new Date().toISOString().replace(/[:.]/g, '-') }.${extension}`;
      const file = new File(chunks, name, { type: recordedType });
      this.onComplete(file, { durationSeconds, bytes: file.size });
    };
    try { recorder.start(1000); }
    catch (error) { this.recorder = null; throw error; }
    this.onProgress({ durationSeconds: 0, maxSeconds: MAX_RECORDING_SECONDS });
    this.timer = setInterval(() => {
      const durationSeconds = (Date.now() - this.startedAt) / 1000;
      this.onProgress({ durationSeconds, maxSeconds: MAX_RECORDING_SECONDS });
      if (durationSeconds >= MAX_RECORDING_SECONDS) this.stop();
    }, 500);
  }
  stop() {
    if (!this.recorder || this.stopping) return;
    this.stopping = true;
    if (this.recorder.state !== 'inactive') this.recorder.stop();
  }
  dispose() {
    if (!this.recorder) return;
    this.failed = true; this.stop(); clearInterval(this.timer);
  }
}
