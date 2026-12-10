import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Regression for the JavaScript replacement-string trap: `$$` must remain `$$`.
// A previous build used String.replace(..., templateString), which interpreted $$
// as a literal $, silently turning function $$ into function $ and breaking startup.
test('standalone HTML compiles and preserves the $$ selector', () => {
 const build = fileURLToPath(new URL('../scripts/build.mjs',import.meta.url));
 execFileSync(process.execPath,[build],{stdio:'pipe'});
 const html=readFileSync(new URL('../dist/collective-pensieve-demo.html',import.meta.url),'utf8');
 assert.match(html,/function \$\$\(selector\)/);
 assert.match(html,/function startCanvasFallback\(reason\)/);
 assert.match(html,/function renderGraphFallback\(summary\)/);
 const match=html.match(/<script type="module">([\s\S]*?)<\/script>/);
 assert.ok(match,'standalone should include an inline module');
 const dir=mkdtempSync(join(tmpdir(),'pensieve-standalone-'));
 try {
  const file=join(dir,'standalone.mjs');writeFileSync(file,match[1]);
  // Bun executes a module passed with --check; use Node's parse-only check.
  execFileSync(process.versions.bun?'node':process.execPath,['--check',file],{stdio:'pipe'});
 } finally{rmSync(dir,{recursive:true,force:true});}
});
