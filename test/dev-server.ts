// Runs the museum locally against stand-in Claude, OpenAI and GitHub APIs, so the /edits flow can be
// tried end to end without keys or a real repo:
//
//   bun run dev:edits      → http://localhost:8080
//
// The stand-in painter pins a note with your request onto live paintings, and "repaints" still ones as
// a gradient. Forks live in memory and vanish when you stop the script.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { TOKEN, startAnthropic, startGitHub, startOpenAI } from "./mocks.ts";

const ROOT = join(import.meta.dir, "..");
const VIS = join(ROOT, "public", "visualizations");

const files: Record<string, Uint8Array> = {};
for (const name of readdirSync(VIS)) {
  const path = join(VIS, name);
  if (statSync(path).isFile()) files[`public/visualizations/${name}`] = new Uint8Array(readFileSync(path));
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
// A brass-to-night gradient with a diagonal band: obviously "repainted".
function gradientPng(w = 640, h = 400): string {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const t = (x + y) / (w + h);
      const band = Math.abs(((x - y * 1.6) % 160) + 160) % 160 < 18 ? 1 : 0;
      const i = y * (w * 3 + 1) + 1 + x * 3;
      raw[i] = band ? 235 : Math.round(201 * (1 - t) + 11 * t);
      raw[i + 1] = band ? 230 : Math.round(164 * (1 - t) + 15 * t);
      raw[i + 2] = band ? 220 : Math.round(106 * (1 - t) + 40 * t);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", new Uint8Array()),
  ]);
  return png.toString("base64");
}

const picture = gradientPng();
const anthropic = startAnthropic({ delayMs: 1500 });
const openai = startOpenAI({ delayMs: 1500, picture: () => picture });
const github = startGitHub({ "local/pensieve": files });

const port = process.env.PORT ?? "8080";
const server = Bun.spawn(["bun", "--watch", "run", "server.ts"], {
  cwd: ROOT,
  env: {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? "/tmp",
    PORT: port,
    GITHUB_TOKEN: TOKEN,
    GITHUB_REPO: "local/pensieve",
    ANTHROPIC_API_KEY: TOKEN,
    OPENAI_API_KEY: TOKEN,
    ANTHROPIC_BASE_URL: anthropic.url,
    OPENAI_BASE_URL: openai.url,
    GITHUB_API_URL: github.url,
    EDITS_PER_IP_PER_HOUR: "1000",
    EDITS_PER_HOUR: "1000",
  },
  stdout: "inherit",
  stderr: "inherit",
});

console.log(`[dev:edits] stand-in Claude ${anthropic.url}, OpenAI ${openai.url}, GitHub ${github.url}`);
console.log(`[dev:edits] museum on http://localhost:${port} (try /edits, or comment "/add a moon")`);

const shutdown = () => {
  server.kill();
  anthropic.stop();
  openai.stop();
  github.stop();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
