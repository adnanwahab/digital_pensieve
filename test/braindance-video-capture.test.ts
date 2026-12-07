import { describe, expect, test } from 'bun:test';
import { chooseRecordingMime, videoSampleTimes, MAX_RECORDING_SECONDS, MAX_RECORDING_BYTES } from '../public/braindance/video-capture.js';

describe('Braindance webcam video capture', () => {
  test('chooses an actually-supported video-only codec and falls back cleanly', () => {
    expect(chooseRecordingMime(type => type === 'video/webm;codecs=vp8')).toBe('video/webm;codecs=vp8');
    expect(chooseRecordingMime(() => false)).toBe('');
    expect(chooseRecordingMime(null)).toBe('');
  });

  test('extracts several distinct viewpoints from a 60-second walkthrough', () => {
    const times = videoSampleTimes(60, 60);
    expect(times.length).toBeGreaterThan(30);
    expect(times.length).toBeLessThanOrEqual(60);
    expect(times[0]).toBeGreaterThanOrEqual(0);
    expect(times.at(-1)).toBeLessThan(60);
    for (let i = 1; i < times.length; i++) expect(times[i]).toBeGreaterThan(times[i - 1]);
  });

  test('never exceeds available case slots or samples negative time', () => {
    expect(videoSampleTimes(65, 3).length).toBe(3);
    expect(videoSampleTimes(.1, 10)).toEqual([.05]);
    expect(videoSampleTimes(5, 0)).toEqual([]);
    expect(() => videoSampleTimes(NaN, 10)).toThrow();
    expect(() => videoSampleTimes(2, 10, 0)).toThrow();
  });

  test('has bounded, short, audio-free recording defaults', () => {
    expect(MAX_RECORDING_SECONDS).toBe(75);
    expect(MAX_RECORDING_BYTES).toBeLessThanOrEqual(180 * 1024 * 1024);
  });
});
