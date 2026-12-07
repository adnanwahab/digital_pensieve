// Pure keyframe-selection helpers shared by the OpenAI video workflow.
// Recording and importing stay local until the user explicitly submits frames.
export const MIN_OPENAI_SCENE_FRAMES = 2;
export const MAX_OPENAI_SCENE_FRAMES = 12;
export const MAX_VIDEO_CANDIDATES = 36;
export const MAX_LOCAL_VIDEO_SECONDS = 120;
export const MAX_LOCAL_VIDEO_BYTES = 250 * 1024 * 1024;

export function evenlySpacedIndices(total, maximum = MAX_OPENAI_SCENE_FRAMES) {
  if (!Number.isSafeInteger(total) || total < 0 || !Number.isSafeInteger(maximum) || maximum < 1) return [];
  const count = Math.min(total, maximum);
  if (count === 1) return [Math.floor((total - 1) / 2)];
  return Array.from({length:count},(_,i)=>Math.round(i * (total-1)/(count-1)));
}
export function sampleTimestamps(duration, maximum = MAX_VIDEO_CANDIDATES) {
  if (!Number.isFinite(duration) || duration <= 0 || duration > 60 * 60) {
    throw new Error('The video has no usable duration. Please use an MP4 or WebM file with a seekable timeline.');
  }
  if (duration > MAX_LOCAL_VIDEO_SECONDS) {
    throw new Error('This demo accepts video clips up to 2 minutes. Trim the file locally before importing.');
  }
  const end = duration;
  const desired = Math.max(MIN_OPENAI_SCENE_FRAMES, Math.min(MAX_VIDEO_CANDIDATES, maximum, Math.ceil(end/2)+1));
  if (end < .1) return [0, Math.max(0,end*.75)];
  const first = Math.min(.15,end*.1);
  const last = Math.max(first,end-.15);
  return Array.from({length:desired},(_,i)=> first+(last-first)*i/(desired-1));
}
export function candidateSummary(frames, selected) {
  const keys = new Set(frames.map(f=>f.id));
  const selectedFrames = frames.filter(f=>selected.has(f.id));
  return {
    total:frames.length,
    selected:selectedFrames.length,
    valid: selectedFrames.length >= MIN_OPENAI_SCENE_FRAMES && selectedFrames.length <= MAX_OPENAI_SCENE_FRAMES,
    frameIds:selectedFrames.map(f=>f.id),
    staleKeys:[...selected].filter(id=>!keys.has(id))
  };
}
export function sourceFrameLabel(frame,index) {
  const suffix = typeof frame.time === 'number' && Number.isFinite(frame.time)
    ? ` · ${frame.time.toFixed(1)}s` : '';
  return `${index+1}. ${String(frame.name||'Captured frame').slice(0,65)}${suffix}`;
}
