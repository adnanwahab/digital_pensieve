// Shared by the browser and the optional GitHub reader. Keep IDs as strings.
export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}

export function parseBookmarks(markdown) {
  const lines = markdown.replace(/^\uFEFF/, '').split(/\r?\n/);
  let start = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, i) => i && /^(?:---|\.\.\.)\s*$/.test(line));
    // Only support simple public frontmatter. Fail closed on malformed/private flags.
    if (end === -1 || lines.slice(1,end).some(line =>
      /["']?\bprivate["']?\s*:/i.test(line) && !/^\s*["']?private["']?\s*:\s*false\s*(?:#.*)?$/i.test(line)
    )) throw new RangeError('This note has private or unsupported frontmatter.');
    start = end+1;
  }
  const posts = new Map();
  let section = false, fence = '', comment = false;
  for (let line of lines.slice(start)) {
    if (fence) {
      if (line.trim().startsWith(fence) && !line.trim().split(fence[0]).join('')) fence = '';
      continue;
    }
    const opening = /^ {0,3}(\x60{3,}|~{3,})/.exec(line);
    if (opening) { fence = opening[1]; continue; }
    if (comment) {
      if (!line.includes('-->')) continue;
      comment = false;
      line = line.slice(line.indexOf('-->')+3);
    }
    line = line.replace(/<!--.*?-->/g, '');
    if (line.includes('<!--')) { comment = true; line = line.split('<!--')[0]; }
    if (/^ {0,3}#{1,2}(?:\s|$)/.test(line)) {
      section = /^ {0,3}##\s+(?:X|Twitter)\s+bookmarks\s*#*\s*$/i.test(line);
      continue;
    }
    if (!section || /^(?: {4}|\t| {0,3}>)/.test(line)) continue;
    // Only links and explicit Markdown labels leave this function. Surrounding
    // prose is never forwarded to the staging client.
    line = line.replace(/\x60+[^\x60]*\x60+/g,'');
    const links = /(?:^|[\s<(])(?:!?\[([^\]\n]{0,600})\]\(\s*<?)?https?:\/\/(?:(?:mobile|www|m)\.)?(?:x|twitter)\.com\/(i\/web|[a-z0-9_]{1,15})\/status(?:es)?\/([1-9]\d{0,19})(?=$|[\s/?#)>,.!])/gi;
    for (const [,label='',handle,id] of line.matchAll(links)) {
      if (posts.has(id)) continue;
      const author = /^i(?:\/web)?$/i.test(handle) ? '' : handle;
      const text = /^https?:\/\//i.test(label) ? '' : label.trim();
      posts.set(id, {id, url:'https://x.com/i/status/'+id, author, text});
    }
  }
  return [...posts.values()];
}

export const samples = ['A flower in motion','Ocean wave interference','A planet with rings','Flight of a flock',
  'City at dusk','The geometry of silk','Neural connections','A mountain range'].map((text,i) =>
  ({text,author:'',url:'',id:String(26+i)}));

export const styles = {
  bloom: ['Bloom', 'Orchid', 'Corolla', 'Dahlia', 'Lotus'],
  orbit: ['Orbit', 'Eclipse', 'Transit', 'Orrery', 'Satellite'],
  wave: ['Tide', 'Current', 'Ripple', 'Pulse', 'Wave'],
  city: ['Metropolis', 'Skyline', 'District', 'Citadel', 'Arcology'],
  terrain: ['Summit', 'Ridge', 'Valley', 'Highlands', 'Range'],
  ribbon: ['Knot', 'Fold', 'Ribbon', 'Helix', 'Loop'],
  swarm: ['Drift', 'Swarm', 'Flock', 'Storm', 'Chorus'],
  network: ['Lattice', 'Nexus', 'Circuit', 'Cluster', 'Synapse']
};
const topics = {
  bloom: /flower|garden|botanic|bloom|petal|plant|nature|blossom|rose|orchid|tree/i,
  orbit: /planet|eclipse|space|stellar|star|solar|lunar|gravity|galax|orbit|cosmos|moon/i,
  wave: /wave|sea\b|water|ocean|tide|music|sound|audio|song|surf|frequency|pulse/i,
  city: /city|cities|transport|urban|architect|building|skyline|housing|street|tower/i,
  terrain: /mountain|earth|landscape|terrain|forest|map\b|hills?|ridge|valley|climate/i,
  ribbon: /knot|loop|ribbon|weave|helix|thread|twist|spiral|geometry|math|fold|silk/i,
  swarm: /birds?|particles?|firefl|fish|flock|swarm|crowd|butterfl|sparks?|dust|snow/i,
  network: /graph|neural|social|network|internet|data|brain|think|connect|node|circuit|code|agents?/i
};
const colors = [
  ['Solar', '#ff855c','#ffbd8b','#f485cc','#927bfc'],
  ['Glacial', '#44abe4','#8cedff','#6992ff','#a7b1ff'],
  ['Violet', '#9b8cff','#ceabff','#ed74ee','#6b86ec'],
  ['Amber', '#f97a31','#ffbe52','#ffe4b6','#f07469'],
  ['Jade', '#4ac9a3','#c3ffae','#5debde','#70a8f7'],
  ['Rose', '#e4619d','#ffadbb','#ff9369','#cb81ff'],
  ['Lunar', '#f1f4ff','#a3c2fd','#9b95ff','#a6f6f9'],
  ['Opal', '#83faf0','#7bb9f8','#ef95fc','#ffd0ba']
];
function hash(value) {
  let n = 2166136261;
  for (const c of value) n = Math.imul(n ^ c.codePointAt(0), 16777619);
  n = Math.imul(n ^ (n>>>16), 0x7feb352d);
  n = Math.imul(n ^ (n>>>15), 0x846ca68b);
  return (n ^ (n>>>16)) >>> 0;
}

// Deterministic per bookmark. The type follows the text when it matches a
// subject, and the ID is a stable fallback for Reflect's URL-only embeds.
export function describe(post, remix=0, kindOverride='') {
  const words = post.text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0,48) || [];
  const seed = hash([post.id, ...words, remix].join('|'));
  const topic = Object.keys(topics).find(k => topics[k].test(post.text));
  const kind = kindOverride || topic || Object.keys(styles)[seed % 8];
  const [color,...palette] = colors[(seed >>> 8) % colors.length];
  const title = (post.palette ? 'Prism' : color)+' '+styles[kind][(seed >>> 14) % styles[kind].length];
  return {kind, seed, palette:post.palette || palette, words, title,
    amount:.58 + ((seed >>> 19) % 100)/100, speed:.65 + ((seed >>> 25) % 85)/100};
}
