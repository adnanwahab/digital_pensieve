import {collection,filterCollection,museumUrl,artworkUrl} from './model.js?v=bookmark-studio-20261219';
const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
let items = [], category = params.get('category') || '', loaded = false;
$('search').value = params.get('q') || '';
const make = (tag, className, text) => {const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;};
function illustratedThumbnail(item) {
  if (item.path === 'wildshift.html') return '/gallery/wildshift.svg';
  if (item.path === 'frostbanner-ridge.html') return '/gallery/frostbanner-ridge.svg';
  if (item.path === 'chimefall-pachinko.html') return '/gallery/chimefall-pachinko.svg';
  if (item.path === 'bookmark-studio.html') return '/gallery/bookmark-studio.webp';
  if (item.path === 'arcana-spells.html') return '/gallery/arcana-spells.webp';
  let hash=0;for(const c of item.path)hash=(hash*31+c.charCodeAt(0))>>>0;
  const hue=hash%360;
  // Illustrations deliberately avoid pretending to be screenshots of live exhibits.
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 300"><defs><radialGradient id="g"><stop stop-color="hsl(${hue},45%,29%)"/><stop offset="1" stop-color="#0d1716"/></radialGradient></defs><rect width="480" height="300" fill="url(#g)"/><g fill="none" stroke="hsl(${hue},55%,70%)" stroke-width="1.2" opacity=".65">${Array.from({length:8},(_,i)=>`<ellipse cx="240" cy="140" rx="${40+i*15}" ry="${22+i*9}" transform="rotate(${i*22+hash%50} 240 140)"/>`).join('')}</g><circle cx="240" cy="140" r="8" fill="#ead6a3"/><path d="M40 255h400" stroke="#ffffff33"/><text x="40" y="278" fill="#d1b77b" font-family="monospace" font-size="10" letter-spacing="3">DIGITAL PENSIEVE · COLLECTION</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
function renderFilters() {
  const counts=new Map();for(const item of items)counts.set(item.category,(counts.get(item.category)||0)+1);
  const fragment=document.createDocumentFragment();
  for(const [name,count] of [['',items.length],...Array.from(counts).sort(([a],[b])=>a.localeCompare(b))]) {
    const button=make('button','',`${name||'All paintings'} (${count})`);button.type='button';button.setAttribute('aria-pressed',String(category===name));
    button.onclick=()=>{category=name;renderFilters();render();};fragment.append(button);
  }
  $('categories').replaceChildren(fragment);
}
async function copyLink(path,button) {
  const url=new URL(museumUrl(path),location.origin).href;
  try {
    if(!navigator.clipboard?.writeText) throw Error('Clipboard unavailable');
    await navigator.clipboard.writeText(url);$('notice').textContent='Museum link copied.';button.textContent='Copied ✓';setTimeout(()=>button.textContent='Copy Link',2200);
  } catch {
    $('notice').replaceChildren(make('span','','Copy this permanent museum link: '));
    const field=make('input');field.value=url;field.readOnly=true;field.setAttribute('aria-label','Permanent museum link');$('notice').append(field);field.focus();field.select();
  }
}
let livePreview = localStorage.getItem('gallery-live-preview') === '1';
function setLivePreview(on) {
  livePreview = on;
  localStorage.setItem('gallery-live-preview', on ? '1' : '0');
  const btn = $('liveToggle');
  if (btn) {
    btn.textContent = on ? 'Live iframes on' : 'Illustrated thumbnails';
    btn.setAttribute('aria-pressed', String(on));
  }
  render();
}

function render() {
  const matches=filterCollection(items,$('search').value,category);
  const fragment=document.createDocumentFragment();
  for(const item of matches) {
    const card=make('article','card'),preview=make('a','thumbnail');preview.href=museumUrl(item.path);preview.setAttribute('aria-label',`Visit ${item.title} in the museum`);
    const isHtml = /\.html?$/i.test(item.path) && !item.image;
    if (livePreview && isHtml) {
      const frame = make('iframe');
      frame.src = artworkUrl(item.path);
      frame.loading = 'lazy';
      frame.setAttribute('title', item.title);
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.setAttribute('allow', "microphone 'none'; camera 'none'");
      preview.append(frame, make('span','kind','LIVE EXHIBIT · IFRAME'));
    } else {
      const img=make('img');img.alt=item.image?item.title:'';img.loading='lazy';img.decoding='async';img.src=item.image?artworkUrl(item.path):illustratedThumbnail(item);img.onerror=()=>{img.onerror=null;img.src=illustratedThumbnail(item);};preview.append(img,make('span','kind',item.image?'IMAGE':'LIVE EXHIBIT · ILLUSTRATED THUMBNAIL'));
    }
    const body=make('div','card-body'),title=make('h2'),titleLink=make('a','',item.title);titleLink.href=museumUrl(item.path);title.append(titleLink);
    const actions=make('div','actions'),visit=make('a','visit','Visit in museum');visit.href=museumUrl(item.path);
    const copy=make('button','','Copy Link');copy.type='button';copy.setAttribute('aria-label',`Copy museum link for ${item.title}`);copy.onclick=()=>copyLink(item.path,copy);
    const full=make('a','full','Open Full Screen');full.href=artworkUrl(item.path);full.target='_blank';full.rel='noopener';full.setAttribute('aria-label',`Open ${item.title} full screen in a new tab`);
    actions.append(visit,copy,full);body.append(make('p','category',item.category),title);if(item.description)for(const paragraph of item.description.split(/\n\s*\n/))body.append(make('p','description',paragraph));body.append(make('p','path',item.path),actions);card.append(preview,body);fragment.append(card);
  }
  $('grid').replaceChildren(fragment);$('empty').hidden=matches.length!==0;
  $('count').textContent=`${matches.length} of ${items.length} visualizations`;
  const next=new URL(location.href);next.searchParams.delete('q');next.searchParams.delete('category');if($('search').value)next.searchParams.set('q',$('search').value);if(category)next.searchParams.set('category',category);history.replaceState(null,'',next);
}
async function refresh() {
  $('refresh').disabled=true;$('error').hidden=true;
  try {
    const response=await fetch('/api/visualizations',{cache:'no-store'});if(!response.ok)throw Error(`HTTP ${response.status}`);
    const payload=await response.json();if(!Array.isArray(payload.files))throw Error('Invalid collection response');
    items=collection(payload.files);if(category&&!items.some(item=>item.category===category))category='';loaded=true;renderFilters();render();
  } catch {
    $('error').textContent='The collection could not be loaded. Please try Refresh collection.';$('error').hidden=false;if(!loaded)$('count').textContent='Collection unavailable';
  } finally {$('refresh').disabled=false;}
}
const liveToggle = make('button','','');
liveToggle.id = 'liveToggle';
liveToggle.type = 'button';
liveToggle.setAttribute('aria-pressed', String(livePreview));
liveToggle.textContent = livePreview ? 'Live iframes on' : 'Illustrated thumbnails';
liveToggle.onclick = () => setLivePreview(!livePreview);
$('search').parentElement.append(liveToggle);

$('search').addEventListener('input',render);$('refresh').onclick=refresh;
await refresh();
// Discover additions without requiring a gallery edit or a page reload.
setInterval(()=>{if(!document.hidden)refresh();},60000);
