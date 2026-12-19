"""Check the deployed Voice Studio and its no-cost health route against this commit.

No voice recordings, model calls, edits, or publication requests are made.
VOICE_DECORATOR_VERIFY_BASE may select a local/staging server for validation.
"""
import json
import os
import pathlib
import time
import urllib.request

BASE = os.environ.get('VOICE_DECORATOR_VERIFY_BASE', 'https://digital-pensieve.fly.dev').rstrip('/')
ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = [
    '/voice-agent-gallery-decorator.html',
    '/voice-decorator/app.js',
    '/voice-decorator/code-editor.js',
    '/voice-decorator/fork-view.js',
    '/voice-decorator/model.js',
    '/voice-decorator/style.css',
    '/voice-decorator/validation.js',
    '/mueseum-mode/index.html',
    '/mueseum-mode/painting-links.js',
    '/mueseum-mode/decorator-bridge.js',
]


def get(path):
    request = urllib.request.Request(BASE + path, headers={'Cache-Control': 'no-cache', 'Accept-Encoding': 'identity'})
    with urllib.request.urlopen(request, timeout=25) as response:
        return response.read(), response.headers


def verify():
    health, _ = get('/healthz')
    assert health.strip() == b'ok', 'Museum health check failed'
    for path in ASSETS:
        body, headers = get(path)
        expected = (ROOT / 'public' / path.lstrip('/')).read_bytes()
        assert body == expected, f'Deployed Voice Studio asset differs: {path}'
        assert headers.get('Cache-Control') == 'no-cache', f'Stale-cache policy on {path}'
        assert headers.get('Access-Control-Allow-Origin') == '*', f'Sandboxed module access missing on {path}'
    raw, headers = get('/api/gallery-decorator/health')
    config = json.loads(raw)
    assert isinstance(config.get('configured'), bool), 'Missing decorator configuration route'
    assert isinstance(config.get('codeDrafts'), bool), 'Missing code-draft capability'
    assert config.get('publishing') is False, 'Unexpected publication capability'
    assert isinstance(config.get('themes'), list) and 'warm' in config['themes'], 'Missing live themes'
    assert headers.get('Cache-Control') == 'no-store', 'Decorator health must not be cached'
    assert headers.get('Access-Control-Allow-Origin') is None, 'Static asset CORS must not apply to API responses'
    print(f'Voice Studio HTML, {len(ASSETS) - 1} supporting assets, iframe bridge, cache headers and backend verified. AI configured: {config["configured"]}.')
    if not config['configured']:
        print('Local commands are ready. AI drafts need a server OPENAI_API_KEY or ANTHROPIC_API_KEY.')


if __name__ == '__main__':
    for attempt in range(12):
        try:
            verify()
            break
        except Exception as error:
            if attempt == 11:
                raise
            print('Waiting for Voice Studio rollout:', str(error), flush=True)
            time.sleep(5)
