/* Microphone diagnostics and an optional explicit-recording transcription path. */
(function(root) {
  'use strict';
  const WG=root.WG=root.WG||{};
  const MAX_SECONDS=12,MAX_BYTES=4*1024*1024;
  const PERMISSION_HELP='In Chrome, open this game directly, use the site-controls icon beside the address, and set Microphone to Allow. On a Mac, also allow Google Chrome in System Settings → Privacy & Security → Microphone, then reload. Managed browser settings may require your administrator.';
  const stopTracks=stream=>{try{stream?.getTracks().forEach(track=>track.stop());}catch{}};
  class MicrophoneTools {
    constructor(options={}) {
      this.voice=options.voice;
      this.onStatus=options.onStatus||(()=>{});
      this.onTranscript=options.onTranscript||(()=>{});
      this.onCommand=options.onCommand||((text)=>this.voice?.execute(text));
      this.getAccessCode=options.getAccessCode||(()=>this.accessCode||'');
      this.endpoint=options.endpoint||'/api/battlegrounds';
      this.accessCode='';this.recording=false;this.pending=false;this.transcribing=false;
      this.disposed=false;this.backendConfigured=null;this.backend=null;
      this.recorder=null;this.stream=null;this.request=null;this._timer=null;
      this._session=0;this._recordingPromise=null;this._finish=null;this._cancelled=false;
      this._hidden=()=>{if(root.document?.hidden){this.stopRecording({cancel:true});this.voice?.stop();}};
      this._pagehide=()=>this.dispose();
      root.document?.addEventListener('visibilitychange',this._hidden);
      root.addEventListener?.('pagehide',this._pagehide);
      if(this.voice) {
        this._originalVoiceState=this.voice.onState;
        this._voiceState=(state)=>{this._originalVoiceState?.(state);this.handleVoiceState(state);};
        this.voice.onState=this._voiceState;
      }
    }
    _status(state,message,ok=true,code='',extra={}) {
      const status={state,message,ok,code,recording:this.recording,backendConfigured:this.backendConfigured,...extra};
      if(!this.disposed)this.onStatus(status);
      return status;
    }
    _embedded(){try{return root.top!==root.self;}catch{return true;}}
    _preflight() {
      if(root.document?.hidden)return{code:'page_not_visible',message:'Return to the game tab before enabling the microphone.'};
      if(root.isSecureContext===false)return{code:'insecure_context',message:'Microphone access requires HTTPS or localhost. Open the museum game directly over HTTPS; a downloaded file or chat preview may not provide microphone access.'};
      const policy=root.document?.permissionsPolicy||root.document?.featurePolicy;
      try{if(policy?.allowsFeature&&!policy.allowsFeature('microphone'))return{code:'iframe_microphone_blocked',message:'This embedded player is not allowed to use the microphone. Open this game with “Open full screen”, or select its active painting in the museum, then enable voice there. Chrome’s site setting cannot override an iframe permission policy.'};}catch{}
      if(!root.navigator?.mediaDevices?.getUserMedia)return{code:'microphone_unavailable',message:'This browser cannot request microphone access here. Open the HTTPS game in a current browser, or use typed commands.'};
      return null;
    }
    _error(error) {
      const context=this._preflight();if(context)return context;
      const name=error?.name||'';
      if(['NotAllowedError','PermissionDeniedError','SecurityError'].includes(name))return{code:'microphone_denied',message:'Microphone access was blocked. '+PERMISSION_HELP+(this._embedded()?' If it still fails here, use Open full screen.':'')};
      if(['NotFoundError','DevicesNotFoundError','OverconstrainedError'].includes(name))return{code:'microphone_missing',message:'No usable microphone was found. Connect or enable an input device, choose it in Chrome’s Microphone settings, then try Test microphone.'};
      if(['NotReadableError','TrackStartError','AbortError'].includes(name))return{code:'microphone_busy',message:'The microphone could not be opened. Close other apps using it, check the system input device and permissions, then retry.'};
      return{code:'microphone_failed',message:'The microphone did not start. Use Test microphone to check access, or type your command. '+PERMISSION_HELP};
    }
    handleVoiceState(state) {
      if(this.disposed||state?.state!=='error')return;
      const message=String(state.message||'');
      if(/permission|denied|declined|not.allowed/i.test(message)) {
        const e=this._error({name:'NotAllowedError'});this._status('error',e.message,false,e.code);
      } else if(/connect|network|speech service/i.test(message)) {
        this._status('error','The browser speech service could not connect. '+(this.backendConfigured?'Use Record command to send one short recording for transcription, or type the order.':'Typed commands still work. Recorded transcription is not configured on this server.'),false,'browser_speech_network');
      } else if(/blocked|support|unavailable/i.test(message))this._status('error',message+(this.backendConfigured?' You can also use Record command.':' Typed commands remain available.'),false,'browser_speech_unavailable');
    }
    toggleBrowserVoice() {
      if(this.disposed)return{ok:false,message:'Microphone controls are closed.'};
      if(this.recording||this.pending||this.transcribing)this.stopRecording({cancel:true});
      if(this.voice?.listening||this.voice?.starting)return this.voice.stop();
      const issue=this._preflight();
      if(issue)return this._status('error',issue.message,false,issue.code);
      if(!this.voice?.supported)return this._status('unavailable','This browser does not provide live speech recognition. '+(this.backendConfigured?'Use Record command or type your order.':'Type an order; recorded transcription is not configured on this server.'),false,'speech_unsupported');
      return this.voice.start();
    }
    async test() {
      if(this.disposed)return{ok:false,message:'Microphone controls are closed.'};
      if(this.pending)return this._status('testing','A microphone permission request is already open. Choose Allow in that request, or close it.',false,'permission_pending');
      await this.stopRecording({cancel:true});this.voice?.stop();
      const issue=this._preflight();if(issue)return this._status('error',issue.message,false,issue.code);
      const session=++this._session;this.pending=true;
      this._status('testing','Checking microphone access. Choose Allow if your browser asks. No audio is recorded or sent.');
      let stream;
      try {
        stream=await root.navigator.mediaDevices.getUserMedia({audio:true,video:false});
        if(session!==this._session||this.disposed)return{ok:false,message:'Microphone check cancelled.'};
        return this._status('ready','Microphone access is allowed. The test has stopped the microphone without recording or uploading audio. You can now enable voice.',true,'microphone_allowed');
      } catch(error) {
        if(session!==this._session||this.disposed)return{ok:false,message:'Microphone check cancelled.'};
        const e=this._error(error);return this._status('error',e.message,false,e.code);
      } finally {stopTracks(stream);if(session===this._session)this.pending=false;}
    }
    async checkBackend() {
      if(this.disposed)return{configured:false};
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),6000);
      try {
        const response=await root.fetch(this.endpoint+'/health',{signal:controller.signal,cache:'no-store',credentials:'same-origin'});
        if(!response.ok)throw new Error('Unavailable');
        const data=await response.json();if(typeof data.configured!=='boolean'||data.service!=='battlegrounds')throw new Error('Invalid response');
        this.backend=data;this.backendConfigured=data.configured;
        this._status(data.configured?'ready':'unavailable',data.configured?'Recorded commands are available. Clicking Record command sends up to twelve seconds of microphone audio to this game’s OpenAI transcription service.':'Recorded transcription is not configured on this server. Browser voice, microphone testing and typed commands still work.',data.configured,data.configured?'backend_ready':'backend_not_configured',{backend:data});
        return data;
      } catch {
        this.backendConfigured=false;this.backend={configured:false,accessCodeRequired:false};
        this._status('unavailable','Recorded transcription is unavailable here. Open the game on Digital Pensieve to use its backend. Browser voice and typed commands are still available.',false,'backend_unreachable',{backend:this.backend});
        return this.backend;
      } finally {clearTimeout(timer);}
    }
    setAccessCode(code){this.accessCode=typeof code==='string'?code.slice(0,256):'';}
    async startRecording() {
      if(this.disposed)return{ok:false,message:'Microphone controls are closed.'};
      if(this.recording||this.pending||this.transcribing)return this._status(this.recording?'recording':'transcribing','Finish the current recording before starting another.',false,'recording_busy');
      const issue=this._preflight();if(issue)return this._status('error',issue.message,false,issue.code);
      if(typeof root.MediaRecorder!=='function')return this._status('unavailable','This browser does not support microphone recording. Use browser voice or type your order.',false,'recorder_unsupported');
      const session=++this._session;this.pending=true;
      if(this.backendConfigured===null)await this.checkBackend();
      if(this.disposed||session!==this._session)return{ok:false,message:'Recording cancelled.'};
      if(this.backendConfigured!==true){this.pending=false;return this._status('unavailable','Recorded transcription is not configured on this server. Use browser voice or typed commands.',false,'backend_not_configured');}
      if(this.backend?.accessCodeRequired&&!String(this.getAccessCode()||'').trim()){this.pending=false;return this._status('error','Enter the game access code before using recorded commands. Browser voice needs no access code.',false,'access_code_required');}
      this.voice?.stop();this._cancelled=false;
      this._status('testing','Requesting microphone access for one recorded command.');
      let stream;
      try {
        stream=await root.navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
        if(this.disposed||session!==this._session){stopTracks(stream);return{ok:false,message:'Recording cancelled.'};}
        this.stream=stream;this.pending=false;
        const preferred=['audio/webm;codecs=opus','audio/webm','audio/mp4','audio/ogg;codecs=opus'];
        const mime=preferred.find(type=>root.MediaRecorder.isTypeSupported?.(type));
        const recorder=this.recorder=new root.MediaRecorder(stream,mime?{mimeType:mime,audioBitsPerSecond:64000}:undefined);
        const chunks=[];let bytes=0;this._started=Date.now();
        let finish;this._recordingPromise=new Promise(resolve=>{finish=resolve;this._finish=resolve;});
        recorder.ondataavailable=event=>{
          if(this._cancelled||session!==this._session||!event.data?.size)return;
          bytes+=event.data.size;
          if(bytes>MAX_BYTES){this.stopRecording({cancel:true});this._status('error','The recording was too large and was discarded. Try a shorter command.',false,'recording_too_large');return;}
          chunks.push(event.data);
        };
        recorder.onerror=()=>{
          this.stopRecording({cancel:true});this._status('error','Recording failed and no audio was sent. Try browser voice or typed commands.',false,'recording_failed');
        };
        recorder.onstop=async()=>{
          if(this.recorder===recorder){this.recording=false;clearTimeout(this._timer);this._timer=null;}stopTracks(stream);if(this.stream===stream)this.stream=null;
          if(this._cancelled||this.disposed||session!==this._session){finish({ok:false,message:'Recording cancelled.'});if(this._finish===finish)this._finish=null;return;}
          const duration=Math.min(13000,Date.now()-this._started);
          const type=recorder.mimeType||chunks[0]?.type||'audio/webm';
          const blob=new Blob(chunks,{type});
          if(blob.size<16||duration<100){const result=this._status('error','That recording was empty. Speak a short command and try again.',false,'empty_audio');finish(result);if(this._finish===finish)this._finish=null;return;}
          const result=await this._transcribe(blob,duration,session);finish(result);if(this._finish===finish)this._finish=null;
        };
        recorder.start(250);this.recording=true;
        this._timer=setTimeout(()=>this.stopRecording(),MAX_SECONDS*1000);
        return this._status('recording','Recording your command. Click Stop & send when finished; recording stops after twelve seconds.',true,'recording_started');
      } catch(error) {
        stopTracks(stream);
        if(this.disposed||session!==this._session)return{ok:false,message:'Recording cancelled.'};
        this.pending=false;this.stream=null;this.recording=false;
        const e=this._error(error);return this._status('error',e.message,false,e.code);
      }
    }
    async _transcribe(blob,duration,session) {
      this.transcribing=true;const controller=this.request=new AbortController();
      const timer=setTimeout(()=>controller.abort(),31000);
      this._status('transcribing','Transcribing your recorded command. The microphone is now off.');
      try {
        const type=blob.type.split(';')[0],extension=/mp4/.test(type)?'mp4':/ogg/.test(type)?'ogg':/wav/.test(type)?'wav':'webm';
        const form=new FormData();form.append('file',blob,'command.'+extension);form.append('duration_ms',String(duration));
        const headers={},code=String(this.getAccessCode()||'').trim();if(code)headers['X-Battlegrounds-Access-Code']=code.slice(0,256);
        const response=await root.fetch(this.endpoint+'/transcribe',{method:'POST',headers,body:form,credentials:'same-origin',signal:controller.signal});
        let data;try{data=await response.json();}catch{throw new Error('The recording service returned an unreadable response.');}
        if(this.disposed||this._cancelled||session!==this._session)return{ok:false,message:'Recording cancelled.'};
        if(!response.ok)return this._status('error',typeof data.error==='string'?data.error.slice(0,500):'The recording service could not transcribe that command.',false,data.code||'transcription_failed');
        if(typeof data.text!=='string'||!data.text.trim()||data.text.length>600)return this._status('error','No usable short command was heard. Please try again or type it.',false,'empty_transcript');
        const text=data.text.trim();this.onTranscript(text);
        const result=this.onCommand(text);
        return this._status('ready',result?.message||'Heard: '+text,result?.ok!==false,'transcription_complete',{transcript:text});
      } catch(error) {
        if(this.disposed||this._cancelled||session!==this._session)return{ok:false,message:'Recording cancelled.'};
        return this._status('error',error?.name==='AbortError'?'Transcription timed out. Please use browser voice or typed commands.':'The recording service could not connect. Please use browser voice or typed commands.',false,'transcription_network');
      } finally {clearTimeout(timer);if(session===this._session)this.transcribing=false;if(this.request===controller)this.request=null;}
    }
    stopRecording({cancel=false}={}) {
      const hadActivity=this.recording||this.pending||this.transcribing||this.stream||this.request||(this.recorder&&this.recorder.state!=='inactive');
      if(cancel){this._cancelled=true;this._session++;this.pending=false;this.request?.abort();}
      clearTimeout(this._timer);this._timer=null;
      const recorder=this.recorder;
      if(recorder&&recorder.state!=='inactive') {try{recorder.stop();}catch{}}
      stopTracks(this.stream);this.stream=null;this.recording=false;
      if(cancel){this.transcribing=false;this._finish?.({ok:false,message:'Recording cancelled.'});this._finish=null;if(hadActivity)this._status('idle','Recording stopped. Unsent audio was discarded.',true,'recording_cancelled');}
      return this._recordingPromise||Promise.resolve({ok:true,message:'Microphone is off.'});
    }
    toggleRecording(){return this.recording?this.stopRecording():this.startRecording();}
    dispose() {
      if(this.disposed)return;
      this.stopRecording({cancel:true});this.voice?.stop();this.disposed=true;
      root.document?.removeEventListener('visibilitychange',this._hidden);
      root.removeEventListener?.('pagehide',this._pagehide);
      if(this.voice?.onState===this._voiceState)this.voice.onState=this._originalVoiceState;
    }
  }
  WG.MICROPHONE_HELP=PERMISSION_HELP;
  WG.MicrophoneTools=MicrophoneTools;
})(typeof window!=='undefined'?window:globalThis);
