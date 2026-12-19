import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createBattlegroundsHandler, BATTLEGROUNDS_LIMITS, DEFAULT_BATTLEGROUNDS_TRANSCRIPTION_MODEL } from '../battlegrounds/server.mjs';

const ORIGIN='https://digital-pensieve.fly.dev', KEY='mock-secret-do-not-return';
const ENV={FLY_APP_NAME:'digital-pensieve',OPENAI_API_KEY:KEY};
const AUDIO=new Uint8Array([0x1a,0x45,0xdf,0xa3,...new Array(60).fill(0)]);
const caller={clientIp:'203.0.113.21'};
function request({origin=ORIGIN,file=new Blob([AUDIO],{type:'audio/webm'}),duration='1000',headers={},method='POST',route='transcribe',body,urlOrigin='http://internal:8080'}={}) {
  let data=body;
  if(method==='POST'&&data===undefined){data=new FormData();if(file!==null)data.append('file',file,'command.webm');if(duration!==null)data.append('duration_ms',duration);}
  return new Request(urlOrigin+'/api/battlegrounds/'+route,{method,headers:{...(origin===null?{}:{origin}),...headers},...(data===undefined?{}:{body:data})});
}
const okay=async()=>Response.json({text:'Mage cast Blizzard'});

test('status is honest without a key and never reveals credentials',async()=>{
  const noKey=createBattlegroundsHandler({env:{FLY_APP_NAME:'digital-pensieve'},fetch:()=>{throw new Error('Must not call');}});
  const response=await noKey(request({route:'health',method:'GET',origin:null}));
  const health=await response.json();assert.equal(response.status,200);assert.equal(health.configured,false);assert.equal(health.browserVoiceAvailableWithoutBackend,true);assert.equal(health.model,'gpt-transcribe');assert.equal(health.maxRecordingSeconds,12);
  assert.equal((await noKey(request(),caller)).status,503);
  const configured=createBattlegroundsHandler({env:{...ENV,BATTLEGROUNDS_ACCESS_CODE:'code-secret'}});
  const raw=await(await configured(request({route:'health',method:'GET'}))).text();
  assert.equal(raw.includes(KEY),false);assert.equal(raw.includes('code-secret'),false);assert.equal(JSON.parse(raw).accessCodeRequired,true);
});

test('handler stays in its namespace and validates method',async()=>{
  const h=createBattlegroundsHandler({env:ENV,fetch:okay});
  for(const path of ['/healthz','/api/echo-swarm/health','/api/battlegrounds-extra/health','/'])assert.equal(await h(new Request(ORIGIN+path)),null);
  assert.equal((await h(request({route:'unknown',method:'GET'}))).status,404);
  assert.equal((await h(request({method:'GET'}))).status,405);
  assert.equal((await h(request({route:'health'}))).status,405);
});

test('Fly uses trusted configured origin; missing, null and forged origins are denied',async()=>{
  let calls=0;const h=createBattlegroundsHandler({env:ENV,fetch:async()=>{calls++;return okay();}});
  for(const origin of [null,'null','https://evil.example','http://internal:8080']) {
    const res=await h(request({origin,headers:{'x-forwarded-host':'evil.example','x-forwarded-proto':'https'}}),caller);
    assert.equal(res.status,403);
  }
  assert.equal(calls,0);
  assert.equal((await h(request(),caller)).status,200);assert.equal(calls,1);
  const other=createBattlegroundsHandler({env:{...ENV,PUBLIC_BASE_URL:'https://museum.example/'},fetch:okay});
  assert.equal((await other(request(),caller)).status,403);
  assert.equal((await other(request({origin:'https://museum.example'}),caller)).status,200);
  const invalid=createBattlegroundsHandler({env:{...ENV,PUBLIC_BASE_URL:'https://user:secret@museum.example'},fetch:okay});
  const res=await invalid(request(),caller);assert.equal(res.status,503);assert.equal((await res.text()).includes('secret'),false);
});

test('configured game code is optional but enforced when present',async()=>{
  for(const name of ['BATTLEGROUNDS_ACCESS_CODE','GAME_ACCESS_CODE']){
    const h=createBattlegroundsHandler({env:{...ENV,[name]:'play-code'},fetch:okay});
    assert.equal((await h(request(),caller)).status,401);
    assert.equal((await h(request({headers:{'x-battlegrounds-access-code':'wrong'}}),caller)).status,401);
    assert.equal((await h(request({headers:{'x-battlegrounds-access-code':'play-code'}}),caller)).status,200);
  }
});

test('successful upload uses fixed OpenAI destination, key only on server and valid model metadata',async()=>{
  let upstream;
  const h=createBattlegroundsHandler({env:ENV,fetch:async(url,init)=>{upstream={url,init};return okay();}});
  const response=await h(request(),caller);assert.equal(response.status,200);
  assert.deepEqual(await response.json(),{text:'Mage cast Blizzard',model:DEFAULT_BATTLEGROUNDS_TRANSCRIPTION_MODEL});
  assert.equal(upstream.url,'https://api.openai.com/v1/audio/transcriptions');assert.equal(upstream.init.headers.Authorization,'Bearer '+KEY);
  assert.equal(upstream.init.body.get('model'),'gpt-transcribe');assert.equal(upstream.init.body.get('response_format'),'json');
  assert.equal(upstream.init.body.get('file').name,'command.webm');assert.equal(upstream.init.body.get('file').size,AUDIO.length);
  assert.equal(upstream.init.body.has('language'),false);assert.equal(upstream.init.signal.aborted,false);
});

test('rejects missing, malformed, mismatched and overly long recordings before paid request',async()=>{
  let calls=0;const h=createBattlegroundsHandler({env:ENV,fetch:async()=>{calls++;return okay();}});
  assert.equal((await h(request({file:null}),caller)).status,400);
  assert.equal((await h(request({file:new Blob(['abc'],{type:'audio/webm'})}),caller)).status,400);
  assert.equal((await h(request({file:new Blob([AUDIO],{type:'text/plain'})}),caller)).status,415);
  assert.equal((await h(request({file:new Blob(['this is not an audio recording'],{type:'audio/webm'})}),caller)).status,415);
  assert.equal((await h(request({duration:'15000'}),caller)).status,400);
  assert.equal((await h(request({duration:'NaN'}),caller)).status,400);
  assert.equal(calls,0);
});

test('uses the declared audio MIME instead of a filename-derived type on Node and Bun',async()=>{
  const audio=new Uint8Array([0x4f,0x67,0x67,0x53,...new Array(60).fill(0)]);
  const form=new FormData();form.append('file',new Blob([audio],{type:'audio/ogg'}),'misleading.webm');
  form.append('duration_ms','1000');let uploaded;
  const h=createBattlegroundsHandler({env:ENV,fetch:async(url,init)=>{uploaded=init.body.get('file');return okay();}});
  assert.equal((await h(request({body:form}),caller)).status,200);
  assert.equal(uploaded.name,'command.ogg');assert.equal(uploaded.type,'audio/ogg');
  assert.deepEqual(new Uint8Array(await uploaded.arrayBuffer()),audio);
});

test('enforces body size even when content length lies or is absent',async()=>{
  let calls=0;const h=createBattlegroundsHandler({env:ENV,fetch:async()=>{calls++;return okay();}});
  assert.equal((await h(request({headers:{'content-length':String(BATTLEGROUNDS_LIMITS.requestBytes+1)}}),caller)).status,413);
  const large=new Blob([AUDIO,new Uint8Array(BATTLEGROUNDS_LIMITS.audioBytes)],{type:'audio/webm'});
  assert.equal((await h(request({file:large,headers:{'content-length':'1'}}),caller)).status,413);
  const boundary='test-boundary';
  assert.equal((await h(request({headers:{'content-type':'multipart/form-data; boundary='+boundary},body:new Uint8Array(BATTLEGROUNDS_LIMITS.requestBytes+1)}),caller)).status,413);
  assert.equal(calls,0);
});

test('bounded per-client quota resets and prevents further paid calls',async()=>{
  let now=1000,calls=0;
  const h=createBattlegroundsHandler({env:ENV,now:()=>now,fetch:async()=>{calls++;return okay();}});
  for(let i=0;i<BATTLEGROUNDS_LIMITS.perClient;i++)assert.equal((await h(request(),caller)).status,200);
  const limited=await h(request(),caller);assert.equal(limited.status,429);assert.ok(limited.headers.get('retry-after'));assert.equal(calls,BATTLEGROUNDS_LIMITS.perClient);
  now+=60001;assert.equal((await h(request(),caller)).status,200);assert.equal(h.getRateLimitStats().clients,1);assert.equal(h.getRateLimitStats().inFlight,0);
});

test('same client cannot queue simultaneous paid uploads',async()=>{
  let release;const ready=new Promise(resolve=>{release=resolve;});
  let reached;const entered=new Promise(resolve=>{reached=resolve;});
  const h=createBattlegroundsHandler({env:ENV,fetch:async()=>{reached();await ready;return okay();}});
  const first=h(request(),caller);await entered;
  const second=await h(request(),caller);assert.equal(second.status,429);assert.equal((await second.json()).code,'recording_busy');
  release();assert.equal((await first).status,200);assert.equal(h.getRateLimitStats().inFlight,0);
});

test('sanitizes provider errors and validates bounded transcripts',async()=>{
  for(const [status,expected] of [[401,502],[429,429],[500,502]]) {
    const h=createBattlegroundsHandler({env:ENV,fetch:async()=>new Response('provider secret '+KEY,{status})});
    const response=await h(request(),caller);assert.equal(response.status,expected);assert.equal((await response.text()).includes(KEY),false);
  }
  for(const [payload,status] of [[{},502],[{text:''},422],[{text:'x'.repeat(601)},422]]){
    const h=createBattlegroundsHandler({env:ENV,fetch:async()=>Response.json(payload)});
    assert.equal((await h(request(),caller)).status,status);
  }
});

test('upstream timeout releases its quota slot without exposing details',async()=>{
  const h=createBattlegroundsHandler({env:ENV,timeoutMs:5,fetch:async(url,{signal})=>new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(new DOMException('mock private detail','AbortError')),{once:true});})});
  const response=await h(request(),caller);assert.equal(response.status,504);assert.equal(h.getRateLimitStats().inFlight,0);assert.equal((await response.text()).includes('private'),false);
});

const microphoneSource=readFileSync(new URL('../battlegrounds/src/microphone.js',import.meta.url),'utf8');
function microphoneContext({getUserMedia,allowsMicrophone=true,fetchImpl,recorder=true}={}){
  let stopped=0,micCalls=0,voiceStarts=0;const statuses=[],transcripts=[],commands=[],listeners=new Map();
  const stream={getTracks:()=>[{stop(){stopped++;}}]};
  const voice={supported:true,listening:false,starting:false,onState(){},stop(){this.listening=false;},start(){voiceStarts++;this.listening=true;return{ok:true};},execute(text){commands.push(text);return{ok:true,message:'Order accepted.'};}};
  class FakeRecorder {
    static isTypeSupported(type){return type==='audio/webm;codecs=opus';}
    constructor(){this.state='inactive';this.mimeType='audio/webm';}
    start(){this.state='recording';}
    stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable?.({data:new Blob([AUDIO],{type:'audio/webm'})});this.onstop?.();});}
  }
  const root={isSecureContext:true,document:{hidden:false,permissionsPolicy:{allowsFeature(){return allowsMicrophone;}},addEventListener(type,fn){listeners.set(type,fn);},removeEventListener(type){listeners.delete(type);}},navigator:{mediaDevices:{getUserMedia:async()=>{micCalls++;return getUserMedia?getUserMedia(stream):stream;}}},fetch:fetchImpl||(async()=>Response.json({service:'battlegrounds',configured:false,accessCodeRequired:false})),addEventListener(){},removeEventListener(){},MediaRecorder:recorder?FakeRecorder:undefined};
  root.self=root;root.top=root;
  const context=vm.createContext({window:root,Blob,FormData,AbortController,Date,setTimeout,clearTimeout,console,queueMicrotask});
  vm.runInContext(microphoneSource,context);
  const tools=new root.WG.MicrophoneTools({voice,onStatus:s=>statuses.push(s),onTranscript:t=>transcripts.push(t)});
  return{root,voice,tools,stream,statuses,transcripts,commands,listeners,get stopped(){return stopped;},get micCalls(){return micCalls;},get voiceStarts(){return voiceStarts;}};
}

test('mic test requests only audio and stops tracks without uploading',async()=>{
  let fetches=0;const t=microphoneContext({fetchImpl:async()=>{fetches++;return Response.json({});}});
  assert.equal(t.micCalls,0);assert.equal(fetches,0);
  const result=await t.tools.test();assert.equal(result.ok,true);assert.equal(result.code,'microphone_allowed');assert.equal(t.micCalls,1);assert.equal(t.stopped,1);assert.equal(fetches,0);t.tools.dispose();
});

test('denied permission gives site and system help without an automatic retry',async()=>{
  const t=microphoneContext({getUserMedia:async()=>{throw new DOMException('declined','NotAllowedError');}});
  const result=await t.tools.test();assert.equal(result.ok,false);assert.equal(result.code,'microphone_denied');assert.match(result.message,/Chrome/);assert.match(result.message,/System Settings/);assert.equal(t.micCalls,1);assert.equal(t.voiceStarts,0);t.tools.dispose();
});

test('iframe policy denial is diagnosed before requesting or starting any microphone',async()=>{
  const t=microphoneContext({allowsMicrophone:false});
  const result=await t.tools.test();assert.equal(result.code,'iframe_microphone_blocked');assert.equal(t.micCalls,0);assert.equal(t.tools.toggleBrowserVoice().code,'iframe_microphone_blocked');assert.equal(t.voiceStarts,0);t.tools.dispose();
});

test('missing backend key does not disable live browser voice or microphone diagnostics',async()=>{
  const t=microphoneContext();const health=await t.tools.checkBackend();assert.equal(health.configured,false);
  const statusCount=t.statuses.length;await t.tools.stopRecording({cancel:true});
  assert.equal(t.statuses.length,statusCount,'an idle reset must preserve useful microphone status');
  assert.equal(t.statuses.at(-1).code,'backend_not_configured');
  const record=await t.tools.startRecording();assert.equal(record.code,'backend_not_configured');assert.equal(t.micCalls,0);
  assert.equal(t.tools.toggleBrowserVoice().ok,true);assert.equal(t.voiceStarts,1);assert.equal((await t.tools.test()).ok,true);t.tools.dispose();
});

test('explicit recording stops its tracks before upload and routes exactly one transcript through the parser',async()=>{
  let t,uploads=0;
  t=microphoneContext({fetchImpl:async(url,init)=>{
    if(url.endsWith('/health'))return Response.json({service:'battlegrounds',configured:true,accessCodeRequired:false});
    uploads++;assert.equal(t.tools.recording,false);assert.ok(t.stopped>0);assert.ok(init.body.get('file').size>0);return Response.json({text:'Mage cast Blizzard'});
  }});
  assert.equal(t.micCalls,0);await t.tools.checkBackend();assert.equal(t.micCalls,0);
  assert.equal((await t.tools.startRecording()).code,'recording_started');t.tools._started-=1000;
  await t.tools.stopRecording();assert.equal(uploads,1);assert.deepEqual(t.transcripts,['Mage cast Blizzard']);assert.deepEqual(t.commands,['Mage cast Blizzard']);assert.equal(t.tools.recording,false);t.tools.dispose();
});

test('hiding the page cancels recordings and never uploads captured audio',async()=>{
  let uploads=0;const t=microphoneContext({fetchImpl:async()=>{uploads++;return Response.json({});}});
  t.tools.backendConfigured=true;t.tools.backend={accessCodeRequired:false};await t.tools.startRecording();
  t.root.document.hidden=true;t.listeners.get('visibilitychange')();await Promise.resolve();await Promise.resolve();
  assert.equal(t.tools.recording,false);assert.ok(t.stopped>0);assert.equal(uploads,0);assert.equal(t.commands.length,0);t.tools.dispose();
});

test('a permission response arriving after disposal is immediately released',async()=>{
  let resolve;const pending=new Promise(r=>{resolve=r;});
  const t=microphoneContext({getUserMedia:async()=>pending});
  const result=t.tools.test();await Promise.resolve();await Promise.resolve();t.tools.dispose();resolve(t.stream);await result;
  assert.equal(t.stopped,1);assert.equal(t.statuses.some(s=>s.code==='microphone_allowed'),false);
});
