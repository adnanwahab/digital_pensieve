"""Verify deployed workspace bytes, museum discovery, and browser asset headers."""
import json
import pathlib
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
BASE = "https://digital-pensieve.fly.dev"
manifest = json.loads((ROOT / "public/pensieve-lab/offline-manifest.json").read_text())
paths = list(dict.fromkeys(manifest["assets"] + [
    "/pensieve-lab/sw.js", "/pensieve-lab/offline-manifest.json",
    "/visualizations/pensieve-terminal.html",
]))

def get(path):
    with urllib.request.urlopen(BASE + path, timeout=30) as response:
        return response.read(), response.headers

for attempt in range(12):
    try:
        assert get("/healthz")[0].strip() == b"ok", "Museum health check failed"
        catalog = json.loads(get("/api/visualizations")[0])
        assert "pensieve-terminal.html" in catalog.get("files", []), "Missing museum entry"
        for path in paths:
            filename = path + "index.html" if path.endswith("/") else path
            expected = (ROOT / "public" / filename.lstrip("/")).read_bytes()
            body, headers = get(path)
            assert body == expected, "Deployed bytes differ: " + path
            if path.endswith(".wasm"):
                assert "application/wasm" in headers.get("Content-Type", ""), "Incorrect Wasm MIME: " + path
            if path.startswith("/pensieve-lab/"):
                assert "no-cache" in headers.get("Cache-Control", ""), "Stale workspace cache policy: " + path
        museum, _ = get("/mueseum-mode/?painting=pensieve-terminal.html")
        assert museum == (ROOT / "public/mueseum-mode/index.html").read_bytes()
        print("Pensieve Terminal: museum entry, direct workspace, Wasm, SQLite, offline assets, and headers match deployed source.")
        break
    except Exception as error:
        if attempt == 11:
            raise
        print("Waiting for Pensieve Terminal rollout:", str(error))
        time.sleep(5)
