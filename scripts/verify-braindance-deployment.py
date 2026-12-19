"""Verify the public Braindance release without camera access or paid GPU calls."""
import json
import pathlib
import time
import urllib.request

BASE = "https://digital-pensieve.fly.dev"
ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = (
    "/visualizations/braindance-room-investigator.html",
    "/braindance/index.html",
    "/braindance/app.js",
    "/braindance/viewer.js",
    "/braindance/cloud-client.js",
    "/braindance/cloud.css",
    "/braindance/styles.css",
    "/braindance/selection-client.js",
    "/braindance/selection-worker.js",
    "/braindance/depth-client.js",
    "/braindance/depth-worker.js",
    "/braindance/gpu-config.json",
    "/braindance/gpu-setup.html",
)


def get(path):
    request = urllib.request.Request(
        BASE + path,
        headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache"},
    )
    with urllib.request.urlopen(request, timeout=25) as response:
        return response.read()


def verify_once(fetch=get):
    assert fetch("/healthz").strip() == b"ok", "Museum health check failed"
    for asset in ASSETS:
        expected = (ROOT / "public" / asset.lstrip("/")).read_bytes()
        assert fetch(asset) == expected, f"Deployed asset differs from source: {asset}"
    catalog = json.loads(fetch("/api/visualizations"))
    assert "braindance-room-investigator.html" in catalog.get("files", []), "Missing museum painting"
    config = json.loads(fetch("/braindance/gpu-config.json"))
    assert config == {
        "authMode": "private-studio",
        "privateStudioUrl": "https://braindance-room-investigator.shel-bernstein123.chatgpt.site",
        "deploymentStatus": "private-studio",
    }, "Public exhibit must use the explicit private-studio handoff"
    expected_museum = (ROOT / "public/mueseum-mode/index.html").read_bytes()
    assert fetch("/?painting=braindance-room-investigator.html") == expected_museum, "Museum deep link is stale"
    assert fetch("/mueseum-mode/painting-links.js") == (ROOT / "public/mueseum-mode/painting-links.js").read_bytes(), "Camera permission helper is stale"


def main():
    for attempt in range(12):
        try:
            verify_once()
            print("Braindance exhibit, 12 supporting assets, catalog, museum link and private GPU handoff verified.")
            return
        except Exception as error:
            if attempt == 11:
                raise
            print("Waiting for Braindance rollout:", str(error), flush=True)
            time.sleep(5)


if __name__ == "__main__":
    main()
