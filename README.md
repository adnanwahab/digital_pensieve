# World Conversation data

Data for the World Conversation exhibit in the Digital Pensieve
(https://digital-pensieve.fly.dev/visualizations/world-conversation/).

Each morning a scheduled Claude task researches the day's news, writes one file per day to `days/`,
updates `index.json`, and pushes them here. The museum server reads this branch through
`/api/world-conversation/<file>`, so a new day appears without a deploy. Nothing else lives on this
branch, and pushing here does not trigger the Fly deploy (that only runs on `main`).

- `index.json`: `{"version":1,"days":[{"date","file","made","headline","topics","links"}]}`, sorted by date.
- `days/YYYY-MM-DD.json`: `topics` (atoms: id, label, cluster, heat, region, summary, tags, sources),
  `links` (bonds: a, b, why) and `openings` (Claude's prompts for where a new idea could go).

Coverage ("heat") is Claude's estimate of how widely each story was reported, not a measured count.
Every topic lists its sources.
