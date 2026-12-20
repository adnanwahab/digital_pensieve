// SPDX-License-Identifier: CC0-1.0
// Original secondary set dressing. These surfaces are illustrative artwork, not evidence.
import * as THREE from 'three/webgpu';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {disposeObjectTrees} from './webgpu-asset-loader.js';

const material = (color, roughness, metalness = 0) =>
  new THREE.MeshStandardMaterial({color, roughness, metalness});

function rounded(group, size, at, surface, radius = .025) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, Math.min(radius, ...size.map(n => n * .48))), surface);
  mesh.position.set(...at); mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh); return mesh;
}

function replaceChildren(anchor, make) {
  if (!anchor) return;
  const previous = [...anchor.children];
  anchor.clear(); disposeObjectTrees(previous);
  const details = new THREE.Group();
  details.position.y = -anchor.position.y; // Keep the story anchor; ground only the artwork.
  make(details);
  // Static details share material batches instead of submitting every seam/vent as a draw.
  const batches = new Map();
  for (const mesh of [...details.children]) {
    mesh.updateMatrix();
    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrix);
    if (!batches.has(mesh.material)) batches.set(mesh.material, []);
    batches.get(mesh.material).push(geometry);
    details.remove(mesh); mesh.geometry.dispose();
  }
  for (const [surface, geometries] of batches) {
    const mesh = new THREE.Mesh(mergeGeometries(geometries), surface);
    mesh.castShadow = mesh.receiveShadow = true; details.add(mesh);
    for (const geometry of geometries) geometry.dispose();
  }
  anchor.add(details);
}

function bed(group) {
  const walnut = material('#35231b', .4), bronze = material('#8b6947', .35, .75);
  const fabric = material('#b9ac96', .95), linen = material('#ddd5c5', .94);
  const fold = new THREE.MeshStandardMaterial({color: '#c8bdab', roughness: .98, side: THREE.DoubleSide});
  rounded(group, [3.18, .32, 2.32], [0, .28, 0], walnut, .045);
  rounded(group, [2.94, .13, 2.08], [0, .085, 0], bronze, .035);
  rounded(group, [3.04, .27, 2.22], [0, .535, 0], linen, .1);
  rounded(group, [3.24, 1.12, .19], [0, .68, -1.12], walnut, .035);
  for (let i = 0; i < 4; i++) rounded(group, [.77, .77, .13], [(i - 1.5) * .79, .86, -1.0], fabric, .06);
  for (const x of [-.76, .76]) {
    const pillow = rounded(group, [1.20, .18, .55], [x, .76, -.69], linen, .085);
    pillow.rotation.set(-.09, x > 0 ? -.06 : .06, x > 0 ? -.04 : .04);
  }
  // A continuous duvet surface drapes over the mattress edges and foot, with small folds.
  const nx = 50, nz = 48, positions = [], uvs = [], indices = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = (i / nx - .5) * 3.20, z = -.33 + j / nz * 1.61;
    const side = Math.max(0, (Math.abs(x) - 1.40) / .20);
    const foot = Math.max(0, (z - 1.02) / .26);
    const drop = Math.max(side, foot);
    const y = .699 - .33 * Math.sin(Math.min(1, drop) * Math.PI / 2)
      + .012 * Math.sin(x * 19 + z * 2) * (.25 + drop * .75)
      + .007 * Math.sin(z * 27 + x * 2);
    positions.push(x, y, z); uvs.push(i / nx, j / nz);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i;
    indices.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
  }
  const duvet = new THREE.BufferGeometry();
  duvet.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  duvet.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  duvet.setIndex(indices); duvet.computeVertexNormals();
  const cover = new THREE.Mesh(duvet, fold); cover.castShadow = cover.receiveShadow = true; group.add(cover);
  const turned = rounded(group, [3.02, .10, .30], [0, .745, -.28], fabric, .045); turned.rotation.x = -.07;
  for (const x of [-1.90, 1.90]) {
    rounded(group, [.52, .69, .62], [x, .405, -.10], walnut, .025);
    rounded(group, [.56, .045, .66], [x, .772, -.10], bronze, .015);
    rounded(group, [.43, .014, .018], [x, .51, .225], bronze, .006);
  }
}

function refrigerator(group) {
  const shell = material('#302c29', .4, .6), door = material('#6e665c', .29, .65);
  const bronze = material('#b0946a', .32, .8), gap = material('#131719', .95);
  const display = new THREE.MeshStandardMaterial({color: '#132826', roughness: .28, emissive: '#31584f', emissiveIntensity: .28});
  rounded(group, [1, 1.76, .94], [0, .94, 0], shell, .035);
  rounded(group, [.92, 1.51, .06], [0, 1.005, .485], gap, .017);
  rounded(group, [.87, 1.46, .075], [0, 1.005, .525], door, .022);
  rounded(group, [.035, .59, .045], [.34, 1.0, .584], bronze, .012);
  rounded(group, [.23, .10, .01], [-.19, 1.57, .568], display, .009);
  rounded(group, [.95, .04, .98], [0, .062, .02], bronze, .015);
  for (let i = 0; i < 8; i++) rounded(group, [.072, .028, .015], [(i - 3.5) * .105, .17, .486], gap, .008);
}

export function refinePenthouseSecondaryProps(refs) {
  replaceChildren(refs.get('bed'), bed);
  replaceChildren(refs.get('refrigerator'), refrigerator);
}
