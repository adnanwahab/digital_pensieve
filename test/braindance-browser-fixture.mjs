// Test-only lexical hooks, applied identically to baseline and changed HTML responses.
// The served application and model assets are never rewritten on disk.
export async function instrumentLab(page,{shadowsEnabled=true}={}) {
 await page.route('**/braindance/webgpu-lab.html*', async route => {
  const response = await route.fetch();
  let html = await response.text();
  if(!shadowsEnabled)html=html.replace("renderer.shadowMap.enabled=true;","renderer.shadowMap.enabled=false;");
  if (!html.includes("caseDiorama.tick(editorTime,layer,now/1000)")) throw Error('Capture hook: animation tick contract changed.');
  html = html.replace("caseDiorama.tick(editorTime,layer,now/1000)", "caseDiorama.tick(editorTime,layer,window.__braindanceCapturePhase ?? now/1000)");
  const hook = `
window.__braindanceQa = {
 snapshot(){
  const assets=caseDiorama?.assetState ?? caseDiorama?.assets?.state ?? null;
  return {scene:current?.id,mode:sceneMode,editor_time:editorTime,playing,layer,
   camera:{position:camera.position.toArray(),target:controls.target.toArray(),up:camera.up.toArray(),fov:camera.fov,aspect:camera.aspect,near:camera.near,far:camera.far},
   renderer:{backend:window.__braindanceGpuBackend,initialized:!!window.__braindanceGpuReady,exposure:renderer.toneMappingExposure,tone_mapping:renderer.toneMapping,color_space:renderer.outputColorSpace,antialias:true,shadows_enabled:renderer.shadowMap.enabled,shadow_type:renderer.shadowMap.type,pixel_ratio:renderer.getPixelRatio(),canvas_width:renderer.domElement.width,canvas_height:renderer.domElement.height,info:JSON.parse(JSON.stringify(renderer.info))},
   markers:caseDiorama?.markers?.map(x=>({id:x.event.id,anchor_id:x.event.anchor_id,anchor_present:!!x.anchor,position:x.anchor?.position.toArray()}))||[],
   asset_state:assets ? JSON.parse(JSON.stringify(assets)) : null,replacements:caseDiorama?.replacements||[],world_parent_present:!!caseDiorama?.world.parent,
   status:el('scan-message').textContent};
 },
 capture(config){
  playing=false;followRecorder=false;editorTime=config.editorTime;layer='visual';
  window.__braindanceCapturePhase=config.phase;
  controls.enableDamping=false;
  camera.fov=config.fov;camera.up.set(0,1,0);camera.updateProjectionMatrix();
  renderer.toneMappingExposure=config.exposure;renderer.shadowMap.enabled=config.shadowsEnabled??true;renderer.shadowMap.type=THREE.PCFShadowMap;
  cameraView(new THREE.Vector3(...config.position),new THREE.Vector3(...config.target));
  syncTimeline();
  caseDiorama?.tick(editorTime,layer,config.phase);
  renderer.render(scene,camera);
  return this.snapshot();
 },
 retainActive(){this.previous=caseDiorama;},
 retainedState(){return this.previous?{parent_present:!!this.previous.world.parent,assets:this.previous.assetState,replacements:this.previous.replacements}:null;},
 async sampleFrames(count=6){
  const samples=[];let last=performance.now();
  for(let i=0;i<count;i++) {await new Promise(requestAnimationFrame);const now=performance.now();samples.push(now-last);last=now;}
  return {sample_count:count,wall_seconds:samples.reduce((a,b)=>a+b,0)/1000,raf_fps:1000/(samples.reduce((a,b)=>a+b,0)/count),note:'Headless requestAnimationFrame wall rate; not a native GPU benchmark.'};
 }
};
`;
  const close = html.lastIndexOf('</script>');
  if (close < 0) throw Error('Capture hook: module script missing.');
  html = html.slice(0,close)+hook+html.slice(close);
  await route.fulfill({response,body:html});
 });
}
export const softwareProfile={name:'webgl2_swiftshader',flags:['--no-sandbox','--disable-dev-shm-usage','--disable-features=WebGPU','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']};
export function bounded(promise,phase,ms=20000) {
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(phase+' timed out after '+ms+'ms')),ms);})]).finally(()=>clearTimeout(timer));
}
