import test from 'node:test';
import assert from 'node:assert/strict';
import { paintingFrameAllow, framePath, isVoicePainting } from '../public/mueseum-mode/painting-links.js';

test('Shadow Storm receives microphone access only in its selected original museum frame', () => {
  const painting = 'shadow-storm.html';
  const origin = 'https://digital-pensieve.fly.dev';
  const original = framePath(painting);
  assert.equal(original, '/visualizations/shadow-storm.html');
  assert.equal(isVoicePainting(painting), true);
  assert.equal(paintingFrameAllow(painting, true, original, origin), 'microphone; autoplay; fullscreen');
  assert.equal(paintingFrameAllow(painting, true, original + '?v=3', origin), 'microphone; autoplay; fullscreen');
  assert.match(paintingFrameAllow(painting, false, original, origin), /microphone 'none'/);
  for (const source of ['https://elsewhere.example' + original, original + '?edit=fork', original + '?fork=copy', '/edits/fork/file']) {
    assert.match(paintingFrameAllow(painting, true, source, origin), /microphone 'none'/);
  }
});
