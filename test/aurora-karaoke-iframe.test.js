import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
import { paintingMicrophonePolicy, paintingFrameAllow } from '../public/mueseum-mode/painting-links.js';

const base = 'https://digital-pensieve.fly.dev';
const karaoke = '/visualizations/aurora-karaoke.html';
const policy = (src, interactive = true) => paintingMicrophonePolicy(src, { interactive, base });

test('Braindance camera permission follows only the selected original exhibit', () => {
  const file = 'braindance-room-investigator.html';
  const original = '/visualizations/' + file;
  const allowed = "microphone; autoplay; fullscreen; camera 'self'";
  const denied = "microphone 'none'; autoplay 'none'; fullscreen 'self'; camera 'none'";
  expect(paintingFrameAllow(file, true)).toBe(allowed);
  for (const source of [original, base + original, original + '?v=2#scene']) {
    expect(paintingFrameAllow(file, true, source, base)).toBe(allowed);
    expect(paintingFrameAllow(file, false, source, base)).toBe(denied);
  }
  for (const source of [
    'https://outside.example' + original,
    'https://visitor:password@digital-pensieve.fly.dev' + original,
    original + '?edit=draft', original + '?fork=draft',
    '/api/edits/example/file', '/visualizations/other.html', 'about:blank',
  ]) {
    expect(paintingFrameAllow(file, true, source, base)).toBe(denied);
  }
  expect(paintingFrameAllow('other.html', true)).not.toContain('camera');
});

test('microphone delegation is limited to an opened first-party Aurora exhibit', () => {
  expect(policy(karaoke)).toBe("microphone 'self'");
  expect(policy(base + karaoke)).toBe("microphone 'self'");
  expect(policy(karaoke + '?demo=1#stage')).toBe("microphone 'self'");
  expect(policy(karaoke, false)).toBe("microphone 'none'");
  expect(paintingMicrophonePolicy(karaoke, { base })).toBe("microphone 'none'");
});

test('external origins, other paintings, forks, and opaque URLs receive no new microphone policy', () => {
  for (const src of [
    'https://outside.example' + karaoke,
    '//outside.example' + karaoke,
    'http://digital-pensieve.fly.dev' + karaoke,
    'https://digital-pensieve.fly.dev:9443' + karaoke,
    'https://digital-pensieve.fly.dev.outside.example' + karaoke,
    'https://visitor:password@digital-pensieve.fly.dev' + karaoke,
    '/visualizations/other.html',
    '/visualizations/nested/aurora-karaoke.html',
    '/visualizations/aurora-karaoke.html/fork',
    '/api/edits/example/file',
    '/mueseum-mode/image-frame.html?src=aurora-karaoke.html',
    'data:text/html,aurora-karaoke',
    'blob:https://digital-pensieve.fly.dev/example',
    'javascript:alert(1)',
    'https://[invalid',
  ]) {
    expect(policy(src)).toBe('');
    expect(policy(src, false)).toBe('');
  }
  expect(paintingMicrophonePolicy(karaoke, { interactive: true, base: 'file:///museum/' })).toBe('');
});

test('the shared frame helper delegates all three features to active first-party HTML paintings', () => {
  expect(paintingFrameAllow('aurora-karaoke.html', true, karaoke, base)).toBe("microphone; autoplay; fullscreen");
  expect(paintingFrameAllow('aurora-karaoke.html', false, karaoke, base)).toBe("microphone 'none'; autoplay 'none'; fullscreen 'self'");
  expect(paintingFrameAllow('aurora-karaoke.html', true, base + karaoke, base)).toBe("microphone; autoplay; fullscreen");
  for (const source of ['https://outside.example' + karaoke, '/api/edits/example/file', 'about:blank']) {
    expect(paintingFrameAllow('aurora-karaoke.html', true, source, base)).toBe("microphone 'none'; autoplay 'none'; fullscreen 'self'");
  }
  expect(paintingFrameAllow('echo-swarm.html', true)).toBe("microphone; autoplay; fullscreen");
  expect(paintingFrameAllow('echo-swarm.html', false)).toBe("microphone 'none'; autoplay 'none'; fullscreen 'self'");
  expect(paintingFrameAllow('other.html', true)).toBe('microphone; autoplay; fullscreen');
});

test('gallery previews retain their sandbox and the merged passive-device policy', () => {
  const gallery = readFileSync(new URL('../public/gallery/gallery.js', import.meta.url), 'utf8');
  expect(gallery).toContain("frame.setAttribute('sandbox', 'allow-scripts allow-same-origin')");
  expect(gallery).toContain('frame.setAttribute(\'allow\', "microphone \'none\'; camera \'none\'")');
  expect(gallery).not.toContain("microphone 'self'");
});

test('opened museum viewer delegates narrowly, and closing karaoke releases its frame', () => {
  const museum = readFileSync(new URL('../public/mueseum-mode/index.html', import.meta.url), 'utf8');
  expect(museum).toContain('frame.allow = paintingFrameAllow(file, true)');
  expect(museum).toContain('iframe.allow = paintingFrameAllow(artwork, false, iframe.dataset.src)');
  expect(museum).toMatch(/dialog\.addEventListener\('close',[\s\S]*?frame\.allow = paintingFrameAllow\(file, false\);[\s\S]*?frame\.src = 'about:blank'/);
  expect(museum).toContain("from '/mueseum-mode/painting-links.js?v=decorator-3'");
  expect(museum).toContain("if (!isVoicePainting(iframe.dataset.artwork)) return false;");
  expect(museum).toContain("window.dispatchEvent(new CustomEvent('museum:viewer-closed'))");
  expect(museum).not.toContain('microphone *');
});
