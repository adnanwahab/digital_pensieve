"""Run with python3 -m unittest discover -s test -p 'test_prepare_aria_scenes.py'."""
import gzip
import importlib.util
import json
from pathlib import Path
import struct
import tempfile
import unittest
import zipfile

SPEC = importlib.util.spec_from_file_location("aria", Path(__file__).resolve().parents[1] / "scripts/prepare-aria-scenes.py")
aria = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(aria)


class AriaImporterTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def archive(self, filename, member, text):
        path = self.root / filename
        data = text.encode()
        if member.endswith(".gz"):
            data = gzip.compress(data)
        with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
            archive.writestr(member, data)
        return {"filename": filename, "file_size_bytes": path.stat().st_size,
                "sha1sum": aria.sha1_file(path), "download_url": path.as_uri()}

    def fixture(self):
        point_rows = "uid,graph_uid,px_world,py_world,pz_world,inv_dist_std,dist_std\n"
        point_rows += "\n".join(f"{i},graph,{i},2,3,0.001,0.01" for i in range(200))
        point_rows += "\n999,graph,nan,2,3,0.001,0.01\n1000,graph,9999,2,3,0.1,0.01\n"
        trajectory_rows = "graph_uid,tracking_timestamp_us,tx_world_device,ty_world_device,tz_world_device,qx_world_device,qy_world_device,qz_world_device,qw_world_device\n"
        trajectory_rows += "\n".join(f"graph,{1000000 + i * 100000},1,2,3,0,0,0,1" for i in range(30))
        assets = {
            "mps_slam_points": self.archive("points.zip", "nested/semidense_points.csv.gz", point_rows),
            "mps_slam_trajectories": self.archive("trajectory.zip", "closed_loop_trajectory.csv", trajectory_rows),
        }
        return {"sequences": {"sunroom": assets}, "sequence_config": {"dataset_name": "AriaScenes", "release": "v0.2"}}

    def test_end_to_end_checksums_bounded_samples_and_refresh(self):
        manifest = self.fixture()
        path = self.root / "manifest.json"
        path.write_text(json.dumps(manifest))
        output, cache = self.root / "output", self.root / "cache"
        aria.main(["--manifest", str(path), "--output", str(output), "--cache", str(cache), "--prepare", "--max-points", "20"])
        catalog = json.loads((output / "catalog.json").read_text())
        scene = catalog["scenes"][0]
        self.assertEqual(scene["preview"]["pointCount"], 20)
        self.assertEqual(scene["preview"]["sourcePointCount"], 202)
        self.assertEqual(scene["preview"]["usablePointCount"], 200)
        self.assertEqual((output / "sunroom/points.bin").stat().st_size, 240)
        self.assertEqual((output / "sunroom/points.bin").stat().st_mode & 0o777, 0o644)
        self.assertEqual((output / "catalog.json").stat().st_mode & 0o777, 0o644)
        points = list(struct.iter_unpack("<fff", (output / "sunroom/points.bin").read_bytes()))
        self.assertGreater(max(point[0] for point in points), 150)
        self.assertLess(max(point[0] for point in points), 200)
        trajectory = json.loads((output / "sunroom/trajectory.json").read_text())
        self.assertEqual(trajectory["timeOriginUs"], 1000000)
        self.assertEqual(trajectory["durationSeconds"], 2.9)
        self.assertEqual(trajectory["samples"][0], [0.0, 1, 2, 3, 0, 0, 0, 1])
        self.assertEqual(list(cache.iterdir()), [])
        before = (output / "sunroom/points.bin").read_bytes()
        # URLs can be refreshed or moved to an S3/CDN mirror without preparing again.
        refreshed = aria.build_catalog(manifest, output, "https://assets.example.test/aria")
        self.assertIn("preview", refreshed["scenes"][0])
        self.assertEqual(refreshed["scenes"][0]["assets"]["mps_slam_points"]["url"], "https://assets.example.test/aria/sunroom/points.zip")
        self.assertEqual((output / "sunroom/points.bin").read_bytes(), before)
        self.assertEqual(refreshed["totals"]["bytes"], sum(refreshed["totals"]["byKind"].values()))
        (output / "sunroom/points.bin").write_bytes(b"x" * 240)
        self.assertNotIn("preview", aria.build_catalog(manifest, output)["scenes"][0])

    def test_checksum_mismatch_never_publishes_preview(self):
        manifest = self.fixture()
        asset = manifest["sequences"]["sunroom"]["mps_slam_points"]
        asset["sha1sum"] = "0" * 40
        cache = self.root / "cache"
        cache.mkdir()
        with self.assertRaisesRegex(ValueError, "SHA-1 mismatch"):
            aria.download(asset, cache)
        self.assertEqual(list(cache.iterdir()), [])

    def test_archive_size_limit_precedes_network(self):
        manifest = self.fixture()
        asset = manifest["sequences"]["sunroom"]["mps_slam_points"]
        asset["file_size_bytes"] = aria.MAX_ARCHIVE_BYTES + 1
        with self.assertRaisesRegex(ValueError, "staging limit"):
            aria.download(asset, self.root)

    def test_trajectory_samples_bound_memory_and_preserve_endpoints(self):
        header = "tracking_timestamp_us,tx_world_device,ty_world_device,tz_world_device,qx_world_device,qy_world_device,qz_world_device,qw_world_device\n"
        rows = header + "\n".join(f"{i * 1000},1,2,3,0,0,0,1" for i in range(30000))
        asset = self.archive("long.zip", "closed_loop_trajectory.csv", rows)
        trajectory = aria.sample_trajectory(self.root / asset["filename"])
        self.assertLessEqual(len(trajectory["samples"]), aria.MAX_TRAJECTORY_SAMPLES)
        self.assertEqual(trajectory["samples"][0][0], 0)
        self.assertEqual(trajectory["samples"][-1][0], 29.999)
        bad = self.archive("bad.zip", "closed_loop_trajectory.csv", header + "2,1,2,3,0,0,0,1\n1,1,2,3,0,0,0,1\n")
        with self.assertRaisesRegex(ValueError, "monotonic"):
            aria.sample_trajectory(self.root / bad["filename"])

    def test_manifest_paths_and_unknown_scenes_are_rejected(self):
        manifest = self.fixture()
        manifest["sequences"]["../escape"] = manifest["sequences"].pop("sunroom")
        with self.assertRaisesRegex(ValueError, "Unsafe scene ID"):
            aria.validate_manifest(manifest)


if __name__ == "__main__":
    unittest.main()
