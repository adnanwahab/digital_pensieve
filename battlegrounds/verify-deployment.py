"""Compare the deployed exhibits to the checked-out merge, without using API secrets."""
import json
import pathlib
import time
import urllib.request

base = 'https://digital-pensieve.fly.dev'
files = ['voice-warsong-gulch.html', 'voice-arathi-basin.html']

def get(path):
    with urllib.request.urlopen(base + path, timeout=25) as response:
        return response.read()

for attempt in range(12):
    try:
        assert get('/healthz').strip() == b'ok', 'Museum health failed'
        for name in files:
            expected = pathlib.Path('public/visualizations', name).read_bytes()
            assert get('/visualizations/' + name) == expected, name + ' differs from the merged source'
        catalog = json.loads(get('/api/visualizations'))
        assert all(name in catalog.get('files', []) for name in files), 'A battleground is missing from the catalog'
        status = json.loads(get('/api/battlegrounds/health'))
        assert status.get('service') == 'battlegrounds', 'Backend route missing'
        assert isinstance(status.get('configured'), bool), 'Backend configuration status missing'
        assert status.get('maxRecordingSeconds') == 12, 'Backend configuration mismatch'
        print('Both battlegrounds, museum discovery and backend verified. Recorded voice configured:', status['configured'])
        break
    except Exception as error:
        if attempt == 11:
            raise
        print('Waiting for battleground rollout:', str(error))
        time.sleep(5)
