// Deterministic, fictional journal corpus. No real people's data.
// IDs are 1..500,000,000. Virtual IDs do not imply physical R2 storage.
export const TOTAL = 500_000_000;
export const VERSION = 'synthetic-pensieve-v3';
export const DEFAULT_DAY = '2026-12-07';
export const GENRES = [
  'Personal diary','Unsent email','Constitutional amendment','Dream journal',
  'Gratitude list','Field observation','Argument rehearsal','Recipe notebook',
  'Science lab notes','Free verse poem','Work reflection','Travel postcard',
  'Family letter','Community petition','Game session log','Budget diary',
  'Apology draft','Short fiction','Meeting minutes','Voice memo',
  'Study notes','Care journal','Public comment','Letter to future self',
  'Art sketchbook','Neighborhood field report','Question list','Garden log',
  'Customer support email','Bug report','Love letter','Local history note',
  'Housing proposal','Fictional legal brief','Mental health check-in','Music rehearsal log'
];
export const THEMES = [
  ['Belonging','#62dfcc'],['Learning','#a3b2ff'],['Democracy','#ffcf80'],
  ['Care','#ff8eaf'],['Work','#7ed5ff'],['Freedom','#be9cff'],
  ['Nature','#85e3aa'],['Imagination','#cfa9ff'],['Uncertainty','#9aaad8'],
  ['Memory','#e9b07c'],['Play','#fab0cd'],['Housing','#ffe093'],
  ['Technology','#86e6eb'],['Time','#d5d1a7']
];
const MOODS = ['hopeful','conflicted','restless','amused','tender','focused','nostalgic','skeptical','curious','exhausted','generous','determined','quiet','silly','wistful','bewildered','energized','cautious'];
const SETTINGS = ['the bus stop at dawn','a small apartment kitchen','a rain-dark library','the neighborhood market','a shared workshop','an upstairs landing','a late train','a school hallway','a community garden','a cafe with mismatched chairs','a riverside path','a crowded kitchen','the corner of a workshop','a secondhand bookstore','a window facing the courtyard','an evening video call','the park beside a footbridge','a quiet warehouse','a long airport queue','an empty sports court'];
const PEOPLE = ['my neighbor','a friend','my cousin','a colleague','my teacher','the person beside me','someone at the counter','my younger self','our group','an old acquaintance','my grandmother','the bus driver','the librarian','a stranger','my sibling'];
const MOTIFS = ['a chipped blue mug','three yellow umbrellas','a note in the margin','an old paper map','a half-finished crossword','a red ribbon','a bicycle bell','a faded receipt','a jar of seeds','a small brass key','a paper crane','two mismatched socks','a staircase painted green','the first orange leaf','a cracked phone screen','a photograph without a caption'];
const DILEMMAS = ['whether to speak up or wait','how to make room for someone else','whether convenience has become a habit','what to do with a small mistake','why a familiar plan no longer fits','how to share responsibility fairly','what belongs in a public decision','how to be brave without pretending certainty','how to change my mind gracefully','whether to forgive an old disagreement','what I can genuinely finish this week','how to notice what I usually overlook'];
const VOICES = ['plainspoken','rambling','meticulous','dryly funny','earnest','skeptical','poetic','matter-of-fact','gentle','impatient','curious','reflective'];
const QUESTIONS = ['What could I test tomorrow?','Who was missing from the discussion?','What would a kind stranger notice?','Am I overlooking the easy solution?','Could this be an accident instead of a plan?','Would I make the same choice next year?','Is this really about resources, or about trust?','Which part could we simplify first?','What would make this proposal more fair?'];
const HOPES = ['make the conversation less brittle','leave the place a little kinder','build something that lasts','ask a better question','give someone more room to choose','keep the promise I made','learn enough to help','be less afraid of unfinished things','let a disagreement stay respectful','find a way to tell the truth gently','make a complicated idea legible','have one ordinary, excellent afternoon'];
const DETAILS = ['A door clicked shut just as the light changed.','The coffee cooled before I remembered to drink it.','Somebody laughed at the wrong moment and everybody relaxed.','A bird landed on the railing and inspected us.','The schedule was wrong by eleven minutes.','We were both using the same word for different things.','There was a line around the block, but nobody seemed in a hurry.','The little experiment failed in an interesting way.','A child asked the simplest question in the room.','Nothing dramatic happened; that is part of why I remember it.','A street musician played a melody I almost recognized.','One tiny repair made the whole room feel different.'];
const SUBJECTS = ['A thought I cannot shake','Three small observations','Please reconsider this','Notes before tomorrow','A different way forward','The interesting part','What I learned today','Not quite a conclusion','An honest question','Regarding our next meeting','Something worth trying','The version I almost sent'];
const POLICY_TOPICS = [
 ['Digital privacy','Each person has a presumptive right to inspect and challenge the use of their personal data.','Public agencies would need to document exceptions and provide review.','Could impose costs on small community organizations.'],
 ['Fair access to voting','Eligible voters shall have a clear, practical opportunity to cast and verify a ballot.','Transparent administration would strengthen public confidence.','Details must respect local administration and election integrity.'],
 ['Accessible civic records','Public rules and legislative changes shall be freely searchable in accessible formats.','People should be able to understand the rules affecting them.','Some records require careful protection of personal information.'],
 ['Due process for automated decisions','A consequential automated government decision shall be explainable and appealable.','A human review path can correct mistakes.','Review procedures could be slow without adequate staffing.'],
 ['Clean water safeguards','Government shall publish transparent standards for essential public drinking water.','Public reporting may help communities detect problems earlier.','Implementation must account for different local conditions.'],
 ['Public budget transparency','Public budgets shall be available in a consistent, readable open format.','Clear spending data could improve accountability.','Administrative work may fall unevenly on smaller jurisdictions.'],
 ['Civic deliberation','Public proposals shall include a visible opportunity for reasoned comment.','Structured disagreement may improve legislation.','Comment procedures should not allow procedural obstruction.'],
 ['Emergency powers review','Extraordinary emergency powers shall be subject to independent periodic review.','A review schedule protects both decisiveness and accountability.','Too-frequent review could impede urgent response.'],
 ['Public libraries','Every community shall be empowered to maintain equitable access to free public learning resources.','Libraries can make public learning practical across generations.','Funding responsibilities need careful definition.'],
 ['Fair housing process','People shall have clear notice and reasonable review rights when public housing decisions substantially affect them.','Clear process may reduce avoidable displacement.','Administrative requirements can delay urgent housing supply.'],
 ['Accessible public transport','Transportation programs shall publish accessibility plans and measurable progress reports.','Public mobility supports participation in civic life.','Rural and urban systems have different needs.'],
 ['Climate resilience','Public infrastructure planning shall disclose long-term climate and flood risk assumptions.','Transparency helps communities plan for uncertainty.','Forecast models are imperfect and may change.'],
 ['Open science','Publicly funded non-sensitive research results shall be made accessible under clearly stated exceptions.','Shared results accelerate learning and accountability.','Some sensitive data require restrictions.'],
 ['Protection from arbitrary surveillance','Public surveillance affecting ordinary civic activity shall be subject to clear laws and oversight.','Independent oversight helps protect freedom of association.','Specific threats may require narrowly tailored exceptions.'],
 ['Education transparency','Public education policy changes shall include accessible evidence summaries and opportunities for feedback.','Families and teachers deserve meaningful context.','Reporting can become burdensome if not streamlined.'],
 ['Public accessibility','Government online services shall provide accessible alternatives and straightforward appeal processes.','Accessibility enables people to use public services equally.','Legacy systems may require phased upgrades.']
];

const encode = (n) => BigInt(Math.trunc(n));
function mix64(value) { let x = BigInt.asUintN(64, value + 0x9e3779b97f4a7c15n); x = BigInt.asUintN(64,(x ^ (x >> 30n)) * 0xbf58476d1ce4e5b9n); x=BigInt.asUintN(64,(x ^ (x >> 27n))*0x94d049bb133111ebn); return BigInt.asUintN(64,x ^ (x >> 31n)); }
function dayNumber(day){ let v=0; for (const c of day) v = Math.imul(v,33)+c.charCodeAt(0)|0; return v>>>0; }
function randomFor(id,day){ let state = mix64(encode(id) ^ (BigInt(dayNumber(day)) << 27n) ^ 0x7359381b7263n); return (n)=>{state=mix64(state+BigInt(n+1)); return Number(state % 1000000n)/1000000;}; }
function choose(arr,r){return arr[Math.floor(r(1)*arr.length)%arr.length];}
function ordinalTime(r){const hh=6+Math.floor(r(2)*17), mm=Math.floor(r(3)*12)*5;return String(hh).padStart(2,'0')+':'+String(mm).padStart(2,'0');}
export function validId(id){const n=Number(id);return Number.isSafeInteger(n)&&n>=1&&n<=TOTAL;}
export function validDay(day){if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;const stamp=Date.parse(day+'T00:00:00Z');return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===day;}
export function descriptor(id,day=DEFAULT_DAY){
 if(!validId(id))throw new RangeError('Journal ID out of range');
 const n=Number(id),gi=(n-1)%GENRES.length,ti=Math.floor((n-1)/GENRES.length)%THEMES.length;
 const r=randomFor(n,day), mood=MOODS[Math.floor(r(4)*MOODS.length)];
 const related = THEMES[(ti+1+Math.floor(r(5)*(THEMES.length-1)))%THEMES.length][0];
 return {id:n,genre:GENRES[gi],theme:THEMES[ti][0],mood,relatedThemes:[related],day};
}
export function idFromOffset(offset,genre='all',theme='all'){
 if(!Number.isSafeInteger(Number(offset))||Number(offset)<0)return null;
 const o=Number(offset),G=GENRES.length,T=THEMES.length;
 let gi=genre==='all'?-1:GENRES.indexOf(genre);
 let ti=theme==='all'?-1:THEMES.findIndex(([name])=>name===theme);
 if((genre!=='all'&&gi<0)||(theme!=='all'&&ti<0))return null;
 let id;
 if(gi>=0&&ti>=0)id=1+gi+G*(ti+o*T);
 else if(gi>=0)id=1+gi+G*o;
 else if(ti>=0)id=1+(o%G)+G*(ti+Math.floor(o/G)*T);
 else id=1+o;
 return id<=TOTAL?id:null;
}
export function filterSize(genre='all',theme='all'){
 const G=GENRES.length,T=THEMES.length;
 const gi=genre==='all'?-1:GENRES.indexOf(genre),ti=theme==='all'?-1:THEMES.findIndex(([n])=>n===theme);
 if ((genre!=='all'&&gi<0)||(theme!=='all'&&ti<0))return 0;
 if(gi>=0&&ti>=0){const first=1+gi+G*ti;return first>TOTAL?0:1+Math.floor((TOTAL-first)/(G*T));}
 if(gi>=0){const first=1+gi;return first>TOTAL?0:1+Math.floor((TOTAL-first)/G);}
 if(ti>=0){const full=Math.floor(TOTAL/(G*T)),rem=TOTAL%(G*T),cycleStart=ti*G;return full*G+Math.max(0,Math.min(G,rem-cycleStart));}
 return TOTAL;
}
// Archive schema v3 stays stable. This explicit prose revision applies to newly
// generated journals; the already archived pilot pack remains legacy v3 prose.
export const GENERATOR_VERSION = 'synthetic-prose-v4';
const SCENARIOS_V4 = [
 ['repair a bicycle','a washer was missing from the brake assembly','borrow a matching part before tightening anything','the wheel turned freely in a second test','buy a new assembly','a safe journey'],
 ['plan the week’s groceries','the fresh vegetables cost more than the remaining allowance','compare frozen vegetables and leave room for a shared meal','the basket stayed within the planned amount','skip the price comparison','food that would last until Friday'],
 ['organize a neighborhood reading hour','the usual room had been reserved twice','ask both groups about a shorter shared session','the readers agreed to alternate the space','cancel without consulting anyone','a place where newcomers felt welcome'],
 ['divide the work on a small project','everyone thought somebody else owned the final check','write each task beside a volunteer’s name','the forgotten check finally had an owner','send another general reminder','a promise that could actually be kept'],
 ['reach an appointment across town','the connection left before the delayed bus arrived','compare the walking route with the next departure','the slower route left time to notice the river','keep waiting without checking the timetable','arriving without spending the whole day in a hurry'],
 ['understand a rejected application','the notice listed no reason that could be checked','request the decision criteria and a review date','the reply identified one missing document','guess what the office wanted','a decision somebody could explain'],
 ['repeat a tabletop water experiment','the two cups started at different temperatures','reset the cups and record the starting conditions','the second measurement changed less dramatically','call the first result a discovery','an observation that survived a fair comparison'],
 ['read a proposed public rule','the summary omitted the cost of making an appeal','write a comment asking for the missing assumptions','another reader found the same unanswered question','accept the summary as complete','rules ordinary people could understand'],
 ['care for a row of seedlings','small insects had curled the newest leaves','inspect the underside of each leaf before choosing a treatment','two plants recovered while one still needed attention','treat every bed the same way','a garden that could survive an imperfect caretaker'],
 ['compare two possible homes','the brighter room required a longer and more expensive commute','write down both the rent and the weekly travel cost','the cheaper-looking option stopped looking simple','choose from the listing photograph alone','a home that left enough time to live in it'],
 ['preserve a family story','two recollections disagreed about the order of events','keep both versions and mark the uncertain date','the disagreement became part of the record','choose the smoother story and erase the other','a memory that did not pretend to be a transcript'],
 ['practice a piece of music together','the melody rushed whenever the accompaniment became louder','play the difficult passage softly and count the rests','the group could hear where the rhythm slipped','start again at full volume','enough space to hear another player'],
 ['discuss noise in a shared building','the proposed practice hour overlapped with a neighbor’s rest','ask which hours were difficult before proposing a schedule','the neighbors found two evenings that worked','argue about who had the greater right to the room','a compromise nobody had to win'],
 ['trace a small software fault','the selected filter disappeared after reopening the panel','separate the saved selection from the temporary view state','the failing case became reproducible','patch the display without checking the saved data','a fix that would survive the next reload'],
 ['repair an awkward conversation','a hurried answer sounded like a dismissal','describe the interruption plainly and ask what was missed','the other person corrected one important assumption','explain the hurry before listening','an apology that did not ask for reassurance'],
 ['prepare a volunteer food distribution','the expected number of visitors changed during the shift','keep a visible tally and reserve a small buffer','the final portions reached the late arrivals','rely on the estimate from last week','help that was useful rather than merely well meant'],
 ['find a route through an unfamiliar town','rain had closed the path marked on the old map','ask about a crossing and mark the detour for the next traveler','the detour passed a courtyard absent from the guide','follow the faded arrow anyway','a route that could be revised'],
 ['finish a cooperative game session','the group disagreed about spending its last shared resource','let each player explain a different consequence before voting','the chosen route was riskier but everyone understood it','let the loudest player decide','an interesting story shared by the whole party'],
 ['write a letter of affection','the grand opening sounded borrowed from someone else','begin with a small thing the two characters actually noticed','the letter became shorter and more particular','add another sweeping promise','words that left room for an honest reply'],
 ['bake bread for a shared table','the dough rose slowly in the cooler room','wait longer and compare a small test piece','the second loaf had an uneven but promising crumb','add heat without checking the dough','something nourishing that did not have to be perfect'],
 ['explain a classroom idea','a simple question exposed a gap in the explanation','draw a second example and invite a counterexample','the new diagram made the limitation visible','repeat the original definition more loudly','understanding that could survive another question'],
 ['sort the month’s bills','a small recurring charge had become difficult to justify','compare the next payment with the repair fund before renewing','the repair fund gained a little breathing room','ignore the renewal because it seemed small','a budget that reflected actual priorities'],
 ['begin an unfinished picture','the carefully planned composition felt too symmetrical','make one uncertain mark and let the next decision answer it','the empty area became part of the subject','keep correcting the sketch without adding anything','a picture that could surprise its maker'],
 ['sort a cluttered drawer','an unfinished note reopened a promise nobody remembered clearly','write one practical next step instead of reconstructing every detail','the drawer stayed imperfect but one task became possible','turn the whole afternoon into an investigation','an ordinary task with a manageable ending']
];
const MOMENTS_V4 = [
 'A pencil rolled into the join between two tables.', 'The second attempt took longer but required less explaining.',
 'Someone crossed out a number and left the old number readable.', 'The room became quiet enough to hear water in the pipes.',
 'A folded shopping list became the back of a useful diagram.', 'Two people reached for the same chair and both laughed.',
 'The sign had been repaired with tape in a different color.', 'An extra cup appeared without anybody announcing a guest.',
 'A practical question interrupted an argument that had been going in circles.', 'The window reflected the room more clearly than the street.',
 'A promise sounded different when someone wrote down its date.', 'The smaller box contained the piece everyone had overlooked.',
 'A short silence changed the meaning of the answer that followed.', 'The first person to arrive stayed to help the last person leave.',
 'A receipt showed that the remembered price had been wrong.', 'An old label survived on an otherwise new container.',
 'The third example was easier to understand than the definition.', 'A distant radio repeated a phrase at exactly the wrong moment.',
 'One unfinished sentence was more useful than the polished paragraph.', 'The person taking notes asked who would read them later.',
 'A loose thread caught on the corner of the page.', 'The clock above the doorway had stopped at an ordinary time.',
 'A question written in the margin changed the plan for the afternoon.', 'Nobody noticed the repair until the small noise was gone.'
];
const RELATIONS_V4 = [
 'The disagreement felt smaller once both sides named what they were afraid of losing.',
 'One person wanted a quick answer; another needed time to translate the question.',
 'The person with the most experience was also the first to admit uncertainty.',
 'An offer of help became useful only after somebody asked what kind of help was wanted.',
 'A joke relieved the tension without answering the difficult part.',
 'The absent person’s needs were easy to overlook until someone said their name aloud.',
 'A habit that had once saved time was now making the work harder.',
 'The fairest option was inconvenient in a way nobody could distribute evenly.',
 'It was possible to understand the objection without agreeing with the proposed answer.',
 'The kindest sentence in the room was a request for a specific correction.',
 'A small boundary made the next conversation less defensive.',
 'The group’s apparent agreement concealed two different ideas of success.'
];
const AFTERTHOUGHTS_V4 = [
 'Next time, leave a record of the assumption as well as the conclusion.',
 'The result may look different to somebody who was not in the room.',
 'A reversible first step seems better than a promise too large to keep.',
 'There is still a difference between a useful explanation and the whole explanation.',
 'It would help to ask the quiet question before defending the loud answer.',
 'Nothing in this note proves that another person felt the same way.',
 'A small success deserves a description more precise than “everything worked.”',
 'The unresolved part can stay unresolved until there is better evidence.',
 'Tomorrow’s task is to check what changed, not to force today into a lesson.',
 'The cost of the choice includes the time somebody else must spend carrying it out.',
 'An ordinary improvement can matter without becoming a turning point.',
 'Keep the discarded alternative; circumstances may make it useful later.'
];
const PERSPECTIVES_V4 = [
 {name:'first person',actor:'I',possessive:'my',object:'me'},
 {name:'collective first person',actor:'We',possessive:'our',object:'us'},
 {name:'second person',actor:'You',possessive:'your',object:'you'},
 {name:'third person',actor:'The fictional narrator',possessive:'the narrator’s',object:'the narrator'}
];
const WRITING_LENGTHS_V4 = ['brief','standard','extended'];
const capV4 = text=>text.charAt(0).toUpperCase()+text.slice(1);
function sceneV4(c){
 const {view,scenario:s,setting,moment,voice}=c;
 const fact=`${view.actor} tried to ${s[0]} near ${setting}, but ${s[1]}.`;
 const decision=`${view.actor} decided to ${s[2]}; ${s[3]}.`;
 switch(voice){
  case 'rambling':return `The plan was to ${s[0]}. That sounds straightforward, and perhaps it should have been, except that ${s[1]}. ${moment} Somehow that became the detail ${view.actor==='I'?'I':view.actor.toLowerCase()} kept returning to. ${decision}`;
  case 'meticulous':return `Location: ${setting}. Goal: ${s[0]}. Constraint: ${s[1]}. Decision: ${s[2]}. Recorded result: ${s[3]}.`;
  case 'dryly funny':return `${fact} An excellent opportunity to discover how little a tidy plan knows about an untidy afternoon. ${decision}`;
  case 'earnest':return `${fact} What mattered was ${s[5]}, even if that sounded too serious for a small task. ${decision}`;
  case 'skeptical':return `${fact} That is the observation; the explanation remains provisional. ${decision} One successful attempt is still only one attempt.`;
  case 'poetic':return `Near ${setting}, ${s[0]} became a small weather system of its own: ${s[1]}. ${moment} ${decision}`;
  case 'matter-of-fact':return `Task: ${s[0]}. Problem: ${s[1]}. Action: ${s[2]}. Result: ${s[3]}.`;
  case 'gentle':return `${fact} There was no need to make a verdict out of a difficult afternoon. ${decision} The unfinished part could wait.`;
  case 'impatient':return `${capV4(s[0])}. That was the plan. Then: ${s[1]}. Enough guessing. ${decision}`;
  case 'curious':return `${fact} Was the obstacle really the obstacle, or merely the first thing anybody noticed? ${decision} What would another attempt reveal?`;
  case 'reflective':return `${fact} Looking back, the important part was the choice to ${s[2]}, rather than the tempting alternative to ${s[4]}. ${capV4(s[3])}.`;
  default:return `${fact} ${decision}`;
 }
}
function proseV4(d,r,context){
 const scenario=choose(SCENARIOS_V4,r),moment=choose(MOMENTS_V4,r),relation=choose(RELATIONS_V4,r),afterthought=choose(AFTERTHOUGHTS_V4,r),view=choose(PERSPECTIVES_V4,r),length=choose(WRITING_LENGTHS_V4,r),variant=Math.floor(r(207)*4);
 const c={...context,scenario,moment,relation,afterthought,view,length,variant};
 const {setting,person,motif,detail,hope,question,time,policy,subject,voice}=c;
 const s=scenario,scene=sceneV4(c),observation=`${detail} ${moment}`,counter=`An alternative was to ${s[4]}. The tradeoff was ${s[5]}.`,closing=`${afterthought} ${question}`;
 const header=`SYNTHETIC FICTION · ${d.genre.toUpperCase()}`;
 const note=length==='brief'?'':`\n\n${relation}`;
 const extended=length==='extended'?`\n\nThe part that resisted a neat conclusion was ${s[5]}. ${person} noticed ${motif}, while someone else remembered the order differently. Both details belong in the record, with their limits attached. ${afterthought}`:'';
 const chooseLayout=layouts=>layouts[variant];
 let body;
 switch(d.genre){
  case 'Personal diary': body=chooseLayout([
   `${d.day}, ${time}\n\n${scene}\n\n${observation}\n\n${closing}`,
   `Today in fragments\n• Place: ${setting}.\n• What mattered: ${s[5]}.\n• What changed: ${s[3]}.\n\n${scene}\n\nI called the mood ${d.mood}; that is one word for more than one feeling.`,
   `The part I nearly left out\n\n${observation}\n\n${scene}\n\n${counter}\n\nA question for tomorrow: ${question}`,
   `Before sleep\n\n${scene}\n\nEarlier, ${person} mentioned ${motif}. Later, that detail seemed less like a sign and more like something worth noticing.\n\n${afterthought}`]);break;
  case 'Unsent email': body=chooseLayout([
   `To: [fictional colleague]\nSubject: ${subject}\n\nHello,\n\n${scene}\n\nCould we compare the alternative to ${s[4]} before the next decision? ${question}\n\nThanks for considering it,\nAn imaginary sender`,
   `To: [fictional friend]\nSubject: Ordinary news from ${setting}\n\nDear friend,\n\n${observation}\n\n${scene}\n\nNo reply is required. I wanted to share the small things while they were still particular.\n\nWith affection,\nA fictional correspondent`,
   `DRAFT — feedback requested\nTo: [fictional working group]\nSubject: ${d.theme}: one unresolved assumption\n\nContext: ${scene}\nQuestion: ${question}\nAlternative: ${s[4]}.\n\nPlease send a counterexample rather than a vote of confidence.\n\nDraft, not sent.`,
   `INVITATION — unsent\nTo: [fictional neighbor]\n\nWould you meet near ${setting} to talk about ${s[5]}?\n\n${scene}\n\n${relation}\n\nIf the timing is wrong, another afternoon will do.\n\nA fictional neighbor`]);break;
  case 'Constitutional amendment': body=chooseLayout([
   `PROPOSED AMENDMENT — not law\nTopic: ${policy[0]}\n\nSection 1. ${policy[1]}\nSection 2. The implementing procedure must state its scope, exceptions, and review path.\n\nRationale: ${policy[2]}\nObjection: ${policy[3]}\nIllustrative constituent note: ${scene}\n\nHearing question: ${question}`,
   `CONSTITUTIONAL WORKING DRAFT — not law\n\nProblem considered: ${policy[0]}.\nText for debate: ${policy[1]}\n\nMajority rationale: ${policy[2]}\nMinority memorandum: ${policy[3]}\nRevision proposed: Publish implementation costs before selecting the enforcement schedule.\n\nFictional marginal note: ${observation} ${relation}`,
   `AMENDMENT COMPARISON — not law\n\nVersion A: ${policy[1]}\nVersion B: Retain the protection but require periodic public review of implementation.\n\nArgument for A: ${policy[2]}\nConcern about both: ${policy[3]}\nConstituent scenario: ${scene}\n\nUnresolved drafting question: ${question}`,
   `FICTIONAL CONSTITUTIONAL HEARING — not law\n\nChair: What right is this text meant to secure?\nWitness: ${policy[1]}\nSkeptical member: ${policy[3]}\nWitness: ${policy[2]}\n\nClerk’s invented field note: ${scene}\n\nFollow-up: Identify the appeal procedure before endorsing final wording.`]);break;
  case 'Dream journal': body=chooseLayout([
   `Dream remembered at ${time} — not a verified event\n\nAt ${setting}, ${motif} unfolded into a room. ${person} tried to ${s[0]}, but every answer became a different doorway.\n\nThe dream borrowed one waking problem: ${s[1]}. Waking mood: ${d.mood}.\n\nPossible association, not a diagnosis or prediction: ${s[5]}.`,
   `DREAM FRAGMENTS — not a verified event\n• A room shaped like ${motif}.\n• ${setting}, with no outside.\n• ${person} saying, “${question}”\n\nThe sequence makes no literal claim. ${observation}\n\nOn waking, the imagined problem of ${s[0]} felt connected to ${d.theme.toLowerCase()}.`,
   `An imagined conversation — not a verified event\n\nDreamer: Why does the map keep changing?\nVoice: Because you keep trying to ${s[0]}.\nDreamer: But ${s[1]}.\nVoice: Then leave one door unlabelled.\n\nThe voice was part of the dream, not an outside message. ${closing}`,
   `Two versions of a dream — not a verified event\n\nFirst recollection: ${person} carried ${motif} through ${setting}.\nSecond recollection: The place carried us, and the object was missing.\n\nBoth are unstable dream memories. The waking concern underneath may be ${s[5]}; it may also mean nothing more than a restless night.`]);break;
  case 'Gratitude list':body=chooseLayout([
   `What helped today\n1. ${moment}\n2. The chance to ${s[0]}.\n3. ${person} allowing an unfinished answer.\n\nWhat remains difficult: ${s[1]}.\nSmall next step: ${s[2]}.`,
   `A gratitude with a footnote\n\n${scene}\n\nGrateful for: ${s[3]}.\nFootnote: Gratitude does not erase the cost of ${s[5]}.\n\n${observation}`,
   `Three columns for an ordinary day\nGiven: time near ${setting}.\nReceived: a useful correction from ${person}.\nTo pass on: a chance to ${hope}.\n\n${scene}`,
   `Before / after\nBefore: ${s[1]}.\nHelp received: space to ${s[2]}.\nAfter: ${s[3]}.\n\n${moment}\n\n${afterthought}`]);break;
  case 'Field observation':body=chooseLayout([
   `FIELD NOTE | ${time}\nSite: ${setting}.\nObservation: ${observation}\nActivity: ${s[0]}.\nConstraint: ${s[1]}.\nInterpretation to test: ${s[5]} mattered to the participants.\nAlternative account: coincidence and routine may explain the sequence.`,
   `Observation / inference\n\nObserved in the fictional scene: ${moment}\nReported action: ${s[2]}.\nRecorded result: ${s[3]}.\nInference withheld: another person’s motive.\n\nNext visit: Compare the same activity at a different time near ${setting}.`,
   `WALKING TRANSECT — invented\nStart: ${setting}, ${time}.\nFirst note: ${detail}\nSecond note: ${moment}\nQuestion raised: ${question}\n\n${counter}\nNo claim is made about an actual address or person.`,
   `Counterexample notebook\n\nInitial expectation: ${s[4]} would be the obvious response.\nObserved instead: an attempt to ${s[2]}.\nWhat followed: ${s[3]}.\n\n${observation}\nRepeat observation before calling this a pattern.`]);break;
  case 'Argument rehearsal':body=chooseLayout([
   `Two chairs, one disagreement\nA: We should ${s[2]}.\nB: Why not ${s[4]}?\nA: The aim is ${s[5]}, but the constraint is that ${s[1]}.\nB: What evidence would change your mind?\n\n${scene}\n\nReminder: A fair summary comes before a rebuttal.`,
   `Argument map\nClaim: ${s[2]}.\nReason: ${s[5]}.\nBest objection: ${s[1]}.\nAlternative: ${s[4]}.\nEvidence: ${observation}\n\n${question}`,
   `Opening statement, revised\n\n${scene}\n\nI first wanted to defend the result. The better task is to explain the tradeoff: ${s[5]}.\n\nRebuttal worth keeping: ${relation}\n\n${afterthought}`,
   `Conversation rehearsal — invented\nListener: What happened?\nSpeaker: ${scene}\nListener: Which part do you know?\nSpeaker: ${moment}\nListener: Which part are you interpreting?\nSpeaker: Whether ${s[5]} meant the same thing to everyone.`]);break;
  case 'Recipe notebook':body=chooseLayout([
   `Kitchen trial — ${subject.toLowerCase()}\nBase: ${choose(['lentils and tomato','rice and mushrooms','chickpeas and greens','potatoes and leeks','beans and squash','noodles and cabbage'],r)}.\nMethod: ${choose(['toast the spice first, then simmer slowly','cook the vegetables separately before combining','save the cooking water and add it a spoonful at a time','let the mixture rest before adjusting the salt'],r)}.\nTest note: ${observation}\n\nWhile waiting: ${scene}\nNext trial: Change one ingredient, not the entire method.`,
   `RECIPE IN THE MARGIN\n\n${scene}\n\nWhat went into the pot: a seasonal vegetable, something filling, something sharp.\nWhat changed the taste: ${choose(['lemon added at the end','a longer rest after cooking','the onions browned instead of hurried','one small spoon of toasted seeds'],r)}.\n\nTable conversation: ${relation}`,
   `A dish by ratios\nOne part grain; two parts liquid; a handful of something green.\nTaste at three points rather than trusting the clock.\n\nObserved: ${moment}\nAdjustment: ${choose(['reduce the heat before the edges catch','add the acid after the beans soften','divide the batch before adding the hot pepper','keep a plain portion for a different preference'],r)}.\n\n${counter}`,
   `Recipe sent to an imaginary friend\n\nStart with what you have. The important thing is not to confuse a substitution with a mistake.\n\n${observation}\n\nAt the table, the story was ${s[5]}. ${scene}\n\nWrite down the successful substitution before forgetting it.`]);break;
  case 'Science lab notes':body=chooseLayout([
   `LAB NOTE — fictional experiment\nQuestion: Which assumption is responsible for the change?\nProcedure: ${scene}\nObservation: ${moment}\nControl needed: Match initial conditions before changing one variable.\nConclusion: ${choose(['inconclusive','preliminary support only','a counterexample worth repeating','measurement uncertainty exceeds the apparent effect'],r)}.\nNext question: ${question}`,
   `Failed trial log\nExpected: ${s[3]}.\nComplication: ${s[1]}.\nResponse: ${s[2]}.\n\nRaw note: ${observation}\n\nInterpretation: Keep the failed attempt in the record; the explanation is not established.`,
   `Hypothesis / rival hypothesis\nH1: The chosen procedure explains the result.\nH2: Initial conditions or a recording error explain the result.\n\nInvented field context: ${scene}\n\nDiscriminating test: Repeat while changing the order and keeping a separate tally.\nLimitation: ${relation}`,
   `Replication memorandum\n\n${scene}\n\nWhat can be repeated: the order of actions and the stated constraint.\nWhat cannot yet be claimed: that the outcome generalizes.\nRaw observation: ${moment}\n\n${afterthought}`]);break;
  case 'Free verse poem':body=chooseLayout([
   `${subject}\n\nnear ${setting}\na ${motif}\nkeeps no account of us\n\n${moment.toLowerCase()}\n\nwe were trying to ${s[0]}\nand instead learned the shape\nof ${s[5]}`,
   `Instructions for an unfinished afternoon\n\nfirst, ${s[0]}\nthen notice: ${s[1]}\nleave a little space\nfor ${person}\n\n${moment.toLowerCase()}\n\nno moral, only ${d.mood}\nlight along the edge of ${motif}`,
   `Two small stanzas\n\nThe plan: ${s[0]}.\nThe world: ${s[1]}.\n\nAt ${setting},\n${motif} holds the light\nfor a moment longer\nthan an explanation can.`,
   `An inventory of what remained\n\n${motif}\nthe pause after ${person} spoke\n${s[5]}\n\n${moment.toLowerCase()}\n\nnot everything that matters\nasks to become a conclusion`]);break;
  case 'Work reflection':body=chooseLayout([
   `End-of-shift log at ${time}\nPlace: ${setting}.\nPlanned: ${s[0]}.\nBlocked by: ${s[1]}.\nTried: ${s[2]}.\nResult: ${s[3]}.\nObserved detail: ${moment}\n\nTeam note: ${relation}\nNext shift: ${afterthought}`,
   `A mistake worth documenting\n\n${scene}\n\nThe misleading shortcut was to ${s[4]}. What made the correction possible was ${s[5]}.\n\n${observation}`,
   `Retrospective: keep / change / try\nKeep: the decision to ${s[2]}.\nChange: the assumption that the first plan was complete.\nTry: a short review before the next handoff.\n\n${scene}`,
   `Note for the next person\n\n${scene}\n\nYou will find the unfinished part near ${setting}. Please check the assumptions before copying the conclusion.\n\n${closing}`]);break;
  case 'Travel postcard':body=chooseLayout([
   `POSTCARD FROM ${setting.toUpperCase()}\n\n${scene}\n\n${observation}\n\nThe most useful thing I found was not a landmark but ${s[5]}. Tell me something ordinary from home.`,
   `Dear imaginary friend,\n\nA route is a set of corrections. Today: ${scene}\n\nI nearly brought home ${motif}, then decided the note would carry the memory better.\n\n${afterthought}`,
   `Postcard with a map on the back\nStart: ${setting}.\nDetour: ${s[1]}.\nUnexpected stop: ${moment}\n\n${scene}\n\nNo grand revelation; just a place made more particular by an interruption.`,
   `Unsent travel note\n\n${observation}\n\nThe brochure did not mention ${s[5]}. Nor could it have explained why ${person} chose to ${s[2]}.\n\n${scene}`]);break;
  case 'Family letter':body=chooseLayout([
   `Dear family,\n\n${scene}\n\n${observation}\n\nIt reminded me of the way we disagree about the small details and still know which story we mean. ${question}\n\nWith love,\nAn imaginary relative`,
   `A letter in three small updates\n1. ${scene}\n2. ${moment}\n3. ${relation}\n\nPlease tell me which ordinary detail I would have missed this week.\n\nYour fictional correspondent`,
   `Dear younger cousin,\n\nYou asked how people know what to do. Today’s evidence is not encouraging, but it is specific: ${scene}\n\nThe useful part was ${s[5]}. You are allowed to revise a plan.\n\nWith affection.`,
   `Letter with an old memory attached\n\n${observation}\n\nI remembered ${motif} and thought of you. Then the day asked for something practical: ${scene}\n\nNo need to fix the story; I wanted you to have it.`]);break;
  case 'Community petition':body=chooseLayout([
   `COMMUNITY PETITION — fictional draft\nRequest: A public response about ${s[5]}.\nContext: ${scene}\nEvidence to gather: ${moment}\nAlternative to examine: ${s[4]}.\nSafeguard: Publish costs and an accessible route for objections.\nNo real signatures are represented.`,
   `Petition working group notes\n\nShared concern: ${s[1]}.\nRequested first step: ${s[2]}.\nConcern from a skeptical neighbor: ${relation}\n\nIllustration: ${scene}\n\nAsk the council for a dated response, not a declaration of consensus.`,
   `OPEN LETTER SEEKING SUPPORT — invented\n\n${scene}\n\nWe invite consideration of a limited, reviewable proposal concerning ${d.theme.toLowerCase()}. The request is practical: ${s[2]}.\n\nCosts, alternatives, and the right to disagree should appear beside the proposal.`,
   `Petition revision record\nOriginal demand: Act immediately.\nObjection received: ${s[1]}.\nRevised demand: ${s[2]}.\nReason: ${s[5]}.\n\nFictional background: ${observation}\nNo actual residents or signatures are implied.`]);break;
  case 'Game session log':body=chooseLayout([
   `COOPERATIVE SESSION LOG\nGoal: ${s[0]}.\nComplication: ${s[1]}.\nParty decision: ${s[2]}.\nUnexpected result: ${s[3]}.\n\nTable moment: ${observation}\nNext session: Ask which player’s story has had the least room.`,
   `After-action conversation\nScout: Why didn’t we ${s[4]}?\nHealer: Because the point was ${s[5]}.\nEngineer: That was not in the plan.\nBard: Neither was ${motif}.\n\n${scene}`,
   `The quest we almost skipped\n\n${scene}\n\nAt the table, ${person} suggested turning ${motif} into a clue rather than a prize. The group kept the suggestion.\n\n${relation}`,
   `Session highlights / unresolved threads\nHighlight: ${moment}\nRisk taken: ${s[2]}.\nOutcome: ${s[3]}.\nUnresolved: ${question}\n\n${scene}`]);break;
  case 'Budget diary':body=chooseLayout([
   `BUDGET NOTE — invented amounts\nAvailable for the week: $${60+Math.floor(r(250)*140)}.\nReserved for repairs: $${12+Math.floor(r(251)*80)}.\n\n${scene}\n\nTradeoff: ${counter}\nNext review: Check the recurring amount, not only today’s purchase.`,
   `What the receipt changed\n\n${observation}\n\n${scene}\n\nThe number was less interesting than the habit behind it. A plan for ${s[5]} needs room for irregular costs.`,
   `Three envelopes — fictional exercise\nEssentials: $${45+Math.floor(r(252)*70)}.\nRepair buffer: $${10+Math.floor(r(253)*45)}.\nOptional spending: $${5+Math.floor(r(254)*30)}.\n\nToday’s decision: ${s[2]}.\nContext: ${scene}\n\nThe detail beside the figures: ${observation}`,
   `Money conversation rehearsed privately\nQuestion: What are we protecting?\nAnswer: ${s[5]}.\nQuestion: Which expense can wait?\nAnswer: First understand why ${s[1]}.\n\n${scene}\n\n${afterthought}`]);break;
  case 'Apology draft':body=chooseLayout([
   `UNSENT APOLOGY\n\nI interrupted before I understood the problem. ${scene}\n\nThe explanation for my hurry does not excuse the interruption. I would like to hear what I missed, if you want to tell me.\n\nA repair I can offer: ${s[2]}. No reassurance is requested.`,
   `Apology revision\nCrossed out: “I’m sorry if you felt…”\nKept: I made the conversation harder by defending an assumption.\n\n${scene}\n\nWhat I will change: ask before deciding what another person needs. ${afterthought}`,
   `A note before speaking\n\n${observation}\n\nI can describe my action without inventing your feelings: ${scene}\n\nI regret turning ${s[5]} into something to win. You can choose whether to reply.`,
   `Draft, not sent\n\nHere is the part I can take responsibility for. ${scene}\n\n${relation}\n\nThe next step should be specific enough to check: ${s[2]}. The rest of your response belongs to you.`]);break;
  case 'Short fiction':body=chooseLayout([
   `FLASH FICTION: ${subject}\n\nAt ${setting}, ${person} found that ${motif} could hold one unfinished promise. The promise was to ${s[0]}.\n\nBy afternoon, ${s[1]}. The object offered an easy answer: ${s[4]}.\n\nInstead, the stranger chose to ${s[2]}. ${capV4(s[3])}. The object became ordinary again.`,
   `A story told backward\n\nBy the end, ${s[3]}. That was the version everyone repeated.\n\nEarlier, near ${setting}, ${person} had been trying to ${s[0]}. ${moment}\n\nBefore that, there was only ${motif}, a borrowed chair, and the possibility of choosing differently.`,
   `DIALOGUE FROM AN INVENTED STORY\n“Why keep it?”\n“Because it reminds me of ${s[5]}.”\n“It’s only ${motif}.”\n“Then why did you notice it?”\n\nOutside, ${setting} had begun to empty. ${scene}\n\nNeither character supplied the final explanation.`,
   `The unnoticed character\n\nEverybody watched the person trying to ${s[0]}. Almost nobody watched ${person}, who quietly chose to ${s[2]}.\n\n${moment}\n\nAfterward, the story belonged to ${s[5]}, though the characters would have disagreed about what that meant.`]);break;
  case 'Meeting minutes':body=chooseLayout([
   `MEETING MINUTES — invented\nAgenda: ${s[5]}.\nBackground: ${scene}\nMotion: ${s[2]}.\nAlternative: ${s[4]}.\nDecision: A limited trial with a review date.\nDissent: ${relation}\nAction: Name an owner and publish the assumptions.`,
   `DECISION RECORD\nQuestion: ${question}\nContext: ${s[1]}.\nOptions: ${s[2]} / ${s[4]}.\nCriteria: ${s[5]}.\nOutcome: ${s[3]}.\n\nRecorder’s fictional note: ${observation}`,
   `Minutes with corrections\n\nOpening summary: ${scene}\nCorrection from the floor: ${moment}\nUnresolved point: ${relation}\nNext agenda: Compare the costs of the rejected option.\n\nNo actual meeting or vote is represented.`,
   `Actions rather than a transcript\n1. Record why ${s[1]}.\n2. Try to ${s[2]}.\n3. Check whether ${s[3]}.\n4. Return to the question of ${s[5]}.\n\nContext: ${scene}`]);break;
  case 'Voice memo':body=chooseLayout([
   `[00:00] Reminder, before I forget: ${scene}\n[00:19] ${moment}\n[00:28] I sound ${d.mood}, which may or may not be the important part.\n[00:38] The question is ${s[5]}.\n[00:49] ${afterthought}`,
   `VOICE MEMO — unfinished\n\nOkay. Start with the small detail. ${observation}\n\nThe larger story: ${scene}\n\n[Pause]\n\nNo, that makes the decision sound tidier than it was. ${relation}`,
   `[Walking note]\nPlace: ${setting}.\nThing to remember: ${motif}.\n\n${scene}\n\n[Sound imagined, not recorded]\n\nTomorrow’s question: ${question}`,
   `MEMO TO SELF — spoken draft\nFirst thought: ${s[4]}.\nSecond thought: ${s[2]}.\nReason for changing: ${s[5]}.\n\n${scene}\n\nEnd before turning this into a speech.`]);break;
  case 'Study notes':body=chooseLayout([
   `STUDY NOTE — ${d.theme}\nIdea: An explanation should distinguish an observation from an assumption.\nExample: ${scene}\nCounterexample to test: ${s[4]}.\nRecall prompt: ${question}\n\n${moment}`,
   `Questions for a study partner\n1. What changed when someone chose to ${s[2]}?\n2. Which assumption made ${s[1]} surprising?\n3. What would count as a counterexample?\n\nWorked example: ${scene}`,
   `Teach-back attempt\n\n${scene}\n\nIn simpler words: the goal was ${s[5]}, but the first plan omitted a constraint.\n\nWhat this example cannot prove: that the same response works everywhere. ${afterthought}`,
   `Concept map in prose\nGoal → ${s[5]}.\nConstraint → ${s[1]}.\nChoice → ${s[2]}.\nObservation → ${moment}\n\nNext session: Explain this without repeating the labels.`]);break;
  case 'Care journal':body=chooseLayout([
   `CARE NOTE — fictional\nCheck-in: ${time}.\nPractical situation: ${scene}\nConsent question: What help is wanted right now?\nObservation: ${moment}\nBoundary: Offering help does not reveal another person’s thoughts.\nNext step: ${afterthought}`,
   `A small task, done together\n\n${scene}\n\nThe useful question was not whether care looked impressive, but whether it made room for ${s[5]}.\n\n${relation}`,
   `Asked / offered / learned\nAsked: Which part is most difficult?\nHeard: ${s[1]}.\nOffered: ${s[2]}.\nLearned: ${s[3]}.\n\n${observation}\nThis is an invented account, not a real care record.`,
   `Note after the room was quiet\n\n${observation}\n\n${scene}\n\nI can feel ${d.mood} and still ask before assuming what someone else needs.`]);break;
  case 'Public comment':body=chooseLayout([
   `PUBLIC COMMENT — fictional and unsent\nRe: ${policy[0]}\n\nProposal considered: ${policy[1]}\nIllustrative concern: ${scene}\nPotential benefit: ${policy[2]}\nPotential cost: ${policy[3]}\nRequested revision: Publish an accessible review path and measurable outcomes.`,
   `Comment on a draft rule\n\nThank you for inviting reasoned objections. The issue is ${s[5]}. ${scene}\n\nPlease compare the alternative to ${s[4]} and state who bears each cost. This is one fictional viewpoint, not a claim of public consensus.`,
   `Three questions for the record\n1. ${question}\n2. Who can review an exception?\n3. When will the result be evaluated?\n\nBackground illustration: ${scene}\n\nThe uncertainty should accompany the recommendation.`,
   `Suggested amendment to a public proposal\nAdd: A dated review, accessible notice, and a published account of rejected alternatives.\nReason: ${scene}\nConcern: ${relation}\n\nNo real submission or vote is represented.`]);break;
  case 'Letter to future self':body=chooseLayout([
   `To myself, one year from now\n\n${scene}\n\nDid ${s[5]} become simpler, or did you learn to ask about it differently? Please remember ${motif}, not only the conclusion.\n\n${closing}`,
   `A capsule for another ordinary day\nToday’s place: ${setting}.\nToday’s mood: ${d.mood}.\nToday’s event: ${moment}\nToday’s unfinished task: ${s[0]}.\n\n${scene}\n\nFuture self: which detail survived?`,
   `Dear future version,\n\nI nearly chose to ${s[4]}. Instead: ${scene}\n\nDo not rewrite the uncertainty out of this memory just because you know what happened later.\n\n${afterthought}`,
   `Questions sealed for next year\nDid we learn to ${s[2]}?\nDid the worry about ${s[5]} change shape?\nDid ${person} remember the afternoon differently?\n\nFor context: ${scene}`]);break;
  case 'Art sketchbook':body=chooseLayout([
   `SKETCHBOOK — ${subject}\nSubject: ${motif} near ${setting}.\nMaterials: ${choose(['charcoal and a blunt eraser','blue ink on scrap paper','watercolor over a pencil grid','paper cutouts and a borrowed brush'],r)}.\nCompositional problem: ${s[1]}.\n\n${scene}\n\nNext pass: Let the empty area carry part of the story.`,
   `Thumbnail studies\nA. Crop close to ${motif}.\nB. Let ${setting} remain larger than the figure.\nC. Draw the interval between two actions.\n\nObservation behind the drawing: ${observation}\n\n${relation}`,
   `A critique written to myself\n\nThe first version illustrated the explanation. The second version made room for the uncertainty.\n\n${scene}\n\nKeep: ${motif}.\nRemove: the part that tells the viewer what to feel.`,
   `Color note / scene note\nColor: ${choose(['rust against pale turquoise','streetlight yellow in wet blue','green under a thin gray wash','a narrow line of almost-white'],r)}.\nScene: ${observation}\n\nThe larger subject is ${s[5]}. ${scene}`]);break;
  case 'Neighborhood field report':body=chooseLayout([
   `NEIGHBORHOOD WALK — invented\nRoute: past ${setting}, ${time}.\nSeen: ${observation}\nQuestion of access: ${s[5]}.\n\n${scene}\nFollow-up: Ask people who use the space; do not infer their needs from appearances.`,
   `Two routes through a shared place\nRoute A follows the usual shortcut. Route B leaves room for a slower arrival.\n\n${scene}\n\n${relation}\nMap the obstacle before proposing the solution.`,
   `What the notice left out\n\n${observation}\n\nThe public summary said little about ${s[5]}. ${scene}\n\nQuestions to bring back: ${question} Who could not attend?`,
   `Field report with an uncertainty column\nDescription: ${moment}\nReported constraint: ${s[1]}.\nResponse to observe: ${s[2]}.\nUncertain: whether this is typical.\n\nSetting: ${setting}. No actual address is represented.`]);break;
  case 'Question list':body=chooseLayout([
   `Questions after an ordinary task\n• Why did ${s[1]} matter so much?\n• What changed when someone chose to ${s[2]}?\n• Who might prefer to ${s[4]}?\n• ${question}\n\nContext: ${scene}`,
   `Questions, sorted by what can be checked\nObservable: Did ${s[3]}?\nPractical: What would it cost to ${s[2]}?\nRelational: ${relation}\nUnanswerable for now: What did everyone else feel?\n\n${observation}`,
   `One question with three revisions\nFirst: Why did this go wrong?\nSecond: Which assumption met the obstacle that ${s[1]}?\nThird: What would make it easier to ${s[0]} next time?\n\n${scene}`,
   `Questions for an imaginary visitor\nWhat would you notice near ${setting}?\nWould ${motif} tell you anything useful?\nWhat would you ask before judging the choice to ${s[2]}?\n\n${scene}\n\n${afterthought}`]);break;
  case 'Garden log':body=chooseLayout([
   `GARDEN LOG\nWeather: ${choose(['a cool bright interval after rain','dry wind with a late cloud bank','a mild morning and a sudden shower','overcast, with moisture still under the surface'],r)}.\nBed: ${choose(['beans beside the fence','herbs in reused pots','a shaded row of greens','seed trays on the landing'],r)}.\nObserved: ${moment}\nTask: ${scene}\nNext check: Compare the soil below the surface before watering again.`,
   `A garden experiment with no control plot\n\n${scene}\n\nThe plants are not evidence for every lesson I am tempted to take from them. ${observation}\n\n${afterthought}`,
   `Water / growth / uncertainty\nWater: less at the shaded end.\nGrowth: uneven, worth measuring rather than explaining immediately.\nUncertainty: ${s[1]}.\n\nToday’s practical story: ${scene}`,
   `Note tucked behind a seed packet\n\n${observation}\n\n${scene}\n\nThe useful record is what changed: light, water, soil, or the caretaker’s attention. Leave the rest as a question.`]);break;
  case 'Customer support email':body=chooseLayout([
   `DRAFT SUPPORT REQUEST — fictional\nSubject: ${subject} — please clarify the next step\n\nHello,\n\nAt ${time}, near ${setting}, I tried to ${s[0]}, but ${s[1]}. The next action was to ${s[2]}, after which ${s[3]}.\n\nCould you explain whether this is expected and which part I should check?\nObservation: ${moment}\n\nNo real customer details are included.`,
   `SUPPORT FOLLOW-UP — unsent\n\nThank you for the earlier suggestion. Here is the part that remains unclear: ${scene}\n\nExpected: a clear account of the available choices.\nActual: a result that needs explanation.\n\nPlease suggest a reversible next step.\n\nA detail that may help: ${observation}`,
   `A request for an accessible explanation\n\nThe instructions assume something I could not verify. ${scene}\n\nCould you describe the alternative to ${s[4]} in plain language and say what information is actually required?\n\nThanks,\nAn imaginary customer`,
   `Draft before contacting support\nWhat I attempted: ${s[0]}.\nWhat happened: ${s[1]}.\nWhat I changed: ${s[2]}.\nWhat followed: ${s[3]}.\n\n${observation}\nQuestion: ${question}`]);break;
  case 'Bug report':body=chooseLayout([
   `BUG REPORT — simulated project\nSummary: ${subject}.\nContext: ${scene}\nObserved detail: ${moment}\nExpected: The visible result and saved state agree.\nActual: The result needs a reproducible explanation.\nNext step: Isolate one state change and keep the failing case.`,
   `REPRODUCTION NOTE\n1. Set up a clean fictional test case.\n2. Attempt to ${s[0]}.\n3. Observe that ${s[1]}.\n4. Compare the alternative to ${s[4]}.\n\nHypothesis: An assumption is shared by two paths but checked by neither.\nEvidence: ${observation}`,
   `Regression investigation\nPreviously expected: ${s[3]}.\nNew constraint: ${s[1]}.\nMitigation to test: ${s[2]}.\n\n${scene}\n\nDo not call the symptom fixed until the saved case passes.`,
   `A bug disguised as an unclear instruction\n\n${scene}\n\nReport from the imaginary user: “${question}”\nEngineering question: Is this a state failure, a missing explanation, or both?\n\n${afterthought}`]);break;
  case 'Love letter':body=chooseLayout([
   `UNSENT LOVE LETTER — fictional\n\nDear you,\n\n${observation}\n\n${scene}\n\nI like that you leave room for a question after a confident answer. What I wanted to tell you was particular, not enormous: ${s[5]} matters more when we can talk about it honestly.\n\nWith affection.`,
   `A letter with the opening crossed out\n\nI removed the grand promise. This is the smaller truth: ${scene}\n\nYou would have noticed ${motif}. I would have pretended not to know why it made you laugh.\n\n${relation}`,
   `An ordinary inventory of affection\nA place: ${setting}.\nA thing: ${motif}.\nA moment: ${moment}\nA choice: to ${s[2]}.\n\n${scene}\n\nNo answer is owed simply because a letter has been written.`,
   `Dear imagined beloved,\n\nThe day did not become perfect. ${scene}\n\nWhat stayed with me was the room we left for each other to disagree. ${relation}\n\nI wanted these words to arrive without turning into a demand.`]);break;
  case 'Local history note':body=chooseLayout([
   `ORAL HISTORY — invented recollection\nPlace remembered: ${setting}.\nObject recalled: ${motif}.\nNarrative: ${scene}\n\nA second detail: ${moment}\nArchivist’s note: Memory is not a transcript; seek another source before assigning a date.`,
   `Two accounts in the community archive\nAccount A: ${scene}\nAccount B emphasizes a different concern: ${s[5]}.\n\n${relation}\n\nBoth accounts are fictional. The disagreement remains visible rather than resolved by style.`,
   `Caption for a photograph that does not exist\n\nNear ${setting}, ${person} had been trying to ${s[0]}. ${moment} A remembered detail was ${motif}; another recollection instead emphasized ${s[5]}.\n\nThe imagined photograph would not establish what anyone intended.\n\nFollow-up question: ${question}`,
   `Archive accession note — synthetic\nItem: a recollection involving ${motif}.\nContext: ${scene}\nUncertainty: sequence and motive.\nUseful corroboration: an independent timetable, another recollection, or a dated public record.\n\n${afterthought}`]);break;
  case 'Housing proposal':body=chooseLayout([
   `HOUSING WORKING PAPER — fictional\nGoal: More secure, accessible homes with visible tradeoffs.\nIllustrative case: ${scene}\nOption A: Permit a limited addition near existing services.\nOption B: Fund repairs while reviewing current rules.\nQuestion: Who bears the cost of ${s[5]}?\nSafeguard: Publish assumptions and a review date.`,
   `A housing conversation, before a proposal\nTenant: What cost is missing from the comparison?\nPlanner: Travel time, upkeep, and uncertainty may matter beside rent.\nNeighbor: ${relation}\n\nInvented scene: ${scene}\n\nNext step: Compare two options under the same assumptions.`,
   `HOUSING COMPARISON NOTE\nBenefit to test: More choice near everyday destinations.\nRisk to test: Disruption and unequal access to the benefits.\nIllustration: ${observation}\n\n${scene}\n\nA model is a tool for questions, not a substitute for residents’ views.`,
   `Revision to an imaginary neighborhood plan\n\nAdd a clear relocation safeguard and publish the maintenance assumption.\n\nReason for revision: ${scene}\n\nThe plan should describe who can appeal, how long review takes, and what evidence would change the recommendation.`]);break;
  case 'Fictional legal brief':body=chooseLayout([
   `MOOT COURT BRIEF — hypothetical, not legal advice\nIssue: What reasons and review should accompany a consequential decision?\nInvented facts: ${scene}\nArgument for review: Notice makes an objection possible.\nCounterargument: Remedies must account for lawful limits and resources.\nProposed narrow holding: Give reasons and a practical route to challenge an error.\nOpen question: ${question}`,
   `BENCH MEMORANDUM — invented\n\nQuestion presented: Does a fair procedure require an explanation in this hypothetical?\nFacts assumed, not found: ${scene}\n\nFor the applicant: A decision without reasons cannot be meaningfully disputed.\nFor the respondent: The proposed remedy may exceed the decision-maker’s authority.\nRecommendation: Identify the missing fact before choosing a remedy.`,
   `Two arguments about one fictional record\nAdvocate A: The important interest is ${s[5]}.\nAdvocate B: The record does not establish motive or authority.\n\nHypothetical background: ${observation} ${scene}\n\nJudicial question: Which narrower decision would resolve the dispute without deciding facts not in evidence?`,
   `LEGAL RESEARCH NOTE — wholly fictional\nRule to examine: Notice, reasons, and an opportunity for review.\nApplication problem: ${scene}\nLimitation: ${relation}\n\nNo real case, jurisdiction, client, or legal conclusion is represented. ${afterthought}`]);break;
  case 'Mental health check-in':body=chooseLayout([
   `PRIVATE CHECK-IN — invented character, not a clinical record\nMood: ${d.mood}.\nSituation: ${scene}\nBody noticed: ${choose(['tension eased after sitting down','breathing slowed during a short walk','tiredness became easier to name after a meal','the room felt quieter after a pause'],r)}.\nThought: ${s[5]} matters, but does not need solving all at once.\nNext small action: Ask what kind of support is wanted.`,
   `A thought, an image, an action\nThought: ${s[1]}.\nInternal image: ${motif} floating over ${setting}; imagined, not an external event.\nAction: ${s[2]}.\n\n${scene}\n\nThis describes a fictional subjective experience and makes no diagnosis.`,
   `Evening note to a fictional self\n\n${observation}\n\n${scene}\n\nFeeling ${d.mood} is an experience, not proof of what another person intended. ${relation}`,
   `Check-in without a verdict\nWhat happened: ${scene}\nWhat I noticed: ${moment}\nWhat I do not know: another person’s thoughts.\nWhat may help: a manageable task, rest, and a conversation that leaves room for correction.\n\n${afterthought}`]);break;
  case 'Music rehearsal log':body=chooseLayout([
   `REHEARSAL LOG\nInstrument: ${choose(['piano','violin','drums','voice','bass guitar','clarinet','cello','hand percussion'],r)}.\nFocus: ${choose(['the silence before an entrance','a soft transition between phrases','hearing the bass line under the melody','keeping time without rushing the ending'],r)}.\n\n${scene}\n\nListen back for: ${s[5]}.`,
   `Practice in three passes\nFirst: play slowly enough to name the problem.\nSecond: ${s[2]}.\nThird: check whether ${s[3]}.\n\n${observation}\n\n${relation}`,
   `A rehearsal conversation\nPlayer A: Can we hear the difficult part without playing louder?\nPlayer B: ${question}\n\nThe ordinary context mattered too: ${scene}\n\nNext rehearsal: Leave a little space between the idea and the entrance.`,
   `What changed between takes\n\n${observation}\n\n${scene}\n\nThe second take was not flawless. It made the problem audible, which was more useful than another confident beginning.`]);break;
  default:body=`${scene}\n\n${observation}\n\n${closing}`;
 }
 const contextualNote=body.includes(relation)?'':note;
 return {text:`${header}\n\n${body}${contextualNote}${extended}`,context:c,structure:`${d.genre.toLowerCase().replace(/[^a-z0-9]+/g,'-')}:${variant+1}`,perspective:view.name,length};
}

export function generateJournal(id,day=DEFAULT_DAY){
 if(!validDay(day))throw new RangeError('Invalid day');
 const d=descriptor(id,day),r=randomFor(d.id,day),
 setting=choose(SETTINGS,r),person=choose(PEOPLE,r),motif=choose(MOTIFS,r),
 dilemma=choose(DILEMMAS,r),hope=choose(HOPES,r),detail=choose(DETAILS,r),
 subject=choose(SUBJECTS,r),time=ordinalTime(r),policy=choose(POLICY_TOPICS,r),voice=choose(VOICES,r),question=choose(QUESTIONS,r);
 const rendered=proseV4(d,r,{setting,person,motif,dilemma,hope,detail,subject,time,policy,voice,question});
 const c=rendered.context;
 const imagined=choose([
   'I pictured a staircase made of transparent water.',
   'A passing thought looked like a map with no north.',
   'In my imagination the streetlights became tiny paper moons.',
   'I dreamed that the sky was a library of unfinished conversations.',
   'An image of a glowing corridor crossed my mind for a moment.',
   'I imagined the problem as a knot of colored threads.',
   'A remembered sound became a ribbon in an imagined room.',
   'I pictured a window opening onto another version of the same afternoon.'
 ],r);
 const eventPool=[
  {kind:'Fictional daily event',text:`${c.view.actor} planned to ${c.scenario[0]} near ${setting}.`},
  {kind:'Fictional observation',text:c.moment},
  {kind:'Fictional complication',text:capV4(c.scenario[1])+'.'},
  {kind:'Private thought',text:`${c.view.actor} considered ${c.scenario[5]}.`},
  {kind:'Fictional decision',text:`The chosen next step was to ${c.scenario[2]}.`},
  {kind:'Dream / imagined image',text:imagined},
  {kind:'Reflection or draft',text:c.afterthought}
 ];
 const count=3+Math.floor(r(271)*5);
 // Choose distinct middle moments without inventing captured telemetry. Times are
 // generated labels in ascending order; no event is claimed to have been recorded.
 const middle=[1,2,3,4,5];
 for(let i=middle.length-1;i>0;i--){const j=Math.floor(r(280+i)*(i+1));[middle[i],middle[j]]=[middle[j],middle[i]];}
 const events=[eventPool[0],...middle.slice(0,count-2).sort((a,b)=>a-b).map(index=>eventPool[index]),eventPool.at(-1)].map((event,i)=>{
  const minutes=7*60+i*Math.floor(14*60/(count-1))+Math.floor(r(290+i)*15);
  return {...event,time:String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')};
 });
 return {...d,source:'synthetic',synthetic:true,stored:false,version:VERSION,generatorVersion:GENERATOR_VERSION,author:`Fictional writer ${String(d.id).padStart(10,'0')}`,voice,perspective:rendered.perspective,writingLength:rendered.length,structure:rendered.structure,title:`${subject} · ${d.genre}`,text:rendered.text,events,subjectiveImpression:imagined,setting,excerpt:rendered.text.replace(/\s+/g,' ').slice(0,150),notice:'Generated fiction. No real identities, verified observations, or actual votes.'};
}
export function generatePreview(id,day=DEFAULT_DAY){ const d=descriptor(id,day);const j=generateJournal(id,day);return {id:d.id,genre:d.genre,theme:d.theme,mood:d.mood,title:j.title,excerpt:j.excerpt,day,synthetic:true}; }
export function sampleSummary(sampleSize=1000,day=DEFAULT_DAY){
 const n=Math.max(100,Math.min(3000,Math.trunc(sampleSize)||1000));
 const genres=Object.fromEntries(GENRES.map(g=>[g,0])),themes=Object.fromEntries(THEMES.map(([t])=>[t,0])),edges=new Map();
 for(let i=0;i<n;i++){
   const id=1+Number(mix64(BigInt(i+1)*0x89f7b0b6e2n+BigInt(dayNumber(day)))%BigInt(TOTAL));
   const d=descriptor(id,day);genres[d.genre]++;themes[d.theme]++;
   const a=[d.theme,d.relatedThemes[0]].sort(),key=a.join('::');edges.set(key,(edges.get(key)||0)+1);
 }
 return {synthetic:true,sample:n,populationAddressSpace:TOTAL,day,method:'Deterministic sample of virtual synthetic records, NOT a census or real-world public opinion',themes,genres,edges:[...edges.entries()].map(([key,value])=>({source:key.split('::')[0],target:key.split('::')[1],value})).sort((a,b)=>b.value-a.value).slice(0,35)};
}
