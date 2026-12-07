import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';

const file = async path => readFile(new URL('../' + path, import.meta.url), 'utf8');

describe('Braindance recorded-video integration', () => {
  test('exposes video recording and a distinct one-frame depth control', async () => {
    const html = await file('public/braindance/index.html');
    expect(html).toContain('id="record-video"');
    expect(html).toContain('id="download-video"');
    expect(html).toContain('id="record-status"');
    expect(html).toContain('Give it depth · one frame');
    expect(html).toContain('private GPU studio');
  });

  test('the museum painting and canonical page contain identical controls', async () => {
    const [source, painting] = await Promise.all([
      file('public/braindance/index.html'),
      file('public/visualizations/braindance-room-investigator.html')
    ]);
    expect(painting).toBe(source.replace(/<head\b[^>]*>/i, '$&\n  <base href="/braindance/">'));
  });

  test('recordings never auto-upload and keyframes use the camera stream', async () => {
    const [app, recorder, cloud] = await Promise.all([
      file('public/braindance/app.js'),
      file('public/braindance/video-capture.js'),
      file('public/braindance/cloud-client.js')
    ]);
    expect(app).toContain('setInterval(grabRecordingFrame, 1250)');
    expect(app).toContain("source: 'webcam-video'");
    expect(recorder).toContain('new MediaStream(stream.getVideoTracks())');
    expect(cloud).toContain("privateStudioMode");
    expect(cloud).toContain('No video or images are uploaded from the museum');
    expect(app).toContain('roomVideoRecorder.dispose()');
  });
});
