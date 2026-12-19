// Optional browser speech input. The host supplies command parsing and visible status.
// No microphone capture begins until toggle() is called from a user action.
export function createVoice({ onCommand = () => {}, onStatus = () => {} } = {}) {
  const Recognition = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition;
  const supported = Boolean(Recognition);
  let recognition = null;
  let wanted = false;
  let active = false;
  let starting = false;
  let disposed = false;
  let timer = null;
  let errors = 0;
  let retryDelay = 450;
  let lastTranscript = '';
  let lastTranscriptAt = 0;
  const recentStarts = [];

  function status(state, text) {
    if (!disposed) onStatus({ state, text });
  }

  function clearTimer() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function fail(text) {
    wanted = false;
    active = false;
    starting = false;
    clearTimer();
    try { recognition?.abort(); } catch { /* Recognition already stopped. */ }
    status('error', text);
  }

  function buildRecognition() {
    recognition = new Recognition();
    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (!wanted || disposed) {
        try { recognition.abort(); } catch { /* Stale start. */ }
        return;
      }
      starting = false;
      active = true;
      status('listening', 'Listening — say an arte name, “heal”, or “unison”.');
    };

    recognition.onresult = (event) => {
      if (!wanted || disposed) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result.isFinal) continue;
        const transcript = String(result[0]?.transcript || '').trim().slice(0, 240);
        if (!transcript) continue;
        const now = Date.now();
        if (transcript === lastTranscript && now - lastTranscriptAt < 600) continue;
        lastTranscript = transcript;
        lastTranscriptAt = now;
        errors = 0;
        retryDelay = 450;
        onCommand(transcript);
      }
    };

    recognition.onerror = (event) => {
      if (!wanted || disposed) return;
      const code = event.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        fail('Microphone access is blocked. Open the game in its own tab and allow microphone access in the site controls. You can also type commands.');
      } else if (code === 'audio-capture') {
        fail('No microphone is available. Check your input device, then try again, or type a command.');
      } else if (code === 'language-not-supported') {
        fail('This browser’s speech service does not support English recognition. Use typed commands or another supported browser.');
      } else if (code === 'aborted') {
        // An abort may be caused by a browser interruption; onend decides whether to retry.
        retryDelay = 700;
      } else {
        errors++;
        if (errors >= 3) {
          fail(code === 'network'
            ? 'The browser’s speech service could not connect. Voice is off; try again later or type your incantation.'
            : 'No speech was recognized after several attempts. Voice is off; tap the microphone to try again or type your incantation.');
          return;
        }
        retryDelay = Math.min(2400, 600 * 2 ** (errors - 1));
        status('starting', code === 'network'
          ? 'Reconnecting to the browser’s speech service…'
          : 'Still listening for your incantation…');
      }
    };

    recognition.onend = () => {
      active = false;
      starting = false;
      if (!wanted || disposed) return;
      clearTimer();
      status('starting', 'Reconnecting voice…');
      timer = setTimeout(() => {
        timer = null;
        startAttempt();
      }, retryDelay);
    };
  }

  function startAttempt() {
    if (!wanted || disposed || active || starting) return;
    const now = Date.now();
    while (recentStarts.length && now - recentStarts[0] > 30000) recentStarts.shift();
    if (recentStarts.length >= 6) {
      fail('The speech service keeps disconnecting. Voice is off; try again in a moment or type your command.');
      return;
    }
    try {
      if (!recognition) buildRecognition();
      recentStarts.push(now);
      starting = true;
      status('starting', 'Starting voice — allow microphone access if asked.');
      recognition.start();
    } catch (error) {
      starting = false;
      if (error?.name === 'InvalidStateError') {
        // Treat an already-running service as active, without making a second request.
        active = true;
        status('listening', 'Listening — say an arte name, “heal”, or “unison”.');
      } else {
        fail('Voice could not start. Open this game in its own tab, check microphone permissions, or use typed commands.');
      }
    }
  }

  function stop() {
    wanted = false;
    active = false;
    starting = false;
    clearTimer();
    try { recognition?.abort(); } catch { /* Already stopped. */ }
    status('idle', 'Voice is off. Type an incantation or tap the microphone.');
  }

  function toggle() {
    if (disposed) return false;
    if (!supported) {
      status('unsupported', 'Voice recognition is unavailable in this browser. All spells work with typed commands, buttons, and keyboard controls.');
      return false;
    }
    if (wanted || active || starting) {
      stop();
      return false;
    }
    wanted = true;
    errors = 0;
    retryDelay = 450;
    recentStarts.length = 0;
    startAttempt();
    return wanted;
  }

  function dispose() {
    stop();
    disposed = true;
    if (recognition) {
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
    }
    recognition = null;
  }

  return {
    supported,
    get listening() { return active; },
    toggle,
    stop,
    dispose,
  };
}
