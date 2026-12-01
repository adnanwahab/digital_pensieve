import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Rinnegan shared-vision painting is portable and interactive', async () => {
 const html = await readFile('public/visualizations/rinnegan-six-paths-shared-vision.html','utf8');
 assert.match(html, /<title>The Six Paths/);
 assert.match(html, /name="description"/);
 assert.match(html, /Shared vision/);
 assert.match(html, /Single Path/);
 assert.match(html, /Sound \+ body signals/);
 assert.equal(html.includes('<script src='), false);
 assert.equal(html.includes('rel="stylesheet" href='), false);
 const start = html.indexOf('<script>') + '<script>'.length;
 const end = html.indexOf('</script>', start);
 assert.ok(start >= 8 && end > start, 'inline interaction script exists');
 assert.doesNotThrow(() => new Function(html.slice(start, end)));
});
