// Source buffers belong to paintings, not preview frames. Closing or navigating
// the studio keeps unapplied typing in memory until the visitor discards it.
export function createCodeEditor({ getSource, onOpen, onApply, onDownload, onMessage, maxChars = 200000 }) {
  const $ = id => document.getElementById(id);
  const input = $('codeInput'), buffers = new Map();
  let painting = '', paintingView = false, opened = false;
  const current = () => buffers.get(painting);
  const dirty = record => !!record && record.base !== null && record.value !== record.base;
  const supported = name => /\.html?$/i.test(name);

  function status(message, error = false) {
    $('codeEditorStatus').textContent = message;
    $('codeEditorStatus').classList.toggle('error', error);
  }
  function position() {
    const before = input.value.slice(0, input.selectionStart), lines = before.split('\n');
    $('codePosition').textContent = `Ln ${lines.length}, Col ${lines.at(-1).length + 1} · ${input.value.length.toLocaleString()} characters`;
  }
  function render() {
    $('codeEditor').hidden = !opened;
    $('previewContent').classList.toggle('code-editing', opened);
    $('editCodeBtn').setAttribute('aria-expanded', String(opened));
    if (!opened) return;
    $('codeFileName').textContent = painting.split('/').pop() || 'Choose an HTML painting';
    const record = current(), available = !!record && record.base !== null && !record.loading;
    input.disabled = !available;
    if (input.value !== (record?.value || '')) input.value = record?.value || '';
    $('applyCode').disabled = !available || !dirty(record) || !!record.pending;
    $('discardCode').disabled = !available || (!dirty(record) && !record.conflict) || !!record.pending;
    $('downloadSource').disabled = !available;
    if (!record || record.loading) status('Loading painting source…');
    else if (record.error) status(record.error, true);
    else if (record.pending) status('Code change queued. You can keep typing while it applies.');
    else if (record.conflict) status('The applied source changed. Your typing is kept. Download it, or discard it to load the latest source.', true);
    else if (dirty(record)) status('Unapplied changes · Ctrl/Cmd + Enter to apply');
    else status('Source ready. Changes apply to your browser draft.');
    position();
  }
  async function refresh(name) {
    if (!name || !supported(name)) return;
    let record = buffers.get(name);
    if (!record) { record = { value: '', base: null, loading: false, reading: false, conflict: false, pending: null }; buffers.set(name, record); }
    if (record.reading) { record.refreshAgain = true; return; }
    record.reading = true; record.loading = record.base === null;
    if (opened && painting === name) render();
    try {
      const source = await getSource(name);
      if (typeof source !== 'string' || !source.trim()) throw Error('This painting has no editable HTML source.');
      if (source.length > maxChars) throw Error(`This painting is too large for code editing. Choose an HTML painting under ${maxChars.toLocaleString()} characters.`);
      const changed = record.base !== source;
      if (changed && (!dirty(record) || record.value === source)) { record.base = source; record.value = source; record.conflict = false; }
      else if (changed) record.conflict = true;
      else record.conflict = false;
      record.error = '';
    } catch (error) { record.error = error.message || 'Could not load painting source. Close and reopen the editor to retry.'; }
    finally {
      record.reading = false; record.loading = false;
      if (opened && painting === name) render();
      if (record.refreshAgain) { record.refreshAgain = false; void refresh(name); }
    }
  }
  function close(focus = true) {
    opened = false; render();
    if (focus) $('editCodeBtn').focus();
  }
  async function apply() {
    const record = current();
    if (!record || record.base === null || record.loading || record.pending) return;
    if (!record.value.trim()) return status('Enter HTML before applying. Your previous draft is kept.', true);
    if (record.value.length > maxChars) return status(`Keep the source under ${maxChars.toLocaleString()} characters. Your previous draft is kept.`, true);
    if (record.conflict) return status('The applied source changed. Download your typing or discard it to load the latest source before applying.', true);
    if (!dirty(record)) return;
    const request = { painting, html: record.value, base: record.base };
    record.pending = request; record.error = ''; render();
    try { onApply(request); }
    catch (error) { record.pending = null; record.error = error.message; render(); }
  }
  $('editCodeBtn').addEventListener('click', () => {
    if (opened) return close();
    if (!painting) { onMessage('Choose an HTML painting from the collection to edit its source.', true); $('paintingSearch').focus(); return; }
    if (!supported(painting)) { onMessage('Code editing is available for HTML paintings. Choose an HTML painting from the collection.', true); $('paintingSearch').focus(); return; }
    onOpen(); opened = true; render();
    void refresh(painting).then(() => { if (opened && !input.disabled) input.focus(); });
  });
  $('closeCodeEditor').addEventListener('click', () => close());
  $('applyCode').addEventListener('click', apply);
  $('discardCode').addEventListener('click', async () => {
    const name = painting, record = current(); if (!record || record.pending) return;
    try {
      const source = await getSource(name);
      record.value = source; record.base = source; record.conflict = false; record.error = '';
      if (opened && painting === name) render();
    } catch (error) { if (painting === name) status(error.message, true); }
  });
  $('downloadSource').addEventListener('click', () => {
    const record = current(); if (!record || record.base === null) return;
    onDownload(painting.split('/').pop().replace(/\.html?$/i, '-edited.html'), record.value, 'text/html');
  });
  input.addEventListener('input', () => { const record = current(); if (!record || record.base === null) return; record.value = input.value; record.error = ''; render(); });
  for (const eventName of ['click', 'keyup', 'select']) input.addEventListener(eventName, position);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); void apply(); }
    else if (event.key === 'Escape') { event.preventDefault(); close(); }
    else if (event.key === 'Tab' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      // Native insertion keeps textarea undo available in browsers that support
      // it. setRangeText is the fallback for other editing engines.
      let inserted = false;
      try { inserted = document.execCommand('insertText', false, '  '); } catch { /* Fall back below. */ }
      if (!inserted) { input.setRangeText('  ', input.selectionStart, input.selectionEnd, 'end'); input.dispatchEvent(new Event('input', { bubbles: true })); }
    }
  });
  addEventListener('beforeunload', event => {
    if (![...buffers.values()].some(dirty)) return;
    event.preventDefault(); event.returnValue = '';
  });
  return {
    update(next) {
      const changed = painting !== next.painting;
      painting = next.painting; paintingView = next.paintingView;
      if (opened && (!paintingView || !supported(painting))) close(false);
      if (opened) { render(); void refresh(painting); }
      else if (changed) $('editCodeBtn').setAttribute('aria-expanded', 'false');
    },
    async getBuffer(name = painting) {
      if (!supported(name)) throw Error('Choose an HTML painting to fork its source.');
      const source = await getSource(name), record = buffers.get(name);
      if (!source.trim() || source.length > maxChars) throw Error(`Choose an HTML painting under ${maxChars.toLocaleString()} characters.`);
      return { painting: name, html: dirty(record) ? record.value : source, base: dirty(record) ? record.base : source };
    },
    applied(request) {
      const record = buffers.get(request.painting); if (!record || record.pending !== request) return;
      record.base = request.html; record.conflict = false; record.pending = null; record.error = '';
      if (opened && painting === request.painting) render();
    },
    failed(request, message) {
      const record = buffers.get(request.painting); if (!record || record.pending !== request) return;
      record.pending = null; record.error = message;
      if (opened && painting === request.painting) render();
    },
    cancelPending() {
      for (const record of buffers.values()) if (record.pending) { record.pending = null; record.error = 'Code change stopped. Your typing is kept.'; }
      if (opened) render();
    },
  };
}
