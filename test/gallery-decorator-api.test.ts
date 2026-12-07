import { afterAll, describe, expect, test } from 'bun:test';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGalleryDecorator, galleryDecoratorHealth, GALLERY_DECORATOR_LIMITS } from '../mini-symphony.ts';
import { normalizeColor, validateActions, validateCss } from '../public/voice-decorator/validation.js';

const root = mkdtempSync(join(tmpdir(), 'pensieve-decorator-'));
const pub = join(root, 'public');
for (const path of ['mueseum-mode', 'gallery', 'visualizations/nested']) mkdirSync(join(pub, path), { recursive: true });
const original = '<!doctype html><html><head><style>body{color:white}</style></head><body><h1 id="title">Original</h1><input id="speed" type="range" min="0" max="4"><script>window.sceneMarker = "original scene";</script></body></html>';
writeFileSync(join(pub, 'mueseum-mode/index.html'), '<html><body><h1>Museum</h1></body></html>');
writeFileSync(join(pub, 'gallery.html'), '<html><body><main id="grid"></main></body></html>');
writeFileSync(join(pub, 'gallery/style.css'), '#grid{display:grid;gap:12px}');
writeFileSync(join(pub, 'visualizations/nested/painting.html'), original);
writeFileSync(join(pub, 'visualizations/photo.png'), new Uint8Array([1, 2, 3]));
writeFileSync(join(root, 'private.html'), 'PRIVATE FILE MUST NOT BE READ');
symlinkSync(join(root, 'private.html'), join(pub, 'visualizations/escape.html'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const env = { OPENAI_API_KEY: 'server-openai-secret', OPENAI_MODEL: 'test-model' };
const painting = { target: 'painting', painting: 'nested/painting.html' } as const;
const style = { summary: 'Use a warm theme.', actions: [{ type: 'theme', value: 'warm' }] };
function reply(plan: unknown) {
  return Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(plan) }] }] });
}
function mockPlanner(plan = style, extra: Record<string, unknown> = {}) {
  return createGalleryDecorator({ env, fetch: (async () => reply(plan)) as typeof fetch, ...extra });
}
async function errorOf(promise: Promise<unknown>) {
  try { await promise; throw new Error('Expected request to fail'); } catch (error) { return error as any; }
}

describe('shared live operation validation', () => {
  test('CSS retains useful local styling and rejects loads, escapes and incomplete rules', () => {
    expect(validateCss('/* theme */ .card, h1 { color: #aaf; box-shadow: 0 2px 8px #000; }')).toBe('.card, h1 { color: #aaf; box-shadow: 0 2px 8px #000; }');
    for (const css of [
      '@import "https://evil.test/a.css";', '.card{background:url(https://evil.test/p)}',
      'a{background:u/**/rl(https://evil.test/p)}', 'a{background:u\\72l(x)}',
      'a{background:image-set("https://evil.test/a" 1x)}', 'a{behavior:expression(x)}',
      '</style><script>evil()</script><style>', 'a{color:red', 'a{color:red}/*', 'a{color:"red}',
      '@font-face{font-family:x;src:local(x)}'
    ]) expect(() => validateCss(css)).toThrow();
    expect(normalizeColor('midnight blue')).toBe('midnightblue');
    expect(normalizeColor('light-grey')).toBe('lightgrey');
  });

  test('entire plan rejects invalid ranges, unknown operations, and invented controls', () => {
    expect(validateActions([{ type: 'wallColor', value: 'MIDNIGHT BLUE' }, { type: 'lightIntensity', value: 1.2 }], { target: 'museum' })).toEqual([
      { type: 'wallColor', value: 'midnightblue' }, { type: 'lightIntensity', value: 1.2 }
    ]);
    for (const actions of [[{ type: 'eval', value: 'alert(1)' }], [{ type: 'frameScale', value: 10 }], [{ type: 'brightness', value: NaN }]]) {
      expect(() => validateActions(actions)).toThrow();
    }
    expect(() => validateActions([{ type: 'floorColor', value: 'red' }], { target: 'painting' })).toThrow();
    const controls = [{ name: 'Speed', type: 'range', min: 0, max: 4 }, { name: 'Color', type: 'select', options: ['blue', 'red'] }];
    expect(validateActions([{ type: 'control', name: 'Speed', value: 2 }], { controls })).toEqual([{ type: 'control', name: 'Speed', value: 2 }]);
    expect(validateActions([{ type: 'control', name: 'Palette', value: 'blue' }], { controls: [{ name: 'Palette', type: 'select', options: [{ label: 'Ocean blue', value: 'blue' }] }] })).toEqual([{ type: 'control', name: 'Palette', value: 'blue' }]);
    for (const action of [{ type: 'control', name: 'Speed', value: 99 }, { type: 'control', name: 'Missing', value: 1 }, { type: 'control', name: 'Color', value: 'gold' }]) {
      expect(() => validateActions([action], { controls })).toThrow();
    }
  });

  test('drafts require an explicit opaque-preview opt-in', () => {
    const draft = { type: 'draft', html: original, painting: painting.painting, summary: 'Draft' };
    expect(() => validateActions([draft])).toThrow();
    expect(validateActions([draft], { allowDraft: true })).toEqual([draft]);
    expect(() => validateActions([{ ...draft, painting: '../private.html' }], { allowDraft: true })).toThrow();
  });
});

describe('grounded server planning', () => {
  test('health is credential-free and missing-key errors preserve local commands', async () => {
    expect(galleryDecoratorHealth({})).toMatchObject({ configured: false, publishing: false, codeDrafts: false });
    expect(galleryDecoratorHealth(env)).toMatchObject({ configured: true, provider: 'openai', codeDrafts: true });
    expect(JSON.stringify(galleryDecoratorHealth(env))).not.toContain(env.OPENAI_API_KEY);
    const error = await errorOf(createGalleryDecorator({ env: {} }).decorateGallery('make it warm', pub));
    expect(error.status).toBe(503);
    expect(error.message).toContain('Live commands still work');
  });

  test('OpenAI receives the real target DOM and schema, with key only in the header', async () => {
    let request: any, url: string, headers: any;
    const planner = createGalleryDecorator({ env, fetch: (async (input, init) => {
      url = String(input); headers = init?.headers; request = JSON.parse(String(init?.body)); return reply(style);
    }) as typeof fetch });
    expect(await planner.decorateGallery('make it warm', pub, painting)).toEqual(style);
    expect(url!).toBe('https://api.openai.com/v1/responses');
    expect(headers.Authorization).toBe('Bearer ' + env.OPENAI_API_KEY);
    expect(request.store).toBe(false);
    expect(request.text.format.strict).toBe(true);
    const context = JSON.parse(request.input);
    expect(context.sourcePath).toBe('visualizations/nested/painting.html');
    expect(context.source).toContain('<h1 id="title">Original</h1>');
    expect(context.source).not.toContain('sceneMarker');
    expect(request.input).not.toContain(env.OPENAI_API_KEY);
    expect(readFileSync(join(pub, 'visualizations/nested/painting.html'), 'utf8')).toBe(original);
  });

  test('gallery uses actual stylesheet context, images never send binary pixels', async () => {
    const sources: string[] = [];
    const planner = createGalleryDecorator({ env, fetch: (async (_input, init) => {
      sources.push(JSON.parse(JSON.parse(String(init?.body)).input).source); return reply(style);
    }) as typeof fetch });
    await planner.decorateGallery('increase card spacing', pub, { target: 'gallery' });
    await planner.decorateGallery('make it warm', pub, { target: 'painting', painting: 'photo.png' });
    expect(sources[0]).toContain('#grid{display:grid;gap:12px}');
    expect(sources[1]).toContain('Still-image painting: photo.png');
  });

  test('browser select descriptors retain labels and validate their actual values', async () => {
    const controls = [{ name: 'Palette', type: 'select', options: [{ label: 'Ocean blue', value: 'blue' }, { label: 'Sunset', value: 'warm' }] }];
    let supplied: unknown;
    const result = { summary: 'Use ocean blue.', actions: [{ type: 'control', name: 'Palette', value: 'blue' }] };
    const planner = createGalleryDecorator({ env, fetch: (async (_url, init) => {
      supplied = JSON.parse(JSON.parse(String(init?.body)).input).controls;
      return reply(result);
    }) as typeof fetch });
    expect(await planner.decorateGallery('use ocean blue', pub, { ...painting, controls })).toEqual(result);
    expect(supplied).toEqual(controls);
  });

  test('paths and targets are rejected before any provider request, including symlinks', async () => {
    let calls = 0;
    const planner = createGalleryDecorator({ env, fetch: (async () => { calls++; return reply(style); }) as typeof fetch });
    for (const file of ['../private.html', '/private.html', '..\\private.html', 'escape.html', 'missing.html', 'nested/../painting.html', 'nested/painting.html\0']) {
      expect((await errorOf(planner.decorateGallery('edit', pub, { target: 'painting', painting: file }))).status).toBe(400);
    }
    expect((await errorOf(planner.decorateGallery('edit', pub, { target: 'unknown' as any }))).status).toBe(400);
    expect(calls).toBe(0);
  });

  test('unsafe provider actions fail atomically instead of partially applying the theme', async () => {
    const unsafe = { summary: 'Theme and external CSS', actions: [...style.actions, { type: 'css', css: 'body{background:url(https://evil.test/a)}' }] };
    expect((await errorOf(mockPlanner(unsafe as any).decorateGallery('update', pub))).code).toBe('invalid_plan');
    expect((await errorOf(mockPlanner({ summary: 'Oops', actions: [{ type: 'draft', html: original, painting: painting.painting }] } as any).decorateGallery('update', pub))).code).toBe('invalid_plan');
  });

  test('falls back to configured Anthropic and does not expose upstream error bodies', async () => {
    const calls: string[] = [];
    const planner = createGalleryDecorator({ env: { ...env, ANTHROPIC_API_KEY: 'anthropic-secret' }, fetch: (async (url, init) => {
      calls.push(String(url));
      if (calls.length === 1) return new Response('sensitive upstream details server-openai-secret', { status: 503 });
      const body = JSON.parse(String(init?.body));
      expect(body.tool_choice).toEqual({ type: 'tool', name: 'plan_edit' });
      return Response.json({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'plan_edit', input: style }] });
    }) as typeof fetch });
    expect(await planner.decorateGallery('warm', pub)).toEqual(style);
    expect(calls).toHaveLength(2);
    const failure = createGalleryDecorator({ env, fetch: (async () => new Response('server-openai-secret', { status: 401 })) as typeof fetch });
    const error = await errorOf(failure.decorateGallery('warm', pub));
    expect(error.status).toBe(502);
    expect(String(error)).not.toContain('server-openai-secret');
  });
});

describe('code drafts', () => {
  const patch = { summary: 'Rename the heading.', edits: [{ find: '<h1 id="title">Original</h1>', replace: '<h1 id="title">A new painting</h1>' }] };
  test('applies exact patches to selected HTML without altering its production source', async () => {
    let context: any;
    const planner = createGalleryDecorator({ env, fetch: (async (_url, init) => {
      context = JSON.parse(JSON.parse(String(init?.body)).input); return reply(patch);
    }) as typeof fetch });
    const result = await planner.decorateGallery('rename the heading', pub, { ...painting, mode: 'code' });
    expect(context.source).toContain('sceneMarker');
    expect(result.actions[0]).toEqual({ type: 'draft', html: original.replace(patch.edits[0].find, patch.edits[0].replace), painting: painting.painting, summary: patch.summary });
    expect(readFileSync(join(pub, 'visualizations/nested/painting.html'), 'utf8')).toBe(original);
  });

  test('uses the previous draft for cumulative edits', async () => {
    const previous = original.replace('>Original</h1>', '>First edit</h1>');
    const planner = mockPlanner({ summary: 'Second edit', edits: [{ find: '>First edit</h1>', replace: '>Second edit</h1>' }] } as any);
    const result = await planner.decorateGallery('second edit', pub, { ...painting, mode: 'code', draftHtml: previous });
    expect(result.actions[0].html).toContain('>Second edit</h1>');
  });

  test('server-owned insertion anchors add behavior without recopying minified source', async () => {
    let request: any;
    const inserted = '<script>document.addEventListener("DOMContentLoaded",()=>{const title=document.querySelector("#title");title.dataset.test="added";});</script>';
    const planner = createGalleryDecorator({ env, fetch: (async (_url, init) => {
      request = JSON.parse(String(init?.body));
      return reply({ summary: 'Added a title behavior.', edits: [{ anchor: 'body-end', position: 'before', text: inserted }] });
    }) as typeof fetch });
    const result = await planner.decorateGallery('add title behavior', pub, { ...painting, mode: 'code' });
    const context = JSON.parse(request.input);
    expect(context.insertionAnchors).toContainEqual({ id: 'body-end', text: '</body>', description: expect.any(String) });
    expect(context.insertionAnchors.some((anchor: any) => anchor.id === 'element:title')).toBe(true);
    expect(request.text.format.schema.properties.edits.items.anyOf[0].properties.anchor.enum).toContain('body-end');
    expect(result.actions[0].html).toBe(original.replace('</body>', inserted + '</body>'));
    expect(readFileSync(join(pub, 'visualizations/nested/painting.html'), 'utf8')).toBe(original);
  });

  test('one repair receives the precise mismatch and original source, then validates corrected insertions', async () => {
    const inputs: any[] = [], schemas: any[] = [];
    const planner = createGalleryDecorator({ env, fetch: (async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      inputs.push(JSON.parse(request.input)); schemas.push(request.text.format.schema);
      return reply(inputs.length === 1
        ? { summary: 'First attempt', edits: [{ find: '<h1 id = "title">Original</h1>', replace: '<h1>incorrect copied spacing</h1>' }] }
        : { summary: 'Repaired addition', edits: [{ anchor: 'element:title', position: 'before', text: '<button>Gold title</button>' }] });
    }) as typeof fetch });
    const result = await planner.decorateGallery('add a Gold title button', pub, { ...painting, mode: 'code' });
    expect(inputs).toHaveLength(2);
    expect(inputs[1].source).toBe(original);
    expect(inputs[1].repair.validationError).toContain('not in the source');
    expect(inputs[1].repair.mode).toBe('insertions-only');
    expect(schemas[1].properties.edits.items.properties.anchor.enum).toContain('body-end');
    expect(schemas[1].properties.edits.items.properties.find).toBeUndefined();
    expect(schemas[1].properties.edits.items.anyOf).toBeUndefined();
    expect(inputs[1].repair.rejectedEdits[0].find).toBe('<h1 id = "title">Original</h1>');
    expect(result.summary).toBe('Repaired addition');
    expect(result.actions[0].html).toContain('<button>Gold title</button><h1 id="title">Original</h1>');
    expect(result.actions[0].html).not.toContain('incorrect copied spacing');
  });

  test('multiple insertions at one server anchor are combined in response order without false overlap', async () => {
    let calls = 0;
    const planner = createGalleryDecorator({ env, fetch: (async () => {
      calls++;
      return reply({ summary: 'Added a button and its behavior.', edits: [
        { anchor: 'body-end', position: 'before', text: '<button id="gold">Gold title</button>' },
        { anchor: 'element:title', position: 'after', text: '<span>One</span>' },
        { anchor: 'body-end', position: 'before', text: '<script>document.querySelector("#gold").onclick=()=>document.querySelector("#title").style.color="gold";</script>' },
        { anchor: 'element:title', position: 'after', text: '<span>Two</span>' }
      ] });
    }) as typeof fetch });
    const result = await planner.decorateGallery('add Gold title', pub, { ...painting, mode: 'code' });
    expect(calls).toBe(1);
    expect(result.actions[0].html).toContain('<h1 id="title"><span>One</span><span>Two</span>Original</h1>');
    expect(result.actions[0].html).toContain('<button id="gold">Gold title</button><script>');
    expect((result.actions[0].html as string).match(/<\/body>/g)).toHaveLength(1);
  });

  test('invalid anchor IDs and new-host insertions fail without repair or validation relaxation', async () => {
    for (const [edit, code] of [
      [{ anchor: 'invented-anchor', position: 'before', text: '<button>Wrong</button>' }, 'invalid_patch'],
      [{ anchor: 'body-end', position: 'before', text: '<img src="https://new-host.test/p">' }, 'invalid_draft'],
    ] as const) {
      let calls = 0;
      const planner = createGalleryDecorator({ env, fetch: (async () => { calls++; return reply({ summary: 'Invalid', edits: [edit] }); }) as typeof fetch });
      expect((await errorOf(planner.decorateGallery('edit', pub, { ...painting, mode: 'code' }))).code).toBe(code);
      expect(calls).toBe(1);
    }
  });

  test('a repair rejects copied replacements even if a provider ignores its insertion-only schema', async () => {
    let calls = 0;
    const planner = createGalleryDecorator({ env, fetch: (async () => {
      calls++; return reply({ summary: 'Wrong', edits: [{ find: 'PRIVATE_GENERATED_DETAIL', replace: 'bad' }] });
    }) as typeof fetch });
    const error = await errorOf(planner.decorateGallery('edit', pub, { ...painting, mode: 'code' }));
    expect(error.code).toBe('invalid_patch'); expect(calls).toBe(2);
    expect(error.message).not.toContain('PRIVATE_GENERATED_DETAIL');
  });

  test('rejects ambiguous patches, newly loaded hosts, unsupported targets and large source', async () => {
    expect((await errorOf(mockPlanner({ summary: 'broken', edits: [{ find: 'not present', replace: 'x' }] } as any).decorateGallery('edit', pub, { ...painting, mode: 'code' }))).code).toBe('invalid_patch');
    const external = { summary: 'external', edits: [{ find: '</body>', replace: '<img src="https://evil.test/p"></body>' }] };
    expect((await errorOf(mockPlanner(external as any).decorateGallery('edit', pub, { ...painting, mode: 'code' }))).code).toBe('invalid_draft');
    expect((await errorOf(mockPlanner().decorateGallery('edit', pub, { target: 'museum', mode: 'code' }))).status).toBe(400);
    expect((await errorOf(mockPlanner().decorateGallery('edit', pub, { target: 'painting', painting: 'photo.png', mode: 'code' }))).status).toBe(400);
    expect((await errorOf(mockPlanner().decorateGallery('edit', pub, { ...painting, mode: 'code', draftHtml: 'x'.repeat(200001) }))).status).toBe(400);
    const oversized = { summary: 'Too large', edits: [{ find: '</body>', replace: 'x'.repeat(200000) + '</body>' }] };
    expect((await errorOf(mockPlanner(oversized as any).decorateGallery('edit', pub, { ...painting, mode: 'code' }))).code).toBe('draft_too_large');
    expect(() => validateActions([{ type: 'draft', html: 'x'.repeat(200001), painting: painting.painting }], { allowDraft: true })).toThrow();
  });
});

describe('bounded work and failure recovery', () => {
  test('queues requests in order, rejects excess capacity and recovers after a bad response', async () => {
    const releases: Array<() => void> = [];
    const order: string[] = [];
    const planner = createGalleryDecorator({ env, fetch: (async (_url, init) => {
      order.push(JSON.parse(JSON.parse(String(init?.body)).input).command);
      await new Promise<void>(resolve => releases.push(resolve));
      if (order.length === 1) return new Response('bad JSON');
      return reply(style);
    }) as typeof fetch });
    const jobs = Array.from({ length: 4 }, (_, i) => planner.decorateGallery('command ' + i, pub).then(value => value, error => error));
    expect((await errorOf(planner.decorateGallery('overflow', pub))).status).toBe(429);
    for (let i = 0; i < 4; i++) {
      while (!releases.length) await Bun.sleep(1);
      expect(order).toHaveLength(i + 1);
      releases.shift()!();
      await jobs[i];
    }
    expect((await jobs[0]).status).toBe(502);
    expect(await jobs[3]).toEqual(style);
    expect(order).toEqual(['command 0', 'command 1', 'command 2', 'command 3']);
    expect(planner.pending()).toBe(0);
    expect(planner.isBusy()).toBe(false);
  });

  test('request budget resets at the next minute and handles a zero test clock', async () => {
    let time = 0;
    const planner = mockPlanner(style, { now: () => time });
    for (let i = 0; i < GALLERY_DECORATOR_LIMITS.requestsPerMinute; i++) await planner.decorateGallery('theme', pub);
    expect((await errorOf(planner.decorateGallery('theme', pub))).status).toBe(429);
    time = 60000;
    expect(await planner.decorateGallery('theme', pub)).toEqual(style);
  });

  test('waiting commands expire promptly without later sending an AI request', async () => {
    let release: () => void, calls = 0;
    const planner = createGalleryDecorator({ env, queueWaitMs: 5, fetch: (async () => {
      calls++; await new Promise<void>(resolve => { release = resolve; }); return reply(style);
    }) as typeof fetch });
    const first = planner.decorateGallery('first', pub);
    while (!release!) await Bun.sleep(1);
    const error = await errorOf(planner.decorateGallery('expired', pub));
    expect(error.status).toBe(429); expect(error.code).toBe('queue_timeout');
    release!(); await first; await Bun.sleep(1);
    expect(calls).toBe(1); expect(planner.pending()).toBe(0);
  });

  test('a stalled provider times out and releases the queue', async () => {
    const planner = createGalleryDecorator({ env, timeoutMs: 8, fetch: (async (_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    })) as typeof fetch });
    expect((await errorOf(planner.decorateGallery('theme', pub))).status).toBe(504);
    expect(planner.pending()).toBe(0);
  });

  test('repair shares the total provider deadline instead of starting a new full timeout', async () => {
    let calls = 0;
    const planner = createGalleryDecorator({ env, timeoutMs: 1000, totalProviderMs: 12, fetch: (async (_url, init) => {
      calls++;
      if (calls === 1) return reply({ summary: 'Bad anchor', edits: [{ find: 'nonexistent anchor', replace: 'x' }] });
      return new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
    }) as typeof fetch });
    const start = performance.now();
    expect((await errorOf(planner.decorateGallery('edit', pub, { ...painting, mode: 'code' }))).status).toBe(504);
    expect(performance.now() - start).toBeLessThan(500);
    expect(calls).toBe(2); expect(planner.pending()).toBe(0);
  });
});
