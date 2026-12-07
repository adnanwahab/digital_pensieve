import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const client = join(root, 'client');
const sources = await Promise.all(['shell.html', 'commands.js', 'voice-controller.js', 'game.js'].map(name => readFile(join(client, name), 'utf8')));
const html = sources[0]
  .replace('/*__COMMANDS__*/', () => sources[1])
  .replace('/*__VOICE__*/', () => sources[2])
  .replace('/*__GAME__*/', () => sources[3]);
if (html.includes('/*__')) throw new Error('An Echo Swarm source placeholder remains.');
const output = join(root, '../public/visualizations/echo-swarm.html');
await mkdir(dirname(output), { recursive: true });
await writeFile(output, html);
console.log(`Built standalone Echo Swarm (${Buffer.byteLength(html)} bytes).`);
