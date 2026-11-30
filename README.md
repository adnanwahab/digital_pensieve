
# Pensieve can show what lead up to a discovery so its more replicable to do great work!
# pensieve is funny
we have 4 properties - digital-pensieve(3.js+neuralink+d3), heliosHTML(landing_pages_mini_game), civic-synthesis,happybearlandia?
# cool thanks
dream is a visualization of what could be
we're always dreaming - everyone in a shared simulation made from sensory input and thoughts
past is sealed


# Petal Wind 
# Documenting Pensieve 

Each painting is an idea a society runs on. Vote to change how it works.

# great unlock
# Could get systemic-updates in a day instead of decades



-----------

A three.js meadow. You ride the wind as a petal, wake sleeping buds, and turn grey hills green. The page is plain static HTML, CSS and an ES module, served by a small Bun server and deployed on Fly.io.

## Layout

```
public/
  index.html             page shell and HUD
  style.css              HUD styling
  main.js                the scene (ES module)
  favicon.svg
  vendor/three.module.js three.js r128, pinned and served locally
server.ts                Bun.serve static server: gzip, cache headers, /healthz
edits.ts                 comments that fork a painting (see "Edits" below)
test/                    end-to-end tests with stand-in Claude, OpenAI and GitHub APIs
Dockerfile               oven/bun:1.2-alpine image
fly.toml                 Fly app config (port 8080, scales to zero)
```

## Run locally

```sh
bun run dev        # http://localhost:8080, restarts when server.ts changes
```

Edits to files in `public/` show up on the next browser reload.

## Deploy to Fly.io

```sh
fly auth login
fly launch --no-deploy --copy-config --name <your-app-name>   # or edit `app` in fly.toml
fly deploy
fly open
```

- `fly.toml` sets the region to `dfw` (Dallas). Change `primary_region` to move it.
- Machines stop when nobody is visiting and start again on the next request, so idle cost is close to zero. The first visit after an idle period takes a second or two.
- To add a custom domain, run `fly certs add petalwind.example.com` and point a CNAME at `<app>.fly.dev`.

## Server behavior

| Path | Response |
|---|---|
| `/healthz` | `ok`. Fly's health check uses it. |
| `/vendor/*` | Cached for one year as immutable, since three.js is pinned. |
| `*.js`, `*.css`, `*.svg` | Cached for one hour. Gzipped when the browser asks for it. |
| `index.html` | `no-cache`, so a deploy shows up right away. |
| Unknown paths with no extension | Fall back to `index.html`. |
| Unknown files | 404. |

## Controls

Press and hold, or hold space or the up arrow, to fly. Steer with the pointer or the arrow keys.

## The Digital Pensieve and the memory rooms

The hall at `/` has a **Visit the Digital Pensieve** button. It opens a 3D journal calendar: one sheet per month, and a glowing thread rising from each day for every memory on it. It's built with CSS 3D, not WebGL, so it opens in any browser, including when the hall itself can't start. `/#pensieve=our` (or `your`, `my`, `everyone`) opens it directly.

The other way in is on foot. Turn around at the entrance: a doorway leads up a staircase to a gallery of doors, each signed "View … memories in a pensieve". Every room has a pensieve. Click it, or press E beside it, to open that room's calendar.

| Room | Where its memories come from |
|---|---|
| Our memories | `memories` in `public/memories/rooms.json`, plus any file in `public/visualizations/pours/YYYY-MM-DD/`, on that date |
| Your memories | The visitor's own browser (`localStorage`, the same store as the Pensieve Journal). Nobody else sees them. |
| My memories | `memories` in `public/memories/rooms.json` |
| Everyone's memories | Comments left on paintings (`/api/ballot`). These reset whenever the server restarts. |

Add, rename or reorder rooms in `public/memories/rooms.json`; `slot` sets the order of the doors from left to right. The calendar is `public/mueseum-mode/pensieve-calendar.js` and `.css`; the stairs and rooms are built in `public/mueseum-mode/index.html`.

## Edits: comments that fork a painting

Each painting is an idea a society runs on, and a comment can now propose a new version of it. Start a comment with `/edit` or `/add` (or tick **✦ Fork this painting with my comment** in the Open Ballot), and the server:

1. screens the request with OpenAI's moderation model,
2. paints it:
   - **live paintings** (HTML/SVG): Claude writes find/replace edits to the painting's source. If Claude is unavailable, an OpenAI model does the same job.
   - **still paintings** (PNG/JPEG/WebP): Claude looks at the image and writes the art direction, then OpenAI's image model repaints it.
3. commits the result to its own branch, `edits/<id>`, together with `edits/<id>.json`, a record of the comment that led to it,
4. links the comment to the fork's preview, which is live as soon as the commit lands.

Press **/edits** in the hall (or open `/edits`) to browse every fork. Picking one walks you to the painting and swaps that frame's iframe to the fork's file in place. **Original / Fork** flips between the two, `[` and `]` step through every fork in the hall, and **Choose** marks the fork you'd keep. A comment posted while a fork hangs branches from that fork, so each painting grows a possibility tree: original → forks → forks of forks. Paintings with forks get a **✦ n forks** badge under the frame.

| Path | What it is |
|---|---|
| `/edits` | The hall with the edits navigator open |
| `/edits/<id>` | The hall, walked to the painting with that fork hung in place. This is the link to share. |
| `/edits/<id>/compare` | The fork next to what it branched from, plus every branch of that painting. Works without WebGL. |
| `/edits/<id>/file` | The forked painting itself, read from its branch |
| `/api/edits`, `/api/edits/<id>`, `/api/edits/config` | JSON for the above. `POST /api/edits/<id>/vote` records a Choose. |

### Turning it on

```sh
fly secrets set GITHUB_TOKEN=github_pat_… ANTHROPIC_API_KEY=sk-ant-… OPENAI_API_KEY=sk-…
```

- `GITHUB_TOKEN` needs Contents read and write on this repo, plus Pull requests read and write if you set `EDITS_OPEN_PR=true`.
- Edits need the GitHub token and at least one painter key. Still paintings also need `OPENAI_API_KEY`.
- To keep edits off the main repo, set `GITHUB_FORK_OWNER` to a user or org. The server creates a real GitHub fork there on first use and puts the branches in it. You can't fork a repo into the account that owns it, which is why the default is branches here.
- Edit branches never touch `main`. To adopt a fork, open its **Diff** link and turn it into a pull request, or set `EDITS_OPEN_PR=true` to get a draft PR for every edit.
- The other settings are in `.env.example`: models, image quality, and rate limits (4 per visitor and 30 in total per hour by default).

### Safety

- Previews are served with a `Content-Security-Policy: sandbox` header, so a fork runs in an opaque origin. It can't read the hall's storage (the "Your memories" journal lives there), can't submit forms, and can only `fetch` hosts the painting already used. Sandboxed forks get an in-memory `localStorage` so they don't crash, and they pass movement keys back to the hall so WASD still works.
- A painter's edits are rejected if they load anything from a new host. Claude gets the error back and tries again.
- Comments are untrusted input: moderation screens them first, and both painters are told to decline anything that isn't a change to the painting.
- A merged fork runs **unsandboxed** on the main hall like every other painting, so read the diff before you merge.

### Notes

- Forks are read back from GitHub with one GraphQL query, so they survive restarts. Comments and Choose votes are still in memory, like the rest of the ballot.
- A fork takes from a few seconds up to a couple of minutes to paint. The status shown on the comment follows it through every step. On Fly, status checks are replayed to the machine that is doing the painting.
- Machines stop when idle (`auto_stop_machines`). If nobody keeps the page open while a fork is painting, the job can be cut off; post the comment again.

### Try it locally without keys

```sh
bun run dev:edits   # http://localhost:8080 with stand-in Claude, OpenAI and GitHub
bun test            # end-to-end tests against the same stand-ins
```
