/* Warsong Voice Commander — ten classes, ten tactically distinct spells each. */
(function (root) {
  'use strict';
  const WG = root.WG = root.WG || {};
  const definitions = [
    {
      id: 'warrior', name: 'Warrior', hero: 'Brann', role: 'tank', color: '#d6a16c', glyph: '⚔',
      hp: 330, speed: 7.6, range: 3.8, attack: 19,
      spells: [
        ['mortal-strike', 'Mortal Strike', 'A heavy weapon strike against one nearby enemy.', 'damage', 'enemy', 4, 10, 4.8, 0, 42, 0],
        ['charge', 'Charge', 'Rush to an enemy and briefly stun them. Ideal for intercepting a carrier.', 'charge', 'enemy', 13, 14, 20, 0, 25, 1, {kind:'stun', power:0, duration:1.2}],
        ['whirlwind', 'Whirlwind', 'Strike every enemy around the warrior.', 'aoe', 'self', 11, 22, 0, 7, 37, 0],
        ['shield-wall', 'Shield Wall', 'Absorb incoming damage with a powerful personal barrier.', 'shield', 'self', 28, 24, 0, 0, 135, 7],
        ['battle-shout', 'Battle Shout', 'Rally nearby allies with protective resolve.', 'shield', 'self', 24, 20, 0, 11, 42, 6],
        ['hamstring', 'Hamstring', 'Slow an enemy to prevent an escape.', 'slow', 'enemy', 9, 10, 5, 0, 0.55, 5],
        ['intimidating-shout', 'Intimidating Shout', 'Stun enemies around you for a short opening.', 'stun', 'self', 25, 23, 0, 7, 0, 2.2],
        ['heroic-leap', 'Heroic Leap', 'Leap toward the chosen ground position.', 'teleport', 'point', 19, 18, 22, 5, 28, 0],
        ['execute', 'Execute', 'Deliver an exceptionally hard close-range strike.', 'damage', 'enemy', 19, 28, 5, 0, 88, 0],
        ['rallying-cry', 'Rallying Cry', 'Restore health to yourself and surrounding allies.', 'heal', 'self', 36, 34, 0, 12, 68, 0]
      ]
    },
    {
      id: 'paladin', name: 'Paladin', hero: 'Sol', role: 'tank', color: '#f0b5d6', glyph: '✦',
      hp: 340, speed: 7.1, range: 3.8, attack: 17,
      spells: [
        ['crusader-strike', 'Crusader Strike', 'A reliable melee blow empowered by light.', 'damage', 'enemy', 4, 9, 5, 0, 38, 0],
        ['holy-light', 'Holy Light', 'Restore a large amount of health to an ally.', 'heal', 'ally', 7, 23, 21, 0, 85, 0],
        ['hammer-of-justice', 'Hammer of Justice', 'Stun one enemy, stopping movement and attacks.', 'stun', 'enemy', 22, 18, 12, 0, 0, 2.8],
        ['consecration', 'Consecration', 'A radiant blast damages nearby enemies.', 'aoe', 'self', 14, 24, 0, 9, 42, 0],
        ['divine-shield', 'Divine Shield', 'Gain a very strong protective shield for six seconds.', 'shield', 'self', 42, 35, 0, 0, 190, 6],
        ['blessing-of-freedom', 'Blessing of Freedom', 'Remove harmful effects from an ally and grant a burst of speed.', 'cleanse', 'ally', 18, 15, 22, 0, 0, 0, {kind:'speed',power:0.55,duration:5}],
        ['judgment', 'Judgment', 'A ranged burst of holy damage.', 'damage', 'enemy', 7, 14, 20, 0, 43, 0],
        ['lay-on-hands', 'Lay on Hands', 'A major emergency heal for one ally.', 'heal', 'ally', 55, 50, 23, 0, 230, 0],
        ['avengers-shield', 'Avenger\'s Shield', 'A flying shield deals damage and slows the target.', 'damage', 'enemy', 14, 22, 20, 0, 48, 0, {kind:'slow',power:0.4,duration:4}],
        ['beacon-of-light', 'Beacon of Light', 'Sustain an ally with healing over eight seconds.', 'hot', 'ally', 24, 26, 24, 0, 11, 8]
      ]
    },
    {
      id: 'hunter', name: 'Hunter', hero: 'Rowan', role: 'ranged', color: '#b7d980', glyph: '➶',
      hp: 230, speed: 8.5, range: 23, attack: 17,
      spells: [
        ['arcane-shot', 'Arcane Shot', 'An accurate ranged shot that deals instant damage.', 'damage', 'enemy', 4, 10, 27, 0, 38, 0],
        ['aimed-shot', 'Aimed Shot', 'A high-damage shot with exceptional range.', 'damage', 'enemy', 12, 22, 31, 0, 72, 0],
        ['multi-shot', 'Multi Shot', 'A volley strikes enemies clustered around a target.', 'aoe', 'enemy', 13, 23, 27, 7, 34, 0],
        ['concussive-shot', 'Concussive Shot', 'Slow a distant enemy for six seconds.', 'slow', 'enemy', 11, 12, 28, 0, 0.5, 6],
        ['freezing-trap', 'Freezing Trap', 'Root enemies near the chosen point.', 'root', 'point', 24, 19, 22, 6, 0, 3.2],
        ['disengage', 'Disengage', 'Jump to a chosen point to escape melee range.', 'teleport', 'point', 17, 15, 17, 0, 0, 0],
        ['aspect-of-the-cheetah', 'Aspect of the Cheetah', 'Sprint for six seconds; excellent for a flag run.', 'speed', 'self', 26, 19, 0, 0, 0.75, 6],
        ['serpent-sting', 'Serpent Sting', 'Poison an enemy for steady damage over eight seconds.', 'dot', 'enemy', 13, 18, 28, 0, 7, 8],
        ['mend-pet', 'Mend Pet', 'A restorative field heals nearby companions over time.', 'hot', 'self', 22, 22, 0, 10, 8, 7],
        ['call-of-the-wild', 'Call of the Wild', 'Summon a spectral beast to harry your target.', 'summon', 'enemy', 38, 34, 25, 0, 8, 10]
      ]
    },
    {
      id: 'rogue', name: 'Rogue', hero: 'Shade', role: 'melee', color: '#f3df73', glyph: '†',
      hp: 220, speed: 9.4, range: 3.5, attack: 21,
      spells: [
        ['sinister-strike', 'Sinister Strike', 'A quick, efficient melee attack.', 'damage', 'enemy', 3.5, 8, 4.5, 0, 36, 0],
        ['eviscerate', 'Eviscerate', 'A powerful finishing strike.', 'damage', 'enemy', 12, 23, 4.5, 0, 78, 0],
        ['stealth', 'Stealth', 'Become difficult to target for a brief infiltration window.', 'stealth', 'self', 24, 19, 0, 0, 0, 7],
        ['cheap-shot', 'Cheap Shot', 'Stun a nearby enemy before they can react.', 'stun', 'enemy', 18, 19, 5, 0, 0, 2.5],
        ['sprint', 'Sprint', 'Move much faster for six seconds.', 'speed', 'self', 24, 17, 0, 0, 0.85, 6],
        ['shadowstep', 'Shadowstep', 'Close the distance to an enemy instantly.', 'charge', 'enemy', 18, 19, 23, 0, 24, 0],
        ['crippling-poison', 'Crippling Poison', 'A severe slow keeps a nearby enemy in reach.', 'slow', 'enemy', 12, 12, 6, 0, 0.6, 5],
        ['fan-of-knives', 'Fan of Knives', 'Throw blades at every nearby enemy.', 'aoe', 'self', 12, 22, 0, 8, 35, 0],
        ['cloak-of-shadows', 'Cloak of Shadows', 'Remove harmful effects and gain a temporary shield.', 'cleanse', 'self', 30, 23, 0, 0, 0, 0, {kind:'shield',power:85,duration:5}],
        ['rupture', 'Rupture', 'Make an enemy bleed over eight seconds.', 'dot', 'enemy', 16, 20, 5, 0, 9, 8]
      ]
    },
    {
      id: 'priest', name: 'Priest', hero: 'Lyra', role: 'healer', color: '#e6e9f1', glyph: '✧',
      hp: 205, speed: 7.5, range: 20, attack: 12,
      spells: [
        ['flash-heal', 'Flash Heal', 'A fast single-target heal for an injured ally.', 'heal', 'ally', 4.5, 18, 26, 0, 68, 0],
        ['power-word-shield', 'Power Word Shield', 'Absorb damage on a chosen ally.', 'shield', 'ally', 12, 20, 26, 0, 92, 7],
        ['renew', 'Renew', 'Restore an ally\'s health steadily over nine seconds.', 'hot', 'ally', 13, 20, 27, 0, 9, 9],
        ['smite', 'Smite', 'Strike an enemy with focused holy energy.', 'damage', 'enemy', 4.5, 10, 25, 0, 34, 0],
        ['psychic-scream', 'Psychic Scream', 'Briefly disable enemies surrounding the priest.', 'stun', 'self', 26, 23, 0, 8, 0, 2.1],
        ['prayer-of-healing', 'Prayer of Healing', 'Heal allies clustered around your chosen teammate.', 'heal', 'ally', 20, 35, 24, 12, 68, 0],
        ['purify', 'Purify', 'Remove damaging and controlling effects from an ally.', 'cleanse', 'ally', 10, 12, 27, 0, 0, 0],
        ['holy-nova', 'Holy Nova', 'Release a damaging burst around the priest.', 'aoe', 'self', 12, 22, 0, 10, 39, 0],
        ['resurrection', 'Resurrection', 'Bring a fallen nearby ally back into the fight.', 'revive', 'ally', 48, 45, 24, 0, 0.6, 0],
        ['guardian-spirit', 'Guardian Spirit', 'Protect an ally with a large shield and restorative magic.', 'shield', 'ally', 42, 40, 26, 0, 155, 8, {kind:'hot',power:9,duration:8}]
      ]
    },
    {
      id: 'shaman', name: 'Shaman', hero: 'Storm', role: 'healer', color: '#6bafff', glyph: 'ϟ',
      hp: 230, speed: 7.8, range: 21, attack: 14,
      spells: [
        ['lightning-bolt', 'Lightning Bolt', 'A direct bolt of ranged lightning damage.', 'damage', 'enemy', 4.5, 11, 26, 0, 39, 0],
        ['chain-lightning', 'Chain Lightning', 'Lightning strikes a cluster around an enemy.', 'aoe', 'enemy', 12, 24, 25, 8, 37, 0],
        ['healing-wave', 'Healing Wave', 'Restore significant health to a teammate.', 'heal', 'ally', 6, 22, 25, 0, 78, 0],
        ['chain-heal', 'Chain Heal', 'Heal a group of allies around the chosen teammate.', 'heal', 'ally', 19, 32, 24, 11, 60, 0],
        ['earth-shield', 'Earth Shield', 'Surround a teammate with a protective earthen barrier.', 'shield', 'ally', 17, 22, 24, 0, 105, 8],
        ['frost-shock', 'Frost Shock', 'A cold shock damages and slows an enemy.', 'damage', 'enemy', 9, 14, 23, 0, 25, 0, {kind:'slow',power:0.5,duration:5}],
        ['thunderstorm', 'Thunderstorm', 'A close lightning blast briefly stuns nearby enemies.', 'aoe', 'self', 22, 27, 0, 9, 33, 0, {kind:'stun',power:0,duration:1.3}],
        ['ghost-wolf', 'Ghost Wolf', 'Gain a sustained burst of movement speed.', 'speed', 'self', 22, 15, 0, 0, 0.65, 7],
        ['healing-stream', 'Healing Stream', 'Heal allies near the shaman over eight seconds.', 'hot', 'self', 27, 30, 0, 12, 8, 8],
        ['bloodlust', 'Bloodlust', 'Give nearby allies a shared burst of movement speed.', 'speed', 'self', 44, 38, 0, 17, 0.55, 8]
      ]
    },
    {
      id: 'mage', name: 'Mage', hero: 'Ember', role: 'ranged', color: '#7eddf2', glyph: '✷',
      hp: 195, speed: 7.7, range: 22, attack: 16,
      spells: [
        ['fireball', 'Fireball', 'Hurl a powerful ball of fire at one enemy.', 'damage', 'enemy', 5, 13, 27, 0, 47, 0],
        ['frostbolt', 'Frostbolt', 'Deal frost damage and slow a distant target.', 'damage', 'enemy', 7, 15, 26, 0, 31, 0, {kind:'slow',power:0.4,duration:4}],
        ['arcane-missiles', 'Arcane Missiles', 'Arcane missiles deliver sustained magic damage.', 'dot', 'enemy', 10, 19, 27, 0, 14, 4],
        ['frost-nova', 'Frost Nova', 'Root enemies around the mage in place.', 'root', 'self', 21, 21, 0, 9, 0, 3.5],
        ['blink', 'Blink', 'Teleport to a chosen point within range.', 'teleport', 'point', 16, 16, 24, 0, 0, 0],
        ['blizzard', 'Blizzard', 'A wide frozen blast damages and slows enemies in the chosen area.', 'aoe', 'point', 20, 32, 29, 11, 52, 0, {kind:'slow',power:0.45,duration:4}],
        ['polymorph', 'Polymorph', 'Disable one enemy for three seconds.', 'stun', 'enemy', 25, 23, 25, 0, 0, 3],
        ['ice-barrier', 'Ice Barrier', 'A shell of ice absorbs incoming damage.', 'shield', 'self', 24, 24, 0, 0, 115, 8],
        ['flamestrike', 'Flamestrike', 'An explosive fire strike hits a group and leaves burning damage.', 'aoe', 'point', 23, 35, 28, 9, 55, 0, {kind:'dot',power:5,duration:5}],
        ['arcane-explosion', 'Arcane Explosion', 'Release a fast blast against all nearby enemies.', 'aoe', 'self', 10, 21, 0, 8, 38, 0]
      ]
    },
    {
      id: 'warlock', name: 'Warlock', hero: 'Vex', role: 'ranged', color: '#b79af1', glyph: '◈',
      hp: 225, speed: 7.5, range: 22, attack: 15,
      spells: [
        ['shadow-bolt', 'Shadow Bolt', 'Strike one enemy with dark magic.', 'damage', 'enemy', 5, 12, 27, 0, 43, 0],
        ['corruption', 'Corruption', 'Afflict a target with eight seconds of damage.', 'dot', 'enemy', 12, 18, 28, 0, 8, 8],
        ['immolate', 'Immolate', 'Burn an enemy for steady damage over six seconds.', 'dot', 'enemy', 11, 19, 27, 0, 11, 6],
        ['fear', 'Fear', 'Disable an enemy for a short control window.', 'stun', 'enemy', 23, 22, 25, 0, 0, 2.7],
        ['drain-life', 'Drain Life', 'Damage an enemy and steal health back for yourself.', 'drain', 'enemy', 14, 22, 23, 0, 54, 0],
        ['rain-of-fire', 'Rain of Fire', 'A broad firestorm damages an enemy group.', 'aoe', 'point', 22, 34, 29, 11, 57, 0],
        ['summon-imp', 'Summon Imp', 'A summoned imp bombards your chosen target.', 'summon', 'enemy', 32, 29, 26, 0, 7, 11],
        ['death-coil', 'Death Coil', 'Steal health and briefly stun the enemy.', 'drain', 'enemy', 25, 26, 24, 0, 42, 0, {kind:'stun',power:0,duration:1.4}],
        ['dark-pact', 'Dark Pact', 'Conjure a strong temporary personal barrier.', 'shield', 'self', 29, 27, 0, 0, 125, 8],
        ['curse-of-exhaustion', 'Curse of Exhaustion', 'Slow a distant enemy for seven seconds.', 'slow', 'enemy', 16, 17, 28, 0, 0.5, 7]
      ]
    },
    {
      id: 'druid', name: 'Druid', hero: 'Moss', role: 'healer', color: '#ffae68', glyph: '❋',
      hp: 240, speed: 8.4, range: 20, attack: 13,
      spells: [
        ['wrath', 'Wrath', 'Strike an enemy with concentrated nature magic.', 'damage', 'enemy', 4.5, 10, 25, 0, 35, 0],
        ['rejuvenation', 'Rejuvenation', 'Restore health to an ally over ten seconds.', 'hot', 'ally', 13, 20, 27, 0, 10, 10],
        ['regrowth', 'Regrowth', 'Heal an ally immediately, then continue healing them.', 'heal', 'ally', 8, 24, 26, 0, 52, 0, {kind:'hot',power:6,duration:6}],
        ['entangling-roots', 'Entangling Roots', 'Root an enemy in place for several seconds.', 'root', 'enemy', 18, 18, 25, 0, 0, 3.6],
        ['moonfire', 'Moonfire', 'Moonlight burns a distant target over seven seconds.', 'dot', 'enemy', 10, 17, 27, 0, 8, 7],
        ['travel-form', 'Travel Form', 'Move quickly for eight seconds to run or escort a flag.', 'speed', 'self', 24, 18, 0, 0, 0.7, 8],
        ['barkskin', 'Barkskin', 'A layer of living bark absorbs incoming damage.', 'shield', 'self', 26, 21, 0, 0, 108, 8],
        ['wild-growth', 'Wild Growth', 'Heal a cluster of allies over seven seconds.', 'hot', 'ally', 24, 32, 25, 12, 9, 7],
        ['tranquility', 'Tranquility', 'A large burst of restorative energy heals nearby allies.', 'heal', 'self', 44, 45, 0, 17, 115, 0],
        ['rebirth', 'Rebirth', 'Revive a fallen teammate with restored health.', 'revive', 'ally', 52, 46, 25, 0, 0.65, 0]
      ]
    },
    {
      id: 'deathknight', name: 'Death Knight', hero: 'Frost', role: 'tank', color: '#e87389', glyph: '⌖',
      hp: 325, speed: 7.0, range: 3.9, attack: 20,
      spells: [
        ['obliterate', 'Obliterate', 'A crushing melee strike with high damage.', 'damage', 'enemy', 5, 12, 5, 0, 47, 0],
        ['death-grip', 'Death Grip', 'Pull an enemy into close combat and force their attention.', 'taunt', 'enemy', 20, 20, 25, 0, 0, 3],
        ['death-strike', 'Death Strike', 'A melee attack that steals health from the target.', 'drain', 'enemy', 11, 22, 5, 0, 57, 0],
        ['chains-of-ice', 'Chains of Ice', 'Bind an enemy with an intense movement slow.', 'slow', 'enemy', 13, 15, 24, 0, 0.6, 6],
        ['howling-blast', 'Howling Blast', 'A ranged frost blast hits a group and slows them.', 'aoe', 'enemy', 17, 26, 24, 8, 40, 0, {kind:'slow',power:0.35,duration:4}],
        ['anti-magic-shell', 'Anti Magic Shell', 'Protect yourself with a substantial temporary shield.', 'shield', 'self', 30, 27, 0, 0, 135, 7],
        ['death-and-decay', 'Death and Decay', 'Unleash a broad area of damaging dark energy.', 'aoe', 'point', 22, 33, 23, 11, 54, 0],
        ['icebound-fortitude', 'Icebound Fortitude', 'Cleanse harmful effects and reinforce your defenses.', 'cleanse', 'self', 34, 27, 0, 0, 0, 0, {kind:'shield',power:120,duration:6}],
        ['blood-boil', 'Blood Boil', 'Infect nearby enemies with ongoing damage.', 'dot', 'self', 18, 26, 0, 9, 7, 7],
        ['raise-dead', 'Raise Dead', 'Summon a ghoul to relentlessly attack a target.', 'summon', 'enemy', 38, 34, 22, 0, 9, 10]
      ]
    }
  ];

  WG.CLASSES = definitions.map(function (definition) {
    return Object.assign({}, definition, {
      spells: definition.spells.map(function (s) {
        return {
          id: s[0], name: s[1], description: s[2], kind: s[3], target: s[4],
          cooldown: s[5], cost: s[6], range: s[7], radius: s[8], power: s[9],
          duration: s[10], color: definition.color, secondary: s[11] || null,
          aliases: [s[1].toLowerCase(), s[0].replace(/-/g, ' ')]
        };
      })
    });
  });
})(typeof window !== 'undefined' ? window : globalThis);
