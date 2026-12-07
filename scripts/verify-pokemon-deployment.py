"""Verify public assets and the no-cost configuration route after the Fly rollout."""
import json
import pathlib
import time
import urllib.request

BASE = 'https://digital-pensieve.fly.dev'
ROOT = pathlib.Path(__file__).resolve().parents[1]


def get(path):
    with urllib.request.urlopen(BASE + path, timeout=25) as response:
        return response.read()


for attempt in range(12):
    try:
        assert get('/healthz').strip() == b'ok', 'Museum health check failed'
        for path in [
            '/visualizations/pokemon-voice-particles.html', '/kanto-voice/app.js',
            '/kanto-voice/openai-voice.js', '/kanto-voice/voice.js',
            '/kanto-voice/particles.js', '/kanto-voice/data/pokemon.js',
            '/kanto-voice/style.css',
        ]:
            expected = (ROOT / 'public' / path.lstrip('/')).read_bytes()
            assert get(path) == expected, f'Deployed asset differs: {path}'
        catalog = json.loads(get('/api/visualizations'))
        assert 'pokemon-voice-particles.html' in catalog.get('files', []), 'Missing Pokémon museum entry'
        config = json.loads(get('/api/kanto-voice/config'))
        assert isinstance(config.get('configured'), bool), 'Missing voice configuration route'
        assert isinstance(config.get('accessCodeRequired'), bool), 'Invalid voice configuration'
        assert config.get('model') and config.get('maxAudioBytes') == 524288 and config.get('maxSeconds') == 8
        print('Pokémon frontend, full roster, museum entry and backend verified. OpenAI configured:', config['configured'])
        if not config['configured']:
            print('Browser voice and typing are ready. Set the server OPENAI_API_KEY to enable OpenAI transcription.')
        break
    except Exception as error:
        if attempt == 11:
            raise
        print('Waiting for Pokémon rollout:', str(error))
        time.sleep(5)
