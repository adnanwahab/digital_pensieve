// In-memory stand-ins for the Anthropic, OpenAI and GitHub APIs, so the edits pipeline can be tested
// end to end without network access or keys.
import { randomBytes } from "node:crypto";

export const TOKEN = "test-token";
export const TINY_PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
export const H1 = "<h1>A thousand arrows, one painting</h1>";
export const MOON = '<p id="moon">a small moon</p>';
export const STARS = '<p id="stars">a field of stars</p>';

type Logged = { method: string; path: string; body: any };

const escapeHtml = (text: string) => text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const occurrences = (text: string, needle: string) => text.split(needle).length - 1;

// Any painting other than the test globe gets a visible badge, so the local harness works hall-wide.
function badgePlan(source: string, request: string) {
  const wish = escapeHtml((request.match(/<request>\s*([\s\S]*?)\s*<\/request>/)?.[1] ?? "an edit").replace(/\s+/g, " ").slice(0, 120));
  const summary = `(Stand-in painter) Pinned a note to the painting: “${wish}”.`;
  if (occurrences(source, "</body>") === 1) {
    const badge = `<div style="position:fixed;left:16px;bottom:16px;z-index:2147483647;max-width:70%;padding:10px 14px;border-radius:8px;background:#c9a46a;color:#1b1814;font:600 15px/1.3 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.4)">✦ ${wish}</div>`;
    return { summary, edits: [{ find: "</body>", replace: `${badge}</body>` }], declined_reason: "" };
  }
  if (occurrences(source, "</svg>") === 1) {
    return { summary, edits: [{ find: "</svg>", replace: `<text x="24" y="48" font-size="28" font-family="system-ui,sans-serif" fill="#c9a46a">✦ ${wish}</text></svg>` }], declined_reason: "" };
  }
  return { summary: "", edits: [], declined_reason: "The stand-in painter can only pin a note to this painting." };
}

function planFor(source: string, request: string, retried: boolean) {
  if (!source.includes(H1) && !request.includes("newhost") && !request.includes("decline")) return badgePlan(source, request);
  if (request.includes("decline")) return { summary: "", edits: [], declined_reason: "That isn't something a painting can show." };
  if (request.includes("newhost")) {
    return { summary: "Adds a tracker.", edits: [{ find: H1, replace: `${H1}<script src="https://evil.example.com/t.js"></script>` }], declined_reason: "" };
  }
  if (request.includes("retry") && !retried) {
    return { summary: "Adds a moon.", edits: [{ find: "<h1>this text is not in the painting</h1>", replace: MOON }], declined_reason: "" };
  }
  if (request.includes("stars") && source.includes(MOON)) {
    return { summary: "Stars now surround the moon.", edits: [{ find: MOON, replace: MOON + STARS }], declined_reason: "" };
  }
  return { summary: "A small moon now hangs over the globe.", edits: [{ find: H1, replace: H1 + MOON }], declined_reason: "" };
}

export function startAnthropic({ delayMs = 0 } = {}) {
  const log: Logged[] = [];
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      if (delayMs) await Bun.sleep(delayMs);
      const url = new URL(req.url);
      const body = await req.json().catch(() => null);
      log.push({ method: req.method, path: url.pathname, body });
      if (req.headers.get("x-api-key") !== TOKEN) return Response.json({ error: "bad key" }, { status: 401 });
      if (url.pathname !== "/v1/messages") return new Response("not found", { status: 404 });
      const tool = body?.tools?.[0]?.name;
      const first = body.messages[0].content;
      if (tool === "apply_edits") {
        const source = String(first[1].text).replace(/^<source>\n/, "").replace(/\n<\/source>$/, "");
        const request = String(first[2].text);
        if (request.includes("claude-down")) return Response.json({ error: "overloaded" }, { status: 529 });
        const retried = body.messages.some((m: any) => Array.isArray(m.content) && m.content.some((c: any) => c.type === "tool_result"));
        return Response.json({
          id: "msg_1",
          type: "message",
          role: "assistant",
          stop_reason: "tool_use",
          content: [{ type: "tool_use", id: `toolu_${log.length}`, name: "apply_edits", input: planFor(source, request, retried) }],
        });
      }
      if (tool === "write_image_edit_prompt") {
        const hasImage = first.some((c: any) => c.type === "image" && c.source?.data?.length > 100);
        return Response.json({
          id: "msg_2",
          type: "message",
          role: "assistant",
          stop_reason: "tool_use",
          content: [
            {
              type: "tool_use",
              id: "toolu_img",
              name: "write_image_edit_prompt",
              input: {
                prompt: `Add a thin golden halo behind the subject's head. ${hasImage ? "(saw the image)" : "(no image)"} Keep everything else unchanged.`,
                summary: "A thin golden halo now glows behind the witch.",
                declined_reason: "",
              },
            },
          ],
        });
      }
      return Response.json({ error: "unexpected tool" }, { status: 400 });
    },
  });
  return { url: `http://localhost:${server.port}`, log, stop: () => server.stop(true) };
}

export function startOpenAI({ delayMs = 0, picture = (): string => TINY_PNG } = {}) {
  const log: Logged[] = [];
  const conversations = new Map<string, { source: string; request: string }>();
  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      if (delayMs && !req.url.endsWith("/moderations")) await Bun.sleep(delayMs);
      const url = new URL(req.url);
      if (req.headers.get("authorization") !== `Bearer ${TOKEN}`) return Response.json({ error: "bad key" }, { status: 401 });
      if (url.pathname === "/v1/images/edits") {
        const form = await req.formData();
        const image = form.get("image") as File | null;
        const fields = Object.fromEntries([...form.entries()].filter(([k]) => k !== "image"));
        log.push({ method: req.method, path: url.pathname, body: { ...fields, imageBytes: image ? image.size : 0, imageType: image?.type } });
        return Response.json({ created: 1, data: [{ b64_json: picture() }] });
      }
      const body = await req.json().catch(() => null);
      log.push({ method: req.method, path: url.pathname, body });
      if (url.pathname === "/v1/moderations") {
        const flagged = String(body?.input).includes("hateful");
        return Response.json({ results: [{ flagged, categories: { hate: flagged, violence: false } }] });
      }
      if (url.pathname === "/v1/responses") {
        // A follow-up carries previous_response_id instead of the conversation, like the real API.
        let context = body.previous_response_id ? conversations.get(body.previous_response_id) : undefined;
        const retried = !!context;
        if (!context) {
          const text = String(body.input?.[0]?.content?.[0]?.text ?? "");
          context = { source: text.split("<source>\n")[1]?.split("\n</source>")[0] ?? "", request: text.split("</source>")[1] ?? "" };
        }
        const id = `resp_${log.length}`;
        conversations.set(id, context);
        return Response.json({
          id,
          output: [{ type: "function_call", call_id: "call_1", name: "apply_edits", arguments: JSON.stringify(planFor(context.source, context.request, retried)) }],
        });
      }
      return new Response("not found", { status: 404 });
    },
  });
  return { url: `http://localhost:${server.port}`, log, stop: () => server.stop(true) };
}

type Commit = { tree: string; parents: string[]; message: string; date: number };
type Repo = { refs: Map<string, string>; fork: boolean; parent?: string };

export function startGitHub(seed: Record<string, Record<string, Uint8Array>>) {
  const log: Logged[] = [];
  const blobs = new Map<string, Uint8Array>();
  const trees = new Map<string, Map<string, string>>();
  const commits = new Map<string, Commit>();
  const repos = new Map<string, Repo>();
  const sha = () => randomBytes(20).toString("hex");
  let clock = Date.now();

  const putBlob = (bytes: Uint8Array) => {
    const s = sha();
    blobs.set(s, bytes);
    return s;
  };

  for (const [full, files] of Object.entries(seed)) {
    const tree = new Map<string, string>();
    for (const [path, bytes] of Object.entries(files)) tree.set(path, putBlob(bytes));
    const treeSha = sha();
    trees.set(treeSha, tree);
    const commit = sha();
    commits.set(commit, { tree: treeSha, parents: [], message: "initial", date: clock++ });
    repos.set(full, { refs: new Map([["heads/main", commit]]), fork: false });
  }

  const json = (body: unknown, status = 200) => Response.json(body, { status });

  function resolveCommit(repo: Repo, ref: string): string | null {
    if (commits.has(ref)) return ref;
    return repo.refs.get(`heads/${ref}`) ?? null;
  }

  function graphqlNode(name: string, commitSha: string) {
    return { name, target: { oid: commitSha, message: commits.get(commitSha)!.message } };
  }

  const server = Bun.serve({
    port: 0,
    async fetch(req) {
      const url = new URL(req.url);
      const isJson = req.method !== "GET" && req.headers.get("content-type")?.includes("json");
      const body = isJson ? await req.json() : null;
      log.push({ method: req.method, path: url.pathname + url.search, body });
      if (req.headers.get("authorization") !== `Bearer ${TOKEN}`) return json({ message: "Bad credentials" }, 401);

      if (url.pathname === "/user") return json({ login: "adnan" });

      if (url.pathname === "/graphql") {
        const { owner, name, ref } = body.variables;
        const repo = repos.get(`${owner}/${name}`);
        if (!repo) return json({ data: { repository: null } });
        if (body.query.includes("refs(")) {
          const nodes = [...repo.refs.entries()]
            .filter(([r]) => r.startsWith("heads/edits/"))
            .sort((a, b) => commits.get(b[1])!.date - commits.get(a[1])!.date)
            .map(([r, c]) => graphqlNode(r.slice("heads/edits/".length), c));
          return json({ data: { repository: { refs: { pageInfo: { hasNextPage: false, endCursor: null }, nodes } } } });
        }
        const commit = repo.refs.get(String(ref).replace(/^refs\//, ""));
        return json({ data: { repository: { ref: commit ? graphqlNode(String(ref).split("/").pop()!, commit) : null } } });
      }

      const m = url.pathname.match(/^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/);
      if (!m) return json({ message: "Not Found" }, 404);
      const full = `${m[1]}/${m[2]}`;
      const rest = m[3] ?? "";
      const repo = repos.get(full);

      if (!rest && req.method === "GET") {
        return repo ? json({ full_name: full, fork: repo.fork, parent: repo.parent ? { full_name: repo.parent } : undefined }) : json({ message: "Not Found" }, 404);
      }
      if (!repo) return json({ message: "Not Found" }, 404);

      if (rest === "/forks" && req.method === "POST") {
        const forkFull = `${body.organization ?? "adnan"}/${body.name ?? m[2]}`;
        repos.set(forkFull, { refs: new Map([["heads/main", repo.refs.get("heads/main")!]]), fork: true, parent: full });
        return json({ full_name: forkFull }, 202);
      }
      if (rest === "/merge-upstream" && req.method === "POST") return json({ merge_type: "none" });

      let r: RegExpMatchArray | null;
      if ((r = rest.match(/^\/git\/ref\/(heads\/.+)$/)) && req.method === "GET") {
        const name = decodeURIComponent(r[1]);
        const commit = repo.refs.get(name);
        return commit ? json({ ref: `refs/${name}`, object: { sha: commit, type: "commit" } }) : json({ message: "Not Found" }, 404);
      }
      if ((r = rest.match(/^\/git\/commits\/([0-9a-f]{40})$/)) && req.method === "GET") {
        const commit = commits.get(r[1]);
        return commit ? json({ sha: r[1], tree: { sha: commit.tree }, parents: commit.parents.map((p) => ({ sha: p })), message: commit.message }) : json({ message: "Not Found" }, 404);
      }
      if (rest === "/git/blobs" && req.method === "POST") {
        const bytes = body.encoding === "base64" ? new Uint8Array(Buffer.from(body.content, "base64")) : new TextEncoder().encode(body.content);
        return json({ sha: putBlob(bytes) }, 201);
      }
      if (rest === "/git/trees" && req.method === "POST") {
        const base = trees.get(body.base_tree);
        if (!base) return json({ message: "base_tree not found" }, 422);
        const tree = new Map(base);
        for (const entry of body.tree) {
          const blob = entry.sha ?? putBlob(new TextEncoder().encode(entry.content));
          if (!blobs.has(blob)) return json({ message: "blob not found" }, 422);
          tree.set(entry.path, blob);
        }
        const treeSha = sha();
        trees.set(treeSha, tree);
        return json({ sha: treeSha }, 201);
      }
      if (rest === "/git/commits" && req.method === "POST") {
        if (!trees.has(body.tree) || body.parents.some((p: string) => !commits.has(p))) return json({ message: "bad tree or parent" }, 422);
        const commit = sha();
        commits.set(commit, { tree: body.tree, parents: body.parents, message: body.message, date: clock++ });
        return json({ sha: commit, html_url: `https://github.com/${full}/commit/${commit}` }, 201);
      }
      if (rest === "/git/refs" && req.method === "POST") {
        const name = String(body.ref).replace(/^refs\//, "");
        if (repo.refs.has(name)) return json({ message: "Reference already exists" }, 422);
        if (!commits.has(body.sha)) return json({ message: "Object does not exist" }, 422);
        repo.refs.set(name, body.sha);
        return json({ ref: body.ref, object: { sha: body.sha } }, 201);
      }
      if ((r = rest.match(/^\/contents\/(.+)$/)) && req.method === "GET") {
        const path = r[1].split("/").map(decodeURIComponent).join("/");
        const commit = resolveCommit(repo, url.searchParams.get("ref") ?? "main");
        const blob = commit ? trees.get(commits.get(commit)!.tree)!.get(path) : undefined;
        if (!blob) return json({ message: "Not Found" }, 404);
        if (!String(req.headers.get("accept")).includes("raw")) return json({ message: "expected raw accept header" }, 400);
        return new Response(blobs.get(blob) as unknown as BodyInit);
      }
      if (rest === "/pulls" && req.method === "POST") {
        return json({ number: 7, html_url: `https://github.com/${full}/pull/7`, head: body.head, base: body.base, draft: body.draft }, 201);
      }
      return json({ message: `No mock for ${req.method} ${rest}` }, 404);
    },
  });

  return {
    url: `http://localhost:${server.port}`,
    log,
    repos,
    stop: () => server.stop(true),
    fileAt(full: string, ref: string, path: string): Uint8Array | null {
      const repo = repos.get(full);
      const commit = repo ? resolveCommit(repo, ref) : null;
      const blob = commit ? trees.get(commits.get(commit)!.tree)!.get(path) : undefined;
      return blob ? blobs.get(blob)! : null;
    },
    commit(full: string, ref: string) {
      const repo = repos.get(full);
      const c = repo ? resolveCommit(repo, ref) : null;
      return c ? { sha: c, ...commits.get(c)! } : null;
    },
  };
}
