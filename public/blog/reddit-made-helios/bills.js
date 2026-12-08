(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const VOTE_STORAGE_KEY = 'helios-bills-concept-local-votes-v1';
  const sourceURL = '/visualizations/pours/2026-12-05/helios-law-town.html';
  let data = null;
  let selected = null;
  let votes = {};

  try {
    const stored = JSON.parse(localStorage.getItem(VOTE_STORAGE_KEY) || '{}');
    if (stored && typeof stored === 'object' && !Array.isArray(stored)) votes = stored;
  } catch (_) { /* Browsing and session votes also work without storage. */ }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function link(text, href) {
    const node = element('a', null, text);
    node.href = href;
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
    return node;
  }

  function categoryFor(bill) {
    return data.categories.find(category => category.id === bill.category);
  }

  function localVote() {
    return [-1, 1].includes(votes[selected.id]) ? votes[selected.id] : 0;
  }

  function updateVotes() {
    const vote = localVote();
    $('vote-score').textContent = String(vote);
    $('vote-up').setAttribute('aria-pressed', String(vote === 1));
    $('vote-down').setAttribute('aria-pressed', String(vote === -1));
  }

  function vote(direction) {
    if (!selected) return;
    votes[selected.id] = localVote() === direction ? 0 : direction;
    let persisted = false;
    try { localStorage.setItem(VOTE_STORAGE_KEY, JSON.stringify(votes)); persisted = true; } catch (_) { /* Keep this session's vote in memory. */ }
    updateVotes();
    $('action-status').textContent = votes[selected.id] === 0 ? 'Your local vote was cleared.' : (persisted ? 'Your local vote was saved on this device. No public vote was sent.' : 'Your local vote was updated for this session. No public vote was sent.');
  }

  function provenance(bill) {
    const details = element('details', 'provenance');
    details.append(element('summary', null, 'Source & draft notes'));
    if (bill.number === 311) {
      const paragraph = element('p', null, 'New draft based on the request “311 service requests on open data.” Proposed fields and privacy safeguards are for discussion. No service records or measured outcomes are shown. ');
      paragraph.append(link('NYC’s published dataset', data.provenance.bill311.officialDataset));
      details.append(paragraph);
    } else {
      const paragraph = element('p', null, 'Original record ');
      paragraph.append(element('code', null, bill.sourceId), document.createTextNode(' · title, goal and category preserved from the existing Helios collection. '), link('View the source exhibit', sourceURL));
      details.append(paragraph);
      details.append(element('p', null, 'Source keys: id, t, c, g. The source exhibit’s simulation outputs and impact estimates are not used in this interface.'));
    }
    return details;
  }

  function render311(bill) {
    const fragment = document.createDocumentFragment();
    fragment.append(element('h3', 'section-label', 'Proposed open record · four useful fields'));
    const fields = element('dl', 'schema-grid');
    const symbols = ['↗', '≋', '◷', '✓'];
    bill.fields.forEach((field, index) => {
      const card = element('div', 'schema-field');
      const symbol = element('span', 'field-symbol', symbols[index]);
      symbol.setAttribute('aria-hidden', 'true');
      card.append(symbol, element('dt', null, field.label), element('dd', null, field.description));
      fields.append(card);
    });
    fragment.append(fields);

    const privacy = element('section', 'privacy-callout');
    const icon = element('span', 'privacy-icon', '◇');
    icon.setAttribute('aria-hidden', 'true');
    const body = element('div');
    body.append(element('h3', null, 'Publish the request. Protect the person.'), element('p', null, 'Draft safeguard: strip contact details and exact addresses before publication. Use an appropriately aggregated area.'));
    const safeguards = element('details');
    safeguards.append(element('summary', null, 'Read the proposed safeguards'));
    const list = element('ul');
    bill.privacy.forEach(item => list.append(element('li', null, item)));
    safeguards.append(list);
    body.append(safeguards);
    privacy.append(icon, body);
    fragment.append(privacy);

    const links = element('div', 'related-links');
    links.append(link('View NYC’s open service-request dataset ↗', data.provenance.bill311.officialDataset), link('Explore published 311 service targets ↗', bill.relatedVisualization));
    fragment.append(links, provenance(bill));
    return fragment;
  }

  function renderExisting(bill) {
    const fragment = document.createDocumentFragment();
    const label = element('h3', 'section-label', 'An existing proposal, now presented as a bill');
    const note = element('p', 'concept-note');
    note.append(element('strong', null, 'The starting point is the goal. '), document.createTextNode('This draft carries forward the original proposal’s title, goal and area of life. Implementation, tradeoffs and evidence can be developed in discussion.'));
    const source = element('p', 'source-line', 'Original identifier: ');
    source.append(element('code', null, bill.sourceId), document.createTextNode(' · '), link('Open the existing Helios exhibit ↗', sourceURL));
    fragment.append(label, note, source, provenance(bill));
    return fragment;
  }

  function selectBill(number, options = {}) {
    const next = data.bills.find(bill => bill.number === number);
    if (!next) return;
    selected = next;
    const category = categoryFor(next);
    $('bill-category').textContent = category.short;
    $('bill-kind').textContent = next.kind;
    $('bill-kind').classList.toggle('existing', number !== 311);
    $('bill-number').textContent = 'BILL ' + number;
    $('bill-title').textContent = next.title;
    $('bill-goal').textContent = next.goal;
    $('bill-content').replaceChildren(number === 311 ? render311(next) : renderExisting(next));
    $('action-status').textContent = '';
    document.title = 'Bill ' + number + ' · ' + next.title + ' · Helios';
    document.querySelectorAll('.bill-index-button').forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.number) === number)));
    updateVotes();
    if (options.updateURL !== false) {
      const url = new URL(location.href);
      url.searchParams.set('bill', String(number));
      history.replaceState(null, '', url);
    }
    // On narrow screens the index follows the detail. Bring the selected draft
    // back into view when someone chooses a number below it.
    if (options.focusDetail) $('bill-detail').focus();
  }

  function filterBills() {
    if (!data) return;
    const query = $('bill-search').value.trim().toLocaleLowerCase();
    const category = $('category-filter').value;
    let visible = 0;
    document.querySelectorAll('.bill-index-button').forEach((button, index) => {
      const bill = data.bills[index];
      const matches = (category === 'all' || bill.category === Number(category)) && (!query || [bill.title, bill.goal, bill.number, bill.id].join(' ').toLocaleLowerCase().includes(query));
      button.hidden = !matches;
      if (matches) visible += 1;
    });
    $('visible-count').textContent = visible + (visible === 1 ? ' bill' : ' bills');
    $('index-summary').textContent = query || category !== 'all' ? visible + ' of ' + data.totalCount + ' shown' : '100 existing + 1 new';
    $('no-results').hidden = visible !== 0;
  }

  function requestedBill() {
    const number = Number(new URL(location.href).searchParams.get('bill'));
    return data.bills.some(bill => bill.number === number) ? number : 311;
  }

  async function copyLink() {
    if (!selected) return;
    const url = new URL(location.href);
    url.searchParams.set('bill', String(selected.number));
    try {
      await navigator.clipboard.writeText(url.href);
      $('action-status').textContent = 'Bill ' + selected.number + ' link copied.';
    } catch (_) {
      $('action-status').replaceChildren(document.createTextNode('Copy this bill link: '), link(url.href, url.href));
    }
  }

  $('vote-up').addEventListener('click', () => vote(1));
  $('vote-down').addEventListener('click', () => vote(-1));
  $('copy-link').addEventListener('click', copyLink);
  $('bill-search').addEventListener('input', filterBills);
  $('category-filter').addEventListener('change', filterBills);
  $('clear-filters').addEventListener('click', () => {
    $('bill-search').value = '';
    $('category-filter').value = 'all';
    filterBills();
    $('bill-search').focus();
  });
  window.addEventListener('popstate', () => { if (data) selectBill(requestedBill(), {updateURL: false}); });

  fetch('./bills-data.json')
    .then(response => { if (!response.ok) throw new Error('Bill collection failed to load'); return response.json(); })
    .then(collection => {
      data = collection;
      data.categories.forEach(category => {
        const option = element('option', null, category.short);
        option.value = category.id;
        $('category-filter').append(option);
      });
      const index = document.createDocumentFragment();
      data.bills.forEach(bill => {
        const button = element('button', 'bill-index-button' + (bill.number === 311 ? ' is-new' : ''), bill.number);
        button.type = 'button';
        button.dataset.number = bill.number;
        button.setAttribute('aria-label', 'Bill ' + bill.number + ': ' + bill.title);
        button.setAttribute('aria-pressed', 'false');
        button.title = 'Bill ' + bill.number + ' · ' + bill.title;
        button.addEventListener('click', () => selectBill(bill.number, {focusDetail: true}));
        index.append(button);
      });
      $('bill-index').replaceChildren(index);
      selectBill(requestedBill());
      filterBills();
    })
    .catch(() => { $('load-error').hidden = false; $('bill-content').replaceChildren(element('p', null, 'The full collection is temporarily unavailable. Reload to try again.')); });
})();
