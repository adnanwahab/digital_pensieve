import { createHash, timingSafeEqual } from 'node:crypto';
import { parseBookmarks, validDate } from '../public/bookmark-studio/model.js';

const MAX_BYTES = 2 * 1024 * 1024;
const digest = value => createHash('sha256').update(value).digest();

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
    ...headers,
  } });
}
const error = (status, message, headers) => json({ error: message }, status, headers);

// Bound decoded bytes too, including when GitHub omits Content-Length.
async function readNote(response) {
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body?.cancel();
    return null;
  }
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0, text = '';
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

export function createBookmarkHandler({ env = process.env, fetchImpl = fetch } = {}) {
  const repo = env.REFLECT_REPOSITORY?.trim() || '';
  const token = env.REFLECT_GITHUB_TOKEN?.trim() || '';
  const key = env.REFLECT_STAGING_KEY?.trim() || '';
  const configured = /^[a-z0-9-]+\/(?!\.{1,2}$)[a-z0-9_.-]+$/i.test(repo)
    && token && token !== key && /^[a-z0-9._~+/-]{32,}={0,2}$/i.test(key) && new Set(key).size >= 8;
  const expected = digest(`Bearer ${key}`);

  return async function handle(request) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/staging/bookmarks') return null;
    if (request.method !== 'GET') return error(405, 'Use GET.', { Allow: 'GET' });
    if (!configured) return error(503, 'GitHub sync is not configured.');
    if (!timingSafeEqual(expected, digest(request.headers.get('Authorization') || ''))) {
      return error(401, 'Check your staging key.', { 'WWW-Authenticate': 'Bearer' });
    }
    const date = url.searchParams.get('date');
    if (!date || !validDate(date) || [...url.searchParams].length !== 1) {
      return error(400, 'Supply one date in YYYY-MM-DD format.');
    }

    // The caller selects only a calendar day. Never follow a URL in a note,
    // forward a client header, or send a GitHub response body to the client.
    const endpoint = `https://api.github.com/repos/${repo}/contents/daily/${date}.md`;
    let markdown;
    try {
      const timeout = AbortSignal.timeout(10000);
      const response = await fetchImpl(endpoint, {
        headers: {
          Accept: 'application/vnd.github.raw+json',
          Authorization: `Bearer ${token}`,
          'User-Agent': 'Digital-Pensieve-Bookmark-Studio',
        },
        cache: 'no-store',
        redirect: 'error',
        signal: request.signal && AbortSignal.any ? AbortSignal.any([request.signal, timeout]) : timeout,
      });
      if (response.status !== 200) {
        await response.body?.cancel();
        if (response.status === 404) return error(404, 'No synced note found for this day. Check repository access.');
        return error(502, 'GitHub could not provide the daily note.');
      }
      markdown = await readNote(response);
      if (markdown === null) return error(413, 'Daily note exceeds 2 MiB.');
    } catch (cause) {
      if (cause?.name === 'TimeoutError') return error(504, 'GitHub timed out.');
      return error(502, 'Could not read the daily note from GitHub.');
    }
    try {
      return json({ date, bookmarks: parseBookmarks(markdown) });
    } catch (cause) {
      if (cause instanceof RangeError) return error(403, 'This note has private or unsupported frontmatter.');
      return error(422, 'Unable to parse the daily note.');
    }
  };
}

// Optional standalone Worker entry point (nodejs_compat). Route it only at
// the same-origin API path. The museum uses the named factory directly.
export default {
  async fetch(request, env) {
    return await createBookmarkHandler({ env })(request) ?? error(404, 'Not found.');
  },
};
