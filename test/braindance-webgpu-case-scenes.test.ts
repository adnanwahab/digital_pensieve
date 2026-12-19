import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';

const file = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const data = async () => JSON.parse(await file('public/braindance/webgpu-casebook.json'));

describe('Braindance WebGPU reference fidelity contract', () => {
  test('nine independent scenarios, five user-provided video references', async () => {
    const d = await data();
    expect(d.schema).toBe('braindance-casebook/2.0');
    expect(d.scenes).toHaveLength(9);
    expect(new Set(d.scenes.map(x => x.visual_reconstruction.template)).size).toBe(9);
    expect(new Set(d.scenes.map(x => x.reference_video.youtube_id))).toEqual(
      new Set(['QmCSfg5jyik', '081wk6DwVzc', '2wQCtvV7C48', 'ln_dNy0lz8k', 'SySMZd90s_k'])
    );
  });

  test('all clues attach to 3D objects with explicit uncertainty and source records', async () => {
    const d = await data();
    const clues = d.scenes.flatMap(s => s.events);
    expect(clues.length).toBeGreaterThanOrEqual(53);
    expect(d.visual_fidelity.current).toContain('not');
    for (const scene of d.scenes) {
      const objects = new Set(scene.visual_reconstruction.objects.map(x => x.id));
      expect(scene.visual_reconstruction.fidelity.toLowerCase()).toContain('not pixel matched');
      expect(scene.reference_video.chapter_start_seconds).toBeGreaterThan(0);
      expect(scene.visual_reconstruction.path.length).toBeGreaterThanOrEqual(2);
      for (const e of scene.events) {
        expect(objects.has(e.anchor_id)).toBe(true);
        expect(e.source_url).toMatch(/^https:\/\//);
        expect(e.event_provenance).toBe('walkthrough_guide_crosscheck');
        expect(e.spatial_calibration).toBe('illustrative_unverified');
        if (e.editor_time_seconds_approx != null) {
          expect(e.editor_time_seconds_approx).toBeGreaterThanOrEqual(0);
          expect(e.editor_time_seconds_approx).toBeLessThanOrEqual(scene.duration_s_approx);
        }
      }
    }
  });

  test('viewer and renderer sources parse as JavaScript modules', async () => {
    const html = await file('public/braindance/webgpu-lab.html');
    const builder = await file('public/braindance/webgpu-scene-builder.js');
    const inline = html.match(/<script type="module">([\s\S]*?)<\/script>/);
    expect(inline).not.toBeNull();
    const parser = new Bun.Transpiler({ loader: 'js', target: 'browser' });
    expect(() => parser.transformSync(builder)).not.toThrow();
    expect(() => parser.transformSync(inline[1])).not.toThrow();
    expect(html).toContain('webgpu-scene-builder.js');
    expect(html).toContain('id="reference-video"');
    expect(html).toContain('id="reference-still"');
    expect(html).toContain('id="case-mode"');
    expect(html).toContain('id="scan-mode"');
    expect(html).toContain('createBraindanceDiorama(current)');
  });

  test('the casebook remains separate from real recorded sensor data and answers', async () => {
    const d = await data();
    const html = await file('public/braindance/webgpu-lab.html');
    expect(d.visual_fidelity.game_assets_included).toBe(false);
    expect(html).toContain('input type="file" accept=".spz"');
    expect(html).toContain('Pixel-level accuracy is not verified');
    expect(html).toContain('webgpu-answer-key.json');
    const answerKey = await file('public/braindance/webgpu-answer-key.json');
    expect(answerKey).toContain('braindance-answer-key/1.0');
  });
});
