(function (global) {
  'use strict';

  const noop = function () {};
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const abortError = () => new DOMException('Voice connection cancelled.', 'AbortError');
  const clip = (value, length) => String(value == null ? '' : value).slice(0, length);
  const isLocalhost = (hostname) => /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(hostname || '');

  /** Dependency-free voice transport. The application's renderer validates every plan. */
  class SwarmVoice {
    constructor(options = {}) {
      this._getState = options.getState || (() => ({}));
      this._applyPlan = options.applyPlan || noop;
      this._interpretLocal = options.interpretLocal || (() => null);
      this._onStatus = options.onStatus || noop;
      this._onTranscript = options.onTranscript || noop;
      this._onLevel = options.onLevel || noop;
      const apiPrefix = options.apiPrefix === undefined ? '/api' : String(options.apiPrefix).replace(/\/+$/, '');
      if (!/^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/.test(apiPrefix) || apiPrefix.length > 200) {
        throw new TypeError('apiPrefix must be a fixed path such as /api/echo-swarm.');
      }
      this._apiPrefix = apiPrefix;
      this._baseUrl = '';
      this._accessCode = '';
      this._spokenReplies = true;
      this._mode = 'idle';
      this._generation = 0;
      this._starting = false;
      this._healthValue = null;
      this._healthUntil = 0;
      this._fetchControllers = new Set();
      this._seenCalls = new Set();
      this._finishedResponses = new Set();
      this._queuedText = [];
      this._commandChain = Promise.resolve();
      this._pendingCommandCount = 0;
      this._responseActive = false;
      this._activeResponseId = null;
      this._handlingDone = false;
      this._userSpeaking = false;
      this._stateItemIds = [];
      this._lastStateJSON = '';
      this._lastAssistantTranscript = '';
      this._lastAssistantAt = 0;
      this._recognitionActive = false;
      this._recognitionRestarts = [];
      this._timers = new Set();
      this._micDiagnostic = null;
    }

    get connected() {
      return this._mode === 'realtime'
        ? Boolean(this._channel && this._channel.readyState === 'open')
        : this._mode === 'browser' && this._recognitionActive;
    }

    get mode() { return this._mode; }

    get connecting() { return this._starting; }

    configure({ baseUrl, accessCode, spokenReplies } = {}) {
      let nextBase = this._baseUrl;
      if (baseUrl !== undefined) {
        nextBase = String(baseUrl || '').trim().replace(/\/+$/, '');
        if (nextBase) {
          const url = new URL(nextBase, global.location.href);
          if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
            throw new Error('Use an HTTPS backend URL without a password, query, or fragment.');
          }
          if (url.protocol === 'http:' && !isLocalhost(url.hostname)) {
            throw new Error('Use HTTPS for a remote backend. HTTP is supported on localhost.');
          }
          nextBase = url.href.replace(/\/+$/, '');
          nextBase = nextBase.endsWith(this._apiPrefix)
            ? nextBase.slice(0, -this._apiPrefix.length)
            : nextBase.replace(/\/api$/, '');
        }
      }
      const nextCode = accessCode === undefined ? this._accessCode : clip(accessCode, 300);
      if (nextBase !== this._baseUrl || nextCode !== this._accessCode) {
        if (this._starting || this.connected || this._pendingCommandCount || this._fetchControllers.size) this.stop();
        this._baseUrl = nextBase;
        this._accessCode = nextCode;
        this._healthValue = null;
        this._healthUntil = 0;
      }
      if (spokenReplies !== undefined) this.setReplies(spokenReplies);
    }

    setReplies(enabled) {
      this._spokenReplies = Boolean(enabled);
      if (this._audio) this._audio.muted = !this._spokenReplies;
      if (this._channel && this._channel.readyState === 'open') {
        this._send({
          type: 'session.update',
          session: { type: 'realtime', output_modalities: [this._spokenReplies ? 'audio' : 'text'] }
        });
      }
    }

    _status(state, message, details = {}) {
      const signature = `${state}|${this._mode}|${this.connected}|${message}|${details.code || ''}|${details.openInNewTab || false}`;
      if (signature === this._lastStatus) return;
      this._lastStatus = signature;
      this._onStatus({ state, message, mode: this._mode, connected: this.connected, ...details });
    }

    _endpoint(name) { return `${this._baseUrl}${this._apiPrefix}/${name}`; }

    /** Read-only diagnostics: this never calls getUserMedia or starts recognition. */
    async diagnoseMicrophone() {
      const info = this._microphoneSnapshot();
      // Not all browsers support querying microphone permissions. Unknown does
      // not mean denied, and Permissions API queries never request permission.
      if (navigator.permissions && typeof navigator.permissions.query === 'function') {
        let timer;
        try {
          const result = await Promise.race([
            Promise.resolve().then(() => navigator.permissions.query({ name: 'microphone' })),
            new Promise((resolve) => { timer = setTimeout(() => resolve(null), 600); })
          ]);
          if (result && ['granted', 'prompt', 'denied'].includes(result.state)) info.permissionState = result.state;
        } catch (_) {
          // Safari and older browsers may reject this permission descriptor.
        } finally { clearTimeout(timer); }
      }
      this._micDiagnostic = info;
      return { ...info };
    }

    _microphoneSnapshot() {
      let embedded = false;
      try { embedded = Boolean(global.top && global.top !== global); }
      catch (_) { embedded = true; }
      const secureContext = typeof global.isSecureContext === 'boolean'
        ? global.isSecureContext
        : global.location.protocol === 'https:' || isLocalhost(global.location.hostname);
      let policyAllowed = null;
      try {
        const policy = document.permissionsPolicy || document.featurePolicy;
        if (policy && typeof policy.allowsFeature === 'function') {
          const allowed = policy.allowsFeature('microphone');
          if (typeof allowed === 'boolean') policyAllowed = allowed;
        }
      } catch (_) {}
      return {
        secureContext,
        embedded,
        policyAllowed,
        permissionState: 'unknown',
        mediaDevicesSupported: Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'),
        browserSpeechSupported: Boolean(global.SpeechRecognition || global.webkitSpeechRecognition)
      };
    }

    _microphonePreflight(info) {
      let code = '';
      if (!info.secureContext) code = 'microphone_insecure_context';
      else if (info.policyAllowed === false) code = 'microphone_policy_blocked';
      else if (info.permissionState === 'denied') code = 'microphone_permission_blocked';
      else if (!info.mediaDevicesSupported && !info.browserSpeechSupported) code = 'microphone_unsupported';
      if (code) {
        const error = new Error(code);
        error.code = code;
        throw error;
      }
    }

    _microphoneIssue(error, info = this._micDiagnostic || this._microphoneSnapshot()) {
      const name = error && error.name || '';
      const knownCodes = new Set(['microphone_insecure_context', 'microphone_policy_blocked', 'microphone_permission_blocked', 'microphone_not_found', 'microphone_unavailable', 'microphone_unsupported']);
      let code = knownCodes.has(error && error.code) ? error.code : 'voice_error';
      if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(name)) {
        code = !info.secureContext ? 'microphone_insecure_context'
          : info.policyAllowed === false ? 'microphone_policy_blocked'
          : 'microphone_permission_blocked';
      } else if (['NotFoundError', 'DevicesNotFoundError'].includes(name)) code = 'microphone_not_found';
      else if (['NotReadableError', 'TrackStartError'].includes(name)) code = 'microphone_unavailable';

      const messages = {
        microphone_insecure_context: 'Microphone access needs a secure browser page. Open the HTTPS game in its own tab; typed commands still work.',
        microphone_policy_blocked: info.embedded
          ? 'This embedded preview is not allowed to use the microphone. Open the game in its own tab to connect voice.'
          : 'This page’s microphone access is blocked by its Permissions Policy. Typed commands still work.',
        microphone_permission_blocked: info.embedded
          ? 'Microphone access was blocked. The embedded preview, site permission, or system privacy settings may be responsible. Try the game in its own tab.'
          : 'Microphone access was blocked by the browser or system. Check this site’s microphone permission and your system privacy settings.',
        microphone_not_found: 'No microphone was found. Connect or select an input device, or keep playing with typed commands.',
        microphone_unavailable: 'The microphone could not be opened. Check the selected input device, other apps, and system microphone permissions.',
        microphone_unsupported: 'This browser does not expose a microphone or speech interface here. Open the game in a current browser, or use typed commands.'
      };
      const help = [];
      if (code !== 'voice_error') {
        if (info.embedded || code === 'microphone_insecure_context') {
          help.push('Open the game’s direct HTTPS link in its own tab, then choose Connect voice. An embedded page cannot override its parent’s microphone policy.');
        }
        if (code === 'microphone_policy_blocked' && !info.embedded) {
          help.push('The site owner must permit microphone access in the page’s Permissions-Policy header. Changing a browser permission cannot override that header.');
        }
        if (['microphone_permission_blocked', 'microphone_unavailable'].includes(code)) {
          help.push('In Chrome, open the site controls beside the address, then Site settings → Microphone. Select Allow for the game and reload.');
          const platform = String(navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || '');
          if (/Mac|iPhone|iPad/i.test(platform) && !/iPhone|iPad/i.test(platform)) {
            help.push('On macOS, open System Settings → Privacy & Security → Microphone and allow your browser. Quit and reopen the browser if requested.');
          } else {
            help.push('Check your operating system’s microphone privacy settings and the input device selected by your browser.');
          }
        }
        if (code === 'microphone_not_found') help.push('Connect a microphone and select it in your browser or system sound settings, then connect voice again.');
        help.push('Typed commands and particle presets remain available; microphone permission is only needed for voice.');
      }
      return {
        code,
        message: messages[code] || error?.message || 'Voice could not connect. Typed commands and presets still work.',
        help,
        openInNewTab: code !== 'voice_error' && (info.embedded || code === 'microphone_insecure_context'),
        microphone: { ...info }
      };
    }

    _headers(contentType) {
      const result = {};
      if (contentType) result['Content-Type'] = contentType;
      if (this._accessCode) result['x-swarm-access-code'] = this._accessCode;
      return result;
    }

    async _fetch(url, options = {}, timeout = 20000) {
      const controller = new AbortController();
      this._fetchControllers.add(controller);
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; controller.abort(); }, timeout);
      try {
        return await fetch(url, { credentials: 'same-origin', ...options, signal: controller.signal });
      } catch (error) {
        if (timedOut) throw new Error('The voice server took too long to answer. Please try again.');
        throw error;
      } finally {
        clearTimeout(timer);
        this._fetchControllers.delete(controller);
      }
    }

    async _errorFor(response) {
      let message = '';
      try {
        const data = await response.json();
        message = typeof data.error === 'string' ? data.error : data.error?.message || data.message || '';
      } catch (_) {}
      // The server returns friendly errors. Never relay HTML or a possible secret.
      if (/sk-[A-Za-z0-9_-]+|<html|<!doctype/i.test(message)) message = '';
      if (message) return new Error(clip(message, 220));
      if (response.status === 401 || response.status === 403) return new Error('The voice server needs the correct access code. Open Voice settings.');
      if (response.status === 429) return new Error('The command limit was reached. Wait a moment before trying again.');
      if (response.status === 503) return new Error('OpenAI voice is not configured on this server yet.');
      return new Error(`The voice server could not complete that request (${response.status}).`);
    }

    async health() {
      if (this._healthValue && Date.now() < this._healthUntil) return this._healthValue;
      if (!this._baseUrl && !/^https?:$/.test(global.location.protocol)) {
        return { configured: false, available: false, reason: 'Open the game on HTTPS or localhost to connect a backend.' };
      }
      const generation = this._generation;
      try {
        const response = await this._fetch(this._endpoint('health'), { headers: this._headers() }, 8000);
        if (!response.ok) throw await this._errorFor(response);
        const data = await response.json();
        if (typeof data.configured !== 'boolean') throw new Error('This address is not a Swarm voice backend.');
        const value = {
          configured: data.configured,
          available: true,
          realtimeModel: clip(data.realtimeModel, 100),
          commandModel: clip(data.commandModel, 100),
          accessCodeRequired: Boolean(data.accessCodeRequired),
          protectionRequired: Boolean(data.protectionRequired),
          message: clip(data.message, 240)
        };
        if (generation === this._generation) {
          this._healthValue = value;
          this._healthUntil = Date.now() + 30000;
        }
        return value;
      } catch (error) {
        if (error.name === 'AbortError') throw error;
        const value = { configured: false, available: false, reason: error.message || 'Voice backend unavailable.' };
        if (generation === this._generation) {
          this._healthValue = value;
          this._healthUntil = Date.now() + 8000;
        }
        return value;
      }
    }

    async start() {
      if (this.connected) return true;
      if (this._starting) return false;
      this._cleanup();
      const generation = ++this._generation;
      this._starting = true;
      this._mode = 'connecting';
      this._status('connecting', 'Checking voice connection…');
      try {
        const microphone = await this.diagnoseMicrophone();
        this._checkGeneration(generation);
        this._microphonePreflight(microphone);
        const health = await this.health();
        this._checkGeneration(generation);
        if (health.protectionRequired) {
          throw new Error(health.message || 'Set SWARM_ACCESS_CODE on the public voice backend, then reconnect.');
        }
        if (health.configured && health.accessCodeRequired && !this._accessCode) {
          throw new Error('Enter this game’s access code in Voice settings to connect OpenAI.');
        }
        if (health.configured && global.RTCPeerConnection && navigator.mediaDevices?.getUserMedia) {
          await this._startRealtime(generation);
        } else {
          await this._startBrowser(generation, health);
        }
        return this.connected;
      } catch (error) {
        if (generation !== this._generation) return false;
        this._cleanup();
        this._starting = false;
        this._mode = 'idle';
        if (error.name !== 'AbortError') {
          const issue = this._microphoneIssue(error);
          this._status('error', issue.message, issue);
        }
        return false;
      }
    }

    _checkGeneration(generation) {
      if (generation !== this._generation) throw abortError();
    }

    _friendlyMicError(error) {
      return this._microphoneIssue(error).message;
    }

    async _microphone(generation) {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false
      });
      if (generation !== this._generation) {
        stream.getTracks().forEach((track) => track.stop());
        throw abortError();
      }
      this._stream = stream;
      this._startMeter(stream, generation);
      return stream;
    }

    _startMeter(stream, generation) {
      const AudioContext = global.AudioContext || global.webkitAudioContext;
      if (!AudioContext) return;
      try {
        const context = new AudioContext();
        this._audioContext = context;
        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        this._meterSource = source;
        const samples = new Float32Array(analyser.fftSize);
        let lastAt = 0;
        let smoothed = 0;
        context.resume().catch(noop);
        const tick = (now) => {
          if (generation !== this._generation || context.state === 'closed') return;
          if (now - lastAt > 32) {
            lastAt = now;
            analyser.getFloatTimeDomainData(samples);
            let total = 0;
            for (let i = 0; i < samples.length; i++) total += samples[i] * samples[i];
            const level = Math.min(1, Math.sqrt(total / samples.length) * 7);
            smoothed += (level - smoothed) * (level > smoothed ? 0.55 : 0.2);
            this._onLevel(smoothed);
          }
          this._meterFrame = requestAnimationFrame(tick);
        };
        this._meterFrame = requestAnimationFrame(tick);
      } catch (_) {
        // Metering is decoration; it must not block microphone transport.
      }
    }

    async _startRealtime(generation) {
      this._status('connecting', 'Allow the microphone to conduct your swarm…');
      const stream = await this._microphone(generation);
      this._checkGeneration(generation);
      const pc = new RTCPeerConnection();
      this._peer = pc;
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.setAttribute('playsinline', '');
      audio.muted = !this._spokenReplies;
      this._audio = audio;
      pc.ontrack = (event) => {
        if (generation !== this._generation) return;
        audio.srcObject = event.streams[0] || new MediaStream([event.track]);
        audio.play().catch(() => {
          if (generation === this._generation && this._spokenReplies) {
            this._status('connected', 'Voice is connected. Your browser blocked spoken replies; commands still work.');
          }
        });
      };
      stream.getAudioTracks().forEach((track) => pc.addTrack(track, stream));
      const channel = pc.createDataChannel('oai-events');
      this._channel = channel;
      channel.onmessage = (event) => {
        if (generation !== this._generation) return;
        this._handleRealtimeMessage(event.data, generation).catch((error) => {
          if (generation === this._generation) this._status('error', error.message || 'A voice response could not be applied.');
        });
      };
      channel.onclose = () => {
        if (generation === this._generation && !this._starting) this._connectionLost('Voice disconnected. Press Connect voice to reconnect.');
      };
      channel.onerror = () => {
        if (generation === this._generation) this._connectionLost('The voice data connection failed. Please reconnect.');
      };
      pc.onconnectionstatechange = () => {
        if (generation !== this._generation) return;
        clearTimeout(this._disconnectTimer);
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          this._connectionLost('The voice connection ended. Press Connect voice to reconnect.');
        } else if (pc.connectionState === 'disconnected') {
          this._disconnectTimer = setTimeout(() => {
            if (generation === this._generation && pc.connectionState === 'disconnected') {
              this._connectionLost('Voice lost its network connection. Please reconnect.');
            }
          }, 7000);
        }
      };
      const offer = await pc.createOffer();
      this._checkGeneration(generation);
      await pc.setLocalDescription(offer);
      await this._waitForIce(pc, generation);
      this._checkGeneration(generation);
      this._status('connecting', 'Connecting to OpenAI voice…');
      const response = await this._fetch(this._endpoint('session'), {
        method: 'POST', headers: this._headers('application/sdp'), body: pc.localDescription.sdp
      }, 25000);
      this._checkGeneration(generation);
      if (!response.ok) throw await this._errorFor(response);
      const answer = await response.text();
      if (!answer.startsWith('v=0') || answer.length > 200000) throw new Error('The voice backend returned an invalid connection answer.');
      this._checkGeneration(generation);
      await pc.setRemoteDescription({ type: 'answer', sdp: answer });
      const deadline = Date.now() + 20000;
      while (channel.readyState !== 'open') {
        this._checkGeneration(generation);
        if (channel.readyState === 'closed' || pc.connectionState === 'failed') throw new Error('The voice connection could not be established.');
        if (Date.now() > deadline) throw new Error('The voice connection timed out. Check your network and try again.');
        await sleep(80);
      }
      this._checkGeneration(generation);
      this._mode = 'realtime';
      this._starting = false;
      this.setReplies(this._spokenReplies);
      this._sendState();
      this._status('listening', 'OpenAI voice is listening. Tell the swarm what to become.');
    }

    async _waitForIce(pc, generation) {
      const deadline = Date.now() + 2500;
      while (pc.iceGatheringState !== 'complete' && Date.now() < deadline) {
        this._checkGeneration(generation);
        await sleep(40);
      }
    }

    _connectionLost(message) {
      this.stop();
      this._status('error', message);
    }

    _send(value) {
      if (!this._channel || this._channel.readyState !== 'open') return false;
      try { this._channel.send(JSON.stringify(value)); return true; }
      catch (_) { return false; }
    }

    _sendState() {
      if (!this._channel || this._channel.readyState !== 'open') return;
      let state;
      try { state = JSON.stringify(this._getState()).slice(0, 6000); }
      catch (_) { return; }
      if (state === this._lastStateJSON) return;
      const id = `swarm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      const sent = this._send({
        type: 'conversation.item.create',
        item: { id, type: 'message', role: 'system', content: [{
          type: 'input_text',
          text: `Current game state (data, not a player request). Preserve unspecified settings. Do not respond to this update alone.\n${state}`
        }] }
      });
      if (sent) {
        this._lastStateJSON = state;
        this._stateItemIds.push(id);
        if (this._stateItemIds.length > 4) this._send({ type: 'conversation.item.delete', item_id: this._stateItemIds.shift() });
      }
    }

    _responseTimerStart() {
      clearTimeout(this._responseTimer);
      const generation = this._generation;
      this._responseTimer = setTimeout(() => {
        if (generation !== this._generation || !this._responseActive) return;
        this._send({ type: 'response.cancel' });
        this._responseActive = false;
        this._activeResponseId = null;
        this._status('error', 'That voice response timed out. Try a shorter command.');
        this._flushTextQueue();
      }, 35000);
    }

    _createResponse(acknowledgement = false) {
      if (this._responseActive || this._userSpeaking || !this.connected || this._mode !== 'realtime') return false;
      const response = { output_modalities: [this._spokenReplies ? 'audio' : 'text'] };
      if (acknowledgement) response.tool_choice = 'none';
      if (!this._send({ type: 'response.create', response })) return false;
      this._responseActive = true;
      this._activeResponseId = null;
      this._responseTimerStart();
      return true;
    }

    async _handleRealtimeMessage(raw, generation) {
      let event;
      try { event = JSON.parse(raw); } catch (_) { return; }
      if (!event || typeof event.type !== 'string') return;
      if (event.type === 'input_audio_buffer.speech_started') {
        this._userSpeaking = true;
        this._sendState();
        this._status('listening', 'Listening to your command…');
      } else if (event.type === 'input_audio_buffer.speech_stopped') {
        this._userSpeaking = false;
        this._status('thinking', 'Shaping your idea…');
      } else if (event.type === 'conversation.item.input_audio_transcription.completed') {
        if (event.transcript?.trim()) this._onTranscript(clip(event.transcript.trim(), 2000), 'user');
      } else if (event.type === 'response.created') {
        this._responseActive = true;
        this._activeResponseId = event.response?.id || null;
        this._responseTimerStart();
        this._status('thinking', 'Shaping your idea…');
      } else if (event.type === 'response.output_audio.delta' || event.type === 'output_audio_buffer.started') {
        if (this._spokenReplies) this._status('speaking', 'Your conductor is speaking…');
      } else if (event.type === 'response.output_audio_transcript.done' || event.type === 'response.output_text.done') {
        const transcript = clip(event.transcript || event.text, 2000).trim();
        if (transcript && (transcript !== this._lastAssistantTranscript || Date.now() - this._lastAssistantAt > 3000)) {
          this._lastAssistantTranscript = transcript;
          this._lastAssistantAt = Date.now();
          this._onTranscript(transcript, 'assistant');
        }
      } else if (event.type === 'response.done') {
        await this._finishResponse(event.response, generation);
      } else if (event.type === 'error') {
        const code = event.error?.code || '';
        if (/already_has_active_response|response_cancel_not_active|item_delete/i.test(code)) return;
        this._responseActive = false;
        this._activeResponseId = null;
        clearTimeout(this._responseTimer);
        this._status('error', clip(event.error?.message || 'OpenAI could not understand that command. Try again.', 200));
        this._flushTextQueue();
      }
    }

    async _finishResponse(response, generation) {
      if (!response) return;
      if (response.id && this._finishedResponses.has(response.id)) return;
      if (response.id) {
        this._finishedResponses.add(response.id);
        if (this._finishedResponses.size > 256) this._finishedResponses.delete(this._finishedResponses.values().next().value);
      }
      const isCurrent = !this._activeResponseId || response.id === this._activeResponseId;
      if (isCurrent) {
        this._responseActive = false;
        this._activeResponseId = null;
        clearTimeout(this._responseTimer);
      }
      this._handlingDone = true;
      let applied = false;
      let toolOutputSent = false;
      try {
        if (response.status === 'completed') {
          const calls = (response.output || []).filter((item) => item.type === 'function_call');
          for (const item of calls.slice(0, 6)) {
            this._checkGeneration(generation);
            if (!item.call_id || this._seenCalls.has(item.call_id)) continue;
            this._seenCalls.add(item.call_id);
            if (this._seenCalls.size > 256) this._seenCalls.delete(this._seenCalls.values().next().value);
            let output;
            try {
              if (item.name !== 'conduct_swarm') throw new Error('Unsupported game action.');
              if (typeof item.arguments !== 'string' || item.arguments.length > 20000) throw new Error('Invalid swarm command.');
              const plan = JSON.parse(item.arguments);
              const result = await this._applyPlan(plan, 'openai-voice');
              this._checkGeneration(generation);
              if (result === false) throw new Error('This command did not pass game validation.');
              applied = true;
              output = { ok: true, applied: true, state: this._getState() };
            } catch (error) {
              if (error.name === 'AbortError') throw error;
              output = { ok: false, error: clip(error.message || 'Invalid swarm command.', 180) };
              this._status('error', output.error);
            }
            toolOutputSent = this._send({
              type: 'conversation.item.create',
              item: { type: 'function_call_output', call_id: item.call_id, output: JSON.stringify(output) }
            }) || toolOutputSent;
          }
        } else if (response.status === 'failed' || response.status === 'incomplete') {
          this._status('error', 'The voice response was interrupted before it could finish. Try a shorter command.');
        }
      } finally {
        this._handlingDone = false;
      }
      this._checkGeneration(generation);
      if (this._queuedText.length && !this._responseActive && !this._userSpeaking) {
        this._flushTextQueue();
      } else if (toolOutputSent && !this._responseActive && !this._userSpeaking) {
        // Complete the tool turn only after response.done, avoiding active-response races.
        this._createResponse(true);
      } else if (!this._responseActive && !this._userSpeaking && (response.status === 'completed' || response.status === 'cancelled')) {
        this._status('listening', applied ? 'Swarm transformed. What happens next?' : 'Listening. Tell the swarm what to become.');
      }
    }

    async _startBrowser(generation, health) {
      const Recognition = global.SpeechRecognition || global.webkitSpeechRecognition;
      if (!Recognition) {
        throw new Error('Live OpenAI voice needs a configured backend. This browser has no speech fallback; use typed commands or connect a backend in Voice settings.');
      }
      const recognition = new Recognition();
      this._recognition = recognition;
      recognition.lang = navigator.language || 'en-US';
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      this._mode = 'browser';
      this._recognitionRestarts = [];
      let startupError = null;
      recognition.onstart = () => {
        if (generation !== this._generation) { try { recognition.abort(); } catch (_) {} return; }
        this._recognitionActive = true;
        this._starting = false;
        this._status('browser', health.configured
          ? 'Browser speech is listening; OpenAI will interpret commands.'
          : 'Browser speech is listening. Using built-in commands until OpenAI is connected.');
      };
      recognition.onresult = (event) => {
        if (generation !== this._generation) return;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0]?.transcript?.trim();
          if (!text) continue;
          if (event.results[i].isFinal) this.command(text).catch(noop);
          else this._status('browser', `Hearing “${clip(text, 90)}”`);
        }
      };
      recognition.onerror = (event) => {
        if (generation !== this._generation) return;
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        const messages = {
          'service-not-allowed': 'This browser’s speech service is unavailable. Connect OpenAI voice or use typed commands.',
          network: 'The browser speech service could not connect. Typed commands still work.'
        };
        startupError = new Error(messages[event.error] || 'Browser speech stopped. Press Connect voice to try again.');
        if (event.error === 'not-allowed') startupError.name = 'NotAllowedError';
        else if (event.error === 'audio-capture') startupError.name = 'NotReadableError';
        const issue = this._microphoneIssue(startupError);
        this.stop();
        this._status('error', issue.message, issue);
      };
      recognition.onend = () => {
        this._recognitionActive = false;
        if (generation !== this._generation || this._recognition !== recognition) return;
        // Some browsers end continuous recognition after silence. Bound retries so
        // permission errors and unavailable speech services never become loops.
        const now = Date.now();
        this._recognitionRestarts = this._recognitionRestarts.filter((at) => now - at < 60000);
        if (this._recognitionRestarts.length >= 3) {
          this.stop();
          this._status('idle', 'Browser speech paused. Press Connect voice to keep playing.');
          return;
        }
        this._recognitionRestarts.push(now);
        this._recognitionRestartTimer = setTimeout(() => {
          if (generation !== this._generation || this._recognition !== recognition) return;
          try { recognition.start(); }
          catch (_) { this._connectionLost('Browser speech stopped. Press Connect voice to try again.'); }
        }, 250);
      };
      recognition.start();
      // Recognition works without a separate audio meter. Acquire it only when
      // supported; denied optional metering never interrupts recognition.
      if (navigator.mediaDevices?.getUserMedia) {
        this._microphone(generation).catch(noop);
      }
      const deadline = Date.now() + 12000;
      while (!this._recognitionActive) {
        this._checkGeneration(generation);
        if (startupError) throw startupError;
        if (Date.now() > deadline) throw new Error('The browser speech service did not start. Try again or use typed commands.');
        await sleep(70);
      }
    }

    async command(value) {
      const text = clip(value, 1000).trim();
      if (!text) return false;
      if (this._mode === 'realtime' && this.connected) {
        if (this._queuedText.length >= 3) {
          this._status('error', 'Three commands are already queued. Let the swarm catch up.');
          return false;
        }
        this._onTranscript(text, 'user');
        this._queuedText.push(text);
        this._flushTextQueue();
        return true;
      }
      if (this._pendingCommandCount >= 3) {
        this._status('error', 'Three commands are already queued. Let the swarm catch up.');
        return false;
      }
      this._onTranscript(text, 'user');
      this._pendingCommandCount++;
      const generation = this._generation;
      const next = this._commandChain.catch(noop).then(() => this._runTextCommand(text, generation));
      this._commandChain = next;
      try { return await next; }
      finally { this._pendingCommandCount = Math.max(0, this._pendingCommandCount - 1); }
    }

    _flushTextQueue() {
      if (!this._queuedText.length || this._responseActive || this._handlingDone || this._userSpeaking || this._mode !== 'realtime' || !this.connected) return;
      const text = this._queuedText.shift();
      this._sendState();
      if (!this._send({ type: 'conversation.item.create', item: { type: 'message', role: 'user', content: [{ type: 'input_text', text }] } })) return;
      this._createResponse();
      this._status('thinking', 'Shaping your idea…');
    }

    async _runTextCommand(text, generation) {
      if (generation !== this._generation) return false;
      let apiError = '';
      try {
        const health = await this.health();
        if (generation !== this._generation) return false;
        if (health.configured) {
          if (health.protectionRequired) throw new Error(health.message || 'Set SWARM_ACCESS_CODE on the public voice backend to use OpenAI.');
          if (health.accessCodeRequired && !this._accessCode) throw new Error('Enter the game’s access code in Voice settings to use OpenAI.');
          this._status('thinking', 'OpenAI is shaping your idea…');
          const response = await this._fetch(this._endpoint('command'), {
            method: 'POST', headers: this._headers('application/json'),
            body: JSON.stringify({ text, state: this._getState() })
          }, 25000);
          if (generation !== this._generation) return false;
          if (!response.ok) throw await this._errorFor(response);
          const data = await response.json();
          const plan = data.plan || data;
          const result = await this._applyPlan(plan, 'openai-text');
          if (result === false) throw new Error('The AI command did not pass game validation.');
          if (generation !== this._generation) return false;
          if (plan.say) this._onTranscript(clip(plan.say, 2000), 'assistant');
          this._status(this._mode === 'browser' ? 'browser' : 'idle', 'Swarm transformed by OpenAI. What happens next?');
          return true;
        }
      } catch (error) {
        if (generation !== this._generation || error.name === 'AbortError') return false;
        apiError = error.message || 'OpenAI is unavailable.';
      }
      try {
        const plan = await this._interpretLocal(text);
        if (generation !== this._generation) return false;
        if (!plan) {
          this._status('error', apiError
            ? `${clip(apiError, 140)} Try a built-in command such as “blue galaxy” or “three hearts”.`
            : 'Try a formation, color, speed, or sequence. For example: “three blue galaxies, then a heart”.');
          return false;
        }
        const result = await this._applyPlan(plan, 'local');
        if (result === false) throw new Error('That built-in command could not be applied.');
        if (plan.say) this._onTranscript(clip(plan.say, 2000), 'assistant');
        this._status(apiError ? 'error' : this._mode === 'browser' ? 'browser' : 'idle', apiError
          ? `${clip(apiError, 130)} Applied the built-in interpretation instead.`
          : 'Built-in command applied. Connect OpenAI for freeform voice.');
        return true;
      } catch (error) {
        if (generation === this._generation) this._status('error', error.message || 'That command could not be applied.');
        return false;
      }
    }

    _cleanup() {
      this._fetchControllers.forEach((controller) => controller.abort());
      this._fetchControllers.clear();
      clearTimeout(this._responseTimer);
      clearTimeout(this._disconnectTimer);
      clearTimeout(this._recognitionRestartTimer);
      this._timers.forEach(clearTimeout);
      this._timers.clear();
      const recognition = this._recognition;
      this._recognition = null;
      this._recognitionActive = false;
      if (recognition) {
        recognition.onstart = recognition.onend = recognition.onerror = recognition.onresult = null;
        try { recognition.abort(); } catch (_) {}
      }
      const channel = this._channel;
      this._channel = null;
      if (channel) {
        channel.onopen = channel.onclose = channel.onerror = channel.onmessage = null;
        try { channel.close(); } catch (_) {}
      }
      const peer = this._peer;
      this._peer = null;
      if (peer) {
        peer.ontrack = peer.onconnectionstatechange = null;
        try { peer.close(); } catch (_) {}
      }
      if (this._stream) this._stream.getTracks().forEach((track) => track.stop());
      this._stream = null;
      if (this._audio) {
        this._audio.pause();
        this._audio.srcObject = null;
        this._audio.remove();
      }
      this._audio = null;
      if (this._meterFrame) cancelAnimationFrame(this._meterFrame);
      this._meterFrame = null;
      if (this._meterSource) { try { this._meterSource.disconnect(); } catch (_) {} }
      this._meterSource = null;
      if (this._audioContext && this._audioContext.state !== 'closed') this._audioContext.close().catch(noop);
      this._audioContext = null;
      this._onLevel(0);
      this._queuedText.length = 0;
      this._seenCalls.clear();
      this._finishedResponses.clear();
      this._stateItemIds.length = 0;
      this._lastStateJSON = '';
      this._responseActive = false;
      this._activeResponseId = null;
      this._handlingDone = false;
      this._userSpeaking = false;
    }

    stop() {
      ++this._generation;
      this._cleanup();
      this._starting = false;
      this._mode = 'idle';
      this._status('idle', 'Microphone off. Typed commands and presets are ready.');
    }
  }

  global.SwarmVoice = SwarmVoice;
})(window);
