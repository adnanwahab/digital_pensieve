import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoomVideoRecorder } from './video-capture.js';
import {
  MIN_OPENAI_SCENE_FRAMES, MAX_OPENAI_SCENE_FRAMES, MAX_VIDEO_CANDIDATES,
  MAX_LOCAL_VIDEO_BYTES, evenlySpacedIndices, sampleTimestamps,
  candidateSummary, sourceFrameLabel
} from './openai-video-frames.js';

const $ = id => document.getElementById(id);
const imagePattern = /^image\/(jpeg|png|webp)$/;
const defaultNotes = "Reconstruct one consistent room using all selected video frames or photographs, preserving overlapping furniture and architecture across viewpoints. Prioritize the bed, mattress, pillows, headboard, desk, shelving, windows and distinctive colors only where supported. Use selectable editable Three.js objects and mark uncertainty; never invent hidden details.";

async function photoToJpeg(source) {
  let img, revoke = null;
  if (typeof source === 'string') {
    img = new Image(); img.src = source;
  } else {
    if (!imagePattern.test(source.type || '') || source.size > 8 * 1024 * 1024) {
      throw new Error('Choose JPEG, PNG or WebP images under 8 MB each.');
    }
    const url = URL.createObjectURL(source); revoke = () => URL.revokeObjectURL(url);
    img = new Image(); img.src = url;
  }
  try {
    await img.decode();
    if (Math.max(img.naturalWidth, img.naturalHeight) < 120) throw new Error('Photo resolution is too small.');
    const scale = Math.min(1, 960 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Photo canvas unavailable.');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    for (const quality of [.80,.66,.52,.4]) {
      const data = c.toDataURL('image/jpeg', quality);
      if (data.length < 1150000) return data;
    }
    throw new Error('Photo too large to submit after browser compression.');
  } finally { revoke?.(); }
}
function blobDownload(blob, filename) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href; a.download = filename; document.body.append(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(href),30000);
}
function safeText(value) { return String(value ?? '').slice(0,240); }

export class TwoPhotoSceneViewer {
  constructor(container, onSelect=()=>{}) {
    this.container = container; this.onSelect = onSelect;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0b151b');
    this.scene.add(new THREE.HemisphereLight('#d8efff','#57616d',2.7));
    const sun = new THREE.DirectionalLight('#ffefce',2.9);
    sun.position.set(5,9,6); sun.castShadow = true; this.scene.add(sun);
    this.camera = new THREE.PerspectiveCamera(53,1,.02,180);
    this.camera.position.set(5.5,4.1,7.8);
    this.renderer = new THREE.WebGLRenderer({antialias:true,alpha:false});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.cssText = 'width:100%;height:100%;display:block;touch-action:none';
    container.append(this.renderer.domElement);
    this.controls = new OrbitControls(this.camera,this.renderer.domElement);
    this.controls.enableDamping=true; this.controls.dampingFactor=.08;
    this.controls.target.set(0,1,0);
    this.sceneContent = new THREE.Group();this.scene.add(this.sceneContent);
    this.raycaster = new THREE.Raycaster();this.pointer = new THREE.Vector2();
    this.meshes=[];this.selectionHelper=null;
    this.startPoint=null;
    this.onDown=e=>{this.startPoint={x:e.clientX,y:e.clientY};};
    this.onUp=e=>{
      if (!this.startPoint || Math.hypot(e.clientX-this.startPoint.x,e.clientY-this.startPoint.y)>5) return;
      const rect=this.renderer.domElement.getBoundingClientRect();
      if(!rect.width || !rect.height) return;
      this.pointer.set((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
      this.raycaster.setFromCamera(this.pointer,this.camera);
      const hits=this.raycaster.intersectObjects(this.meshes,false);
      if(hits.length) this.select(hits[0].object.userData.item);
    };
    this.renderer.domElement.addEventListener('pointerdown',this.onDown);
    this.renderer.domElement.addEventListener('pointerup',this.onUp);
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(container);
    this.disposed=false;this.resize();this.animate();
  }
  resize(){
    if(this.disposed)return;
    const w=Math.max(1,this.container.clientWidth||460),h=Math.max(1,this.container.clientHeight||400);
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setSize(w,h,false);
  }
  animate(){
    if(this.disposed)return;
    this.controls.update();this.renderer.render(this.scene,this.camera);
    this.frame=requestAnimationFrame(()=>this.animate());
  }
  clear(){
    if(this.selectionHelper){this.scene.remove(this.selectionHelper);this.selectionHelper.geometry.dispose();this.selectionHelper.material.dispose();this.selectionHelper=null;}
    this.sceneContent.traverse(child=>{
      if(child.geometry)child.geometry.dispose();
      if(child.material){for(const m of (Array.isArray(child.material)?child.material:[child.material]))m.dispose();}
    });
    this.sceneContent.clear();this.meshes=[];
  }
  populate(sceneData){
    this.clear();
    const r=sceneData.room;
    const mat=(hex,roughness=.85,transparency=1)=>new THREE.MeshStandardMaterial({color:hex,roughness,side:THREE.DoubleSide,transparent:transparency<1,opacity:transparency});
    const add=(geom,material,position,name='Room surface')=>{
      const mesh=new THREE.Mesh(geom,material);
      mesh.position.set(...position);mesh.name=name;
      mesh.receiveShadow=true;mesh.castShadow=true;
      this.sceneContent.add(mesh);return mesh;
    };
    add(new THREE.BoxGeometry(r.width,.09,r.depth),mat(r.floorColor),[0,-.06,0],'Floor');
    const wallOpacity=.43;
    add(new THREE.BoxGeometry(r.width,r.height,.05),mat(r.wallColor,.94,wallOpacity),[0,r.height/2,-r.depth/2],'Back wall');
    add(new THREE.BoxGeometry(.05,r.height,r.depth),mat(r.wallColor,.94,wallOpacity),[-r.width/2,r.height/2,0],'Left wall');
    add(new THREE.BoxGeometry(.05,r.height,r.depth),mat(r.wallColor,.94,wallOpacity),[r.width/2,r.height/2,0],'Right wall');
    add(new THREE.BoxGeometry(r.width,.04,r.depth),mat(r.ceilingColor,.99,.11),[0,r.height+.02,0],'Ceiling');
    for(const obj of sceneData.objects){
      const [w,h,d]=obj.dimensions;
      let geom;
      if(obj.shape==='cylinder') geom=new THREE.CylinderGeometry(w/2,w/2,h,20);
      else if(obj.shape==='sphere') geom=new THREE.SphereGeometry(1,20,12);
      else geom=new THREE.BoxGeometry(w,h,d);
      const mesh=add(geom,mat(obj.color,obj.material==='metal'?.3:obj.material==='glass'?.18:obj.material==='fabric'?.99:.78,obj.material==='glass'?.48:1),obj.position,obj.label);
      if(obj.shape==='sphere')mesh.scale.set(w/2,h/2,d/2);
      mesh.rotation.y=obj.rotationY;
      mesh.userData.item=obj;this.meshes.push(mesh);
    }
    const bounds=new THREE.Box3().setFromObject(this.sceneContent);
    const center=bounds.getCenter(new THREE.Vector3());
    const span=Math.max(r.width,r.depth,r.height);
    this.camera.position.copy(center).add(new THREE.Vector3(span*.85,span*.52,span*.95));
    this.camera.near=Math.max(.01,span/500);this.camera.far=span*45;this.camera.updateProjectionMatrix();
    this.controls.target.set(0,r.height*.46,0);this.controls.update();
  }
  select(item){
    if(this.selectionHelper){this.scene.remove(this.selectionHelper);this.selectionHelper.geometry.dispose();this.selectionHelper.material.dispose();this.selectionHelper=null;}
    const mesh=this.meshes.find(x=>x.userData.item===item);
    if(mesh){
      this.selectionHelper=new THREE.BoxHelper(mesh,0x6fead7);
      this.scene.add(this.selectionHelper);
      this.onSelect(item);
    }
  }
  async toGLB(){
    // Export geometry only—no user-supplied scripts or external references.
    const result=await new GLTFExporter().parseAsync(this.sceneContent,{binary:true,onlyVisible:true});
    return new Blob([result],{type:'model/gltf-binary'});
  }
  dispose(){
    if(this.disposed)return;this.disposed=true;
    cancelAnimationFrame(this.frame);this.resizeObserver.disconnect();this.controls.dispose();
    this.renderer.domElement.removeEventListener('pointerdown',this.onDown);
    this.renderer.domElement.removeEventListener('pointerup',this.onUp);
    this.clear();this.renderer.dispose();this.renderer.domElement.remove();
  }
}

export function installOpenAIComparison({getFrames=()=>[],onUseScene=async()=>{},onUseSplat=async()=>{}}={}) {
  const dialog=$('openai-scene-dialog');
  const status=$('openai-scene-status');
  let scene=null, viewer=null, splatViewer=null, splatFile=null, splatLoading=false, previewMode='empty', splatLoadAttempt=0;
  let busy=false, mediaBusy=false, apiAvailable=true, requestController=null;
  let candidates=[], selected=new Set(), sourceMode='captured';
  let stream=null, recorder=null, recording=false, finishingRecording=false;
  let frameTimer=null, recordedAt=0, clipFile=null, clipUrl=null, sessionTicket=0;
  const liveVideo=$('openai-live-video'), clipVideo=$('openai-clip-video');
  const sourceMax=MAX_OPENAI_SCENE_FRAMES;
  const setStatus=value=>{status.textContent=String(value);};
  const selectedFrames=()=>candidates.filter(frame=>selected.has(frame.id));

  function updateUi() {
    const summary=candidateSummary(candidates, selected);
    $('openai-selected-count').textContent=summary.selected+' selected · '+summary.total+' available (max '+sourceMax+')';
    $('openai-run').disabled=busy||splatLoading||mediaBusy||recording||finishingRecording||!apiAvailable||!summary.valid||!$('openai-consent').checked;
    $('openai-run').textContent=busy?'Reconstructing with OpenAI…':'Scene reconstruction w/ OpenAI · '+summary.selected+' frames';
    $('openai-download-glb').disabled=busy||splatLoading||previewMode!=='openai'||!scene;
    $('openai-use-scene').disabled=busy||splatLoading||(previewMode==='splat'?!splatFile:!scene);
    $('openai-use-scene').textContent=previewMode==='splat'?'Use Gaussian splat in Braindance':'Use scene in Braindance';
    $('openai-splat-import').disabled=busy||splatLoading||recording||finishingRecording;
    $('openai-splat-import').textContent=splatLoading?'Opening trained splat…':'Open a trained Gaussian splat';
    $('openai-camera-toggle').disabled=busy||mediaBusy||recording||finishingRecording;
    $('openai-camera-toggle').textContent=stream?'Turn camera off':'Enable webcam';
    $('openai-capture-still').disabled=!stream||recording||mediaBusy||busy||candidates.length>=MAX_VIDEO_CANDIDATES;
    $('openai-record-toggle').disabled=(!stream&&!recording)||finishingRecording||mediaBusy||busy;
    $('openai-record-toggle').textContent=finishingRecording?'Saving video…':recording?'Stop recording':'Record video';
    $('openai-recording-indicator').hidden=!recording;
    $('openai-download-recording').hidden=!clipFile;
    for(const id of ['openai-use-captured','openai-select-even','openai-select-none'])
      $(id).disabled=busy||mediaBusy||recording||finishingRecording;
  }

  function clearGeneratedScene() {
    // Changing reference frames does not discard a separately imported
    // Gaussian splat. Its source geometry belongs to the user.
    if(previewMode==='splat')return;
    scene=null;previewMode='empty';
    if(viewer){viewer.clear();$('openai-viewer-empty').hidden=false;}
    $('openai-object-list').replaceChildren();
    $('openai-scene-note-list').replaceChildren();
    $('openai-object-detail').textContent='Select an object in the generated scene for its description and evidence.';
    $('openai-scene-heading').textContent='Video frames → editable Three.js room';
    $('openai-view-kind').textContent='Generated Three.js scene';
  }

  function releaseSplatPreview() {
    ++splatLoadAttempt;
    if(splatViewer){splatViewer.dispose();splatViewer=null;}
    splatFile=null;splatLoading=false;
    if(previewMode==='splat')previewMode='empty';
  }

  async function importTrainedSplat(file) {
    if(!file||!dialog.open||busy||splatLoading||recording)return;
    if(file.size>80*1024*1024||file.size<100){
      $('openai-splat-status').textContent='Choose a trained Gaussian splat file under 80 MB.';
      return;
    }
    const attempt=++splatLoadAttempt,session=sessionTicket;
    splatLoading=true;updateUi();
    $('openai-splat-status').textContent='Loading Spark and decoding your splat locally. The file is not uploaded to OpenAI or Modal…';
    let pendingViewer=null;
    try {
      // Drop the previous graphics context before allocating the splat buffers.
      if(viewer){viewer.dispose();viewer=null;}
      if(splatViewer){splatViewer.dispose();splatViewer=null;}
      scene=null;splatFile=null;previewMode='empty';
      $('openai-viewer-empty').hidden=true;
      const { BraindanceViewer }=await import('./viewer.js');
      if(session!==sessionTicket||attempt!==splatLoadAttempt||!dialog.open)return;
      pendingViewer=new BraindanceViewer($('openai-scene-viewport'),{
        onStats: info => {
          if(info.mode==='error')$('openai-splat-status').textContent=info.message;
        }
      });
      const result=await pendingViewer.loadSplat(file);
      if(session!==sessionTicket||attempt!==splatLoadAttempt||!dialog.open)return;
      if(!result)throw new Error('The splat file did not produce an interactive 3D scene.');
      splatViewer=pendingViewer;pendingViewer=null;
      splatFile=file;previewMode='splat';
      $('openai-view-kind').textContent='Gaussian-splat room · Three.js';
      $('openai-scene-heading').textContent='Video frames + photorealistic Gaussian-splat room';
      $('openai-object-list').replaceChildren();
      $('openai-scene-note-list').replaceChildren();
      $('openai-object-detail').textContent='Photographic appearance preview. Choose “Use Gaussian splat in Braindance” to place spatial clue pins on visible splats.';
      $('openai-splat-status').textContent='Opened '+Number(result.count||0).toLocaleString()+' trained splats locally. Orbit the result beside your captured frames. Use it in Braindance to annotate clues.';
      setStatus('Gaussian splat preview loaded; the original splat file is not converted to GLB or sent to OpenAI.');
    }catch(error){
      if(session===sessionTicket&&attempt===splatLoadAttempt&&dialog.open){
        $('openai-viewer-empty').hidden=false;
        $('openai-view-kind').textContent='Generated Three.js scene';
        $('openai-splat-status').textContent='Could not open trained splat: '+error.message;
      }
    }finally{
      pendingViewer?.dispose();
      if(attempt===splatLoadAttempt){splatLoading=false;updateUi();}
    }
  }

  function updateVideoStage() {
    liveVideo.hidden=!stream;
    clipVideo.hidden=Boolean(stream)||!clipFile;
    $('openai-video-placeholder').hidden=Boolean(stream||clipFile);
  }

  function clearClip() {
    clipVideo.pause();
    clipVideo.removeAttribute('src');
    clipVideo.load();
    if(clipUrl){URL.revokeObjectURL(clipUrl);clipUrl=null;}
    clipFile=null;updateVideoStage();
  }

  function keepClip(file) {
    clearClip();
    clipFile=file;
    clipUrl=URL.createObjectURL(file);
    clipVideo.src=clipUrl;
    clipVideo.muted=true;
    clipVideo.load();
    updateVideoStage();
    updateUi();
  }

  function stopCamera() {
    if(stream){for(const track of stream.getTracks())track.stop();}
    stream=null;
    liveVideo.pause();
    liveVideo.srcObject=null;
    updateVideoStage();
    updateUi();
  }

  function stopFrameTimer(){
    clearInterval(frameTimer);frameTimer=null;
  }

  function updateSourceImages(){
    const chosen=selectedFrames();
    const reference=[chosen[0],chosen.at(-1)];
    reference.forEach((frame,i)=>{
      const img=$('openai-photo-'+(i===0?'a':'b'));
      const placeholder=$('openai-placeholder-'+i);
      img.hidden=!frame;
      placeholder.hidden=Boolean(frame);
      if(frame)img.src=frame.dataUrl;else img.removeAttribute('src');
    });
    updateUi();
  }

  function drawFrameList(){
    const list=$('openai-frame-list');
    list.replaceChildren();
    if(!candidates.length){
      const empty=document.createElement('p');
      empty.className='helper';
      empty.textContent='Record a webcam video, import a clip, or choose frames from the main timeline.';
      list.append(empty);
    }
    candidates.forEach((frame,i)=>{
      const label=document.createElement('label');label.className='openai-frame-item';
      const input=document.createElement('input');input.type='checkbox';input.checked=selected.has(frame.id);
      input.disabled=busy||mediaBusy||recording||finishingRecording;
      const image=document.createElement('img');image.src=frame.dataUrl;image.alt='';image.loading='lazy';
      const text=document.createElement('span');text.textContent=sourceFrameLabel(frame,i);
      input.addEventListener('change',()=>{
        if(input.checked && selected.size>=sourceMax){
          input.checked=false;setStatus('Choose up to '+sourceMax+' keyframes per paid reconstruction. Deselect another frame first.');
          return;
        }
        if(input.checked)selected.add(frame.id);else selected.delete(frame.id);
        clearGeneratedScene();updateSourceImages();
      });
      label.append(input,image,text);list.append(label);
    });
    updateSourceImages();
  }

  function chooseEvenlySpaced() {
    selected=new Set(evenlySpacedIndices(candidates.length,Math.min(8,sourceMax)).map(index=>candidates[index].id));
    drawFrameList();clearGeneratedScene();updateUi();
  }

  function setSource(frames,mode,info=''){
    sourceMode=mode;
    candidates=frames.filter(f=>f&&typeof f.dataUrl==='string'&&f.dataUrl.startsWith('data:image/')).slice(0,60);
    chooseEvenlySpaced();
    setStatus(info||'Select 2–12 overlapping views. Only checked frames are uploaded after explicit consent.');
    updateUi();
  }

  function chooseCaptured() {
    if(recording||mediaBusy||finishingRecording)return;
    clearClip();
    const frames=getFrames().filter(f=>f?.source!=='fictional-demo-render'&&typeof f.dataUrl==='string');
    setSource(frames,'captured',frames.length?
      'Loaded '+frames.length+' captured frames from Braindance. Select up to '+sourceMax+' views across the camera movement.':
      'No captured frames yet. Use webcam recording here, import a clip, or use the main Braindance camera.');
  }

  async function enableCamera(){
    if(recording||mediaBusy||busy)return;
    if(stream){stopCamera();return;}
    if(!navigator.mediaDevices?.getUserMedia||!window.isSecureContext){
      $('openai-video-status').textContent='Camera requires HTTPS, a supported browser, and camera permission.';
      return;
    }
    mediaBusy=true;updateUi();
    const ticket=sessionTicket;
    try{
      const opened=await navigator.mediaDevices.getUserMedia({
        video:{width:{ideal:1280},height:{ideal:720},facingMode:{ideal:'environment'}},
        audio:false
      });
      if(ticket!==sessionTicket||!dialog.open){opened.getTracks().forEach(t=>t.stop());return;}
      stream=opened;
      liveVideo.srcObject=opened;
      await liveVideo.play();
      $('openai-video-status').textContent='Webcam ready. Capture individual photos or record a video walkthrough while moving between viewpoints. No audio is recorded.';
      updateVideoStage();
    }catch(err){
      $('openai-video-status').textContent='Camera unavailable: '+(err.name==='NotAllowedError'?'allow camera access in your browser site settings':err.message);
      if(stream)stopCamera();
    }finally{mediaBusy=false;updateUi();}
  }

  function frameFromVideo(video,time,source){
    if(!video.videoWidth||!video.videoHeight)throw new Error('The video does not have a visible frame yet.');
    const canvas=document.createElement('canvas');
    const scale=Math.min(1,960/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
    canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
    const ctx=canvas.getContext('2d',{alpha:false});
    if(!ctx)throw new Error('Canvas capture is unavailable.');
    ctx.drawImage(video,0,0,canvas.width,canvas.height);
    let dataUrl=canvas.toDataURL('image/jpeg',.8);
    if(dataUrl.length>1150000)dataUrl=canvas.toDataURL('image/jpeg',.55);
    const frameNumber=candidates.length+1;
    return {
      id:'openai-frame-'+crypto.randomUUID(),
      source, name:(source==='webcam-video'?'Webcam video':'Video frame')+' '+frameNumber,
      time, width:canvas.width,height:canvas.height,dataUrl
    };
  }

  function captureStill() {
    if(!stream||recording||busy||mediaBusy)return;
    if(sourceMode!=='webcam-photo')setSource([],'webcam-photo','Capturing individual webcam photographs.');
    if(candidates.length>=MAX_VIDEO_CANDIDATES){
      $('openai-video-status').textContent='You have the maximum number of preview frames. Clear or start a new recording.';
      return;
    }
    try{
      const frame=frameFromVideo(liveVideo,0,'webcam-photo');
      candidates.push(frame);
      selected=new Set(evenlySpacedIndices(candidates.length,Math.min(8,sourceMax)).map(i=>candidates[i].id));
      clearGeneratedScene();drawFrameList();
      $('openai-video-status').textContent='Captured '+candidates.length+' still photos locally. Move the camera between captures to provide different views.';
    }catch(e){$('openai-video-status').textContent=e.message;}
  }

  function recordFrame(){
    if(!stream||!recording||candidates.length>=MAX_VIDEO_CANDIDATES)return;
    try{
      const seconds=Math.max(0,(Date.now()-recordedAt)/1000);
      candidates.push(frameFromVideo(liveVideo,seconds,'webcam-video'));
      selected=new Set(evenlySpacedIndices(candidates.length,Math.min(8,sourceMax)).map(i=>candidates[i].id));
      drawFrameList();
      $('openai-video-status').textContent='Recording video locally · '+candidates.length+' frames captured · '+seconds.toFixed(1)+'s. Move slowly to maintain overlap.';
      if(candidates.length>=MAX_VIDEO_CANDIDATES)stopRecord();
    }catch(e){$('openai-video-status').textContent='Frame capture: '+e.message;}
  }

  function stopRecord(){
    if(!recording||finishingRecording)return;
    stopFrameTimer();
    recording=false;finishingRecording=true;
    recorder?.stop();
    $('openai-video-status').textContent='Finalizing video locally and keeping the selected keyframes…';
    updateUi();
  }

  function toggleRecord(){
    if(recording){stopRecord();return;}
    if(!stream||busy||mediaBusy||finishingRecording)return;
    clearClip();
    setSource([],'webcam-video','Recording a walkthrough. Frames will be captured every two seconds.');
    try{
      const ticket=sessionTicket;
      recorder=new RoomVideoRecorder({
        onComplete:(file,{durationSeconds})=>{
          stopFrameTimer();recording=false;finishingRecording=false;recorder=null;
          if(ticket!==sessionTicket||!dialog.open)return;
          keepClip(file);
          stopCamera();
          chooseEvenlySpaced();
          $('openai-video-status').textContent='Recorded '+durationSeconds.toFixed(1)+'s locally; '+candidates.length+' frames captured. Play the original clip or select the frames to send.';
          setStatus('Ready to compare '+selected.size+' selected keyframes with one Three.js room. Review consent before the paid request.');
          updateUi();
        },
        onError:error=>{
          stopFrameTimer();recording=false;finishingRecording=false;recorder=null;
          if(ticket!==sessionTicket||!dialog.open)return;
          $('openai-video-status').textContent='Video recording error: '+error.message+'. Saved frames remain available locally.';
          stopCamera();drawFrameList();updateUi();
        }
      });
      recorder.start(stream);
      recording=true;recordedAt=Date.now();
      recordFrame();frameTimer=setInterval(recordFrame,2000);
      updateUi();
    }catch(e){
      recorder=null;recording=false;finishingRecording=false;stopFrameTimer();
      $('openai-video-status').textContent='Cannot record: '+e.message;
      updateUi();
    }
  }

  function waitVideoEvent(target,type,timeout=18000){
    return new Promise((resolve,reject)=>{
      const cleanup=()=>{clearTimeout(timer);target.removeEventListener(type,ok);target.removeEventListener('error',fail);};
      const ok=()=>{cleanup();resolve();};
      const fail=()=>{cleanup();reject(new Error('The video could not be decoded. Try a browser-supported MP4 or WebM.'));};
      const timer=setTimeout(()=>{cleanup();reject(new Error('Video decoding timed out. Try a shorter clip.'));},timeout);
      target.addEventListener(type,ok,{once:true});
      target.addEventListener('error',fail,{once:true});
    });
  }

  async function importVideo(file){
    if(!file||recording||mediaBusy||busy)return;
    if(!file.type.startsWith('video/')||file.size>MAX_LOCAL_VIDEO_BYTES){
      setStatus('Choose a supported MP4 or WebM video smaller than 250 MB. The original is not uploaded.');return;
    }
    mediaBusy=true;updateUi();
    const ticket=sessionTicket;
    const video=document.createElement('video');
    video.muted=true;video.playsInline=true;video.preload='auto';
    const url=URL.createObjectURL(file);
    try{
      stopCamera();clearClip();
      const ready=waitVideoEvent(video,'loadeddata',25000);
      video.src=url;video.load();await ready;
      const times=sampleTimestamps(video.duration,MAX_VIDEO_CANDIDATES);
      candidates=[];selected.clear();sourceMode='video-file';drawFrameList();
      for(const [index,time] of times.entries()){
        if(ticket!==sessionTicket||!dialog.open)return;
        if(Math.abs(video.currentTime-time)>.018){
          const seeked=waitVideoEvent(video,'seeked',18000);
          video.currentTime=time;await seeked;
        }
        candidates.push(frameFromVideo(video,time,'video-import'));
        if(index%3===0||index===times.length-1){
          selected=new Set(evenlySpacedIndices(candidates.length,Math.min(8,sourceMax)).map(i=>candidates[i].id));
          drawFrameList();
        }
        $('openai-video-status').textContent='Sampling video locally · '+(index+1)+'/'+times.length+' reference frames…';
        await new Promise(resolve=>setTimeout(resolve,0));
      }
      if(ticket!==sessionTicket||!dialog.open)return;
      keepClip(file);chooseEvenlySpaced();
      setStatus('Imported '+candidates.length+' frames across the video. Review the checked keyframes before sending them to OpenAI.');
      $('openai-video-status').textContent='Video imported locally. Play it here or select 2–12 sampled frames for reconstruction.';
    }catch(error){
      if(ticket===sessionTicket&&dialog.open){setStatus(error.message);$('openai-video-status').textContent='Import failed. Try another supported video file.';}
    }finally{
      video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);
      mediaBusy=false;updateUi();drawFrameList();
    }
  }

  async function importPhotos(files){
    if(recording||mediaBusy||busy)return;
    if(files.length<2||files.length>MAX_VIDEO_CANDIDATES){
      setStatus('Choose 2–'+MAX_VIDEO_CANDIDATES+' photographs; select up to '+sourceMax+' for the OpenAI API.');return;
    }
    mediaBusy=true;updateUi();
    const ticket=sessionTicket;
    try{
      stopCamera();clearClip();
      const imported=[];
      for(const [index,file] of files.entries()){
        if(ticket!==sessionTicket||!dialog.open)return;
        const dataUrl=await photoToJpeg(file);
        imported.push({
          id:'openai-photo-'+crypto.randomUUID(),name:file.name,source:'image-import',
          dataUrl,width:0,height:0,time:null
        });
        $('openai-video-status').textContent='Preparing photo '+(index+1)+'/'+files.length+' locally…';
      }
      setSource(imported,'uploaded-photos','Imported '+imported.length+' photos. Select 2–'+sourceMax+' overlapping views for one OpenAI reconstruction.');
      $('openai-video-status').textContent='Photographs ready locally; no images have been uploaded.';
    }catch(error){if(ticket===sessionTicket&&dialog.open)setStatus('Could not import photos: '+error.message);}
    finally{mediaBusy=false;updateUi();}
  }

  async function generate(){
    const shots=selectedFrames();
    if(busy||splatLoading||mediaBusy||recording||finishingRecording||!apiAvailable||!$('openai-consent').checked||shots.length<MIN_OPENAI_SCENE_FRAMES||shots.length>MAX_OPENAI_SCENE_FRAMES)return;
    busy=true;
    if(previewMode!=='splat')clearGeneratedScene();
    updateUi();
    setStatus('Submitting '+shots.length+' selected still frames to OpenAI. The raw video stays on your device. The resulting scene is an illustrative interpretation…');
    const controller=new AbortController();requestController=controller;
    const timeout=setTimeout(()=>controller.abort(),110000);
    try{
      const images=await Promise.all(shots.map(f=>photoToJpeg(f.dataUrl)));
      const payload=JSON.stringify({
        images,
        frameTimes:shots.map(f=>typeof f.time==='number'&&Number.isFinite(f.time)?f.time:null),
        notes:$('openai-notes').value.slice(0,900)
      });
      if(payload.length>16*1024*1024)throw new Error('Selected frames exceed the upload limit. Select fewer frames.');
      const res=await fetch('/api/braindance/openai-scene',{
        method:'POST',
        headers:{
          'content-type':'application/json',
          ...($('openai-access-code').value.trim()?{'x-braindance-scene-access-code':$('openai-access-code').value.trim()}: {})
        },
        credentials:'same-origin',cache:'no-store',signal:controller.signal,body:payload
      });
      const result=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(result.error||'The OpenAI API could not reconstruct the room.');
      if(!dialog.open)return;
      if(!result.scene?.objects?.length)throw new Error('OpenAI returned no editable objects.');
      if(splatViewer)releaseSplatPreview();
      if(!viewer)viewer=new TwoPhotoSceneViewer($('openai-scene-viewport'),item=>{
        $('openai-object-detail').textContent=item.label+' · '+item.description+' · '+item.evidence+' evidence · '+Math.round(item.confidence*100)+'% estimated confidence';
      });
      viewer.populate(result.scene);
      $('openai-viewer-empty').hidden=true;
      scene=result.scene;previewMode='openai';
      $('openai-view-kind').textContent='Generated Three.js scene';
      $('openai-splat-status').textContent='Splat imports are separate from OpenAI-inferred primitive geometry. Import a trained splat to compare it instead.';
      $('openai-scene-heading').textContent=safeText(scene.title);
      $('openai-object-list').replaceChildren();
      scene.objects.forEach(item=>{
        const button=document.createElement('button');button.type='button';button.className='openai-object-item';
        button.textContent=item.label+' · '+Math.round(item.confidence*100)+'%';
        button.addEventListener('click',()=>viewer?.select(item));
        $('openai-object-list').append(button);
      });
      $('openai-scene-note-list').replaceChildren();
      for(const [title,notes] of [['Observed / matched',scene.observations],['Uncertain / inferred',scene.uncertainties]]){
        const heading=document.createElement('strong');heading.textContent=title;$('openai-scene-note-list').append(heading);
        const ul=document.createElement('ul');
        (notes||[]).forEach(note=>{const li=document.createElement('li');li.textContent=safeText(note);ul.append(li);});
        $('openai-scene-note-list').append(ul);
      }
      setStatus('Generated '+scene.objects.length+' editable Three.js objects from '+shots.length+' selected frames. This is inferred spatial layout, not calibrated geometry.');
    }catch(error){
      if(dialog.open)setStatus(error.name==='AbortError'?'The request was cancelled or timed out. No new scene was created.':error.message);
    }finally{clearTimeout(timeout);requestController=null;busy=false;updateUi();}
  }

  async function toGlb(name){
    if(previewMode!=='openai'||!scene||!viewer)throw Error('Generate an OpenAI scene to export GLB. A trained Gaussian splat must be saved in its original format.');
    return new File([await viewer.toGLB()],name,{type:'model/gltf-binary'});
  }

  async function downloadGLB(){
    try{const file=await toGlb('openai-webcam-video-room.glb');blobDownload(file,file.name);setStatus('Exported an editable GLB from the selected video frames.');}
    catch(error){setStatus('GLB export failed: '+error.message);}
  }

  async function useScene(){
    if(busy||splatLoading)return;
    busy=true;updateUi();
    try{
      if(previewMode==='splat'&&splatFile){
        const file=splatFile;
        releaseSplatPreview(); // avoid two WebGL instances holding duplicate splat buffers
        await onUseSplat(file);
      }else{
        const file=await toGlb('openai-webcam-video-room.glb');
        await onUseScene(file);
      }
      dialog.close();
    }catch(error){setStatus('Could not use the room in Braindance: '+error.message);}
    finally{busy=false;updateUi();}
  }

  async function open(){
    if(dialog.open)return;
    sessionTicket++;
    dialog.showModal();
    $('openai-notes').value||=defaultNotes;
    $('openai-consent').checked=false;
    apiAvailable=true;
    chooseCaptured();
    setStatus('Capture webcam video here, import a video, or use photographs. Only 2–12 checked keyframes will be sent after you consent.');
    updateVideoStage();updateUi();
    const ticket=sessionTicket;
    try{
      const res=await fetch('/api/braindance/openai-scene/status',{cache:'no-store'});
      const data=await res.json();
      if(ticket!==sessionTicket||!dialog.open)return;
      apiAvailable=Boolean(data.available);
      if(!apiAvailable)setStatus('OpenAI is not configured on this server. The webcam and local frame selection still work without the API.');
      $('openai-access-code-wrap').hidden=!data.accessCodeRequired;
      updateUi();
    }catch{
      if(ticket===sessionTicket&&dialog.open)setStatus('Could not check the OpenAI service. Refresh or try again.');
    }
  }

  $('openai-use-captured').addEventListener('click',chooseCaptured);
  $('openai-camera-toggle').addEventListener('click',enableCamera);
  $('openai-capture-still').addEventListener('click',captureStill);
  $('openai-record-toggle').addEventListener('click',toggleRecord);
  $('openai-select-even').addEventListener('click',()=>{chooseEvenlySpaced();clearGeneratedScene();});
  $('openai-select-none').addEventListener('click',()=>{
    selected.clear();drawFrameList();clearGeneratedScene();setStatus('No frames selected. Choose at least two views to reconstruct.');
  });
  $('openai-video-file').addEventListener('change',event=>{
    const file=event.target.files[0];event.target.value='';if(file)importVideo(file);
  });
  $('openai-photo-files').addEventListener('change',event=>{
    const files=[...event.target.files];event.target.value='';if(files.length)importPhotos(files);
  });
  $('openai-splat-import').addEventListener('click',()=>$('openai-splat-file').click());
  $('openai-splat-file').addEventListener('change',event=>{
    const file=event.target.files?.[0];event.target.value='';
    if(file)importTrainedSplat(file);
  });
  $('openai-consent').addEventListener('change',updateUi);
  $('openai-run').addEventListener('click',generate);
  $('openai-download-glb').addEventListener('click',downloadGLB);
  $('openai-use-scene').addEventListener('click',useScene);
  $('openai-download-recording').addEventListener('click',()=>{if(clipFile)blobDownload(clipFile,clipFile.name);});
  $('openai-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{
    sessionTicket++;requestController?.abort();stopFrameTimer();
    recorder?.dispose();recorder=null;recording=false;finishingRecording=false;
    stopCamera();clearClip();
    viewer?.dispose();viewer=null;scene=null;
    releaseSplatPreview();previewMode='empty';
    clearGeneratedScene();
    $('openai-splat-status').textContent='Splat rendering runs locally with WebGL2. Train a Gaussian splat from overlapping room frames first; the OpenAI scene button and current Modal reconstruction button do not train splats automatically.';
    candidates=[];selected.clear();busy=false;mediaBusy=false;updateUi();
  });
  return {open};
}
