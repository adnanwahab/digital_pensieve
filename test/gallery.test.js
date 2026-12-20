import {test, expect} from 'bun:test';
import {collection,filterCollection,artworkUrl,museumUrl} from '../public/gallery/model.js';
test('Braindance is discoverable by webcam investigation and explains private GPU reconstruction', () => {
 const file='braindance-room-investigator.html';
 const [item]=collection([file]);
 expect(item.title).toBe('Braindance Room Investigator');
 expect(item.category).toBe('Science & discovery');
 expect(item.description).toContain('private GPU studio');
 expect(filterCollection([item],'webcam clues photogrammetry','Science & discovery')).toHaveLength(1);
 expect(artworkUrl(file)).toBe('/visualizations/braindance-room-investigator.html');
 expect(new URL(museumUrl(file),'https://museum.example').searchParams.get('painting')).toBe(file);
});
test('collection discovers renderable nested works, deduplicates, excludes support and unsafe paths', () => {
 const items=collection(['a.html','a.html','new/future #?.html','image.PNG','data.json','script.js','mesh.glb','../bad.html','/bad.html']);
 expect(items.map(x=>x.path).sort()).toEqual(['a.html','image.PNG','new/future #?.html'].sort());
 expect(new URL(museumUrl('new/future #?.html'),'https://museum.example').searchParams.get('painting')).toBe('new/future #?.html');
 expect(artworkUrl('new/future #?.html')).toBe('/visualizations/new/future%20%23%3F.html');
});
test('Signal Sphere is discoverable as a calendar journal in Memory & mind', () => {
 const file='signal-sphere-journal.html';
 const [item]=collection([file]);
 expect(item.title).toBe('Signal Sphere — Memory Journal');
 expect(filterCollection([item],'calendar journal language model','Memory & mind')).toEqual([item]);
 expect(artworkUrl(file)).toBe('/visualizations/signal-sphere-journal.html');
 expect(new URL(museumUrl(file),'https://museum.example').searchParams.get('painting')).toBe(file);
});
test('search combines terms and category and handles no matches', () => {
 const items=collection(['periodic-table-3d.html','ocean_jump.html','voting.html']);
 expect(filterCollection(items,'periodic science','Science & discovery').length).toBe(1);
 expect(filterCollection(items,'periodic','Nature & life').length).toBe(0);
 expect(filterCollection(items,'','').length).toBe(3);
 expect(filterCollection(items,'no match','').length).toBe(0);
});
test('Golden Geodesic has a searchable science entry and permanent museum links', () => {
 const file='golden-geodesic.html';
 const [item]=collection([file]);
 expect(item.title).toBe('The Golden Geodesic');
 expect(filterCollection([item],'geodesic sphere memory','Science & discovery')).toHaveLength(1);
 expect(artworkUrl(file)).toBe('/visualizations/golden-geodesic.html');
 expect(museumUrl(file)).toBe('/?painting=golden-geodesic.html');
});

test('Prime Radiant dashboard is titled and searchable in Society & democracy', () => {
 const [item]=collection(['prime-radiant-dashboard.html']);
 expect(item.title).toBe('Prime Radiant Dashboard');
 expect(item.category).toBe('Society & democracy');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'seldon crisis branch point','Society & democracy')).toHaveLength(1);
});
test('Area 51 telepathy lab is titled and searchable in Memory & mind', () => {
 const [item]=collection(['area-51-telepathy.html']);
 expect(item.title).toBe('Area 51 — The Night Telepathy Was Invented');
 expect(item.category).toBe('Memory & mind');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'alien cow brainwaves','Memory & mind')).toHaveLength(1);
});
test('conversation magazines expose editorial titles, descriptions, and searchable metadata', () => {
 const items=collection([
  'llama-tools-magazine.html',
  'play-why-games-magazine.html',
  'play-why-hologram-webgpu.html'
 ]);
 const byPath=new Map(items.map(item=>[item.path,item]));
 expect(byPath.get('llama-tools-magazine.html').title).toBe('Llama Tools — The Workshop Issue');
 expect(byPath.get('play-why-games-magazine.html').title).toBe('PLAY / WHY — Games of the Year');
 expect(byPath.get('play-why-hologram-webgpu.html').title).toBe('PLAY / WHY — Holographic Edition');
 for(const item of items) expect(item.description.length).toBeGreaterThan(40);
 expect(filterCollection(items,'shader projection','Games & meaning').map(item=>item.path)).toEqual(['play-why-hologram-webgpu.html']);
 expect(filterCollection(items,'tool-belted llama','Tools & craft').map(item=>item.path)).toEqual(['llama-tools-magazine.html']);
});
test('Comlink Meridian simulator and concept art have searchable museum metadata', () => {
 const items=collection(['comlink-meridian.html','comlink-meridian-concept.jpg']);
 const byPath=new Map(items.map(item=>[item.path,item]));
 expect(byPath.get('comlink-meridian.html').title).toBe('Comlink Meridian — First-Person Simulator');
 expect(byPath.get('comlink-meridian.html').description.length).toBeGreaterThan(80);
 expect(byPath.get('comlink-meridian.html').category).toBe('Worlds & simulation');
 expect(byPath.get('comlink-meridian-concept.jpg').image).toBe(true);
 expect(filterCollection(items,'Atlas pedestrians','Worlds & simulation').map(item=>item.path)).toEqual(['comlink-meridian.html']);
});

test('merge audit painting has editorial metadata and is searchable in Tools & craft', () => {
 const items=collection(['github-pr-merge-audit.html']);
 expect(items[0].title).toBe('Merge Queue Atlas — GitHub PR Audit');
 expect(items[0].description).toContain('six verified GitHub pull-request merges');
 expect(items[0].description).toContain('85 repositories');
 expect(items[0].category).toBe('Tools & craft');
 expect(filterCollection(items,'repository backlog','Tools & craft').map(item=>item.path)).toEqual(['github-pr-merge-audit.html']);
});

test('Courtroom Clash is titled and searchable in Games & meaning, not filed under courts', () => {
 const [item]=collection(['courtroom-clash.html']);
 expect(item.title).toBe('Courtroom Clash — The Midnight Croissant');
 expect(item.category).toBe('Games & meaning');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'cross-examine evidence','Games & meaning')).toHaveLength(1);
});

test('Subtext sitcom is titled and searchable in Art & experiments', () => {
 const [item]=collection(['subtext-ai-sitcom.html']);
 expect(item.title).toBe('Subtext — An AI Sitcom With the Implications Shown');
 expect(item.category).toBe('Art & experiments');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'youtube transcript','Art & experiments')).toHaveLength(1);
});

test('Five Blogs mockup is titled and searchable in Society & democracy', () => {
 const [item]=collection(['five-blogs-one-constitutional-amendment.html']);
 expect(item.title).toBe('Five Blogs, One Amendment — Helios Drafting Room');
 expect(item.category).toBe('Society & democracy');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'threads amendment','Society & democracy')).toHaveLength(1);
});

const civicComics=[['01 · The Offer.webp','The Offer'],['02 · A Thousand Little Lights.webp','A Thousand Little Lights'],['03 · Day 1.webp','Day 1'],['04 · The Glooms.webp','The Glooms'],['05 · The Ghost Bear Wants to Vote.webp','The Ghost Bear Wants to Vote'],['06 · The Reactor Pitch.webp','The Reactor Pitch'],['07 · King Echo Visits.webp','King Echo Visits'],['08 · Goldilocks, Data Scientist.webp','Goldilocks, Data Scientist'],["09 · Eeyore's Birthday.webp","Eeyore's Birthday"],["10 · Baloo's Civics Class.webp","Baloo's Civics Class"],['11 · Pleasantdale, 100% Happy.webp','Pleasantdale: 100% Happy'],['12 · New Here.webp','New Here'],['13 · The Statue Glitch.webp','The Statue Glitch'],['14 · The Audit.webp','The Audit']].map(([file,title])=>['happybearlandia-civic-comics/'+file,title]);
test('HappyBearLandia civic comics are numbered, described by their concept, and searchable as society works', () => {
 const items=collection(civicComics.map(([path])=>path));
 const byPath=new Map(items.map(item=>[item.path,item]));
 civicComics.forEach(([path,title],i)=>{
  const item=byPath.get(path);
  expect(item.title).toBe(`${title} — HappyBearLandia Comics No. ${i+1}`);
  expect(item.description).toContain('Concept:');
  expect(item.category).toBe('Society & democracy');
  expect(item.image).toBe(true);
 });
 const find=query=>filterCollection(items,query,'Society & democracy').map(item=>item.path);
 expect(find("goodhart's law")).toEqual([civicComics[0][0]]);
 expect(find('ethics board')).toEqual([civicComics[7][0]]);
 expect(find('surveillance')).toEqual([civicComics[6][0]]);
});
test('The Six Factions is titled and searchable in Games & meaning', () => {
 const [item]=collection(['the-six-factions.html']);
 expect(item.title).toBe('The Six Factions — Six Tokens, One Ring');
 expect(item.category).toBe('Games & meaning');
 expect(item.description).toContain('Concept:');
 expect(item.image).toBe(false);
 for(const query of ['mushrooms','bioreactors','README editors','rival']) expect(filterCollection([item],query,'Games & meaning')).toHaveLength(1);
});
test('titles keep the letter after an apostrophe lowercase', () => {
 expect(collection(["notes/eeyore's_birthday.png"])[0].title).toBe("Eeyore's Birthday");
 expect(collection(['giza in particles.html'])[0].title).toBe('Giza In Particles');
});

test('Room at 8:10 AM keeps its clock-time title and is filed under Memory & mind', () => {
 const [item]=collection(['pours/2026-11-30/monday-morning-room.html']);
 expect(item.title).toBe('Room at 8:10 AM');
 expect(item.category).toBe('Memory & mind');
 expect(filterCollection([item],'selfie lamp','Memory & mind')).toHaveLength(1);
});

test('Same Deck, Different Planet is filed under Games & meaning, not science, despite "planet"', () => {
 const [item]=collection(['same-deck-different-planet.html']);
 expect(item.title).toBe('Same Deck, Different Planet');
 expect(item.category).toBe('Games & meaning');
 expect(filterCollection([item],'miscommunication audiences','Games & meaning')).toHaveLength(1);
});

test('Point Cloud Walk is titled and searchable in Worlds & simulation', () => {
 const [item]=collection(['point-cloud-walk.html']);
 expect(item.title).toBe('Point Cloud Walk — Cross Sections as You Walk');
 expect(item.category).toBe('Worlds & simulation');
 expect(item.description.length).toBeGreaterThan(80);
 for(const query of ['lidar','floor plan','cross section','stairs']) expect(filterCollection([item],query,'Worlds & simulation')).toHaveLength(1);
});

test('Voice Dispatch is titled and searchable in Tools & craft', () => {
 const [item]=collection(['voice-dispatch.html']);
 expect(item.title).toBe('Voice Dispatch — Twenty Agents You Talk To');
 expect(item.category).toBe('Tools & craft');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'agents api key','Tools & craft')).toHaveLength(1);
});

test('Contraption Lab is titled and searchable in Games & meaning', () => {
 const [item]=collection(['contraption-lab.html']);
 expect(item.title).toBe('Contraption Lab — Chain-Reaction Workshop');
 expect(item.category).toBe('Games & meaning');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'rube goldberg dominoes','Games & meaning')).toHaveLength(1);
});

test('The Clip Museum is titled and found by what it does', () => {
 const [item]=collection(['The Clip Museum.html']);
 expect(item.title).toBe('The Clip Museum');
 expect(item.category).toBe('Art & experiments');
 expect(item.description).toContain('YouTube');
 expect(filterCollection(collection(['The Clip Museum.html','ocean_jump.html']),'youtube museum','').map(i=>i.path)).toEqual(['The Clip Museum.html']);
});

test('Prism Iris is searchable separately from Prism Swarm and opens as a live painting', () => {
 const file = 'prism-iris.html';
 const items = collection([file, 'prism-swarm.html']);
 const matches = filterCollection(items, 'prism holographic eye D3', 'Art & experiments');
 expect(matches.map(item => item.path)).toEqual([file]);
 expect(matches[0].title).toBe('Prism Iris');
 expect(matches[0].image).toBe(false);
 expect(museumUrl(file)).toBe('/?painting=prism-iris.html');
 expect(artworkUrl(file)).toBe('/visualizations/prism-iris.html');
});

test('Prism Swarm has a single searchable live exhibit and stable museum links', async () => {
 const path='prism-swarm.html';
 const matches=filterCollection(collection([path,path,'prismatic-arc.html']),'particle portals WebGPU','Art & experiments');
 expect(matches).toHaveLength(1);
 expect(matches[0].title).toBe('Prism Swarm');
 expect(matches[0].image).toBe(false);
 expect(museumUrl(path)).toBe('/?painting=prism-swarm.html');
 expect(artworkUrl(path)).toBe('/visualizations/prism-swarm.html');
 const html=await Bun.file(new URL('../public'+artworkUrl(path),import.meta.url)).text();
 expect(html).toContain('<title>Prism Swarm</title>');
 expect(html).not.toMatch(/<script\b[^>]*\bsrc=/i);
 expect(html).toContain('window.claimsMuseumKeys');
});

test('The Mountain Flood has editorial metadata and is searchable in Nature & life', () => {
 const items=collection(['the-mountain-flood.html']);
 expect(items[0].title).toBe('The Mountain Flood');
 expect(items[0].description).toContain('island');
 expect(items[0].category).toBe('Nature & life');
 expect(filterCollection(items,'snowmelt summit','Nature & life').map(item=>item.path)).toEqual(['the-mountain-flood.html']);
});

test('Eight Billion Blogs pour is titled and found in Society & democracy', () => {
 const [item]=collection(['pours/2026-12-05/eight-billion-blogs.html']);
 expect(item.title).toBe('Eight Billion Blogs, One Conversation');
 expect(item.category).toBe('Society & democracy');
 expect(item.description.length).toBeGreaterThan(80);
 expect(filterCollection([item],'cited summaries','Society & democracy')).toHaveLength(1);
});

test('Source is searchable by artist and opens in the museum or on its own', () => {
 const file='source-particle-study.html';
 const items=collection([file]);
 expect(items[0].title).toBe('Source — Particle Study');
 expect(filterCollection(items,'Crego crystal','Art & experiments')).toEqual(items);
 expect(artworkUrl(file)).toBe('/visualizations/source-particle-study.html');
 expect(museumUrl(file)).toBe('/?painting=source-particle-study.html');
});

test('Chimefall Pachinko has its own searchable game and permanent links', () => {
 const path = 'chimefall-pachinko.html';
 const items = collection(['pachinko.html', 'pachinko-lab.html', path, path]);
 expect(items).toHaveLength(3);
 const matches = filterCollection(items, 'pachinko musical tower jolt', 'Games & meaning');
 expect(matches).toHaveLength(1);
 expect(matches[0].title).toBe('Chimefall Pachinko');
 expect(artworkUrl(path)).toBe('/visualizations/chimefall-pachinko.html');
 expect(museumUrl(path)).toBe('/?painting=chimefall-pachinko.html');
});

test('Frostbanner Ridge is searchable as a voice game and has a direct link', () => {
 const path = 'frostbanner-ridge.html';
 const matches = filterCollection(collection([path, path]), 'penguin voice druid', 'Games & meaning');
 expect(matches).toHaveLength(1);
 expect(matches[0].title).toBe('Frostbanner Ridge 3D');
 expect(artworkUrl(path)).toBe('/visualizations/frostbanner-ridge.html');
 expect(museumUrl(path)).toBe('/?painting=frostbanner-ridge.html');
});
