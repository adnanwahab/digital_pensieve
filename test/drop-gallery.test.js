import { test, expect } from 'bun:test';
import { readFileSync } from 'node:fs';
const drop=readFileSync('public/visualizations/drop-ripple-study.html','utf8');
const gallery=readFileSync('public/visualizations/drop-ripple-100-frame-gallery.html','utf8');
test('Drop uses the repository D3 v7 API and a no-WebGL graphics fallback',()=>{
  expect(drop).toContain('d3.scaleLinear()');
  expect(drop).toContain('d3.line()');
  expect(drop).toContain('d3.curveBasis');
  expect(drop).not.toContain('d3.svg.line()');
  expect(drop).not.toContain('d3.scale.linear()');
  expect(drop).toContain('drawFallback()');
});
test('100 frame gallery embeds 100 real paintings, first is Drop, and preserves hash links',()=>{
  const match=gallery.match(/const SEED_PATHS=(\[[^\n;]+\]);/);
  expect(match).toBeTruthy();
  const paths=JSON.parse(match[1]);
  expect(paths).toHaveLength(100);
  expect(new Set(paths).size).toBe(100);
  expect(paths[0]).toBe('drop-ripple-study.html');
  expect(paths.every(p=>/\.html?$/i.test(p))).toBe(true);
  expect(gallery).toContain("fetch('/api/visualizations'");
  expect(gallery).toContain("window.addEventListener('hashchange'");
  expect(gallery).not.toContain('Painting slot awaiting an exhibit');
});