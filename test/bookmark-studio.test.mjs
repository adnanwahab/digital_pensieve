import test from 'node:test';
import assert from 'node:assert/strict';
import {parseBookmarks, describe, validDate} from '../public/bookmark-studio/model.js';

test('Reflect image embeds, canonical links and aliases retain order and string IDs',()=>{
  const content = [
    '---','title: Daily note','private: false','---',
    '# Today', 'https://x.com/ignored/status/123',
    '## X bookmarks','', '![](https://x.com/i/status/9876543210987654321)',
    '- [Ocean waves](https://twitter.com/artist/status/4321?x=2)',
    'https://mobile.twitter.com/artist/status/4321/photo/1',
    '### More','<https://x.com/i/web/status/4322>',
    '## X likes','https://x.com/ignored/status/1234',
    '## Twitter Bookmarks','- https://www.x.com/other/status/7777',
    '# Private journal', 'https://x.com/ignored/status/456'
  ].join('\r\n');
  const posts=parseBookmarks(content);
  assert.deepEqual(posts.map(p=>p.id), ['9876543210987654321','4321','4322','7777']);
  assert.equal(posts[1].author,'artist');
  assert.equal(posts[1].url,'https://x.com/i/status/4321');
  assert.equal(posts[1].text,'Ocean waves');
  assert.equal(describe(posts[1]).kind,'wave');
  assert.doesNotMatch(JSON.stringify(posts),/ignored|journal|Daily note/);
});

test('ignore code, comments, prose, quotes, other domains, and off-section links',()=>{
  const post = 'https://x.com/i/status/1';
  const md = ['~~~markdown','## X bookmarks',post,'~~~',post,
    '## X bookmarks','<!-- '+post+' -->','<!--',post,'-->',
    '> '+post,'    '+post,'\x60'+post+'\x60',
    'https://fake.example/https://x.com/i/status/22','https://x.com.bad.example/i/status/33',
    'https://twitter.com/i/status/34invalid',
    '\x60\x60\x60md',post,'\x60\x60\x60','## Tasks',post].join('\n');
  assert.deepEqual(parseBookmarks(md),[]);
  assert.deepEqual(parseBookmarks(post),[]);
});

test('private or incomplete frontmatter is rejected even with BOM and CRLF',()=>{
  for(const flag of ['private: true','"private": true # Yes',"private: 'true'"]) {
    assert.throws(()=>parseBookmarks('\uFEFF---\r\n'+flag+'\r\n---\r\n## X bookmarks'),RangeError);
  }
  assert.throws(()=>parseBookmarks('---\nprivate: false\n## X bookmarks'),RangeError);
  assert.equal(validDate('2028-02-29'),true);
  for(const day of ['2029-02-29','2028-2-3','../../daily','2028-01-01.md','',null]) assert.equal(validDate(day),false);
});

test('300 saved posts have independent, repeatable scenes, including after reordering',()=>{
  const embeds=Array.from({length:300},(_,n)=>'![](https://x.com/i/status/'+(n+100000)+')');
  const parse = lines=>parseBookmarks('## X bookmarks\n'+lines.join('\n'));
  const posts=parse([...embeds,...embeds]);
  assert.equal(posts.length,300);
  const specs=posts.map(p=>describe(p));
  assert.equal(new Set(specs.map(s=>s.seed)).size,300);
  assert.equal(new Set(specs.map(s=>s.kind)).size,8);
  assert.deepEqual(specs,parse([...embeds].reverse()).reverse().map(p=>describe(p)));
  assert.notEqual(describe(posts[0],1).seed,specs[0].seed);
  assert.equal(describe({...posts[0],text:'A kinetic garden'}).kind,'bloom');
});
