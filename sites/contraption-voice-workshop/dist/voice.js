/**
 * Small, deterministic command language shared by speech and the text bar.
 * Speech is opt-in and handled by the browser's recognition provider.
 * Web Speech reference: https://webaudio.github.io/web-speech-api/
 */

const PART_ALIASES = {
  marble: ['marble', 'ball', 'cannonball', 'cannon ball', 'steel ball'],
  bowling: ['bowling ball', 'bowling'],
  basketball: ['basketball', 'basket ball'],
  baseball: ['baseball', 'base ball'],
  tennis: ['tennis ball', 'tennis'],
  superball: ['super ball', 'superball', 'bouncy ball', 'rubber ball'],
  balloon: ['balloon'], bucket: ['bucket', 'basket'], crate: ['crate', 'box'],
  domino: ['domino', 'dominoes', 'dominos'], anvil: ['anvil', 'weight'],
  plank: ['plank', 'wood', 'wooden plank', 'platform'], ramp: ['ramp', 'incline'],
  wall: ['wall', 'brick', 'brick wall'], pipe: ['pipe', 'tube'],
  elbow: ['elbow', 'elbow pipe', 'pipe elbow', 'bent pipe'], ground: ['ground', 'floor'],
  hook: ['hook'], pulley: ['pulley'], rope: ['rope', 'cord'],
  seesaw: ['seesaw', 'see saw', 'teeter totter'], trampoline: ['trampoline'],
  bumper: ['bumper', 'pinball bumper'], bellows: ['bellows', 'bellow'],
  'boxing-glove': ['boxing glove', 'glove', 'puncher'], scissors: ['scissors', 'scissor'],
  belt: ['belt', 'drive belt', 'rubber belt'], gear: ['gear', 'cog', 'cogwheel'],
  conveyor: ['conveyor', 'conveyor belt'], windmill: ['windmill', 'wind mill'],
  'jack-in-box': ['jack in box', 'jack in the box', 'jack'],
  switch: ['switch', 'button', 'pressure switch'], motor: ['motor', 'electric motor'],
  generator: ['generator'], 'solar-panel': ['solar panel', 'solar cell'],
  fan: ['fan', 'electric fan'], vacuum: ['vacuum', 'vacuum cleaner'],
  flashlight: ['flashlight', 'torch'], lightbulb: ['lightbulb', 'light bulb', 'bulb', 'lamp'],
  magnifier: ['magnifier', 'magnifying glass', 'lens'], candle: ['candle'],
  cannon: ['cannon'], dynamite: ['dynamite', 'tnt', 'explosive'],
  plunger: ['plunger', 'detonator'], rocket: ['rocket', 'firework'],
  teapot: ['teapot', 'tea pot', 'kettle'], tack: ['tack', 'pin', 'thumbtack'],
  mouse: ['mouse', 'mice'], cat: ['cat'], cheese: ['cheese'],
  fishbowl: ['fishbowl', 'fish bowl', 'fish'], 'mouse-motor': ['mouse motor', 'mouse wheel'],
  'monkey-bike': ['monkey bike', 'monkey bicycle', 'monkey'],
  bell: ['bell'], goal: ['goal', 'target', 'goal basket'], cage: ['cage', 'animal cage'],
  magnet: ['magnet', 'electromagnet']
};

const UNITS = Object.fromEntries('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ').map((word, value) => [word, value]));
const TENS = {twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90};
const NUMBER_TOKEN = /^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/;
const LIMITS = {x: [-18,18], y: [0,24], count: [1,40], angle: [-360,360], gravity: [0,20], distance: [0,36]};

export const COMMAND_EXAMPLES = [
  'Place 12 dominoes',
  'Add a bowling ball top left',
  'Put a fan here',
  'Add a tennis ball above the ramp',
  'Place a balloon at 4 8',
  'Rotate it 25 degrees',
  'Connect rope',
  'Slow motion',
  'Run the machine'
];

function normalise(value) {
  return String(value ?? '').toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[!?]+/g, '')
    .replace(/\.(?=\s|$)/g, '')
    .replace(/([a-z])[-–—]([a-z])/g, '$1 $2')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(/^(?:please\s+)?(?:can you|could you|would you|will you)\s+/, '')
    .replace(/^please\s+/, '').replace(/\s+please$/, '');
}

function spokenNumbers(text) {
  const tokens = text.split(' '), out = [];
  for (let i=0; i<tokens.length; i++) {
    let j=i, sign=1, integer=null;
    if (tokens[j] === 'minus' || tokens[j] === 'negative') { sign=-1; j++; }
    if (NUMBER_TOKEN.test(tokens[j] ?? '')) { integer=Number(tokens[j++]); }
    else if (Object.hasOwn(UNITS, tokens[j])) { integer=UNITS[tokens[j++]]; }
    else if (Object.hasOwn(TENS, tokens[j])) {
      integer=TENS[tokens[j++]];
      if (Object.hasOwn(UNITS, tokens[j]) && UNITS[tokens[j]]<10) integer+=UNITS[tokens[j++]];
    } else if (tokens[j] === 'point') { integer=0; }
    if (integer === null) {out.push(tokens[i]); continue;}
    if (tokens[j] === 'hundred') {
      integer*=100; j++;
      // Counts and coordinates are capped later; recognize this rather than silently changing intent.
      if (Object.hasOwn(TENS,tokens[j])) integer+=TENS[tokens[j++]];
      if (Object.hasOwn(UNITS,tokens[j])) integer+=UNITS[tokens[j++]];
    }
    if (tokens[j] === 'point') {
      let digits=''; j++;
      while (j<tokens.length) {
        if (/^\d+$/.test(tokens[j])) digits+=tokens[j++];
        else if (Object.hasOwn(UNITS,tokens[j]) && UNITS[tokens[j]]<10) digits+=UNITS[tokens[j++]];
        else break;
      }
      if (!digits) {out.push(tokens[i]); continue;}
      integer=Number(`${integer}.${digits}`);
    }
    out.push(String(integer*sign)); i=j-1;
  }
  return out.join(' ');
}

function singularVariants(value) {
  const base=normalise(value).replace(/^(?:the|a|an)\s+/, '');
  const variants=[base];
  if (base.endsWith('ies')) variants.push(base.slice(0,-3)+'y');
  if (base.endsWith('es')) variants.push(base.slice(0,-2));
  if (base.endsWith('s')) variants.push(base.slice(0,-1));
  return variants;
}

function aliasMap(context) {
  const aliases=new Map();
  for (const [id, names] of Object.entries(PART_ALIASES)) {
    for (const name of [id,...names]) aliases.set(normalise(name),id);
  }
  for (const part of context.parts ?? context.catalog ?? []) {
    for (const name of [part.id,part.name,...(part.aliases ?? [])]) aliases.set(normalise(name),part.id);
  }
  return aliases;
}

function resolvePart(text, aliases) {
  for (const variant of singularVariants(text)) if (aliases.has(variant)) return aliases.get(variant);
  return null;
}

function targetOf(text,aliases) {
  const clean=normalise(text ?? '').replace(/^(?:the|a|an)\s+/, '');
  if (!clean || /^(?:it|this|that|selected|selection|selected item|selected part|last item|last part)$/.test(clean)) return 'selected';
  return resolvePart(clean,aliases);
}

const unknown=(message='Try “place a ball”, “rotate it 25 degrees”, or “run”.')=>({type:'unknown',message});
const inRange=(v,key)=>Number.isFinite(v) && v>=LIMITS[key][0] && v<=LIMITS[key][1];

function parseSingle(source,context) {
  const aliases=aliasMap(context);
  const text=spokenNumbers(normalise(source));
  if (!text) return unknown('Type or say a command first.');
  if (/^(?:run|start|play|go|begin|resume)(?:\s+(?:the\s+)?(?:machine|simulation|contraption))?$/.test(text)) return {type:'run'};
  if (/^(?:pause|stop|freeze)(?:\s+(?:the\s+)?(?:machine|simulation|contraption))?$/.test(text)) return {type:'pause'};
  if (/^(?:reset|rewind|restart)(?:\s+(?:the\s+)?(?:machine|simulation|contraption))?$/.test(text)) return {type:'reset'};
  if (/^(?:clear|empty)(?:\s+(?:the\s+)?(?:workshop|board|machine|scene|everything))?$/.test(text)) return {type:'clear'};
  if (/^(?:undo|undo that|go back)$/.test(text)) return {type:'undo'};
  if (/^(?:redo|redo that)$/.test(text)) return {type:'redo'};
  if (/^(?:help|commands|show commands|what can i say)$/.test(text)) return {type:'help'};
  if (/^(?:slow motion|slow down|half speed)$/.test(text)) return {type:'speed',value:0.5};
  if (/^(?:normal speed|normal motion|regular speed)$/.test(text)) return {type:'speed',value:1};
  if (/^(?:quarter speed|very slow motion)$/.test(text)) return {type:'speed',value:0.25};
  if (/^(?:double speed|fast forward)$/.test(text)) return {type:'speed',value:2};
  if (/^(?:connect|use|select)?\s*(?:a\s+)?rope(?:\s+tool)?$/.test(text)) return {type:'tool',tool:'rope'};
  if (/^(?:connect|use|select)?\s*(?:a\s+)?belt(?:\s+tool)?$/.test(text)) return {type:'tool',tool:'belt'};

  let match=text.match(/^(?:set\s+)?gravity(?:\s+(?:to|at))?\s+([-+\d.]+)$/);
  if (match) {
    const value=Number(match[1]);
    return inRange(value,'gravity') ? {type:'gravity',value} : unknown('Gravity must be between 0 and 20.');
  }
  match=text.match(/^(?:load|open|show)\s+(?:the\s+)?(?:demo\s+)?(domino(?: cascade| effect)?|balloon(?: relay)?|air mail|cannon(?: run)?|cheese powered cannon|empty workbench|blank|1|2|3)(?:\s+demo)?$/);
  if (match) return {type:'demo',id:/^(?:domino|1)/.test(match[1])?'domino':/^(?:balloon|air mail|2)/.test(match[1])?'balloon':/^(?:empty|blank)/.test(match[1])?'blank':'cannon'};

  match=text.match(/^(?:activate|trigger|start|turn on|switch on|power on)\s+(.+)$/);
  if (match) {
    const target=targetOf(match[1],aliases);
    return target ? {type:'activate',target} : unknown('Try “activate it” or “turn on the fan”.');
  }
  match=text.match(/^(?:deactivate|stop|turn off|switch off|power off)\s+(.+)$/);
  if (match) {
    const target=targetOf(match[1],aliases);
    return target ? {type:'power',target,value:false} : unknown('Try “turn off the fan”.');
  }
  match=text.match(/^(?:turn|switch)\s+(.+?)\s+(on|off)$/);
  if (match) {
    const target=targetOf(match[1],aliases);
    if (!target) return unknown('Try “turn the fan on”.');
    return match[2]==='on'?{type:'activate',target}:{type:'power',target,value:false};
  }
  match=text.match(/^connect\s+(.+?)\s+to\s+(.+?)(?:\s+(?:with|using)\s+(?:a\s+)?(rope|belt))?$/);
  if (match) {
    const a=targetOf(match[1],aliases), b=targetOf(match[2],aliases);
    return a && b ? {type:'connect',a,b,kind:match[3]??'belt'} : unknown('Try “connect motor to fan” or “connect balloon to bucket with rope”.');
  }

  match=text.match(/^(?:delete|remove|erase)\s+(.+)$/);
  if (match) {
    const target=targetOf(match[1],aliases);
    return target ? {type:'delete',target} : unknown('Select a part first, then say “delete selected”.');
  }
  match=text.match(/^(?:select|choose)\s+(.+)$/);
  if (match) {
    const target=targetOf(match[1],aliases);
    return target ? {type:'select',target} : unknown('I couldn’t find that part. Try “select the ramp”.');
  }

  match=text.match(/^(?:rotate|turn)\s+(.+)$/);
  if (match) {
    let rest=match[1], angle=15, clockwise=false;
    const hasCounter=/\b(?:counterclockwise|counter clockwise|anticlockwise|anti clockwise)\b/.test(rest);
    clockwise=!hasCounter && /\bclockwise\b/.test(rest);
    rest=rest.replace(/\b(?:counterclockwise|counter clockwise|anticlockwise|anti clockwise|clockwise)\b/g,'').trim();
    const number=rest.match(/(?:\s+|^)([-+]?\d+(?:\.\d+)?)(?:\s*degrees?)?$/);
    if (number) {angle=Number(number[1]); rest=rest.slice(0,number.index).trim().replace(/\s+(?:by|to)$/,'');}
    const target=targetOf(rest,aliases);
    if (!target) return unknown('Try “rotate the ramp 25 degrees”.');
    if (!inRange(angle,'angle')) return unknown('Use a rotation from −360 to 360 degrees.');
    // Positive angles are counterclockwise in the XY construction plane.
    if (clockwise) angle=-Math.abs(angle);
    if (hasCounter) angle=Math.abs(angle);
    return {type:'rotate',angle,target,relative:true};
  }

  match=text.match(/^move\s+(.+?)\s+(left|right|up|down)(?:\s+(?:by\s+)?([-+]?\d+(?:\.\d+)?)(?:\s+(?:units?|spaces?))?)?$/);
  if (match) {
    const target=targetOf(match[1],aliases), distance=match[3] === undefined?1:Number(match[3]);
    if (!target) return unknown('Try “move selected left 2”.');
    if (!inRange(distance,'distance')) return unknown('Move by a distance between 0 and 36.');
    return {type:'move',target,dx:match[2]==='left'?-distance:match[2]==='right'?distance:0,dy:match[2]==='down'?-distance:match[2]==='up'?distance:0};
  }

  match=text.match(/^(?:place|add|put|drop|spawn|make|create)\s+(.+)$/);
  if (match) {
    let rest=match[1], count=1, location, x, y, relative;
    const coordinate=rest.match(/\s+(?:at|at position|at coordinates?|at the coordinates?)\s+(?:x\s*)?([-+]?\d+(?:\.\d+)?)\s+(?:(?:and|comma|y)\s+)?(?:y\s*)?([-+]?\d+(?:\.\d+)?)$/);
    if (coordinate) {
      x=Number(coordinate[1]); y=Number(coordinate[2]); rest=rest.slice(0,coordinate.index).trim();
      if (!inRange(x,'x') || !inRange(y,'y')) return unknown('Use X from −18 to 18 and Y from 0 to 24.');
    } else {
      const relation=rest.match(/\s+(above|below|under|over|on top of|left of|right of|next to)\s+(.+)$/);
      if (relation) {
        const target=targetOf(relation[2],aliases);
        if (!target) return unknown('Name an existing part, as in “add a ball above the ramp”.');
        const directions={under:'below',over:'above','on top of':'above','left of':'left','right of':'right','next to':'right'};
        relative={direction:directions[relation[1]]??relation[1],target};
        rest=rest.slice(0,relation.index).trim();
      } else {
        const area=rest.match(/\s+(?:(?:in|at|on)\s+(?:the\s+)?)?(top left|top right|bottom left|bottom right|upper left|upper right|lower left|lower right|top center|bottom center|top middle|bottom middle|center|centre|middle|left|right|top|bottom|here|there)$/);
        if (area) {
          location=area[1].replace('upper','top').replace('lower','bottom').replace('centre','center').replace('middle','center').replace('there','here');
          rest=rest.slice(0,area.index).trim();
        }
      }
    }
    rest=rest.replace(/^(?:a|an|the)\s+/,'');
    const quantity=rest.match(/^(\d+(?:\.\d+)?)\s+(.+)$/);
    if (quantity) {count=Number(quantity[1]); rest=quantity[2].replace(/^(?:a|an|the)\s+/,'');}
    if (!Number.isInteger(count) || !inRange(count,'count')) return unknown('Place between 1 and 40 parts at a time.');
    const partId=resolvePart(rest,aliases);
    if (!partId) return unknown(`I couldn’t find “${rest}”. Use a part name from the tray.`);
    if (partId==='rope' || partId==='belt') {
      if (count!==1 || location || relative || x!==undefined) return unknown('Say “connect rope” or “belt tool”, then click two parts.');
      return {type:'tool',tool:partId};
    }
    const action={type:'place',partId,count};
    if (x!==undefined) Object.assign(action,{x,y});
    if (location) action.location=location;
    if (relative) action.relative=relative;
    return action;
  }
  return unknown();
}

/** Returns one action, or a sequence. Does not change application state. */
export function parseCommand(text,context={}) {
  if (typeof text!=='string' || text.length>1000) return unknown('Use a short command, such as “place 12 dominoes”.');
  const commands=text.split(/\s+(?:and\s+)?then\s+|;/i).map(s=>s.trim()).filter(Boolean);
  if (commands.length>10) return unknown('Use at most 10 commands at a time.');
  if (!commands.length) return unknown('Type or say a command first.');
  const actions=commands.map(command=>parseSingle(command,context));
  const invalid=actions.find(action=>action.type==='unknown');
  if (invalid) return invalid;
  return actions.length===1?actions[0]:{type:'sequence',actions};
}

const SPEECH_ERRORS={
  'not-allowed':'Microphone access was blocked. Allow it in your browser or type a command below.',
  'service-not-allowed':'Your browser’s speech service is unavailable. You can still type every command.',
  'audio-capture':'No microphone is available. Check your microphone, or type a command.',
  network:'The speech service couldn’t connect. Check your connection, or use the text bar.',
  'no-speech':'No speech was detected. Tap the microphone to try again, or type a command.',
  'language-not-supported':'English recognition is unavailable in this browser. Please use the text bar.',
  aborted:'Microphone stopped.'
};

/**
 * No microphone access on construction. Call start/toggle from a user click.
 * No automatic restart: browser/session failures always release the microphone.
 */
export class SpeechController {
  constructor({onTranscript=()=>{},onState=()=>{},onCommand=()=>{},lang='en-US'}={}) {
    this.onTranscript=onTranscript; this.onState=onState; this.onCommand=onCommand;
    this.listening=false; this.starting=false; this.failed=false; this.stopping=false;
    const Recognition=typeof window!=='undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    this.supported=Boolean(Recognition); this.recognition=null;
    if (!Recognition) return;
    try {
      const recognizer=this.recognition=new Recognition();
      recognizer.lang=lang; recognizer.continuous=true; recognizer.interimResults=true; recognizer.maxAlternatives=1;
      recognizer.onstart=()=>{this.starting=false; this.listening=true; this.onState('listening','Listening. Say a command, then pause.');};
      recognizer.onresult=event=>{
        for (let i=event.resultIndex;i<event.results.length;i++) {
          const result=event.results[i], text=result[0]?.transcript?.trim();
          if (!text) continue;
          this.onTranscript(text,Boolean(result.isFinal));
          if (result.isFinal) this.onCommand(text);
        }
      };
      recognizer.onnomatch=()=>this.onState('listening','I didn’t catch that. Try “place a ball”.');
      recognizer.onerror=event=>{
        this.failed=true; this.listening=false; this.starting=false;
        const status=event.error==='aborted' && this.stopping?'idle':'error';
        this.onState(status,SPEECH_ERRORS[event.error]??'Speech recognition stopped. You can use the text bar.');
      };
      recognizer.onend=()=>{
        this.listening=false; this.starting=false;
        if (!this.failed) this.onState('idle',this.stopping?'Microphone off.':'Listening ended. Tap the microphone to start again.');
        this.stopping=false;
      };
    } catch {
      this.supported=false; this.recognition=null;
    }
  }
  start() {
    if (!this.supported || !this.recognition) {
      this.onState('unsupported','Voice recognition is unavailable in this browser. Use the command bar instead.');
      return false;
    }
    if (this.listening || this.starting) return true;
    if (typeof window!=='undefined' && !window.isSecureContext) {
      this.onState('error','Microphone access needs HTTPS or localhost. The text bar still works.');
      return false;
    }
    this.failed=false; this.stopping=false; this.starting=true;
    this.onState('starting','Waiting for microphone permission…');
    try {this.recognition.start(); return true;}
    catch (error) {
      this.starting=false; this.failed=true;
      this.onState('error',error?.name==='NotAllowedError'?SPEECH_ERRORS['not-allowed']:'Couldn’t start the microphone. Try again or type a command.');
      return false;
    }
  }
  stop() {
    if (!this.recognition || (!this.listening && !this.starting)) return;
    this.stopping=true;
    try {this.recognition.stop();}
    catch {this.listening=false;this.starting=false;this.onState('idle','Microphone off.');}
  }
  toggle() {return this.listening || this.starting?this.stop():this.start();}
  dispose() {
    if (!this.recognition) return;
    const recognition=this.recognition;
    recognition.onstart=recognition.onresult=recognition.onnomatch=recognition.onerror=recognition.onend=null;
    try {recognition.abort();} catch {}
    this.listening=false;this.starting=false;this.recognition=null;
  }
}
