// File paths are permanent collection identifiers, including nested directories.
export const isRenderable = path => typeof path === 'string' && !path.startsWith('/') && !path.includes('\\') && !path.split('/').some(p => !p || p === '.' || p === '..') && /\.(html?|png|jpe?g|gif|webp|avif|svg)$/i.test(path);
export const artworkUrl = path => '/visualizations/' + path.split('/').map(encodeURIComponent).join('/');
export const museumUrl = path => '/?painting=' + encodeURIComponent(path);
const featuredMetadata = Object.freeze({
  'subtext-ai-sitcom.html': {
    title: 'Subtext — An AI Sitcom With the Implications Shown',
    description: 'A sitcom where nothing happens and every line is annotated: a red pen circles the loaded word, the script notes what each line presupposes, means and leads to, and pasted YouTube transcripts are performed by the cast.'
  },
  'wives_hivemind_world_simulation.html': {
    title: 'Wives Hivemind World Simulation',
    description: 'Every household on the world map pulses to its own rhythm until the hivemind link pulls them into one, and the hivemind starts issuing directives to the whole planet. Give a region a husband’s opinion and time how fast it is absorbed.'
  },
  'aqueduct-into-brains.html': {
    title: 'Aqueduct Into Brains',
    description: 'An aqueduct keeps one brain full while water runs between friends. Everyone has exactly four friends; send a few friendships across town and every brain fills sooner.'
  },
  'llama-tools-magazine.html': {
    title: 'Llama Tools — The Workshop Issue',
    description: 'A page-turning workshop magazine starring a tool-belted llama, with embedded cover art and playful maker-culture features.'
  },
  'play-why-games-magazine.html': {
    title: 'PLAY / WHY — Games of the Year',
    description: 'A twenty-year retrospective on 31 influential games, exploring agency, power, identity, community, and renewal through five themes.'
  },
  'play-why-hologram-webgpu.html': {
    title: 'PLAY / WHY — Holographic Edition',
    description: 'A WebGPU holographic projection of the game archive, with animated pages, shader-driven light, particles, and adjustable projection controls.'
  },
  'github-pr-merge-audit.html': {
    title: 'Merge Queue Atlas — GitHub PR Audit',
    description: 'A dated interactive audit of six verified GitHub pull-request merges and the remaining open backlog across 85 repositories, with per-repository counts and source links.'
  },
  'comlink-meridian.html': {
    title: 'Comlink Meridian — First-Person Simulator',
    description: 'Walk through a simulated city with a persistent augmented-reality comlink, Atlas dialogue that changes the scene, adjustable realism, and interactive pedestrians with branching conversations.'
  },
  'five-blogs-one-constitutional-amendment.html': {
    title: 'Five Blogs, One Amendment — Helios Drafting Room',
    description: 'A self-playing mockup of the Helios reader: five blogs that rarely agree are read, and their ideas run as colored threads into one draft amendment for the U.S., Texas or the Helios constitution.'
  },
  'comlink-meridian-concept.jpg': {
    title: 'Comlink Meridian — Concept Art',
    description: 'Cinematic first-person concept art of a simulated city promenade, with subtle digital artifacts and an always-visible top-right comlink HUD.'
  }
});
export const descriptionFor = path => featuredMetadata[path]?.description || '';
export const titleFor = path => {
  if (featuredMetadata[path]) return featuredMetadata[path].title;
  const parts = path.replace(/\.[^.]+$/, '').split('/');
  const name = parts.at(-1).toLowerCase() === 'index' && parts.length > 1 ? parts.at(-2) : parts.at(-1);
  return name.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b\w/g, c => c.toUpperCase());
};
export function categoryFor(path) {
  if (/llama-tools-magazine|github-pr-merge-audit/i.test(path)) return 'Tools & craft';
  if (/play-why-/i.test(path)) return 'Games & meaning';
  if (/comlink|meridian/i.test(path)) return 'Worlds & simulation';
  if (/politic|law|vote|voting|ballot|civic|govern|policy|democra|justice|rights|court|senate|congress|parliament|constitution|election|collective|decision/i.test(path)) return 'Society & democracy';
  if (/periodic|element|molecul|atom|chem|physics|energy|neuro|brain|science|electron|quantum|solar|planet|globe|orbit|space|galax|cosmo/i.test(path)) return 'Science & discovery';
  if (/memory|memories|pensieve|thought|dream|mind|conscious|journal/i.test(path)) return 'Memory & mind';
  if (/ocean|forest|flower|petal|plant|nature|bear|swim|yoga|heart|rainbow|fire|sky|garden|life|tree/i.test(path)) return 'Nature & life';
  return 'Art & experiments';
}
export function collection(files) {
  return [...new Set(files.filter(isRenderable))].map(path => ({path, title: titleFor(path), description: descriptionFor(path), category: categoryFor(path), image: !/\.html?$/i.test(path)})).sort((a,b) => a.title.localeCompare(b.title));
}
export function filterCollection(items, query, category) {
  const terms = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  return items.filter(item => (!category || item.category === category) && terms.every(term => [item.title, item.description || '', item.category, item.path].join(' ').toLocaleLowerCase().includes(term)));
}
