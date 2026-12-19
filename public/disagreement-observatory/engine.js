export const scenarios = [
  {
    "id": "museum",
    "title": "The midnight museum",
    "claim": "All museum visitors must leave by 9 p.m. because every late visit disturbs the neighbors.",
    "facts": [
      "A quiet-room pilot logged 18 visitors and zero recorded complaints; this does not establish zero disturbance.",
      "The courtyard shares a wall with a residential building."
    ],
    "mem": [
      [
        "Closing night",
        "What happened that made the nine o'clock rule so important?",
        "A late courtyard event woke a neighbor who had an early shift.",
        "Rest and safety",
        "Keep nighttime noise low",
        [
          "what happened",
          "why.*rule",
          "why.*nine",
          "why.*9",
          "why.*close",
          "experience"
        ],
        []
      ],
      [
        "Outside the gates",
        "Who did the closing rule leave outside?",
        "A visitor coming off a late shift reached the gates just as they shut.",
        "Access and belonging",
        "Offer a late reading space",
        [
          "who.*outside",
          "who.*left",
          "late shift",
          "visitor.*gate"
        ],
        [
          0
        ]
      ],
      [
        "A promise",
        "What promise did you make to the neighbor?",
        "I promised the neighbor that future openings would protect their sleep.",
        "Reliability",
        "Keep the courtyard closed",
        [
          "promise",
          "neighbor",
          "sleep",
          "commitment"
        ],
        [
          0
        ]
      ],
      [
        "Quiet-room pilot",
        "Did you ever see a quiet late visit work?",
        "A quiet reading-room pilot recorded 18 visitors and no complaints. Noise was not independently measured.",
        "Evidence and access",
        "Test an indoor-only opening",
        [
          "pilot",
          "quiet.*visit",
          "quiet.*room",
          "reading room",
          "18 visitors"
        ],
        [
          1
        ]
      ],
      [
        "A better measure",
        "How could you verify whether neighbors were disturbed?",
        "A staff member suggested a sound meter and voluntary feedback before making a permanent change.",
        "Accountability",
        "Measure noise and review complaints",
        [
          "measure",
          "verify",
          "sound meter",
          "feedback",
          "how.*disturb"
        ],
        [
          2
        ]
      ],
      [
        "A shared plan",
        "What plan could protect sleep and allow access?",
        "The staff sketched a limited indoor opening with a review date, an opt-out, and a noise limit.",
        "Mutual respect",
        "Try a reversible pilot",
        [
          "shared plan",
          "both",
          "protect.*access",
          "compromise",
          "pilot.*review"
        ],
        [
          3,
          4
        ]
      ]
    ]
  },
  {
    "id": "garden",
    "title": "Garden or parking?",
    "claim": "The vacant lot must become parking because everyone who visits the district needs a parking space.",
    "facts": [
      "A fictional count found unused spaces after 6 p.m.",
      "Some mobility-impaired visitors need nearby accessible parking."
    ],
    "mem": [
      [
        "The crowded block",
        "What happened that made parking so important?",
        "A visitor using a walker had to travel several blocks from a distant parking space.",
        "Access",
        "Keep nearby accessible spaces",
        [
          "what happened",
          "why.*parking",
          "experience"
        ],
        []
      ],
      [
        "The heat wave",
        "Who else was affected by the vacant lot?",
        "During a heat wave, residents had nowhere shaded to sit.",
        "Comfort and health",
        "Create shaded public space",
        [
          "who else",
          "heat",
          "shade",
          "resident"
        ],
        [
          0
        ]
      ],
      [
        "A delivery promise",
        "What promise did you make to nearby shops?",
        "Shop owners asked me not to block accessible loading and drop-off points.",
        "Reliability",
        "Preserve loading access",
        [
          "promise",
          "shop",
          "loading",
          "delivery"
        ],
        [
          0
        ]
      ],
      [
        "The evening count",
        "Did anyone measure how many spaces were unused?",
        "A volunteer counted unused parking spaces after 6 p.m., but did not study peak daytime demand.",
        "Evidence",
        "Measure demand by time",
        [
          "measure",
          "unused",
          "count",
          "evening"
        ],
        [
          1
        ]
      ],
      [
        "Accessible design",
        "How could a garden preserve accessible drop-off?",
        "A landscape designer proposed accessible bays and a short, level entrance route.",
        "Dignity and inclusion",
        "Keep accessible bays and paths",
        [
          "accessible.*drop",
          "design",
          "path",
          "bay"
        ],
        [
          2
        ]
      ],
      [
        "A shared lot",
        "What plan could meet access and shade needs?",
        "A reversible design reserved accessible bays and loading while testing a pocket garden.",
        "Mutual respect",
        "Pilot the mixed-use lot",
        [
          "shared",
          "both",
          "compromise",
          "plan",
          "mixed"
        ],
        [
          3,
          4
        ]
      ]
    ]
  },
  {
    "id": "starship",
    "title": "The patient starship",
    "claim": "We must use the proven engine because experimental propulsion always endangers the crew.",
    "facts": [
      "An unmanned fictional prototype completed two test runs.",
      "The existing engine has a documented maintenance history."
    ],
    "mem": [
      [
        "A failed test",
        "What happened that made experimental engines frightening?",
        "A prototype lost power during an unmanned test. No crew were aboard.",
        "Safety",
        "Require independent tests",
        [
          "what happened",
          "why.*engine",
          "why.*propulsion",
          "fright",
          "experience"
        ],
        []
      ],
      [
        "A delayed mission",
        "Who was affected by the slow engine?",
        "A distant station waited longer for a shipment of replacement parts.",
        "Service and timeliness",
        "Reduce delivery delays",
        [
          "who.*affected",
          "delay",
          "station",
          "shipment"
        ],
        [
          0
        ]
      ],
      [
        "Crew assurance",
        "What promise did you make to the crew?",
        "I promised that nobody would be asked to fly an unvalidated engine.",
        "Trust and consent",
        "Require crew approval",
        [
          "promise",
          "crew",
          "approval"
        ],
        [
          0
        ]
      ],
      [
        "Unmanned progress",
        "Did the prototype ever succeed?",
        "The next two unmanned runs finished as planned, although longer endurance was still unknown.",
        "Learning",
        "Run longer unmanned trials",
        [
          "prototype.*succeed",
          "test",
          "unmanned",
          "progress"
        ],
        [
          1
        ]
      ],
      [
        "Abort conditions",
        "How would you verify an acceptable safety threshold?",
        "The engineer proposed independent review, explicit abort conditions, and backup propulsion.",
        "Control and safety",
        "Design a fail-safe trial",
        [
          "verify",
          "threshold",
          "abort",
          "backup",
          "review"
        ],
        [
          2
        ]
      ],
      [
        "A staged mission",
        "What plan could improve speed without risking the crew?",
        "The team proposed a staged unmanned trial followed by a separate voluntary crew decision.",
        "Mutual respect",
        "Stage tests before any crew flight",
        [
          "plan",
          "both",
          "shared",
          "compromise",
          "staged"
        ],
        [
          3,
          4
        ]
      ]
    ]
  }
];
export const labels = ["Name-calling","Ad hominem","Responding to tone","Contradiction","Counterargument","Refutation","Refuting the central point"];
export function eligible(s,found,i){return !found.includes(i)&&s.mem[i][6].every(p=>found.includes(p));}

export function reveal(s,found,utterance){
 const q=utterance.toLowerCase().trim();
 if(!/\?|^(what|why|how|who|when|where|did|do|does|was|were|can|could|would|is|are|tell me|help me understand)\b/i.test(q))return -1;
 const possible=s.mem.map((m,i)=>({m,i})).filter(({i})=>eligible(s,found,i));
 const exact=possible.find(({m})=>m[1].toLowerCase()===q);
 if(exact)return exact.i;
 const matches=possible.map(({m,i})=>({i,score:m[5].filter(p=>new RegExp(p,"i").test(q)).length})).filter(x=>x.score).sort((a,b)=>b.score-a.score);
 return matches.length?matches[0].i:-1;
}

export function classify(t){
 const q=t.trim(),v=q.toLowerCase(),reason=/\b(because|since|given that|evidence|according to|therefore|for example|recorded|measured)\b/.test(v);
 const question=/\?$|^(what|why|how|who|when|where|did|do|does|can|could|would|is|are|tell me)\b/i.test(q);
 if(question)return {rank:-1,move:"Query",reason,explain:"A question is not itself disagreement."};
 if(/^(i agree|you(?:'re| are) right|fair point|i concede)\b/i.test(q))return {rank:-1,move:"Concession",reason,explain:"Acknowledging a point can advance a conversation."};
 if(/^(so (your|you)|it sounds like|i hear|you seem to be saying|your concern is)\b/i.test(q))return {rank:-1,move:"Reflection",reason,explain:"Check whether the summary is accurate."};
 if(/^(let's|let us|i propose|we could|i suggest|what if)\b/i.test(q))return {rank:-1,move:"Proposal",reason,explain:"Offering a concrete next step."};
 const opposed=/\b(disagree|wrong|not true|false|contradict|does not|doesn't|cannot|can't|but|however|instead|no evidence|not necessarily|should not|shouldn't|not all|not every)\b/i.test(v)||/^no[,!. ]/i.test(v);
 const clean=v.replace(/"[^"]*"|“[^”]*”/g,"");
 if(/^\s*(you('re| are) (an? )?(idiot|moron|stupid|fool)|idiot[.!]?)\s*[.!]?\s*$/i.test(clean))return {rank:0,move:"Attack",reason,explain:"An insult is not evidence."};
 if(/\b(you (know nothing|are unqualified|can't be trusted)|your credentials)\b/.test(clean)&&!reason)return {rank:1,move:"Attack",reason,explain:"Addresses the speaker rather than the claim."};
 if(/\b(your tone|too rude|too arrogant|your attitude)\b/.test(clean)&&!reason)return {rank:2,move:"Tone",reason,explain:"Addresses delivery rather than the claim."};
 if(opposed&&reason&&/\b(central claim|main claim|necessary assumption|all visitors|every late visit|everyone.*parking|always endangers)\b/.test(v))return {rank:6,move:"Rebuttal",reason,explain:"Possibly challenges the central claim; inspect the reasoning."};
 if(opposed&&reason&&/\b(specific|claim that|assertion|quote|counterexample|not every|not all)\b/.test(v))return {rank:5,move:"Rebuttal",reason,explain:"Possibly challenges a specific assertion."};
 if(opposed&&reason)return {rank:4,move:"Counterargument",reason,explain:"Opposition accompanied by a possible reason."};
 if(opposed)return {rank:3,move:"Contradiction",reason,explain:"Opposition without an obvious supporting reason."};
 return {rank:-1,move:"Statement",reason,explain:"No disagreement identified by these rules."};
}

export function selfReports(text){
 const result={needs:[],wants:[],memories:[]};
 for(const m of text.matchAll(/\bI (need|want|remember)\s+([^.!?\n]+)(?:[.!?]|$)/gi)){const key={need:"needs",want:"wants",remember:"memories"}[m[1].toLowerCase()];result[key].push(m[2].trim());}
 return result;
}
