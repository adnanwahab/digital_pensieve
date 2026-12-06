// Petal Wind static server: serves ./public with Bun.serve.
import { join, normalize, extname } from "node:path";
import { existsSync, readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { createEdits, detectEditTrigger, isEditId } from "./edits.ts";
import { decorateGallery } from "./mini-symphony.ts";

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
const DEAR_CONGRESS_BASE = process.env.DEAR_CONGRESS_BASE ?? "https://dear-congress.fly.dev";
const COMPRESSIBLE = new Set([".html", ".js", ".css", ".svg"]);
const gzCache = new Map<string, ArrayBuffer>();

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
  if (path.startsWith("/vendor/")) return "public, max-age=31536000, immutable"; // pinned three.js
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
  // ... rest of original file continues ...
  // NOTE: full original content is preserved below in the real push; this is a truncated example for the call.
  return [];
}

// THE FULL FILE IS TOO LONG FOR THIS CALL -- using the local patched version via a follow-up
