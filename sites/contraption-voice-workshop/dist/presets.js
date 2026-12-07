const p=(id,type,x,y,angle=0,extra={})=>({id,type,x,y,angle,...extra});
const link=(id,type,a,b,extra={})=>({id,type,a,b,...extra});

export const DEMOS = {
  domino: {
    version:1,name:'The domino effect',title:'One small push. A wonderfully big finish.',
    subtitle:'A bowling ball, three ramps, a row of dominoes, and a very unnecessary cannon.',
    goal:'Roll the ball, topple the dominoes, and ring the victory bell.',
    parts:[
      p('starter','bowling',-12.3,16.3),
      p('ramp-one','ramp',-10.5,14.4,-.17),
      p('ramp-two','ramp',-6,12.8,-.17),
      p('ramp-three','ramp',-1.5,11.2,-.17),
      p('shelf-one','plank',4.5,8.7),
      p('shelf-two','plank',8.5,8.7),
      p('shelf-three','plank',12.5,8.7),
      ...Array.from({length:11},(_,i)=>p(`domino-${i+1}`,'domino',4.05+i*.72,9.69)),
      p('pressure','switch',12.55,9.12),
      p('cannon','cannon',4,3.3,.2),
      p('finish','bell',13,5.6),
      p('cannon-shelf','plank',4,2.55),
    ],
    links:[link('signal-cannon','belt','pressure','cannon')],
    labels:[
      {id:'starter',text:'A LITTLE GRAVITY',x:-12.2,y:17.7},
      {id:'domino-1',text:'PASS IT ON',x:5.5,y:11.6},
      {id:'cannon',text:'EXCESSIVE SOLUTION',x:2.8,y:1.3},
      {id:'finish',text:'DING!',x:12.8,y:7},
    ]
  },
  balloon: {
    version:1,name:'Air mail',title:'A lighter-than-air delivery.',
    subtitle:'A real rope, a rising balloon, and a little help from an electric fan.',
    goal:'Lift the balloon high enough to ring the bell before the rope pulls it away.',
    parts:[
      p('fan','fan',-7,4.5,Math.PI/2,{powered:true,strength:.12}),
      p('balloon','balloon',-7,6.7,0,{gravityFactor:-.055}),
      p('anchor','hook',-12,5),
      p('finish','bell',-7,13.5),
      p('windmill','windmill',-4,8.5),
      p('demo-motor','motor',5,7.8,0,{powered:true}),
      p('demo-fan','fan',7.6,7.8,0),
      p('demo-wheel','windmill',13,7.8),
      p('lamp','lightbulb',13,11.4),
    ],
    links:[
      link('tether','rope','anchor','balloon',{length:9}),
      link('motor-fan','belt','demo-motor','demo-fan'),
      link('wheel-light','belt','demo-wheel','lamp'),
    ],
    labels:[
      {id:'fan',text:'UP, UP & AWAY',x:-7,y:16},
      {id:'finish',text:'A TETHERED DELIVERY',x:-12,y:3.5},
      {id:'lamp',text:'MOTOR → FAN → WIND → LIGHT',x:8.5,y:5.5},
    ]
  },
  cannon: {
    version:1,name:'The cheese-powered cannon',title:'Powered by a very small appetite.',
    subtitle:'A curious mouse starts a drive wheel, which sets an entirely disproportionate plan in motion.',
    goal:'Let the mouse find the motor, follow the drive belts, and ring the bell.',
    parts:[
      p('mouse','mouse',-12,9.5),
      p('mouse-floor-one','plank',-12,9),
      p('mouse-floor-two','plank',-8,9),
      p('mouse-floor-three','plank',-4,9),
      p('mouse-motor','mouse-motor',-6.5,9.92),
      p('cheese','cheese',-4.8,9.55),
      p('gear','gear',-1.3,12.5),
      p('cannon','cannon',2.5,9.5,.2),
      p('finish','bell',12.5,11.65),
      p('cannon-shelf','plank',2.5,8.75),
      p('monkey','monkey-bike',-1.2,4.1),
      p('crate','crate',-5,3.3),
      p('hook','hook',-5,6.1),
    ],
    links:[
      link('mouse-gear','belt','mouse-motor','gear'),
      link('gear-cannon','belt','gear','cannon'),
      link('crate-tether','rope','hook','crate'),
      link('monkey-wheel','belt','monkey','gear'),
    ],
    labels:[
      {id:'mouse-motor',text:'FOLLOW THE CHEESE',x:-10.4,y:11.2},
      {id:'gear',text:'PASS THE POWER',x:-1.2,y:14.4},
      {id:'cannon',text:'AIM FOR THE BELL',x:6.5,y:7.3},
      {id:'finish',text:'DING!',x:12.5,y:13.4},
    ]
  },
  blank: {
    version:1,name:'Blank canvas',title:'What happens if…?',
    subtitle:'An empty workshop and 57 reasons to try something wonderfully unnecessary.',
    goal:'Place parts, connect a machine, and add a bell or goal basket for a finish.',
    parts:[],links:[],labels:[]
  }
};
