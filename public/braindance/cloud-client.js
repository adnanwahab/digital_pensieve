// Browser side of the optional authenticated reconstruction service.
// Provider credentials never enter this module. The case access token stays in memory.
const MAX_RESULT_BYTES = 80 * 1024 * 1024;
const TERMINAL = new Set(['ready', 'partial', 'failed', 'cancelled']);
const TRUSTED_PRIVATE_STUDIO_ORIGIN = 'https://braindance-room-investigator.shel-bernstein123.chatgpt.site';

export function normalizePrivateStudioURL(value) {
  if (typeof value !== 'string') throw new Error('The private GPU studio link is unavailable.');
  const url = new URL(value);
  if (url.origin !== TRUSTED_PRIVATE_STUDIO_ORIGIN || url.protocol !== 'https:'
      || url.pathname !== '/' || url.username || url.password || url.search || url.hash) {
    throw new Error('The configured private GPU studio link is not trusted.');
  }
  return `${TRUSTED_PRIVATE_STUDIO_ORIGIN}/`;
}

// The badge reflects an authenticated capabilities response, never a claim that
// an expensive GPU is currently running. Log only an allowlisted summary.
export function createModalConnectionIndicator(element, log = (...args) => console.info(...args)) {
  let verifiedModalConnection = false;
  return (phase, capabilities = null) => {
    const verified = phase === 'connected' && capabilities?.configured === true && capabilities.workerProvider === 'modal';
    const labels = {
      disconnected: 'Modal not connected', checking: 'Checking GPU service…',
      unavailable: 'Modal unavailable', 'authentication-required': 'GPU authentication required',
    };
    const label = verified ? 'Modal connected'
      : phase === 'connected' && capabilities?.configured === true ? 'GPU service connected'
      : labels[phase] || labels.disconnected;
    if (element) {
      element.textContent = label;
      element.dataset.connectionState = verified ? 'connected'
        : phase === 'connected' ? (capabilities?.configured === true ? 'service-connected' : 'disconnected') : phase;
      element.title = verified
        ? 'Authenticated Modal service connection. This does not mean a GPU worker is running.'
        : 'Connection status only. GPU work starts after an explicit session or reconstruction request.';
    }
    if (verified && !verifiedModalConnection) {
      const integer = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
      log('Braindance: Modal connected', {
        provider: 'modal',
        maxRunningWorkers: integer(capabilities.maxRunningWorkers),
        idleWindowSeconds: integer(capabilities.idleWindowSeconds),
      });
    }
    // A repeated readiness check is not a new connection unless one failed or
    // the page disconnected in between. Pending checks do not create log spam.
    if (phase !== 'checking') verifiedModalConnection = verified;
  };
}

export function normalizeEndpoint(value) {
  const url = new URL(value);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) throw new Error('Use an HTTPS service URL. HTTP is supported only on localhost.');
  if (url.username || url.password || url.search || url.hash) throw new Error('Use the service URL without credentials, a query, or a fragment.');
  return url.href.replace(/\/+$/, '');
}

export function installCloudPanel({ getFrames, buildArchive, loadModel, notify }) {
  // Public museum builds set this on <html>. It is independent of the fetched
  // config so a missing/broken config can never expose the direct GPU form.
  const privateStudioOnly = document.documentElement?.dataset?.gpuAccess === 'private-studio';
  const section = document.createElement('section');
  section.className = 'cloud-section';
  section.setAttribute('aria-labelledby', 'cloud-heading');
  section.innerHTML = `
    <div class="section-label"><svg><use href="#i-cube"/></svg><h2 id="cloud-heading">Reconstruct the room</h2></div>
    <p id="cloud-mode-loading" class="helper" role="status">Checking reconstruction options…</p>
    <div id="cloud-direct" hidden>
    <p class="helper">Combine overlapping photos into one room with an optional cloud GPU.</p>
    <details class="cloud-connect" open>
      <summary>GPU service connection</summary>
      <label for="cloud-url">Service URL</label><input id="cloud-url" type="url" placeholder="https://your-service.fly.dev" autocomplete="url" spellcheck="false">
      <div id="cloud-token-fields"><label for="cloud-token">Case access token</label><input id="cloud-token" type="password" placeholder="Your private service token" autocomplete="off" spellcheck="false">
      <p class="fine-print">Kept in memory for this tab. Never included in your case export.</p></div>
      <p id="cloud-session-note" class="fine-print" hidden>Your signed-in account protects this connection. Service credentials remain on the server.</p>
      <button id="cloud-connect" class="button full">Check connection</button>
    </details>
    <p id="cloud-connection-status" class="helper" role="status">GPU service not connected. Local capture and depth still work.</p>
    <details class="cloud-frames"><summary>Choose frames <span id="cloud-selected-count">0 selected</span></summary>
      <div class="cloud-frame-actions"><button id="cloud-select-all" class="text-button">Select all</button><button id="cloud-select-none" class="text-button">Clear selection</button></div>
      <div id="cloud-frame-list"></div>
    </details>
    <label class="cloud-checkbox"><input id="cloud-single-camera" type="checkbox"><span>All selected images use the same camera, lens settings, and resolution</span></label>
    <p id="cloud-upload-notice" class="fine-print">Only selected images are uploaded. Clue notes and other case files stay here.</p>
    <button id="cloud-reconstruct" class="button primary full" disabled>Upload frames and reconstruct</button>
    <button id="cloud-warm" class="text-button" disabled>Start a GPU session without uploading</button>
    <p class="fine-print">At most one GPU worker. Up to one hour of paid idle warmth after use; viewing and polling do not keep it awake.</p>
    <div id="cloud-job" class="cloud-job" hidden>
      <p id="cloud-job-stage" role="status"></p>
      <p id="cloud-job-detail" class="helper"></p>
      <button id="cloud-open-result" class="button full" hidden>Open reconstructed room</button>
      <button id="cloud-retry" class="button full" hidden>Recover or retry this upload</button>
      <button id="cloud-forget" class="text-button" hidden>Reset an unrecorded upload</button>
      <button id="cloud-cancel" class="text-button danger" hidden>Cancel reconstruction</button>
    </div>
    <a class="text-button cloud-guide" href="./gpu-setup.html" target="_blank" rel="noopener">GPU setup and running costs</a>
    </div>
    <div id="cloud-private-handoff" class="cloud-private-handoff" hidden>
      <span class="cloud-private-label">MODAL · PRIVATE STUDIO</span>
      <h3>Your room. Your private studio.</h3>
      <p>Record a short webcam walkthrough or capture overlapping stills here. Stop recording to extract frames, preview their depth, and attach clues. Full room reconstruction runs in the owner’s private, signed-in GPU studio.</p>
      <ol class="cloud-private-steps">
        <li>Record a video walkthrough, review the overlapping views, and choose <strong>One 3D room · all frames</strong> above to prepare a compact ZIP for reconstruction. The original video stays on your device.</li>
        <li>Open the private studio, sign in, and choose <strong>Open a case ZIP</strong>. Reconstruct the selected room views, then export the resulting PLY.</li>
        <li>Return here and choose <strong>Import scan</strong> to explore that room and add spatial clues.</li>
      </ol>
      <button id="cloud-export-for-studio" class="button full">Save case for GPU studio</button>
      <a id="cloud-private-studio" class="button primary full cloud-private-open" target="_blank" rel="noopener noreferrer" hidden>Open private GPU studio</a>
      <p id="cloud-private-status" class="fine-print" role="status">No video or images are uploaded from the museum. Only selected images from the case are uploaded when you explicitly submit a GPU job in the private studio.</p>
    </div>`;
  document.querySelector('.session-tools').before(section);
  const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = './cloud.css'; document.head.append(style);
  const el = name => section.querySelector(`#cloud-${name}`);
  const chosen = new Set();
  const known = new Set();
  let endpoint = '', token = '', capabilities = null, job = null, pollTimer = null, authMode = 'token';
  let working = false, pollFailures = 0, closed = false, pendingSubmission = null, privateStudioMode = false;
  let connectionAttempt = 0;
  const updateConnectionIndicator = createModalConnectionIndicator(document.getElementById('modal-connection-tagline'));
  updateConnectionIndicator('disconnected');
  const activeJob = () => job && !TERMINAL.has(job.status);
  const setMessage = (text, bad = false) => { el('connection-status').textContent = text; el('connection-status').classList.toggle('cloud-error', bad); };
  const selectedFrames = () => getFrames().filter(f => chosen.has(f.id) && f.source !== 'fictional-demo-render');

  function showPrivateStudioBadge() {
    const badge = document.getElementById('modal-connection-tagline');
    if (!badge) return;
    badge.textContent = 'Modal · private studio';
    badge.dataset.connectionState = 'private-studio';
    badge.title = 'GPU reconstruction belongs in a separate private studio. This museum page has not connected to a GPU service.';
  }

  function enablePrivateStudioMode(config) {
    privateStudioMode = true; connectionAttempt++;
    clearTimeout(pollTimer); capabilities = null; token = ''; endpoint = '';
    el('token').value = ''; el('direct').hidden = true; el('direct').inert = true;
    el('mode-loading').hidden = true; el('private-handoff').hidden = false;
    el('heading').textContent = 'Reconstruct in your studio';
    updateConnectionIndicator('disconnected');
    showPrivateStudioBadge();
    try {
      const destination = normalizePrivateStudioURL(config.privateStudioUrl);
      el('private-studio').href = destination; el('private-studio').hidden = false;
      const fullRoomLink = document.getElementById('fusion-open-studio');
      if (fullRoomLink) { fullRoomLink.href = destination; fullRoomLink.hidden = false; }
      el('private-status').textContent = 'No video or images are uploaded from the museum. Only selected case images are uploaded when you submit a job in the private studio.';
    } catch (error) {
      el('private-studio').removeAttribute('href'); el('private-studio').hidden = true;
      const fullRoomLink = document.getElementById('fusion-open-studio');
      if (fullRoomLink) { fullRoomLink.removeAttribute('href'); fullRoomLink.hidden = true; }
      el('private-status').textContent = `${error.message} Local capture, depth previews, and clues still work. No images have been uploaded.`;
    }
    const exporter = document.getElementById('export-case');
    el('export-for-studio').disabled = !exporter;
  }

  el('export-for-studio').addEventListener('click', () => {
    if (!privateStudioMode || closed) return;
    const exporter = document.getElementById('export-case');
    if (!exporter || exporter.disabled) { notify('Use Export case when the current case is ready to download.'); return; }
    // The existing export action downloads a ZIP. It does not upload or open a tab.
    exporter.click();
  });

  function refresh() {
    if (privateStudioMode) return;
    const frames = getFrames().filter(f => f.source !== 'fictional-demo-render');
    for (const frame of frames) if (!known.has(frame.id)) { known.add(frame.id); chosen.add(frame.id); }
    const ids = new Set(frames.map(f => f.id));
    for (const value of chosen) if (!ids.has(value)) chosen.delete(value);
    el('selected-count').textContent = `${chosen.size} selected`;
    el('frame-list').replaceChildren();
    if (!frames.length) {
      const p = document.createElement('p'); p.className = 'helper'; p.textContent = 'Capture or import at least three overlapping room photos. Fictional sample frames are excluded.'; el('frame-list').append(p);
    }
    frames.forEach((frame, index) => {
      const label = document.createElement('label'); label.className = 'cloud-frame';
      const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = chosen.has(frame.id); checkbox.disabled = working || Boolean(activeJob());
      const img = document.createElement('img'); img.src = frame.dataUrl; img.alt = ''; img.loading = 'lazy';
      const name = document.createElement('span'); name.textContent = `${index + 1}. ${frame.name || 'Room view'}`;
      checkbox.addEventListener('change', () => { checkbox.checked ? chosen.add(frame.id) : chosen.delete(frame.id); refresh(); });
      label.append(checkbox, img, name); el('frame-list').append(label);
    });
    const locked = working || Boolean(activeJob());
    const ready = Boolean(capabilities?.configured === true && endpoint && (authMode === 'site-session' || token));
    el('reconstruct').disabled = !ready || locked || chosen.size < 3 || chosen.size > (capabilities?.maxFrames || 60);
    el('reconstruct').textContent = working ? 'Preparing upload…' : `Upload ${chosen.size || ''} frames and reconstruct`.replace('  ', ' ');
    el('warm').disabled = !ready || locked;
    for (const field of ['url', 'token', 'connect']) el(field).disabled = Boolean(locked && ready);
    for (const field of ['single-camera', 'select-all', 'select-none']) el(field).disabled = Boolean(locked);
    el('upload-notice').textContent = ready ? `Uploads ${chosen.size} selected images to ${new URL(endpoint).host} for Modal processing. Clue notes stay here.` : 'Only selected images are uploaded. Clue notes and other case files stay here.';
  }

  async function request(path, options = {}, timeoutMs = 45000) {
    if (privateStudioMode) throw new Error('Open the private GPU studio to reconstruct this room.');
    if (!endpoint || (authMode !== 'site-session' && !token)) throw new Error('Connect your reconstruction service first.');
    const controller = new AbortController();
    const requestAttempt = connectionAttempt;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${endpoint}${path}`, { ...options, headers: { ...options.headers, ...(authMode === 'site-session' ? {} : { Authorization: `Bearer ${token}` }) }, cache: 'no-store', credentials: authMode === 'site-session' ? 'same-origin' : 'omit', redirect: 'error', signal: controller.signal });
      if (!response.ok) {
        if ((response.status === 401 || response.status === 403) && requestAttempt === connectionAttempt && !closed) {
          capabilities = null; updateConnectionIndicator('authentication-required');
          el('connect').closest('details').open = true; refresh();
        }
        const payload = await response.json().catch(() => ({}));
        const detail = typeof payload.detail === 'string' ? payload.detail : payload.error;
        const error = new Error(detail || `Service request failed (${response.status}).`);
        error.status = response.status; throw error;
      }
      return response;
    } catch (error) {
      if ((!error.status || error.status >= 500) && requestAttempt === connectionAttempt && !closed) {
        capabilities = null; updateConnectionIndicator('unavailable');
        el('connect').closest('details').open = true; refresh();
      }
      if (error.name === 'AbortError') throw new Error('The service took too long to respond. Check the job status before submitting again.');
      throw error;
    } finally { clearTimeout(timeout); }
  }

  function rememberJob() {
    try { sessionStorage.setItem('braindance-cloud-job', JSON.stringify({ endpoint, id: job?.id, requestId: job?.requestId || pendingSubmission?.requestId })); } catch (_) { /* Optional resume convenience. */ }
  }
  function showJob() {
    if (!job) return;
    el('job').hidden = false;
    const titles = { submitting: 'Submitting the image set', submission_unknown: 'Checking whether the upload arrived', queued: 'Queued for the GPU', starting: 'Starting the GPU worker', reconstructing: 'Reconstructing the room', running: 'Reconstructing the room', ready: 'Reconstruction ready', partial: 'Partial reconstruction ready', failed: 'Reconstruction failed', cancelling: 'Waiting for cancellation', cancelled: 'Reconstruction cancelled' };
    el('job-stage').textContent = titles[job.status] || `Job status: ${job.status}`;
    el('job-stage').classList.toggle('cloud-error', job.status === 'failed');
    let detail = job.error || job.stage || 'Finding shared features, solving camera positions, and reconstructing visible surfaces.';
    if (job.status === 'partial') detail = 'A sparse reconstruction is available. Dense reconstruction did not finish. You can inspect the partial result.';
    else if (job.status === 'ready') detail = 'The room can be opened below. Its scale is relative. Add new clues on this shared reconstruction; source-frame clues remain with their original frames.';
    else if (job.status === 'cancelled') detail = 'Cancellation was requested. New jobs can be started when the service releases the current job.';
    el('job-detail').textContent = detail;
    el('open-result').hidden = !job.resultReady;
    el('retry').hidden = job.status !== 'submission_unknown';
    el('retry').textContent = pendingSubmission?.archive ? 'Recover or retry this upload' : 'Check this upload status';
    el('forget').hidden = job.status !== 'submission_unknown';
    el('cancel').hidden = !activeJob() || !job.id;
    refresh();
  }

  async function poll() {
    clearTimeout(pollTimer);
    if (closed || !job || !activeJob()) return;
    try {
      const path = job.id ? `/api/jobs/${encodeURIComponent(job.id)}` : `/api/requests/${encodeURIComponent(job.requestId)}`;
      job = { ...job, ...(await (await request(path)).json()) };
      rememberJob();
      pollFailures = 0; showJob();
      if (activeJob()) pollTimer = setTimeout(poll, 5000);
    } catch (error) {
      pollFailures++;
      el('job-detail').textContent = `Status temporarily unavailable: ${error.message} Polling will retry. Do not submit a duplicate job.`;
      pollTimer = setTimeout(poll, Math.min(30000, 5000 * pollFailures));
    }
  }

  el('connect').addEventListener('click', async () => {
    if (closed || privateStudioMode) return;
    const attempt = ++connectionAttempt;
    capabilities = null;
    updateConnectionIndicator('checking');
    refresh();
    try {
      endpoint = normalizeEndpoint(authMode === 'site-session' ? location.origin : el('url').value.trim()); token = el('token').value.trim();
      if (authMode !== 'site-session' && !token) throw new Error('Enter the private case access token configured on your service.');
      setMessage('Checking the CPU gateway. This does not start a GPU.');
      const checkedCapabilities = await (await request('/api/capabilities')).json();
      if (closed || attempt !== connectionAttempt) return;
      capabilities = checkedCapabilities;
      if (capabilities.configured !== true) throw new Error(capabilities.reason || 'The gateway is online but its GPU provider is not configured.');
      updateConnectionIndicator('connected', capabilities);
      setMessage(authMode === 'site-session' ? 'Connected through your signed-in account. GPU starts only on an explicit session or reconstruction request.' : `Connected to ${new URL(endpoint).host}. GPU starts only on an explicit session or reconstruction request.`);
      el('connect').closest('details').open = false;
      try {
        const saved = JSON.parse(sessionStorage.getItem('braindance-cloud-job') || 'null');
        const key = saved?.id || saved?.requestId;
        if (saved?.endpoint === endpoint && typeof key === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(key)) {
          job = { id: saved.id || null, requestId: saved.requestId, status: saved.id ? 'starting' : 'submission_unknown', resultReady: false };
          showJob();
          const path = saved.id ? `/api/jobs/${encodeURIComponent(key)}` : `/api/requests/${encodeURIComponent(key)}`;
          job = { requestId: saved.requestId, ...(await (await request(path)).json()) }; showJob(); if (activeJob()) poll();
        }
      } catch (error) {
        if (job) { el('job-detail').textContent = `Previous upload recovery: ${error.message} Check its status before starting another job.`; if (activeJob()) poll(); }
      }
    } catch (error) {
      if (closed || attempt !== connectionAttempt) return;
      capabilities = null;
      updateConnectionIndicator(error.status === 401 || error.status === 403 ? 'authentication-required' : 'unavailable');
      setMessage(error.message, true);
    }
    refresh();
  });
  el('select-all').addEventListener('click', () => { getFrames().filter(f => f.source !== 'fictional-demo-render').forEach(f => chosen.add(f.id)); refresh(); });
  el('select-none').addEventListener('click', () => { chosen.clear(); refresh(); });
  el('warm').addEventListener('click', async () => {
    working = true; refresh();
    try {
      await request('/api/activity', { method: 'POST' });
      setMessage('GPU warm-up requested. No images were uploaded. A warm worker can incur charges for up to one idle hour.');
    } catch (error) { setMessage(error.message, true); }
    finally { working = false; refresh(); }
  });
  async function submitPending() {
    const { archive, requestId, singleCamera } = pendingSubmission;
    job = { id: null, requestId, status: 'submitting', resultReady: false };
    rememberJob(); showJob();
    try {
      const response = await request(`/api/jobs?dense=true&singleCamera=${singleCamera}`, { method: 'POST', headers: { 'Content-Type': 'application/zip', 'Idempotency-Key': requestId }, body: archive }, 120000);
      job = { requestId, ...(await response.json()) }; rememberJob(); pollFailures = 0; showJob(); poll();
      pendingSubmission = null;
      notify('Room reconstruction submitted. You can keep exploring while the GPU works.');
    } catch (error) {
      if (error.status && error.status >= 400 && error.status < 500) {
        job = { ...job, status: 'failed', error: error.message }; pendingSubmission = null;
      } else {
        job = { ...job, status: 'submission_unknown', error: 'The upload response was interrupted. Recovery keeps the same request ID to prevent duplicate GPU work.' };
        poll();
      }
      showJob(); throw error;
    }
  }
  el('reconstruct').addEventListener('click', async () => {
    const frames = selectedFrames();
    if (working || activeJob() || frames.length < 3) return;
    working = true; refresh();
    try {
      const archive = await buildArchive(frames);
      if (archive.byteLength > capabilities.maxUploadBytes) throw new Error(`Selected photos exceed the ${Math.floor(capabilities.maxUploadBytes / 1024 / 1024)} MB upload limit. Select fewer frames.`);
      pendingSubmission = { archive, requestId: crypto.randomUUID(), singleCamera: el('single-camera').checked };
      await submitPending();
    } catch (error) { setMessage(error.message, true); }
    finally { working = false; refresh(); }
  });
  el('retry').addEventListener('click', async () => {
    if (working) return;
    if (!pendingSubmission?.archive) { poll(); return; }
    working = true; refresh(); clearTimeout(pollTimer);
    try { await submitPending(); } catch (error) { setMessage(error.message, true); }
    finally { working = false; refresh(); }
  });
  el('forget').addEventListener('click', async () => {
    if (job?.status !== 'submission_unknown' || !job.requestId) return;
    try {
      job = { ...job, ...(await (await request(`/api/requests/${encodeURIComponent(job.requestId)}`)).json()) };
      rememberJob(); showJob(); if (activeJob()) poll();
    } catch (error) {
      if (error.status !== 404) { el('job-detail').textContent = `Cannot verify whether the upload exists: ${error.message}`; return; }
      // A missing row alone is not enough: the original upload could still be
      // in flight. Persist a cancellation tombstone before forgetting its key.
      let reset;
      try { reset = await (await request(`/api/requests/${encodeURIComponent(job.requestId)}`, { method: 'DELETE' })).json(); }
      catch (resetError) { el('job-detail').textContent = `The old request could not be safely reset: ${resetError.message}`; return; }
      if (reset.id) { job = { ...job, ...reset }; rememberJob(); showJob(); if (activeJob()) poll(); return; }
      if (reset.status !== 'cancelled') { el('job-detail').textContent = 'The gateway has not confirmed this reset. Keep the request ID and check again.'; return; }
      clearTimeout(pollTimer); job = null; pendingSubmission = null;
      try { sessionStorage.removeItem('braindance-cloud-job'); } catch (_) {}
      el('job').hidden = true; refresh(); setMessage('The gateway blocked the old request ID from starting work. You can select images and submit a new request.');
    }
  });
  el('open-result').addEventListener('click', async () => {
    if (!job?.resultReady) return;
    el('open-result').disabled = true;
    try {
      const response = await request(`/api/jobs/${encodeURIComponent(job.id)}/result`, {}, 120000);
      const size = Number(response.headers.get('Content-Length'));
      if (Number.isFinite(size) && size > MAX_RESULT_BYTES) throw new Error('The result is too large for this viewer.');
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength > MAX_RESULT_BYTES) throw new Error('The result is too large for this viewer.');
      await loadModel(new File([bytes], job.status === 'partial' ? 'room-sparse.ply' : 'room-reconstruction.ply'), job.report);
    } catch (error) { el('job-detail').textContent = error.message; }
    finally { el('open-result').disabled = false; }
  });
  el('cancel').addEventListener('click', async () => {
    if (!activeJob()) return;
    el('cancel').disabled = true;
    try {
      const response = await request(`/api/jobs/${encodeURIComponent(job.id)}`, { method: 'DELETE' });
      job = { ...job, ...(await response.json()), resultReady: false };
      clearTimeout(pollTimer); showJob(); if (activeJob()) poll();
    } catch (error) { el('job-detail').textContent = `Could not cancel: ${error.message}`; }
    finally { el('cancel').disabled = false; }
  });
  window.addEventListener('pagehide', () => {
    closed = true; connectionAttempt++; clearTimeout(pollTimer);
    token = ''; capabilities = null; el('token').value = '';
    if (privateStudioMode) showPrivateStudioBadge();
    else updateConnectionIndicator('disconnected');
  });
  window.addEventListener('pageshow', () => {
    closed = false;
    if (privateStudioMode) { showPrivateStudioBadge(); return; }
    if (!token) { el('connect').closest('details').open = true; refresh(); }
  });
  if (privateStudioOnly) {
    enablePrivateStudioMode({});
    el('private-status').textContent = 'Checking the private studio link. Capture, depth previews, and clues work locally; no images are uploaded from this page.';
  }
  fetch('./gpu-config.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : {}).then(config => {
    if (config.authMode === 'private-studio') { enablePrivateStudioMode(config); return; }
    if (privateStudioOnly) throw new Error('The museum configuration did not confirm a private studio link.');
    el('mode-loading').hidden = true; el('direct').hidden = false;
    if (config.apiUrl) { try { el('url').value = normalizeEndpoint(config.apiUrl === 'same-origin' ? location.origin : config.apiUrl); } catch (_) {} }
    if (config.authMode === 'site-session' && config.apiUrl === 'same-origin') {
      authMode = 'site-session'; el('url').readOnly = true; el('token-fields').hidden = true; el('session-note').hidden = false;
      el('connect').click(); // A CPU-only readiness check; this never invokes the GPU.
    }
  }).catch(() => {
    // A missing static config retains the original manual connection workflow.
    // Private-studio validation errors are handled inside that mode, never here.
    if (!privateStudioMode) { el('mode-loading').hidden = true; el('direct').hidden = false; }
    else {
      el('private-studio').removeAttribute('href'); el('private-studio').hidden = true;
      const fullRoomLink = document.getElementById('fusion-open-studio');
      if (fullRoomLink) { fullRoomLink.removeAttribute('href'); fullRoomLink.hidden = true; }
      el('private-status').textContent = 'The private studio link could not be verified. Local capture, depth previews, and clues remain available. No images have been uploaded.';
    }
  });
  refresh();
  return { refresh };
}
