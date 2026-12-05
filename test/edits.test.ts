// End-to-end tests for painting edits: the real server.ts, talking to mock Anthropic, OpenAI and GitHub APIs.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import type { Subprocess } from "bun";
import { H1, MOON, STARS, TOKEN, startAnthropic, startGitHub, startOpenAI } from "./mocks.ts";
import { applyEdits, createEdits, detectEditTrigger, hostsIn, parseEditMeta, validateEditedSource } from "../edits.ts";

const ROOT = join(import.meta.dir, "..");
const VIS = join(ROOT, "public", "visualizations");
const GLOBE = "globe-painting.html";
const WITCH = "Celestial Velvet Witch Portrait.png";
const REPO = "adnan/pensieve";
const quiet = { info() {}, warn() {}, error() {} };

const anthropic = startAnthropic();
const openai = startOpenAI();
const github = startGitHub({
  [REPO]: {
    [`public/visualizations/${GLOBE}`]: new Uint8Array(readFileSync(join(VIS, GLOBE))),
    [`public/visualizations/${WITCH}`]: new Uint8Array(readFileSync(join(VIS, WITCH))),
  },
});

const baseEnv = {
  PATH: process.env.PATH ?? "",
  HOME: process.env.HOME ?? "/tmp",
  GITHUB_TOKEN: TOKEN,
  GITHUB_REPO: REPO,
  ANTHROPIC_API_KEY: TOKEN,
  OPENAI_API_KEY: TOKEN,
  ANTHROPIC_BASE_URL: anthropic.url,
  OPENAI_BASE_URL: openai.url,
  GITHUB_API_URL: github.url,
  EDITS_PER_IP_PER_HOUR: "100",
  EDITS_PER_HOUR: "100",
  EDITS_OPEN_PR: "true",
};

type Server = { url: string; proc: Subprocess; output: () => string };

async function startServer(extra: Record<string, string> = {}): Promise<Server> {
  const proc = Bun.spawn(["bun", "run", "server.ts"], {
    cwd: ROOT,
    env: { ...baseEnv, PORT: "0", PUBLIC_BASE_URL: "https://museum.test", ...extra },
    stdout: "pipe",
    stderr: "pipe",
  });
  let out = "";
  const pump = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder();
    for await (const chunk of stream) out += decoder.decode(chunk);
  };
  pump(proc.stdout as ReadableStream<Uint8Array>);
  pump(proc.stderr as ReadableStream<Uint8Array>);
  for (let i = 0; i < 100; i++) {
    const m = out.match(/listening on http:\/\/[^:]+:(\d+)/);
    if (m) return { url: `http://localhost:${m[1]}`, proc, output: () => out };
    await Bun.sleep(50);
  }
  proc.kill();
  throw new Error(`server didn't start:\n${out}`);
}

let server: Server;

beforeAll(async () => {
  server = await startServer();
});

afterAll(() => {
  server?.proc.kill();
  anthropic.stop();
  openai.stop();
  github.stop();
});

async function comment(artwork: string, text: string, extra: Record<string, unknown> = {}, base = server.url) {
  const res = await fetch(`${base}/api/ballot/comment`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ artwork, text, author: "Sam", ...extra }),
  });
  expect(res.status).toBe(200);
  return (await res.json()) as any;
}

async function settle(id: string, base = server.url) {
  for (let i = 0; i < 200; i++) {
    const res = await fetch(`${base}/api/edits/${id}`);
    const { edit } = (await res.json()) as any;
    if (["ready", "failed", "declined"].includes(edit.status)) return edit;
    await Bun.sleep(25);
  }
  throw new Error(`edit ${id} never settled`);
}

describe("pure helpers", () => {
  test("detectEditTrigger reads /edit and /add, and the checkbox", () => {
    expect(detectEditTrigger("/add a moon", undefined)).toEqual({ command: "add", instruction: "a moon" });
    expect(detectEditTrigger("  /EDIT: make it rain", undefined)).toEqual({ command: "edit", instruction: "make it rain" });
    expect(detectEditTrigger("make it rain", true)).toEqual({ command: "edit", instruction: "make it rain" });
    expect(detectEditTrigger("/edits is a button", undefined)).toBeNull();
    expect(detectEditTrigger("lovely painting", undefined)).toBeNull();
  });

  test("applyEdits needs unique, non-overlapping anchors", () => {
    const src = "<a>one</a><b>two</b><a>one</a>";
    expect(applyEdits(src, [{ find: "<b>two</b>", replace: "<b>2</b>" }])).toEqual({ ok: true, text: "<a>one</a><b>2</b><a>one</a>" });
    expect(applyEdits(src, [{ find: "<a>one</a>", replace: "x" }]).ok).toBe(false);
    expect(applyEdits(src, [{ find: "<c>", replace: "x" }]).ok).toBe(false);
    expect(applyEdits(src, [{ find: "<b>two", replace: "x" }, { find: "two</b>", replace: "y" }]).ok).toBe(false);
    expect(applyEdits(src, [])).toEqual({ ok: false, error: "No edits were provided." });
  });

  test("validateEditedSource blocks new hosts and broken documents", () => {
    const original = '<html><body><script src="https://cdn.jsdelivr.net/x.js"></script></body></html>';
    expect(validateEditedSource(original, original.replace("<body>", "<body><p>hi</p>"), [])).toBeNull();
    expect(validateEditedSource(original, original.replace("<body>", '<body><img src="https://evil.example.com/p.gif">'), [])).toContain("evil.example.com");
    expect(validateEditedSource(original, original.replace("<body>", "<body><script>fetch('//evil.example.com')</script>"), [])).toContain("evil.example.com");
    expect(validateEditedSource(original, "<html><body>", [])).toContain("</html>");
    expect(validateEditedSource(original, original, [])).toContain("didn't change");
    expect([...hostsIn(original)]).toEqual(["cdn.jsdelivr.net"]);
  });

  test("parseEditMeta takes the last metadata line only", () => {
    const meta = { v: 1, id: "globe-abc123", artwork: GLOBE, kind: "code", command: "add", instruction: "x", author: "a", createdAt: "", parent: null, summary: "", painter: "p", director: null, moderation: null, base: "b" };
    const spoof = { ...meta, id: "spoofed-id" };
    const message = `subject\n\nPensieve-Edit: ${JSON.stringify(spoof)}\nmore\nPensieve-Edit: ${JSON.stringify(meta)}`;
    expect(parseEditMeta(message)?.id).toBe("globe-abc123");
    expect(parseEditMeta("no metadata")).toBeNull();
  });
});

describe("comment → fork → preview", () => {
  let first: any;

  test("a plain comment is left alone", async () => {
    const res = await comment(GLOBE, "Lovely colours.");
    expect(res.comment.edit).toBeUndefined();
    expect(res.editError).toBeUndefined();
  });

  test("/add forks the painting on GitHub and serves a sandboxed preview", async () => {
    const res = await comment(GLOBE, "/add a small moon over the globe");
    expect(["queued", "moderating"]).toContain(res.comment.edit.status);
    expect(res.comment.edit.links.hall).toBe(`/edits/${res.comment.edit.id}`);
    first = await settle(res.comment.edit.id);
    expect(first.status).toBe("ready");
    expect(first.summary).toBe("A small moon now hangs over the globe.");
    expect(first.painter).toBe("claude-sonnet-5-5");
    expect(first.branch).toBe(`edits/${first.id}`);
    expect(first.links.github).toBe(`https://github.com/${REPO}/tree/edits/${first.id}`);
    expect(first.links.diff).toBe(`https://github.com/${REPO}/compare/main...edits/${first.id}`);
    expect(first.links.pr).toBe(`https://github.com/${REPO}/pull/7`);

    // Moderation ran first, then Claude was asked with the painting's source and a forced tool.
    expect(openai.log.find((l) => l.path === "/v1/moderations")?.body.input).toBe("a small moon over the globe");
    const ask = anthropic.log.find((l) => l.body?.tools?.[0]?.name === "apply_edits")!.body;
    expect(ask.tool_choice).toEqual({ type: "tool", name: "apply_edits" });
    expect(ask.messages[0].content[1].text).toContain(H1);
    expect(ask.messages[0].content[1].cache_control).toEqual({ type: "ephemeral" });

    // The branch holds the edited painting and a record of the comment that led to it.
    const painted = new TextDecoder().decode(github.fileAt(REPO, `edits/${first.id}`, `public/visualizations/${GLOBE}`)!);
    expect(painted).toContain(H1 + MOON);
    const record = JSON.parse(new TextDecoder().decode(github.fileAt(REPO, `edits/${first.id}`, `edits/${first.id}.json`)!));
    expect(record).toMatchObject({ id: first.id, artwork: GLOBE, command: "add", instruction: "a small moon over the globe", author: "Sam", parent: null });
    const commit = github.commit(REPO, `edits/${first.id}`)!;
    expect(commit.message).toContain("Pensieve edit: Globe Painting — a small moon over the globe");
    expect(commit.message).toContain(`Preview: https://museum.test/edits/${first.id}`);
    expect(parseEditMeta(commit.message)?.id).toBe(first.id);
    expect(commit.parents).toEqual([github.commit(REPO, "main")!.sha]);

    // The draft PR targets main from the edit's branch.
    const pr = github.log.find((l) => l.path === `/repos/${REPO}/pulls`)!.body;
    expect(pr).toMatchObject({ head: `edits/${first.id}`, base: "main", draft: true });

    // The preview is sandboxed into an opaque origin and can't post forms.
    const file = await fetch(`${server.url}/edits/${first.id}/file`);
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toContain("text/html");
    const csp = file.headers.get("content-security-policy")!;
    expect(csp).toContain("sandbox allow-scripts");
    expect(csp).not.toContain("allow-same-origin");
    expect(csp).toContain("form-action 'none'");
    expect(csp).toContain("connect-src 'self' data: blob: https://cdn.jsdelivr.net");
    const html = await file.text();
    expect(html).toContain(MOON);
    expect(html).toContain("pensieveEdit"); // input forwarding for the hall
    expect(html).toContain("__pensieve"); // storage shim
    expect(html.indexOf("pensieveEdit")).toBeLessThan(html.indexOf("<title>"));
  });

  test("the comment carries the edit's live status", async () => {
    const res = await fetch(`${server.url}/api/ballot?artwork=${encodeURIComponent(GLOBE)}`);
    const { entry } = (await res.json()) as any;
    const withEdit = entry.comments.find((c: any) => c.edit?.id === first.id);
    expect(withEdit.edit.status).toBe("ready");
    expect(withEdit.editId).toBeUndefined();
  });

  test("a comment made while viewing a fork forks that fork", async () => {
    const res = await comment(GLOBE, "/add stars around the moon", { parentEdit: first.id });
    const child = await settle(res.comment.edit.id);
    expect(child.status).toBe("ready");
    expect(child.parent).toBe(first.id);
    expect(child.links.diff).toBe(`https://github.com/${REPO}/compare/edits/${first.id}...edits/${child.id}`);
    // Claude saw the parent's version, and the new branch grows out of the parent's commit.
    const ask = anthropic.log.filter((l) => l.body?.tools?.[0]?.name === "apply_edits").at(-1)!.body;
    expect(ask.messages[0].content[1].text).toContain(MOON);
    expect(ask.messages[0].content[0].text).toContain("already a fork");
    expect(github.commit(REPO, `edits/${child.id}`)!.parents).toEqual([github.commit(REPO, `edits/${first.id}`)!.sha]);
    const html = await (await fetch(`${server.url}/edits/${child.id}/file`)).text();
    expect(html).toContain(MOON + STARS);
  });

  test("Claude gets apply errors back and tries again", async () => {
    const res = await comment(GLOBE, "/edit retry with a moon");
    const edit = await settle(res.comment.edit.id);
    expect(edit.status).toBe("ready");
    const calls = anthropic.log.filter((l) => JSON.stringify(l.body?.messages ?? "").includes("retry with a moon"));
    expect(calls.length).toBe(2);
    const feedback = calls[1].body.messages.at(-1).content[0];
    expect(feedback).toMatchObject({ type: "tool_result", is_error: true });
    expect(feedback.content).toContain("not in the source");
  });

  test("declined requests and flagged comments don't fork anything", async () => {
    const declined = await settle((await comment(GLOBE, "/edit decline please")).comment.edit.id);
    expect(declined.status).toBe("declined");
    expect(declined.detail).toBe("That isn't something a painting can show.");
    const flagged = await settle((await comment(GLOBE, "/add something hateful")).comment.edit.id);
    expect(flagged.status).toBe("declined");
    expect(flagged.detail).toContain("Moderation flagged");
    expect(github.repos.get(REPO)!.refs.has(`heads/edits/${declined.id}`)).toBe(false);
    expect(github.repos.get(REPO)!.refs.has(`heads/edits/${flagged.id}`)).toBe(false);
  });

  test("falls back to OpenAI when Claude is down", async () => {
    const edit = await settle((await comment(GLOBE, "/add a moon, claude-down")).comment.edit.id);
    expect(edit.status).toBe("ready");
    expect(edit.painter).toBe("gpt-6.2-astra");
    const call = openai.log.filter((l) => l.path === "/v1/responses").at(-1)!.body;
    expect(call.tool_choice).toEqual({ type: "function", name: "apply_edits" });
    expect(call.tools[0].strict).toBe(true);
  });

  test("edits that reach for new hosts are refused", async () => {
    const edit = await settle((await comment(GLOBE, "/add newhost tracking")).comment.edit.id);
    expect(edit.status).toBe("failed");
    expect(edit.detail).toContain("couldn't produce edits");
    expect(github.repos.get(REPO)!.refs.has(`heads/edits/${edit.id}`)).toBe(false);
  });

  test("still paintings: Claude art-directs and OpenAI repaints", async () => {
    const edit = await settle((await comment(WITCH, "/add a golden halo")).comment.edit.id);
    expect(edit.status).toBe("ready");
    expect(edit.kind).toBe("image");
    expect(edit.painter).toBe("gpt-image-2");
    expect(edit.director).toBe("claude-sonnet-5-5");
    const job = openai.log.find((l) => l.path === "/v1/images/edits")!.body;
    expect(job).toMatchObject({ model: "gpt-image-2", size: "1248x1248", output_format: "png", imageType: "image/png" });
    expect(job.prompt).toContain("(saw the image)");
    const file = await fetch(`${server.url}/edits/${edit.id}/file`);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(file.headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
    const bytes = new Uint8Array(await file.arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  test("edit requests are validated before anything runs", async () => {
    expect((await comment(GLOBE, "/edit")).editError).toContain("Say what to change");
    expect((await comment("museum_floor_gold_carpet.glb", "/edit make it red")).editError).toContain("can't be edited");
    expect((await comment(GLOBE, "/edit make it dusk", { parentEdit: "../../etc" })).comment.edit.parent).toBeNull();
  });

  test("choosing a fork counts a vote", async () => {
    const res = await fetch(`${server.url}/api/edits/${first.id}/vote`, { method: "POST" });
    expect(((await res.json()) as any).edit.votes).toBe(1);
  });

  test("the list shows every fork, newest first, filtered by painting", async () => {
    const all = ((await (await fetch(`${server.url}/api/edits`)).json()) as any).edits;
    expect(all.length).toBeGreaterThanOrEqual(8);
    expect(all[0].createdAt >= all.at(-1).createdAt).toBe(true);
    const witch = ((await (await fetch(`${server.url}/api/edits?artwork=${encodeURIComponent(WITCH)}`)).json()) as any).edits;
    expect(witch.every((e: any) => e.artwork === WITCH)).toBe(true);
  });

  test("hall and compare pages are served for /edits routes", async () => {
    for (const path of ["/edits", `/edits/${first.id}`]) {
      const html = await (await fetch(server.url + path)).text();
      expect(html).toContain("The Long Hall");
    }
    const compare = await fetch(`${server.url}/edits/${first.id}/compare`);
    expect(compare.status).toBe(200);
    expect(await compare.text()).toContain("edit-compare");
  });

  test("forks survive a restart: they're read back from GitHub", async () => {
    const fresh = await startServer();
    try {
      const listed = ((await (await fetch(`${fresh.url}/api/edits`)).json()) as any).edits;
      const ids = listed.map((e: any) => e.id);
      expect(ids).toContain(first.id);
      const again = listed.find((e: any) => e.id === first.id);
      expect(again).toMatchObject({ status: "ready", artwork: GLOBE, instruction: "a small moon over the globe", parent: null, machine: null });
      const child = listed.find((e: any) => e.parent === first.id);
      expect(child).toBeTruthy();
      const one = ((await (await fetch(`${fresh.url}/api/edits/${child.id}`)).json()) as any).edit;
      expect(one.parent).toBe(first.id);
      const html = await (await fetch(`${fresh.url}/edits/${first.id}/file`)).text();
      expect(html).toContain(MOON);
      // Made-up ids are answered from the cached list instead of costing a GitHub call each.
      const before = github.log.filter((l) => l.path === "/graphql").length;
      for (let i = 0; i < 20; i++) expect((await fetch(`${fresh.url}/api/edits/nope-not-an-edit-${i}`)).status).toBe(404);
      expect(github.log.filter((l) => l.path === "/graphql").length - before).toBeLessThanOrEqual(1);
    } finally {
      fresh.proc.kill();
    }
  });
});

describe("configuration", () => {
  test("edits stay off without a GitHub token or a painter key", async () => {
    const off = createEdits({ visualizationsDir: VIS, env: { ANTHROPIC_API_KEY: "x" }, log: quiet });
    expect(off.enabled).toBe(false);
    expect(off.describe()).toContain("GITHUB_TOKEN");
    const result = off.requestEdit({ artwork: GLOBE, instruction: "a moon", command: "add", author: "a", commentId: null, ip: "1", origin: "http://x" });
    expect(result).toEqual({ ok: false, error: "Painting edits aren't switched on for this museum yet." });
  });

  test("per-visitor rate limit", () => {
    const edits = createEdits({
      visualizationsDir: VIS,
      env: { ...baseEnv, EDITS_PER_IP_PER_HOUR: "2", EDITS_ENABLED: "true", GITHUB_API_URL: "http://127.0.0.1:9", ANTHROPIC_BASE_URL: "http://127.0.0.1:9", OPENAI_BASE_URL: "http://127.0.0.1:9" },
      log: quiet,
    });
    const ask = () => edits.requestEdit({ artwork: GLOBE, instruction: "a moon", command: "add", author: "a", commentId: null, ip: "9.9.9.9", origin: "http://x" });
    expect(ask().ok).toBe(true);
    expect(ask().ok).toBe(true);
    const third = ask();
    expect(third.ok).toBe(false);
    expect((third as any).error).toContain("this hour");
  });

  test("GITHUB_FORK_OWNER puts edits in a real GitHub fork", async () => {
    const edits = createEdits({ visualizationsDir: VIS, env: { ...baseEnv, GITHUB_FORK_OWNER: "pensieve-forks", EDITS_OPEN_PR: "true" }, log: quiet });
    const started = edits.requestEdit({ artwork: GLOBE, instruction: "a small moon", command: "add", author: "Ana", commentId: null, ip: "2", origin: "http://x" });
    expect(started.ok).toBe(true);
    const id = (started as any).edit.id;
    let edit: any;
    for (let i = 0; i < 200; i++) {
      const res = await edits.handle(new Request(`http://x/api/edits/${id}`), new URL(`http://x/api/edits/${id}`));
      edit = ((await res!.json()) as any).edit;
      if (edit.status === "ready" || edit.status === "failed") break;
      await Bun.sleep(25);
    }
    expect(edit.status).toBe("ready");
    expect(edit.repo).toBe("pensieve-forks/pensieve");
    expect(edit.links.diff).toBe(`https://github.com/${REPO}/compare/main...pensieve-forks:edits/${id}`);
    const fork = github.log.find((l) => l.path === `/repos/${REPO}/forks`)!.body;
    expect(fork).toMatchObject({ organization: "pensieve-forks", default_branch_only: true });
    expect(github.repos.get("pensieve-forks/pensieve")!.refs.has(`heads/edits/${id}`)).toBe(true);
    expect(github.repos.get(REPO)!.refs.has(`heads/edits/${id}`)).toBe(false);
    const pr = github.log.filter((l) => l.path === `/repos/${REPO}/pulls`).at(-1)!.body;
    expect(pr.head).toBe(`pensieve-forks:edits/${id}`);
  });
});
