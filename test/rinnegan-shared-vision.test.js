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
 assert.doesNotMatch(html, /<script\\b[^>]*\\bsrc=/i);
 assert.doesNotMatch(html, /<link\\b[^>]*rel=["']stylesheet["'][^>]*href=/i);
 const script = html.match(/<script>([\\s\\S]*?)<\\/script>/i);
 assert.ok(script, 'inline interaction script exists');
 assert.doesNotThrow(() => new Function(script[1]));
});
