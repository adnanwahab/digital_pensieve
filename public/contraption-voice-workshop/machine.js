import { createPhysics } from './physics.js';
import { PART_MAP } from './catalog.js';

// The physical solver handles gravity, collisions and joints. Air, electricity,
// animal curiosity and ignition are explicit, deliberately playful game rules.
const CONTINUOUS = new Set(['motor','generator','solar-panel','fan','vacuum','flashlight','lightbulb','magnifier','conveyor','windmill','gear','mouse-motor','monkey-bike','magnet','teapot']);
const CONTACT_DEVICES = new Set(['switch','plunger','cannon','bellows','boxing-glove','scissors','flashlight','mouse-motor','monkey-bike','jack-in-box','bell']);
const METAL = new Set(['bowling','anvil','bucket','cage','gear','rocket','dynamite']);
const FLAMMABLE = new Set(['cannon','dynamite','rocket','teapot','candle']);
const BALLS = new Set(['marble','bowling','basketball','baseball','tennis','superball']);
const clone = value => JSON.parse(JSON.stringify(value));
const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const color = def => '#'+(def.color ?? 0x58b8b0).toString(16).padStart(6,'0');

function freezeDeep(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
  return value;
}

function distancePointToSegment(px, py, ax, ay, bx, by) {
  const dx=bx-ax, dy=by-ay, dd=dx*dx+dy*dy;
  const t=dd ? clamp(((px-ax)*dx+(py-ay)*dy)/dd,0,1) : 0;
  return Math.hypot(px-ax-t*dx,py-ay-t*dy);
}

export async function createMachine({onEvent} = {}) {
  const world = await createPhysics();
  const actors = new Map();
  let links = [];
  let original = freezeDeep({version:1,title:'Untitled machine',parts:[],links:[]});
  let time = 0, started = false, goalReached = false, eventCount = 0;
  let serial = 1, gravity = 9.81, destroyed = false;
  const scheduled = [];
  const queued = [];

  function emit(type, actor, text, extra = {}) {
    eventCount++;
    if (actor) actor.flash = 1;
    const event = {type,id:actor?.id,text,x:actor?.state.x ?? 0,y:actor?.state.y ?? 0,color:actor?color(actor.def):'#edbd5b',...extra};
    if (onEvent) onEvent(event);
  }

  function spawn(part, generated = false) {
    const def = PART_MAP[part.type];
    if (!def || def.shape === 'none' || actors.size >= 250) return null;
    const id = String(part.id || `part-${serial++}`);
    if (actors.has(id)) return null;
    const spec = {
      ...def, x:finite(part.x), y:finite(part.y,5), angle:finite(part.angle),
      mass:finite(part.mass,def.mass), gravityFactor:finite(part.gravityFactor,def.gravityFactor ?? 1)
    };
    const body = world.add(spec);
    const actor = {
      id, type:part.type, def, body, state:world.read(body),
      powered:part.powered ?? (part.type === 'candle' || part.type === 'magnet'),
      fired:false, hidden:false, flash:0, generated,
      _initial:clone(part), _lastTrigger:-99, _announced:false, _prev:null,
      _originalAngle:finite(part.angle), _lastBounce:new Map(), _burnUntil:0
    };
    actor._prev = {...actor.state};
    actors.set(id,actor);
    if (part.type === 'seesaw') actor.hinge = world.hinge(body,actor.state.x,actor.state.y,-.95,.95);
    return actor;
  }

  function sync() {
    for (const a of actors.values()) {
      if (a.hidden || !a.body) continue;
      const state = world.read(a.body);
      if (state) Object.assign(a.state,state);
    }
  }

  function dynamicActors() {
    return [...actors.values()].filter(a=>!a.hidden && a.body?.dynamic);
  }

  function hide(actor) {
    if (!actor || actor.hidden) return;
    // Mark every link involving this part before removing its body; the wrapper
    // removes attached physical constraints before destroying their endpoints.
    for (const link of links) {
      if (link.a===actor.id || link.b===actor.id) {
        if (link.constraint) world.removeConstraint(link.constraint);
        link.constraint = null;
        link.cut = true;
      }
    }
    world.remove(actor.body);
    actor.body = null;
    actor.hidden = true;
  }

  function propagate(actor) {
    for (const link of links) {
      if (!link.cut && link.type === 'belt' && link.a === actor.id) {
        scheduled.push({at:time+.14,id:link.b,source:actor.id});
      }
    }
  }

  function win(actor, text = 'The bell rang. Your machine worked!') {
    if (goalReached) return;
    goalReached = true;
    emit('goal',actor,text);
  }

  function fireCannon(actor) {
    if (actor.hidden || time-actor._lastTrigger < 1.1 || world.bodyCount >= 250) return;
    actor._lastTrigger = time;
    actor.fired = true;
    actor.powered = true;
    const angle = actor.state.angle + .13;
    const ca = Math.cos(actor.state.angle), sa = Math.sin(actor.state.angle);
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const x = actor.state.x + .93*ca - .31*sa + .5*dx;
    const y = actor.state.y + .93*sa + .31*ca + .5*dy;
    queued.push(()=> {
      const ball = spawn({id:`shot-${serial++}`,type:'marble',x,y,angle:0,mass:2.2},true);
      if (ball) {
        world.setVelocity(ball.body,dx*18,dy*18);
        Object.assign(ball.state,world.read(ball.body));
        ball._prev = {...ball.state};
      }
    });
    emit('fire',actor,'The cannon launched a ball.');
    propagate(actor);
  }

  function launchNearby(actor, strength, upward = false) {
    const angle = actor.state.angle + (upward ? Math.PI/2 : 0);
    const dx=Math.cos(angle),dy=Math.sin(angle);
    for (const b of dynamicActors()) {
      if (b===actor) continue;
      const rx=b.state.x-actor.state.x,ry=b.state.y-actor.state.y;
      const forward=rx*dx+ry*dy, side=Math.abs(rx*dy-ry*dx);
      if (forward > -.5 && forward<4 && side<1.8) {
        const mass=b.def.mass || 1;
        world.impulse(b.body,dx*strength*mass,dy*strength*mass);
      }
    }
  }

  function explode(actor) {
    if (actor.fired || actor.hidden) return;
    actor.fired = true;
    for (const b of actors.values()) {
      if (b===actor || b.hidden) continue;
      const dx=b.state.x-actor.state.x,dy=b.state.y-actor.state.y;
      const d=Math.hypot(dx,dy);
      if (d>5) continue;
      if (b.body?.dynamic && d>.01) {
        const magnitude=(1-d/5)*14*(b.def.mass || 1);
        world.impulse(b.body,dx/d*magnitude,(dy/d+.3)*magnitude);
      }
      if (b.type==='wall' && d<3) queued.push(()=>hide(b));
      if (b.type==='dynamite' && !b.fired && d<3) scheduled.push({at:time+.16,id:b.id,source:actor.id});
    }
    emit('explosion',actor,'A cartoon burst pushed nearby parts.');
    propagate(actor);
    queued.push(()=>hide(actor));
  }

  function cutNearby(actor) {
    let count=0;
    for (const link of links) {
      if (link.cut || link.type!=='rope') continue;
      const a=actors.get(link.a),b=actors.get(link.b);
      if (!a || !b || a.hidden || b.hidden) continue;
      if (distancePointToSegment(actor.state.x,actor.state.y,a.state.x,a.state.y,b.state.x,b.state.y)<1.6) {
        if (link.constraint) world.removeConstraint(link.constraint);
        link.constraint=null;
        link.cut=true;
        count++;
      }
    }
    emit('cut',actor,count?`Snipped ${count} rope${count===1?'':'s'}.`:'The scissors snapped shut.');
  }

  function trigger(actor, reason = 'signal', manual = false) {
    if (!actor || actor.hidden) return;
    if (actor.type==='cannon') { fireCannon(actor); return; }
    if (actor.type==='dynamite') { explode(actor); return; }
    if (actor.type==='bell') {
      if (actor.fired && !manual) return;
      actor.fired=true; actor.powered=true;
      emit('activate',actor,'Ding!');
      win(actor);
      propagate(actor);
      return;
    }
    if (actor.type==='rocket') {
      if (actor.fired) return;
      actor.fired=true; actor.powered=true; actor._burnUntil=time+4.5;
      emit('fire',actor,'The rocket ignited.'); propagate(actor); return;
    }
    if (actor.type==='scissors') {
      if (!manual && actor.fired) return;
      actor.fired=true; actor.powered=true; cutNearby(actor); propagate(actor); return;
    }
    if (actor.type==='bellows' || actor.type==='boxing-glove' || actor.type==='jack-in-box') {
      if (time-actor._lastTrigger<.65) return;
      actor._lastTrigger=time;
      actor.powered=true; actor.fired=true;
      launchNearby(actor,actor.type==='boxing-glove'?12:9,actor.type==='jack-in-box');
      emit('activate',actor,`${actor.def.name} ${actor.type==='jack-in-box'?'sprang open':'gave a push'}.`);
      propagate(actor); return;
    }
    if (CONTINUOUS.has(actor.type) || actor.type==='switch' || actor.type==='plunger' || actor.type==='candle') {
      if (actor.powered && !manual) return;
      if (manual && actor.powered && CONTINUOUS.has(actor.type)) {
        actor.powered=false;
        emit('activate',actor,`${actor.def.name} switched off.`);
        return;
      }
      actor.powered=true; actor.fired=true;
      emit('activate',actor,`${actor.def.name} switched on.`);
      propagate(actor); return;
    }
    if (actor.body?.dynamic && manual) {
      world.impulse(actor.body,(actor.def.mass || 1)*2.5,(actor.def.mass || 1)*1.5);
      emit('activate',actor,`Gave ${actor.def.name.toLowerCase()} a nudge.`);
    }
  }

  function extents(actor) {
    const d=actor.def,s=actor.state;
    if (d.shape==='sphere') return {x:d.radius,y:d.radius};
    const c=Math.abs(Math.cos(s.angle)),n=Math.abs(Math.sin(s.angle));
    return {x:(d.width*c+d.height*n)/2,y:(d.width*n+d.height*c)/2};
  }

  function overlaps(a,b,margin=.12) {
    const as=a.def.shape==='sphere',bs=b.def.shape==='sphere';
    if (as && bs) return Math.hypot(a.state.x-b.state.x,a.state.y-b.state.y)<=a.def.radius+b.def.radius+margin;
    if (as || bs) {
      const sphere=as?a:b,box=as?b:a;
      const dx=sphere.state.x-box.state.x,dy=sphere.state.y-box.state.y;
      const c=Math.cos(box.state.angle),s=Math.sin(box.state.angle);
      const x=Math.abs(dx*c+dy*s)-box.def.width/2;
      const y=Math.abs(-dx*s+dy*c)-box.def.height/2;
      return Math.hypot(Math.max(0,x),Math.max(0,y))<=sphere.def.radius+margin;
    }
    // Oriented rectangle separation avoids a tipping domino triggering a
    // distant device merely because its axis-aligned bounds expanded.
    const dx=b.state.x-a.state.x,dy=b.state.y-a.state.y;
    const ac=Math.cos(a.state.angle),asine=Math.sin(a.state.angle);
    const bc=Math.cos(b.state.angle),bsine=Math.sin(b.state.angle);
    for (const [nx,ny] of [[ac,asine],[-asine,ac],[bc,bsine],[-bsine,bc]]) {
      const ar=a.def.width/2*Math.abs(nx*ac+ny*asine)+a.def.height/2*Math.abs(-nx*asine+ny*ac);
      const br=b.def.width/2*Math.abs(nx*bc+ny*bsine)+b.def.height/2*Math.abs(-nx*bsine+ny*bc);
      if (Math.abs(dx*nx+dy*ny)>ar+br+margin) return false;
    }
    return true;
  }

  function incoming(b, minimum=.3) {
    return Math.max(b.state.speed,b._prev?.speed || 0)>minimum;
  }

  function applyForces(dt) {
    const dynamic=dynamicActors();
    for (const source of actors.values()) {
      if (source.hidden) continue;
      const s=source.state;
      if (source.powered && ['fan','vacuum','conveyor','magnet','teapot'].includes(source.type)) {
        const angle=s.angle+(source.type==='teapot'?Math.PI/2:0);
        const dx=Math.cos(angle),dy=Math.sin(angle);
        for (const b of dynamic) {
          if (b===source) continue;
          const rx=b.state.x-s.x,ry=b.state.y-s.y,d=Math.hypot(rx,ry);
          const forward=rx*dx+ry*dy,side=rx*(-dy)+ry*dx;
          const mass=b.def.mass || 1;
          if (source.type==='magnet') {
            if (METAL.has(b.type) && d>.35 && d<5.5) {
              const pull=mass*15*(1-d/5.5);
              world.force(b.body,-rx/d*pull,-ry/d*pull);
            }
          } else if (source.type==='conveyor') {
            // A tangential force along the belt carries cargo resting on its top.
            const r=b.def.radius || Math.min(b.def.width,b.def.height)/2;
            if (Math.abs(forward)<source.def.width/2+r && side>.12 && side<source.def.height/2+r+.25) {
              const v=b.state.vx*dx+b.state.vy*dy;
              const f=mass*clamp((3.2-v)*18,-35,35);
              world.force(b.body,dx*f,dy*f);
            }
          } else if (source.type==='vacuum') {
            if (forward>.4 && forward<7 && Math.abs(side)<1.4+forward*.22) {
              const f=mass*12*(1-forward/8);
              world.force(b.body,-rx/Math.max(d,.1)*f,-ry/Math.max(d,.1)*f);
            }
          } else {
            const range=source.type==='teapot'?5:9;
            if (forward>.7 && forward<range && Math.abs(side)<.85+forward*.17) {
              const strength=clamp(finite(source._initial.strength,1),.05,5);
              const f=mass*(source.type==='teapot'?12:5.8)*strength*(1-forward/(range+1));
              world.force(b.body,dx*f,dy*f);
            }
          }
        }
        // Air can drive a windmill even though its axle is fixed to the board.
        if (source.type==='fan') {
          for (const b of actors.values()) {
            if (b.type!=='windmill' || b.hidden || b.powered) continue;
            const rx=b.state.x-s.x,ry=b.state.y-s.y;
            const forward=rx*dx+ry*dy,side=Math.abs(rx*dy-ry*dx);
            if (forward>.4 && forward<9 && side<1+forward*.17) trigger(b,'wind');
          }
        }
      }
      if (source.type==='rocket' && source.powered && source.body) {
        if (time<source._burnUntil) {
          const a=s.angle+Math.PI/2,thrust=(source.def.mass || .5)*(gravity+15);
          world.force(source.body,Math.cos(a)*thrust,Math.sin(a)*thrust);
        } else source.powered=false;
      }
      if ((source.type==='mouse' || source.type==='cat') && source.body) {
        const wanted=source.type==='mouse'?['cheese']:['mouse','fishbowl'];
        let target=null,best=Infinity;
        for (const b of actors.values()) {
          if (!b.hidden && wanted.includes(b.type)) {
            const distance=Math.hypot(b.state.x-s.x,b.state.y-s.y);
            if (distance<best && distance<15) {best=distance;target=b;}
          }
        }
        if (target) {
          const delta=target.state.x-s.x;
          const desired=Math.abs(delta)<.7?0:Math.sign(delta)*(source.type==='cat'?2.9:2.2);
          world.force(source.body,(desired-s.vx)*(source.def.mass || 1)*14,0);
          // Cartoon characters try to remain upright while still colliding and falling.
          world.setVelocity(source.body,s.vx,s.vy,clamp(-s.angle*8,-5,5));
          source.powered=Math.abs(desired)>.1;
        }
      }
    }
  }

  function checkLightAndHeat(dt) {
    for (const source of actors.values()) {
      if (source.hidden || !source.powered) continue;
      if (['flashlight','lightbulb'].includes(source.type)) {
        const dx=Math.cos(source.state.angle),dy=Math.sin(source.state.angle);
        for (const b of actors.values()) {
          if (b.hidden || b.powered || !['solar-panel','magnifier'].includes(b.type)) continue;
          const rx=b.state.x-source.state.x,ry=b.state.y-source.state.y,d=Math.hypot(rx,ry);
          const forward=rx*dx+ry*dy,side=Math.abs(rx*dy-ry*dx);
          if (source.type==='lightbulb' ? d<5.5 : forward>.4 && forward<10 && side<.6+forward*.15) trigger(b,'light');
        }
      }
      if (source.type==='candle' || source.type==='magnifier') {
        const heatX=source.state.x,heatY=source.state.y+(source.type==='candle'?.65:0);
        for (const b of actors.values()) {
          if (b===source || b.hidden || !FLAMMABLE.has(b.type) || b.fired) continue;
          const d=Math.hypot(b.state.x-heatX,b.state.y-heatY);
          if (d<(source.type==='magnifier'?2.7:1.5)) {
            b._heat=(b._heat || 0)+dt;
            if (b._heat>.24) trigger(b,'heat');
          }
        }
      }
    }
  }

  function checkInteractions() {
    const dynamic=dynamicActors();
    for (const a of actors.values()) {
      if (a.hidden) continue;
      if (CONTACT_DEVICES.has(a.type) && !a.fired) {
        for (const b of dynamic) {
          if (b===a || b.hidden || !incoming(b,.35)) continue;
          if (overlaps(a,b,a.type==='bell'?.04:.1)) {trigger(a,'impact');break;}
        }
      }
      if (a.type==='goal' && !a.fired) {
        for (const b of dynamic) {
          if (b===a || !BALLS.has(b.type)) continue;
          if (Math.abs(b.state.x-a.state.x)<.76 && b.state.y>a.state.y-.65 && b.state.y<a.state.y+.55) {
            a.fired=true;a.powered=true;
            win(a,'A ball landed in the basket. Machine complete!');
            break;
          }
        }
      }
      if (a.type==='trampoline' || a.type==='bumper') {
        for (const b of dynamic) {
          if (b===a || !overlaps(a,b,.16) || time-(a._lastBounce.get(b.id) ?? -99)<.3) continue;
          const mass=b.def.mass || 1;
          if (a.type==='trampoline') {
            const upx=-Math.sin(a.state.angle),upy=Math.cos(a.state.angle);
            const rx=b.state.x-a.state.x,ry=b.state.y-a.state.y;
            const before=(b._prev?.vx || b.state.vx)*upx+(b._prev?.vy || b.state.vy)*upy;
            if (rx*upx+ry*upy<0 || before>-.15) continue;
            const current=b.state.vx*upx+b.state.vy*upy;
            const impulse=Math.max(0,9-current)*mass;
            world.impulse(b.body,upx*impulse,upy*impulse);
          } else {
            const rx=b.state.x-a.state.x,ry=b.state.y-a.state.y,d=Math.max(.1,Math.hypot(rx,ry));
            const current=(b.state.vx*rx+b.state.vy*ry)/d;
            world.impulse(b.body,rx/d*Math.max(1,8-current)*mass,ry/d*Math.max(1,8-current)*mass);
          }
          a._lastBounce.set(b.id,time);a.flash=1;
          emit('activate',a,`${a.def.name} bounced ${b.def.name.toLowerCase()}.`);
        }
      }
      if (a.type==='balloon') {
        for (const b of actors.values()) {
          if (b.hidden || !['tack','scissors','candle'].includes(b.type)) continue;
          if (overlaps(a,b,.03)) {
            emit('pop',a,'Pop! The balloon released its ropes.');
            queued.push(()=>hide(a));break;
          }
        }
      }
      if (a.type==='fishbowl' && !a.fired) {
        for (const b of dynamic) {
          if (b!==a && incoming(b,4) && overlaps(a,b,.1)) {
            a.fired=true;emit('pop',a,'The cartoon fishbowl cracked.');queued.push(()=>hide(a));break;
          }
        }
      }
      // A rope transmits a tug to pedal-powered devices without pretending to be
      // a geared pulley: actual rope length remains enforced by Jolt.
      if (['monkey-bike','mouse-motor'].includes(a.type) && !a.powered) {
        for (const link of links) {
          if (link.cut || link.type!=='rope' || (link.a!==a.id && link.b!==a.id)) continue;
          const b=actors.get(link.a===a.id?link.b:link.a);
          if (b && !b.hidden && incoming(b,.8)) trigger(a,'tug');
        }
      }
      if (a.type==='domino' && !a._announced && Math.abs(a.state.angle-a._originalAngle)>.24) {
        a._announced=true;
        emit('activate',a,'A domino tipped.');
      }
      if (BALLS.has(a.type) && !a.generated && !a._announced && incoming(a,.6)) {
        a._announced=true;
        emit('activate',a,`${a.def.name} is on the move.`);
      }
    }
  }

  function processQueue() {
    // Mutation happens between simulation steps, never inside a contact callback.
    let guard=0;
    while (queued.length && guard++<500) queued.shift()();
  }

  function load(layout = {}) {
    if (destroyed) throw new Error('This machine was disposed.');
    const clean=clone(layout);
    clean.version=1;
    clean.title=String(clean.title || 'Untitled machine');
    clean.parts=Array.isArray(clean.parts)?clean.parts.slice(0,245):[];
    clean.links=Array.isArray(clean.links)?clean.links.slice(0,500):[];
    original=freezeDeep(clean);
    world.clear();actors.clear();links=[];scheduled.length=0;queued.length=0;
    time=0;started=false;goalReached=false;eventCount=0;serial=1;
    world.setGravity(-gravity);
    // Board boundaries are invisible scenery collision, never editable parts.
    world.add({static:true,width:40,height:1,x:0,y:-.5,friction:.8});
    world.add({static:true,width:.4,height:42,x:-20,y:10});
    world.add({static:true,width:.4,height:42,x:20,y:10});
    for (const part of clean.parts) spawn(part);
    for (const raw of clean.links) {
      const a=actors.get(String(raw.a)),b=actors.get(String(raw.b));
      if (!a || !b || a===b) continue;
      const link={id:String(raw.id || `link-${serial++}`),type:raw.type==='belt'?'belt':'rope',a:a.id,b:b.id,cut:false,constraint:null};
      if (link.type==='rope') {
        const length=Math.max(.1,finite(raw.length,Math.hypot(b.state.x-a.state.x,b.state.y-a.state.y)));
        link.length=length;
        link.constraint=world.connect(a.body,b.body,{length,spring:!!raw.spring});
      }
      links.push(link);
    }
    return actors;
  }

  function start() {
    if (destroyed || started) return;
    started=true;
    for (const actor of actors.values()) {
      const p=actor._initial;
      if (actor.body?.dynamic && (p.vx || p.vy || p.angular)) {
        world.setVelocity(actor.body,finite(p.vx),finite(p.vy),finite(p.angular));
      }
      if (actor.powered) {
        if (actor.type==='cannon') {
          actor.powered=false;fireCannon(actor);
        } else if (actor.type==='rocket') {
          actor.powered=false;trigger(actor,'start');
        } else {
          if (CONTINUOUS.has(actor.type)) emit('activate',actor,`${actor.def.name} is running.`);
          propagate(actor);
        }
      }
    }
    processQueue();sync();
  }

  function step(dt) {
    if (destroyed || !started || !Number.isFinite(dt) || dt<=0) return;
    const fixed=clamp(dt,1/1000,1/30);
    time+=fixed;
    for (const a of actors.values()) {
      a.flash=Math.max(0,a.flash-fixed*1.8);
      if (!a.hidden) a._prev={...a.state};
    }
    for (let i=scheduled.length-1;i>=0;i--) {
      const item=scheduled[i];
      if (item.at<=time) {
        scheduled.splice(i,1);
        trigger(actors.get(item.id),'belt');
      }
    }
    processQueue();
    applyForces(fixed);
    world.step(fixed);
    sync();
    if (time>.12) {
      checkInteractions();
      checkLightAndHeat(fixed);
    }
    for (const a of actors.values()) {
      if (!a.hidden && a.body?.dynamic && (a.state.y>31 || a.state.y < -4 || Math.abs(a.state.x)>22)) queued.push(()=>hide(a));
    }
    processQueue();
    sync();
  }

  function activate(id) {
    const actor=actors.get(String(id));
    if (actor && CONTINUOUS.has(actor.type) && actor.powered) setPower(actor.id,false);
    else trigger(actor,'manual',true);
    processQueue();sync();
  }

  function setPower(id,value) {
    const source=actors.get(String(id));
    if (!source || source.hidden) return;
    if (value) {
      if (!source.powered) trigger(source,'power');
    } else {
      // Activation links are directed. Turning off a source disarms its outgoing
      // chain and cancels signals already in transit; irreversible fired devices
      // are not reconstructed or unfired by a power switch.
      const pending=[source.id],visited=new Set();
      while (pending.length) {
        const next=pending.pop();
        if (visited.has(next)) continue;
        visited.add(next);
        const a=actors.get(next);
        if (a && !a.hidden) {
          const wasPowered=a.powered;
          a.powered=false;
          if (a.type==='switch' || a.type==='plunger' || a.type==='candle') a.fired=false;
          if (wasPowered) emit('activate',a,`${a.def.name} switched off.`);
        }
        for (const link of links) if (!link.cut && link.type==='belt' && link.a===next) pending.push(link.b);
      }
      for (let i=scheduled.length-1;i>=0;i--) {
        if (visited.has(scheduled[i].source) || visited.has(scheduled[i].id)) scheduled.splice(i,1);
      }
    }
    processQueue();sync();
  }

  function setGravity(value) {
    gravity=clamp(Math.abs(finite(value,9.81)),0,30);
    world.setGravity(-gravity);
  }

  function dispose() {
    if (destroyed) return;
    world.dispose();actors.clear();links=[];scheduled.length=0;queued.length=0;destroyed=true;
  }

  return {
    actors, load, step, activate, setPower, start, setGravity, dispose, world,
    get links(){return links;}, get time(){return time;}, get layout(){return original;},
    get goalReached(){return goalReached;}, get events(){return eventCount;}
  };
}
