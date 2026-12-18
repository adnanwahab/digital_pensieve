import { parseBookmarks, validDate, styles, describe } from './model.js';
import { openGraph } from './folder.js';
import { createStage } from './scenes.js';

const $ = id => document.getElementById(id);
const icons = {
  folder:'M3 6V4h7l2 3h9v13H3z M3 10h18',
  upload:'M12 16V3m-5 5 5-5 5 5M4 15v5h16v-5',
  calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
  link:'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 1 0-7-7l-1 1M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
  back:'m15 6-6 6 6 6',next:'m9 6 6 6-6 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm-2 5 6 6',
  refresh:'M20 10a8 8 0 1 0-.5 6M20 4v6h-6',
  reset:'M4 10a8 8 0 1 1 .5 6M4 4v6h6',
  expand:'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
  pause:'M7 5h3v14H7zM14 5h3v14h-3z', play:'M7 4v16l13-8z',
  prev:'M5 5v14M19 5v14L8 12z', skip:'M19 5v14M5 5v14l11-7z',
  move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
  sliders:'M4 7h5m4 0h7M4 17h9m4 0h3M13 7a2 2 0 1 0-4 0 2 2 0 1 0 4 0ZM17 17a2 2 0 1 0-4 0 2 2 0 1 0 4 0Z',
  close:'M6 6l12 12M18 6 6 18', out:'M5 19 19 5M7 5h12v12'
};
function icon(el, key) {
  el.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" fill="'+
    (['play','pause'].includes(key)?'currentColor':'none')+'" aria-hidden="true"><path d="'+icons[key]+'"/></svg>';
}
document.querySelectorAll('[data-icon]').forEach(el => icon(el,el.dataset.icon));
const pad = n => String(n).padStart(2,'0');
function today() {
  const d = new Date();
  return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
}
const samples = ['A flower in motion','Ocean wave interference','A planet with rings','Flight of a flock',
  'City at dusk','The geometry of silk','Neural connections','A mountain range'].map((text,i) =>
  ({text,author:'',url:'',id:String(26+i)}));
const embedded = $('seedData') ? JSON.parse($('seedData').textContent) : null;
const stage = createStage(document.querySelector('#stage canvas'));
let rows = [], selected = -1, paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let reader, mode, date, followToday, generation = 0, checking = false, toastTimer;
const idle = 'No X bookmarks in this note. Check the “## X bookmarks” section or choose another day.';
const isOffline = location.protocol === 'file:' || !!embedded;
$('remote').hidden = isOffline;
function notify(text) {
  $('toast').textContent = text;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').hidden = true, 4600);
}

// Draw small signatures without creating a renderer or GL context per item.
function thumbnail(canvas, {kind, seed, palette}) {
  canvas.width = 124; canvas.height = 102;
  const c = canvas.getContext('2d'), rnd = d3.randomLcg(seed);
  const glow = c.createRadialGradient(62,51,1,62,51,56);
  glow.addColorStop(0,palette[1]+'42');glow.addColorStop(1,'#090d17');
  c.fillStyle = glow;c.fillRect(0,0,124,102);
  c.translate(62,51);c.globalCompositeOperation = 'lighter';
  const n = 4+Math.floor(rnd()*5), tilt = rnd()*3;
  for (let i=0; i<32; i++) {
    const f=i/32, r=13+f*28;
    c.beginPath(); c.strokeStyle=palette[i%4]; c.globalAlpha=.5; c.lineWidth=.86;
    if (kind==='wave' || kind==='terrain') {
      for (let x=-60;x<=60;x+=2) c.lineTo(x, (f-.35)*46 + (kind==='wave'?
        16*Math.sin(x*.069+f*5+tilt):-37*Math.exp(-((x/26)**2))*(.76+.24*Math.sin(x*.22+f*5))));
    } else if (kind==='bloom' || kind==='ribbon') {
      for (let j=0;j<=160;j++) {
        const a=Math.PI*2*j/160;
        const radius=r*(.76+.24*Math.cos((kind==='bloom'?n:3)*a+f*3+tilt));
        c.lineTo(radius*Math.cos(a),radius*Math.sin(a));
      }
    } else if (kind==='orbit') c.ellipse(0,0,r,r*(.3+.5*f),tilt+f*2,0,Math.PI*2);
    else if (kind==='city') {
      const x=(rnd()-.5)*94, y=rnd()*28, h=8+rnd()*(60-Math.abs(x));
      c.rect(x,y-h,6,h);
    } else {
      for (let j=0;j<16;j++) {
        const a=tilt+i*2.4+j*.095, rr=kind==='network'?r:2+2.5*j;
        const x=rr*Math.cos(a),y=rr*Math.sin(a);
        if (kind==='network') {c.moveTo(0,0); c.lineTo(x,y);}
        c.rect(x,y,1,1);
      }
      if(kind==='network')c.globalAlpha=.12;
    }
    c.stroke();
  }
}

function showList() {
  const q = $('search').value.toLowerCase().trim();
  const filtered = rows.filter(({post,spec}) =>
    [post.text,post.author,post.id,spec.kind,spec.title].join(' ').toLowerCase().includes(q));
  const entries = d3.select('#list').selectAll('button').data(filtered, r=>r.post.id)
    .join(enter=> {
      const el = enter.append('button');
      el.append('canvas').attr('aria-hidden','true');
      const name = el.append('span').attr('class','name');
      name.append('strong');name.append('em');
      el.append('span').attr('class','ordinal');
      return el;
    }).on('click',(_,r)=>select(r.index));
  entries.select('canvas').each(function(r) {
    if (this._spec !== r.spec) { this._spec = r.spec; thumbnail(this,r.spec); }
  });
  entries.select('strong').text(r=>r.spec.title);
  entries.select('em').text(({post,spec})=>post.author?'@'+post.author:
    post.url?'X · …'+post.id.slice(-7):'Sample · '+spec.kind);
  entries.select('.ordinal').text(r=>pad(r.index+1));
  entries.attr('title',r=>r.post.text || r.post.id);
  $('count').textContent = q ? filtered.length+' / '+rows.length : rows.length;
  markSelection();
}

function sequence() {
  d3.select('#strip').selectAll('button').data(rows,r=>r.post.id).join('button')
    .style('--paint',r=>'linear-gradient(150deg,'+r.spec.palette[0]+','+r.spec.palette[2]+')')
    .attr('title',r=>pad(r.index+1)+' · '+r.spec.title)
    .attr('aria-label',r=>'Open demo '+(r.index+1)+' '+r.spec.title)
    .on('click',(_,r)=>select(r.index,true));
  $('sequenceHint').textContent = rows.length+' demo'+(rows.length===1?'':'s')+' in note order';
}

function markSelection(scroll=false) {
  for (const el of [$('list'),$('strip')]) {
    d3.select(el).selectAll('button').attr('aria-current',r=>r.index===selected?'true':null);
    const button = el.querySelector('[aria-current]');
    if (!button || !scroll) continue;
    const child=button.getBoundingClientRect(), parent=el.getBoundingClientRect();
    if (el===$('list') && (child.top < parent.top || child.bottom > parent.bottom))
      el.scrollTop += child.top-parent.top - (parent.height-child.height)/2;
    if (el===$('strip') && (child.left < parent.left || child.right > parent.right))
      el.scrollLeft += child.left-parent.left - (parent.width-child.width)/2;
  }
}

function select(index, scroll=false) {
  if (!rows.length) return;
  selected = (index+rows.length)%rows.length;
  const {post,spec} = rows[selected];
  $('position').textContent = 'Demo '+pad(selected+1)+' / '+pad(rows.length);
  $('title').textContent = spec.title;
  $('post').hidden = !post.url;
  // Never navigate to supplied note text or an arbitrary response URL.
  if (post.url) $('post').href = 'https://x.com/i/status/'+post.id;
  else $('post').removeAttribute('href');
  $('credit').textContent = !post.url ? 'Sample bookmark' :
    (post.author ? '@'+post.author+' · ' : 'X post · ')+post.id;
  $('caption').textContent = rows[selected].idea ? 'Your words · '+rows[selected].idea :
    post.text ? (post.palette?'Text + image colors':'Text')+' · '+post.text :
    'URL only · Generated from the post ID';
  $('caption').title = $('caption').textContent;
  $('idea').value = rows[selected].idea || '';
  $('kind').value = spec.kind;
  $('density').value = spec.amount;
  $('speed').value = spec.speed;
  markSelection(scroll);
  stage.show(spec);
}
function update(rowsIn, message=idle) {
  const id = rows[selected]?.post.id;
  const existing = new Map(rows.map(r=>[r.post.id,r]));
  rows = rowsIn.map((post,index)=>{
    const old = existing.get(post.id);
    return old && JSON.stringify(old.post)===JSON.stringify(post) ? {...old,index} :
      {index,post,spec:describe(post),remix:0};
  });
  selected = rows.length ? Math.max(0, rows.findIndex(r=>r.post.id===id)) : -1;
  const empty = !rows.length;
  $('empty').hidden = !empty;
  $('notice').textContent = message;
  for (const el of document.querySelectorAll('.top,.bottom,#stage canvas,#detail,#sequence')) el.hidden = empty;
  if (empty) {
    $('mixer').hidden = true;
    for (const k of ['title','credit','caption']) $(k).textContent = '';
    $('caption').removeAttribute('title'); $('post').removeAttribute('href'); $('idea').value='';
  }
  sequence();showList();
  if (!empty) select(selected,true);
}
function changeView(action) {
  const row = rows[selected];
  if (!row) return;
  if (action==='original') row.idea='';
  if (action==='words') row.idea=$('idea').value.trim();
  const input=row.idea ? {...row.post,text:row.idea} : row.post;
  if (action==='original' || action==='words') { row.remix=0; row.spec=describe(input); }
  if (action==='variation') row.spec=describe(input,++row.remix,row.spec.kind);
  if (action==='form') row.spec={...row.spec,kind:$('kind').value,
    title:describe(input,row.remix,$('kind').value).title};
  showList();sequence();select(selected);
}
for (const kind of Object.keys(styles)) $('kind').add(new Option(kind[0].toUpperCase()+kind.slice(1),kind));
$('kind').onchange = () => changeView('form');
$('inspire').onsubmit = e => {e.preventDefault();changeView('words');};
$('restore').onclick = () => changeView('original');
$('variation').onclick = () => changeView('variation');
$('speed').oninput = () => {rows[selected].spec.speed=+$('speed').value;stage.show(rows[selected].spec);};
$('density').onchange = () => {rows[selected].spec.amount=+$('density').value;stage.show(rows[selected].spec);};
$('reset').onclick = stage.reset;
$('remix').onclick = () => $('mixer').hidden = !$('mixer').hidden;
$('closeMixer').onclick = () => $('mixer').hidden = true;
function playback(value) {
  paused=value;stage.pause(value);
  icon($('play'),paused?'play':'pause');
  $('play').title = paused?'Play':'Pause';
  $('play').setAttribute('aria-label',$('play').title);
}
playback(paused);
$('play').onclick = () => playback(!paused);
$('prev').onclick = () => select(selected-1,true);
$('next').onclick = () => select(selected+1,true);
$('full').onclick = async () => {
  if (document.fullscreenElement) return document.exitFullscreen();
  if (document.fullscreenEnabled) {
    try { await $('stage').requestFullscreen();return; } catch {}
  }
  $('stage').classList.toggle('large');
};
document.addEventListener('keydown',e=>{
  if ($('sources').open || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.key==='Escape') { $('mixer').hidden=true; $('stage').classList.remove('large'); }
  if (e.key==='ArrowRight' || e.key==='ArrowLeft') {
    e.preventDefault();select(selected+(e.key==='ArrowRight'?1:-1),true);
  }
  if (e.key===' ' && e.target===document.body) { e.preventDefault();playback(!paused); }
});
$('searchBtn').onclick = () => {
  const field = $('search');field.hidden=!field.hidden;
  if (!field.hidden) field.focus();
  else { field.value='';showList(); }
};
$('search').oninput = showList;

// An open viewer is the clock. Read-only sources never need a background
// job, a credentials database, or an upload of the rest of the graph.
async function refresh(manual=false) {
  if (!reader || checking) return;
  if (followToday && today()!==date) return useDay(today());
  const nonce = generation;
  checking = true;
  $('refresh').disabled = true;
  $('sync').textContent = 'Checking daily note…';
  try {
    const posts = await reader(date);
    if (nonce !== generation) return;
    const seen = new Set(rows.map(r=>r.post.id));
    const added = posts.filter(post=>!seen.has(post.id)).length;
    if (rows.length && added) notify(added+' new bookmark'+(added===1?'':'s'));
    if (!posts.length || JSON.stringify(posts)!==JSON.stringify(rows.map(r=>r.post))) update(posts);
    const time = new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
    $('sync').textContent = 'Checked '+time+' · Every minute';
    if (manual && !added) notify('Bookmarks up to date');
  } catch (error) {
    if (nonce !== generation) return;
    const message = error.name==='NotFoundError' ? 'Waiting for daily/'+date+'.md. The studio will check again in a minute.' :
      error.name==='NotAllowedError' ? 'Folder access expired. Choose your Reflect folder again.' :
      error instanceof RangeError ? 'This note is marked private or has unsupported frontmatter.' :
      error.message || 'Could not read this day. Check your source.';
    update([],message);
    $('sync').textContent = 'Retrying every minute';
  } finally {
    if (nonce===generation) {checking = false;$('refresh').disabled=false;}
  }
}

function useDay(value, initial=[]) {
  if (!validDate(value)) return;
  generation++; checking=false; date=value;followToday=date===today();
  $('date').value=value;
  $('day').textContent = new Date(date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
  $('search').value='';$('search').hidden=true;
  update([],reader?'Reading daily note…':idle);
  if (reader) refresh();
  else update(initial);
}
function source(name, value, read=null, initial=[]) {
  $('sources').close();
  reader=read;mode=name;
  $('status').textContent=mode;
  $('source').classList.toggle('active',!!reader);
  $('sync').textContent=mode==='Sample set'?'Samples · Import a Reflect note':'Local copy · No uploads';
  $('refresh').hidden=!reader;
  for (const el of [$('previousDay'),$('nextDay'),$('date')]) el.disabled=!reader;
  $('calendar').title=reader?'Choose day':'Watch a folder or connect a backup to change days';
  useDay(value,initial);
}
$('date').onchange = e => validDate(e.target.value) ? useDay(e.target.value) : $('date').value=date;
function moveDay(delta) {
  useDay(new Date(Date.parse(date)+delta*86400000).toISOString().slice(0,10));
}
$('previousDay').onclick = () => moveDay(-1);
$('nextDay').onclick = () => moveDay(1);
$('refresh').onclick = () => refresh(true);
setInterval(()=>{if (!document.hidden) refresh();},60000);
document.addEventListener('visibilitychange',()=>{if (!document.hidden) refresh();});

function sourceDialog() {
  $('mode').textContent = mode + (reader?' · Watching':'');
  $('explain').textContent = 'Each X link generates an interactive scene. A URL alone gives a unique pattern based on its ID. Saved text helps choose the form. No post or video is downloaded.';
  $('sources').showModal();
}
$('source').onclick=$('emptySource').onclick=sourceDialog;
$('close').onclick=()=>$('sources').close();
$('sources').onclose=()=>$('key').value='';
$('samples').onclick=()=>source('Sample set',today(),null,samples);
$('import').onclick=$('chooseNote').onclick=()=>{$('sources').close();$('file').click();};
$('file').onchange=async()=>{
  const file=$('file').files[0];
  $('file').value='';
  if(!file)return;
  try {
    if (file.size>2097152) throw new Error('Note exceeds 2 MiB.');
    const value=file.name.slice(0,10);
    const posts=parseBookmarks(await file.text());
    source('Local note',validDate(value)?value:today(),null,posts);
  } catch (err) { notify(err.message); }
};
$('connect').onclick=$('chooseFolder').onclick=async()=>{
  $('sources').close();
  if (!window.showDirectoryPicker) {
    notify('Folder watching needs Chrome or Edge on desktop. Import a single Markdown note here.');
    return;
  }
  try {
    const handle=await window.showDirectoryPicker({mode:'read'});
    const read=await openGraph(handle);
    source('Watching folder',today(),read);
  } catch (e) {
    if (e.name!=='AbortError') notify('Choose the Reflect graph folder or the daily folder inside it.');
  }
};
$('unlock').onsubmit=e=>{
  e.preventDefault();
  if (isOffline) return;
  const key=$('key').value.trim();
  $('key').value='';
  source('GitHub backup',today(),async day=>{
    const response=await fetch('/api/staging/bookmarks?date='+day,{
      headers:{Authorization:'Bearer '+key},credentials:'omit',redirect:'error',cache:'no-store'
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.error || 'Backup unavailable.');
    if(data.date!==day || !Array.isArray(data.bookmarks) ||
      data.bookmarks.some(b=>!/^[1-9]\d{0,19}$/.test(b.id) || typeof b.text!=='string')) {
      throw new Error('Invalid backup response.');
    }
    return data.bookmarks;
  });
};

if (embedded) source('Local note',embedded.date,null,embedded.bookmarks);
else source('Sample set',today(),null,samples);
