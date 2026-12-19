import * as THREE from './vendor/three.module.min.js';

// A grown-up kunoichi silhouette, shared by the player and every transformed clone.
// Geometry and materials are reused; a thousand transformations stay in 31 batches.
export function createHengeForm(parent, capacity = 1000) {
  const mat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: .72, ...more });
  const palette = {
    plum: mat(0x78294f), plumLight: mat(0xa54070), ink: mat(0x202033),
    skin: mat(0xe6ac8e), hair: mat(0x302334), hairLight: mat(0x5b3648),
    gold: mat(0xf2c36c, { metalness: .45, roughness: .4 }),
    pink: mat(0xee7d9d), white: mat(0xf5ece3), iris: mat(0x5aafb1),
    lips: mat(0xb64968),
  };
  const box = new THREE.BoxGeometry(1, 1, 1);
  const oval = new THREE.SphereGeometry(1, 8, 5);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
  const torso = new THREE.LatheGeometry([
    new THREE.Vector2(.29, -.32), new THREE.Vector2(.27, -.20),
    new THREE.Vector2(.205, -.04), new THREE.Vector2(.225, .12),
    new THREE.Vector2(.29, .28), new THREE.Vector2(.25, .35),
    new THREE.Vector2(.105, .39),
  ], 12);
  const skirt = new THREE.CylinderGeometry(.29, .39, .39, 10, 1, false);
  const head = new THREE.LatheGeometry([
    new THREE.Vector2(.035, -.205), new THREE.Vector2(.11, -.16),
    new THREE.Vector2(.166, -.065), new THREE.Vector2(.18, .055),
    new THREE.Vector2(.155, .16), new THREE.Vector2(.075, .21),
    new THREE.Vector2(.005, .215),
  ], 12);
  const ribbon = new THREE.BufferGeometry();
  ribbon.setAttribute('position', new THREE.Float32BufferAttribute([
    -.5, .5, 0, .5, .5, 0, .4, -.5, 0,
    -.5, .5, 0, .4, -.5, 0, -.4, -.35, 0,
  ], 3));
  ribbon.computeVertexNormals();
  palette.pink.side = THREE.DoubleSide;

  // Paired face details are combined into a single geometry/material draw each.
  function paired(base, positions, scales, rotations = []) {
    const vertices = [], normals = [];
    for (let i = 0; i < positions.length; i++) {
      const geometry = base.index ? base.toNonIndexed() : base.clone();
      const transform = new THREE.Matrix4().compose(
        new THREE.Vector3(...positions[i]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rotations[i] || [0, 0, 0]))),
        new THREE.Vector3(...scales[i]),
      );
      geometry.applyMatrix4(transform);
      vertices.push(...geometry.attributes.position.array);
      normals.push(...geometry.attributes.normal.array);
      geometry.dispose();
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    return geometry;
  }
  const eyePositions = [[-.073, 0, 0], [.073, 0, 0]];
  const eyes = paired(oval, eyePositions, [[.057, .023, .015], [.057, .023, .015]]);
  const irises = paired(oval, eyePositions, [[.022, .022, .012], [.022, .022, .012]]);
  const lashes = paired(box,
    [[-.074, .025, 0], [.074, .025, 0], [-.132, .035, 0], [.132, .035, 0]],
    [[.12, .012, .012], [.12, .012, .012], [.035, .012, .012], [.035, .012, .012]],
    [[0, 0, .06], [0, 0, -.06], [0, 0, -.45], [0, 0, .45]],
  );
  const earringBase = new THREE.TorusGeometry(.025, .007, 4, 8);
  const earrings = paired(earringBase, [[-.182, 0, 0], [.182, 0, 0]], [[1, 1, 1], [1, 1, 1]]);
  earringBase.dispose();

  const defs = [
    { name: 'fitted-kimono', g: torso, m: palette.plum, p: [0, 1.61, 0], s: [1, 1, .67] },
    { name: 'kimono-panels', g: skirt, m: palette.plumLight, p: [0, 1.25, 0], s: [1, 1, .66] },
    { name: 'high-collar', g: cylinder, m: palette.ink, p: [0, 1.99, 0], s: [.115, .13, .1] },
    { name: 'face', g: head, m: palette.skin, p: [0, 2.225, .018], s: [1, 1, .94] },
    { name: 'hair-crown', g: oval, m: palette.hair, p: [0, 2.365, -.035], s: [.195, .155, .184] },
    { name: 'long-hair', g: oval, m: palette.hair, p: [0, 1.99, -.145], s: [.205, .48, .115], hair: true },
    { name: 'flowing-ponytail', g: oval, m: palette.hairLight, p: [.1, 1.82, -.23], s: [.12, .40, .1], hair: true, r: [-.18, 0, -.13] },
    { name: 'swept-fringe', g: oval, m: palette.hairLight, p: [-.045, 2.39, .12], s: [.17, .07, .055], r: [0, 0, -.22] },
    { name: 'side-lock', g: oval, m: palette.hair, p: [.157, 2.205, .055], s: [.047, .225, .07], hair: true, r: [0, 0, -.15] },
    { name: 'gold-obi', g: cylinder, m: palette.gold, p: [0, 1.48, 0], s: [.234, .07, .163] },
    { name: 'obi-knot', g: box, m: palette.pink, p: [.13, 1.48, -.19], s: [.20, .13, .12], r: [0, 0, .25] },
    { name: 'left-sash', g: ribbon, m: palette.pink, p: [.04, 1.19, -.23], s: [.12, .51, 1], sash: -1, r: [.12, 0, -.15] },
    { name: 'right-sash', g: ribbon, m: palette.pink, p: [.22, 1.22, -.23], s: [.12, .45, 1], sash: 1, r: [.1, 0, .25] },
    { name: 'left-sleeve', g: oval, m: palette.plum, p: [-.31, 1.77, 0], s: [.105, .235, .11], limb: -1 },
    { name: 'right-sleeve', g: oval, m: palette.plum, p: [.31, 1.77, 0], s: [.105, .235, .11], limb: 1 },
    { name: 'left-gauntlet', g: oval, m: palette.ink, p: [-.34, 1.43, .02], s: [.072, .19, .075], limb: -1 },
    { name: 'right-gauntlet', g: oval, m: palette.ink, p: [.34, 1.43, .02], s: [.072, .19, .075], limb: 1 },
    { name: 'left-hand', g: oval, m: palette.skin, p: [-.34, 1.235, .025], s: [.065, .085, .055], limb: -1 },
    { name: 'right-hand', g: oval, m: palette.skin, p: [.34, 1.235, .025], s: [.065, .085, .055], limb: 1 },
    { name: 'left-legging', g: cylinder, m: palette.ink, p: [-.15, .75, 0], s: [.10, 1.10, .11], leg: 1 },
    { name: 'right-legging', g: cylinder, m: palette.ink, p: [.15, .75, 0], s: [.10, 1.10, .11], leg: -1 },
    { name: 'left-boot', g: cylinder, m: palette.ink, p: [-.15, .36, .015], s: [.115, .60, .13], leg: 1 },
    { name: 'right-boot', g: cylinder, m: palette.ink, p: [.15, .36, .015], s: [.115, .60, .13], leg: -1 },
    { name: 'left-shoe', g: box, m: palette.ink, p: [-.15, .08, .075], s: [.23, .14, .32], leg: 1 },
    { name: 'right-shoe', g: box, m: palette.ink, p: [.15, .08, .075], s: [.23, .14, .32], leg: -1 },
    { name: 'eyes', g: eyes, m: palette.white, p: [0, 2.25, .18], s: [1, 1, 1] },
    { name: 'irises', g: irises, m: palette.iris, p: [0, 2.25, .193], s: [1, 1, 1] },
    { name: 'lashes', g: lashes, m: palette.ink, p: [0, 2.25, .191], s: [1, 1, 1] },
    { name: 'lips', g: oval, m: palette.lips, p: [0, 2.13, .17], s: [.043, .014, .012] },
    { name: 'hair-pin', g: cylinder, m: palette.gold, p: [.16, 2.395, -.06], s: [.013, .31, .013], r: [0, 0, -.65] },
    { name: 'earrings', g: earrings, m: palette.gold, p: [0, 2.15, .035], s: [1, 1, 1] },
  ];
  const player = new THREE.Group();
  player.name = 'Henge adult kunoichi'; player.userData.form = 'adult-kunoichi'; player.visible = false;
  parent.add(player);
  const playerParts = defs.map(def => {
    const mesh = new THREE.Mesh(def.g, def.m);
    mesh.name = 'Henge ' + def.name; mesh.userData.form = 'adult-kunoichi';
    mesh.castShadow = mesh.receiveShadow = true; player.add(mesh);
    return { ...def, mesh };
  });
  const clones = defs.map(def => {
    const mesh = new THREE.InstancedMesh(def.g, def.m, capacity);
    mesh.name = 'Henge clones ' + def.name; mesh.userData.form = 'adult-kunoichi';
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0;
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; parent.add(mesh);
    return { ...def, mesh };
  });
  const dummy = new THREE.Object3D(), parentMatrix = new THREE.Matrix4(), matrix = new THREE.Matrix4();
  function pose(part, character, time, index) {
    dummy.position.set(...part.p); dummy.scale.set(...part.s); dummy.rotation.set(...(part.r || [0, 0, 0]));
    const phase = character.phase || index;
    const swing = character.moving ? Math.sin(time * 10 + phase * .3) * .4 : Math.sin(time * 1.5 + phase) * .015;
    if (part.leg) { dummy.position.z += swing * part.leg * .20; dummy.rotation.x += swing * part.leg * .7; }
    if (part.limb) { dummy.position.z -= swing * part.limb * .14; dummy.rotation.x -= swing * part.limb * .6; }
    if (part.hair) { dummy.rotation.x += Math.sin(time * 3.4 + phase) * .045; dummy.rotation.z += Math.sin(time * 2.1 + phase) * .025; }
    if (part.sash) { dummy.rotation.x += Math.sin(time * 5 + phase + part.sash) * .15; dummy.rotation.z += swing * .2; }
    dummy.updateMatrix();
  }
  return {
    player,
    cloneParts: clones,
    updatePlayer(character, time) {
      player.visible = !!character.henge;
      player.position.set(character.x, character.y || 0, character.z); player.rotation.y = character.yaw || 0;
      for (const part of playerParts) {
        pose(part, character, time, 0);
        part.mesh.position.copy(dummy.position); part.mesh.quaternion.copy(dummy.quaternion); part.mesh.scale.copy(dummy.scale);
      }
    },
    writeClone(index, character, time) {
      dummy.position.set(character.x, character.y || 0, character.z);
      dummy.rotation.set(0, character.yaw || 0, 0); dummy.scale.setScalar(.9); dummy.updateMatrix(); parentMatrix.copy(dummy.matrix);
      for (const part of clones) { pose(part, character, time, index); matrix.multiplyMatrices(parentMatrix, dummy.matrix); part.mesh.setMatrixAt(index, matrix); }
    },
    setCloneCount(count) { for (const part of clones) { part.mesh.count = count; part.mesh.instanceMatrix.needsUpdate = true; } },
  };
}
