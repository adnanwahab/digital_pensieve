import assert from 'node:assert/strict';
import { createPhysics } from '../dist/physics.js';
const world = await createPhysics();
const ticks = (n) => { for (let i=0;i<n;i++) world.step(1/120); };
const near = (actual, expected, epsilon, msg) => assert.ok(Math.abs(actual-expected)<epsilon, `${msg}: ${actual} expected ${expected}`);
const outcomes = [];
function test(name, run) { world.clear(); world.setGravity(-9.81); run(); outcomes.push(name); }

test('sphere falls and settles on static floor', () => {
  world.add({static:true,width:30,height:1,x:0,y:-.5});
  const b=world.add({shape:'sphere',radius:.5,x:0,y:5,restitution:0});
  ticks(480);
  near(world.read(b).y,.5,.03,'sphere resting height');
  near(world.read(b).x,0,.01,'sphere planar x');
  assert.ok(world.read(b).speed<.1);
});

test('sphere rolls downhill along rotated ramp', () => {
  world.add({static:true,width:10,height:.2,x:0,y:3,angle:-.25});
  const b=world.add({shape:'sphere',radius:.35,x:-3,y:4.3,restitution:0,friction:.5});
  ticks(240);
  assert.ok(world.read(b).x>-1, `ramp x=${world.read(b).x}`);
});

test('hinged lever holds its pivot and rotates under impact', () => {
  const lever=world.add({width:6,height:.25,x:0,y:3,mass:3});
  world.hinge(lever,0,3,-.8,.8);
  world.add({shape:'sphere',radius:.5,x:2,y:6,mass:6,restitution:0});
  ticks(240);
  const s=world.read(lever);
  near(s.x,0,.03,'hinge x'); near(s.y,3,.03,'hinge y');
  assert.ok(Math.abs(s.angle)>.1 && Math.abs(s.angle)<.85, `hinge angle=${s.angle}`);
  world.remove(lever);
  assert.equal(world.constraintCount,0);
});

test('rope limits distance and cleans up with either endpoint', () => {
  const a=world.add({static:true,shape:'sphere',radius:.1,x:0,y:5});
  const b=world.add({shape:'sphere',radius:.3,x:2,y:5,mass:1});
  world.connect(a,b,{length:2});
  ticks(480);
  const p=world.read(a),q=world.read(b);
  assert.ok(Math.hypot(p.x-q.x,p.y-q.y)<2.1);
  world.remove(a);
  assert.equal(world.constraintCount,0);
});

test('spring settles to a finite extension', () => {
  const a=world.add({static:true,shape:'sphere',radius:.1,x:0,y:5});
  const b=world.add({shape:'sphere',radius:.3,x:0,y:3,mass:1});
  world.connect(a,b,{length:2,spring:true}); ticks(600);
  const s=world.read(b);
  assert.ok(s.y>2.5 && s.y<3.1,`spring y=${s.y}`);
});

test('compound bucket catches a sphere', () => {
  world.add({shape:'compound',static:true,x:0,y:1,parts:[
    {width:3,height:.2,x:0,y:0},
    {width:.2,height:2,x:-1.4,y:1},
    {width:.2,height:2,x:1.4,y:1},
  ]});
  const b=world.add({shape:'sphere',radius:.3,x:.3,y:5,restitution:0});
  ticks(480); near(world.read(b).y,1.4,.05,'compound catch');
});

test('dynamic compound shape preserves visual origin', () => {
  world.setGravity(0);
  const b=world.add({shape:'compound',x:2,y:3,parts:[{width:2,height:1,x:1,y:0},{width:.2,height:2,x:0,y:1}]});
  near(world.read(b).x,2,.001,'compound origin x');
  near(world.read(b).y,3,.001,'compound origin y');
  world.setTransform(b,4,5,.25);
  near(world.read(b).x,4,.001,'transformed compound x');
  near(world.read(b).y,5,.001,'transformed compound y');
  near(world.read(b).angle,.25,.001,'transformed compound angle');
});

test('velocity, impulse, force, transform, and negative gravity', () => {
  world.setGravity(0);
  const b=world.add({shape:'sphere',radius:.3,x:0,y:0,mass:2});
  world.setVelocity(b,2,3,4);
  near(world.read(b).vx,2,.001,'set velocity');
  near(world.read(b).angular,4,.001,'set spin');
  world.impulse(b,4,0); near(world.read(b).vx,4,.001,'mass-sensitive impulse');
  world.setTransform(b,6,7,.5);
  near(world.read(b).x,6,.001,'set transform x');
  near(world.read(b).angle,.5,.001,'set transform angle');
  near(world.read(b).speed,0,.001,'set transform resets velocity');
  world.force(b,24,0); ticks(1); assert.ok(world.read(b).vx>.09);
  const balloon=world.add({shape:'sphere',radius:.3,x:0,y:0,gravityFactor:-.2});
  world.setGravity(-9.81); ticks(120); assert.ok(world.read(balloon).y>.7);
});

test('repeated constrained clear and rebuild', () => {
  for(let repeat=0;repeat<30;repeat++) {
    const anchor=world.add({static:true,width:20,height:1,x:0,y:-.5});
    for(let i=0;i<20;i++){
      const b=world.add({shape:i%2?'box':'sphere',width:.4,height:1,radius:.25,x:i*.7-7,y:3,mass:1});
      if(i%3===0)world.connect(anchor,b,{length:4});
      if(i%7===0)world.hinge(b,i*.7-7,3);
    }
    ticks(12); world.clear();
    assert.equal(world.bodyCount,0); assert.equal(world.constraintCount,0);
  }
});
world.dispose();
console.log(JSON.stringify({passed:outcomes.length,tests:outcomes},null,2));
