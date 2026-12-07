import { describe, expect, test } from 'bun:test';
import { readFile } from 'node:fs/promises';

const read = async path => readFile(new URL('../'+path,import.meta.url),'utf8');

describe('Braindance Gaussian splats in the OpenAI video modal', () => {
  test('shows the full importer inside the comparison modal, not only the sidebar', async () => {
    const [html,painting] = await Promise.all([
      read('public/braindance/index.html'),
      read('public/visualizations/braindance-room-investigator.html')
    ]);
    expect(painting).toBe(html.replace(/<head\b[^>]*>/i,'$&\n  <base href="/braindance/">'));
    const dialog = html.slice(html.indexOf('<dialog id="openai-scene-dialog"'),html.indexOf('<dialog id="selection-dialog"'));
    expect(dialog).toContain('id="openai-splat-panel"');
    expect(dialog).toContain('Photorealistic room · Gaussian splats');
    expect(dialog).toContain('Open a trained Gaussian splat');
    expect(dialog).toContain('id="openai-splat-file"');
    expect(dialog).toContain('id="openai-splat-status"');
    expect(dialog).toContain('Splat rendering runs locally with WebGL2');
    expect(dialog).toContain('id="openai-scene-viewport"');
    expect(dialog).toContain('id="openai-use-scene"');
    // Keep the original sidebar importer for users who do not open the modal.
    expect(html).toContain('id="splat-import-panel"');
  });

  test('reuses the real Spark + Three.js splat viewer without pretending GLB export is a splat',async()=>{
    const [client,viewer,app] = await Promise.all([
      read('public/braindance/openai-scene-client.js'),
      read('public/braindance/viewer.js'),
      read('public/braindance/app.js')
    ]);
    expect(client).toContain("await import('./viewer.js')");
    expect(client).toContain("await pendingViewer.loadSplat(file)");
    expect(viewer).toContain("new SparkRenderer(");
    expect(client).toContain("onUseSplat=async()=>{}");
    expect(client).toContain("await onUseSplat(file)");
    expect(app).toContain("onUseSplat: async file =>");
    expect(app).toContain("await loadSplatFile(file)");
    expect(client).toContain("previewMode!=='openai'||!scene||!viewer");
    expect(client).toContain("Use Gaussian splat in Braindance");
    expect(client).toContain("releaseSplatPreview()");
    const importer = client.slice(client.indexOf('async function importTrainedSplat('),client.indexOf('function updateVideoStage()'));
    expect(importer).not.toContain("fetch(");
    expect(importer).not.toContain("/api/braindance/openai-scene");
  });

  test('viewer keeps GLB scene generation separate from trained splats and cleans resources',async()=>{
    const client=await read('public/braindance/openai-scene-client.js');
    const transpiler=new Bun.Transpiler({loader:'js'});
    expect(transpiler.transformSync(client).length).toBeGreaterThan(1000);
    expect(client).toContain("if(splatViewer){splatViewer.dispose();splatViewer=null;}");
    expect(client).toContain("scene=result.scene;previewMode='openai'");
    expect(client).toContain("if(previewMode==='splat'&&splatFile)");
  });
});
