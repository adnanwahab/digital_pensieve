import initJolt from './vendor/jolt.js';

// Single-thread Jolt WASM. The editor keeps its own authoritative build layout;
// this module owns only the live physics bodies and their constraints.
let joltModule;
const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

export async function createPhysics() {
  const J = await (joltModule ||= initJolt());
  const STATIC = 0, MOVING = 1;
  const pair = new J.ObjectLayerPairFilterTable(2);
  pair.EnableCollision(STATIC, MOVING);
  pair.EnableCollision(MOVING, MOVING);

  const broadphase = new J.BroadPhaseLayerInterfaceTable(2, 2);
  for (let i = 0; i < 2; i++) {
    const layer = new J.BroadPhaseLayer(i);
    broadphase.MapObjectToBroadPhaseLayer(i, layer);
    J.destroy(layer);
  }
  const filter = new J.ObjectVsBroadPhaseLayerFilterTable(broadphase, 2, pair, 2);
  const setup = new J.JoltSettings();
  setup.mMaxBodies = 4096;
  setup.mMaxBodyPairs = 32768;
  setup.mMaxContactConstraints = 16384;
  setup.mMaxWorkerThreads = 0;
  setup.mObjectLayerPairFilter = pair;
  setup.mBroadPhaseLayerInterface = broadphase;
  setup.mObjectVsBroadPhaseLayerFilter = filter;
  const jolt = new J.JoltInterface(setup);
  J.destroy(setup); // JoltInterface now owns all three collision interfaces.

  const system = jolt.GetPhysicsSystem();
  const bodies = system.GetBodyInterface();
  const handles = new Set();
  const constraints = new Set();
  let disposed = false;
  let nextId = 1;

  // Reused, owned temporaries avoid WASM allocations in every animation frame.
  const vec = new J.Vec3(0, 0, 0);
  const spin = new J.Vec3(0, 0, 0);
  const zero = new J.Vec3(0, 0, 0);
  const position = new J.RVec3(0, 0, 0);
  const rotation = new J.Quat(0, 0, 0, 1);

  function valid(handle) {
    return !disposed && handle && handles.has(handle) && !handle.removed;
  }

  function ownShape(spec) {
    let shape;
    if (spec.shape === 'sphere') {
      shape = new J.SphereShape(Math.max(0.025, finite(spec.radius, 0.45)), null);
      shape.AddRef();
      return shape;
    }
    if (spec.shape === 'compound' && Array.isArray(spec.parts) && spec.parts.length) {
      const compound = new J.StaticCompoundShapeSettings();
      try {
        for (const part of spec.parts) {
          const child = ownShape({ depth: spec.depth ?? 0.8, ...part });
          const p = new J.Vec3(finite(part.x, 0), finite(part.y, 0), finite(part.z, 0));
          const a = finite(part.angle, 0);
          const q = new J.Quat(0, 0, Math.sin(a / 2), Math.cos(a / 2));
          try {
            compound.AddShapeShape(p, q, child, 0);
          } finally {
            child.Release();
            J.destroy(p);
            J.destroy(q);
          }
        }
        const result = compound.Create();
        if (result.HasError()) {
          const error = result.GetError();
          throw new Error(`Jolt could not create compound shape: ${error.c_str?.() || 'invalid geometry'}`);
        }
        shape = result.Get();
        shape.AddRef();
        result.Clear();
        return shape;
      } finally {
        J.destroy(compound);
      }
    }
    const hx = Math.max(0.025, finite(spec.width, 1) / 2);
    const hy = Math.max(0.025, finite(spec.height, 1) / 2);
    const hz = Math.max(0.025, finite(spec.depth, 0.8) / 2);
    const half = new J.Vec3(hx, hy, hz);
    try {
      shape = new J.BoxShape(half, Math.min(0.025, hx * 0.2, hy * 0.2, hz * 0.2), null);
      shape.AddRef();
      return shape;
    } finally {
      J.destroy(half);
    }
  }

  function add(spec = {}) {
    if (disposed) throw new Error('The physics world has been disposed.');
    if (handles.size >= 4000) throw new Error('The workshop has reached its physics part limit.');
    const shape = ownShape(spec);
    const x = finite(spec.x, 0), y = finite(spec.y, 0), angle = finite(spec.angle, 0);
    const p = new J.RVec3(x, y, 0);
    const q = new J.Quat(0, 0, Math.sin(angle / 2), Math.cos(angle / 2));
    const dynamic = !spec.static;
    const cs = new J.BodyCreationSettings(
      shape, p, q,
      dynamic ? J.EMotionType_Dynamic : J.EMotionType_Static,
      dynamic ? MOVING : STATIC
    );
    let body;
    try {
      cs.mFriction = clamp(finite(spec.friction, 0.45), 0, 5);
      cs.mRestitution = clamp(finite(spec.restitution, 0.15), 0, 1);
      cs.mGravityFactor = clamp(finite(spec.gravityFactor, 1), -10, 10);
      if (dynamic) {
        cs.mAllowedDOFs = J.EAllowedDOFs_Plane2D;
        cs.mMotionQuality = J.EMotionQuality_LinearCast;
        cs.mLinearDamping = Math.max(0, finite(spec.linearDamping, 0.025));
        cs.mAngularDamping = Math.max(0, finite(spec.angularDamping, 0.025));
        cs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
        cs.mMassPropertiesOverride.mMass = clamp(finite(spec.mass, 1), 0.01, 10000);
        cs.mMaxLinearVelocity = 150;
        cs.mMaxAngularVelocity = 80;
      }
      body = bodies.CreateBody(cs);
      if (!body || !J.getPointer(body)) throw new Error('Jolt could not allocate another physics body.');
      bodies.AddBody(body.GetID(), dynamic ? J.EActivation_Activate : J.EActivation_DontActivate);
    } finally {
      J.destroy(cs);
      shape.Release();
      J.destroy(p);
      J.destroy(q);
    }
    const handle = { id: nextId++, body, dynamic, removed: false, constraints: new Set() };
    handles.add(handle);
    return handle;
  }

  function read(handle) {
    if (!valid(handle)) return null;
    const body = handle.body;
    // Jolt returns borrowed temporaries for these value getters. Copy numbers
    // immediately rather than retaining the wrappers or destroying them.
    const p = body.GetPosition();
    const x = p.GetX(), y = p.GetY();
    const q = body.GetRotation();
    const angle = 2 * Math.atan2(q.GetZ(), q.GetW());
    const v = body.GetLinearVelocity();
    const vx = v.GetX(), vy = v.GetY();
    const angular = body.GetAngularVelocity().GetZ();
    return { x, y, angle, vx, vy, angular, speed: Math.hypot(vx, vy) };
  }

  function retainConstraint(native, participants) {
    // Own one explicit reference in addition to the world's reference so removal
    // cannot invalidate the wrapper before the final Release below.
    native.AddRef();
    system.AddConstraint(native);
    const link = { native, participants, removed: false };
    constraints.add(link);
    participants.forEach(handle => handle.constraints.add(link));
    return link;
  }

  function removeConstraint(link) {
    if (!link || link.removed || !constraints.has(link)) return;
    system.RemoveConstraint(link.native);
    link.participants.forEach(handle => handle.constraints.delete(link));
    constraints.delete(link);
    link.removed = true;
    link.native.Release();
    link.native = null;
  }

  function hinge(handle, x, y, minAngle = -1.1, maxAngle = 1.1) {
    if (!valid(handle) || !handle.dynamic) return null;
    const hs = new J.HingeConstraintSettings();
    const p = new J.RVec3(finite(x, 0), finite(y, 0), 0);
    const axis = new J.Vec3(0, 0, 1);
    const normal = new J.Vec3(1, 0, 0);
    try {
      hs.mSpace = J.EConstraintSpace_WorldSpace;
      hs.mPoint1 = p;
      hs.mPoint2 = p;
      hs.mHingeAxis1 = axis;
      hs.mHingeAxis2 = axis;
      hs.mNormalAxis1 = normal;
      hs.mNormalAxis2 = normal;
      hs.mLimitsMin = clamp(finite(minAngle, -1.1), -Math.PI, Math.PI);
      hs.mLimitsMax = clamp(finite(maxAngle, 1.1), hs.mLimitsMin, Math.PI);
      hs.mMaxFrictionTorque = 0.015;
      const native = hs.Create(J.JoltInterface.prototype.sGetFixedToWorldBody(), handle.body);
      return retainConstraint(native, [handle]);
    } finally {
      J.destroy(hs);
      J.destroy(p);
      J.destroy(axis);
      J.destroy(normal);
    }
  }

  function connect(a, b, options = {}) {
    if (!valid(a) || !valid(b) || a === b || (!a.dynamic && !b.dynamic)) return null;
    const pa = read(a), pb = read(b);
    const length = Math.max(0.05, finite(options.length, Math.hypot(pb.x - pa.x, pb.y - pa.y)));
    const ds = new J.DistanceConstraintSettings();
    const p1 = new J.RVec3(pa.x, pa.y, 0);
    const p2 = new J.RVec3(pb.x, pb.y, 0);
    try {
      ds.mSpace = J.EConstraintSpace_WorldSpace;
      ds.mPoint1 = p1;
      ds.mPoint2 = p2;
      ds.mMinDistance = options.spring ? length : 0;
      ds.mMaxDistance = length;
      if (options.spring) {
        ds.mLimitsSpringSettings.mMode = J.ESpringMode_FrequencyAndDamping;
        ds.mLimitsSpringSettings.mFrequency = 2.5;
        ds.mLimitsSpringSettings.mDamping = 0.3;
      }
      return retainConstraint(ds.Create(a.body, b.body), [a, b]);
    } finally {
      J.destroy(ds);
      J.destroy(p1);
      J.destroy(p2);
    }
  }

  function remove(handle) {
    if (!valid(handle)) return;
    for (const link of [...handle.constraints]) removeConstraint(link);
    const id = handle.body.GetID();
    bodies.RemoveBody(id);
    bodies.DestroyBody(id);
    handle.removed = true;
    handle.body = null;
    handles.delete(handle);
  }

  function clear() {
    if (disposed) return;
    for (const link of [...constraints]) removeConstraint(link);
    for (const handle of [...handles]) remove(handle);
  }

  function step(dt) {
    if (disposed || !Number.isFinite(dt) || dt <= 0) return;
    const duration = Math.min(dt, 0.1);
    jolt.Step(duration, Math.max(1, Math.ceil(duration * 60)));
  }

  function setGravity(g) {
    if (disposed) return;
    vec.Set(0, clamp(finite(g, -9.81), -100, 100), 0);
    system.SetGravity(vec);
    handles.forEach(handle => { if (handle.dynamic) bodies.ActivateBody(handle.body.GetID()); });
  }

  function setTransform(handle, x, y, angle = 0) {
    if (!valid(handle)) return;
    position.Set(finite(x, 0), finite(y, 0), 0);
    const a = finite(angle, 0);
    rotation.Set(0, 0, Math.sin(a / 2), Math.cos(a / 2));
    const id = handle.body.GetID();
    if (handle.dynamic) {
      bodies.SetPositionRotationAndVelocity(id, position, rotation, zero, zero);
      handle.body.ResetForce();
      handle.body.ResetTorque();
      bodies.ActivateBody(id);
    } else {
      bodies.SetPositionAndRotation(id, position, rotation, J.EActivation_DontActivate);
    }
    handle.constraints.forEach(link => link.native.ResetWarmStart());
  }

  function setVelocity(handle, vx, vy, angular = 0) {
    if (!valid(handle) || !handle.dynamic) return;
    vec.Set(finite(vx, 0), finite(vy, 0), 0);
    spin.Set(0, 0, finite(angular, 0));
    bodies.SetLinearAndAngularVelocity(handle.body.GetID(), vec, spin);
    bodies.ActivateBody(handle.body.GetID());
  }

  function impulse(handle, ix, iy) {
    if (!valid(handle) || !handle.dynamic) return;
    vec.Set(finite(ix, 0), finite(iy, 0), 0);
    bodies.AddImpulse(handle.body.GetID(), vec);
  }

  function force(handle, fx, fy) {
    if (!valid(handle) || !handle.dynamic) return;
    vec.Set(finite(fx, 0), finite(fy, 0), 0);
    bodies.AddForce(handle.body.GetID(), vec, J.EActivation_Activate);
  }

  function dispose() {
    if (disposed) return;
    clear();
    J.destroy(vec);
    J.destroy(spin);
    J.destroy(zero);
    J.destroy(position);
    J.destroy(rotation);
    J.destroy(jolt);
    disposed = true;
  }

  setGravity(-9.81);
  return {
    add, read, step, remove, clear, setGravity, setTransform, setVelocity,
    impulse, force, hinge, connect, removeConstraint, dispose,
    get bodyCount() { return handles.size; },
    get constraintCount() { return constraints.size; },
    engine: 'Jolt Physics 1.1.2 · WebAssembly'
  };
}
