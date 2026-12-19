import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { collection, filterCollection } from '../public/gallery/model.js';
import { PARTS, PART_MAP } from '../sites/contraption-voice-workshop/dist/catalog.js';
import { DEMOS } from '../sites/contraption-voice-workshop/dist/presets.js';

const source = new URL('../sites/contraption-voice-workshop/dist/', import.meta.url);
const published = new URL('../public/contraption-voice-workshop/', import.meta.url);
const painting = new URL('../public/visualizations/contraption-voice-workshop.html', import.meta.url);

async function filesUnder(directory, prefix = '') {
  const entries = await readdir(new URL(prefix, directory), { withFileTypes: true });
  const groups = await Promise.all(entries.map(entry => {
    const path = prefix + entry.name;
    return entry.isDirectory() ? filesUnder(directory, path + '/') : [path];
  }));
  return groups.flat().sort();
}

test('the saved voice workshop is discoverable separately from the original puzzle exhibit', async () => {
  const files = await readdir(new URL('../public/visualizations/', import.meta.url));
  const items = collection(files);
  const workshop = items.find(item => item.path === 'contraption-voice-workshop.html');
  assert.ok(workshop, 'The gallery must discover the new HTML painting.');
  assert.equal(workshop.title, 'Contraption Lab — Voice Workshop');
  assert.equal(workshop.category, 'Games & meaning');
  assert.equal(workshop.image, false);
  assert.ok(items.some(item => item.path === 'contraption-lab.html'), 'Keep the original puzzle exhibit.');
  for (const query of ['57 parts', 'voice commands', 'Jolt Three.js', 'Rube Goldberg']) {
    assert.ok(filterCollection(items, query, 'Games & meaning').includes(workshop), `Search: ${query}`);
  }
});

test('served workshop files match the editable source, including bundled vendor assets', async () => {
  const sourceFiles = await filesUnder(source);
  assert.deepEqual(await filesUnder(published), sourceFiles);
  for (const path of sourceFiles) {
    const [original, served] = await Promise.all([
      readFile(new URL(path, source)), readFile(new URL(path, published)),
    ]);
    assert.deepEqual(served, original, `${path} is out of sync; run the workshop sync script.`);
  }
});

test('the museum painting preserves the workshop page and resolves its local app assets', async () => {
  const [original, exhibit] = await Promise.all([readFile(new URL('index.html', source), 'utf8'), readFile(painting, 'utf8')]);
  const baseTag = exhibit.match(/\s*<base\b[^>]*href=["']([^"']+)["'][^>]*>/i);
  assert.ok(baseTag, 'The painting needs a base URL for its sibling modules and stylesheet.');
  const exhibitBase = new URL(baseTag[1], painting);
  assert.equal(exhibitBase.href, published.href);
  assert.equal(exhibit.replace(baseTag[0], ''), original);

  const pending = [];
  for (const match of original.matchAll(/<(script|link)\b[^>]*\b(?:src|href)=["']([^"']+)["'][^>]*>/gi)) {
    if (match[2].startsWith('data:')) continue;
    const url = new URL(match[2], exhibitBase);
    assert.ok(url.href.startsWith(published.href), `Page asset must be bundled locally: ${match[2]}`);
    assert.ok((await stat(url)).isFile(), `Missing page asset: ${fileURLToPath(url)}`);
    if (url.pathname.endsWith('.js')) pending.push(url);
  }
  assert.ok(pending.length > 0, 'The page must load its application module.');

  // Walk ESM dependencies as URLs, catching imports that work in the Site but
  // break under the museum base URL. Jolt embeds its WASM inside its JS file.
  const visited = new Set();
  while (pending.length) {
    const url = pending.pop();
    if (visited.has(url.href)) continue;
    visited.add(url.href);
    const text = await readFile(url, 'utf8');
    assert.ok(text.length > 0, `Empty module: ${fileURLToPath(url)}`);
    const imports = text.matchAll(/(?:^|[;\n])\s*(?:import|export)\s*(?:[^;'"`]*?\bfrom\s*)?["']([^"']+)["']/g);
    for (const [, specifier] of imports) {
      assert.ok(specifier.startsWith('.'), `Browser modules must use bundled imports: ${specifier}`);
      const dependency = new URL(specifier, url);
      assert.ok(dependency.href.startsWith(published.href), `Import leaves the workshop: ${specifier}`);
      assert.ok((await stat(dependency)).isFile(), `Missing module: ${fileURLToPath(dependency)}`);
      pending.push(dependency);
    }
  }
  for (const path of ['catalog.js', 'physics.js', 'vendor/jolt.js', 'vendor/three.module.js', 'vendor/three.core.min.js']) {
    assert.ok(visited.has(new URL(path, published).href), `Application dependency not reached: ${path}`);
  }
});

test('all 57 parts and starter-machine references survive source recovery', () => {
  assert.equal(PARTS.length, 57);
  assert.equal(new Set(PARTS.map(part => part.id)).size, 57);
  for (const id of ['domino', 'balloon', 'cannon', 'blank']) {
    const demo = DEMOS[id];
    assert.ok(demo, `Missing starter: ${id}`);
    const ids = new Set(demo.parts.map(part => part.id));
    assert.equal(ids.size, demo.parts.length, `${id} has duplicate part IDs.`);
    for (const part of demo.parts) {
      assert.ok(PART_MAP[part.type], `${id} uses unknown part ${part.type}.`);
      assert.ok(Number.isFinite(part.x) && Number.isFinite(part.y), `${id} has invalid part coordinates.`);
    }
    for (const link of demo.links ?? []) {
      assert.ok(ids.has(link.a) && ids.has(link.b), `${id} has an orphaned connection.`);
    }
  }
});
