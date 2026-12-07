/** Same-origin, bounded recording-to-text gateway. Microphone permission remains a browser decision. */
import { Buffer } from 'node:buffer';
export const BATTLEGROUNDS_API_PREFIX = '/api/battlegrounds';
export const DEFAULT_BATTLEGROUNDS_TRANSCRIPTION_MODEL = 'gpt-transcribe';
export const BATTLEGROUNDS_LIMITS = Object.freeze({
  audioBytes: 4 * 1024 * 1024,
  requestBytes: 4 * 1024 * 1024 + 65536,
  transcriptCharacters: 600,
  recordingSeconds: 12,
  timeoutMs: 28000,
  windowMs: 60000,
  perClient: 8,
  global: 40,
  maxClients: 128,
  concurrent: 3,
});
const TYPES = new Map([
  ['audio/webm', 'webm'], ['video/webm', 'webm'], ['audio/ogg', 'ogg'],
  ['audio/mp4', 'mp4'], ['video/mp4', 'mp4'], ['audio/x-m4a', 'm4a'],
  ['audio/wav', 'wav'], ['audio/x-wav', 'wav'], ['audio/wave', 'wav'],
  ['audio/mpeg', 'mp3'], ['audio/mp3', 'mp3'], ['audio/flac', 'flac'],
]);
const HEADERS = {'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff'};
class GameError extends Error {
  constructor(status, code, message) { super(message); this.status=status; this.code=code; }
}
const fail=(status, code, message)=>{throw new GameError(status,code,message);};
const secret=value=>typeof value==='string'?value.trim():'';
function response(data,status=200,extra={}) { return Response.json(data,{status,headers:{...HEADERS,...extra}}); }
function modelName(env) {
  const name=secret(env.BATTLEGROUNDS_TRANSCRIPTION_MODEL || env.OPENAI_TRANSCRIPTION_MODEL);
  return /^[a-zA-Z0-9_.:-]{1,90}$/.test(name)?name:DEFAULT_BATTLEGROUNDS_TRANSCRIPTION_MODEL;
}
function accessCode(env) { return secret(env.BATTLEGROUNDS_ACCESS_CODE || env.GAME_ACCESS_CODE); }
function codeEqual(a,b) {
  if(a.length>256 || b.length>256)return false;
  let difference=a.length^b.length;
  for(let i=0;i<256;i++)difference|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);
  return difference===0;
}
function ownOrigin(request,env) {
  const configured=secret(env.PUBLIC_BASE_URL);
  if(configured) {
    let url;try{url=new URL(configured);}catch{fail(503,'origin_configuration','The game backend origin is not configured correctly.');}
    const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    if(url.username||url.password||url.search||url.hash||url.pathname!=='/'||
      (url.protocol!=='https:'&&!(url.protocol==='http:'&&local))) fail(503,'origin_configuration','The game backend origin is not configured correctly.');
    return url.origin;
  }
  const app=secret(env.FLY_APP_NAME);
  if(app) {
    if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(app))fail(503,'origin_configuration','The game backend origin is not configured correctly.');
    return `https://${app}.fly.dev`;
  }
  // Never trust forwarded headers or the caller-supplied Origin as origin authority.
  return new URL(request.url).origin;
}
async function bytesLimited(source,limit,signal) {
  const length=source.headers.get('content-length');
  if(length&&Number(length)>limit)fail(413,'recording_too_large','Keep recordings under 4 MB and twelve seconds.');
  if(!source.body)return new Uint8Array();
  const reader=source.body.getReader(),chunks=[];let size=0;
  const abort=()=>{reader.cancel().catch(()=>{});};
  signal?.addEventListener('abort',abort,{once:true});
  try {
    while(true) {
      if(signal?.aborted)fail(504,'request_timeout','The recording request took too long. Please try again.');
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>limit){await reader.cancel();fail(413,'recording_too_large','Keep recordings under 4 MB and twelve seconds.');}
      chunks.push(value);
    }
    if(signal?.aborted)fail(504,'request_timeout','The recording request took too long. Please try again.');
  } finally {signal?.removeEventListener('abort',abort);reader.releaseLock();}
  const all=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength;}
  return all;
}
// Bun's FormData parser derives File.type from the filename rather than preserving
// the multipart Content-Type. Read the bounded part headers so Node and Bun apply
// the same validation. Audio bytes are never decoded as text.
function declaredAudioType(bytes,contentType) {
  const boundaryMatch=contentType.match(/^multipart\/form-data\s*;\s*boundary=(?:"([A-Za-z0-9'()+_,.\-/:=? ]{1,70})"|([A-Za-z0-9'()+_,.\-/:=?]{1,70}))\s*$/i);
  if(!boundaryMatch)fail(400,'invalid_audio_upload','That recording could not be read. Please record a new command.');
  const boundary=boundaryMatch[1]||boundaryMatch[2],body=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const opening=Buffer.from('--'+boundary+'\r\n'),separator=Buffer.from('\r\n--'+boundary);
  if(!body.subarray(0,opening.length).equals(opening))fail(400,'invalid_audio_upload','Send exactly one microphone recording.');
  let offset=opening.length,fileCount=0,type='',parts=0;
  while(offset<body.length) {
    if(++parts>2)fail(400,'invalid_audio_upload','Send exactly one microphone recording.');
    const headerEnd=body.indexOf('\r\n\r\n',offset);
    if(headerEnd<0||headerEnd-offset>8192)fail(400,'invalid_audio_upload','That recording could not be read. Please record a new command.');
    const headers=new Map();
    for(const line of body.toString('latin1',offset,headerEnd).split('\r\n')) {
      const match=line.match(/^([a-z0-9!#$%&'*+.^_`|~-]+):[ \t]*(.*)$/i);
      if(!match||headers.has(match[1].toLowerCase()))fail(400,'invalid_audio_upload','That recording could not be read. Please record a new command.');
      headers.set(match[1].toLowerCase(),match[2].trim());
    }
    const disposition=headers.get('content-disposition')||'';
    const name=disposition.match(/^form-data\s*;\s*name="(file|duration_ms)"(?:\s*;\s*filename="[^"\r\n]*")?\s*$/i)?.[1];
    if(!name)fail(400,'invalid_audio_upload','Send exactly one microphone recording.');
    if(name==='file'){fileCount++;type=(headers.get('content-type')||'').split(';')[0].trim().toLowerCase();}
    let next=headerEnd+4;
    do {
      next=body.indexOf(separator,next);
      if(next<0)fail(400,'invalid_audio_upload','That recording could not be read. Please record a new command.');
      offset=next+separator.length;
      const suffix=body.toString('latin1',offset,offset+2);
      if(suffix==='--') {
        const tail=body.subarray(offset+2);
        if((tail.length!==0&&!tail.equals(Buffer.from('\r\n')))||fileCount!==1)fail(400,'invalid_audio_upload','Send exactly one microphone recording.');
        return type;
      }
      if(suffix==='\r\n'){offset+=2;break;}
      next++;
    } while(true);
  }
  fail(400,'invalid_audio_upload','That recording could not be read. Please record a new command.');
}
function formatMatches(bytes,ext) {
  const s=(start,length)=>String.fromCharCode(...bytes.subarray(start,start+length));
  if(ext==='webm')return bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3;
  if(ext==='ogg')return s(0,4)==='OggS';
  if(ext==='wav')return s(0,4)==='RIFF'&&s(8,4)==='WAVE';
  if(ext==='mp4'||ext==='m4a')return s(4,4)==='ftyp';
  if(ext==='flac')return s(0,4)==='fLaC';
  return s(0,3)==='ID3'||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0);
}
function providerError(status) {
  if(status===429)return new GameError(429,'transcription_limit','The transcription service reached its usage limit. Browser voice and typed commands still work.');
  if(status===401||status===403)return new GameError(502,'transcription_credentials','The recording service could not authenticate. The site owner needs to check its OpenAI configuration.');
  if(status===400||status===404)return new GameError(502,'transcription_configuration','The recording service could not process that audio or model configuration. Try browser voice or typed commands.');
  return new GameError(502,'transcription_unavailable','The recording service is temporarily unavailable. Try browser voice or typed commands.');
}

/** Instance-level request caps, not a distributed quota or an OpenAI account budget. */
export function createBattlegroundsHandler({env=typeof process==='undefined'?{}:process.env,fetch:fetchImpl=globalThis.fetch,now=Date.now,timeoutMs=BATTLEGROUNDS_LIMITS.timeoutMs}={}) {
  let windowStart=null,admitted=0,inFlight=0;
  const clients=new Map(),busyClients=new Set();
  function claim(clientIp) {
    const time=now();
    if(windowStart===null||time<windowStart||time-windowStart>=BATTLEGROUNDS_LIMITS.windowMs){windowStart=time;admitted=0;clients.clear();}
    const key=typeof clientIp==='string'&&clientIp.length>0&&clientIp.length<=128?clientIp:'unknown';
    const count=clients.get(key)||0;
    const retryAfter=Math.max(1,Math.ceil((windowStart+BATTLEGROUNDS_LIMITS.windowMs-time)/1000));
    if(count>=BATTLEGROUNDS_LIMITS.perClient||admitted>=BATTLEGROUNDS_LIMITS.global||(!clients.has(key)&&clients.size>=BATTLEGROUNDS_LIMITS.maxClients))return{error:response({code:'recording_rate_limit',error:'Too many recorded commands. Wait a moment or use browser voice.'},429,{'Retry-After':String(retryAfter)})};
    if(inFlight>=BATTLEGROUNDS_LIMITS.concurrent||busyClients.has(key))return{error:response({code:'recording_busy',error:'A recording is already being processed. Please wait.'},429,{'Retry-After':'3'})};
    clients.set(key,count+1);admitted++;inFlight++;busyClients.add(key);
    return{release(){inFlight--;busyClients.delete(key);}};
  }
  const handler=async(request,{clientIp='unknown'}={})=>{
    const path=new URL(request.url).pathname;
    if(!path.startsWith(BATTLEGROUNDS_API_PREFIX+'/'))return null;
    const route=path.slice(BATTLEGROUNDS_API_PREFIX.length+1);
    if(route!=='health'&&route!=='transcribe')return response({code:'route_not_found',error:'Unknown battlegrounds endpoint.'},404);
    if(route==='health') {
      if(request.method!=='GET'&&request.method!=='HEAD')return response({code:'method_not_allowed',error:'Use GET for service status.'},405,{Allow:'GET, HEAD'});
      const data={service:'battlegrounds',configured:Boolean(secret(env.OPENAI_API_KEY)),accessCodeRequired:Boolean(accessCode(env)),model:modelName(env),maxRecordingSeconds:BATTLEGROUNDS_LIMITS.recordingSeconds,maxAudioBytes:BATTLEGROUNDS_LIMITS.audioBytes,browserVoiceAvailableWithoutBackend:true};
      if(request.method==='HEAD')return new Response(null,{status:200,headers:HEADERS});
      return response(data);
    }
    let slot,controller,timer;
    const abort=()=>controller?.abort();
    try {
      const origin=request.headers.get('origin');
      if(!origin||origin==='null'||origin!==ownOrigin(request,env))fail(403,'origin_not_allowed','Open the game directly on the museum website to use recorded commands.');
      if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...HEADERS,Allow:'POST, OPTIONS'}});
      if(request.method!=='POST')return response({code:'method_not_allowed',error:'Use POST for recorded commands.'},405,{Allow:'POST, OPTIONS'});
      const code=accessCode(env);
      if(code&&!codeEqual(code,secret(request.headers.get('x-battlegrounds-access-code'))))fail(401,'access_code_required','Enter the game access code to use recorded commands.');
      const key=secret(env.OPENAI_API_KEY);
      if(!key)fail(503,'transcription_not_configured','Recorded commands are not configured on this server yet. Browser voice and typed commands still work.');
      const contentType=request.headers.get('content-type')||'';
      if(!/^multipart\/form-data\s*;/i.test(contentType)||!contentType.includes('boundary='))fail(415,'invalid_audio_upload','Send a microphone recording as multipart form data.');
      slot=claim(clientIp);if(slot.error)return slot.error;
      controller=new AbortController();timer=setTimeout(()=>controller.abort(),Math.max(1,Math.min(timeoutMs,BATTLEGROUNDS_LIMITS.timeoutMs)));
      request.signal?.addEventListener('abort',abort,{once:true});if(request.signal?.aborted)controller.abort();
      const bytes=await bytesLimited(request,BATTLEGROUNDS_LIMITS.requestBytes,controller.signal);
      const type=declaredAudioType(bytes,contentType);
      let form;try{form=await new Response(bytes,{headers:{'content-type':contentType}}).formData();}catch{fail(400,'invalid_audio_upload','That recording could not be read. Please record a new command.');}
      if(form.getAll('file').length!==1||[...form.keys()].some(k=>k!=='file'&&k!=='duration_ms'))fail(400,'invalid_audio_upload','Send exactly one microphone recording.');
      const audio=form.get('file');
      if(!audio||typeof audio==='string'||typeof audio.arrayBuffer!=='function')fail(400,'missing_audio','No microphone recording was received.');
      if(audio.size<16)fail(400,'empty_audio','That recording was empty. Please speak and try again.');
      if(audio.size>BATTLEGROUNDS_LIMITS.audioBytes)fail(413,'recording_too_large','Keep recordings under 4 MB and twelve seconds.');
      const extension=TYPES.get(type);
      if(!extension)fail(415,'unsupported_audio','Use a WebM, MP4, Ogg, WAV, MP3, or FLAC recording.');
      const duration=form.get('duration_ms');
      if(duration!==null&&(form.getAll('duration_ms').length!==1||typeof duration!=='string'||!Number.isFinite(Number(duration))||Number(duration)<100||Number(duration)>13500))fail(400,'recording_duration','Record a command lasting no more than twelve seconds.');
      const audioBytes=new Uint8Array(await audio.arrayBuffer());
      if(!formatMatches(audioBytes,extension))fail(415,'invalid_audio_format','The audio format did not match the recording. Please record a new command.');
      const upload=new FormData();
      upload.set('file',new Blob([audioBytes],{type}),'command.'+extension);
      upload.set('model',modelName(env));upload.set('response_format','json');
      // Context helps uncommon spell names, but never supplies a command to execute.
      upload.set('prompt','A player is giving short commands in a fantasy strategy game. Names may include Arathi Basin, Warsong Gulch, Blacksmith, Lumber Mill, Gold Mine, Stables, Farm, Warrior, Paladin, Hunter, Rogue, Priest, Shaman, Mage, Warlock, Druid, Death Knight, Blizzard, Charge, and Divine Shield. Transcribe only speech that is actually present.');
      const upstream=await fetchImpl('https://api.openai.com/v1/audio/transcriptions',{method:'POST',headers:{Authorization:`Bearer ${key}`},body:upload,signal:controller.signal});
      if(!upstream.ok){try{await upstream.body?.cancel();}catch{}throw providerError(upstream.status);}
      let resultBytes;
      try{resultBytes=await bytesLimited(upstream,64*1024,controller.signal);}catch(error){if(error?.code==='recording_too_large')fail(502,'invalid_transcript','The transcription service returned an oversized response. Please try again.');throw error;}
      let result;try{result=JSON.parse(new TextDecoder().decode(resultBytes));}catch{fail(502,'invalid_transcript','The transcription service returned an unreadable response. Please try again.');}
      if(typeof result.text!=='string')fail(502,'invalid_transcript','The transcription service did not return text. Please try again.');
      const text=result.text.trim();
      if(!text)fail(422,'no_speech','No speech was found in that recording. Please try a short, clear command.');
      if(text.length>BATTLEGROUNDS_LIMITS.transcriptCharacters)fail(422,'command_too_long','That command was too long. Please give one short order.');
      return response({text,model:modelName(env)});
    } catch(error) {
      if(error instanceof GameError)return response({code:error.code,error:error.message},error.status);
      if(controller?.signal.aborted)return response({code:'transcription_timeout',error:'The recording request took too long. Please try browser voice or typed commands.'},504);
      return response({code:'transcription_unavailable',error:'Could not process the recording. Please try browser voice or typed commands.'},502);
    } finally {if(timer)clearTimeout(timer);request.signal?.removeEventListener('abort',abort);slot?.release?.();}
  };
  handler.getRateLimitStats=()=>({clients:clients.size,admitted,inFlight,windowStart});
  return handler;
}
