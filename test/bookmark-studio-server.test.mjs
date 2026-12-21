import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import worker, { createBookmarkHandler } from '../bookmark-studio/server.mjs';

const env = {
  REFLECT_REPOSITORY: 'sample/notes',
  REFLECT_GITHUB_TOKEN: 'test-only-github-token',
  REFLECT_STAGING_KEY: randomBytes(32).toString('hex'),
};
const route = 'https://museum.example/api/staging/bookmarks';
const day = 'date=2028-02-29';
const auth = { Authorization: `Bearer ${env.REFLECT_STAGING_KEY}` };
const request = (query = day, headers = auth) => new Request(`${route}?${query}`, { headers });
const note = 'Personal thoughts\n## X bookmarks\n\n![](https://x.com/i/status/1234567890123456789)\n\n## Work\nConfidential';

async function check(response, status) {
  assert.equal(response.status, status);
  assert.match(response.headers.get('cache-control'), /no-store/);
  assert.equal(response.headers.get('access-control-allow-origin'), null);
  const body = await response.json();
  for (const sensitive of ['Personal thoughts', 'Confidential', ...Object.values(env)]) {
    assert.ok(!JSON.stringify(body).includes(sensitive));
  }
  if (status !== 200) assert.equal(typeof body.error, 'string');
  return body;
}

test('only authenticated requests for a single calendar day can reach GitHub', async () => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response(note); };
  const handle = createBookmarkHandler({ env, fetchImpl });
  assert.equal(await handle(new Request('https://museum.example/api/visualizations')), null);
  await check(await worker.fetch(new Request('https://museum.example/'), env), 404);
  for (const invalid of [
    { REFLECT_STAGING_KEY: '' }, { REFLECT_STAGING_KEY: 'short' }, { REFLECT_GITHUB_TOKEN: '' },
    { REFLECT_GITHUB_TOKEN: env.REFLECT_STAGING_KEY }, { REFLECT_REPOSITORY: 'sample/..' },
    { REFLECT_REPOSITORY: 'sample/notes/other' },
  ]) {
    await check(await createBookmarkHandler({ env: { ...env, ...invalid }, fetchImpl })(request()), 503);
  }
  await check(await handle(new Request(route, { method: 'POST' })), 405);
  await check(await handle(request(day, {})), 401);
  await check(await handle(request(day, { Authorization: auth.Authorization + 'x' })), 401);
  for (const query of ['', 'date=2027-02-29', 'date=../secret', day + '%2F..', day + '&' + day, day + '&path=secret']) {
    await check(await handle(request(query)), 400);
  }
  assert.equal(calls, 0);
});

test('one fixed, read-only request per day yields just the bookmarks, including edits on refresh', async () => {
  const calls = [];
  const handle = createBookmarkHandler({ env, fetchImpl: async (url, options) => {
    calls.push({ url, options });
    return new Response(calls.length === 1 ? note : note.replace('1234567890123456789', '9876543210987654321'));
  } });
  for (const id of ['1234567890123456789', '9876543210987654321']) {
    const result = await check(await handle(request()), 200);
    assert.deepEqual(Object.keys(result).sort(), ['bookmarks', 'date']);
    assert.equal(result.date, '2028-02-29');
    assert.deepEqual(result.bookmarks.map(row => row.id), [id]);
  }
  assert.equal(calls.length, 2);
  for (const { url, options } of calls) {
    assert.equal(url, 'https://api.github.com/repos/sample/notes/contents/daily/2028-02-29.md');
    assert.equal(options.headers.Authorization, `Bearer ${env.REFLECT_GITHUB_TOKEN}`);
    assert.equal(options.headers.Accept, 'application/vnd.github.raw+json');
    assert.equal(options.redirect, 'error');
    assert.equal(options.cache, 'no-store');
    assert.ok(options.signal instanceof AbortSignal);
  }
});

test('private, oversized and unreadable notes fail without leaking upstream data', async () => {
  for (const [fetchImpl, status] of [
    [async () => new Response('---\nprivate: true\n---\n' + note), 403],
    [async () => new Response(note, { status: 404 }), 404],
    [async () => new Response(note, { status: 401 }), 502],
    [async () => new Response(note, { headers: { 'Content-Length': '3000000' } }), 413],
    [async () => new Response('x'.repeat(2 * 1024 * 1024) + note), 413],
    [async () => { throw new DOMException(note, 'TimeoutError'); }, 504],
    [async () => { throw new Error(note); }, 502],
  ]) {
    await check(await createBookmarkHandler({ env, fetchImpl })(request()), status);
  }
});
