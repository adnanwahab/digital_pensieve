import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';
import {
  realRoomFrames, roomFrameSummary, buildRoomReconstructionCase, MAX_ROOM_FRAMES
} from '../public/braindance/frame-fusion.js';

const makeFrame = (id, source = 'webcam-video', bytes = 48) => ({
  id, source, name: id, width: 800, height: 600, time: 1,
  createdAt: '2026-12-07T00:00:00Z',
  dataUrl: 'data:image/jpeg;base64,' + btoa(String.fromCharCode(...new Uint8Array(bytes).fill(16)))
});
const strToU8 = text => new TextEncoder().encode(text);
const zipSpy = () => {
  const calls = [];
  const zipSync = (entries, options) => {
    calls.push({ entries, options });
    const length = Object.values(entries).reduce((sum, v) => sum + v.byteLength, 0) + 100;
    return new Uint8Array(length);
  };
  return { zipSync, calls };
};

describe('Braindance registered-room case preparation', () => {
  test('collects all real video frames and photo views but excludes the fictional sample', () => {
    const frames = [
      makeFrame('v1'), makeFrame('v2', 'video-import'),
      makeFrame('photo', 'image-import'), makeFrame('fictional', 'fictional-demo-render')
    ];
    expect(realRoomFrames(frames).map(frame => frame.id)).toEqual(['v1', 'v2', 'photo']);
    expect(roomFrameSummary(frames)).toMatchObject({ count: 3, videoFrames: 2, otherFrames: 1, ready: true });
    expect(roomFrameSummary([]).ready).toBe(false);
    expect(roomFrameSummary(Array.from({ length: MAX_ROOM_FRAMES + 1 }, (_, i) => makeFrame(String(i)))).ready).toBe(false);
  });

  test('exports one compatible case with every room image but no unaligned depth or old model', async () => {
    const spy = zipSpy();
    const frames = [makeFrame('f1'), makeFrame('f2'), makeFrame('f3')];
    const clues = [
      { id: 'keep', sceneId: 'f2', provenance: 'user-authored', position: [0,0,0] },
      { id: 'drop', sceneId: 'demo-room-v1', provenance: 'fictional-demo', position: [0,0,0] }
    ];
    const result = await buildRoomReconstructionCase(frames, { zipSync: spy.zipSync, strToU8, clues });
    expect(result.frameCount).toBe(3);
    expect(result.videoFrameCount).toBe(3);
    expect(result.adjusted).toBeNull();
    const { entries } = spy.calls[0];
    const manifest = JSON.parse(new TextDecoder().decode(entries['case.json']));
    expect(manifest.format).toBe('braindance-case');
    expect(manifest.version).toBe(1);
    expect(manifest.frames).toHaveLength(3);
    expect(manifest.clues).toHaveLength(1);
    expect(Object.keys(entries).filter(key => key.startsWith('images/'))).toHaveLength(3);
    expect(Object.keys(entries).some(key => key.startsWith('depth/') || key.startsWith('scene/'))).toBe(false);
  });

  test('re-encodes all frames when needed, never drops frames without notice', async () => {
    const spy = zipSpy();
    const sizes = [];
    const frames = [makeFrame('a', 'webcam-video', 2500), makeFrame('b', 'webcam-video', 2500), makeFrame('c', 'webcam-video', 2500)];
    const result = await buildRoomReconstructionCase(frames, {
      zipSync: spy.zipSync, strToU8, budgetBytes: 5000,
      encodeJpeg: async (_, maxEdge, quality) => { sizes.push([maxEdge,quality]); return new Uint8Array(450); }
    });
    expect(result.frameCount).toBe(3);
    expect(result.adjusted?.maxEdge).toBe(1600);
    expect(sizes).toHaveLength(3);
    expect(Object.keys(spy.calls[0].entries).filter(key => key.startsWith('images/'))).toHaveLength(3);
  });

  test('rejects incomplete and oversized cases instead of presenting an independent depth stack as a room', async () => {
    const spy = zipSpy();
    await expect(buildRoomReconstructionCase([makeFrame('a'), makeFrame('b')], {zipSync:spy.zipSync, strToU8})).rejects.toThrow('at least three');
    await expect(buildRoomReconstructionCase(
      Array.from({length:61},(_,i)=>makeFrame(String(i))),{zipSync:spy.zipSync,strToU8}
    )).rejects.toThrow('at most 60');
  });

  test('the museum painting mirrors the canonical page and never exposes the private worker token', async () => {
    const root = new URL('../', import.meta.url);
    const [source, painting, client, app] = await Promise.all([
      readFile(new URL('public/braindance/index.html',root),'utf8'),
      readFile(new URL('public/visualizations/braindance-room-investigator.html',root),'utf8'),
      readFile(new URL('public/braindance/cloud-client.js',root),'utf8'),
      readFile(new URL('public/braindance/app.js',root),'utf8'),
    ]);
    expect(painting).toBe(source.replace(/<head\b[^>]*>/i, '$&\n  <base href="/braindance/">'));
    expect(source).toContain('id="fusion-prepare"');
    expect(source).toContain('Give it depth · one frame');
    expect(client).toContain("normalizePrivateStudioURL(config.privateStudioUrl)");
    expect(client).toContain("fullRoomLink.href = destination");
    expect(app).toContain('buildRoomReconstructionCase(state.frames');
    expect(source).not.toContain('BRAINDANCE_GATEWAY_TOKEN');
  });
});
