import * as THREE from './vendor/three.module.js';

// All art in this catalog is original geometry. World X/Y is the workshop board.
export const CATEGORIES = ['All parts', 'Balls & cargo', 'Build & connect', 'Motion', 'Power & light', 'Sparks & surprises', 'Little helpers'];
const category = {ball:'Balls & cargo',build:'Build & connect',motion:'Motion',power:'Power & light',spark:'Sparks & surprises',helper:'Little helpers'};
const palette = {coral:0xf27560, orange:0xef9b49, teal:0x58b8b0, yellow:0xf0c767, steel:0xb6c4cc, navy:0x243e4b, cream:0xf3ead6, wood:0xb77a4e, brown:0x76533f, dark:0x172d38, green:0x9aba75, pink:0xe8a4b4};
function part(id,name,cat,description,w,h,extra={}) {
  return {id,name,category:category[cat],description,width:w,height:h,shape:'box',static:true,mass:1,restitution:.25,friction:.55,color:palette.teal,aliases:[name.toLowerCase(),id.replaceAll('-',' ')],...extra};
}
const sidewall = (width,height,x,y) => ({shape:'box',width,height,depth:.75,x,y});
export const PARTS = [
  part('marble','Marble','ball','A small glass ball that rolls, falls and starts chain reactions.',.76,.76,{shape:'sphere',radius:.38,static:false,mass:.5,restitution:.42,friction:.2,color:palette.teal,aliases:['marble','glass ball','ball']}),
  part('bowling','Bowling ball','ball','A heavy, low-bounce ball for knocking, tipping and pulling.',1.02,1.02,{shape:'sphere',radius:.51,static:false,mass:6,restitution:.08,friction:.3,color:0x5a7a8b,aliases:['bowling ball','bowling','heavy ball']}),
  part('basketball','Basketball','ball','A springy orange ball with a satisfying bounce.',.96,.96,{shape:'sphere',radius:.48,static:false,mass:.7,restitution:.84,friction:.55,color:palette.orange}),
  part('baseball','Baseball','ball','A light, compact ball with a modest bounce.',.68,.68,{shape:'sphere',radius:.34,static:false,mass:.4,restitution:.3,friction:.4,color:palette.cream}),
  part('tennis','Tennis ball','ball','A lightweight, lively ball for ramps and springboards.',.72,.72,{shape:'sphere',radius:.36,static:false,mass:.2,restitution:.9,friction:.45,color:palette.green,aliases:['tennis ball','tennis']}),
  part('superball','Super ball','ball','An extra-bouncy rubber ball for energetic ricochets.',.8,.8,{shape:'sphere',radius:.4,static:false,mass:.4,restitution:.98,friction:.25,color:palette.pink,aliases:['super ball','superball','bouncy ball','rubber ball']}),
  part('balloon','Balloon','ball','A buoyant balloon that rises and pops on sharp parts.',1.02,1.38,{shape:'sphere',radius:.51,static:false,mass:.12,restitution:.45,friction:.2,gravityFactor:-.38,color:palette.coral}),
  part('bucket','Bucket','ball','Catch falling balls or hang this open bucket from a rope.',1.7,1.55,{shape:'compound',static:false,mass:1.5,color:palette.teal,parts:[sidewall(1.6,.18,0,-.68),sidewall(.16,1.45,-.73,0),sidewall(.16,1.45,.73,0)],aliases:['bucket','pail']}),
  part('crate','Wooden crate','ball','A movable wooden box for stacks, weights and obstacles.',1.2,1.2,{static:false,mass:2,restitution:.08,color:palette.wood,aliases:['crate','box','wooden crate']}),
  part('domino','Domino','ball','Stand a row close together and tip the first one.',.3,1.65,{static:false,mass:.65,restitution:.03,friction:.65,color:palette.coral,aliases:['domino','dominoes','dominos']}),
  part('anvil','Anvil','ball','A hefty metal weight for serious mechanical persuasion.',1.6,.9,{static:false,mass:10,restitution:.02,friction:.7,color:palette.steel}),
  part('plank','Wooden plank','build','A fixed straight shelf for supporting and guiding parts.',4,.32,{color:palette.wood,aliases:['plank','wood','wooden plank','platform','shelf']}),
  part('ramp','Ramp','build','Rotate this fixed slope to send a rolling ball downhill.',4.8,.28,{friction:.32,color:palette.orange,aliases:['ramp','slope','incline']}),
  part('wall','Brick wall','build','A sturdy fixed barrier; explosions can break it away.',1,2.4,{color:palette.coral,aliases:['wall','brick wall','brick']}),
  part('pipe','Straight pipe','build','An open-ended channel that guides balls between its rails.',3.6,1.3,{shape:'compound',color:palette.steel,parts:[sidewall(3.6,.16,0,-.57),sidewall(3.6,.16,0,.57)],aliases:['pipe','straight pipe','tube']}),
  part('elbow','Pipe elbow','build','A corner channel for routing a small ball around a bend.',1.9,1.9,{shape:'compound',color:palette.steel,parts:[sidewall(1.9,.16,0,-.87),sidewall(.16,1.9,.87,0),sidewall(.7,.16,-.6,.18),sidewall(.16,.7,-.18,.6)],aliases:['elbow','pipe elbow','curved pipe','corner pipe']}),
  part('ground','Ground block','build','A wide, grippy foundation for your machine.',4.2,.65,{friction:.9,color:palette.green,aliases:['ground','ground block','floor','earth']}),
  part('hook','Anchor hook','build','A fixed anchor point for hanging parts with rope.',.55,.65,{shape:'sphere',radius:.16,color:palette.steel,aliases:['hook','anchor','anchor hook','eye hook']}),
  part('pulley','Pulley','build','A fixed anchor wheel for attaching one or more rope tethers.',.8,.8,{shape:'sphere',radius:.38,color:palette.yellow,aliases:['pulley','pulley wheel']}),
  part('rope','Rope','build','Connect two parts with a physical rope; click each endpoint.',1.8,.5,{shape:'none',color:palette.wood,aliases:['rope','string','cable']}),
  part('seesaw','Seesaw','motion','A hinged board transfers weight from one end to the other.',4.4,.28,{static:false,mass:2,restitution:.18,friction:.55,color:palette.teal,aliases:['seesaw','see saw','teeter totter','lever']}),
  part('trampoline','Trampoline','motion','A springy platform gives falling objects an upward kick.',2.4,.3,{restitution:1,friction:.1,color:palette.teal,aliases:['trampoline','springboard','spring board']}),
  part('bumper','Pinball bumper','motion','A circular bumper kicks touching balls away.',1.1,1.1,{shape:'sphere',radius:.55,restitution:.9,color:palette.yellow,aliases:['bumper','pinball bumper']}),
  part('bellows','Bellows','motion','A bump squeezes out a gust of air to push nearby objects.',1.65,.72,{color:palette.coral,aliases:['bellows','air pump','pump']}),
  part('boxing-glove','Boxing glove','motion','Bump the rear button to punch objects in front.',1.8,.85,{color:palette.coral,aliases:['boxing glove','glove','puncher']}),
  part('scissors','Scissors','motion','A bump snips nearby ropes; the tips pop balloons.',1.5,.6,{color:palette.steel,aliases:['scissors','snips','shears']}),
  part('belt','Drive belt','motion','Send activation from the first connected machine to the second.',1.8,.65,{shape:'none',color:palette.navy,aliases:['belt','drive belt','fan belt']}),
  part('gear','Gear','motion','Pass activation between linked machines; its wheel shows motion.',1.4,1.4,{shape:'sphere',radius:.65,color:palette.yellow,aliases:['gear','cog','cogwheel']}),
  part('conveyor','Conveyor belt','motion','Moves cargo sideways when a connected motor runs.',3.6,.55,{friction:.8,color:palette.teal,aliases:['conveyor','conveyor belt','moving belt']}),
  part('windmill','Windmill','motion','A gust spins the blades and provides mechanical power.',1.65,1.65,{shape:'sphere',radius:.32,color:palette.yellow,aliases:['windmill','pinwheel']}),
  part('jack-in-box','Jack-in-the-box','motion','Mechanical power winds the spring and launches its lid.',1.25,1.1,{color:palette.coral,aliases:['jack in the box','jack in box','jack','spring box']}),
  part('switch','Power switch','power','A falling object presses the switch and turns on connected devices.',1.3,.5,{color:palette.yellow,aliases:['switch','power switch','button','outlet']}),
  part('motor','Electric motor','power','Produces rotation for a connected belt or conveyor.',1.3,1.1,{color:palette.teal,aliases:['motor','electric motor','engine']}),
  part('generator','Generator','power','Turns incoming mechanical rotation into electrical power.',1.45,1.15,{color:palette.orange,aliases:['generator','dynamo']}),
  part('solar-panel','Solar panel','power','Light on this panel supplies power to connected devices.',1.65,1.25,{color:palette.navy,aliases:['solar panel','solar','light sensor']}),
  part('fan','Electric fan','power','Powered blades blow a visible stream of air to the right.',1.65,1.8,{color:palette.teal,aliases:['fan','electric fan','blower']}),
  part('vacuum','Vacuum cleaner','power','Draws nearby loose objects toward its nozzle when powered.',1.65,1.45,{color:palette.coral,aliases:['vacuum','vacuum cleaner','hoover']}),
  part('flashlight','Flashlight','power','A bump switches on a directional beam of light.',1.6,.6,{color:palette.yellow,aliases:['flashlight','torch']}),
  part('lightbulb','Light bulb','power','A powered light can activate a nearby solar panel.',.85,1.2,{color:palette.yellow,aliases:['light bulb','lightbulb','bulb','lamp','light']}),
  part('magnifier','Magnifying glass','power','Focus a nearby light source to ignite a fuse.',1.15,1.4,{shape:'sphere',radius:.46,color:palette.steel,aliases:['magnifier','magnifying glass','lens']}),
  part('candle','Candle','spark','A small movable flame can ignite nearby fuses.',.48,1.25,{static:false,mass:.35,color:palette.cream,aliases:['candle','wax candle']}),
  part('cannon','Cannon','spark','An ignited fuse launches a heavy ball from the barrel.',1.9,1.15,{color:palette.navy,aliases:['cannon','launcher']}),
  part('dynamite','Dynamite','spark','Ignition creates a cartoon burst that pushes nearby parts.',.75,1.15,{static:false,mass:.8,color:palette.coral,aliases:['dynamite','tnt','explosive']}),
  part('plunger','Dynamite plunger','spark','A bump triggers connected dynamite and other devices.',1.2,1.1,{color:palette.coral,aliases:['plunger','detonator','dynamite plunger']}),
  part('rocket','Rocket','spark','Ignition adds upward thrust and a shower of sparks.',.75,1.7,{static:false,mass:.5,color:palette.coral,aliases:['rocket','firework','fireworks']}),
  part('teapot','Teapot','spark','Heat makes this little pot send a pushing jet of steam.',1.4,1.05,{static:false,mass:.65,color:palette.teal,aliases:['teapot','kettle','tea pot']}),
  part('tack','Thumb tack','spark','A sharp fixed point pops a touching balloon.',.55,.75,{color:palette.yellow,aliases:['tack','thumb tack','pin','needle']}),
  part('mouse','Mouse','helper','A curious little mouse moves toward nearby cheese.',1.15,.65,{static:false,mass:.35,restitution:.05,color:palette.steel,aliases:['mouse','rat']}),
  part('cat','Cat','helper','A curious cat follows mice and fishbowls.',1.4,1.05,{static:false,mass:.8,restitution:.05,color:palette.orange,aliases:['cat','kitten']}),
  part('cheese','Cheese','helper','A tempting target that attracts the mouse.',.85,.7,{color:palette.yellow,aliases:['cheese','cheese wedge']}),
  part('fishbowl','Fishbowl','helper','An attractive target for the cat; a hard hit breaks the bowl.',1.3,1.25,{shape:'sphere',radius:.6,color:palette.teal,aliases:['fishbowl','fish bowl','fish tank','fish']}),
  part('mouse-motor','Mouse motor','helper','A bump makes the mouse run and spin its drive wheel.',1.65,1.5,{color:palette.teal,aliases:['mouse motor','hamster wheel','mouse wheel']}),
  part('monkey-bike','Monkey bike','helper','A tug starts the pedals and supplies mechanical rotation.',1.85,1.45,{color:palette.orange,aliases:['monkey bike','monkey','bicycle','bike']}),
  part('bell','Victory bell','helper','Ring the bell by landing a moving object on it.',1.1,1.15,{color:palette.yellow,aliases:['bell','victory bell']}),
  part('goal','Goal basket','helper','Land a ball inside the basket to complete the machine.',2.0,1.5,{shape:'compound',color:palette.teal,parts:[sidewall(1.9,.16,0,-.67),sidewall(.14,1.35,-.88,0),sidewall(.14,1.35,.88,0)],aliases:['goal','goal basket','basket','finish','target']}),
  part('cage','Cage','helper','A movable open-bottom cage that can be lifted with a rope.',1.55,1.6,{shape:'compound',static:false,mass:1.1,color:palette.steel,parts:[sidewall(1.55,.14,0,.72),sidewall(.14,1.5,-.7,0),sidewall(.14,1.5,.7,0)],aliases:['cage','bird cage','birdcage']}),
  part('magnet','Magnet','helper','Pulls nearby metal balls and weights toward its poles.',1.4,1.35,{color:palette.coral,aliases:['magnet','horseshoe magnet']})
];
export const PART_MAP = Object.fromEntries(PARTS.map(p => [p.id,p]));

function material(color,metalness=.12,roughness=.42,extra={}) { return new THREE.MeshStandardMaterial({color,metalness,roughness,...extra}); }
function add(parent,geometry,mat,x=0,y=0,z=0,rz=0) { const m=new THREE.Mesh(geometry,mat);m.position.set(x,y,z);m.rotation.z=rz;m.castShadow=true;m.receiveShadow=true;parent.add(m);return m; }
function box(g,w,h,d,m,x=0,y=0,z=0,r=0) {return add(g,new THREE.BoxGeometry(w,h,d),m,x,y,z,r);}
function ball(g,r,m,x=0,y=0,z=0,sx=1,sy=1,sz=1) {const a=add(g,new THREE.SphereGeometry(r,24,16),m,x,y,z);a.scale.set(sx,sy,sz);return a;}
function disc(g,r,d,m,x=0,y=0,z=0) {const a=add(g,new THREE.CylinderGeometry(r,r,d,32),m,x,y,z);a.rotation.x=Math.PI/2;return a;}
function ring(g,r,t,m,x=0,y=0,z=0,arc=Math.PI*2) {return add(g,new THREE.TorusGeometry(r,t,8,40,arc),m,x,y,z);}
function cone(g,r,h,m,x=0,y=0,z=0,rZ=0) {return add(g,new THREE.ConeGeometry(r,h,24),m,x,y,z,rZ);}
function line(g,points,m,radius=.025) {const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));return add(g,new THREE.TubeGeometry(path,Math.max(12,points.length*5),radius,6,false),m);}
function bolt(g,x,y,z=.38,r=.06) {return disc(g,r,.035,material(palette.steel,.7,.23),x,y,z);}
function eye(g,x,y,z=.36,scale=1) {ball(g,.055*scale,material(palette.dark),x,y,z);ball(g,.015*scale,material(0xffffff),x-.012*scale,y+.015*scale,z+.047*scale);}
function wheel(g,r,x,y,z,m) {disc(g,r,.16,m,x,y,z);disc(g,r*.56,.18,material(palette.cream),x,y,z+.02);bolt(g,x,y,z+.13,r*.16);}
function gear(g,r,m,x=0,y=0,z=0) {const spin=new THREE.Group();spin.position.set(x,y,z);g.add(spin);disc(spin,r*.8,.24,m);for(let i=0;i<12;i++){const a=i*Math.PI/6;box(spin,.25,r*.28,.24,m,Math.sin(a)*r*.86,Math.cos(a)*r*.86,0,-a);}disc(spin,r*.3,.28,material(palette.navy),0,0,.04);bolt(spin,0,0,.22,r*.12);return spin;}
function mouse(g,x=0,y=0,z=0,size=1) {const q=new THREE.Group();q.position.set(x,y,z);q.scale.setScalar(size);g.add(q);const gray=material(palette.steel),pink=material(palette.pink),dark=material(palette.navy);ball(q,.35,gray,-.12,-.04,0,1.35,.8,.72);ball(q,.23,gray,.31,.03,.015,1.05,.85,.82);ball(q,.13,pink,.23,.23,.13,1,1,.35);ring(q,.13,.035,gray,.23,.23,.13);ball(q,.055,pink,.54,-.015,.06);eye(q,.36,.1,.21);for(const px of [-.26,.19]){ball(q,.06,dark,px,-.27,.13,1.6,.5,.8);}line(q,[[-.5,-.05,0],[-.69,.01,0],[-.8,.17,0],[-.94,.16,0]],pink,.025);return q;}
function cat(g,x=0,y=0,z=0,size=1) {const q=new THREE.Group();q.position.set(x,y,z);q.scale.setScalar(size);g.add(q);const fur=material(palette.orange),cream=material(palette.cream);ball(q,.42,fur,-.12,-.1,0,1.1,.8,.7);ball(q,.31,fur,.36,.18,.04,.9,1,.9);cone(q,.16,.27,fur,.19,.49,.04,-.16);cone(q,.16,.27,fur,.5,.48,.04,.15);ball(q,.15,cream,.44,.05,.24,1.1,.8,.6);eye(q,.28,.22,.3,.85);eye(q,.47,.22,.3,.85);ball(q,.045,material(palette.pink),.42,.1,.34);for(const px of [-.33,.06,.38])ball(q,.1,fur,px,-.43,.04,1.1,.75,1);line(q,[[-.47,-.1,0],[-.72,.0,0],[-.72,.4,0],[-.56,.51,0]],fur,.07);return q;}

export function createPartMesh(def) {
  if(typeof def==='string') def=PART_MAP[def];
  if(!def) throw new Error('Unknown contraption part');
  const g=new THREE.Group();g.name=def.name;g.userData.partId=def.id;
  const main=material(def.color),navy=material(palette.navy),cream=material(palette.cream),steel=material(palette.steel,.65,.27),dark=material(palette.dark),coral=material(palette.coral),teal=material(palette.teal),yellow=material(palette.yellow),wood=material(palette.wood),brown=material(palette.brown);
  switch(def.id) {
    case 'marble': {
      ball(g,def.radius,material(def.color,.22,.13));
      const sw=ring(g,def.radius*.94,.045,cream);sw.rotation.y=.75;sw.rotation.x=.65;
      ball(g,.08,material(0xffffff,.1,.2),-.14,.17,.29);break;
    }
    case 'bowling': {
      ball(g,def.radius,material(def.color,.22,.18));
      for(const [x,y] of [[-.1,.17],[.06,.22],[-.02,.03]])disc(g,.055,.02,dark,x,y,.475);
      ring(g,.47,.014,teal,0,0,.04);break;
    }
    case 'basketball': {
      ball(g,def.radius,material(def.color,.05,.8));
      for(const r of [[0,0,0],[0,Math.PI/2,0],[Math.PI/2,0,0]]){const s=ring(g,def.radius*.995,.013,navy);s.rotation.set(...r);}
      const a=ring(g,.465,.012,navy,.08,0,0);a.rotation.y=.7;break;
    }
    case 'baseball': {
      ball(g,def.radius,material(palette.cream,.02,.8));
      for(const side of [-1,1]) {
        const pts=[];for(let i=0;i<=20;i++){const y=-.29+i*.029;const x=side*(.1+.1*Math.cos(y*8));const z=Math.sqrt(Math.max(.01,.34*.34-x*x-y*y));pts.push([x,y,z]);}
        line(g,pts,coral,.008);
        for(let i=2;i<19;i+=3){const p=pts[i];box(g,.055,.012,.014,coral,p[0],p[1],p[2]+.008,side*.6);}
      }break;
    }
    case 'tennis': {
      ball(g,def.radius,material(def.color,.01,.95));
      for(const s of [-1,1]){const q=ring(g,.34,.018,cream,s*.13,0,0);q.rotation.y=s*.65;}break;
    }
    case 'superball': {
      ball(g,def.radius,material(def.color,.3,.15));
      for(let i=-1;i<=1;i++){const q=ring(g,.365,.045,i===0?yellow:teal,0,i*.13,0);q.rotation.x=Math.PI/2;}break;
    }
    case 'balloon': {
      ball(g,.5,material(def.color,.1,.17),0,.13,0,1,1.2,.8);cone(g,.09,.15,main,0,-.5,0);
      ball(g,.075,material(0xffffff,.1,.15),-.2,.4,.31,.7,1.8,.2);
      line(g,[[0,-.56,0],[.03,-.79,0],[-.04,-1.02,0],[.02,-1.2,0]],cream,.013);break;
    }
    case 'bucket': {
      box(g,1.6,.16,.78,main,0,-.68);box(g,.15,1.4,.78,main,-.73,0);box(g,.15,1.4,.78,main,.73,0);
      box(g,1.35,1.35,.08,material(def.color,.1,.6,{transparent:true,opacity:.18}),0,-.02,-.38);
      for(const yy of [-.55,.55])box(g,1.7,.055,.84,steel,0,yy);
      const handle=ring(g,.63,.035,steel,0,.57,0,Math.PI);handle.rotation.z=0;
      bolt(g,-.72,.44,.42);bolt(g,.72,.44,.42);break;
    }
    case 'crate': {
      box(g,1.12,1.12,.8,wood);
      for(const x of [-.43,0,.43])box(g,.055,1.1,.025,brown,x,0,.41);
      for(const y of [-.46,.46])box(g,1.2,.16,.1,main,0,y,.43);
      box(g,.13,1.4,.11,main,0,0,.46,-Math.PI/4);
      for(const x of [-.48,.48])for(const y of [-.46,.46])bolt(g,x,y,.51,.035);break;
    }
    case 'domino': {
      box(g,.3,1.65,.6,main);box(g,.255,1.58,.025,cream,0,0,.313);box(g,.23,.025,.025,navy,0,0,.33);
      for(const yy of [.51,.27,-.33])disc(g,.035,.018,navy,0,yy,.34);break;
    }
    case 'anvil': {
      box(g,1.0,.2,.65,steel,0,.33);box(g,.48,.55,.4,steel,0,-.02);box(g,1.15,.18,.7,navy,0,-.37);
      const a=cone(g,.3,.7,steel,-.75,.33,0,Math.PI/2);a.scale.z=.8;
      box(g,.35,.25,.6,steel,.64,.3);bolt(g,.1,-.02,.23,.08);break;
    }
    case 'plank': case 'ramp': {
      box(g,def.width,def.height,.8,main);
      box(g,def.width-.05,.035,.82,cream,0,def.height/2-.01);
      for(const x of [-def.width/2+.18,def.width/2-.18])bolt(g,x,0,.42,.045);
      for(let i=0;i<4;i++)box(g,def.width*.17,.012,.015,brown,-def.width*.3+i*def.width*.2,-.04+i*.018,.41);break;
    }
    case 'wall': {
      for(let r=0;r<6;r++) {for(let c=0;c<2;c++){const b=box(g,.46,.36,.7,r%2?main:coral,-.25+c*.5,-1.0+r*.4);b.position.x+=(r%2?0:.02);}}
      break;
    }
    case 'pipe': {
      for(const y of [-.57,.57]){box(g,3.6,.16,.8,steel,0,y);box(g,3.6,.025,.1,cream,0,y+.045,.42);}
      for(const x of [-1.65,1.65]){box(g,.12,1.3,.1,main,x,0,-.38);for(const y of [-.57,.57])box(g,.18,.26,.94,navy,x,y);}
      box(g,3.35,1.0,.025,material(palette.teal,.1,.7,{transparent:true,opacity:.1}),0,0,-.4);break;
    }
    case 'elbow': {
      for(const p of def.parts){box(g,p.width,p.height,.8,steel,p.x,p.y);box(g,p.width,p.height,.035,cream,p.x,p.y,.42);}
      for(const [x,y] of [[-.85,-.87],[.87,.85],[-.85,.18],[-.18,.85]])bolt(g,x,y,.47,.035);break;
    }
    case 'ground': {
      box(g,4.2,.6,.9,brown,0,-.02);box(g,4.25,.13,.94,main,0,.28);
      for(let i=0;i<16;i++)cone(g,.04,.12,main,-1.95+i*.26,.38,.15,(i%3-1)*.25);
      for(let i=0;i<9;i++)ball(g,.07,i%2?wood:steel,-1.8+i*.45,-.13+(i%3)*.06,.46,1,.7,.3);break;
    }
    case 'hook': {
      disc(g,.2,.12,navy,0,.14,-.12);ring(g,.17,.05,steel,0,-.07,.05,Math.PI*1.65);box(g,.07,.22,.1,steel,.12,.16,.04);bolt(g,0,.17,-.02,.05);break;
    }
    case 'pulley': {
      box(g,.15,.85,.16,navy,0,.12,-.25);const q=new THREE.Group();g.add(q);disc(q,.37,.25,yellow);ring(q,.29,.035,navy,0,0,.16);disc(q,.12,.3,steel);g.userData.spinner=q;break;
    }
    case 'rope': {
      line(g,[[-.85,-.15,0],[-.55,.1,0],[-.2,-.13,0],[.2,.12,0],[.6,-.1,0],[.85,.1,0]],wood,.055);ring(g,.13,.045,wood,-.87,-.14);ring(g,.13,.045,wood,.87,.1);break;
    }
    case 'seesaw': {
      box(g,4.4,.28,.72,main);box(g,4.3,.035,.74,cream,0,.145);disc(g,.19,.85,navy);disc(g,.1,.88,steel);for(const x of [-1.98,1.98])ring(g,.1,.025,steel,x,-.03,.42);break;
    }
    case 'trampoline': {
      box(g,2.2,.12,.75,navy,0,.04);for(const x of [-1.1,1.1]){box(g,.14,.35,.86,teal,x,-.07);box(g,.15,.4,.16,steel,x,-.31,.3);}
      for(let i=0;i<14;i++)box(g,.022,.025,.67,steel,-.98+i*.15,.115);
      for(const z of [-.39,.39])line(g,[[-1.1,-.04,z],[-.8,-.12,z],[-.5,-.04,z],[-.2,-.12,z],[.1,-.04,z],[.4,-.12,z],[.7,-.04,z],[1.05,-.12,z]],steel,.023);break;
    }
    case 'bumper': {
      disc(g,.55,.4,navy);disc(g,.49,.45,main,0,0,.06);ring(g,.36,.04,cream,0,0,.31);disc(g,.19,.05,coral,0,0,.32);bolt(g,0,0,.37,.055);break;
    }
    case 'bellows': {
      box(g,1.4,.12,.65,wood,0,-.28);const a=new THREE.Group();g.add(a);box(a,1.45,.12,.65,wood,0,.28);
      for(let i=0;i<5;i++)box(a,1.3-i*.035,.07,.6,main,0,-.2+i*.09);
      const noz=cone(g,.19,.6,steel,.88,0,0,-Math.PI/2);noz.scale.z=.7;g.userData.actuator=a;break;
    }
    case 'boxing-glove': {
      box(g,.35,.7,.6,navy,-.67,0);disc(g,.14,.14,yellow,-.86,0,.05);
      const a=new THREE.Group();g.add(a);for(let i=0;i<6;i++)ring(a,.13,.027,steel,-.43+i*.14,0,.02).rotation.y=Math.PI/2;
      ball(a,.34,main,.55,.04,0,1.1,1,.85);ball(a,.18,main,.43,-.23,.12);box(a,.3,.44,.5,main,.26,.01);box(a,.16,.46,.54,cream,.15,.01);g.userData.actuator=a;break;
    }
    case 'scissors': {
      box(g,1.25,.095,.06,steel,.13,0,-.025,.2);ring(g,.19,.045,main,-.58,-.18,-.025);
      const a=new THREE.Group();g.add(a);box(a,1.25,.095,.06,steel,.13,0,.025,-.2);ring(a,.19,.045,main,-.58,.18,.025);
      bolt(g,0,0,.1,.07);g.userData.actuator=a;break;
    }
    case 'belt': {
      for(const x of [-.6,.6])ring(g,.28,.055,navy,x,0);
      box(g,1.2,.1,.12,navy,0,.25);box(g,1.2,.1,.12,navy,0,-.25);break;
    }
    case 'gear':g.userData.spinner=gear(g,.7,main);break;
    case 'conveyor': {
      box(g,2.98,.45,.7,navy);for(const x of [-1.5,1.5])disc(g,.28,.72,navy,x,0);
      box(g,3.1,.1,.78,main,0,.23);box(g,3.1,.1,.78,main,0,-.23);
      const spin=new THREE.Group();spin.position.set(-1.5,0,.4);g.add(spin);disc(spin,.2,.05,steel);box(spin,.32,.045,.025,navy,0,0,.04);bolt(spin,0,0,.1,.055);g.userData.spinner=spin;
      disc(g,.2,.06,steel,1.5,0,.4);for(let i=0;i<14;i++)box(g,.035,.04,.78,cream,-1.4+i*.22,.292);break;
    }
    case 'windmill': {
      disc(g,.2,.3,navy);const s=new THREE.Group();g.add(s);for(let i=0;i<4;i++){const a=i*Math.PI/2;const blade=box(s,.33,.68,.08,i%2?main:cream,Math.sin(a)*.46,Math.cos(a)*.46,.06,-a-.2);}disc(s,.16,.18,coral,0,0,.14);g.userData.spinner=s;break;
    }
    case 'jack-in-box': {
      box(g,1.18,1.0,.75,main,0,-.04);for(const x of [-.42,.42])box(g,.13,.95,.03,yellow,x,-.04,.39);
      const a=new THREE.Group();a.position.y=.47;g.add(a);box(a,1.3,.12,.84,teal);g.userData.actuator=a;
      disc(g,.23,.035,cream,0,-.04,.41);for(let i=0;i<5;i++){const a=i*Math.PI*2/5;box(g,.06,.3,.03,yellow,Math.sin(a)*.09,-.04+Math.cos(a)*.09,.44,-a);}bolt(g,.66,-.05,.1,.08);break;
    }
    case 'switch': {
      box(g,1.3,.3,.75,navy,0,-.09);box(g,1.17,.11,.66,steel,0,.1);const a=box(g,.62,.18,.48,main,0,.22);g.userData.actuator=a;
      for(const x of [-.52,.52])bolt(g,x,-.1,.4,.04);disc(g,.055,.025,teal,.49,-.08,.42);break;
    }
    case 'motor': case 'generator': {
      box(g,1.15,.72,.6,main,0,.03);for(let i=0;i<6;i++)box(g,.055,.64,.66,navy,-.42+i*.17,.03);
      box(g,1.3,.18,.8,navy,0,-.43);const s=new THREE.Group();s.position.set(.68,.03,.12);g.add(s);disc(s,.25,.17,steel);box(s,.32,.05,.2,navy);g.userData.spinner=s;
      box(g,.36,.25,.35,main,-.1,.52);disc(g,.08,.03,yellow,-.1,.52,.2);break;
    }
    case 'solar-panel': {
      box(g,1.65,1.15,.16,steel);box(g,1.5,1.0,.04,material(0x355c85,.4,.23),0,0,.1);
      for(let x=-.5;x<=.5;x+=.5)box(g,.018,1.0,.02,cream,x,0,.13);
      for(let y=-.33;y<=.34;y+=.33)box(g,1.5,.018,.02,cream,0,y,.13);
      box(g,.12,.3,.15,navy,0,-.7,-.1);break;
    }
    case 'fan': {
      box(g,.85,.15,.65,navy,0,-.81);box(g,.16,.65,.22,steel,0,-.45,-.1);
      ring(g,.66,.06,main,0,.18,.08);ring(g,.56,.02,steel,0,.18,.31);ring(g,.37,.015,steel,0,.18,.33);
      const s=new THREE.Group();s.position.y=.18;g.add(s);for(let i=0;i<3;i++){const a=i*Math.PI*2/3;ball(s,.22,teal,Math.sin(a)*.29,Math.cos(a)*.29,.13,.7,1.45,.22).rotation.z=-a+.3;}
      disc(s,.14,.16,yellow,0,0,.16);g.userData.spinner=s;for(let i=0;i<8;i++){const a=i*Math.PI/4;box(g,.013,1.22,.025,steel,0,.18,.36,a);}disc(g,.12,.04,navy,0,.18,.4);break;
    }
    case 'vacuum': {
      ball(g,.52,main,-.25,-.12,0,.95,1,.7);box(g,.7,.21,.7,navy,-.25,-.52);wheel(g,.17,-.51,-.51,.35,navy);wheel(g,.17,.03,-.51,.35,navy);
      line(g,[[.05,.26,0],[.32,.59,0],[.62,.5,0],[.64,.1,0],[.9,-.08,0]],navy,.11);
      const no=cone(g,.26,.42,steel,.86,-.08,0,-Math.PI/2);no.scale.z=.65;box(g,.34,.12,.3,cream,-.25,.46);break;
    }
    case 'flashlight': {
      box(g,1.05,.4,.4,main,-.2,0);box(g,.7,.03,.42,navy,-.3,-.14);
      const head=add(g,new THREE.CylinderGeometry(.3,.19,.4,24),steel,.48,0,0);head.rotation.z=-Math.PI/2;
      const lens=disc(g,.24,.04,material(0xffefad,.1,.12,{emissive:0x493507}),.71,0);lens.rotation.y=Math.PI/2;box(g,.2,.11,.28,coral,-.12,.25);break;
    }
    case 'lightbulb': {
      ball(g,.4,material(0xffe3a1,.05,.2,{emissive:0x453112}),0,.2,0,1,1.1,.85);
      box(g,.33,.32,.34,steel,0,-.3);for(let i=0;i<4;i++)box(g,.38,.025,.37,navy,0,-.44+i*.08);
      box(g,.24,.08,.3,navy,0,-.52);line(g,[[-.1,-.12,.1],[-.1,.2,.1],[.1,.12,.1],[.1,-.12,.1]],coral,.015);break;
    }
    case 'magnifier': {
      ring(g,.46,.07,steel,0,.2);disc(g,.44,.035,material(0xbce8e8,.1,.1,{transparent:true,opacity:.32}),0,.2);
      box(g,.16,.65,.19,wood,-.23,-.45,0,-.4);box(g,.21,.13,.24,steel,-.11,-.18,0,-.4);line(g,[[-.28,.43,.04],[-.17,.53,.04],[.03,.56,.04]],cream,.025);break;
    }
    case 'candle': {
      add(g,new THREE.CylinderGeometry(.22,.24,1.0,24),cream,0,-.09);disc(g,.27,.08,steel,0,-.61).rotation.x=0;
      line(g,[[0,.41,0],[.025,.53,0]],navy,.018);const f=ball(g,.14,material(0xffbd49,.05,.3,{emissive:0xf77322,emissiveIntensity:.7}),0,.65,0,.65,1.7,.5);g.userData.flame=f;
      for(const x of [-.12,.13])ball(g,.055,cream,x,.21,.18,.7,2,.5);break;
    }
    case 'cannon': {
      box(g,1.25,.2,.7,wood,0,-.38);wheel(g,.32,-.48,-.29,.4,navy);wheel(g,.32,.49,-.29,.4,navy);
      const b=add(g,new THREE.CylinderGeometry(.24,.35,1.6,24),navy,.13,.2,0);b.rotation.z=-Math.PI/2+.13;
      const rim=ring(g,.25,.055,steel,.93,.31,0);rim.rotation.y=Math.PI/2;ball(g,.22,navy,-.65,.1,0);
      line(g,[[-.55,.35,0],[-.67,.59,0],[-.85,.55,0]],wood,.025);break;
    }
    case 'dynamite': {
      for(const x of [-.24,0,.24])add(g,new THREE.CylinderGeometry(.16,.16,1.0,16),main,x,0,0);
      for(const y of [-.28,.28])box(g,.77,.11,.4,navy,0,y,.03);
      box(g,.33,.3,.03,cream,0,0,.25);box(g,.05,.19,.03,coral,0,.025,.27);disc(g,.026,.03,coral,0,-.09,.27);
      line(g,[[0,.51,0],[.12,.72,0],[.3,.68,0]],wood,.025);break;
    }
    case 'plunger': {
      box(g,1.15,.63,.7,main,0,-.22);box(g,1.25,.09,.79,wood,0,.14);box(g,.12,.55,.13,steel,0,.4);
      const a=box(g,.65,.14,.25,wood,0,.66);g.userData.actuator=a;box(g,.5,.27,.03,cream,0,-.21,.37);for(const x of [-.45,.45])bolt(g,x,-.2,.38,.045);break;
    }
    case 'rocket': {
      add(g,new THREE.CylinderGeometry(.25,.25,1.05,24),cream,0,-.03);cone(g,.28,.55,main,0,.73);
      for(const x of [-.3,.3]){const f=cone(g,.24,.45,main,x,-.6);f.scale.z=.25;}
      disc(g,.18,.03,teal,0,.08,.255);ring(g,.18,.025,steel,0,.08,.28);box(g,.48,.12,.5,navy,0,-.56);
      const flame=cone(g,.18,.5,material(0xffbc46,.02,.5,{emissive:0xf57b28,emissiveIntensity:.8}),0,-.9,0,Math.PI);flame.visible=false;g.userData.flame=flame;break;
    }
    case 'teapot': {
      ball(g,.47,main,0,-.04,0,1.05,.85,.75);disc(g,.35,.08,steel,0,.29).rotation.x=0;ball(g,.08,navy,0,.4);
      ring(g,.3,.07,main,-.48,.03,0,Math.PI*1.4).rotation.z=Math.PI*.3;
      const spout=cone(g,.17,.65,main,.51,.16,0,-.9);spout.scale.z=.8;
      disc(g,.3,.07,navy,0,-.43).rotation.x=0;break;
    }
    case 'tack': {
      cone(g,.055,.52,steel,0,.07);disc(g,.26,.12,main,0,-.25).rotation.x=0;ball(g,.11,main,0,-.35,0,1,.7,1);break;
    }
    case 'mouse':mouse(g,0,0,0,1);break;
    case 'cat':cat(g,0,0,0,1);break;
    case 'cheese': {
      const sh=new THREE.Shape();sh.moveTo(-.42,-.33);sh.lineTo(.43,-.33);sh.lineTo(.24,.34);sh.closePath();
      const geom=new THREE.ExtrudeGeometry(sh,{depth:.55,bevelEnabled:true,bevelSize:.04,bevelThickness:.03,bevelSegments:2,steps:1});geom.translate(0,0,-.275);add(g,geom,main);
      for(const [x,y,r] of [[.15,.06,.075],[-.13,-.17,.085],[.24,-.22,.04]])disc(g,r,.016,material(palette.orange),x,y,.315);break;
    }
    case 'fishbowl': {
      ball(g,.6,material(0xc5e4e8,.08,.15,{transparent:true,opacity:.22,depthWrite:false}),0,0,0,1,1,.72);
      ball(g,.52,material(0x76bdcd,.05,.4,{transparent:true,opacity:.28,depthWrite:false}),0,-.06,0,1,.76,.7);
      ring(g,.32,.045,steel,0,.52,0).rotation.x=Math.PI/2;disc(g,.35,.05,steel,0,-.56).rotation.x=0;
      ball(g,.18,coral,.02,-.04,.18,1.4,.75,.4);cone(g,.14,.24,coral,-.27,-.04,.18,-Math.PI/2);eye(g,.19,.0,.26,.45);
      line(g,[[-.27,-.4,.05],[-.32,-.23,.05],[-.26,-.09,.05]],teal,.035);break;
    }
    case 'mouse-motor': {
      box(g,1.65,.2,.75,navy,0,-.66);ring(g,.62,.07,steel,0,.03,.0);
      const s=new THREE.Group();s.position.y=.03;g.add(s);for(let i=0;i<12;i++){const a=i*Math.PI/6;box(s,.035,1.16,.06,teal,0,0,-.11,a);}ring(s,.58,.03,main,0,0,.12);g.userData.spinner=s;
      mouse(g,.1,-.29,.16,.6);disc(g,.13,.26,yellow,0,.03,.25);break;
    }
    case 'monkey-bike': {
      box(g,1.9,.12,.65,navy,0,-.68);for(const x of [-.57,.57]){ring(g,.36,.05,steel,x,-.25);for(let i=0;i<4;i++)box(g,.025,.68,.025,navy,x,-.25,0,i*Math.PI/4);}
      line(g,[[-.57,-.25,0],[-.18,.12,0],[.23,-.25,0],[-.57,-.25,0],[.06,.12,0],[.57,-.25,0]],teal,.045);
      const s=new THREE.Group();s.position.set(.02,-.25,.1);g.add(s);box(s,.35,.055,.08,navy);g.userData.spinner=s;
      ball(g,.23,brown,-.08,.29,.02,.8,1.2,.8);ball(g,.23,brown,-.02,.65,.02);ball(g,.17,cream,.065,.63,.17,.9,.8,.7);for(const x of [-.24,.19])ball(g,.1,brown,x,.67,.03);eye(g,.04,.7,.29,.6);eye(g,.14,.69,.25,.6);
      line(g,[[-.14,.3,.1],[.15,.24,.13],[.43,.34,.12]],brown,.055);line(g,[[.43,-.13,0],[.48,.35,0],[.34,.4,0]],steel,.03);break;
    }
    case 'bell': {
      box(g,1.1,.14,.7,navy,0,-.49);box(g,.13,1.05,.13,wood,0,.04,-.2);box(g,.9,.12,.2,wood,0,.55,-.18);
      const lathe=new THREE.LatheGeometry([new THREE.Vector2(.08,.38),new THREE.Vector2(.22,.27),new THREE.Vector2(.28,-.06),new THREE.Vector2(.44,-.25),new THREE.Vector2(.45,-.3)],32);add(g,lathe,main,0,.04,0);
      ball(g,.1,navy,0,-.31,0);ring(g,.1,.035,steel,0,.46,0);break;
    }
    case 'goal': {
      for(const p of def.parts)box(g,p.width,p.height,.7,teal,p.x,p.y);
      for(let i=0;i<7;i++){const x=-.78+i*.26;line(g,[[x,.6,.36],[x*.8,-.58,.36]],cream,.018);}
      for(const y of [-.4,-.12,.15,.43])box(g,1.7,.025,.025,cream,0,y,.36);
      box(g,2.0,.11,.82,yellow,0,.65);box(g,1.6,.1,.82,navy,0,-.72);
      for(const s of [-1,1]){box(g,.04,.65,.06,steel,s*.91,.98,-.3);const flag=box(g,.36,.22,.04,s<0?coral:teal,s*.76,1.16,-.3);}
      break;
    }
    case 'cage': {
      for(const p of def.parts)box(g,p.width,p.height,.8,steel,p.x,p.y);
      for(let i=0;i<7;i++){const x=-.63+i*.21;box(g,.03,1.42,.035,steel,x,0,.42);box(g,.03,1.42,.035,steel,x,0,-.42);}
      for(const y of [-.7,.45])box(g,1.53,.07,.86,main,0,y);ring(g,.15,.035,steel,0,.96);break;
    }
    case 'magnet': {
      const q=ring(g,.47,.19,main,0,.12,0,Math.PI);q.rotation.z=Math.PI;
      for(const x of [-.47,.47]){box(g,.38,.57,.38,main,x,.24);box(g,.39,.25,.39,steel,x,.62);}
      box(g,.18,.04,.025,coral,-.47,.65,.21);box(g,.04,.18,.025,coral,-.47,.65,.21);box(g,.18,.04,.025,navy,.47,.65,.21);break;
    }
    default:box(g,def.width,def.height,.6,main);
  }
  const actuatorMotion = {
    'boxing-glove':{axis:'x',amount:.55},
    bellows:{axis:'y',amount:-.16},
    switch:{axis:'y',amount:-.13},
    plunger:{axis:'y',amount:-.3},
    'jack-in-box':{axis:'y',amount:.85},
    scissors:{axis:'rotationZ',amount:.4}
  }[def.id];
  if(g.userData.actuator && actuatorMotion)g.userData.actuator.userData.motion=actuatorMotion;
  g.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}});
  return g;
}

const svgColor = n => '#'+n.toString(16).padStart(6,'0');
export function partIcon(id) {
  const p=PART_MAP[id];if(!p)return '';
  const c=svgColor(p.color), dark='#294653',light='#fff4dc',steel='#a8bbc5',gold='#edbd5b',coral='#ee806c';
  let s='';
  const circle=(x,y,r,fill,extra='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
  const rect=(x,y,w,h,fill,rx=2,extra='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`;
  const path=(d,stroke=dark,fill='none',sw=2)=>`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
  switch(id){
    case 'marble':s=circle(24,20,12,c)+path('M17 11 Q32 15 20 29',light)+circle(20,15,3,light);break;
    case 'bowling':s=circle(24,20,13,c)+circle(22,14,2,light)+circle(27,15,2,light)+circle(23,20,2,light);break;
    case 'basketball':s=circle(24,20,13,c)+path('M11 20 H37 M24 7 V33 M15 10 Q29 20 15 30 M33 10 Q19 20 33 30',dark,'none',1.3);break;
    case 'baseball':s=circle(24,20,12,c)+path('M18 9 Q28 20 18 31 M30 9 Q20 20 30 31',coral,'none',1.7);break;
    case 'tennis':s=circle(24,20,12,c)+path('M14 13 Q26 20 14 27 M34 13 Q22 20 34 27',light);break;
    case 'superball':s=circle(24,20,12,c)+path('M13 16 Q24 22 35 16 M13 23 Q24 29 35 23',gold,'none',3);break;
    case 'balloon':s=`<ellipse cx="24" cy="16" rx="10" ry="12" fill="${c}"/>`+path('M24 28 L26 31 L22 31 Z',c,c)+path('M24 31 Q20 35 24 38',dark,'none',1)+path('M19 9 L18 13',light, 'none',3);break;
    case 'bucket':s=path('M11 12 L15 32 H33 L37 12 Z',c,c)+path('M14 13 Q14 2 24 3 Q34 2 34 13',steel)+path('M13 15 H35',light)+rect(19,19,10,7,light,2);break;
    case 'crate':s=rect(10,7,28,27,c)+path('M12 12 H36 M12 29 H36 M14 10 L34 31',light, 'none',3)+path('M18 9 V32 M30 9 V32',dark,'none',1);break;
    case 'domino':s=rect(18,4,12,33,c)+rect(20,6,8,29,light,1)+path('M20 20 H28',dark,'none',1)+circle(24,12,1.6,dark)+circle(24,27,1.6,dark)+circle(24,32,1.6,dark);break;
    case 'anvil':s=path('M7 11 H40 V16 H32 L29 26 H35 V31 H14 V26 H20 L18 17 H11 Z',dark,c);break;
    case 'plank':s=rect(4,16,40,9,c)+path('M9 19 H21 M27 22 H39',light,'none',1);break;
    case 'ramp':s=path('M5 28 L42 10 L43 17 L8 34 Z',c,c)+path('M7 27 L41 11',light);break;
    case 'wall':s=rect(12,3,24,34,c)+path('M12 12 H36 M12 21 H36 M12 30 H36 M24 3 V12 M20 12 V21 M30 12 V21 M24 21 V30',light,'none',1.5);break;
    case 'pipe':s=rect(3,11,42,5,c)+rect(3,26,42,5,c)+rect(6,9,4,24,dark)+rect(38,9,4,24,dark);break;
    case 'elbow':s=path('M9 8 V27 Q9 32 15 32 H38 M20 8 V19 Q20 21 23 21 H38',c,'none',6)+path('M9 8 H20 M38 21 V32',dark);break;
    case 'ground':s=rect(3,18,42,14,'#80614c')+rect(3,15,42,7,c)+path('M7 16 L6 11 M14 16 L17 11 M26 16 L24 10 M36 16 L39 11',c);break;
    case 'hook':s=circle(24,10,6,dark)+path('M24 10 V22 Q35 23 31 32 Q20 37 18 28',steel,'none',5);break;
    case 'pulley':s=path('M24 3 V37',dark,'none',4)+circle(24,20,13,c)+circle(24,20,9,dark)+circle(24,20,6,c)+circle(24,20,3,steel);break;
    case 'rope':s=path('M6 25 C12 4 18 36 25 17 S37 34 42 12',c,'none',4);break;
    case 'seesaw':s=path('M24 22 L17 34 H31 Z',dark,dark)+path('M4 27 L43 12',c,'none',6)+circle(24,20,3,steel);break;
    case 'trampoline':s=rect(6,16,36,5,dark)+path('M7 18 V31 M41 18 V31',c,'none',4)+path('M9 22 l4 4 4-4 4 4 4-4 4 4 4-4 4 4',steel);break;
    case 'bumper':s=circle(24,20,14,dark)+circle(24,20,11,c)+circle(24,20,7,light)+circle(24,20,5,coral);break;
    case 'bellows':s=path('M7 11 H31 L38 20 L31 30 H7 Z',dark,c)+path('M8 15 H30 M8 20 H31 M8 25 H30',light)+path('M35 17 L44 20 L35 23',dark,steel);break;
    case 'boxing-glove':s=rect(5,12,7,20,dark)+path('M12 21 l4-4 4 8 4-8 4 4',steel)+path('M29 12 Q39 5 43 16 L43 25 Q36 32 29 27 L25 23 V17 Z',coral,coral)+rect(24,15,5,12,light,0);break;
    case 'scissors':s=path('M16 24 L38 8 M16 16 L38 32',steel,'none',3)+circle(11,28,5,c,'stroke="#294653" stroke-width="2"')+circle(11,12,5,c,'stroke="#294653" stroke-width="2"')+circle(24,20,2,dark);break;
    case 'belt':s=path('M13 10 H35 A10 10 0 0 1 35 30 H13 A10 10 0 0 1 13 10 Z',c,'none',4)+circle(13,20,5,steel)+circle(35,20,5,steel);break;
    case 'gear':s=circle(24,20,11,c);for(let i=0;i<8;i++)s+=rect(21,4,6,9,c,1,`transform="rotate(${i*45} 24 20)"`);s+=circle(24,20,5,dark)+circle(24,20,2,steel);break;
    case 'conveyor':s=rect(4,13,40,16,dark,8)+rect(9,13,30,4,c)+circle(12,21,5,steel)+circle(36,21,5,steel)+path('M17 16 H31',light);break;
    case 'windmill':s=path('M24 20 L16 4 L26 5 Z M24 20 L41 12 L40 23 Z M24 20 L32 36 L21 35 Z M24 20 L7 28 L8 17 Z',c,c)+circle(24,20,4,coral);break;
    case 'jack-in-box':s=rect(11,16,26,21,c)+rect(8,12,32,6,'#58b8b0')+path('M18 17 V36 M30 17 V36',gold,'none',4)+circle(24,27,5,light)+path('M17 9 Q22 1 27 9',steel);break;
    case 'switch':s=rect(6,18,36,13,dark)+rect(9,16,30,4,steel)+rect(15,10,18,9,c)+circle(36,25,2,'#58b8b0');break;
    case 'motor':case 'generator':s=rect(6,12,30,20,c)+rect(4,31,35,4,dark)+path('M12 15 V29 M19 15 V29 M26 15 V29',dark)+circle(37,22,6,steel)+circle(37,22,2,dark)+rect(16,6,11,6,c);break;
    case 'solar-panel':s=rect(5,6,38,27,steel)+rect(8,9,32,21,'#355c85')+path('M18 9 V30 M29 9 V30 M8 16 H40 M8 23 H40',light,'none',1)+rect(22,33,4,4,dark);break;
    case 'fan':s=rect(16,35,16,3,dark)+rect(22,23,4,13,steel)+circle(24,16,13,c)+circle(24,16,10,light)+path('M24 16 Q17 2 14 13 Z M24 16 Q39 9 34 22 Z M24 16 Q24 32 16 23 Z',c,c)+circle(24,16,3,gold);break;
    case 'vacuum':s=`<ellipse cx="19" cy="23" rx="11" ry="12" fill="${c}"/>`+circle(12,34,4,dark)+circle(26,34,4,dark)+path('M24 14 Q34 1 37 13 L37 24 L44 25',dark,'none',4)+path('M41 21 L46 21 L46 30 L41 30 Z',steel,steel);break;
    case 'flashlight':s=rect(5,14,26,12,c)+path('M29 13 L40 8 V32 L29 27 Z',steel,steel)+rect(14,10,9,4,coral)+path('M42 12 H47 M42 20 H47 M42 28 H47',gold);break;
    case 'lightbulb':s=circle(24,15,11,c)+rect(19,23,10,10,steel)+path('M19 27 H29 M20 31 H28 M21 12 L24 18 L27 12',dark,'none',1.5)+rect(21,34,6,3,dark);break;
    case 'magnifier':s=circle(25,14,11,'#aad7de','fill-opacity=".5" stroke="#a8bbc5" stroke-width="4"')+path('M18 24 L10 36',dark,'none',6)+path('M20 8 Q25 4 29 8',light);break;
    case 'candle':s=rect(18,15,12,21,light)+rect(14,35,20,3,steel)+path('M24 14 Q13 6 24 1 Q33 9 24 14 Z',gold,gold)+path('M24 13 V18',dark);break;
    case 'cannon':s=path('M8 18 L38 8 L42 20 L12 29 Z',dark,c)+circle(16,30,7,dark)+circle(33,29,7,dark)+circle(16,30,3,steel)+circle(33,29,3,steel)+path('M9 18 Q4 8 2 12',gold);break;
    case 'dynamite':s=rect(12,10,24,26,c)+path('M16 10 V36 M24 10 V36 M32 10 V36',dark,'none',1)+rect(10,16,28,3,dark)+rect(10,28,28,3,dark)+path('M24 10 Q22 0 32 4',gold)+rect(20,20,8,7,light,1);break;
    case 'plunger':s=rect(10,21,28,16,c)+rect(8,18,32,4,'#b77a4e')+rect(22,6,4,13,steel)+rect(15,3,18,5,'#76533f')+rect(18,25,12,7,light,1);break;
    case 'rocket':s=path('M18 12 L24 2 L30 12 V29 H18 Z',c,light)+path('M18 12 L24 2 L30 12 Z',c,c)+path('M18 25 L10 34 L18 32 M30 25 L38 34 L30 32',c,c)+circle(24,20,4,'#58b8b0')+path('M20 32 L24 39 L28 32',gold,gold);break;
    case 'teapot':s=`<ellipse cx="22" cy="23" rx="12" ry="10" fill="${c}"/>`+path('M11 18 Q1 9 5 26 Q8 31 12 27',c,'none',4)+path('M31 20 L42 12 L38 27 L32 27',c,c)+rect(14,12,16,4,steel)+circle(22,10,3,dark);break;
    case 'tack':s=path('M24 4 L26 27 H22 Z',steel,steel)+rect(13,25,22,6,c)+circle(24,33,4,c);break;
    case 'mouse':s=`<ellipse cx="21" cy="24" rx="12" ry="8" fill="${c}"/>`+circle(32,21,7,c)+circle(30,14,5,'#e8a4b4')+circle(34,20,1.5,dark)+circle(39,23,2,coral)+path('M9 25 Q2 27 3 18',coral);break;
    case 'cat':s=`<ellipse cx="21" cy="26" rx="11" ry="8" fill="${c}"/>`+circle(32,17,8,c)+path('M25 12 L24 4 L31 10 M33 10 L40 4 L40 15',c,c)+circle(30,17,1.4,dark)+circle(36,17,1.4,dark)+path('M11 26 Q2 25 5 12',c,'none',4)+path('M16 30 V35 M28 30 V35',c,'none',4);break;
    case 'cheese':s=path('M8 32 L31 8 L40 32 Z',c,c)+circle(27,23,3,'#d99b3f')+circle(17,29,2,'#d99b3f')+circle(33,29,2.5,'#d99b3f');break;
    case 'fishbowl':s=circle(24,22,14,'#aad7de','fill-opacity=".5" stroke="#a8bbc5" stroke-width="2"')+rect(16,7,16,4,steel)+`<ellipse cx="25" cy="23" rx="7" ry="4" fill="${coral}"/>`+path('M19 23 L13 19 V27 Z',coral,coral)+circle(28,22,1,dark);break;
    case 'mouse-motor':s=rect(7,34,34,4,dark)+circle(24,20,14,'none','stroke="#a8bbc5" stroke-width="3"')+path('M24 6 V34 M10 20 H38 M14 10 L34 30 M14 30 L34 10',c,'none',1.5)+`<ellipse cx="25" cy="27" rx="7" ry="4" fill="${steel}"/>`+circle(30,23,3,'#e8a4b4')+circle(24,20,3,gold);break;
    case 'monkey-bike':s=circle(11,28,8,'none','stroke="#a8bbc5" stroke-width="2"')+circle(36,28,8,'none','stroke="#a8bbc5" stroke-width="2"')+path('M11 28 L21 17 L25 28 H11 M21 17 H31 L36 28', '#58b8b0')+circle(23,9,7,'#76533f')+circle(25,11,4,light)+path('M22 15 V22 L28 28 M23 16 L32 19','#76533f','none',4);break;
    case 'bell':s=path('M10 29 Q16 22 16 16 Q16 8 24 8 Q32 8 32 16 Q32 22 38 29 Z',c,c)+circle(24,33,4,dark)+path('M24 4 V8',steel,'none',3)+path('M15 26 H33',light);break;
    case 'goal':s=path('M8 12 L13 33 H35 L40 12',c,'none',4)+path('M9 13 H39 M11 21 H37 M13 29 H35 M16 13 L18 33 M24 13 V33 M32 13 L30 33',light,'none',1.4)+path('M7 11 H41',gold,'none',4)+path('M8 11 V2 H17 L8 6 M40 11 V2 H31 L40 6',coral,coral);break;
    case 'cage':s=path('M10 34 V11 Q24 0 38 11 V34',steel,'none',3)+path('M10 14 H38 M10 32 H38 M17 8 V34 M24 6 V34 M31 8 V34',steel)+circle(24,3,2,'none','stroke="#a8bbc5"');break;
    case 'magnet':s=path('M11 9 V24 Q11 37 24 37 Q37 37 37 24 V9',c,'none',9)+rect(6,5,10,9,steel,0)+rect(32,5,10,9,steel,0)+path('M9 8 H13 M11 6 V10 M35 8 H39',dark,'none',1.5);break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 40" width="48" height="40" aria-hidden="true">${s}</svg>`;
}
