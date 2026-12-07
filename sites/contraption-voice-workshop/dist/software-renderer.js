import * as THREE from './vendor/three.module.js';

// Canvas fallback for browsers that disable WebGL. The same Three.js scene and
// model transforms are projected here; simulation remains in the Jolt engine.
// This renderer approximates material lighting and does not render shadows.

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const linearByte = v => Math.round(255 * clamp(v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055, 0, 1));
const primitiveLimit = 14;

function lightweightGeometry(original) {
  const p = original.parameters;
  // Draw ranges can describe only a subsection. Keep its original indexing.
  if (!p || original.drawRange.start !== 0 || Number.isFinite(original.drawRange.count)) return original;
  switch (original.type) {
    case 'SphereGeometry':
      if (p.widthSegments > primitiveLimit || p.heightSegments > 9)
        return new THREE.SphereGeometry(p.radius, Math.min(p.widthSegments, 12), Math.min(p.heightSegments, 8), p.phiStart, p.phiLength, p.thetaStart, p.thetaLength);
      break;
    case 'CylinderGeometry':
      if (p.radialSegments > primitiveLimit)
        return new THREE.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, Math.min(p.radialSegments, 12), Math.min(p.heightSegments, 2), p.openEnded, p.thetaStart, p.thetaLength);
      break;
    case 'ConeGeometry':
      if (p.radialSegments > primitiveLimit)
        return new THREE.ConeGeometry(p.radius, p.height, Math.min(p.radialSegments, 12), Math.min(p.heightSegments, 2), p.openEnded, p.thetaStart, p.thetaLength);
      break;
    case 'TorusGeometry':
      if (p.radialSegments > 6 || p.tubularSegments > 20)
        return new THREE.TorusGeometry(p.radius, p.tube, Math.min(p.radialSegments, 6), Math.min(p.tubularSegments, 18), p.arc);
      break;
    case 'TubeGeometry':
      if (p.radialSegments > 5 || p.tubularSegments > 18)
        return new THREE.TubeGeometry(p.path, Math.min(p.tubularSegments, 18), p.radius, Math.min(p.radialSegments, 5), p.closed);
      break;
    case 'CircleGeometry':
      if (p.segments > 18) return new THREE.CircleGeometry(p.radius, 16, p.thetaStart, p.thetaLength);
      break;
    case 'LatheGeometry':
      if (p.segments > primitiveLimit) return new THREE.LatheGeometry(p.points, 12, p.phiStart, p.phiLength);
      break;
  }
  return original;
}

function geometryData(original) {
  const geometry = lightweightGeometry(original);
  const attribute = geometry.getAttribute('position');
  if (!attribute) return null;
  const count = attribute.count;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    positions[i * 3] = attribute.getX(i);
    positions[i * 3 + 1] = attribute.getY(i);
    positions[i * 3 + 2] = attribute.getZ(i);
  }
  const sourceIndex = geometry.getIndex();
  const indices = sourceIndex ? new Uint32Array(sourceIndex.array) : Uint32Array.from({length:count}, (_, i) => i);
  const drawStart = Math.max(0, geometry.drawRange.start | 0);
  const drawEnd = Math.min(indices.length, drawStart + geometry.drawRange.count);
  const triangleCount = Math.max(0, Math.floor((drawEnd - drawStart) / 3));
  const triangleIndices = new Uint32Array(triangleCount * 3);
  const normal = geometry.getAttribute('normal');
  const normals = new Float32Array(triangleCount * 3);
  const materials = new Int16Array(triangleCount);
  let groupIndex = 0;
  for (let face = 0; face < triangleCount; face++) {
    const offset = drawStart + face * 3;
    const a = indices[offset], b = indices[offset + 1], c = indices[offset + 2];
    triangleIndices[face * 3] = a; triangleIndices[face * 3 + 1] = b; triangleIndices[face * 3 + 2] = c;
    let nx, ny, nz;
    if (normal) {
      nx = normal.getX(a) + normal.getX(b) + normal.getX(c);
      ny = normal.getY(a) + normal.getY(b) + normal.getY(c);
      nz = normal.getZ(a) + normal.getZ(b) + normal.getZ(c);
    } else {
      const ax = positions[b * 3] - positions[a * 3], ay = positions[b * 3 + 1] - positions[a * 3 + 1], az = positions[b * 3 + 2] - positions[a * 3 + 2];
      const bx = positions[c * 3] - positions[a * 3], by = positions[c * 3 + 1] - positions[a * 3 + 1], bz = positions[c * 3 + 2] - positions[a * 3 + 2];
      nx = ay * bz - az * by; ny = az * bx - ax * bz; nz = ax * by - ay * bx;
    }
    const length = Math.hypot(nx, ny, nz) || 1;
    normals[face * 3] = nx / length; normals[face * 3 + 1] = ny / length; normals[face * 3 + 2] = nz / length;
    const groups = geometry.groups;
    while (groupIndex < groups.length - 1 && offset >= groups[groupIndex].start + groups[groupIndex].count) groupIndex++;
    if (groups[groupIndex] && offset >= groups[groupIndex].start) materials[face] = groups[groupIndex].materialIndex || 0;
  }
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  return {geometry, positions, indices, drawStart, drawEnd, triangleIndices, normals, materials, count, triangleCount, sphere:geometry.boundingSphere};
}

export class SoftwareRenderer {
  constructor({canvas} = {}) {
    if (!canvas) throw new Error('The software renderer needs a canvas.');
    const context = canvas.getContext('2d', {alpha:false, desynchronized:true});
    if (!context) throw new Error('This browser has disabled both WebGL and the canvas drawing fallback.');
    this.domElement = canvas;
    this.context = context;
    this.isSoftwareRenderer = true;
    this.shadowMap = {enabled:false, type:0};
    this.outputColorSpace = THREE.SRGBColorSpace;
    this.toneMapping = THREE.NoToneMapping;
    this.toneMappingExposure = 1;
    this.targetFPS = 30;
    this.width = canvas.clientWidth || canvas.width || 800;
    this.height = canvas.clientHeight || canvas.height || 600;
    this._pixelRatio = 1;
    this._lastFrame = -Infinity;
    this._force = true;
    this._geometry = new WeakMap();
    this._material = new WeakMap();
    this._objects = new WeakMap();
    this._viewProjection = new THREE.Matrix4();
    this._modelView = new THREE.Matrix4();
    this._mvp = new THREE.Matrix4();
    this._normal = new THREE.Matrix3();
    this._sun = new THREE.Vector3(-.35, .65, 1).normalize();
    this._fill = new THREE.Vector3(.8, .2, .5).normalize();
    this.info = {render:{triangles:0, lines:0, calls:0}, memory:{}};
  }

  setPixelRatio(ratio) {
    // Native-resolution canvas is much less costly than a high-DPI triangle pass.
    this._pixelRatio = clamp(Number(ratio) || 1, .5, 1.25);
    this.setSize(this.width, this.height, false);
  }

  getPixelRatio() { return this._pixelRatio; }

  setSize(width, height, updateStyle = true) {
    this.width = Math.max(1, Number(width) || 1);
    this.height = Math.max(1, Number(height) || 1);
    this.domElement.width = Math.max(1, Math.round(this.width * this._pixelRatio));
    this.domElement.height = Math.max(1, Math.round(this.height * this._pixelRatio));
    if (updateStyle) {
      this.domElement.style.width = `${this.width}px`;
      this.domElement.style.height = `${this.height}px`;
    }
    this._force = true;
  }

  getSize(target = new THREE.Vector2()) { return target.set(this.width, this.height); }

  _materialData(material) {
    if (!material || material.visible === false) return null;
    const color = material.color || {r:1,g:1,b:1};
    const emissive = material.emissive || {r:0,g:0,b:0};
    const intensity = material.emissiveIntensity ?? 1;
    const signature = [color.r,color.g,color.b,emissive.r,emissive.g,emissive.b,intensity,material.opacity,material.transparent,material.side,material.isMeshBasicMaterial,material.depthTest].join('/');
    let data = this._material.get(material);
    if (data?.signature === signature) return data;
    const shades = [];
    for (let i=0; i<32; i++) {
      const shade = material.isMeshBasicMaterial ? 1 : .35 + (i / 31) * 1.15;
      shades.push(`rgb(${linearByte(color.r*shade+emissive.r*intensity)},${linearByte(color.g*shade+emissive.g*intensity)},${linearByte(color.b*shade+emissive.b*intensity)})`);
    }
    data = {
      signature, shades,
      plain:`rgb(${linearByte(color.r)},${linearByte(color.g)},${linearByte(color.b)})`,
      opacity:material.transparent ? clamp(material.opacity ?? 1,0,1) : 1,
      side:material.side ?? THREE.FrontSide,
      overlay:material.depthTest === false,
      lineWidth:Math.max(.75, material.linewidth || 1)
    };
    this._material.set(material,data);
    return data;
  }

  _projectObject(object, data, camera) {
    this._modelView.multiplyMatrices(camera.matrixWorldInverse,object.matrixWorld);
    this._mvp.multiplyMatrices(this._viewProjection,object.matrixWorld);
    let objectData=this._objects.get(object);
    if (!objectData || objectData.positions.length !== data.count*4) {
      objectData={positions:new Float32Array(data.count*4)};
      this._objects.set(object,objectData);
    }
    const m=this._mvp.elements, view=this._modelView.elements, source=data.positions, projected=objectData.positions;
    const hw=this.width*.5, hh=this.height*.5;
    for (let i=0; i<data.count; i++) {
      const at=i*3, to=i*4, x=source[at], y=source[at+1], z=source[at+2];
      const w=m[3]*x+m[7]*y+m[11]*z+m[15];
      const inverseW=w>0.000001?1/w:NaN;
      projected[to]=(m[0]*x+m[4]*y+m[8]*z+m[12])*inverseW*hw+hw;
      projected[to+1]=-(m[1]*x+m[5]*y+m[9]*z+m[13])*inverseW*hh+hh;
      projected[to+2]=-(view[2]*x+view[6]*y+view[10]*z+view[14]);
      projected[to+3]=(m[2]*x+m[6]*y+m[10]*z+m[14])*inverseW;
    }
    return projected;
  }

  _meshCommands(object, data, camera, commands) {
    const materialList=Array.isArray(object.material)?object.material:[object.material];
    const materials=materialList.map(m=>this._materialData(m));
    if (!materials.some(m=>m && m.opacity>0)) return;
    const projected=this._projectObject(object,data,camera);
    this._normal.getNormalMatrix(object.matrixWorld);
    const nm=this._normal.elements, ns=data.normals, faces=data.triangleIndices;
    // Draw the large rear wall first. A huge plane otherwise defeats any
    // triangle-centroid painter algorithm when the camera is slightly tilted.
    const isBackdrop=data.geometry.type==='PlaneGeometry' && (data.geometry.parameters?.width||0)>60 && (data.geometry.parameters?.height||0)>40;
    const backdropLayer=isBackdrop?-100:0;
    for (let face=0; face<data.triangleCount; face++) {
      const material=materials[data.materials[face]] || materials[0];
      if (!material || material.opacity<=0) continue;
      const a=faces[face*3]*4, b=faces[face*3+1]*4, c=faces[face*3+2]*4;
      const ax=projected[a], ay=projected[a+1], bx=projected[b], by=projected[b+1], cx=projected[c], cy=projected[c+1];
      if (!Number.isFinite(ax+ay+bx+by+cx+cy)) continue;
      if (Math.max(ax,bx,cx)<0 || Math.min(ax,bx,cx)>this.width || Math.max(ay,by,cy)<0 || Math.min(ay,by,cy)>this.height) continue;
      if ((projected[a+3]<-1 && projected[b+3]<-1 && projected[c+3]<-1) || (projected[a+3]>1 && projected[b+3]>1 && projected[c+3]>1)) continue;
      const area=(bx-ax)*(cy-ay)-(by-ay)*(cx-ax);
      if (Math.abs(area)<.025) continue;
      const front=area<0;
      if ((material.side===THREE.FrontSide && !front) || (material.side===THREE.BackSide && front)) continue;
      const fi=face*3, nx=ns[fi], ny=ns[fi+1], nz=ns[fi+2];
      let wx=nm[0]*nx+nm[3]*ny+nm[6]*nz, wy=nm[1]*nx+nm[4]*ny+nm[7]*nz, wz=nm[2]*nx+nm[5]*ny+nm[8]*nz;
      const normalLength=Math.hypot(wx,wy,wz)||1;
      const sign=front?1:-1; wx*=sign/normalLength;wy*=sign/normalLength;wz*=sign/normalLength;
      const sun=Math.max(0,wx*this._sun.x+wy*this._sun.y+wz*this._sun.z);
      const fill=Math.max(0,wx*this._fill.x+wy*this._fill.y+wz*this._fill.z);
      const shade=clamp(Math.round((.60+.51*sun+.13*fill-.35)/1.15*31),0,31);
      commands.push({kind:0,ax,ay,bx,by,cx,cy,depth:(projected[a+2]+projected[b+2]+projected[c+2])/3,layer:material.overlay?1000+(object.renderOrder||0):backdropLayer+(object.renderOrder||0),color:material.shades[shade],opacity:material.opacity});
    }
  }

  _lineCommands(object, data, camera, commands) {
    const material=this._materialData(Array.isArray(object.material)?object.material[0]:object.material);
    if (!material || material.opacity<=0) return;
    const positions=this._projectObject(object,data,camera), indices=data.indices;
    const increment=object.isLineSegments?2:1;
    // Large board grid lines are safely behind the machine. Their huge spans
    // can also mis-sort by centroid in an oblique orthographic view.
    const grid=object.isLineSegments && (data.sphere?.radius||0)>25;
    const layer=material.overlay?1000+(object.renderOrder||0):(grid?-90:0)+(object.renderOrder||0);
    const add=(ai,bi)=>{
      const a=ai*4,b=bi*4,ax=positions[a],ay=positions[a+1],bx=positions[b],by=positions[b+1];
      if (!Number.isFinite(ax+ay+bx+by)) return;
      if (Math.max(ax,bx)<0 || Math.min(ax,bx)>this.width || Math.max(ay,by)<0 || Math.min(ay,by)>this.height) return;
      if ((positions[a+3]<-1 && positions[b+3]<-1) || (positions[a+3]>1 && positions[b+3]>1)) return;
      commands.push({kind:1,ax,ay,bx,by,depth:(positions[a+2]+positions[b+2])/2,layer,color:material.plain,opacity:material.opacity,lineWidth:material.lineWidth});
    };
    for (let i=data.drawStart;i+1<data.drawEnd;i+=increment) add(indices[i],indices[i+1]);
    if (object.isLineLoop && data.drawEnd-data.drawStart>2) add(indices[data.drawEnd-1],indices[data.drawStart]);
  }

  render(scene,camera) {
    const now=performance.now();
    if (!this._force && now-this._lastFrame<1000/this.targetFPS) return;
    this._force=false;this._lastFrame=now;
    scene.updateMatrixWorld();camera.updateMatrixWorld();
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert();
    this._viewProjection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    const commands=[];
    scene.traverseVisible(object=>{
      if (!object.geometry || !(object.isMesh || object.isLine)) return;
      if (object.layers && camera.layers && !object.layers.test(camera.layers)) return;
      let data=this._geometry.get(object.geometry);
      if (!data) {data=geometryData(object.geometry);if(data)this._geometry.set(object.geometry,data);}
      if (!data) return;
      if(object.isLine)this._lineCommands(object,data,camera,commands);
      else this._meshCommands(object,data,camera,commands);
    });
    commands.sort((a,b)=>(a.layer-b.layer)||(b.depth-a.depth)||(a.kind-b.kind));
    const ctx=this.context;
    ctx.setTransform(1,0,0,1,0,0);ctx.globalAlpha=1;
    ctx.fillStyle=scene.background?.isColor?scene.background.getStyle(THREE.SRGBColorSpace):'#263944';
    ctx.fillRect(0,0,this.domElement.width,this.domElement.height);
    ctx.setTransform(this._pixelRatio,0,0,this._pixelRatio,0,0);
    ctx.lineCap='round';ctx.lineJoin='round';
    let lastFill='',lastStroke='',lastAlpha=1,lastWidth=1,triangles=0,lines=0;
    for(const command of commands) {
      if(lastAlpha!==command.opacity){ctx.globalAlpha=command.opacity;lastAlpha=command.opacity;}
      ctx.beginPath();ctx.moveTo(command.ax,command.ay);ctx.lineTo(command.bx,command.by);
      if(command.kind===0){
        if(lastFill!==command.color){ctx.fillStyle=command.color;lastFill=command.color;}
        ctx.lineTo(command.cx,command.cy);ctx.closePath();ctx.fill();triangles++;
      }else{
        if(lastStroke!==command.color){ctx.strokeStyle=command.color;lastStroke=command.color;}
        if(lastWidth!==command.lineWidth){ctx.lineWidth=command.lineWidth;lastWidth=command.lineWidth;}
        ctx.stroke();lines++;
      }
    }
    ctx.globalAlpha=1;
    this.info.render={triangles,lines,calls:commands.length,frameMs:performance.now()-now};
  }

  dispose() {
    this._geometry=new WeakMap();this._material=new WeakMap();this._objects=new WeakMap();
  }
}
