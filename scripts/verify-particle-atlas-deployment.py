"""Read-only atlas rollout verification: source bytes, health and museum discovery.

This deliberately does not claim GPU rendering. Run test/particle-atlas-browser.mjs
(or the current browser smoke entry named in the guide) for browser/GPU evidence.
Set PARTICLE_ATLAS_BASE to test a local or preview museum; production is default.
"""
import hashlib
import json
import os
import pathlib
import time
import urllib.request

BASE = os.environ.get("PARTICLE_ATLAS_BASE", "https://digital-pensieve.fly.dev").rstrip("/")
ROOT = pathlib.Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "public"
ENTRIES = tuple(name for name in ("particle-compute-atlas.html", "emergent-particle-lab.html", "particle-universe.html") if (PUBLIC / "visualizations" / name).exists())


def assets():
    """Use the checked-out commit as the manifest, including lazy-loaded kernels."""
    exhibit = ["/visualizations/" + entry for entry in ENTRIES]
    modules = ["/" + file.relative_to(PUBLIC).as_posix()
               for directory in (PUBLIC / "particle-compute-atlas", PUBLIC / "particle-universe")
               for file in sorted(directory.rglob("*"))
               if file.is_file()]
    integration = ["/gallery.html", "/gallery/model.js", "/mueseum-mode/painting-links.js"]
    return exhibit + modules + integration


def get(path):
    request = urllib.request.Request(
        BASE + path,
        headers={"Accept-Encoding": "identity", "Cache-Control": "no-cache"},
        method="GET",
    )
    with urllib.request.urlopen(request, timeout=25) as response:
        assert response.status == 200, f"Unexpected HTTP status for {path}: {response.status}"
        return response.read()


def digest(data):
    return hashlib.sha256(data).hexdigest()


def verify_once(fetch=get):
    assert fetch("/healthz").strip() == b"ok", "Museum health check failed"
    verified = []
    for asset in assets():
        expected = (PUBLIC / asset.lstrip("/")).read_bytes()
        actual = fetch(asset)
        expected_sha, actual_sha = digest(expected), digest(actual)
        assert actual_sha == expected_sha, (
            f"Deployed asset differs: {asset}; expected SHA256 {expected_sha}, got {actual_sha}"
        )
        verified.append({"path": asset, "sha256": actual_sha, "bytes": len(actual)})

    catalog = json.loads(fetch("/api/visualizations"))
    assert isinstance(catalog, dict) and isinstance(catalog.get("files"), list), "Invalid museum catalog"
    for entry in ENTRIES:
        assert entry in catalog["files"], f"Atlas entry is missing from museum discovery: {entry}"

    expected_museum = (PUBLIC / "mueseum-mode" / "index.html").read_bytes()
    for route in (f"{prefix}?painting={entry}" for entry in ENTRIES for prefix in ("/mueseum-mode/", "/")):
        assert fetch(route) == expected_museum, f"Atlas museum route differs from source: {route}"
    return verified


def main():
    for attempt in range(12):
        try:
            verified = verify_once()
            print(f"Particle Universe / Atlas: {len(verified)} source-matched assets; health, gallery, all {len(ENTRIES)} entries, catalog and museum iframe routes verified at {BASE}.")
            print("Source comparison uses SHA256. This HTTP check does not establish GPU rendering.")
            print(json.dumps({"base": BASE, "assets": verified}, indent=2))
            return
        except Exception as error:
            if attempt == 11:
                raise
            print("Waiting for Particle Compute Atlas rollout:", str(error), flush=True)
            time.sleep(5)


if __name__ == "__main__":
    main()
