#!/usr/bin/env bun
/** Memory-only localhost credential intake for the AriaScenes R2 transfer. */
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { manifestAssets } from "./mirror-aria-scenes.ts";
import { previewAssets } from "./mirror-aria-previews.ts";

const ROOT = new URL("../", import.meta.url).pathname;
const MAX_BODY = 8192;
const BUCKET = "braindance-aria-scenes";
const HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "Pragma": "no-cache",
  "Referrer-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};
type Secrets = { accessKeyId: string; secretAccessKey: string };
type Phase = "smoke" | "uploading" | "verifying" | "complete" | "failed";

export function validCredentials(accessKeyId: string, secretAccessKey: string) {
  return /^[A-Za-z0-9_-]{16,128}$/.test(accessKeyId) && /^[A-Za-z0-9+/=_-]{32,256}$/.test(secretAccessKey);
}

export async function startIntake(argv = process.argv.slice(2)) {
  const args = new Map<string, string>();
  let previewsOnly = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--previews-only") { previewsOnly = true; continue; }
    if (argv[i] === "--help" || argv[i] === "-h") {
      console.log("Usage: bun scripts/run-aria-r2-transfer.ts --manifest FILE --endpoint HTTPS_R2_ORIGIN --bucket braindance-aria-scenes [--previews-only]\nStarts a localhost-only, one-use credential form. Copies and verifies all originals, or the 36 prepared artifacts with --previews-only. Credentials stay in process memory and child environments.");
      return;
    }
    if (!["--manifest", "--endpoint", "--bucket"].includes(argv[i]) || !argv[i + 1] || argv[i + 1].startsWith("--")) throw new Error("Expected --manifest FILE --endpoint HTTPS_R2_ORIGIN --bucket braindance-aria-scenes.");
    args.set(argv[i], argv[++i]);
  }
  if (!args.has("--manifest") || !args.has("--endpoint") || args.get("--bucket") !== BUCKET) throw new Error("A manifest, R2 endpoint and the approved braindance-aria-scenes bucket are required.");
  const endpoint = new URL(args.get("--endpoint")!);
  if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".r2.cloudflarestorage.com") || endpoint.username || endpoint.password || endpoint.search || endpoint.hash || endpoint.pathname !== "/") throw new Error("The endpoint must be a Cloudflare R2 HTTPS origin.");
  const manifest = resolve(args.get("--manifest")!);
  const manifestData = await Bun.file(manifest).json();
  const originals = manifestAssets(manifestData);
  if (originals.length !== 84) throw new Error("The complete 84-object AriaScenes manifest is required.");
  const assets = previewsOnly ? await previewAssets(manifestData) : originals;
  const script = resolve(ROOT, previewsOnly ? "scripts/mirror-aria-previews.ts" : "scripts/mirror-aria-scenes.ts");
  const nonce = randomBytes(16).toString("hex"), path = `/${nonce}`, statusPath = `${path}/status`;
  let secrets: Secrets | null = null, consumed = false, stopping = false;
  let phase: Phase = "smoke", processState = "awaiting_credentials", exitCode: number | null = null;
  let activeChild: ReturnType<typeof Bun.spawn> | null = null, pipeline: Promise<void> | null = null;
  const logs: string[] = [];
  function redact(value: unknown) {
    let text = String(value);
    if (secrets) for (const secret of [secrets.accessKeyId, secrets.secretAccessKey]) if (secret) text = text.split(secret).join("[redacted]");
    return text.replace(/https?:\/\/[^\s)]+/g, "[URL]");
  }
  function log(value: unknown) {
    const line = redact(value).replace(/[\r\x00-\x08\x0b\x0c\x0e-\x1f]/g, "").slice(0, 1200);
    logs.push(line); if (logs.length > 100) logs.splice(0, logs.length - 100);
  }
  async function capture(stream: ReadableStream<Uint8Array>, label: string) {
    const reader = stream.getReader(), decoder = new TextDecoder(); let pending = "", discarding = false;
    try {
      while (true) {
        const { value, done } = await reader.read();
        let text = done ? decoder.decode() : decoder.decode(value, { stream: true });
        if (discarding) {
          const newline = text.indexOf("\n");
          if (newline === -1) { if (done) break; continue; }
          text = text.slice(newline + 1); discarding = false;
        }
        pending += text;
        let newline: number;
        while ((newline = pending.indexOf("\n")) !== -1) { log(newline > 16_384 ? `${label}: [oversized output line omitted]` : `${label}: ${pending.slice(0, newline)}`); pending = pending.slice(newline + 1); }
        // Never emit a partial long line: a credential could span pipe chunks.
        if (pending.length > 16_384) { log(`${label}: [oversized output line omitted]`); pending = ""; discarding = true; }
        if (done) break;
      }
      if (pending) log(`${label}: ${pending}`);
    } catch { log(`${label}: output stream closed.`); }
    finally { reader.releaseLock(); }
  }
  async function run(nextPhase: Phase, extra: string[]) {
    if (stopping || !secrets) throw new Error("Transfer stopped.");
    phase = nextPhase; processState = "running"; exitCode = null;
    const env = { ...process.env, R2_ENDPOINT: endpoint.origin, R2_BUCKET: BUCKET,
      R2_ACCESS_KEY_ID: secrets.accessKeyId, R2_SECRET_ACCESS_KEY: secrets.secretAccessKey };
    const child = Bun.spawn([process.execPath, script, "--manifest", manifest, ...extra],
      { cwd: ROOT, env, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
    activeChild = child;
    // The environment object is used only for this spawn and is never retained.
    delete (env as any).R2_ACCESS_KEY_ID; delete (env as any).R2_SECRET_ACCESS_KEY;
    const [code] = await Promise.all([child.exited, capture(child.stdout, "out"), capture(child.stderr, "err")]);
    if (activeChild === child) activeChild = null;
    exitCode = code; processState = code === 0 ? "exited" : "failed";
    if (code !== 0) throw new Error(`${nextPhase} exited with code ${code}.`);
  }
  async function transfer() {
    try {
      if (previewsOnly) {
        await run("uploading", ["--execute", "--receipt", ".aria-cache/r2-previews-receipt.json"]);
        await run("verifying", ["--verify-only", "--receipt", ".aria-cache/r2-previews-receipt.json"]);
      } else {
        await run("smoke", ["--kinds", "mps_slam_summary", "--execute", "--receipt", ".aria-cache/r2-smoke.json"]);
        await run("uploading", ["--execute", "--receipt", ".aria-cache/r2-mirror-receipt.json"]);
        await run("verifying", ["--verify-only", "--receipt", ".aria-cache/r2-verified.json"]);
      }
      phase = "complete"; processState = "exited"; log(`All ${assets.length} ${previewsOnly ? "prepared artifacts" : "original objects"} uploaded and verified.`);
    } catch (error) { phase = "failed"; processState = "failed"; log(error instanceof Error ? error.message : "Transfer failed."); }
    finally {
      if (secrets) { secrets.accessKeyId = ""; secrets.secretAccessKey = ""; secrets = null; }
    }
  }
  const style = "body{font:16px system-ui;max-width:720px;margin:4rem auto;padding:1rem;background:#101618;color:#daede8}label{display:block;margin-top:1rem}input{box-sizing:border-box;display:block;width:100%;padding:.7rem;margin:.4rem 0 1rem}button{padding:.8rem 1.2rem}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}small{color:#aec5bd}";
  function html(body: string) { return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AriaScenes R2 transfer</title><style>${style}</style>${body}</html>`, { headers: { ...HEADERS, "Content-Type": "text/html; charset=utf-8" } }); }
  function reply(message: string, status = 400) { return new Response(message, { status, headers: { ...HEADERS, "Content-Type": "text/plain; charset=utf-8" } }); }
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, maxRequestBodySize: MAX_BODY,
    async fetch(request) {
      const url = new URL(request.url);
      if (url.origin !== origin) return reply("Invalid host.", 403);
      if (request.method === "GET" && url.pathname === statusPath) {
        return Response.json({ phase, processState, exitCode, logs: logs.slice() }, { headers: HEADERS });
      }
      if (request.method === "GET" && url.pathname === path) {
        if (consumed) return html(`<h1>AriaScenes R2 transfer</h1><pre id="status">Reading status…</pre><script>async function poll(){try{const r=await fetch('${statusPath}',{cache:'no-store'});const s=await r.json();document.getElementById('status').textContent=JSON.stringify(s,null,2);if(!['complete','failed'].includes(s.phase))setTimeout(poll,2000)}catch{document.getElementById('status').textContent='Local transfer process is unavailable.'}}poll()</script>`);
        return html(`<h1>AriaScenes R2 transfer</h1><p>Enter the temporary credentials scoped to <strong>${BUCKET}</strong>.</p><small>Credentials stay in memory. This form is accepted once and is never saved to a file.</small><form method="post" action="${path}" autocomplete="off"><label for="access">Access Key ID</label><input id="access" name="accessKeyId" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required maxlength="128"><label for="secret">Secret Access Key</label><input id="secret" name="secretAccessKey" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" required maxlength="256"><button type="submit">Start verified R2 transfer</button></form>`);
      }
      if (request.method !== "POST" || url.pathname !== path) return reply("Not found.", 404);
      if (consumed || stopping) return reply("This one-use intake has already been consumed.", 409);
      if (request.headers.get("origin") !== origin || (request.headers.get("sec-fetch-site") && !["same-origin", "none"].includes(request.headers.get("sec-fetch-site")!))) {
        console.log(JSON.stringify({ rejectedOrigin: request.headers.get("origin"), fetchSite: request.headers.get("sec-fetch-site") }));
        return reply("A same-origin form submission is required.", 403);
      }
      if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/x-www-form-urlencoded") return reply("Submit the credential form.", 415);
      if (Number(request.headers.get("content-length") || 0) > MAX_BODY) return reply("Request too large.", 413);
      let body = "";
      try {
        if (!request.body) return reply("Missing form body.");
        const reader = request.body.getReader(), chunks: Uint8Array[] = []; let length = 0;
        try {
          while (true) { const chunk = await reader.read(); if (chunk.done) break; length += chunk.value.length; if (length > MAX_BODY) { await reader.cancel(); return reply("Request too large.", 413); } chunks.push(chunk.value); }
        } finally { reader.releaseLock(); }
        const bytes = new Uint8Array(length); let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
        body = new TextDecoder("utf-8", { fatal: true }).decode(bytes); bytes.fill(0);
        const form = new URLSearchParams(body); body = "";
        if ([...form.keys()].length !== 2 || form.getAll("accessKeyId").length !== 1 || form.getAll("secretAccessKey").length !== 1) return reply("The form requires exactly two credential fields.");
        const accessKeyId = form.get("accessKeyId") || "", secretAccessKey = form.get("secretAccessKey") || "";
        form.delete("accessKeyId"); form.delete("secretAccessKey");
        if (!validCredentials(accessKeyId, secretAccessKey)) return reply("The credential format is invalid. Check both fields.");
        if (consumed || stopping) return reply("This one-use intake has already been consumed.", 409);
        consumed = true; secrets = { accessKeyId, secretAccessKey }; processState = "starting";
        pipeline = transfer();
        return new Response(null, { status: 303, headers: { ...HEADERS, Location: statusPath } });
      } catch { body = ""; return reply("The credential form could not be read."); }
    },
    error() { return reply("The local intake could not process this request.", 500); },
  });
  const origin = `http://127.0.0.1:${server.port}`;
  console.log(JSON.stringify({ intakeUrl: origin + path, statusUrl: origin + statusPath, bucket: BUCKET, endpoint: endpoint.origin,
    objects: assets.length, bytes: assets.reduce((n, asset) => n + asset.bytes, 0) }));
  async function shutdown(signal: "SIGINT" | "SIGTERM") {
    if (stopping) return; stopping = true;
    activeChild?.kill("SIGINT");
    let timer: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([pipeline?.catch(() => {}), new Promise<void>(done => { timer = setTimeout(done, 45_000); })]);
    if (timer) clearTimeout(timer);
    activeChild?.kill("SIGTERM");
    if (secrets) { secrets.accessKeyId = ""; secrets.secretAccessKey = ""; secrets = null; }
    server.stop(true); process.exit(signal === "SIGINT" ? 130 : 143);
  }
  process.once("SIGINT", () => { void shutdown("SIGINT"); });
  process.once("SIGTERM", () => { void shutdown("SIGTERM"); });
  return server;
}

if (import.meta.main) startIntake().catch(() => { console.error("Could not start the local R2 transfer intake. Check the manifest, endpoint, bucket and localhost availability."); process.exitCode = 1; });
