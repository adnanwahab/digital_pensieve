# Kanto Voice Particles — asset attribution

This is an unofficial, noncommercial fan prototype. Pokémon, Pokémon names, character designs, and sprites belong to their respective rights holders, including Nintendo, Game Freak, and Creatures. It is not affiliated with or endorsed by those organizations.

## Sprite source

The game bundles the standard front-facing transparent sprite for each National Pokédex number from **001 (Bulbasaur) through 150 (Mewtwo)**. Mew (#151) is outside the requested roster.

Source: the public [PokeAPI/sprites repository](https://github.com/PokeAPI/sprites), using these file paths:

```
sprites/pokemon/1.png
…
sprites/pokemon/150.png
```

Download base: <https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/>

Each source PNG is retained without alteration as an embedded PNG data URI in `public/kanto-voice/data/pokemon.js`. The game samples their opaque pixels to construct its particle display; it does not require a live PokeAPI endpoint.

## Metadata source

Names, type assignments, and evolutionary relationships come from the public [PokeAPI/pokeapi CSV dataset](https://github.com/PokeAPI/pokeapi/tree/master/data/v2/csv):

- `pokemon_species.csv` — species IDs and direct predecessor relationships.
- `pokemon_species_names.csv` — English names (`local_language_id = 9`).
- `pokemon_types.csv` — ordered type assignments for default Pokémon IDs 1–150.
- `types.csv` — type names.

Type assignments use the current PokeAPI classification, including later type additions such as Fairy and Steel. The selection of species remains the original 150. Evolution buttons expose only direct evolution targets that are also in this selection. Eevee therefore exposes Vaporeon, Jolteon, and Flareon.

The display palette and small set of voice-recognition aliases are original UI choices. They are not canonical Pokémon metadata.

## Validation

The original asset import validated exactly 150 unique, contiguous IDs; first and last species names; the three in-range Eevee evolution branches; one or two type labels per species; and 150 readable 96 × 96 PNGs with transparent pixels and at least 100 visible pixels each.

`pokemon-sprite-manifest.json` records byte lengths and SHA-256 hashes of the embedded PNGs. Decode each record's `sprite` data URI to recover its source PNG. `test/pokemon-museum.test.mjs` checks roster completeness and bundled image availability; `scripts/test-pokemon-game-state.mjs` exercises the game using the actual data and command parser.
