# Emberdeep

A browser exploration game inspired by Noita’s reactive caves. Recover three runes and reach the deep portal, using spells to alter the world along the way.

The canonical standalone source is `dist/`. From the repository root, run:

```sh
node scripts/sync-emberdeep.mjs
bun run dev
```

Open `/emberdeep/`, or its museum entry at `/visualizations/emberdeep.html`.

## Controls

- **A/D or left/right:** move. **W, up or Space:** levitate; charge refills on the ground. **S/down:** dive in liquid.
- **Mouse:** aim; hold the left button to cast. **1–5 or mouse wheel:** choose Ember, Tide, Frost, Spark or Burrow.
- **E:** interact with runes and the portal. **M:** map. **H:** field guide. **P/Escape:** pause.
- **R from pause:** restart. Touch devices have movement controls and tap-to-cast support. Sound starts muted.

The cellular automata simulation stores materials on a grid. Powder falls, liquids flow, fire burns fuel, water extinguishes fire, steam rises, frost freezes water, lightning travels through connected conductive cells, and burrowing spells excavate terrain. Rules run at 30 updates per second; rendering is separate. This is a deliberately simplified game model, not an accurate fluid or thermodynamics solver.

The simulation module is independent of the canvas and DOM. Run its checks with:

```sh
node --test test/emberdeep.test.mjs
```
