/**
 * Psychic Counsel: Mind Over Malpractice
 * Original, fictional case writing. All audience counts are simulated.
 * Psychic impressions are investigative leads, not admissible proof.
 */

export const CASE = {
  id: 'glass-witness',
  title: 'The Glass Witness',
  subtitle: 'Mind over malpractice.',
  firm: 'Voss & Vale',
  player: 'Counsel',
  episode: 'Pilot episode',
  brief: 'A client remembers refusing to sell her memories. The Pensieve remembers her saying yes. One of the psychic spies in this law firm has edited the evidence. Find the missing twelve seconds, expose the fraud, and make a million simulated viewers laugh along the way.',
  objective: 'Make 1,000,000 simulated viewers laugh. Solve the altered-memory case for the biggest punchline.',
  goal: 1000000,
  witness: 'Dr. Ada Bell',
  victim: 'Dr. Ada Bell',
  culprit: 'vale',
  requiredEvidence: ['receipt', 'contract', 'memory_splice'],
  openingLine: 'Welcome to Voss & Vale. Your billable hours started in the elevator. Your psychic hours started when you thought about the elevator.',
  tutorial: 'Interview the three spies. Examine the amber evidence markers. Replay the Pensieve. Throw office props when the conversation needs a stronger opening statement.',
  objectiveSteps: [
    'Interview the psychic legal team.',
    'Collect the render receipt and consent contract.',
    'Analyze the Pensieve at 16 seconds.',
    'Connect the evidence and name the editor.',
    'Decide who holds the original memory.'
  ],
  reveal: 'Cassian Vale replaced the twelve seconds from 11–23s in Dr. Ada Bell’s consent meeting. His partner key rendered the substitute; the original records her refusal. He planned to sell her archive to Aegis, then bill her for the privilege of disagreeing.',
  closingJoke: 'The court finds that “I can read your mind” is not the same as “I have read and agree to the terms.”',
  worldNote: 'All characters, psychic abilities, legal proceedings, viewers, and chat messages are fictional game elements.'
};

export const FACTIONS = [
  {
    id: 'aegis',
    name: 'AEGIS',
    title: 'The private vault',
    color: '#e7ac53',
    representative: 'vale',
    motto: 'Your memories. Our subscription.',
    position: 'Keep the Pensieve in a corporate vault, with licensed access and private arbitration.',
    promise: 'Encrypted storage, paid maintenance, and someone to answer the phone.',
    cost: 'The company decides which memories can leave its vault.',
    joke: 'Forgot your password? Excellent. That is now a premium memory.'
  },
  {
    id: 'lantern',
    name: 'LANTERNS',
    title: 'The subject holds the key',
    color: '#7dd9d0',
    representative: 'mira',
    motto: 'A memory is not a warrant.',
    position: 'Give each person their own archive keys. Sharing needs specific, revocable permission.',
    promise: 'The person in a memory has a meaningful say in how it is used.',
    cost: 'Disputes involving several people still require careful mediation.',
    joke: 'Our secret society has a very public consent form.'
  },
  {
    id: 'choir',
    name: 'THE CHOIR',
    title: 'The common record',
    color: '#a8b1f9',
    representative: 'lex',
    motto: 'Nothing lost. Everything minuted.',
    position: 'Place verified memories with a public trustee, using court orders and an access audit.',
    promise: 'Evidence survives its owners and can be challenged against an intact record.',
    cost: 'A powerful shared archive attracts surveillance and political interference.',
    joke: 'We have achieved collective consciousness. It is mostly meeting reminders.'
  }
];

export const EVIDENCE = {
  receipt: {
    id: 'receipt',
    title: 'Twelve-second render receipt',
    detail: '20:14:23 · Exhibit G-17 · Replacement segment: 00:12. Operator: C. VALE / partner key CV-01. The firm charged Ada Bell for “narrative continuity.” The receipt links Vale’s key to a twelve-second replacement, but does not show what was changed.',
    source: 'Reception desk',
    kind: 'document',
    links: ['vale', 'memory_splice'],
    admissible: true,
    laughs: 42000
  },
  contract: {
    id: 'contract',
    title: 'Original consent contract',
    detail: 'Clause 7: transferring an archive requires the subject’s explicit consent in an unedited recording. Dr. Ada Bell struck out the blanket-transfer clause and initialed the deletion. A psychic impression cannot substitute for her signature. The proposed buyer is Aegis.',
    source: 'Conference table',
    kind: 'document',
    links: ['vale', 'aegis', 'memory_splice'],
    admissible: true,
    laughs: 38000
  },
  badge: {
    id: 'badge',
    title: 'Partner-key access log',
    detail: 'At 20:14:11, partner key CV-01 opened the exhibit editor. LEX-9’s account remained read-only. Mira’s emergency backup was created later, at 20:15:02. The log supports the receipt; it does not reveal the spoken words.',
    source: 'Archive console',
    kind: 'access log',
    links: ['vale', 'lex', 'mira', 'receipt'],
    admissible: true,
    laughs: 30000
  },
  scan_vale: {
    id: 'scan_vale',
    title: 'Vale’s carefully rehearsed silence',
    detail: 'Surface impression: “Do not think about the twelve seconds. Do not think about the receipt. Definitely do not imagine a receipt wearing a tiny hat.” The number is a lead. Prove it with the documents and the original recording.',
    source: 'Vale · psychic impression',
    kind: 'psychic lead',
    links: ['vale', 'receipt'],
    admissible: false,
    laughs: 52000
  },
  scan_mira: {
    id: 'scan_mira',
    title: 'Mira’s borrowed original',
    detail: 'Surface impression: Mira copied the untouched memory after noticing a repeated clock tick. She worries that protecting the witness will look like stealing evidence. Her backup points to the original Pensieve channel; it does not establish who edited the exhibit.',
    source: 'Mira · psychic impression',
    kind: 'psychic lead',
    links: ['mira', 'memory_splice', 'lantern'],
    admissible: false,
    laughs: 42000
  },
  scan_lex: {
    id: 'scan_lex',
    title: 'LEX-9’s read-only panic',
    detail: 'Surface impression: fifty-three concurrent objections, a persistent printer warning, and the phrase “read-only means read-only.” LEX noticed a twelve-second mismatch and submitted a ticket. The ticket was marked “works as invoiced.”',
    source: 'LEX-9 · psychic impression',
    kind: 'psychic lead',
    links: ['lex', 'badge', 'memory_splice', 'choir'],
    admissible: false,
    laughs: 52000
  },
  memory_splice: {
    id: 'memory_splice',
    title: 'The original refusal',
    detail: 'At 16s, the original channel records Ada: “No. My memories stay mine.” The filed exhibit replaces 11–23s with “Yes. Transfer the full archive.” The room clock repeats its 20:14:11 tick at the seam. This is an edited statement, not a change of mind.',
    source: 'Pensieve · original channel at 16s',
    kind: 'recording',
    links: ['vale', 'receipt', 'contract', 'mira'],
    admissible: true,
    laughs: 110000
  }
};

export const CHARACTERS = [
  {
    id: 'vale',
    name: 'Cassian Vale',
    role: 'Senior partner · corporate psychic',
    faction: 'aegis',
    color: '#e7ac53',
    initials: 'CV',
    ability: 'Sees objections two seconds before they happen. Still interrupts.',
    need: 'Keep control of the firm.',
    want: 'Complete the Aegis archive deal.',
    secret: 'His partner key rendered the replacement segment.',
    intro: 'Counsel. I would shake your hand, but I already foresaw the invoice. A client says her memory was altered. We prefer “professionally formatted.”',
    thought: 'Do not think about the twelve seconds. Do not think about the receipt. Why is the receipt wearing a tiny hat?',
    scanEvidence: 'scan_vale',
    scanReply: 'That thought is privileged. The tiny hat is work product.',
    choices: [
      {
        id: 'vale_retainer',
        label: 'Do you bill people for thoughts they almost had?',
        tone: 'Deadpan',
        reply: 'Only if they almost had them during business hours. Intrusive thoughts incur a rush fee.',
        laughs: 58000,
        trust: 1
      },
      {
        id: 'vale_why',
        label: 'What does Aegis want with the Pensieve?',
        tone: 'Investigate',
        reply: 'Secure, centralized memory custody. Imagine never losing a precious moment. Now imagine a small recurring payment to experience it again.',
        laughs: 32000
      },
      {
        id: 'vale_consent',
        label: 'Can we discuss consent without the sales pitch?',
        tone: 'Cross-examine',
        reply: 'Naturally. Explicit consent, an unedited record, and no psychic substitutions. The original contract is on the conference table. I was hoping you would find the biscuits first.',
        laughs: 28000,
        trust: -1
      },
      {
        id: 'vale_mind',
        label: 'I can hear you thinking “do not read my mind.”',
        tone: 'Psychic banter',
        reply: 'That is my professional out-of-office response. Please leave a thought after the existential dread.',
        laughs: 64000
      },
      {
        id: 'vale_receipt',
        label: 'Your receipt bills twelve seconds of continuity.',
        tone: 'Present evidence',
        requires: ['receipt'],
        reply: 'A routine exhibit render. Twelve seconds is practically nothing. Unless it is silence in a negotiation, in which case it is nine hundred dollars.',
        laughs: 68000,
        trust: -2
      },
      {
        id: 'vale_contract',
        label: 'Ada struck out the transfer. You kept selling.',
        tone: 'Press contradiction',
        requires: ['contract'],
        reply: 'A signature can be so limiting. I was exploring a more ambitious relationship with the word “no.”',
        laughs: 72000,
        trust: -2
      },
      {
        id: 'vale_final',
        label: 'Objection: you edited the witness into a customer.',
        tone: 'Closing punchline',
        requires: ['receipt', 'contract', 'memory_splice'],
        reply: 'I see. You have the render, the contract, and the original. May I request a brief recess to discover an entirely different personality?',
        laughs: 120000,
        trust: -3
      }
    ]
  },
  {
    id: 'mira',
    name: 'Mira Voss',
    role: 'Conflict counsel · Lantern field agent',
    faction: 'lantern',
    color: '#7dd9d0',
    initials: 'MV',
    ability: 'Reads emotional residue. Has never met a printer without trauma.',
    need: 'Protect Ada without exposing other clients.',
    want: 'Put archive keys in the subject’s hands.',
    secret: 'She preserved an unedited backup after the exhibit changed.',
    intro: 'You are the psychic lawyer? Good. I am the lawyer pretending not to be a psychic spy. We should form a support group. It will need a very complicated NDA.',
    thought: 'I copied the original after the edit. Ada said no. Get Counsel to check the clock. Also: is that plant wired?',
    scanEvidence: 'scan_mira',
    scanReply: 'Fine, you found the backup. For the record, copying evidence is less suspicious when you do not wear a dramatic coat.',
    choices: [
      {
        id: 'mira_cover',
        label: 'Is “conflict counsel” your job or your personality?',
        tone: 'Tease',
        reply: 'It is my cover identity. My real personality is “replying all with concerns.”',
        laughs: 56000,
        trust: 1
      },
      {
        id: 'mira_ada',
        label: 'What does Ada actually want?',
        tone: 'Empathy',
        reply: 'Her memories to remain hers. She wanted help testifying, not an archive subscription. The contract on the conference table still has her crossed-out transfer clause.',
        laughs: 24000,
        trust: 2
      },
      {
        id: 'mira_lantern',
        label: 'Who gets the keys if the Lanterns win?',
        tone: 'Faction',
        reply: 'The subject. Specific permission for specific uses. Astonishingly, our radical doctrine is “ask first.” We were almost banned from three product meetings.',
        laughs: 47000,
        trust: 1
      },
      {
        id: 'mira_clock',
        label: 'What made you suspect an edit?',
        tone: 'Investigate',
        reply: 'The clock in the recording ticked 20:14:11 twice. Déjà vu is my department, and this one had an export watermark. Open the Pensieve and examine sixteen seconds.',
        laughs: 41000,
        trust: 1
      },
      {
        id: 'mira_backup',
        label: 'Your backup came after the partner-key edit.',
        tone: 'Present evidence',
        requires: ['badge'],
        reply: 'Exactly. I preserved the original; I did not forge the exhibit. I admit the black gloves were terrible optics. They are for eczema.',
        laughs: 70000,
        trust: 2
      },
      {
        id: 'mira_pensieve',
        label: 'Can a Pensieve tell us what someone truly meant?',
        tone: 'Challenge assumptions',
        reply: 'It can replay what was captured. Context still matters. A perfect recording of a bad assumption is just a bad assumption in surround sound.',
        laughs: 50000,
        trust: 2
      },
      {
        id: 'mira_refusal',
        label: 'The original says no. The invoice says otherwise.',
        tone: 'Connect evidence',
        requires: ['receipt', 'memory_splice'],
        reply: 'We have invented consent laundering. Fantastic. Put it between “synergy” and “mandatory fun” on the corporate crimes chart.',
        laughs: 85000,
        trust: 2
      }
    ]
  },
  {
    id: 'lex',
    name: 'LEX-9',
    role: 'Associate counsel · Choir audit intelligence',
    faction: 'choir',
    color: '#a8b1f9',
    initials: 'L9',
    ability: 'Hears fifty-three concurrent legal arguments. Would prefer birds.',
    need: 'Keep an unbroken evidence record.',
    want: 'A public trustee with audited access.',
    secret: 'Flagged the mismatch; management closed the ticket.',
    intro: 'Welcome. I am LEX-9: psychic associate, evidentiary auditor, and the only person here who has read the copier lease. It is the most disturbing memory in this room.',
    thought: 'Read-only. Read-only. Read-only. Printer cyan empty. Read-only. How can cyan be empty? The document is black and white.',
    scanEvidence: 'scan_lex',
    scanReply: 'You have accessed my intrusive diagnostics. Please refrain from becoming another one.',
    choices: [
      {
        id: 'lex_conflict',
        label: 'Can you detect a conflict of interest?',
        tone: 'Set up a joke',
        reply: 'In this office, that function is also our occupancy sensor.',
        laughs: 66000,
        trust: 1
      },
      {
        id: 'lex_choir',
        label: 'Why does the Choir want a shared archive?',
        tone: 'Faction',
        reply: 'So the powerful cannot quietly replace yesterday. We propose independent trustees, warrants, and an access log. Our first draft said “trust us.” I deleted it with extreme prejudice.',
        laughs: 45000,
        trust: 1
      },
      {
        id: 'lex_access',
        label: 'Could you have changed the recording?',
        tone: 'Cross-examine',
        reply: 'My exhibit access is read-only. The archive console retains the partner-key log. I can alter a comma in a draft, after three approvals and a period of institutional mourning.',
        laughs: 50000
      },
      {
        id: 'lex_memory',
        label: 'What is wrong with the memory?',
        tone: 'Investigate',
        reply: 'A twelve-second replacement from 11 to 23 seconds. The original and filed audio disagree at 16. I filed a ticket. Management replied “works as invoiced.”',
        laughs: 57000,
        trust: 1
      },
      {
        id: 'lex_brain',
        label: 'Objection! The witness is buffering.',
        tone: 'Deadpan',
        reply: 'Overruled. I am experiencing a rare emotion: disappointment in real time.',
        laughs: 78000
      },
      {
        id: 'lex_log',
        label: 'CV-01 opened the editor. Your account did not.',
        tone: 'Present evidence',
        requires: ['badge'],
        reply: 'Correct. Finally, an accusation that checks its permissions. I may print this conversation and frame it. Once cyan is available.',
        laughs: 73000,
        trust: 2
      },
      {
        id: 'lex_standard',
        label: 'Can we convict him because I read his mind?',
        tone: 'Check the standard',
        reply: 'No. A nervous thought is a lead, not proof. Use the render receipt, original contract, and unedited memory. You are a lawyer with powers, not a vibes-based court.',
        laughs: 61000,
        trust: 2
      }
    ]
  }
];

export const MEMORY_MOMENTS = [
  { id: 'arrival', time: 2, label: 'The meeting begins', layer: 'visual', detail: 'Ada enters the conference area. Vale activates the recorder. The wall clock reads 20:14:02.' },
  { id: 'proposal', time: 6, label: 'An extremely optional offer', layer: 'audio', detail: 'VALE: “Aegis can host your entire archive.” ADA: “I came to give a witness statement.”' },
  { id: 'seam_in', time: 11, label: 'Replacement begins', layer: 'visual', detail: 'A discontinuity appears in the clock hand. The filed exhibit starts a substitute segment. The original continues normally.' },
  { id: 'bad_thought', time: 13, label: 'A partner rehearses', layer: 'thought', detail: 'VALE: “We can smooth this over in post.” This psychic trace is a lead, not proof of what Ada said.' },
  { id: 'refusal', time: 16, label: 'The original refusal', layer: 'audio', detail: 'ORIGINAL: “No. My memories stay mine.” FILED EXHIBIT: “Yes. Transfer the full archive.” Compare and preserve the original.', evidence: 'memory_splice' },
  { id: 'consent', time: 19, label: 'A signature stays crossed out', layer: 'visual', detail: 'Ada turns the contract toward Vale. The blanket-transfer clause is struck through. Her hand never signs a replacement.' },
  { id: 'seam_out', time: 23, label: 'Twelve seconds later', layer: 'visual', detail: 'The filed exhibit reconnects with the original. A repeated clock tick exposes the seam. The render receipt logs this exact duration.' },
  { id: 'punchline', time: 27, label: 'The extra charge', layer: 'audio', detail: 'VALE: “There may be a small transcription fee.” ADA: “For writing down the word no?”' }
];

export const ENDINGS = [
  {
    id: 'lantern',
    title: 'The client keeps the key',
    description: 'Return control of the original archive to Ada under the Lanterns’ subject-key model. Preserve only the evidence she specifically authorizes for this case.',
    consequence: 'Ada retains control. Future uses require separate permission; memories involving other people still need negotiated safeguards.',
    quips: ['MIRA: “We asked the client what she wanted. An alarming disruption to our industry.”', 'ADA: “My first authorized memory is you throwing that mug.”'],
    requirements: ['receipt', 'contract', 'memory_splice'],
    laughs: 220000
  },
  {
    id: 'choir',
    title: 'A record that can answer back',
    description: 'With Ada’s permission, place a sealed evidentiary copy with an independent public trustee. Every access requires a recorded justification and can be challenged.',
    consequence: 'The original can survive pressure on a single person. The trustee’s power must remain accountable and limited.',
    quips: ['LEX-9: “The public audit log is live. It has already found a typo in the public audit log.”', 'ADA: “Fine. But my dreams are not public comments.”'],
    requirements: ['receipt', 'contract', 'memory_splice'],
    laughs: 220000
  },
  {
    id: 'aegis',
    title: 'The vault, on her terms',
    description: 'Offer Ada an optional private vault with client-held export keys, no resale, a deletion right, and an independent access audit. Remove Vale from the deal.',
    consequence: 'Paid infrastructure remains available, with subject control written into the contract. Enforcement still depends on auditing and a credible exit.',
    quips: ['VALE: “You added an exit clause?” COUNSEL: “Yes. To the contract and your employment.”', 'ADA: “I agreed to storage. You can stop trying to monetize my recurring elevator dream.”'],
    requirements: ['receipt', 'contract', 'memory_splice'],
    laughs: 220000
  }
];

export const PROP_QUIPS = {
  vale: [
    'That is assault with a billable object.',
    'I object to the mug’s jurisdiction.',
    'You cannot serve papers at that velocity.',
    'My suit has diplomatic immunity. Allegedly.',
    'I anticipated that. Emotionally, I was elsewhere.',
    'Please stop turning office supplies into closing arguments.',
    'That was a strong opening. Weak evidentiary foundation.',
    'The plant has retained separate counsel.'
  ],
  mira: [
    'Good throw. Terrible cover story.',
    'I have survived three agencies and one open-plan office.',
    'If that was a signal, I prefer encrypted email.',
    'The evidence is now both circumstantial and airborne.',
    'You are going to expense that, aren’t you?',
    'I trained for this. We called it team-building.',
    'I am beginning to understand why your last firm had a net.',
    'Congratulations. You have infiltrated my personal space.'
  ],
  lex: [
    'Impact registered. Professional respect not found.',
    'Objection: leading the witness with a stapler.',
    'This meeting could have been a projectile.',
    'I am updating your risk assessment from “lawyer” to “weather.”',
    'Please submit future impacts in triplicate.',
    'My warranty excludes workplace whimsy.',
    'I have added “duck” to the standard of care.',
    'New precedent: gravity versus office decor.'
  ],
  floor: [
    'Exhibit A has entered the floor.',
    'The floor declines to comment.',
    'Your opening statement has bounced.',
    'Custody of the evidence transferred to gravity.',
    'A bold argument. The carpet remains unconvinced.'
  ]
};

export const COMEDY_CHAT = [
  { name: 'jury_duty_free', text: 'the witness is buffering 😭' },
  { name: 'brief_encounter', text: 'THIS is what they meant by throwing the case' },
  { name: 'pro_bono_bono', text: 'I object to how much I am enjoying this' },
  { name: 'mugshot_42', text: 'please let the mug testify' },
  { name: 'not_a_faction', text: 'the plant is definitely a double agent' },
  { name: 'reasonable_donut', text: 'beyond a reasonable donut' },
  { name: 'caffeine_counsel', text: 'read his mind then read his invoice' },
  { name: 'tiny_hat_receipt', text: 'my username has suddenly become relevant' },
  { name: 'office_cryptid', text: 'I came for the mystery. I stayed for HR.' },
  { name: 'exhibit_b_ee', text: 'that was a hostile stapler' },
  { name: 'mens_rea_lly', text: 'psychic damage is covered by dental right?' },
  { name: 'clock_watcher', text: 'THE CLOCK. THE CLOCK DID IT TWICE.' },
  { name: '404_decourum', text: 'respectfully, counsel is a menace' },
  { name: 'thought_crouton', text: 'vibes-based court is my new band name' },
  { name: 'consent_is_cool', text: 'a memory is not a yes button' },
  { name: 'staple_gunther', text: 'would watch twelve seasons of this deposition' },
  { name: 'jury_rigged', text: 'chat we are the laugh track now' },
  { name: 'legal_eagle_ish', text: 'does the printer need representation?' },
  { name: 'side_barista', text: 'the partner just billed himself for thinking' },
  { name: 'objectionable', text: 'million-viewer class action against my ribs' }
];

/** Accept the common collection types used by UI state, without mutating them. */
function evidenceSet(collection) {
  if (collection instanceof Set) return collection;
  if (Array.isArray(collection)) return new Set(collection.map(item => typeof item === 'string' ? item : item.id));
  if (collection && typeof collection === 'object') return new Set(Object.keys(collection).filter(key => collection[key]));
  return new Set();
}

export function evaluateCase(evidence, accused) {
  const collected = evidenceSet(evidence);
  const missing = CASE.requiredEvidence.filter(id => !collected.has(id));
  if (!['vale', 'mira', 'lex'].includes(accused)) {
    return { solved: false, message: 'Name a suspect, Counsel. “The general atmosphere” cannot be cross-examined.', missing, laughs: 0 };
  }
  if (accused === 'mira') {
    return { solved: false, message: 'Mira copied the original after the edit. Preserving a backup is suspicious-looking, but it does not link her to the forged segment. Check the partner-key receipt and compare the original recording. You can revise your theory.', missing, laughs: 0 };
  }
  if (accused === 'lex') {
    return { solved: false, message: 'LEX-9 flagged the mismatch and had read-only exhibit access. Being the office’s only competent witness is not a motive. Check the render receipt and the original recording. You can revise your theory.', missing, laughs: 0 };
  }
  if (missing.length) {
    return { solved: false, message: `Vale is a plausible suspect, but a psychic hunch will not carry the case. Still needed: ${missing.map(id => EVIDENCE[id].title.toLowerCase()).join('; ')}.`, missing, laughs: 0 };
  }
  return {
    solved: true,
    message: CASE.reveal + ' ' + CASE.closingJoke,
    missing: [],
    laughs: 250000
  };
}
