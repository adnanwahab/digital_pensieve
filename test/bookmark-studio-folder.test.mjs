import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { openGraph } from '../public/bookmark-studio/folder.js';

const date = '2030-04-21';
const day = (...ids) => '## X bookmarks\n' + ids.map(id => `![](https://x.com/i/status/${id})`).join('\n');
const archive = (id, media) => JSON.stringify({
  kind: 'x-post', data: {
    id, author: { handle: 'artist' }, media,
    body: [{ type: 'text', text: 'Kinetic' }, { type: 'link', text: 'skip' }, { type: 'text', text: 'garden' }],
  },
});

function fixture() {
  const files = new Map();
  const reads = [];
  function directory(name, prefix = '') {
    return {
      name,
      async getDirectoryHandle(child) { return directory(child, prefix + child + '/'); },
      async getFileHandle(child) {
        const path = prefix + child;
        if (!files.has(path)) throw Object.assign(new Error('Missing file'), { name: 'NotFoundError' });
        const content = files.get(path);
        return { getFile: async () => ({
          size: content.length, lastModified: 42, async text() { reads.push(path); return content; },
        }) };
      },
    };
  }
  return { root: directory('graph'), files, reads };
}

test('daily handle follows new bookmarks and rejects invalid dates, missing and private notes', async () => {
  const { root, files, reads } = fixture();
  const read = await openGraph(await root.getDirectoryHandle('daily'));
  await assert.rejects(read('../notes'), TypeError);
  await assert.rejects(read(date), { name: 'NotFoundError' });
  files.set(`daily/${date}.md`, '---\nprivate: true\n---\n' + day(11));
  await assert.rejects(read(date), RangeError);
  files.set(`daily/${date}.md`, day(11));
  assert.equal((await read(date)).length, 1);
  files.set(`daily/${date}.md`, day(11, 22, 11));
  assert.deepEqual((await read(date)).map(p => p.id), ['11', '22']);
  assert.ok(reads.every(path => path === `daily/${date}.md`));
});

test('only matching archives enrich links and unchanged snapshots are not decoded twice', async () => {
  const { root, files, reads } = fixture();
  const read = await openGraph(root);
  files.set(`daily/${date}.md`, day(11, 22, 33, 44, 55, 66));
  files.set('assets/x/post-11.json', archive('11'));
  files.set('assets/x/post-22.json', archive('77'));
  files.set('assets/x/post-33.json', '{');
  files.set('assets/x/post-44.json', archive(44));
  files.set('assets/x/post-55.json', ' '.repeat(1024 * 1024 + 1));
  files.set('assets/x/post-77.json', archive('77'));
  const records = await read(date);
  assert.deepEqual(records.map(p => p.id), ['11', '22', '33', '44', '55', '66']);
  assert.equal(records[0].author, 'artist');
  assert.equal(records[0].text, 'Kinetic garden');
  assert.ok(records.slice(1).every(p => !p.text && !p.author));
  files.set('assets/x/post-33.json', archive('33'));
  assert.equal((await read(date))[2].text, 'Kinetic garden');
  assert.equal(reads.filter(p => p.endsWith('post-11.json')).length, 1);
  assert.ok(!reads.some(p => /post-(55|77)\.json/.test(p)));
  files.set('assets/x/post-11.json', archive('11').replace('Kinetic', 'Paper'));
  assert.equal((await read(date))[0].text, 'Paper garden');
});

test('poster colors come from a hashed local image and the bitmap is released', async () => {
  const { root, files } = fixture();
  const poster = 'https://example.invalid/media.jpg?size=small';
  const hash = createHash('sha256').update(poster).digest('hex');
  files.set(`daily/${date}.md`, day(11));
  files.set('assets/x/post-11.json', archive('11', [{ type: 'video', poster }]));
  const read = await openGraph(root);
  assert.equal((await read(date))[0].palette, undefined);
  files.set(`assets/x/url_sha256_${hash}.png`, 'pixels');
  let closed = false;
  const originalBitmap = globalThis.createImageBitmap, originalCanvas = globalThis.OffscreenCanvas;
  try {
    globalThis.createImageBitmap = async () => ({ close() { closed = true; } });
    globalThis.OffscreenCanvas = class {
      getContext() { return {
        drawImage() {},
        getImageData: () => ({ data: new Uint8ClampedArray([
          255,0,0,255, 0,255,0,255, 0,0,255,255, 0,255,255,255,
        ]) }),
      }; }
    };
    const [post] = await read(date);
    assert.deepEqual(post.palette, ['#f82020','#20f820','#2020f8','#20f8f8']);
    assert.ok(closed);
  } finally {
    if (originalBitmap) globalThis.createImageBitmap = originalBitmap;
    else delete globalThis.createImageBitmap;
    if (originalCanvas) globalThis.OffscreenCanvas = originalCanvas;
    else delete globalThis.OffscreenCanvas;
  }
});
