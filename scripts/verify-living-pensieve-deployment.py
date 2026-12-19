"""Read-only verification of the Living Pensieve rollout; never invokes paid AI."""
import json
import pathlib
import time
import urllib.request

BASE = "https://digital-pensieve.fly.dev"
ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = (
    "/visualizations/living-pensieve.html",
    "/living-pensieve/app.js",
    "/living-pensieve/particles.js",
    "/living-pensieve/shapes.js",
    "/living-pensieve/styles.css",
    "/living-pensieve/favicon.svg",
)


def get(path):
    request = urllib.request.Request(
        BASE + path,
        headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache"},
        method="GET",
    )
    with urllib.request.urlopen(request, timeout=20) as response:
        return response.read()


def verify_once(fetch=get):
    assert fetch("/healthz").strip() == b"ok", "Museum health check failed"
    for asset in ASSETS:
        expected = (ROOT / "public" / asset.lstrip("/")).read_bytes()
        assert fetch(asset) == expected, f"Deployed asset differs from source: {asset}"

    catalog = json.loads(fetch("/api/visualizations"))
    assert isinstance(catalog, dict), "Invalid museum catalog"
    assert "living-pensieve.html" in catalog.get("files", []), "Living Pensieve is missing from the museum catalog"

    config = json.loads(fetch("/api/living-pensieve/config"))
    assert isinstance(config, dict), "Invalid Living Pensieve configuration"
    assert isinstance(config.get("aiEnabled"), bool), "Missing aiEnabled configuration flag"
    assert "model" in config and (config["model"] is None or isinstance(config["model"], str)), "Invalid AI model configuration"
    if config["aiEnabled"]:
        assert isinstance(config["model"], str) and config["model"].strip(), "Configured AI requires a model name"

    museum = fetch("/?painting=living-pensieve.html")
    expected_museum = (ROOT / "public" / "mueseum-mode" / "index.html").read_bytes()
    assert museum == expected_museum, "The permanent museum link did not serve the deployed museum viewer"
    return config


def main():
    for attempt in range(12):
        try:
            config = verify_once()
            print("Living Pensieve frontend, six local assets, catalog, museum link and configuration verified.")
            print("OpenAI configured:", config["aiEnabled"])
            if not config["aiEnabled"]:
                print("Guided controls remain available. Server OPENAI_API_KEY enables AI conversation.")
            return
        except Exception as error:
            if attempt == 11:
                raise
            print("Waiting for Living Pensieve rollout:", str(error), flush=True)
            time.sleep(5)


if __name__ == "__main__":
    main()
