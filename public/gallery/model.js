// File paths are permanent collection identifiers, including nested directories.
export const isRenderable = path => typeof path === 'string' && !path.startsWith('/') && !path.includes('\\') && !path.split('/').some(p => !p || p === '.' || p === '..') && /\.(html?|png|jpe?g|gif|webp|avif|svg)$/i.test(path);
export const artworkUrl = path => '/visualizations/' + path.split('/').map(encodeURIComponent).join('/');
export const museumUrl = path => '/?painting=' + encodeURIComponent(path);
// HappyBearLandia civic comics: one four-panel comic per concept. The two-digit prefix keeps
// reading order, and "civic" in the folder name keeps all fourteen together in the hall.
const civicComicsFolder = 'happybearlandia-civic-comics/';
const civicComics = [
  ['01 · The Offer.webp', 'The Offer', "Mister More, a salesman with a speedometer for a head, promises HappyBearLandia that every number will go up. The dashboard soars while the town turns grey, until Juniper reads the journals and says no thanks. Concept: when a number becomes the goal, it stops telling the truth (Goodhart's law)."],
  ['02 · A Thousand Little Lights.webp', 'A Thousand Little Lights', "A giant Mister More comes to chop down the glowing Big Oak, because lumber is a number. Pip's kind journal entry floats up as a lantern, then every house sends one, until there are too many to count. Concept: small acts, counted together, can stop a giant."],
  ['03 · Day 1.webp', 'Day 1', "Pip hands the defeated Mister More a journal of his own. His first entry: he made every number go up and nobody hugged him. On Day 2 he buys a cinnamon bun and the town says good morning. Concept: even villains get a journal."],
  ['04 · The Glooms.webp', 'The Glooms', "Grumpy storm clouds called Glooms gather over Maple Street when delivery trucks rumble by at 5 AM. Swatting one only splits it in two. The journals all blame the trucks, Civic Synthesis moves deliveries to 8 AM, and the Glooms fade. Concept: you can't punch a feeling; fix what caused it."],
  ['05 · The Ghost Bear Wants to Vote.webp', 'The Ghost Bear Wants to Vote', "A badger wizard summons a ghost bear to carry his groceries. Three years later the ghost bear asks to vote, Rule 4 says voters must have a body, and the town amends it to voters must live here. Concept: who counts as one of us? Every town has to keep re-answering."],
  ['06 · The Reactor Pitch.webp', 'The Reactor Pitch', "Sunpipe Power Co. pitches one teensy reactor. A ten-year simulation shows a sunny upper deck over a dark underdeck where a cub asks what the sun is, so the town votes no and approves solar roofs instead. Concept: simulate before you build, and look at who ends up underneath."],
  ['07 · King Echo Visits.webp', 'King Echo Visits', "A bat king with giant ears boasts that he hears every whisper in his kingdom. Juniper shows him journals where people choose what to share, and he admits his citizens whisper less lately. Concept: listening is a gift when it's invited; uninvited, it's surveillance."],
  ['08 · Goldilocks, Data Scientist.webp', 'Goldilocks, Data Scientist', "In a lab coat, Goldilocks A/B/C-tests porridge, chairs and beds, breaks chair C and falls asleep mid-note. The three bears ask whether anyone agreed to this study; she asks if there is an ethics board. After the folk tale. Concept: ask before you experiment on someone's home."],
  ["09 · Eeyore's Birthday.webp", "Eeyore's Birthday", "A mood model flags a gloomy donkey at 2 out of 10 and proposes 400 confetti cannons. Instead, friends bring an empty pot and a popped balloon: mood still 2, belonging 10. After A. A. Milne's Winnie-the-Pooh (1926). Concept: not everyone needs fixing; everyone needs including."],
  ["10 · Baloo's Civics Class.webp", "Baloo's Civics Class", "Baloo teaches cubs the Law in a jungle classroom, drawing me, neighbors and town as one loop beside Kipling's line about the Pack and the Wolf. After Rudyard Kipling's Jungle Books (1894–95). Concept: strong neighbors make a strong town, and a strong town makes strong neighbors."],
  ['11 · Pleasantdale, 100% Happy.webp', 'Pleasantdale: 100% Happy', "Pleasantdale's billboard claims 100% happiness from a survey whose only answers are very and extremely, while unhappy residents ride the Grumbleton Express out of town. Concept: before you trust a perfect number, ask who's missing from it (survivorship bias)."],
  ['12 · New Here.webp', 'New Here', "An armadillo arrives wearing a new-here tag and waits six days for a hello, until a new rule makes every tag ping three neighbors. By day 30 the tag reads not new anymore. Concept: welcome is a system, not luck."],
  ['13 · The Statue Glitch.webp', 'The Statue Glitch', "The town remembers the founder statue holding a honey pot; the digital twin says fish. Old photos show both, because the pot was stolen in 1998, so the record history now keeps both versions. Concept: keep the history, not just the latest version."],
  ['14 · The Audit.webp', 'The Audit', "An owl auditor scores Pip's honey for grandma at minus one after the smoky truck, the tired bees and the plastic jar. Nobody has ever scored positive, so the owl adds columns for tried their best and learned something. Concept: if nobody can pass your test, fix the test."],
];
const civicComicMetadata = Object.fromEntries(civicComics.map(([file, title, description], i) =>
  [civicComicsFolder + file, { title: `${title} — HappyBearLandia Comics No. ${i + 1}`, description }]));
export const BRAINDANCE_IMPACT_NOTE = 'Braindance explores how shared, inspectable 3D reconstructions could make complex evidence easier to understand, test, and discuss. Lawyers and judges could compare competing accounts in spatial context; financial analysts and researchers across academia and industry could revisit physical conditions, examine assumptions, and communicate findings more clearly. The ambition is faster evidence review, less avoidable ambiguity, and decisions whose factual basis is easier to explain and challenge. Effects on case duration, factual errors, and mistrials remain to be measured.';

const featuredMetadata = Object.freeze({
  'prism-swarm.html': {
    title: 'Prism Swarm',
    description: 'Spin a glass cube to explore six particle portals. Stir the grains with your pointer, press Space to send a pulse into the nebula, or turn on spatial audio. Built with Three.js and WebGPU, with a WebGL 2 fallback. Inspired by Luis Bizarro’s Vitrine.'
  },
  'rainbow-avatar-arena.html': {
    title: 'Rainbow Avatar Arena — WebGPU Mirror Playground',
    description: 'A two-player free-roam fantasy arena with 100 original creature, digital-monster, sushi and magical avatar variations. Walk with WASD and arrow keys, change forms any time, and explore a glossy pastel stage. The mirror uses the Three.js WebGPU roughness reflection demo technique: TSL reflector(), mipmaps, animated noise and textureBicubic(). Adjust chrome, aurora, liquid and frosted finishes; a browser-local illustrated fallback appears if the 3D renderer is unavailable.'
  },
  'starfall.html': {
    title: 'Starfall — A Glittering Sky',
    description: 'A rainbow river winds through silver clouds beneath a crescent moon. Drag to look around, tap to scatter stars, or turn on the chimes. Choose from five palettes in this Three.js and WebGPU particle study inspired by Jen Panepinto’s Notae Ex Spatio.'
  },
  'golden-geodesic.html': {
    title: 'The Golden Geodesic',
    description: 'Rotate a sphere of blue triangles around a spiral of particles. Click the mesh to open a gap, then follow the gold rim as the surface knits itself back together. This interactive Three.js and D3 animation illustrates a spherical memory model.'
  },
  'archon-thoughts-chaos.html': {
    title: 'Archon — Thoughts & Chaos',
    description: 'An original StarCraft II–inspired psionic storm in Three.js and D3: orbit the Archon, raise the chaos intensity, trigger energy pulses, and cast your own thoughts into a draggable force network. Fictional interactive art, not a literal model of minds.'
  },
  'in-gods-imagination.html': {
    title: 'In God’s Imagination',
    description: 'Follow a blue flame into a starry eye and discover a bonsai encircled by two comets. Drag the timeline to explore the ten-second loop, or turn on the original score. An interactive Three.js and D3 interpretation of the cosmic animation by @B1T_B0Y.'
  },
  'rumor-mill-pixel-market.html': {
    title: 'Rumor Mill · Pixel Market',
    description: 'Drag fictional headlines onto six communities of one million or eight million people. Track meme stocks, RAM prices and public trust as rumors spread, readers check the facts and two silicon refineries compete for funding.'
  },
  'underclay.html': {
    title: 'Underclay — The Sleeping Clock',
    description: 'A handmade claymation-style adventure in an original underground village. Wander between crooked houses, meet three unusual villagers, collect a gear, a melody and a spark, and wake a sleeping clock. Play with Three.js and an interactive D3 quest map; a self-contained clay renderer works if 3D is unavailable.'
  },
  'consensus-chamber.html': {
    title: 'Consensus Chamber — Collective Choice',
    description: 'An interactive Three.js and D3 gallery of synthetic citizens gathering around a luminous ballot cube. Cast fictional votes, animate agreement pulses, change population size and explore the chamber from multiple angles. An interactive Canvas fallback works when external 3D libraries cannot load.'
  },
  'neural-museum.html': {
    title: 'Neural Museum — The Living Mind',
    description: 'Explore a luminous synthetic mind inside a dark exhibition hall with neural filaments, orbiting signal arcs, exhibit kiosks and interactive D3 activity dashboards. Includes camera presets, neural pulses and a tested Canvas 3D fallback when WebGL or external modules are unavailable.'
  },
  'arcana-spells.html': {
    title: 'Arcana — Spell Theatre',
    description: 'Send 24 burning swords into a moonlit lake, call down lightning or watch a luminous whale breach. Choose one of six spells with the icons or keys 1–6. Drag to orbit, slow the cast or pause and step through it with the arrow keys. Includes bright flashes and optional sound. Built with Three.js, WebGPU and a WebGL 2 fallback.'
  },
  'earth-splat-webgpu-mapbox.html': {
    title: 'Earth / Splat — WebGPU Mapbox World Explorer',
    description: 'Navigate from the whole Earth to city, neighborhood, and street block using a fixed budget of one million GPU-rendered, Gaussian-shaped point sprites. Optionally load live Mapbox satellite imagery, Terrain-RGB elevation tiles, and Streets building footprints with a public token. The scene is a tile-driven approximation, not a trained 3D Gaussian-splat scan; a 2D geographic preview is provided when WebGPU is unavailable.'
  },
  'sensory-reality-puppet-theater.html': {
    title: 'The Perception Chamber · Sensory Puppet Theater',
    description: 'An interactive Three.js and D3 painting with a seated observer, five sensory channels, and four groups of fictional people pulling symbolic strings that change the simulated environment. Explore influence without implying literal mind control.'
  },

  'civic-311/neighborhood-suitability-atlas.html': {
    title: 'Neighborhood Suitability Atlas',
    description: 'Choose when you want to hear live music or avoid barking. Compare two sides of a building across eight simulated Fridays, then explore 50 NYC Open Data sources, including 311 noise reports and park events.'
  },
  'reddit-made-helios.html': { title: 'reddit made helios', description: 'A community-inspired Helios field note with a live planet-formation experiment and a searchable Bills mockup: the original 100 proposals plus Bill 311 on open service-request data.' },
  'source-particle-study.html': {
    title: 'Source — Particle Study',
    description: 'A rotating crystal sends a beam of light through a funnel of white particles into a whirlpool. Drag to orbit the sculpture, scrub the 12-second loop or turn on ambient sound. An interactive Three.js and D3 study after A. L. Crego’s Source.'
  },
  'particle-universe.html': { title: 'Particle Universe Laboratory', description: 'Explore emergent GPU worlds, combine local rules in a species matrix editor, compare seeded experiments, and inspect the governing mechanisms and curated presets. Three.js WebGPU rendering with D3 measurements; synthetic educational models.' },
  'particle-compute-atlas.html': { title: 'Particle Compute Atlas — Thirty Emergent Worlds', description: 'Thirty interactive WebGPU compute experiments: flocking, gravity, fluids, living networks, synthetic ecosystems, cities and typography. Seeded experiments, 4K–65K presets, per-model controls and live GPU measurements.' },
  'emergent-particle-lab.html': { title: 'Emergence Engine — Flocking & Gravity', description: 'The original Emergence Engine, expanded into the Particle Compute Atlas. Start with spatial-grid flocking and approximate particle-mesh gravity, then explore all thirty modes.' },
  'braindance-room-investigator.html': {
    title: 'Braindance Room Investigator',
    description: "Capture a room with your webcam, explore image layers and annotated objects in Three.js, and pin evidence as clues. Local capture and case export work in the browser. Multi-view photogrammetry continues in the owner's private GPU studio.\n\n" + BRAINDANCE_IMPACT_NOTE
  },
  'shadow-storm.html': {
    title: "Shadow Storm — Thousand Shinobi",
    description: "A Naruto-inspired 3D ninja arena with 1,000 shadow clones, Rasengan, shuriken, substitution, henge, and fireball jutsu. Select clones with the mouse, assign control groups, and coordinate squads by voice or keyboard while recovering three scrolls and defeating the rogue captain. On-device voice keeps microphone audio on your device."
  },
  'witty-banter-simulator.html': {
    title: 'Quip — Witty Banter Simulator',
    description: 'A browser-local scripted banter simulator with four personalities, five scenes, adjustable sass, suggested comebacks, and autoplay. Trade friendly one-liners or watch both sides spar.'
  },
  'wildshift.html': {
    title: 'Wildshift — Escape from the Kestrel',
    description: 'Steal a morphing cube and escape a prison ship in this first-person Three.js game. Slip through a vent as a gecko, claw through a lock as a panther and fly over a security barrier as a falcon. Defeat the warden to reach the last escape pod. Supports WebGPU and WebGL 2.'
  },
  'frostbanner-ridge.html': {
    title: 'Frostbanner Ridge 3D',
    description: 'Play a shapeshifting druid and lead ten penguin teammates by voice in a snowy capture-the-flag match. Hold V to ask for a plan, call spells or send your rogue through the village. Drag to orbit the Three.js world, with WebGPU and WebGL 2 support.'
  },
  'chimefall-pachinko.html': {
    title: 'Chimefall Pachinko',
    description: 'Time a drop into the red pocket on each of three spinning plates. Follow one steel ball down the musical tower for a 5,000-point jackpot, or launch it through the pin board and catch the golden star. Built with Three.js and Jolt Physics.'
  },
  'midnight-pickup.html': {
    title: 'Midnight Pickup',
    description: 'A UFO hovers over the campfire. Pick a camper, cow or corgi and ride the tractor beam up to meet two alien pilots. Visit Saturn and Mars, then ask for a lift home. Press C to switch characters and Space to beam up, or use the on-screen controls.'
  },
  'emberdeep.html': {
    title: 'Emberdeep — Cellular Spellcraft',
    description: 'A Noita-inspired exploration game in a living pixel cavern. Recover three sigils with five spells: flowing water quenches spreading fire into steam, frost freezes pools, lightning conducts through connected liquids, and Burrow carves stone into falling debris. A cellular automata grid simulates the materials. Keyboard and touch controls; no login required.'
  },
  'sonic-water.html': {
    title: 'Sonic Water — Voice Ripple Lab',
    description: 'Speak, hum or play music into a field of water. Drag up to eight speakers, route bass, mids and treble, and watch ripples interfere. Native WebGPU analyzes 512 frequency bins and drives a 65,536-cell water simulation. Includes a silent demo signal, optional test tone, overhead view, three water materials and an explicitly labeled CPU compatibility mode. Microphone audio stays on your device.'
  },
  'disagreement-observatory.html': {
    title: 'Disagreement Observatory — Conversation & Memory Lab',
    description: 'Voice debate with D–8, three fictional scenarios, 18 branching memories, editable needs and wants portraits, disagreement pyramid, Toulmin structure, persuasion cues, conversational moves and disposition meters. Discover memories through questions and export your round. Local rules, no AI judge.'
  },
  'empress-curator-lauren-whiting.html': {
    title: 'Empress Curator Lauren Whiting — Three.js Museum Character',
    description: 'Speak to an original stylized, fictional Empress Curator Lauren Whiting in a Three.js gallery. Interactive 3D avatar with a crown, animated reactions, a guided local conversation and optional server-side OpenAI dialogue. Explore the Empress Protocol CTF, essay writing, art and Digital Pensieve exhibits. Not the real person or an authenticated likeness.'
  },
  'signal-sphere-journal.html': {
    title: 'Signal Sphere — Memory Journal',
    description: 'Pick a date to change the pattern of light reflected in the lake. Write a journal entry and an on-device language model turns your words into an animated memory. Watch a sailboat cross the water or lanterns rise into the night. The calendar opens with fictional samples. Choose Open Full Screen before writing to save entries in this browser.'
  },
  'living-pensieve.html': {
    title: 'Living Pensieve — Thoughts Made of Light',
    description: 'A luminous particle companion that transforms into a human presence, firefly forest, spiral galaxy, moonlit ocean, phoenix and connected memory diagram. Native WebGPU compute shaders animate up to 262,144 particles. Speak or type a thought, scatter and reform the light, adjust the atmosphere, and save visual moments. Guided controls work locally; optional OpenAI conversation uses the museum backend.'
  },
  'pensieve-and-consensus.html': {
    title: 'Pensieve — A World of Thoughts',
    description: 'Two WebGPU particle worlds: recall a memory as a tree of light, face, galaxy or dream, then explore planetary consensus across six synthetic communities. Scatter and reform particles, orbit the scenes, adjust open-mindedness and cross-community dialogue, and follow live opinion metrics. Automatic WebGL2 and Canvas fallbacks.'
  },
  'planetary-consensus.html': {
    title: 'Planetary Consensus — A World of Many Voices',
    description: 'Explore up to two million synthetic citizens exchanging information, reconsidering opinions and forming eight adaptive communities. WebGPU compute simulation with linked D3 opinion distributions, community charts and exchange history. Compare open dialogue, echo chambers, bridge builders and fixed minorities; a clearly labeled CPU fallback runs where WebGPU is unavailable.'
  },
  'voice-diagnostics.html': {
    title: 'Voice Lab — Microphone Diagnostics',
    description: 'Troubleshoot voice games: check browser permissions, iframe policy, actual microphone input with a local audio meter, and speech recognition separately. Includes Chrome, macOS and cloud browser setup.'
  },
  'symphonia-last-seraph.html': {
    title: 'Symphonia · The Last Seraph',
    description: 'A Tales of Symphonia fan battle: command Lloyd, Genis, Colette and Raine against Mithos across three phases. Three.js WebGPU, elemental artes, party switching, Unison attacks and optional voice incantations.'
  },
  'voice-sorcerer.html': {
    title: 'Voice Sorcerer',
    description: 'Speak spells to sculpt one million Three.js WebGPU compute particles into a dragon, tornado, shield or galaxy. Layer fire, frost, lightning and forces to discover ten combinations. Voice, typed commands and spellbook controls; reduced WebGL preview when needed.'
  },
  'voice-warsong-gulch.html': {
    title: 'Warsong Gulch — Voice Battleground',
    description: 'Command ten different fantasy classes against ten CPU opponents in a 3D capture-the-flag game. One hundred spells, tactical pause, autonomous teammates, voice or typed orders, and microphone permission diagnostics.'
  },
  'voice-arathi-basin.html': {
    title: 'Arathi Basin — Voice Battleground',
    description: 'A 3D ten-versus-ten resource battle for Stables, Farm, Blacksmith, Lumber Mill and Gold Mine. Capture and hold bases, command your party by voice, and race to 1,500 resources with one hundred class spells.'
  },
  'alterac-valley.html': {
    title: 'Alterac Valley — 200-Agent Simulation',
    description: 'One hundred Alliance and one hundred Horde agents, ten distinct classes and thirty spells per class. A snowy 3D tactical battleground with graveyards, towers, mines, runes, rage, energy, autonomous combat, commandable squads, and seeded replays.'
  },
  'aurora-karaoke.html': {
    title: 'Aurora Karaoke — Find Your Frequency',
    description: 'Sing or hum three original songs into a glowing Three.js particle universe. Web Audio tracks your pitch, D3 shows your voice beside the melody, and accurate notes unlock sustain bonuses, streak multipliers and star power. Audio stays on your device; a simulated demo needs no microphone.'
  },
  'pokemon-voice-particles.html': {
    title: 'Kanto Voice Particles',
    description: 'Summon the original 150 Pokémon, from Bulbasaur to Mewtwo, as thousands of Three.js and WebGPU particles. Use OpenAI voice commands to attack, evolve, scatter and regroup, or identify silhouettes in a ten-encounter Mystery Run and build a saved collection. Buttons and typed commands work without a microphone.'
  },
  'echo-swarm.html': {
    title: 'Echo Swarm',
    description: 'A voice-controlled particle game: sculpt glowing particles into galaxies, rings, hearts and butterflies, chain transformations, or complete five Echo Trials. Presets and typed commands run locally; connect the OpenAI backend for freeform speech.'
  },
  'prime-radiant-dashboard.html': {
    title: 'Prime Radiant Dashboard',
    description: "Asimov's Prime Radiant built the way it could be in real life, running on a simulated country: how far reality has drifted from the Plan, how much to trust the forecast, the Seldon crisis nearly every future passes through, and the branch point where a small push matters most. Pick a policy and the 2,000 simulated futures redraw; the model's own code hangs at the foot."
  },
  'pensieve-terminal.html': {
    title: 'Pensieve Terminal — A Hundred Possible Futures',
    description: 'A terminal, voice commands and shared visual controls for a real WebAssembly simulation. Compare matched synthetic futures, search memories in local SQLite, choose a 1–5 GB collection budget, export experiments and synchronize a folder you control.'
  },
  'area-51-telepathy.html': {
    title: 'Area 51 — The Night Telepathy Was Invented',
    description: 'A cartoon cutaway of Area 51 at night. Under the hangar, two alien scientists in colander helmets test a telepathy machine: the first thought arrives as jello, the second reaches Bessie the cow, and on the third their brainwaves lock at 51 Hz. Then type your own thought and beam it between them.'
  },
  'netherbrain-atlas.html': {
    title: 'The Netherbrain Atlas',
    description: 'Every Netherbrain and Rainbow Brain diagram from four repositories, together in one hall: the original vector Netherbrain, the Rainbow Brain Chronicles timeline from 2019 to 2033, the Rainbow Pensieve garden, the Prism of Many Minds and its constellation of ideas. A fictional Baldur’s Gate 3 fan parody.'
  },
  'voice-dispatch.html': {
    title: 'Voice Dispatch — Twenty Agents You Talk To',
    description: 'Say what you want and a dispatcher splits it into tasks for a team of 20 AI agents, from Architect to Ops, on a strip board you can watch. Agents hand follow-up work to each other, capped per order or held for your OK, and results are read back aloud. Bring your own Anthropic API key; a sample board runs without one.'
  },
  'feed-check.html': {
    title: 'Feed Check: Organic, Coordinated, or Fake?',
    description: 'Drop in a screenshot of a recommendations feed and Claude reads each post, rating it as organic, coordinated, fake news, or designed news, with the signals behind each call and what a single screenshot cannot show. A made-up sample feed runs without any upload.'
  },
  'temperance-quarter-pans.html': {
    title: 'Filling Temperance Quarter Pans',
    description: 'An oddly satisfying watercolor ASMR scene in three.js: a glass dropper fills twelve quarter pans in a tin, one calm color at a time. Paint ripples where the stream lands, pigment swirls and settles, shimmer colors sparkle as you orbit, and a Temperance swatch card paints itself as each pan fills.'
  },
  'pours/2026-12-05/helios-law-town.html': {
    title: 'Helios Law Town',
    description: 'Pick any of the 100 Helios laws on a ten-by-ten wall and watch one simulated town of about 2,300 residents change over ten years. Gold residents are better off with the law than the same people, with the same luck, without it; blue are worse off. A row puts a whole area of life into law at once.'
  },
  'pours/2026-11-30/monday-morning-room.html': {
    title: 'Room at 8:10 AM',
    description: 'A Monday-morning webcam selfie, rebuilt as a room you can walk around: cream paneled walls, a cherry bookshelf, a witch-hat lamp and a low-poly figure in a brown parka mid-sip. The light switch and the lamp work, the window skips to night, and the laptop shows a live webcam feed.'
  },
  'pours/2026-12-05/simulate-before-you-legislate.html': {
    title: 'Simulate Before You Legislate',
    description: 'Excerpts of the U.S. Constitution sort into parameters, rules, objectives, meta-rules and behavior, then run a simulated world. Real veto data (112 of 2,599 overridden) tunes its behavior, and Article V rewrites the text. Click to propose an amendment.'
  },
  'pours/2026-12-05/eight-billion-blogs.html': {
    title: 'Eight Billion Blogs, One Conversation',
    description: 'How every blog on Earth could talk to every other. Private AI agents send each writer’s chosen claims up a five-level tree of cited summaries, from circles of about 150 people to one planet, while daily briefs and introductions flow back down. Click a level to see what it does; the full design and its numbers are inside.'
  },
  'dreamcaster.html': {
    title: 'Dreamcaster',
    description: 'Send Theo four dreams a night across a 7 to 10 year window, then read what he did the next morning, usually a new scheme to win back his ex. Scores climb a top-1000 board.'
  },
  ...civicComicMetadata,
  'subtext-ai-sitcom.html': {
    title: 'Subtext — An AI Sitcom With the Implications Shown',
    description: 'A sitcom where nothing happens and every line is annotated: a red pen circles the loaded word, the script notes what each line presupposes, means and leads to, and pasted YouTube transcripts are performed by the cast.'
  },
  'same-deck-different-planet.html': {
    title: 'Same Deck, Different Planet',
    description: 'One all-hands deck, two rooms of stick figures, zero shared understanding. Pick any two of seven audiences (engineers, executives, marketing, legal, interns, cats, aliens) and watch each hear something different on every slide, from "Quick sync?" to a lone thumbs-up, while a meter scores the miscommunication.'
  },
  'contraption-voice-workshop.html': {
    title: 'Contraption Lab — Voice Workshop',
    description: 'Build Rube Goldberg machines with 57 parts, Jolt physics and Three.js. Try three starter machines or an empty workbench, then place parts and control the experiment with typed or voice commands.'
  },
  'contraption-lab.html': {
    title: 'Contraption Lab — Chain-Reaction Workshop',
    description: 'A Rube Goldberg puzzle game on a pegboard: place planks, dominoes, seesaws, fans and conveyors, then run the machine on Jolt physics in three.js WebGPU. Eight machines from one plank to a full chain, plus a sandbox.'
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
  'range-of-visions.html': {
    title: 'Range of Visions',
    description: 'A twilight archery range where every letter you type or speak is loosed as an arrow at a bullseye, and every finished word rises into the sky as a vision made of glowing particles.'
  },
  'psychic-counsel.html': {
    title: 'Psychic Counsel — Mind Over Malpractice',
    description: 'Investigate an altered memory in a first-person law office. Read minds, throw mugs with telekinesis and make a simulated audience laugh.'
  },
  'comlink-meridian.html': {
    title: 'Comlink Meridian — First-Person Simulator',
    description: 'Walk through a simulated city with a persistent augmented-reality comlink, Atlas dialogue that changes the scene, adjustable realism, and interactive pedestrians with branching conversations.'
  },
  'five-blogs-one-constitutional-amendment.html': {
    title: 'Five Blogs, One Amendment — Helios Drafting Room',
    description: 'A self-playing mockup of the Helios reader: five blogs that rarely agree are read, and their ideas run as colored threads into one draft amendment for the U.S., Texas or the Helios constitution.'
  },
  'the-mountain-flood.html': {
    title: 'The Mountain Flood',
    description: 'A cel-shaded valley under a snow-capped mountain storms and floods: rain, lightning and snowmelt streams raise the water until only the summit is left, an island ringed in foam. Scrub the timeline or orbit the scene.'
  },
  'comlink-meridian-concept.jpg': {
    title: 'Comlink Meridian — Concept Art',
    description: 'Cinematic first-person concept art of a simulated city promenade, with subtle digital artifacts and an always-visible top-right comlink HUD.'
  },
  'The Clip Museum.html': {
    title: 'The Clip Museum',
    description: 'A walkable gallery hall that visitors fill in. Paste a YouTube link at any of its thirteen empty screens and it goes up and starts playing, muted until you walk up close. What you hang stays in your browser. Concept: a commons is whatever its visitors put on the walls.'
  },
  'the-six-factions.html': {
    title: 'The Six Factions — Six Tokens, One Ring',
    description: 'Mushrooms, weed, video games, yoga, bioreactors and README editors as six factions, each paying its own token for a different kind of work. A deed raises your standing with its faction and lowers it with the rival across the ring, and neighbors team up on ally quests. Concept: when every kind of contribution has a group that rewards it, everyone finds a home faction.'
  },
  'point-cloud-walk.html': {
    title: 'Point Cloud Walk — Cross Sections as You Walk',
    description: 'Walk through a LiDAR-style point cloud of a small plaza, about 457,000 points, while a laser-red slice follows you and a drawing sheet draws it as a live 2D section: a floor plan at waist height, a cross section ahead of you, or a long section along your view. Climb the stairs and the floor plan turns into the upper floor. Concept: a cut shows what a surface hides.'
  },
  'courtroom-clash.html': {
    title: 'Courtroom Clash — The Midnight Croissant',
    description: 'An anime courtroom drama in cel-shaded three.js. Cross-examine a nervous pastry chef: press him for details, present evidence from the case file and shout OBJECTION! when a statement breaks, with camera whip pans, speed lines and a witness breakdown. Wrong evidence costs the judge\'s patience. Original cast; free camera to tour the room.'
  },
  'idea-commons-nano-machine-lab.html': {
    title: 'Idea Commons & Nano Machine Lab',
    description: 'A three-panel interactive studio: write a civic idea or fictional nanomachine specification, compile local perspectives, and watch 720 particles respond to directives such as attract, orbit, pulse, assemble, flow, shield and disperse. The museum edition is self-contained and uses illustrative local logic, not live votes or real nanotechnology.'
  },
  'heliosai-01-agreement-attractor.html': {
    title: 'HELIOSAI · Agreement Attractor',
    description: 'Release ideas as particles. Click near a particle to attract it toward shared support; right-click to repel or mark dissent. Clusters that stabilize represent emerging shared goals.'
  },
  'heliosai-02-2036-bubble-chart.html': {
    title: 'HELIOSAI · 2036 Bubble Chart',
    description: 'Interactive bubble chart of projected 2036 futures. Resize and drag bubbles representing different civic scenarios and watch how emphasis shifts collective outcomes.'
  },
  'heliosai-03-quadratic-vote.html': {
    title: 'HELIOSAI · Quadratic Vote',
    description: 'Allocate a fixed budget of voice credits across proposals. Cost grows with the square of votes, so strong preferences cost more and reveal intensity of support.'
  },
  'heliosai-04-needs-first.html': {
    title: 'HELIOSAI · Needs First',
    description: 'Rank basic needs against wants. Drag items into priority tiers and see how the system reorders resources when survival and dignity come before luxury.'
  },
  'heliosai-05-ballot-builder.html': {
    title: 'HELIOSAI · Ballot Builder',
    description: 'Compose a multi-option ballot. Add choices, set voting rules, and preview how different systems (ranked, approval, quadratic) change the winner.'
  },
  'heliosai-06-consequence-cascade.html': {
    title: 'HELIOSAI · Consequence Cascade',
    description: 'Chain decisions forward. Each choice spawns downstream effects; click to expand or prune branches and observe second- and third-order civic impacts.'
  },
  'heliosai-07-think-together.html': {
    title: 'HELIOSAI · Think Together',
    description: 'A shared circle of ideas. Add thoughts that orbit a common center; click to strengthen links between related concepts until a consensus cluster forms.'
  },
  'heliosai-08-global-ballot.html': {
    title: 'HELIOSAI · Global Ballot',
    description: 'Simulate regional support across continents. Adjust thresholds and watch a world map light up as a proposal approaches global majority or supermajority.'
  },
  'heliosai-09-goal-seed.html': {
    title: 'HELIOSAI · Goal Seed',
    description: 'Plant a shared goal and watch it grow. Water it with agreement, prune dissent, and see how collective tending turns a seed into a flourishing objective.'
  },
  'heliosai-10-communal-lab.html': {
    title: 'HELIOSAI · Communal Lab Station',
    description: 'Four stations in a shared lab: propose, simulate, vote, and iterate. Move a civic idea through the stations and observe how collaboration refines it.'
  }
});
export const descriptionFor = path => featuredMetadata[path]?.description || '';
export const titleFor = path => {
  if (featuredMetadata[path]) return featuredMetadata[path].title;
  const parts = path.replace(/\.[^.]+$/, '').split('/');
  const name = parts.at(-1).toLowerCase() === 'index' && parts.length > 1 ? parts.at(-2) : parts.at(-1);
  // Capitalize each word, but not the letter after an apostrophe ("Eeyore's", not "Eeyore'S").
  return name.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/(^|[^\w'’])(\w)/g, (m, pre, c) => pre + c.toUpperCase());
};
export function categoryFor(path) {
  if (path === 'rainbow-avatar-arena.html') return 'Games & meaning';
  if (path === 'wildshift.html') return 'Games & meaning';
  if (path === 'frostbanner-ridge.html') return 'Games & meaning';
  if (path === 'chimefall-pachinko.html') return 'Games & meaning';
  if (path === 'midnight-pickup.html') return 'Games & meaning';
  if (path === 'rumor-mill-pixel-market.html') return 'Games & meaning';
  if (path === 'underclay.html') return 'Games & meaning';
  if (path === 'consensus-chamber.html') return 'Society & democracy';
  if (path === 'neural-museum.html') return 'Memory & mind';
  if (path === 'earth-splat-webgpu-mapbox.html') return 'Worlds & simulation';
  if (path === 'reddit-made-helios.html') return 'Society & democracy';
  if (/^(particle-universe|particle-compute-atlas|emergent-particle-lab)\.html$/.test(path)) return 'Science & discovery';
  if (path === 'golden-geodesic.html') return 'Science & discovery';
  if (path === 'braindance-room-investigator.html') return 'Science & discovery';
  if (/^shadow-storm\.html$/i.test(path)) return 'Games & meaning';
  if (path === 'disagreement-observatory.html') return 'Memory & mind';
  if (path === 'sensory-reality-puppet-theater.html') return 'Memory & mind';
  if (/^witty-banter-simulator\.html$|^emberdeep\.html$/i.test(path)) return 'Games & meaning';
  if (path === 'planetary-consensus.html') return 'Society & democracy';
  if (/^sonic-water\.html$/i.test(path)) return 'Science & discovery';
  if (/llama-tools-magazine|github-pr-merge-audit|voice-dispatch|voice-diagnostics/i.test(path)) return 'Tools & craft';
  if (/aurora-karaoke|play-why-|contraption-lab|contraption-voice-workshop|same-deck-different-planet|the-six-factions|courtroom-clash|echo-swarm|pokemon-voice-particles|voice-warsong-gulch|voice-arathi-basin|alterac-valley|voice-sorcerer|symphonia-last-seraph/i.test(path)) return 'Games & meaning';
  if (/comlink|meridian|point-cloud-walk/i.test(path)) return 'Worlds & simulation';
  if (/politic|law|vote|voting|ballot|civic|govern|policy|democra|justice|rights|court|senate|congress|parliament|constitution|election|collective|decision|eight-billion-blogs|heliosai-|prime-radiant-dashboard/i.test(path)) return 'Society & democracy';
  if (/periodic|element|molecul|atom|chem|physics|energy|neuro|brain|science|electron|quantum|solar|planet|globe|orbit|space|galax|cosmo/i.test(path)) return 'Science & discovery';
  if (/memory|memories|pensieve|thought|dream|mind|conscious|journal|range-of-visions|monday-morning-room|telepathy/i.test(path)) return 'Memory & mind';
  if (/ocean|forest|flower|petal|plant|nature|bear|swim|yoga|heart|rainbow|fire|sky|garden|life|tree|mountain|flood/i.test(path)) return 'Nature & life';
  return 'Art & experiments';
}
export function collection(files) {
  return [...new Set(files.filter(isRenderable))].map(path => ({path, title: titleFor(path), description: descriptionFor(path), category: categoryFor(path), image: !/\.html?$/i.test(path)})).sort((a,b) => a.title.localeCompare(b.title));
}
export function filterCollection(items, query, category) {
  const terms = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  return items.filter(item => (!category || item.category === category) && terms.every(term => [item.title, item.description || '', item.category, item.path].join(' ').toLocaleLowerCase().includes(term)));
}
