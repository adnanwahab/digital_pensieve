import { validateActions, MAX_DRAFT_CHARS } from './validation.js';

const DIRECTIONS = [
  ['Minimal', 'Use a restrained, minimal approach with simple shapes and generous negative space.'],
  ['Playful', 'Use a colorful, playful approach with lively motion and surprising details.'],
  ['Cinematic', 'Use a dramatic, cinematic approach with depth, contrast and atmospheric light.'],
  ['Organic', 'Use a warm, organic approach inspired by natural shapes and flowing movement.'],
  ['Experimental', 'Use an unexpected, experimental approach with unusual geometry or interaction.'],
];

// Forks are independent in-memory branches. They never replace the painting
// until the visitor explicitly chooses Keep this fork.
export function createForkView({ getPainting, getSource, makeDocument, getState, onOpen, onGenerate, onKeep, download, onMessage }) {
  const $ = id => document.getElementById(id), sets = new Map();
  let active = null, opened = false, opening = 0;
  const status = (message, error = false) => {
    $('forkStatus').textContent = message;
    $('forkStatus').classList.toggle('error', error);
  };
  function checkedSource(html, painting) {
    return validateActions([{ type: 'draft', painting, html }], { allowDraft: true })[0].html;
  }
  function show(open) {
    opened = open;
    $('forkComparison').hidden = !open;
    $('previewContent').hidden = open;
    $('forkCodeBtn').setAttribute('aria-expanded', String(open));
    if (!open) { document.body.classList.remove('comparison-expanded'); $('expandForks').setAttribute('aria-pressed', 'false'); $('expandForks').textContent = 'Expand comparison'; }
  }
  function close() { ++opening; show(false); }
  function renderPreview(set, fork) {
    if (!fork.frame || fork.renderedHtml === fork.html) return;
    fork.frame.srcdoc = makeDocument(fork.html, set.painting, crypto.randomUUID());
    fork.renderedHtml = fork.html;
  }
  function updateCard(set, fork) {
    if (!fork.card) return;
    fork.card.dataset.status = fork.status;
    fork.message.textContent = fork.messageText;
    fork.message.classList.toggle('error', fork.status === 'error');
    fork.use.disabled = set.busy || fork.keeping;
    fork.run.disabled = set.busy || fork.keeping;
    fork.input.disabled = set.busy;
    if (fork.input.value !== fork.buffer) fork.input.value = fork.buffer;
    renderPreview(set, fork);
  }
  function buildCards(set) {
    const fragment = document.createDocumentFragment();
    for (const fork of set.forks) {
      const card = document.createElement('article'); card.className = 'fork-card'; card.dataset.forkIndex = String(fork.index);
      const header = document.createElement('div'); header.className = 'fork-card-header';
      const title = document.createElement('h2'); title.textContent = `Variation ${fork.index + 1}`;
      const direction = document.createElement('span'); direction.textContent = DIRECTIONS[fork.index][0]; header.append(title, direction);
      const frame = document.createElement('iframe'); frame.title = `Variation ${fork.index + 1}`;
      frame.setAttribute('sandbox', 'allow-scripts allow-pointer-lock'); frame.setAttribute('allow', "microphone 'none'; camera 'none'; fullscreen");
      const message = document.createElement('p'); message.className = 'fork-card-status'; message.setAttribute('role', 'status');
      const actions = document.createElement('div'); actions.className = 'fork-card-actions';
      const edit = document.createElement('button'); edit.type = 'button'; edit.textContent = 'Edit source'; edit.setAttribute('aria-expanded', 'false');
      const use = document.createElement('button'); use.type = 'button'; use.textContent = 'Keep this fork';
      const save = document.createElement('button'); save.type = 'button'; save.textContent = 'Download HTML';
      actions.append(edit, use, save);
      const editor = document.createElement('div'); editor.className = 'fork-source'; editor.hidden = true;
      const input = document.createElement('textarea'); input.setAttribute('aria-label', `Variation ${fork.index + 1} source code`);
      input.spellcheck = false; input.wrap = 'off'; input.setAttribute('autocapitalize', 'off'); input.setAttribute('autocomplete', 'off'); input.setAttribute('autocorrect', 'off');
      const run = document.createElement('button'); run.type = 'button'; run.textContent = 'Update preview';
      editor.append(input, run);
      Object.assign(fork, { card, frame, message, use, input, run, renderedHtml: null });
      edit.addEventListener('click', () => { editor.hidden = !editor.hidden; edit.setAttribute('aria-expanded', String(!editor.hidden)); if (!editor.hidden) input.focus(); });
      input.addEventListener('input', () => { fork.buffer = input.value; fork.messageText = 'Source changed. Update preview or keep this fork.'; fork.status = 'changed'; updateCard(set, fork); });
      const update = () => {
        if (set.busy || fork.keeping) return;
        try { fork.html = checkedSource(fork.buffer, set.painting); fork.status = 'ready'; fork.messageText = 'Preview updated. Other forks are unchanged.'; }
        catch (error) { fork.status = 'error'; fork.messageText = `${error.message} Keep HTML under ${MAX_DRAFT_CHARS.toLocaleString()} characters.`; }
        updateCard(set, fork);
      };
      run.addEventListener('click', update);
      input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); update(); }
        if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); input.setRangeText('  ', input.selectionStart, input.selectionEnd, 'end'); input.dispatchEvent(new Event('input', { bubbles: true })); }
      });
      use.addEventListener('click', async () => {
        if (set.busy || fork.keeping) return;
        fork.keeping = true; updateCard(set, fork);
        try {
          const html = checkedSource(fork.buffer, set.painting);
          await onKeep({ painting: set.painting, html, fork: fork.index + 1 });
          fork.html = html;
          fork.status = fork.buffer === html ? 'ready' : 'changed';
          fork.messageText = fork.buffer === html
            ? 'Kept as your painting draft. Undo is available.'
            : 'Earlier source kept as your draft. Your newer typing is still unapplied.';
        } catch (error) { fork.status = 'error'; fork.messageText = error.message; }
        finally { fork.keeping = false; updateCard(set, fork); }
      });
      save.addEventListener('click', () => download(set.painting.split('/').pop().replace(/\.html?$/i, `-variation-${fork.index + 1}.html`), fork.buffer, 'text/html'));
      card.append(header, frame, editor, message, actions); fragment.append(card);
    }
    $('forkGrid').replaceChildren(fragment);
    for (const fork of set.forks) updateCard(set, fork);
  }
  async function open() {
    if (opened) { close(); return; }
    const painting = getPainting(), request = ++opening;
    if (!painting || !/\.html?$/i.test(painting)) { onMessage('Choose an HTML painting before making five forks.', true); $('paintingSearch').focus(); return; }
    try {
      let set = sets.get(painting);
      if (!set) {
        const source = await getSource(painting), html = checkedSource(source.html, painting);
        if (request !== opening || getPainting() !== painting) return;
        set = { painting, baseHtml: html, busy: false, forks: DIRECTIONS.map((_, index) => ({ index, html, buffer: html, status: 'ready', messageText: 'Independent copy — ready to explore.' })) };
        sets.set(painting, set);
      }
      if (request !== opening || getPainting() !== painting) return;
      active = set; onOpen(); show(true); buildCards(set);
      $('forkTitle').textContent = `Five forks · ${painting.split('/').pop()}`;
      $('generateForks').disabled = set.busy;
      status(set.busy ? 'Generating five independent variations…' : 'Five independent copies. Edit their source, or describe a change to generate alternatives with AI.');
    } catch (error) { onMessage(error.message, true); }
  }
  $('forkCodeBtn').addEventListener('click', () => { void open(); });
  $('closeForks').addEventListener('click', () => { close(); $('forkCodeBtn').focus(); });
  $('expandForks').addEventListener('click', () => {
    const expanded = document.body.classList.toggle('comparison-expanded');
    $('expandForks').setAttribute('aria-pressed', String(expanded)); $('expandForks').textContent = expanded ? 'Show studio controls' : 'Expand comparison';
  });
  $('generateForks').addEventListener('click', () => {
    const instruction = $('forkInstruction').value.trim(), set = active;
    if (!set || set.busy) return;
    if (!instruction) { status('Describe the change you want to explore first.', true); $('forkInstruction').focus(); return; }
    if (instruction.length > 5000) { status('Keep the instruction under 5,000 characters.', true); return; }
    if (set.forks.some(fork => fork.keeping)) { status('Wait for the selected fork to finish saving.', true); return; }
    // A canceled request may still be unwinding while a new one is queued.
    // Keep its callbacks from replacing the newer request's state or source.
    const generation = crypto.randomUUID();
    set.generation = generation; set.busy = true; $('generateForks').disabled = true;
    set.forks.forEach(fork => { fork.status = 'queued'; fork.messageText = 'Queued — your previous preview stays available.'; updateCard(set, fork); });
    status('Generating alternatives from the same starting source. Existing previews stay visible until each result is ready.');
    try { onGenerate({ set, instruction, generation }); }
    catch (error) {
      if (set.generation !== generation) return;
      set.busy = false; set.generation = null; $('generateForks').disabled = false;
      set.forks.forEach(fork => { fork.status = 'error'; fork.messageText = error.message; updateCard(set, fork); }); status(error.message, true);
    }
  });
  return {
    update({ painting, paintingView }) { if (opened && (!paintingView || active?.painting !== painting)) close(); },
    async generate({ set, instruction, generation }, signal) {
      let completed = 0;
      const current = () => set.generation === generation;
      if (!current()) return 'Generation stopped before it started. Previous variations kept.';
      try {
        for (const fork of set.forks) {
          signal.throwIfAborted();
          if (!current()) return 'Generation stopped. Previous variations kept.';
          fork.status = 'running'; fork.messageText = 'Creating this possibility…'; updateCard(set, fork);
          try {
            const context = { target: 'painting', painting: set.painting, mode: 'code', currentState: getState(set.painting), controls: [], draftHtml: set.baseHtml };
            const command = `Variation ${fork.index + 1} of 5. ${instruction}\n\nArt direction: ${DIRECTIONS[fork.index][1]} Fulfill the requested change with this distinct approach. Preserve the painting's essential content and working controls.`;
            const response = await fetch('/api/gallery-decorator', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ command, context }), signal: AbortSignal.any([signal, AbortSignal.timeout(100000)]) });
            let data; try { data = await response.json(); } catch { throw Error('The edit service returned an invalid response. Previous fork kept.'); }
            if (!response.ok) throw Error(data.error || 'This variation could not be generated.');
            signal.throwIfAborted();
            if (!current()) return 'Generation stopped. Previous variations kept.';
            const actions = validateActions(data.actions, { target: 'painting', allowDraft: true });
            const drafts = actions.filter(action => action.type === 'draft');
            if (drafts.length !== 1 || drafts[0].painting !== set.painting || actions.length !== 1) throw Error('The service did not return one valid draft for this painting. Previous fork kept.');
            fork.html = drafts[0].html; fork.buffer = fork.html; fork.status = 'ready'; fork.messageText = data.summary || 'Variation ready. Keep this fork if you like it.'; completed++;
          } catch (error) {
            if (signal.aborted) throw error;
            if (!current()) return 'Generation stopped. Previous variations kept.';
            fork.status = 'error'; fork.messageText = error.message || 'This variation failed. Its previous source is kept.';
          }
          updateCard(set, fork);
          if (active === set) status(`${completed} of 5 variations ready. Generating the remaining possibilities…`);
        }
        return `${completed} of 5 variations generated. Each fork remains independent; keep the one you prefer.`;
      } finally {
        if (current()) {
          set.busy = false; set.generation = null;
          for (const fork of set.forks) {
            if (['queued', 'running'].includes(fork.status)) { fork.status = 'error'; fork.messageText = 'Generation stopped. Previous source kept.'; }
            updateCard(set, fork);
          }
          if (active === set) { $('generateForks').disabled = false; status(signal.aborted ? `Generation stopped. ${completed} completed variations kept.` : `${completed} of 5 variations ready. Edit, download or keep any fork.`, signal.aborted || completed < 5); }
        }
      }
    },
    cancelPending() {
      for (const set of sets.values()) if (set.busy) {
        set.busy = false; set.generation = null;
        set.forks.forEach(fork => { if (['queued', 'running'].includes(fork.status)) { fork.status = 'error'; fork.messageText = 'Generation stopped. Previous source kept.'; } updateCard(set, fork); });
      }
      $('generateForks').disabled = false;
    },
  };
}
