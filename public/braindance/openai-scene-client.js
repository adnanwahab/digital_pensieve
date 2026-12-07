import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

const $ = id => document.getElementById(id);
const imagePattern = /^image\/(jpeg|png|webp)$/;
const defaultNotes = "Reconstruct the same bedroom or workspace across both photos. Match the room's architecture, furniture and object positions across views. Prioritize accurate bed, mattress, pillows, headboard, desk, shelving, windows, lighting and distinctive colors only where visible. Use simple editable Three.js geometry and note uncertainty; never claim hidden surfaces are observed.";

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
    const scale = Math.min(1, 1024 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = c.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Photo canvas unavailable.');
    ctx.drawImage(img, 0, 0, c.width, c.height);
    for (const quality of [.86,.72,.55]) {
      const data = c.toDataURL('image/jpeg', quality);
      if (data.length < 1850000) return data;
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

export function installOpenAIComparison({getFrames=()=>[],onUseScene=async()=>{}}={}){
  const dialog=$('openai-scene-dialog'), status=$('openai-scene-status');
  let scene=null, viewer=null, busy=false, images=[null,null], sourceMode='frames', apiAvailable=true, requestController=null;
  const ids=['openai-photo-a','openai-photo-b'];
  const controls=['openai-run','openai-use-scene','openai-download-glb'];
  const setStatus=t=>{status.textContent=t;};
  const updateButtons=()=>{
    $('openai-run').disabled=busy||!apiAvailable||images.some(x=>!x)||!$('openai-consent').checked;
    $('openai-use-scene').disabled=busy||!scene;
    $('openai-download-glb').disabled=busy||!scene;
    $('openai-run').textContent=busy?'Reconstructing with OpenAI…':'Scene reconstruction w/ OpenAI';
  };
  function showPhotos(){
    images.forEach((src,i)=>{
      const img=$(ids[i]), placeholder=$('openai-placeholder-'+i);
      img.hidden=!src;placeholder.hidden=!!src;
      if(src)img.src=src;else img.removeAttribute('src');
    });updateButtons();
  }
  function selectFrames(){
    sourceMode='frames';
    const frames=getFrames().filter(f=>f?.source!=='fictional-demo-render'&&typeof f.dataUrl==='string');
    for(const [i,selId] of ['openai-select-a','openai-select-b'].entries()){
      const sel=$(selId);const prior=sel.value;
      sel.replaceChildren();
      const first=document.createElement('option');first.textContent='Choose captured photo…';first.value='';sel.append(first);
      frames.forEach(f=>{const opt=document.createElement('option');opt.value=f.id;opt.textContent=f.name||f.id;sel.append(opt);});
      sel.value=frames.some(f=>f.id===prior)?prior:(frames[i===0?Math.max(0,frames.length-2):frames.length-1]?.id||'');
    }
    updateFrameImages();
  }
  function updateFrameImages(){
    const frames=getFrames();
    const a=frames.find(f=>f.id===$('openai-select-a').value);
    const b=frames.find(f=>f.id===$('openai-select-b').value);
    images=[a?.dataUrl||null,b?.dataUrl||null];
    if(a?.id&&a.id===b?.id){images[1]=null;setStatus('Choose two different camera frames, or upload two separate photos.');}
    showPhotos();
  }
  async function selectFiles(files){
    if(files.length!==2){setStatus('Choose exactly two image files.');return;}
    busy=true;updateButtons();
    try{
      images=await Promise.all(files.map(photoToJpeg));sourceMode='files';
      setStatus('Two photos are ready. Review them side by side, consent to upload, then generate the scene.');
      showPhotos();
    }catch(err){setStatus(err.message);images=[null,null];showPhotos();}
    finally{busy=false;updateButtons();}
  }
  async function generate(){
    if(busy||images.some(x=>!x)||!$('openai-consent').checked)return;
    busy=true;scene=null;updateButtons();
    setStatus('Sending only these two photos to OpenAI. This estimates an illustrative 3D scene, not measured geometry…');
    const controller=new AbortController(); requestController=controller;
    const timeout=setTimeout(()=>controller.abort(),75000);
    try{
      const res=await fetch('/api/braindance/openai-scene',{
        method:'POST',headers:{
          'content-type':'application/json',
          ...($('openai-access-code').value?{'x-braindance-scene-access-code':$('openai-access-code').value.trim()}: {})
        },
        credentials:'same-origin',cache:'no-store',signal:controller.signal,
        body:JSON.stringify({images:await Promise.all(images.map(photoToJpeg)),notes:$('openai-notes').value.slice(0,900)})
      });
      const payload=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(payload.error||'The API could not reconstruct the room.');
      if(!dialog.open) return;
      if(!payload.scene?.objects?.length)throw new Error('The response contained no geometry.');
      if(!viewer) viewer=new TwoPhotoSceneViewer($('openai-scene-viewport'), item=>{
        $('openai-object-detail').textContent=item.label+' · '+item.description+' · '+item.evidence+' photo evidence · confidence '+Math.round(item.confidence*100)+'%';
      });
      viewer.populate(payload.scene);scene=payload.scene;
      $('openai-viewer-empty').hidden=true;
      $('openai-scene-note-list').replaceChildren();
      for(const [title,notes] of [['Observed or reasonably matched',scene.observations],['Uncertain or inferred',scene.uncertainties]]){
        const h=document.createElement('strong');h.textContent=title;$('openai-scene-note-list').append(h);
        const ul=document.createElement('ul');(notes||[]).forEach(note=>{const li=document.createElement('li');li.textContent=safeText(note);ul.append(li);});$('openai-scene-note-list').append(ul);
      }
      const list=$('openai-object-list');list.replaceChildren();
      scene.objects.forEach(item=>{
        const b=document.createElement('button');b.type='button';b.className='openai-object-item';
        b.textContent=item.label+' · '+Math.round(item.confidence*100)+'% '+(item.evidence==='inferred'?'inferred':'visible');
        b.addEventListener('click',()=>viewer.select(item));list.append(b);
      });
      $('openai-scene-heading').textContent=safeText(scene.title);
      setStatus('Generated '+scene.objects.length+' editable Three.js objects. Approximate inference, not a surveyed room. Select an object to inspect it.');
    }catch(err){
      setStatus(err.name==='AbortError'?'Request timed out. No new scene was created.':err.message);
    }finally{clearTimeout(timeout);requestController=null;busy=false;updateButtons();}
  }
  async function toGlb(name){
    if(!scene||!viewer)throw Error('Generate the scene first.');
    return new File([await viewer.toGLB()],name,{type:'model/gltf-binary'});
  }
  async function exportGLB(){
    try{const f=await toGlb('openai-two-photo-room.glb');blobDownload(f,f.name);setStatus('Exported an editable GLB containing primitive scene geometry.');}
    catch(err){setStatus('GLB export failed: '+err.message);}
  }
  async function useScene(){
    busy=true;updateButtons();setStatus('Transferring geometry to the Braindance scene viewer…');
    try{
      const file=await toGlb('openai-two-photo-room.glb');
      await onUseScene(file);dialog.close();
    }catch(err){setStatus('Could not open the scene in Braindance: '+err.message);}
    finally{busy=false;updateButtons();}
  }
  async function open(){
    if(dialog.open)return;
    dialog.showModal();
    selectFrames();
    $('openai-notes').value||=defaultNotes;
    $('openai-scene-heading').textContent='Two photos → editable Three.js room';
    $('openai-scene-note-list').replaceChildren();
    setStatus('Select two overlapping photographs, or upload exactly two photos. No upload happens before you press the OpenAI button.');
    showPhotos();
    try{
      const res=await fetch('/api/braindance/openai-scene/status',{cache:'no-store'});
      const data=await res.json();
      apiAvailable=Boolean(data.available);
      if(!data.available)setStatus('OpenAI scene reconstruction is not configured on this Fly server yet (OPENAI_API_KEY is required). You can still capture, compare and use the regular GPU photogrammetry workflow.');
      $('openai-access-code-wrap').hidden=!data.accessCodeRequired;
      updateButtons();
    }catch{setStatus('Could not verify the server. Try the button after selecting photos.');}
    requestAnimationFrame(()=>viewer?.resize());
  }
  $('openai-photo-files').addEventListener('change',e=>{selectFiles([...e.target.files]);e.target.value='';});
  $('openai-select-a').addEventListener('change',updateFrameImages);
  $('openai-select-b').addEventListener('change',updateFrameImages);
  $('openai-consent').addEventListener('change',updateButtons);
  $('openai-run').addEventListener('click',generate);
  $('openai-download-glb').addEventListener('click',exportGLB);
  $('openai-use-scene').addEventListener('click',useScene);
  $('openai-close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>{requestController?.abort();viewer?.dispose();viewer=null;scene=null;$('openai-viewer-empty').hidden=false;updateButtons();});
  return {open};
}
