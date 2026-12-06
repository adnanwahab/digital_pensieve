// Mini Symphony: one-thread agent for gallery decoration.
// Processes voice commands sequentially (one at a time) and proposes edits to gallery files.
// Save path creates a PR and auto-merges it via the GitHub token already used by edits.ts.

import { join } from "node:path";
import { readFileSync } from "node:fs";

const CLAUDE_API_URL = "https://api.anthropic.com/v1/messages";
const CLAUDE_MODEL = process.env.CLAUDE_MODEL ?? "claude-3-5-haiku-latest";

export type ProposedChange = {
  path: string;
  summary: string;
  find?: string;
  replace?: string;
  full?: string;
};

let queue: Promise<void> = Promise.resolve();
let busy = false;

function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn, fn);
  queue = next.then(() => {}, () => {});
  return next;
}

async function callClaude(prompt: string): Promise<string> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY not set");

  const res = await fetch(CLAUDE_API_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: 2000,
      temperature: 0.3,
      messages: [{ role: "user", content: prompt }],
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Claude error ${res.status}: ${body.slice(0, 200)}`);
  }

  const payload = (await res.json()) as { content?: Array<{ type?: string; text?: string }> };
  return payload?.content?.filter(p => p?.type === "text").map(p => p.text ?? "").join("\n").trim() ?? "";
}

function safeJson(text: string): any {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try { return JSON.parse(text.slice(start, end + 1)); } catch { return null; }
}

export async function decorateGallery(command: string, publicDir: string): Promise<{ summary: string; changes: ProposedChange[] }> {
  return enqueue(async () => {
    if (busy) throw new Error("Mini symphony is busy (one thread)");
    busy = true;
    try {
      // Read current gallery files for context (limited)
      const galleryJs = (() => { try { return readFileSync(join(publicDir, "gallery/gallery.js"), "utf8").slice(0, 3000); } catch { return ""; } })();
      const style = (() => { try { return readFileSync(join(publicDir, "gallery/style.css"), "utf8").slice(0, 2000); } catch { return ""; } })();
      const model = (() => { try { return readFileSync(join(publicDir, "gallery/model.js"), "utf8").slice(0, 2000); } catch { return ""; } })();

      const prompt = [
        "You are a gallery decorator agent for the Digital Pensieve museum.",
        "The user issued a voice command to change the gallery page (public/gallery.html, gallery.js, style.css, model.js).",
        "Return ONLY JSON: {\"summary\":\"one sentence\",\"changes\":[{\"path\":\"gallery/style.css\",\"summary\":\"...\",\"find\":\"exact text\",\"replace\":\"new text\"}]}",
        "Prefer small find/replace on existing files. Paths relative to public/.",
        "If adding CSS, use find/replace on style.css. Keep changes safe and reversible.",
        "Command:", command,
        "",
        "Current gallery.js excerpt:\n" + galleryJs,
        "Current style.css excerpt:\n" + style,
        "Current model.js excerpt:\n" + model,
      ].join("\n");

      const text = await callClaude(prompt);
      const parsed = safeJson(text);
      if (!parsed || !Array.isArray(parsed.changes)) {
        return { summary: "Could not parse agent response", changes: [] };
      }

      const changes: ProposedChange[] = parsed.changes
        .filter((c: any) => c && typeof c.path === "string")
        .map((c: any) => ({
          path: String(c.path),
          summary: String(c.summary || ""),
          find: typeof c.find === "string" ? c.find : undefined,
          replace: typeof c.replace === "string" ? c.replace : undefined,
          full: typeof c.full === "string" ? c.full : undefined,
        }));

      return { summary: String(parsed.summary || "Gallery decoration proposed"), changes };
    } finally {
      busy = false;
    }
  });
}

export function isBusy() { return busy; }
