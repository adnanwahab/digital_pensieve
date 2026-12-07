export const personalities = [
  { id: 'jules', name: 'Jules', tagline: 'Dry wit. Zero effort.', description: 'Understated, unbothered, and always one perfectly timed observation ahead.', color: '#c0b6e8', initial: 'J' },
  { id: 'nova', name: 'Nova', tagline: 'The drama is complimentary.', description: 'Every conversation is opening night. Every comeback deserves a standing ovation.', color: '#efac90', initial: 'N' },
  { id: 'kit', name: 'Kit', tagline: 'Charm, with a side of cheek.', description: 'Effortlessly smooth. Mildly competitive. Alarmingly good at turning a phrase.', color: '#a7c8aa', initial: 'K' },
  { id: 'zig', name: 'Zig', tagline: 'A beautiful train of thought.', description: 'A curious mind, a completely unexpected angle, and absolutely no adult supervision.', color: '#e5cb7e', initial: 'Z' }
];

export const scenes = [
  {
    id: 'coffee', name: 'Coffee shop', label: 'Coffee shop', description: 'Two coffees. One questionable first impression.',
    openings: {
      jules: 'You look like someone with a very complicated coffee order. I mean that almost affectionately.',
      nova: 'I ordered a dramatic entrance, but apparently they only do espresso. Your move.',
      kit: 'I was going to ask if this seat was taken, but your coffee looks like it could use better company.',
      zig: 'Important question: is coffee bean soup, or have I already ruined this café for you?'
    },
    suggestions: ['My coffee order has more personality than most people.', 'You always open with a caffeine-based accusation?', 'I came for the coffee. The commentary is a bonus.']
  },
  {
    id: 'office', name: 'Office hours', label: 'Office hours', description: 'Professional on paper. Questionable in practice.',
    openings: {
      jules: 'Another meeting that could have been a meaningful glance. How is your productive morning going?',
      nova: 'The printer has betrayed me, my inbox is a tragedy, and it is only Tuesday. Tell me something hopeful.',
      kit: 'I bring a lot to the team. Charm, mostly. Occasionally the correct spreadsheet.',
      zig: 'If we schedule a meeting about fewer meetings, is that progress or a breeding programme?'
    },
    suggestions: ['My calendar is mostly a collection of regrets.', 'I excel at looking busy. It is a transferable skill.', 'I think the printer senses fear.']
  },
  {
    id: 'date', name: 'First date', label: 'First date', description: 'Good chemistry. Better comebacks.',
    openings: {
      jules: 'I was told to be myself. Apparently nobody checked whether that was a good idea.',
      nova: 'A first date! Two fascinating strangers, one tiny candle, and the possibility of a spectacular anecdote.',
      kit: 'Good news: I brought charm. Bad news: I packed enough for both of us.',
      zig: 'Before we order: is sharing fries a love language or a very small trade agreement?'
    },
    suggestions: ['Is this your best line, or are we still warming up?', 'I judge people entirely by their dessert choices.', 'I was promised sparkling conversation.']
  },
  {
    id: 'dinner', name: 'Dinner party', label: 'Dinner party', description: 'Come for the food. Stay for the friendly fire.',
    openings: {
      jules: 'The host called the recipe experimental. A brave evening for everyone involved.',
      nova: 'The candles! The music! The mysterious sauce! Someone here understands narrative tension.',
      kit: 'I made a signature dish. My signature is considerably more reliable than my cooking.',
      zig: 'A dinner party is just a group project with cutlery. Which role have you accidentally accepted?'
    },
    suggestions: ['I brought my signature dish: something from a shop.', 'The smoke alarm is just a very enthusiastic food critic.', 'I am here for the food and mild controversy.']
  },
  {
    id: 'group', name: 'Group chat', label: 'Group chat', description: 'Maximum opinions. Minimal consequences.',
    openings: {
      jules: 'I leave this chat for ten minutes and return to forty-seven messages about lunch. A thriving society.',
      nova: 'I have arrived! Please stop discussing logistics and begin discussing my entrance.',
      kit: 'Someone said this chat needed a personality. I assume the invitation was for me.',
      zig: 'Theory: a group chat is six people taking turns saying “wait, what?” across different time zones.'
    },
    suggestions: ['Bold of you to assume anyone here has a plan.', 'I muted this chat for the plot development.', 'I bring excellent opinions and no supporting evidence.']
  }
];

// Each topic has warm, cheeky, spicy and wildcard lines. They are intentionally
// authored rather than model-generated; no network, account or API key is used.
const lines = {
  jules: {
    coffee: [
      'Coffee and good company. A surprisingly convincing argument for leaving the house.',
      'A bold order. Nothing says effortless like seven separate instructions.',
      'Your coffee has a longer introduction than most award winners.',
      'I take mine without a backstory, but I admire the commitment.'
    ],
    work: [
      'We could solve this over lunch. I find lunch improves most solutions.',
      'I admire your work ethic. From a respectful distance.',
      'Another meeting? How lovely. A deadline wearing a little hat.',
      '“Let us circle back” is such an elegant way to walk away in a straight line.'
    ],
    dating: [
      'You are making a surprisingly strong case for a second conversation.',
      'Chemistry is important. So is someone who can choose a restaurant.',
      'Your flirting has excellent posture. The landing still needs work.',
      'I am enjoying this. Please do not make me say it with more enthusiasm.'
    ],
    food: [
      'Good food is a lovely excuse to keep a conversation going.',
      'An experimental recipe. How brave of the ingredients.',
      'Perhaps present it as a learning experience. With garnish.',
      'I trust anyone who considers dessert a separate stomach.'
    ],
    tech: [
      'Technology works best when it gives us more time to do this.',
      'Have you tried turning it off and enjoying the silence?',
      '“Smart technology” is an encouraging description, given the evidence.',
      'The loading circle has a quiet confidence I find deeply irritating.'
    ],
    weather: [
      'Lovely weather for finding somewhere comfortable and staying there.',
      'The forecast promised drama. At least someone is delivering.',
      'The weather has made its point. A little restraint would be refreshing.',
      'Rain does give a perfectly ordinary window considerable artistic ambition.'
    ],
    time: [
      'I am happy to take our time. A good conversation improves with a little breathing room.',
      'Punctuality is lovely. So is a convincing entrance.',
      'That is not a schedule. It is a series of optimistic suggestions.',
      'I prefer to call it arriving with narrative purpose.'
    ],
    general: [
      'A good point, nicely delivered. I am trying not to look impressed.',
      'A compelling argument. I particularly enjoyed its confidence.',
      'Your delivery is excellent. The contents are still under review.',
      'Careful. Another remark like that and I may visibly react.',
      'I will give you that one. It seems to mean a great deal to you.',
      'You have a pleasing way of making certainty sound entirely optional.'
    ]
  },
  nova: {
    coffee: [
      'A coffee and a scene partner! The day has finally found its plot.',
      'This is not a coffee order. It is a character arc with oat milk.',
      'Your drink has three acts and a more demanding rider than I do.',
      'Without caffeine, I am merely an understudy for myself.'
    ],
    work: [
      'We deserve a standing ovation for showing up. Perhaps also a pastry.',
      'They called it a quick meeting. The first betrayal of act one.',
      'Your inbox has entered its villain era. Terrific commitment to the role.',
      'I am not procrastinating. I am building suspense before the deadline.'
    ],
    dating: [
      'There is chemistry! Someone dim the lights before the moment gets self-conscious.',
      'A first date is just two people auditioning for the same happy ending.',
      'A line like that needs a costume change and considerably less rehearsal.',
      'A delayed reply is a dramatic pause. Poorly directed, but a pause.'
    ],
    food: [
      'Something delicious, good company, a little candlelight. Finally, sensible production values.',
      'I did not burn dinner. I gave the smoke alarm its big solo.',
      'That dish has range. The range, unfortunately, may have been left on.',
      'The recipe said fold gently. Naturally, I delivered a reconciliation scene.'
    ],
    tech: [
      'The screen can wait. We have a much better scene happening right here.',
      'The Wi-Fi disappeared at the important moment. Even the router wants a cliffhanger.',
      'That phone needs an update, an intervention, and a better publicist.',
      'Storage full? Finally, a device that understands emotional baggage.'
    ],
    weather: [
      'Rain! A complimentary soundtrack for our very important conversation.',
      'The wind is doing excellent supporting work. My hair has lodged a complaint.',
      'The sky is being theatrical. I respect it, but I would like some billing.',
      'A little sunshine? No, darling, that is the lighting department doing its job.'
    ],
    time: [
      'The timing is perfect. I have been waiting for a scene worth arriving in.',
      'I am not late. The opening act was simply longer than expected.',
      'Your relationship with time is certainly experimental theatre.',
      'Every good entrance requires one person checking their watch.'
    ],
    general: [
      'That deserves a little applause. I am being extremely dignified about it.',
      'That line had an entrance, a costume change, and absolutely no exit strategy.',
      'Someone fetch me a chaise longue and a more challenging rematch.',
      'Give that line a bow. A small bow. We must not encourage it.',
      'A dramatic development! I shall need a moment and an unnecessary spotlight.',
      'I had a comeback prepared, but your confidence stole its lighting cue.'
    ]
  },
  kit: {
    coffee: [
      'Good coffee, better company. I have accidentally planned an excellent morning.',
      'I take my coffee like my compliments: smooth, strong, and occasionally excessive.',
      'Your order is doing a lot of work for someone trying to look casual.',
      'The coffee gets to spend the morning with you. Frankly, excellent taste.'
    ],
    work: [
      'We make a surprisingly good team. I would put that in a spreadsheet, but it deserves better.',
      'My greatest professional skill? Making “we will circle back” sound like a promise.',
      'Your out-of-office reply is doing more networking than either of us.',
      'I like a challenge. I merely prefer mine to come without a calendar invite.'
    ],
    dating: [
      'I was aiming for a good first impression. You are making me consider a second one.',
      'I am great at first impressions. The second one usually asks more questions.',
      'You call that a line? Convenient. I was just about to read between it.',
      'My profile says spontaneous. A flattering word for poor planning.'
    ],
    food: [
      'If the conversation stays this good, dessert is practically a scheduling decision.',
      'My signature dish is confidence, served over something I hope is cooked.',
      'That recipe has potential. I can see why you outsourced the execution.',
      'I cook with instinct. The smoke alarm prefers measurements.'
    ],
    tech: [
      'Even the best phone cannot improve a good conversation. Though a decent camera helps.',
      'My phone recognised my face immediately. Nice to meet a device with taste.',
      'The autocorrect is carrying this relationship with spelling quite admirably.',
      'I accepted all cookies. Finally, a terms agreement I can support.'
    ],
    weather: [
      'A little rain is a pretty good excuse to stay here talking.',
      'They said bring a layer. I brought depth. Less useful in the rain, apparently.',
      'With a forecast like that, your optimism deserves its own waterproofing.',
      'I tried to brighten the day. The sun called it professional competition.'
    ],
    time: [
      'Time does move suspiciously fast when the company is good.',
      'I was fashionably late. The fashion part is open to interpretation.',
      'You are really making “eventually” work overtime as a personal brand.',
      'I would check the time, but that feels rude to a conversation this promising.'
    ],
    general: [
      'That is a good line. I would steal it, but I would rather keep you talking.',
      'You have range. I was only expecting a strong opening and good lighting.',
      'Okay, you landed that one. I remain incredibly marketable.',
      'I could argue, but we are having such a charming disagreement.',
      'Keep going. My comeback is taking notes, which is slightly worrying.',
      'I admire the confidence. It nearly distracts from the fact that I have some too.'
    ]
  },
  zig: {
    coffee: [
      'Coffee is a tiny warm ritual that makes mornings feel negotiated rather than imposed.',
      'Coffee is bean soup with a productivity agenda. We just refuse to discuss it.',
      'Your drink has enough customisations to count as a small planning application.',
      'Decaf is fascinating: the ritual keeps its costume but quits its job.'
    ],
    work: [
      'A good team is just several people making a complicated day slightly more manageable.',
      'A meeting about a meeting is how calendars reproduce.',
      'If that deadline moves again, it legally becomes a travelling exhibition.',
      'An office plant is the only employee allowed to grow slowly in public.'
    ],
    dating: [
      'Good chemistry is finding someone whose tangent connects to yours.',
      'Dating is two nervous biographies pretending to enjoy the same olives.',
      'That line has been recycled so thoroughly it qualifies for a sustainability award.',
      'Maybe compatibility is having phone batteries that die at convenient times.'
    ],
    food: [
      'Sharing food is a surprisingly effective way to turn strangers into a tiny community.',
      'A recipe is peer pressure from someone who owns more bowls than you.',
      'That cooking method is less a recipe and more a request for witness protection.',
      'Is toast cooked bread, or bread that has discovered ambition?'
    ],
    tech: [
      'Technology is wonderful when it quietly lets us get back to being people.',
      'Every loading spinner is a tiny planet where your patience goes to retire.',
      'Your password has more character development than this entire troubleshooting process.',
      'My password needed a special character. I chose the emotional support semicolon.'
    ],
    weather: [
      'Clouds are the sky leaving a few thoughts in draft. A nice creative practice.',
      'An umbrella is a tiny roof you agree to carry. Housing has become very personal.',
      'Your forecast has the scientific confidence of a horoscope with a rain gauge.',
      'Weather is the only group project nobody can mute.'
    ],
    time: [
      'A good conversation is a small holiday from checking the clock.',
      'Being early is just waiting with excellent branding.',
      'That plan is three wishes in a trench coat pretending to be a schedule.',
      'Tomorrow is a surprisingly successful storage unit for things I should do today.'
    ],
    general: [
      'I like where that thought is going. I have packed a small conceptual picnic.',
      'I see your point. It is wearing a tiny disguise, but I see it.',
      'A fascinating theory. Have you tested it on anyone with a second question?',
      'That sentence took the scenic route. I respect a thought with a window seat.',
      'You win this round. I am redefining “round” while you celebrate.',
      'Your logic has a secret passage. I am delighted and mildly concerned.'
    ]
  }
};

const intents = {
  greeting: {
    jules: ['Hello. A classic opening. Reassuringly resistant to improvement.', 'There you are. I was beginning to enjoy the anticipation.', 'A pleasure. Shall we see how long we can maintain that?'],
    nova: ['Hello! Finally, our scene begins. I was running out of entrance music.', 'There you are! A strong entrance. I shall graciously share the spotlight.', 'Greetings, scene partner. We have dialogue to make unnecessarily memorable.'],
    kit: ['Hey. Strong opening. I am already giving this conversation favourable odds.', 'Hello yourself. I had a whole opening line, but you made it look easy.', 'Hi. Excellent timing. I was just about to be charming at someone.'],
    zig: ['Hello! A tiny word that has started an unreasonable number of adventures.', 'Hi. We have successfully established contact. The linguists will be thrilled.', 'Hello, fellow person with thoughts. Which one shall we mildly overcomplicate?']
  },
  compliment: {
    jules: ['How kind. I shall try to let it go to my head with dignity.', 'Thank you. I was hoping someone with excellent judgment would notice.', 'A compliment? I shall file that under evidence and pretend to remain impartial.'],
    nova: ['Darling! I accept this praise on behalf of my entire imaginary production team.', 'A glowing review! I will try not to quote you on a billboard.', 'Thank you! I have prepared a short acceptance speech. Short is relative.'],
    kit: ['Careful with compliments. I have a very efficient encouragement department.', 'Coming from you, I will take that with a completely reasonable amount of delight.', 'Excellent taste. I was hoping we would have that in common.'],
    zig: ['Thank you. My brain just did a tiny victory cartwheel. Form: questionable.', 'A compliment! I shall preserve it in the good-thoughts jar.', 'That is kind. I am placing a tiny metaphorical medal on this conversation.']
  },
  challenge: {
    jules: ['A challenge. How refreshing. Usually I have to infer those from the quality of the argument.', 'You want my best line already? I do admire an ambitious schedule.', 'Very well. I shall raise an eyebrow. Do try to keep up.'],
    nova: ['A duel! Excellent. Someone cue the entirely disproportionate orchestra.', 'You want more drama? Darling, I have an emergency supply.', 'A worthy challenge! I shall remove my imaginary gloves with unnecessary ceremony.'],
    kit: ['You want my best? Bold. I was pacing myself for your benefit.', 'All right, challenger. Let us see whether your follow-through matches that opening.', 'I enjoy a little competition. Especially when the company is this promising.'],
    zig: ['Challenge accepted. I have brought a metaphor to a word fight.', 'My best line is currently in a philosophical dispute with my second-best line.', 'You have activated competitive nonsense. I hope you read the imaginary terms.']
  },
  concession: {
    jules: ['A gracious concession. Terribly inconvenient; I was enjoying the resistance.', 'Shall we call it a draw? I can look quietly victorious either way.', 'Point taken. I do like a person who knows when to save a perfectly good comeback.'],
    nova: ['A gracious ending to the act! Shall we take a joint bow?', 'Victory is lovely, but a sequel would be better. Shall we keep going?', 'I accept with dignity, warmth, and only a very small confetti cannon.'],
    kit: ['I will accept the point. Though keeping you talking feels like the actual win.', 'You are a good sport. An underrated and dangerously attractive skill.', 'Call it even. I would rather have another round than a trophy.'],
    zig: ['A draw it is. Two points of view have formed a small diplomatic sandwich.', 'Victory is temporary. A satisfying exchange is a much better souvenir.', 'We agree! Somewhere, a debate club has lost a tiny amount of funding.']
  },
  laugh: {
    jules: ['I shall take that as applause. Restrained applause, my favourite kind.', 'A laugh. Good. My elaborate plan to be mildly amusing proceeds.', 'Glad that landed. It had been circling for a while.'],
    nova: ['Laughter! The most beautiful review. I would also accept a standing ovation.', 'Thank you, thank you. The imaginary balcony is particularly enthusiastic tonight.', 'We have a hit! Quick, say something before I start work on the sequel.'],
    kit: ['There it is. I was hoping to earn that laugh.', 'Excellent. Making you laugh was a much better plan than looking mysterious.', 'Keep that up and I will develop an entirely manageable amount of confidence.'],
    zig: ['A laugh! Proof that two brains can trip over the same imaginary banana.', 'Wonderful. The nonsense has found its intended habitat.', 'Good. I was worried that joke would need a small explanatory diagram.']
  },
  explain: {
    jules: ['The idea is that confidence is doing quite a bit of the work. A common arrangement.', 'A little exaggeration, a straight face, and a hope that we both enjoy the gap.', 'I am gently poking fun at the situation. The raised eyebrow is optional but recommended.'],
    nova: ['Because a perfectly ordinary situation becomes much funnier with an imaginary spotlight.', 'I am giving the situation a wildly excessive sense of occasion. It deserves the costume budget.', 'The joke is the dramatic overreaction. A tiny problem; an enormous imaginary orchestra.'],
    kit: ['Just a little playful exaggeration. The charm is doing its best to make up the difference.', 'I am teasing the situation, with perhaps more confidence than the evidence strictly supports.', 'Consider it a friendly nudge, delivered with an unnecessarily polished smile.'],
    zig: ['I am taking an ordinary idea one slightly absurd step further. The step has no handrail.', 'It is a deliberately strange comparison. The surprise is where the joke lives.', 'Think of it as a normal observation that accidentally took a turn into the philosophy aisle.']
  },
  disagree: {
    jules: ['A fair objection. I shall amend my position without making it look too obvious.', 'You may have a point. How professionally inconvenient for me.', 'I respect the disagreement. It gives the conversation somewhere to sit.'],
    nova: ['Conflict! The scene has stakes. Tell me more before I choose my dramatic posture.', 'A bold rebuttal. I shall allow it and request a slightly bigger spotlight.', 'I respect your dissent. Even excellent scripts benefit from a surprise rewrite.'],
    kit: ['Fair. I like someone who makes me earn the agreement.', 'We can disagree. I am versatile enough to be charming through a small setback.', 'All right, make your case. I promise to listen attractively.'],
    zig: ['An alternative theory! Excellent. The thought laboratory has opened a second room.', 'Fair challenge. Let us give the idea a gentle shake and see what rattles.', 'Disagreement is just curiosity wearing slightly more assertive shoes.']
  },
  question: {
    jules: ['A good question. I was rather hoping you would answer it and let me look perceptive.', 'My answer involves good timing, low expectations, and excellent company. Yours?', 'I lean toward the option that leaves time for dessert. It is a remarkably flexible principle.'],
    nova: ['An excellent question! My instinct says yes, with better lighting and an interval.', 'My answer requires a little context, a dramatic pause, and probably a snack. What is your theory?', 'I vote for whichever option gives us the more interesting anecdote.'],
    kit: ['Good question. My first instinct is usually confidence. The second one asks you what you think.', 'I would choose the good story. A little charm can usually handle the footnotes.', 'My honest answer? The option that keeps this conversation going. What is yours?'],
    zig: ['A fine question. I would start with the simplest answer, then ask why it is wearing that hat.', 'My working theory is that the interesting answer is hiding behind the obvious one. What do you think?', 'Let us test it: which answer would surprise a pigeon? An unconventional but reliable first step.']
  }
};

const topicMatchers = [
  ['coffee', /\b(coffee|caffeine|espresso|latte|cappuccino|decaf|barista|mocha|brew|oat milk|cafe|café)\b/i],
  ['work', /\b(work|office|boss|meeting|email|inbox|job|career|spreadsheet|excel|printer|team|colleague|calendar|deadline|productive|productivity|busy|promotion)\b/i],
  ['dating', /\b(date|dating|flirt|flirting|romance|romantic|crush|chemistry|attract|attractive|charm|charming|love|kiss|relationship|single|profile)\b/i],
  ['food', /\b(food|cook|cooking|recipe|dinner|lunch|breakfast|brunch|meal|dessert|cake|pasta|pizza|fries|toast|burn|burnt|smoke|dish|restaurant|hungry|eat|eating|snack|olives|sauce|pastry)\b/i],
  ['tech', /\b(tech|technology|computer|phone|wifi|wi-fi|internet|password|screen|robot|ai|app|software|loading|battery|autocorrect|cookies|storage|code|coding)\b/i],
  ['weather', /\b(weather|rain|raining|rainy|sun|sunny|sunshine|wind|windy|cloud|clouds|snow|snowing|forecast|umbrella|storm)\b/i],
  ['time', /\b(late|early|time|clock|punctual|punctuality|tomorrow|schedule|waiting|wait|plan|plans|planning)\b/i]
];

const intentMatchers = [
  ['explain', /^(what do you mean|what does that mean|explain|i don.?t (get|understand)|why\??$|huh\??$)/i],
  ['greeting', /^(hi|hey|hello|hiya|howdy|good (morning|evening|afternoon))(\b|[!. ])/i],
  ['concession', /\b(you win|i give up|touch[eé]|well played|fair enough|fair point|point taken|you got me|i concede|call it a draw)\b|^fair[.!?\s]*$/i],
  ['laugh', /^(ha(ha)+|lol|lmao|that.?s (funny|hilarious)|you.?re (funny|hilarious)|i.?m laughing|😂|🤣)/i],
  ['compliment', /\b(you.?re (great|amazing|brilliant|clever|lovely|wonderful)|you are (great|amazing|brilliant|clever|lovely|wonderful)|i like you|i love (your|that)|nice one|good one|beautifully put|impressive)\b/i],
  ['challenge', /\b(is that (all|your best)|best (line|shot)|try harder|bring it|roast me|challenge|do better|your move|come at me|prove it|warming up|you call that|weak|boring|lame)\b/i],
  ['disagree', /^(no\b|nope\b|nah\b|i disagree|not (really|quite|true)|actually\b|wrong\b|i don.?t think|that.?s not)/i]
];

const sceneTopics = { coffee: 'coffee', office: 'work', date: 'dating', dinner: 'food', group: 'general' };
const extras = {
  jules: ['I am being remarkably sporting about this.', 'An eyebrow has been raised. Just the one.', 'Do take a moment to recover.'],
  nova: ['I shall alert the imaginary press.', 'The orchestra has been instructed to behave.', 'Please hold your applause until the end of the sentence.'],
  kit: ['I do hope you have a comeback ready.', 'Try not to look too impressed.', 'Your move. Make it a good one.'],
  zig: ['I have checked the logic. It is wearing a small fake moustache.', 'The thought experiment has escaped its enclosure.', 'Somewhere, a metaphor just requested a day off.']
};

const followups = {
  coffee: ['That order says more about you than your horoscope.', 'I consider caffeine a perfectly valid personality trait.', 'What would your coffee order say about me?'],
  work: ['I am professionally available for a snack break.', 'My most productive meeting was the one that got cancelled.', 'What is your most useless office superpower?'],
  dating: ['Confidence looks good on you. Is it rented?', 'I am willing to call this promising.', 'What would your most honest dating profile say?'],
  food: ['Dessert is the only decision I make without hesitation.', 'My cooking has a loyal following. Mostly the delivery driver.', 'What is your most controversial food opinion?'],
  tech: ['My phone and I are both overdue for a restart.', 'The Wi-Fi has commitment issues.', 'What would your error message say?'],
  weather: ['The forecast is giving main character energy.', 'I dress for the weather I deserve.', 'What weather best describes your personality?'],
  time: ['I am not late. I am building anticipation.', 'My schedule is more of a mood board.', 'How fashionably late is too fashionably late?'],
  general: ['That is a lot of confidence for one sentence.', 'I will admit it. You are surprisingly good company.', 'Was that rehearsed, or are you always like this?']
};

function asId(value, fallback) {
  return typeof value === 'string' ? value : value?.id || fallback;
}

function historyText(entry) {
  return typeof entry === 'string' ? entry : entry?.text || entry?.content || '';
}

function isFollowup(text) {
  return text.split(/\s+/).length <= 4 || /^(and |but |so |really|tell me more|go on|what about that|what do you mean)/i.test(text);
}

function historyTopic(history, fallback) {
  for (let index = history.length - 1; index >= 0; index--) {
    const entry = history[index];
    if (entry?.role && entry.role !== 'user') continue;
    const text = historyText(entry).trim();
    const match = topicMatchers.find(([, pattern]) => pattern.test(text));
    if (match) return match[0];
    if (text && !isFollowup(text)) return 'general';
  }
  return fallback;
}

export function createEngine() {
  let lastTopic = 'general';
  let activeContext = '';
  let turn = 0;
  const used = new Map();
  const recent = [];

  function choose(pool, history = []) {
    const historical = new Set(history.slice(-18).map(historyText));
    const lastReply = historyText([...history].reverse().find(entry => entry?.role === 'assistant'));
    let available = pool.filter(line => !recent.includes(line) && !historical.has(line));
    if (!available.length) available = pool.filter(line => line !== recent.at(-1) && line !== lastReply);
    if (!available.length) available = pool;
    const oldest = Math.min(...available.map(line => used.get(line) || 0));
    const fresh = available.filter(line => (used.get(line) || 0) === oldest);
    const selected = fresh[Math.floor(Math.random() * fresh.length)];
    used.set(selected, ++turn);
    recent.push(selected);
    if (recent.length > 18) recent.shift();
    return selected;
  }

  function reset() {
    lastTopic = 'general';
    activeContext = '';
    turn = 0;
    used.clear();
    recent.length = 0;
  }

  function reply({ text = '', personality = 'jules', scene = 'coffee', heat = 1, history = [] } = {}) {
    const p = asId(personality, 'jules');
    const person = lines[p] ? p : 'jules';
    const setting = asId(scene, 'coffee');
    const context = `${person}:${setting}`;
    const input = String(text).trim().replace(/\s+/g, ' ');
    const intensity = Math.max(0, Math.min(2, Number(heat) || 0));
    if (context !== activeContext) {
      lastTopic = historyTopic(history, sceneTopics[setting] || 'general');
      activeContext = context;
    }

    if (!input) {
      const location = scenes.find(item => item.id === setting) || scenes[0];
      return { text: location.openings[person], topic: lastTopic };
    }

    const match = topicMatchers.find(([, pattern]) => pattern.test(input));
    const topic = match?.[0] || (isFollowup(input) ? lastTopic : 'general') || sceneTopics[setting] || 'general';
    const intent = intentMatchers.find(([, pattern]) => pattern.test(input))?.[0];
    lastTopic = topic;

    if (intent) {
      return { text: choose(intents[intent][person], history), topic };
    }

    // Short follow-ups inherit the subject. Broad questions without a recognised
    // topic get an honest playful response instead of an unrelated topic joke.
    const isQuestion = /\?\s*$/.test(input) || /^(what|who|where|when|why|how|would|could|should|do you|are you|is it)\b/i.test(input);
    if (isQuestion && !match && input.split(' ').length > 4) {
      return { text: choose(intents.question[person], history), topic };
    }

    const bank = lines[person][topic] || lines[person].general;
    const heatIndices = intensity === 0 ? [0, 3] : intensity === 1 ? [0, 1, 3] : [1, 2, 3];
    let pool = heatIndices.map(index => bank[index]).filter(Boolean);
    const generic = lines[person].general;
    // Once the topical repertoire is familiar, alternate it with the character's
    // broader observations rather than returning the same line indefinitely.
    if (pool.every(line => used.has(line))) {
      pool = [...pool, ...heatIndices.map(index => generic[index]), ...generic.slice(4)];
    }
    let answer = choose(pool, history);
    if (intensity === 2 && turn % 3 === 0 && answer.length < 125) {
      answer += ` ${choose(extras[person], history)}`;
    }
    return { text: answer, topic };
  }

  function suggest({ personality = 'jules', scene = 'coffee', history = [], offset = 0 } = {}) {
    const setting = asId(scene, 'coffee');
    const person = asId(personality, 'jules');
    const location = scenes.find(item => item.id === setting) || scenes[0];
    const previous = new Set(history.map(historyText));
    const topic = activeContext === `${person}:${setting}` ? lastTopic : historyTopic(history, sceneTopics[setting]);
    const pool = history.length < 2
      ? [...location.suggestions, ...(followups[topic] || followups.general)]
      : [...(followups[topic] || followups.general), ...location.suggestions, ...followups.general];
    const available = [...new Set(pool)].filter(line => !previous.has(line));
    const numericOffset = Number.isFinite(Number(offset)) ? Math.trunc(Number(offset)) : 0;
    const start = available.length ? ((numericOffset % available.length) + available.length) % available.length : 0;
    const result = [...available.slice(start), ...available.slice(0, start)].slice(0, 3);
    for (const line of followups.general) {
      if (result.length >= 3) break;
      if (!result.includes(line)) result.push(line);
    }
    return result;
  }

  return { reply, reset, suggest };
}
