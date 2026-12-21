// Petal Wind static server: serves ./public with Bun.serve.
import { join, normalize, extname } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { createEdits, detectEditTrigger, isEditId } from "./edits.ts";
import { decorateGallery, galleryDecoratorHealth, GalleryDecoratorError } from "./mini-symphony.ts";
import { handleFlirtFlowToken } from "./flirt-flow-token.ts";
import { createEchoSwarmHandler } from "./echo-swarm/server.mjs";
import { createBattlegroundsHandler } from "./battlegrounds/server.mjs";
import { createKantoVoiceHandler } from "./kanto-voice/server.mjs";
import { createLivingPensieveHandler } from "./living-pensieve/server.mjs";
import { createEmpressCuratorHandler } from "./empress-curator/server.mjs";
import { createBraindanceSceneHandler } from "./braindance/openai-scene-server.ts";
import { createBookmarkHandler } from "./bookmark-studio/server.mjs";

function loadDotEnvFile(filePath: string) {
  if (!existsSync(filePath)) return;
  const raw = readFileSync(filePath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const match = trimmed.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!match) continue;

    const key = match[1];
    if (process.env[key] != null) continue;

    let value = (match[2] ?? "").trim();
    const quoted = (value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"));
    if (quoted) {
      value = value.slice(1, -1);
    } else {
      // Support inline comments in unquoted dotenv values.
      const hashIdx = value.indexOf(" #");
      if (hashIdx >= 0) value = value.slice(0, hashIdx).trim();
    }

    process.env[key] = value;
  }
}

const PROJECT_ROOT = import.meta.dir;
loadDotEnvFile(join(PROJECT_ROOT, ".env"));
loadDotEnvFile(join(PROJECT_ROOT, ".env.local"));

const ROOT = join(PROJECT_ROOT, "public");
const VISUALIZATIONS_DIR = join(ROOT, "visualizations");
const PORT = Number(process.env.PORT ?? 8080);
const bookmarks = createBookmarkHandler();
const echoSwarm = createEchoSwarmHandler({ env: process.env });
const battlegrounds = createBattlegroundsHandler({ env: process.env });
const kantoVoice = createKantoVoiceHandler({ env: process.env });
const livingPensieve = createLivingPensieveHandler({ env: process.env });
const empressCurator = createEmpressCuratorHandler({ env: process.env });
const braindanceOpenAI = createBraindanceSceneHandler({ env: process.env });
const DEAR_CONGRESS_BASE = process.env.DEAR_CONGRESS_BASE ?? "https://dear-congress.fly.dev";
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".svg"]);
const gzCache = new Map<string, { mtimeMs: number; body: ArrayBuffer }>();

const BALLOT_MAX_ARTWORK_LENGTH = 200;
const BALLOT_MAX_AUTHOR_LENGTH = 80;
const BALLOT_MAX_COMMENT_LENGTH = 600;
const BALLOT_MAX_COMMENTS_PER_ARTWORK = 200;

const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";
const CLAUDE_MODEL = process.env.CLAUDE_MODEL ?? "claude-3-5-haiku-latest";
const GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";
const GEMINI_MODEL = "gemini-3.1-pro-preview";
const OPENAI_API_URL = "https://api.openai.com/v1/responses";
const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
const LABEL_MAX_INPUT_CHARS = 4000;
const LABEL_MAX_COUNT = 8;

const POLITICS_LAW_KEYWORDS = [
  "politic",
  "law",
  "legal",
  "vote",
  "voting",
  "ballot",
  "civic",
  "govern",
  "policy",
  "democracy",
  "justice",
  "rights",
  "court",
  "senate",
  "congress",
  "parliament",
  "constitution",
  "election",
  "atlas",
] as const;

type BallotComment = {
  id: string;
  author: string;
  text: string;
  createdAt: string;
  editId?: string; // set when the comment asked for an edit (/edit, /add, or the "fork it" box)
};

type BallotEntry = {
  artwork: string;
  votes: number;
  comments: BallotComment[];
};

const ballotStore = new Map<string, BallotEntry>();

// Comments that ask for an edit become forks of the painting. See edits.ts.
const edits = createEdits({ visualizationsDir: VISUALIZATIONS_DIR });

function cacheControl(path: string): string {
  if (path.startsWith("/bookmark-studio/")) return "no-store";
  if ((path.startsWith("/particle-compute-atlas/") || path.startsWith("/particle-universe/"))) return "no-cache";
  if (path.startsWith("/braindance/")) return "no-cache"; // keep the capture, worker modules and private-studio config in sync
  if (path.startsWith("/pensieve-lab/")) return "no-cache"; // keep the workspace, workers and Wasm engine in sync
  if (path.startsWith("/vendor/")) return "public, max-age=31536000, immutable"; // pinned three.js
  if (path.startsWith("/living-pensieve/")) return "no-cache";
  if (path.startsWith("/voice-sorcerer/")) return "no-cache"; // keep spell modules and the exhibit in sync
  if (path.startsWith("/symphonia-last-seraph/")) return "no-cache"; // keep the battle modules and the exhibit in sync
  if (path.startsWith("/voice-decorator/") || path === "/mueseum-mode/painting-links.js" || path === "/mueseum-mode/decorator-bridge.js") return "no-cache";
  if (path.startsWith("/aurora-karaoke/")) return "no-cache"; // keep the game and detector in sync after a deploy
  if (path.endsWith(".html") || path === "/") return "no-cache";
  return "public, max-age=3600";
}

function apiHeaders(cacheControlValue = "no-cache"): HeadersInit {
  return {
    "Cache-Control": cacheControlValue,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  };
}

function normalizeArtwork(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > BALLOT_MAX_ARTWORK_LENGTH) return null;

  // Allow nested visualization paths (for folder/index.html), but block traversal.
  if (trimmed.startsWith("/") || trimmed.includes("\\") || trimmed.includes("..")) return null;
  const segments = trimmed.split("/");
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) return null;

  return trimmed;
}

function normalizeAuthor(input: unknown): string {
  if (typeof input !== "string") return "Anonymous";
  const trimmed = input.trim();
  if (!trimmed) return "Anonymous";
  return trimmed.slice(0, BALLOT_MAX_AUTHOR_LENGTH);
}

function normalizeComment(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const trimmed = input.trim();
  if (!trimmed || trimmed.length > BALLOT_MAX_COMMENT_LENGTH) return null;
  return trimmed;
}

function getOrCreateBallotEntry(artwork: string): BallotEntry {
  const existing = ballotStore.get(artwork);
  if (existing) return existing;
  const created: BallotEntry = { artwork, votes: 0, comments: [] };
  ballotStore.set(artwork, created);
  return created;
}

function getBallotCommentSnapshot(comment: BallotComment) {
  const { editId, ...rest } = comment;
  const edit = editId ? edits.peek(editId) : null;
  return edit ? { ...rest, edit } : rest;
}

function getBallotEntrySnapshot(entry: BallotEntry) {
  return {
    artwork: entry.artwork,
    votes: entry.votes,
    comments: entry.comments.map(getBallotCommentSnapshot),
  };
}

function clientIp(req: Request, server: { requestIP(req: Request): { address: string } | null }): string {
  return req.headers.get("fly-client-ip") || server.requestIP(req)?.address || "unknown";
}

function requestOrigin(req: Request, url: URL): string {
  const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
  return `${proto}://${req.headers.get("host") || url.host}`;
}

function ballotEntriesSorted() {
  return [...ballotStore.values()]
    .sort((a, b) => a.artwork.localeCompare(b.artwork, undefined, { sensitivity: "base" }))
    .map(getBallotEntrySnapshot);
}

function badRequest(message: string): Response {
  return Response.json({ error: message }, { status: 400, headers: apiHeaders() });
}

function normalizeLabelInput(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const text = input.trim();
  if (!text) return null;
  return text.slice(0, LABEL_MAX_INPUT_CHARS);
}

function sanitizeLabels(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];

  for (const item of input) {
    if (typeof item !== "string") continue;
    const label = item.replace(/\s+/g, " ").trim().slice(0, 48);
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= LABEL_MAX_COUNT) break;
  }

  return out;
}

function parseClaudeLabelJson(text: string): string[] {
  const trimmed = text.trim();

  try {
    const parsed = JSON.parse(trimmed) as { labels?: unknown } | unknown;
    if (parsed && typeof parsed === "object" && "labels" in parsed) {
      return sanitizeLabels((parsed as { labels?: unknown }).labels);
    }
    return sanitizeLabels(parsed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) return [];
    try {
      const parsed = JSON.parse(match[0]) as { labels?: unknown };
      return sanitizeLabels(parsed.labels);
    } catch {
      return [];
    }
  }
}

function collectEntryCandidates(payload: unknown): Array<Record<string, unknown>> {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload.filter((v): v is Record<string, unknown> => !!v && typeof v === "object");
  if (typeof payload !== "object") return [];

  const p = payload as Record<string, unknown>;
  const candidates = [p.entries, p.data, p.journals, p.items].find(Array.isArray);
  if (Array.isArray(candidates)) {
    return candidates.filter((v): v is Record<string, unknown> => !!v && typeof v === "object");
  }

  if (p.entry && typeof p.entry === "object") return [p.entry as Record<string, unknown>];
  return [];
}

function entryTimestamp(entry: Record<string, unknown>, fallback: number): number {
  const raw =
    entry.createdAt ??
    entry.created_at ??
    entry.timestamp ??
    entry.ts ??
    entry.updatedAt ??
    entry.updated_at;

  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string") {
    const n = Date.parse(raw);
    if (!Number.isNaN(n)) return n;
  }
  return fallback;
}

async function fetchDearCongressLatestEntryId(): Promise<{ entryId: string; source: string } | null> {
  const endpoints = [
    `${DEAR_CONGRESS_BASE}/api/entries`,
    `${DEAR_CONGRESS_BASE}/api/journals`,
    `${DEAR_CONGRESS_BASE}/api/ballot_entries`,
    `${DEAR_CONGRESS_BASE}/api/state`,
  ];

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, { headers: { accept: "application/json" } });
      if (!res.ok) continue;
      const payload = (await res.json()) as unknown;
      const entries = collectEntryCandidates(payload)
        .filter((e) => typeof e.id === "string" && e.id.trim().length > 0);

      if (!entries.length) continue;

      const sorted = entries
        .map((e, i) => ({ e, t: entryTimestamp(e, i) }))
        .sort((a, b) => b.t - a.t);

      const latest = sorted[0].e.id as string;
      return { entryId: latest.trim(), source: endpoint };
    } catch {
      continue;
    }
  }

  return null;
}

async function generateClaudeLabels(entryText: string): Promise<string[]> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    console.warn("[one-voice][server] ANTHROPIC_API_KEY not set; returning empty labels.");
    return [];
  }

  const prompt = [
    "You extract concise civic/social labels from one personal journal entry.",
    "Return ONLY JSON in this shape: {\"labels\":[\"...\"]}.",
    "Rules:",
    `- 3 to ${LABEL_MAX_COUNT} labels when possible.`,
    "- 1 to 4 words per label.",
    "- Prefer thematic tags (e.g., Transit, Childcare burden, School access, Housing cost, Civic trust).",
    "- No explanation, no markdown.",
    "Entry:",
    entryText,
  ].join("\n");

  console.info("[one-voice][server] Claude label request starting", {
    model: CLAUDE_MODEL,
    chars: entryText.length,
  });

  const res = await fetch(CLAUDE_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: 220,
      temperature: 0.2,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  console.info("[one-voice][server] Claude label response received", {
    ok: res.ok,
    status: res.status,
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn("[one-voice][server] Claude non-OK response body", { status: res.status, body: errText });
    return [];
  }
  const payload = (await res.json()) as { content?: Array<{ type?: string; text?: string }> };
  const text = payload?.content?.filter(part => part?.type === "text").map(part => part.text ?? "").join("\n").trim() ?? "";
  console.info("[one-voice][server] Claude response text", { text });
  if (!text) {
    console.info("[one-voice][server] Claude returned empty text content.");
    return [];
  }

  const labels = parseClaudeLabelJson(text);
  console.info("[one-voice][server] Claude labels parsed", { count: labels.length, labels });
  return labels;
}

async function listGeminiGenerateContentModels(apiKey: string): Promise<string[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
  try {
    const res = await fetch(url);
    if (!res.ok) {
      const body = await res.text();
      console.warn("[one-voice][server] Gemini ListModels failed", { status: res.status, body });
      return [];
    }

    const payload = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };

    const models = (payload.models ?? [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => (m.name ?? "").replace(/^models\//, "").trim())
      .filter((name) => !!name && !/tts|audio/i.test(name));

    console.info("[one-voice][server] Gemini ListModels candidates", { count: models.length, models });
    return models;
  } catch (err) {
    console.warn("[one-voice][server] Gemini ListModels error", { err });
    return [];
  }
}

// ---- Feed Check (public/visualizations/feed-check.html) ----
const FEED_CHECK_MODEL = process.env.FEED_CHECK_MODEL ?? CLAUDE_MODEL;
const FEED_CHECK_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const FEED_CHECK_MAX_TRANSCRIPT_CHARS = 6000;
const FEED_CHECK_LABELS = ["organic", "coordinated", "fake_news", "designed_news", "unclear"] as const;
const FEED_CHECK_OVERALL = [...FEED_CHECK_LABELS, "mixed"] as const;
const FEED_CHECK_PROMPT = [
  "You are a media-forensics assistant on a verification desk. You are given a recommendations feed (suggested posts, trending items, \"for you\" videos). Read every visible item and classify it as exactly one of:",
  "- organic: ordinary posts by people acting on their own; varied wording and timing.",
  "- coordinated: inauthentic amplification. Signs include near-identical wording across accounts, new or auto-named accounts (word_1234), posts at the same moment, hashtag flooding, and copy-paste replies.",
  "- fake_news: false or fabricated claims presented as fact. Signs include lookalike or impostor sources (.com.co, typo handles), no checkable source, miracle or outrage claims, \"share before deleted\", and signs of doctored media.",
  "- designed_news: real but staged or timed for coverage. Examples include PR stunts, sponsored or promoted posts, invented \"national days\", launches, photo-ops, and commissioned surveys.",
  "- unclear: not enough to tell.",
  "An item can look both coordinated and false; choose the label that best explains why it is in the feed, and mention the other in signals.",
  "Do not identify real private people from faces or guess identities. Paraphrase items briefly; do not copy long text.",
  "If the input is not a feed, set overall to \"unclear\" and say so in summary.",
  "Return ONLY JSON in this shape:",
  '{"overall":"organic|coordinated|fake_news|designed_news|mixed|unclear","confidence":0-100,"summary":"1-2 plain sentences","items":[{"text":"short paraphrase, max 90 chars","source":"account or outlet if visible, else empty","label":"organic|coordinated|fake_news|designed_news|unclear","confidence":0-100,"signals":["short reason"]}],"patterns":["cross-item pattern"],"caveats":"1-2 sentences on what can\'t be known from this alone"}',
].join("\n");

type FeedCheckItem = { text: string; source: string; label: string; confidence: number; signals: string[] };
type FeedCheckResult = {
  overall: string;
  confidence: number;
  summary: string;
  items: FeedCheckItem[];
  patterns: string[];
  caveats: string;
};

function clampPercent(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 0;
}

function shortText(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function stringList(value: unknown, maxItems: number, maxChars: number): string[] {
  return Array.isArray(value) ? value.map(v => shortText(v, maxChars)).filter(Boolean).slice(0, maxItems) : [];
}

function sanitizeFeedCheck(raw: unknown): FeedCheckResult {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const overall = (FEED_CHECK_OVERALL as readonly string[]).includes(r.overall as string) ? (r.overall as string) : "unclear";
  const items = Array.isArray(r.items) ? r.items.slice(0, 40) : [];
  return {
    overall,
    confidence: clampPercent(r.confidence),
    summary: shortText(r.summary, 600),
    items: items.map(item => {
      const it = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        text: shortText(it.text, 160),
        source: shortText(it.source, 120),
        label: (FEED_CHECK_LABELS as readonly string[]).includes(it.label as string) ? (it.label as string) : "unclear",
        confidence: clampPercent(it.confidence),
        signals: stringList(it.signals, 6, 160),
      };
    }),
    patterns: stringList(r.patterns, 8, 240),
    caveats: shortText(r.caveats, 600),
  };
}

function parseFeedCheckImage(input: unknown): { mediaType: string; data: string } | null {
  if (typeof input !== "string") return null;
  const match = input.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  if (Math.floor((match[2].length * 3) / 4) > FEED_CHECK_MAX_IMAGE_BYTES) return null;
  return { mediaType: match[1], data: match[2] };
}

async function runFeedCheck(content: unknown[]): Promise<FeedCheckResult | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  const res = await fetch(CLAUDE_API_URL, {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model: FEED_CHECK_MODEL,
      max_tokens: 2000,
      temperature: 0.2,
      messages: [{ role: "user", content }],
    }),
  });
  if (!res.ok) {
    console.warn("[feed-check] Claude non-OK response", { status: res.status, body: (await res.text()).slice(0, 500) });
    throw new Error("upstream");
  }
  const payload = (await res.json()) as { content?: Array<{ type?: string; text?: string }> };
  const text = payload?.content?.filter(p => p?.type === "text").map(p => p.text ?? "").join("\n") ?? "";
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("unparseable");
  return sanitizeFeedCheck(JSON.parse(text.slice(start, end + 1)));
}

async function generateGeminiLabels(entryText: string): Promise<string[]> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.warn("[one-voice][server] GEMINI_API_KEY not set; returning empty labels.");
    return [];
  }

  const prompt = [
    "You extract concise civic/social labels from one personal journal entry.",
    "Return ONLY JSON in this shape: {\"labels\":[\"...\"]}.",
    "Rules:",
    `- 3 to ${LABEL_MAX_COUNT} labels when possible.`,
    "- 1 to 4 words per label.",
    "- Prefer thematic tags (e.g., Transit, Childcare burden, School access, Housing cost, Civic trust).",
    "- No explanation, no markdown.",
    "Entry:",
    entryText,
  ].join("\n");

  const normalizeModel = (m: string) => m.trim().replace(/^models\//, "");
  const preferred = normalizeModel(GEMINI_MODEL);
  const discovered = await listGeminiGenerateContentModels(apiKey);
  const modelCandidates = Array.from(new Set([
    preferred,
    ...discovered,
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-1.5-flash",
  ])).filter((name) => !!name && !/tts|audio/i.test(name));

  console.info("[one-voice][server] Gemini model candidates to try", { modelCandidates });

  for (const model of modelCandidates) {
    const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    console.info("[one-voice][server] Gemini label request starting", {
      model,
      chars: entryText.length,
    });

    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 220,
        },
        contents: [{
          role: "user",
          parts: [{ text: prompt }],
        }],
      }),
    });

    console.info("[one-voice][server] Gemini label response received", {
      model,
      ok: res.ok,
      status: res.status,
    });

    if (!res.ok) {
      const errText = await res.text();
      console.warn("[one-voice][server] Gemini non-OK response body", { model, status: res.status, body: errText });
      if (res.status === 404) continue;
      return [];
    }

    const payload = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = payload?.candidates?.[0]?.content?.parts?.map(part => part?.text ?? "").join("\n").trim() ?? "";
    console.info("[one-voice][server] Gemini response text", { model, text });
    if (!text) {
      console.info("[one-voice][server] Gemini returned empty text content.", { model });
      return [];
    }

    const labels = parseClaudeLabelJson(text);
    console.info("[one-voice][server] Gemini labels parsed", { model, count: labels.length, labels });
    return labels;
  }

  return [];
}

async function generateOpenAILabels(entryText: string): Promise<string[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.warn("[one-voice][server] OPENAI_API_KEY not set; returning empty labels.");
    return [];
  }

  const prompt = [
    "You extract concise civic/social labels from one personal journal entry.",
    "Return ONLY JSON in this shape: {\"labels\":[\"...\"]}.",
    "Rules:",
    `- 3 to ${LABEL_MAX_COUNT} labels when possible.`,
    "- 1 to 4 words per label.",
    "- Prefer thematic tags (e.g., Transit, Childcare burden, School access, Housing cost, Civic trust).",
    "- No explanation, no markdown.",
    "Entry:",
    entryText,
  ].join("\n");

  console.info("[one-voice][server] OpenAI label request starting", {
    model: OPENAI_MODEL,
    chars: entryText.length,
  });

  const res = await fetch(OPENAI_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: OPENAI_MODEL,
      temperature: 0.2,
      max_output_tokens: 220,
      input: prompt,
    }),
  });

  console.info("[one-voice][server] OpenAI label response received", {
    ok: res.ok,
    status: res.status,
  });

  if (!res.ok) {
    const errText = await res.text();
    console.warn("[one-voice][server] OpenAI non-OK response body", { status: res.status, body: errText });
    return [];
  }

  const payload = (await res.json()) as {
    output_text?: string;
    output?: Array<{ content?: Array<{ type?: string; text?: string }> }>;
  };
  const text = (
    payload.output_text ??
    payload.output?.flatMap((o) => o.content ?? []).filter((c) => c?.type === "output_text").map((c) => c.text ?? "").join("\n") ??
    ""
  ).trim();

  console.info("[one-voice][server] OpenAI response text", { text });
  if (!text) {
    console.info("[one-voice][server] OpenAI returned empty text content.");
    return [];
  }

  const labels = parseClaudeLabelJson(text);
  console.info("[one-voice][server] OpenAI labels parsed", { count: labels.length, labels });
  return labels;
}

function isPoliticsLawVisualization(path: string): boolean {
  const normalized = path.toLowerCase();
  return POLITICS_LAW_KEYWORDS.some((keyword) => normalized.includes(keyword));
}

function compareVisualizationPaths(a: string, b: string): number {
  const aIsPoliticsLaw = isPoliticsLawVisualization(a);
  const bIsPoliticsLaw = isPoliticsLawVisualization(b);

  // Keep politics/law works contiguous by assigning them a lower group weight.
  if (aIsPoliticsLaw !== bIsPoliticsLaw) {
    return aIsPoliticsLaw ? -1 : 1;
  }

  return a.localeCompare(b, undefined, { sensitivity: "base" });
}

async function walkVisualizationFiles(dirPath: string, urlPrefix = ""): Promise<string[]> {
  const entries = await readdir(dirPath, { withFileTypes: true });
  const paths: string[] = [];

  for (const entry of entries) {
    const nextFsPath = join(dirPath, entry.name);
    const nextUrlPath = urlPrefix ? `${urlPrefix}/${entry.name}` : entry.name;

    if (entry.isDirectory()) {
      const nested = await walkVisualizationFiles(nextFsPath, nextUrlPath);
      paths.push(...nested);
      continue;
    }

    if (entry.isFile()) {
      paths.push(nextUrlPath);
    }
  }

  return paths;
}

async function listVisualizationFiles(): Promise<string[]> {
  const files = await walkVisualizationFiles(VISUALIZATIONS_DIR);
  // Supporting scripts, datasets and 3D meshes are not standalone paintings.
  return files.filter(file => /\.(html?|png|jpe?g|gif|webp|avif|svg)$/i.test(file)).sort(compareVisualizationPaths);
}

async function serveFile(req: Request, urlPath: string): Promise<Response | null> {
  const safe = normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(ROOT, safe);
  if (!filePath.startsWith(ROOT)) return null;
  const file = Bun.file(filePath);
  if (!(await file.exists())) return null;

  const headers = new Headers({
    "Content-Type": file.type,
    "Cache-Control": cacheControl(urlPath),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // These are public static files, never API responses. Opaque sandboxed
    // painting drafts need CORS to import the museum's local ES modules/assets.
    "Access-Control-Allow-Origin": "*",
    Vary: "Accept-Encoding",
  });
  if (urlPath === "/visualizations/aurora-karaoke.html" || urlPath === "/visualizations/voice-sorcerer.html" || urlPath === "/visualizations/rainbow-brain-incantation-lab.html" || urlPath === "/visualizations/symphonia-last-seraph.html" || urlPath === "/visualizations/disagreement-observatory.html" || urlPath === "/visualizations/living-pensieve.html" || urlPath === "/visualizations/sonic-water.html") {
    headers.set("Permissions-Policy", "microphone=(self)");
  }

  if (urlPath === "/visualizations/braindance-room-investigator.html" || urlPath === "/braindance/index.html") {
    headers.set("Permissions-Policy", "camera=(self), microphone=()");
  }

  const wantsGzip = (req.headers.get("accept-encoding") ?? "").includes("gzip");
  if (urlPath === "/bookmark-studio/index.html") {
    headers.set("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'");
    headers.set("Referrer-Policy", "no-referrer");
  }
  if (wantsGzip && COMPRESSIBLE.has(extname(filePath))) {
    const mtimeMs = file.lastModified;
    let gz = gzCache.get(filePath);
    if (!gz || gz.mtimeMs !== mtimeMs) {
      const packed = Bun.gzipSync(new Uint8Array(await file.arrayBuffer()));
      gz = {
        mtimeMs,
        body: packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength) as ArrayBuffer,
      };
      gzCache.set(filePath, gz);
    }
    headers.set("Content-Encoding", "gzip");
    return new Response(gz.body, { headers });
  }
  return new Response(file, { headers });
}

// World Conversation (public/visualizations/world-conversation/): a scheduled Claude task researches the
// day's news each morning and pushes one JSON file per day to the repo's world-conversation-data branch,
// so a new day shows up without a deploy. The server reads that branch (visitors make no third-party
// request), caches it briefly, and falls back to the copy bundled next to the page.
const WORLD_CONVERSATION_DATA_URL = (
  process.env.WORLD_CONVERSATION_DATA_URL ??
  "https://raw.githubusercontent.com/adnanwahab/digital_pensieve/world-conversation-data"
).replace(/\/+$/, "");
const WORLD_CONVERSATION_FILE = /^(index\.json|days\/\d{4}-\d{2}-\d{2}\.json)$/;
const worldConversationCache = new Map<string, { body: string; at: number }>();

async function worldConversationData(req: Request, name: string): Promise<Response> {
  if (!WORLD_CONVERSATION_FILE.test(name)) {
    return Response.json({ error: "not found" }, { status: 404, headers: apiHeaders() });
  }
  const isIndex = name === "index.json";
  const send = (body: string, source: string) =>
    new Response(body, {
      headers: {
        ...apiHeaders(isIndex ? "public, max-age=300" : "public, max-age=3600"),
        "Content-Type": "application/json; charset=utf-8",
        "X-Data-Source": source,
      },
    });
  const hit = worldConversationCache.get(name);
  if (hit && Date.now() - hit.at < (isIndex ? 10 : 360) * 60_000) return send(hit.body, "branch");
  if (WORLD_CONVERSATION_DATA_URL !== "off") {
    try {
      const res = await fetch(`${WORLD_CONVERSATION_DATA_URL}/${name}`, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const body = await res.text();
        JSON.parse(body); // never pass along a broken file
        worldConversationCache.set(name, { body, at: Date.now() });
        return send(body, "branch");
      }
    } catch {}
  }
  if (hit) return send(hit.body, "branch-stale");
  const bundled = await serveFile(req, `/visualizations/world-conversation/data/${name}`);
  if (bundled) {
    bundled.headers.set("X-Data-Source", "bundled");
    return bundled;
  }
  return Response.json({ error: "not found" }, { status: 404, headers: apiHeaders() });
}

const server = Bun.serve({
  port: PORT,
  hostname: "0.0.0.0",
  async fetch(req, server) {
    const url = new URL(req.url);
    const { pathname } = url;

    if (pathname === "/healthz") return new Response("ok\n");
    if ((req.method === "GET" || req.method === "HEAD") &&
        (pathname === "/warsong-gulch" || pathname === "/warsong-gulch/")) {
      return new Response(null, { status: 307, headers: {
        Location: "/visualizations/frostbanner-ridge.html" + url.search, ...apiHeaders()
      } });
    }
    if (pathname === "/staging/bookmarks" || pathname === "/staging/bookmarks/") {
      return (await serveFile(req, "/bookmark-studio/index.html")) ?? new Response("Not found", { status: 404 });
    }
    if (pathname === "/api/staging/bookmarks") return await bookmarks(req);
    if (pathname === "/karaoke" || pathname === "/karaoke/") {
      return new Response(null, { status: 307, headers: { Location: "/visualizations/aurora-karaoke.html", ...apiHeaders() } });
    }

    // The two-photo OpenAI endpoint is distinct from the GPU reconstruction
    // service and requires an explicit same-origin POST. Images are not logged.
    const braindanceSceneResponse = await braindanceOpenAI(req, { clientIp: clientIp(req, server) });
    if (braindanceSceneResponse) return braindanceSceneResponse;

    // Keep the voice game's paid API isolated from existing museum routes.
    const pensieveResponse = await livingPensieve(req, { clientIp: clientIp(req, server) });
    if (pensieveResponse) return pensieveResponse;
    const empressResponse = await empressCurator(req, { clientIp: clientIp(req, server) });
    if (empressResponse) return empressResponse;
    const swarmResponse = await echoSwarm(req, { clientIp: clientIp(req, server) });
    if (swarmResponse) return swarmResponse;
    const kantoResponse = await kantoVoice(req, { clientIp: clientIp(req, server) });
    if (kantoResponse) return kantoResponse;

    const battlegroundResponse = await battlegrounds(req, { clientIp: clientIp(req, server) });
    if (battlegroundResponse) return battlegroundResponse;

    // /api/edits*, /edits/<id>/file
    const editResponse = await edits.handle(req, url);
    if (editResponse) return editResponse;

    // /api/flirt-flow/token: LiveKit tokens for public/flirt-flow (keys stay server-side)
    const flirtFlowResponse = await handleFlirtFlowToken(req, url);
    if (flirtFlowResponse) return flirtFlowResponse;

    if (pathname === "/api/visualizations") {
      try {
        const files = await listVisualizationFiles();
        return Response.json(
          { files },
          {
            headers: apiHeaders(),
          }
        );
      } catch {
        return Response.json({ files: [] }, { status: 500, headers: apiHeaders() });
      }
    }

    if (pathname === "/api/ballot" && req.method === "GET") {
      const requestedArtwork = normalizeArtwork(url.searchParams.get("artwork"));
      if (url.searchParams.has("artwork") && !requestedArtwork) {
        return badRequest("Invalid artwork identifier.");
      }

      if (requestedArtwork) {
        const entry = ballotStore.get(requestedArtwork) ?? { artwork: requestedArtwork, votes: 0, comments: [] };
        return Response.json({ entry: getBallotEntrySnapshot(entry) }, { headers: apiHeaders() });
      }

      return Response.json({ entries: ballotEntriesSorted() }, { headers: apiHeaders() });
    }

    if (pathname === "/api/ballot/vote" && req.method === "POST") {
      let payload: unknown;
      try {
        payload = await req.json();
      } catch {
        return badRequest("Expected JSON body.");
      }

      const artwork = normalizeArtwork((payload as { artwork?: unknown })?.artwork);
      if (!artwork) return badRequest("A valid artwork field is required.");

      const entry = getOrCreateBallotEntry(artwork);
      entry.votes += 1;

      return Response.json({ entry: getBallotEntrySnapshot(entry) }, { headers: apiHeaders() });
    }

    if (pathname === "/api/ballot/comment" && req.method === "POST") {
      let payload: unknown;
      try {
        payload = await req.json();
      } catch {
        return badRequest("Expected JSON body.");
      }

      const artwork = normalizeArtwork((payload as { artwork?: unknown })?.artwork);
      if (!artwork) return badRequest("A valid artwork field is required.");

      const text = normalizeComment((payload as { text?: unknown })?.text);
      if (!text) {
        return badRequest(`Comment text is required (max ${BALLOT_MAX_COMMENT_LENGTH} chars).`);
      }

      const author = normalizeAuthor((payload as { author?: unknown })?.author);
      const entry = getOrCreateBallotEntry(artwork);
      const comment: BallotComment = {
        id: crypto.randomUUID(),
        author,
        text,
        createdAt: new Date().toISOString(),
      };

      // "/edit …", "/add …", or a ticked "fork it" box turns the comment into a fork of the painting.
      let editError: string | undefined;
      const trigger = detectEditTrigger(text, (payload as { edit?: unknown })?.edit);
      if (trigger) {
        const parent = (payload as { parentEdit?: unknown })?.parentEdit;
        const result = edits.requestEdit({
          artwork,
          instruction: trigger.instruction,
          command: trigger.command,
          author,
          commentId: comment.id,
          parent: isEditId(parent) ? parent : null,
          ip: clientIp(req, server),
          origin: requestOrigin(req, url),
        });
        if (result.ok) comment.editId = result.edit.id;
        else editError = result.error;
      }

      entry.comments.push(comment);
      if (entry.comments.length > BALLOT_MAX_COMMENTS_PER_ARTWORK) {
        entry.comments.splice(0, entry.comments.length - BALLOT_MAX_COMMENTS_PER_ARTWORK);
      }

      return Response.json(
        { entry: getBallotEntrySnapshot(entry), comment: getBallotCommentSnapshot(comment), ...(editError ? { editError } : {}) },
        { headers: apiHeaders() }
      );
    }

    if (pathname === "/api/one-voice-labels" && req.method === "POST") {
      let payload: unknown;
      try {
        payload = await req.json();
      } catch {
        return badRequest("Expected JSON body.");
      }

      const entry = normalizeLabelInput((payload as { entry?: unknown })?.entry);
      if (!entry) return badRequest("A non-empty entry field is required.");

      try {
        const claudeLabels = await generateClaudeLabels(entry);
        if (claudeLabels.length) {
          return Response.json({ labels: claudeLabels, provider: "claude" }, { headers: apiHeaders("no-store") });
        }

        const geminiLabels = await generateGeminiLabels(entry);
        if (geminiLabels.length) {
          return Response.json({ labels: geminiLabels, provider: "gemini" }, { headers: apiHeaders("no-store") });
        }

        const openaiLabels = await generateOpenAILabels(entry);
        if (openaiLabels.length) {
          return Response.json({ labels: openaiLabels, provider: "openai" }, { headers: apiHeaders("no-store") });
        }

        return Response.json({ labels: [], provider: "none" }, { headers: apiHeaders("no-store") });
      } catch (err) {
        console.warn("[one-voice][server] Label generation failed across providers.", { err });
        return Response.json({ labels: [], provider: "error" }, { status: 502, headers: apiHeaders("no-store") });
      }
    }

    if (pathname === "/api/feed-check" && req.method === "POST") {
      const declared = Number(req.headers.get("content-length") ?? 0);
      if (declared > FEED_CHECK_MAX_IMAGE_BYTES * 1.4 + 20000) {
        return Response.json({ error: "That screenshot is too large. Keep it under 5 MB." }, { status: 413, headers: apiHeaders("no-store") });
      }
      let payload: unknown;
      try {
        payload = await req.json();
      } catch {
        return badRequest("Expected JSON body.");
      }
      const body = (payload ?? {}) as { image?: unknown; transcript?: unknown };
      let content: unknown[];
      if (body.image !== undefined) {
        const image = parseFeedCheckImage(body.image);
        if (!image) return badRequest("Send a PNG, JPEG, WebP or GIF screenshot under 5 MB.");
        content = [
          { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } },
          { type: "text", text: FEED_CHECK_PROMPT + "\n\nThe feed is in the attached screenshot." },
        ];
      } else if (typeof body.transcript === "string" && body.transcript.trim()) {
        content = [{ type: "text", text: FEED_CHECK_PROMPT + "\n\nFEED (text transcript):\n" + body.transcript.trim().slice(0, FEED_CHECK_MAX_TRANSCRIPT_CHARS) }];
      } else {
        return badRequest("Send an image or a transcript.");
      }
      try {
        const result = await runFeedCheck(content);
        if (!result) {
          return Response.json({ error: "Feed checks are not set up on this server yet." }, { status: 503, headers: apiHeaders("no-store") });
        }
        return Response.json({ result }, { headers: apiHeaders("no-store") });
      } catch (err) {
        console.warn("[feed-check] failed", { err: String(err) });
        return Response.json({ error: "Claude could not read this feed. Try again in a moment." }, { status: 502, headers: apiHeaders("no-store") });
      }
    }

    if (pathname === "/api/one-voice-latest-entry" && req.method === "GET") {
      try {
        const latest = await fetchDearCongressLatestEntryId();
        if (!latest) {
          return Response.json({ error: "latest entry not found" }, { status: 404, headers: apiHeaders("no-store") });
        }
        return Response.json(latest, { headers: apiHeaders("no-store") });
      } catch {
        return Response.json({ error: "latest entry lookup failed" }, { status: 502, headers: apiHeaders("no-store") });
      }
    }

    if (pathname === "/api/gallery-decorator/health" && req.method === "GET") {
      return Response.json(galleryDecoratorHealth(), { headers: apiHeaders("no-store") });
    }

    if (pathname === "/api/gallery-decorator" && req.method === "POST") {
      // Paid edits are same-origin JSON requests. In Fly, TLS terminates at the
      // edge; derive the external origin from server configuration, not caller
      // Origin or forwarded-host values. Local test servers use their own URL.
      let expectedOrigin: string;
      try {
        expectedOrigin = process.env.PUBLIC_BASE_URL
          ? new URL(process.env.PUBLIC_BASE_URL).origin
          : process.env.FLY_APP_NAME ? `https://${process.env.FLY_APP_NAME}.fly.dev` : url.origin;
      } catch {
        return Response.json({ error: "The museum's public origin is not configured correctly." }, { status: 503, headers: apiHeaders("no-store") });
      }
      const origin = req.headers.get("origin");
      if (origin !== expectedOrigin || req.headers.get("sec-fetch-site") === "cross-site") {
        return Response.json({ error: "Open the voice studio on this museum's own website to edit it." }, { status: 403, headers: apiHeaders("no-store") });
      }
      if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
        return Response.json({ error: "Expected a JSON command." }, { status: 415, headers: apiHeaders("no-store") });
      }
      let payload: any;
      try {
        const reader = req.body?.getReader();
        if (!reader) return badRequest("Expected JSON body.");
        const chunks: Uint8Array[] = []; let length = 0;
        while (true) {
          const { done, value } = await reader.read(); if (done) break;
          length += value.byteLength;
          if (length > 1_000_000) {
            await reader.cancel();
            return Response.json({ error: "This command draft is too large." }, { status: 413, headers: apiHeaders("no-store") });
          }
          chunks.push(value);
        }
        const bytes = new Uint8Array(length); let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
        payload = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        return badRequest("Expected JSON body.");
      }
      const command = typeof payload?.command === "string" ? payload.command.trim() : "";
      if (!command) return badRequest("Missing command.");
      try {
        const result = await decorateGallery(command, ROOT, payload.context);
        return Response.json(result, { headers: apiHeaders("no-store") });
      } catch (err) {
        const known = err instanceof GalleryDecoratorError;
        if (!known) console.warn("[gallery-decorator] unexpected planner failure");
        return Response.json({ error: known ? err.message : "The editing service could not finish this command. Your draft is kept.", code: known ? err.code : "planner_failed" }, { status: known ? err.status : 502, headers: apiHeaders("no-store") });
      }
    }

    if (pathname === "/api/gallery-decorator/save" && req.method === "POST") {
      return Response.json(
        { error: "Save or export your draft from Voice Studio. This endpoint does not publish production changes." },
        { status: 410, headers: apiHeaders("no-store") }
      );
    }

    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });

    // /edits opens the hall with the edits navigator; /edits/<id> walks to that fork and hangs it in place.
    if (pathname === "/edits" || pathname === "/edits/" || /^\/edits\/[a-z0-9-]+\/?$/.test(pathname)) {
      return (await serveFile(req, "/mueseum-mode/index.html")) ?? new Response("Not found", { status: 404 });
    }
    if (/^\/edits\/[a-z0-9-]+\/compare\/?$/.test(pathname)) {
      return (await serveFile(req, "/mueseum-mode/edit-compare.html")) ?? new Response("Not found", { status: 404 });
    }

    if (pathname.startsWith("/api/world-conversation/")) {
      return worldConversationData(req, pathname.slice("/api/world-conversation/".length));
    }

    if (pathname === "/") {
      return (
        (await serveFile(req, "/mueseum-mode/index.html")) ??
        (await serveFile(req, "/index.html")) ??
        (await serveFile(req, "/petal-wind.html")) ??
        new Response("Not found", { status: 404 })
      );
    }

    const path = pathname.endsWith("/") ? pathname + "index.html" : pathname;
    return (
      (await serveFile(req, decodeURIComponent(path))) ??
      // Folder pages like /landing-page resolve to /landing-page/index.html without a trailing slash.
      (extname(path) ? null : await serveFile(req, decodeURIComponent(path) + "/index.html")) ??
      (extname(path)
        ? new Response("Not found", { status: 404 })
        : ((await serveFile(req, "/mueseum-mode/index.html")) ??
          (await serveFile(req, "/index.html")) ??
          (await serveFile(req, "/petal-wind.html")) ??
          new Response("Not found", { status: 404 })))
    );
  },
});

for (const name of ["ANTHROPIC_API_KEY", "GEMINI_API_KEY", "OPENAI_API_KEY"]) {
  console.log(`[one-voice][server] ${name}: ${process.env[name] ? "configured" : "missing"}`);
}
console.log(`[edits] ${edits.describe()}`);
console.log(`Petal Wind listening on http://${server.hostname}:${server.port}`);
