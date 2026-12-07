import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAINDANCE_IMPACT_NOTE } from '../public/gallery/model.js';

const source = process.argv[2] && resolve(process.argv[2]);
if (!source) throw new Error('Usage: node scripts/import-braindance.mjs /path/to/braindance-source');
const root = fileURLToPath(new URL('../', import.meta.url));
const destination = join(root, 'public/braindance');
const studio = 'https://braindance-room-investigator.shel-bernstein123.chatgpt.site';
// Copy only browser assets. Server entry points, configuration, job artifacts,
// environment files and local credentials never enter the public directory.
const assets = ['app.js', 'viewer.js', 'styles.css', 'cloud-client.js', 'cloud.css',
  'selection-client.js', 'selection-worker.js', 'depth-client.js', 'depth-worker.js',
  'video-capture.js', 'frame-fusion.js', 'splat-utils.js', 'openai-scene-client.js', 'openai-video-frames.js', 'openai-scene.css', 'gpu-setup.html', 'reconstruction-guide.html', 'reconstruct.py', 'braindance-source.zip'];
let html = await readFile(join(source, 'dist/index.html'), 'utf8');
// Fail BEFORE modifying the public museum if the private upstream is older than
// its local recording feature. Keep the current museum build instead of losing it.
if (!html.includes('id="record-video"') || !html.includes('id="fusion-prepare"') || !html.includes('id="splat-input"') || !html.includes('id="openai-open"') || !html.includes('id="openai-record-toggle"') || !html.includes('id="openai-frame-list"') || !html.includes('id="braindance-impact-note"')) {
  throw new Error('The upstream studio lacks the museum video, Gaussian splat, or OpenAI two-image comparison UI. Update the studio first; leaving the museum build unchanged.');
}
await mkdir(destination, { recursive: true });
for (const asset of assets) await copyFile(join(source, 'dist', asset), join(destination, asset));

if (!html.includes('<html lang="en">') || !html.includes('id="modal-connection-tagline"')) {
  throw new Error('Unexpected Braindance source markup; review the import transformations.');
}
html = html.replace('<html lang="en">', '<html lang="en" data-gpu-access="private-studio">')
  .replace('data-connection-state="disconnected" role="status" aria-live="polite">Modal not connected', 'data-connection-state="private-studio" role="status" aria-live="polite">Modal · private studio')
  .replace('Local capture · optional cloud reconstruction', 'Local capture · private GPU studio')
  .replace('Captures stay in this tab until you save, export, or explicitly upload selected frames for cloud reconstruction.', 'Captures stay in this tab until you save or export them. Uploading to the private GPU studio is a separate action.')
  .replace('Connect your GPU service in the capture panel, choose overlapping frames, then select Upload frames and reconstruct. A completed point cloud opens in this viewer.', 'Save your case ZIP, then choose Open private GPU studio in the capture panel. Sign in, open the case there, select overlapping frames, and explicitly start reconstruction. Export the finished PLY and use Import scan here to explore it and place clues.')
  .replace('Room reconstruction needs a separately deployed service.', 'Room reconstruction uses the linked private GPU studio or your own COLMAP installation.');
if (!html.includes('id="braindance-impact-note"')) {
  const note = BRAINDANCE_IMPACT_NOTE.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
  html = html.replace('    <div class="guide-grid">', `    <div id="braindance-impact-note" class="guide-callout"><h3>Clearer evidence, more informed decisions.</h3><p>${note}</p></div>\n    <div class="guide-grid">`);
}
await writeFile(join(destination, 'index.html'), html);
await writeFile(join(destination, 'gpu-config.json'), JSON.stringify({ authMode: 'private-studio', privateStudioUrl: studio, deploymentStatus: 'private-studio' }, null, 2) + '\n');
const guide = await readFile(join(destination, 'gpu-setup.html'), 'utf8');
await writeFile(join(destination, 'gpu-setup.html'), guide.replace('<html lang="en">', '<html lang="en" data-gpu-access="private-studio">'));

let design = await readFile(join(source, 'LIBRARY_DESIGN.md'), 'utf8');
design = design.replace(/\]\(dist\//g, '](../public/braindance/')
  .replace(/\]\((?:backend\/[^)]+|worker\/[^)]+|package\.json)\)/g, '](../public/braindance/braindance-source.zip)');
design = design.replace('## Recommendation', 'Server-source links below open the complete source ZIP. Browser-module links point to the museum copy.\n\n## Recommendation');
await writeFile(join(root, 'docs/braindance-library.md'), design);
await import('./sync-braindance.mjs');
console.log(`Imported ${assets.length} browser assets and the proposed library design. Cloud access remains in the private studio.`);
