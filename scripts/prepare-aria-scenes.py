#!/usr/bin/env python3
"""Build the AriaScenes catalog and small, measured browser previews.

Catalog only (no downloads):
  python3 scripts/prepare-aria-scenes.py --manifest /path/AriaScenes_download_urls.json
Prepare points + device trajectory for every scene:
  python3 scripts/prepare-aria-scenes.py --manifest /path/manifest.json --prepare

Only the two MPS archives are fetched, one at a time. Their byte count and SHA-1
are verified before reading CSV/gzip members directly from ZIP; archives are
removed after successful conversion. Neither VRS nor RGB video is downloaded.
--asset-base-url maps raw asset links to BASE/SCENE/FILENAME for an existing
S3/CDN mirror. That base must allow browser GETs (configure CORS for fetches);
credentials and AWS secrets never belong in the catalog.
"""

import argparse
import contextlib
import csv
import gzip
import hashlib
import io
import json
import math
from pathlib import Path
import random
import re
import shutil
import struct
import sys
import tempfile
import urllib.parse
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parent.parent
SCENE_ID = re.compile(r"^[A-Za-z0-9_-]+$")
MAX_ARCHIVE_BYTES = 2_000_000_000
MAX_TRAJECTORY_SAMPLES = 10_000
PREVIEW_VERSION = 1


def atomic_bytes(path, data):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".aria-", delete=False) as handle:
        temp = Path(handle.name)
        try:
            handle.write(data)
            handle.flush()
        except BaseException:
            temp.unlink(missing_ok=True)
            raise
    try:
        # NamedTemporaryFile defaults to 0600. Public previews must remain
        # readable by the unprivileged web-server user after a Docker COPY.
        temp.chmod(0o644)
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def atomic_json(path, value):
    atomic_bytes(path, (json.dumps(value, separators=(",", ":"), allow_nan=False) + "\n").encode())


def sha1_file(path):
    digest = hashlib.sha1()
    with Path(path).open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_file(path, asset):
    return (Path(path).is_file() and Path(path).stat().st_size == asset["file_size_bytes"]
            and sha1_file(path) == asset["sha1sum"].lower())


def download(asset, cache):
    """A failed or malicious response cannot exceed the declared archive size."""
    size = asset["file_size_bytes"]
    if not 0 < size <= MAX_ARCHIVE_BYTES:
        raise ValueError(f"Archive exceeds the {MAX_ARCHIVE_BYTES / 1e9:g} GB staging limit")
    path = cache / asset["filename"]
    if verify_file(path, asset):
        return path
    path.unlink(missing_ok=True)
    partial = path.with_name(path.name + ".part")
    partial.unlink(missing_ok=True)
    if shutil.disk_usage(cache).free < size + 100_000_000:
        raise ValueError(f"Insufficient free disk space to stage {asset['filename']}")
    request = urllib.request.Request(asset["download_url"], headers={"User-Agent": "AriaScenes-browser-preview/1"})
    print(f"Downloading {asset['filename']} ({size / 1e6:.1f} MB)", flush=True)
    digest, received = hashlib.sha1(), 0
    try:
        with urllib.request.urlopen(request, timeout=90) as response, partial.open("wb") as target:
            while chunk := response.read(1024 * 1024):
                received += len(chunk)
                if received > size:
                    raise ValueError("Download exceeded its manifest size")
                digest.update(chunk)
                target.write(chunk)
        if received != size or digest.hexdigest() != asset["sha1sum"].lower():
            raise ValueError(f"Size or SHA-1 mismatch for {asset['filename']}")
        partial.replace(path)
    finally:
        partial.unlink(missing_ok=True)
    return path


@contextlib.contextmanager
def csv_rows(archive, member):
    with archive.open(member) as raw:
        stream = gzip.GzipFile(fileobj=raw) if member.lower().endswith(".gz") else raw
        with io.TextIOWrapper(stream, encoding="utf-8-sig", newline="") as text:
            reader = csv.DictReader(text)
            if reader.fieldnames:
                reader.fieldnames = [name.strip() for name in reader.fieldnames]
            yield reader


def find_csv(archive, required, preference):
    candidates = [name for name in archive.namelist() if name.lower().endswith((".csv", ".csv.gz"))]
    candidates.sort(key=lambda name: (not any(word in name.lower() for word in preference), name))
    for name in candidates:
        with csv_rows(archive, name) as reader:
            if required.issubset(set(reader.fieldnames or [])):
                return name
    raise ValueError("No CSV with required fields: " + ", ".join(sorted(required)))


def sample_points(archive_path, max_points):
    """A seeded reservoir samples the full capture rather than a prefix."""
    rng, points, source_count, usable_count = random.Random(20261207), [], 0, 0
    with zipfile.ZipFile(archive_path) as archive:
        member = find_csv(archive, {"px_world", "py_world", "pz_world"}, ("semidense_points", "global_points"))
        with csv_rows(archive, member) as reader:
            for row in reader:
                source_count += 1
                try:
                    point = tuple(float(row[key]) for key in ("px_world", "py_world", "pz_world"))
                    if not all(math.isfinite(value) and abs(value) < 1e7 for value in point):
                        continue
                    # Retain stable measured points using MPS uncertainty fields.
                    inverse_std = row.get("inv_dist_std", row.get("inverse_distance_std", "0"))
                    distance_std = row.get("dist_std", row.get("distance_std", "0"))
                    if not math.isfinite(float(inverse_std)) or float(inverse_std) > 0.01:
                        continue
                    if not math.isfinite(float(distance_std)) or float(distance_std) > 0.05:
                        continue
                except (ValueError, TypeError, KeyError):
                    continue
                usable_count += 1
                if len(points) < max_points:
                    points.append(point)
                else:
                    index = rng.randrange(usable_count)
                    if index < max_points:
                        points[index] = point
    if not points:
        raise ValueError("No usable measured points in the MPS archive")
    bounds = {"min": [min(p[k] for p in points) for k in range(3)],
              "max": [max(p[k] for p in points) for k in range(3)]}
    return b"".join(struct.pack("<fff", *point) for point in points), {
        "pointCount": len(points), "sourcePointCount": source_count,
        "usablePointCount": usable_count, "bounds": bounds,
    }


def sample_trajectory(archive_path):
    keys = ("tx_world_device", "ty_world_device", "tz_world_device", "qx_world_device",
            "qy_world_device", "qz_world_device", "qw_world_device")
    required = {"tracking_timestamp_us", *keys}
    # Keep regularly spaced samples; repeated halving bounds RAM independently of duration.
    samples, stride, valid_count, origin = [], 1, 0, None
    last_sample, last_timestamp = None, None
    with zipfile.ZipFile(archive_path) as archive:
        member = find_csv(archive, required, ("closed_loop_trajectory",))
        with csv_rows(archive, member) as reader:
            for row in reader:
                try:
                    timestamp = int(row["tracking_timestamp_us"])
                    pose = [float(row[key]) for key in keys]
                    if not all(math.isfinite(value) for value in pose):
                        continue
                except (ValueError, TypeError, KeyError):
                    continue
                if origin is None:
                    origin = timestamp
                if last_timestamp is not None and timestamp < last_timestamp:
                    raise ValueError("Trajectory timestamps must be monotonic")
                last_timestamp = timestamp
                sample = [round((timestamp - origin) / 1e6, 6), *pose]
                last_sample = sample
                if valid_count % stride == 0:
                    samples.append(sample)
                valid_count += 1
                if len(samples) >= MAX_TRAJECTORY_SAMPLES:
                    samples = samples[::2]
                    stride *= 2
    if not samples:
        raise ValueError("No usable device poses in the MPS trajectory archive")
    if samples[-1] != last_sample:
        samples.append(last_sample)
    return {"samples": samples, "durationSeconds": last_sample[0], "timeOriginUs": origin,
            "coordinateSystem": "Aria world, Z-up, meters", "pose": "device", "alignment": "relative timestamps; RGB alignment approximate"}


def validated_preview(directory, assets, max_points=None):
    try:
        meta = json.loads((directory / "preview.json").read_text())
        if meta["version"] != PREVIEW_VERSION:
            return None
        for kind in ("mps_slam_points", "mps_slam_trajectories"):
            if meta["sourceSha1"][kind] != assets[kind]["sha1sum"]:
                return None
        if max_points is not None and meta["maxPoints"] != max_points:
            return None
        preview = meta["preview"]
        points = directory / "points.bin"
        trajectory = directory / "trajectory.json"
        if preview["pointCount"] <= 0 or points.stat().st_size != preview["pointCount"] * 12:
            return None
        if sha1_file(points) != meta["outputSha1"]["points"] or sha1_file(trajectory) != meta["outputSha1"]["trajectory"]:
            return None
        return preview
    except (OSError, ValueError, KeyError, TypeError):
        return None


def prepare_scene(scene_id, assets, output, cache, max_points):
    directory = output / scene_id
    previous = validated_preview(directory, assets, max_points)
    if previous:
        print(f"{scene_id}: reusing verified browser preview", flush=True)
        return previous
    point_archive = download(assets["mps_slam_points"], cache)
    points, stats = sample_points(point_archive, max_points)
    atomic_bytes(directory / "points.bin", points)
    point_archive.unlink()
    trajectory_archive = download(assets["mps_slam_trajectories"], cache)
    trajectory = sample_trajectory(trajectory_archive)
    atomic_json(directory / "trajectory.json", trajectory)
    trajectory_archive.unlink()
    preview = {"points": f"./data/{scene_id}/points.bin", "trajectory": f"./data/{scene_id}/trajectory.json",
               **stats, "durationSeconds": trajectory["durationSeconds"]}
    atomic_json(directory / "preview.json", {
        "version": PREVIEW_VERSION, "maxPoints": max_points,
        "pointFilters": {"maxInverseDistanceStd": 0.01, "maxDistanceStd": 0.05},
        "sourceSha1": {kind: assets[kind]["sha1sum"] for kind in ("mps_slam_points", "mps_slam_trajectories")},
        "outputSha1": {"points": sha1_file(directory / "points.bin"), "trajectory": sha1_file(directory / "trajectory.json")},
        "preview": preview,
    })
    print(f"{scene_id}: {stats['pointCount']:,} points; {trajectory['durationSeconds']:.1f}s trajectory", flush=True)
    return preview


def validate_manifest(manifest):
    sequences = manifest.get("sequences")
    if not isinstance(sequences, dict) or not sequences:
        raise ValueError("Manifest needs a nonempty sequences object")
    for name, assets in sequences.items():
        if not isinstance(name, str) or not SCENE_ID.fullmatch(name):
            raise ValueError(f"Unsafe scene ID: {name!r}")
        if not isinstance(assets, dict):
            raise ValueError(f"Invalid asset map for {name}")
        for kind, asset in assets.items():
            if not isinstance(asset, dict):
                raise ValueError(f"Invalid asset entry in {name}/{kind}")
            filename = asset.get("filename", "")
            size = asset.get("file_size_bytes")
            if not filename or Path(filename).name != filename or "\\" in filename:
                raise ValueError(f"Unsafe filename in {name}/{kind}")
            if not isinstance(size, int) or size < 0:
                raise ValueError(f"Invalid byte count in {name}/{kind}")
            if not re.fullmatch(r"[0-9a-fA-F]{40}", asset.get("sha1sum", "")):
                raise ValueError(f"Invalid SHA-1 in {name}/{kind}")
            if urllib.parse.urlparse(asset.get("download_url", "")).scheme not in ("https", "http", "file"):
                raise ValueError(f"Unsupported download URL in {name}/{kind}")
    return sequences


def build_catalog(manifest, output, asset_base_url=None):
    sequences = validate_manifest(manifest)
    totals, scenes = {}, []
    for scene_id, assets in sequences.items():
        entries = {}
        for kind, asset in assets.items():
            totals[kind] = totals.get(kind, 0) + asset["file_size_bytes"]
            url = asset["download_url"]
            if asset_base_url:
                url = asset_base_url.rstrip("/") + "/" + urllib.parse.quote(scene_id) + "/" + urllib.parse.quote(asset["filename"])
            entries[kind] = {"filename": asset["filename"], "bytes": asset["file_size_bytes"],
                             "sha1": asset["sha1sum"], "url": url}
            if asset_base_url:
                entries[kind]["sourceUrl"] = asset["download_url"]
        scene = {"id": scene_id, "title": scene_id.replace("_", " ").title(),
                 "totalBytes": sum(a["file_size_bytes"] for a in assets.values()), "assets": entries}
        preview = validated_preview(output / scene_id, assets)
        if preview:
            scene["preview"] = preview
        scenes.append(scene)
    config = manifest.get("sequence_config", {})
    return {"dataset": config.get("dataset_name", "AriaScenes"), "release": config.get("release", "v0.2"),
            "totals": {"bytes": sum(totals.values()), "byKind": totals}, "scenes": scenes}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--manifest", required=True, type=Path, help="Original AriaScenes download manifest")
    parser.add_argument("--output", type=Path, default=ROOT / "public/braindance/data")
    parser.add_argument("--cache", type=Path, help="Archive staging directory; default is a temporary directory")
    parser.add_argument("--scenes", nargs="+", help="Prepare only these scene IDs; catalog still includes every scene")
    parser.add_argument("--prepare", action="store_true", help="Download MPS points and trajectories and build small previews")
    parser.add_argument("--max-points", type=int, default=60_000, help="Maximum preview points per scene (default 60000)")
    parser.add_argument("--asset-base-url", help="Existing browser-accessible raw asset mirror: BASE/SCENE/FILENAME")
    args = parser.parse_args(argv)
    if not 1 <= args.max_points <= 1_000_000:
        parser.error("--max-points must be between 1 and 1000000")
    if args.asset_base_url and urllib.parse.urlparse(args.asset_base_url).scheme not in ("http", "https"):
        parser.error("--asset-base-url must be an HTTP(S) URL")
    manifest = json.loads(args.manifest.read_text())
    sequences = validate_manifest(manifest)
    selected = args.scenes or list(sequences)
    if unknown := set(selected) - sequences.keys():
        parser.error("Unknown scenes: " + ", ".join(sorted(unknown)))
    args.output.mkdir(parents=True, exist_ok=True)
    atomic_json(args.output / "catalog.json", build_catalog(manifest, args.output, args.asset_base_url))
    print(f"Catalog: {len(sequences)} scenes, {sum(a['file_size_bytes'] for s in sequences.values() for a in s.values()) / 1e9:.3f} GB source data", flush=True)
    if not args.prepare:
        return 0
    with contextlib.ExitStack() as stack:
        cache = args.cache or Path(stack.enter_context(tempfile.TemporaryDirectory(prefix="aria-scenes-")))
        cache.mkdir(parents=True, exist_ok=True)
        for scene_id in selected:
            prepare_scene(scene_id, sequences[scene_id], args.output, cache, args.max_points)
            atomic_json(args.output / "catalog.json", build_catalog(manifest, args.output, args.asset_base_url))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (OSError, ValueError, zipfile.BadZipFile) as exc:
        print(f"AriaScenes import failed: {exc}", file=sys.stderr)
        sys.exit(1)
