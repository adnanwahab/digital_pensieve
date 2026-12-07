import {describe,test,expect} from 'bun:test';
import {readFile} from 'node:fs/promises';

const load = path => readFile(new URL('../'+path,import.meta.url),'utf8');
const json = async () => JSON.parse(await load('public/braindance/webgpu-casebook.json'));

describe('Braindance screenshot difference lab',()=>{
 test('provides browser-only screenshot inputs, alignment and genuine difference output',async()=>{
  const html=await load('public/braindance/pixel-compare.html');
  for(const value of ['id="original"','id="rendered"','id="canvas-original"','id="canvas-rendered"','id="canvas-diff"','id="canvas-overlay"','id="shift-x"','id="shift-y"','id="zoom"','id="center-crop"','id="mae"','id="psnr"','id="save-png"','id="save-json"']){
   expect(html).toContain(value);
  }
  expect(html).toContain('getImageData(');
  expect(html).toContain('createImageBitmap(file');
  expect(html).toContain('not calibrated').toBe(false); // uses explicit uncalibrated-warning phrasing
  expect(html).toContain('not independently calibrated');
  expect(html).not.toContain('fetch(');
  const src=html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  expect(src).toBeTruthy();
  const transpiler=new Bun.Transpiler({loader:'js',target:'browser'});
  expect(()=>transpiler.transformSync(src)).not.toThrow();
 });
 test('lab keeps real WebGPU capture and original source videos separate',async()=>{
  const html=await load('public/braindance/webgpu-lab.html');
  expect(html).toContain('id="capture-frame"');
  expect(html).toContain('pixel-compare.html');
  expect(html).toContain('toBlob(');
  expect(html).toContain('webgpu-casebook.json');
  expect(html).toContain('reference-guide-link');
 });
 test('all nine scenes specify visual audit, reference status and no invented pixel metrics',async()=>{
  const doc=await json();
  expect(doc.scenes).toHaveLength(9);
  for(const s of doc.scenes){
   expect(s.visual_audit.can_claim_pixel_match).toBe(false);
   expect(s.visual_audit.image_measurements).toBeNull();
   expect(s.visual_audit.known_renderer_gaps.length).toBeGreaterThanOrEqual(2);
   expect(s.reference_video.first_analysis_chapter_seconds).toBeGreaterThanOrEqual(s.reference_video.chapter_start_seconds);
   expect(s.reference_video.source_kind).toBe('user_supplied_gameplay');
   if(s.visual_audit.reference_frame){
     expect(s.visual_audit.reference_frame.url).toStartWith('https://');
     expect(s.visual_audit.reference_frame.source_page).toStartWith('https://');
   }
  }
  expect(doc.visual_fidelity.pixel_comparison_lab).toBe('/braindance/pixel-compare.html');
  expect(doc.visual_fidelity.real_frame_metric_status).toBe('NOT_MEASURED_NO_MATCHED_RENDER_SCREENSHOTS');
 });
});
