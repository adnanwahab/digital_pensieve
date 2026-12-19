#!/usr/bin/env python3
"""Reconstruct exported Braindance images with a locally installed COLMAP.

Python 3.9+ and COLMAP are required. No Python packages or network service are
used. Sparse reconstruction runs on CPU; --dense additionally needs a compatible
GPU-enabled COLMAP build. Run --help for examples and options.
"""

import argparse
import json
import os
from pathlib import Path, PurePosixPath
import re
import shlex
import shutil
import signal
import stat
import struct
import subprocess
import sys
import zipfile


MAX_ARCHIVE_BYTES = 1024 * 1024 * 1024
MAX_TOTAL_BYTES = 1024 * 1024 * 1024
MAX_IMAGE_BYTES = 32 * 1024 * 1024
MAX_IMAGES = 500
MAX_ENTRIES = 3000
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


class ReconstructionError(Exception):
    """A failure that can be explained without a Python traceback."""


def inspect_archive(archive):
    """Validate all paths; select only flat image files under images/."""
    entries = archive.infolist()
    if len(entries) > MAX_ENTRIES:
        raise ReconstructionError(f"ZIP has more than {MAX_ENTRIES} entries.")
    images, seen, total = [], set(), 0
    for item in entries:
        name = item.filename
        parts = PurePosixPath(name).parts
        if (
            not name
            or name.startswith("/")
            or "\\" in name
            or ":" in name
            or ".." in parts
            or any(ord(char) < 32 for char in name)
        ):
            raise ReconstructionError(f"Unsafe ZIP entry path: {name!r}")
        mode = item.external_attr >> 16
        kind = stat.S_IFMT(mode)
        if kind not in (0, stat.S_IFREG, stat.S_IFDIR):
            raise ReconstructionError(f"Links/special files are not accepted: {name!r}")
        key = name.casefold().rstrip("/")
        if key in seen:
            raise ReconstructionError(f"Duplicate ZIP entry: {name!r}")
        seen.add(key)
        if item.flag_bits & 1:
            raise ReconstructionError("Encrypted ZIPs are not supported.")
        total += item.file_size
        if total > MAX_TOTAL_BYTES:
            raise ReconstructionError("ZIP expands beyond the 1 GiB limit.")
        if item.is_dir():
            continue
        if len(parts) != 2 or parts[0] != "images":
            continue
        if PurePosixPath(name).suffix.lower() not in IMAGE_EXTENSIONS:
            continue
        if item.file_size <= 0 or item.file_size > MAX_IMAGE_BYTES:
            raise ReconstructionError(f"Image must be between 1 byte and 32 MiB: {name!r}")
        images.append(item)
    if not 3 <= len(images) <= MAX_IMAGES:
        raise ReconstructionError(
            f"Need 3–{MAX_IMAGES} images under images/. Found {len(images)}. "
            "Export a captured image set, not just a clue JSON file."
        )
    return sorted(images, key=lambda item: item.filename)


def extract_images(archive, entries, destination):
    """Write validated regular files only, without ZipFile.extract/extractall."""
    destination.mkdir()
    total = 0
    for item in entries:
        target = destination / PurePosixPath(item.filename).name
        with archive.open(item) as source, target.open("xb") as output:
            size = 0
            while True:
                chunk = source.read(1024 * 1024)
                if not chunk:
                    break
                if size == 0:
                    suffix = target.suffix.lower()
                    valid = (
                        (suffix in {".jpg", ".jpeg"} and chunk.startswith(b"\xff\xd8\xff"))
                        or (suffix == ".png" and chunk.startswith(b"\x89PNG\r\n\x1a\n"))
                        or (suffix == ".webp" and chunk[:4] == b"RIFF" and chunk[8:12] == b"WEBP")
                    )
                    if not valid:
                        raise ReconstructionError(f"Invalid image signature: {item.filename}")
                size += len(chunk)
                total += len(chunk)
                if size > MAX_IMAGE_BYTES or total > MAX_TOTAL_BYTES:
                    raise ReconstructionError("Extracted image data exceeds the size limit.")
                output.write(chunk)
            if size != item.file_size:
                raise ReconstructionError(f"Image size mismatch: {item.filename}")


class Colmap:
    def __init__(self, executable, output):
        self.executable = executable
        self.output = output
        self.environment = os.environ.copy()
        self.environment.setdefault("QT_QPA_PLATFORM", "offscreen")
        self.helps = {}
        self.step = 0

    def help(self, command):
        if command not in self.helps:
            try:
                result = subprocess.run(
                    [self.executable, command, "--help"],
                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                    text=True, errors="replace", timeout=30,
                    env=self.environment, check=False,
                )
            except (OSError, subprocess.TimeoutExpired) as error:
                raise ReconstructionError(f"Could not inspect COLMAP {command}: {error}") from error
            if result.returncode != 0:
                raise ReconstructionError(
                    f"COLMAP {command} --help failed (exit {result.returncode}).\n"
                    + result.stdout[-3000:]
                )
            self.helps[command] = result.stdout
        return self.helps[command]

    def option(self, command, candidates, required=True):
        help_text = self.help(command)
        for name in candidates:
            if re.search(r"--" + re.escape(name) + r"(?:\s|=|\])", help_text):
                return "--" + name
        if required:
            raise ReconstructionError(
                f"Installed COLMAP {command} does not advertise a supported option "
                f"({', '.join(candidates)}). Check its --help or update COLMAP."
            )
        return None

    def run(self, command, *arguments):
        self.step += 1
        argv = [self.executable, command, *map(str, arguments)]
        log = self.output / "logs" / f"{self.step:02d}-{command}.log"
        print("\n> " + shlex.join(argv), flush=True)
        with log.open("x", encoding="utf-8") as logfile:
            logfile.write(shlex.join(argv) + "\n")
            logfile.flush()
            try:
                process = subprocess.Popen(
                    argv, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                    text=True, errors="replace", env=self.environment,
                )
            except OSError as error:
                raise ReconstructionError(f"Cannot start COLMAP: {error}") from error
            try:
                for line in process.stdout:
                    print(line, end="", flush=True)
                    logfile.write(line)
                status = process.wait()
            except KeyboardInterrupt:
                process.send_signal(signal.SIGINT)
                try:
                    process.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    process.terminate()
                    try:
                        process.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait()
                raise
            finally:
                process.stdout.close()
            if status != 0:
                raise ReconstructionError(
                    f"COLMAP {command} failed (exit {status}). Read {log}."
                )


def model_count(folder, stem):
    binary = folder / (stem + ".bin")
    if binary.is_file():
        with binary.open("rb") as source:
            header = source.read(8)
        return struct.unpack("<Q", header)[0] if len(header) == 8 else 0
    text_file = folder / (stem + ".txt")
    if text_file.is_file():
        with text_file.open(encoding="utf-8", errors="replace") as source:
            for line in source:
                match = re.search(r"# Number of (?:images|points):\s*(\d+)", line)
                if match:
                    return int(match.group(1))
    return 0


def ply_points(path):
    if not path.is_file():
        return 0
    with path.open("rb") as source:
        header = source.read(65536).split(b"end_header", 1)[0]
    match = re.search(rb"(?:^|\n)element vertex (\d+)", header)
    return int(match.group(1)) if match else 0


def write_report(output, report):
    (output / "reconstruction-report.json").write_text(
        json.dumps(report, indent=2) + "\n", encoding="utf-8"
    )


def reconstruct(args, executable, output, archive, entries):
    report = {
        "status": "started", "input_images": len(entries),
        "method": "COLMAP structure from motion", "metric_scale": False,
        "units": "arbitrary reconstruction units", "room_completeness": "not established",
        "clue_coordinates_transferred": False, "models": [],
    }
    dense_started = False
    try:
        extract_images(archive, entries, output / "images")
        (output / "logs").mkdir()
        (output / "sparse").mkdir()
        colmap = Colmap(executable, output)
        extract_gpu = colmap.option("feature_extractor", ["FeatureExtraction.use_gpu", "SiftExtraction.use_gpu"])
        extract_size = colmap.option("feature_extractor", ["FeatureExtraction.max_image_size", "SiftExtraction.max_image_size"])
        extract_threads = colmap.option("feature_extractor", ["FeatureExtraction.num_threads", "SiftExtraction.num_threads"], False)
        matcher = args.matcher + "_matcher"
        matching_gpu = colmap.option(matcher, ["FeatureMatching.use_gpu", "SiftMatching.use_gpu"])
        feature_options = [
            "--database_path", output / "database.db", "--image_path", output / "images",
            extract_gpu, "0", extract_size, args.max_image_size,
            "--ImageReader.single_camera", "1" if args.single_camera else "0",
        ]
        if extract_threads:
            feature_options += [extract_threads, args.threads]
        colmap.run("feature_extractor", *feature_options)
        matching_options = ["--database_path", output / "database.db", matching_gpu, "0"]
        if args.matcher == "sequential":
            loop_option = colmap.option(matcher, ["SequentialMatching.loop_detection"], False)
            if loop_option:
                matching_options += [loop_option, "0"]
        colmap.run(matcher, *matching_options)
        mapping_options = [
            "--database_path", output / "database.db", "--image_path", output / "images",
            "--output_path", output / "sparse",
        ]
        mapping_gpu = colmap.option("mapper", ["Mapper.ba_use_gpu"], False)
        if mapping_gpu:
            mapping_options += [mapping_gpu, "0"]
        colmap.run("mapper", *mapping_options)
        models = [
            folder for folder in (output / "sparse").iterdir()
            if folder.is_dir() and model_count(folder, "images") >= 2
            and model_count(folder, "points3D") > 0
        ]
        models.sort(key=lambda folder: (model_count(folder, "images"), model_count(folder, "points3D")), reverse=True)
        if not models:
            raise ReconstructionError(
                "COLMAP produced no usable registered model. Try sharper overlapping "
                "views with camera translation and more surface texture."
            )
        for index, model in enumerate(models, 1):
            ply = output / f"sparse-{index:03d}.ply"
            colmap.run("model_converter", "--input_path", model, "--output_path", ply, "--output_type", "PLY")
            if not ply_points(ply):
                raise ReconstructionError(f"COLMAP exported an empty point cloud: {ply}")
            report["models"].append({
                "model": str(model.relative_to(output)), "ply": ply.name,
                "registered_images": model_count(model, "images"), "points": ply_points(ply),
            })
        shutil.copyfile(output / "sparse-001.ply", output / "sparse.ply")
        report["primary_registered_images"] = report["models"][0]["registered_images"]
        report["images_outside_primary_model"] = len(entries) - report["primary_registered_images"]
        report["status"] = "sparse_complete"
        write_report(output, report)
        print(f"\nSparse cloud ready: {output / 'sparse.ply'}", flush=True)
        if len(models) > 1:
            print(f"Found {len(models)} disconnected models. They are exported separately, not merged.")
        if report["images_outside_primary_model"]:
            print(f"{report['images_outside_primary_model']} images did not register in the primary model.")
        if args.dense:
            dense_started = True
            dense = output / "dense"
            dense.mkdir()
            print("Dense stereo needs a compatible GPU-enabled COLMAP build; CPU sparse output is already saved.")
            colmap.run("image_undistorter", "--image_path", output / "images",
                       "--input_path", models[0], "--output_path", dense,
                       "--output_type", "COLMAP", "--max_image_size", args.max_image_size)
            colmap.run("patch_match_stereo", "--workspace_path", dense,
                       "--workspace_format", "COLMAP", "--PatchMatchStereo.geom_consistency", "true")
            colmap.run("stereo_fusion", "--workspace_path", dense, "--workspace_format", "COLMAP",
                       "--input_type", "geometric", "--output_path", dense / "fused.ply")
            if not ply_points(dense / "fused.ply"):
                raise ReconstructionError("Dense fusion produced no points; sparse.ply remains available.")
            report.update(status="dense_complete", dense_ply="dense/fused.ply", dense_points=ply_points(dense / "fused.ply"))
            print(f"\nDense cloud ready: {dense / 'fused.ply'}")
        write_report(output, report)
        print("\nImport the PLY into Braindance and add clues in its own coordinate system.")
        print("Scale is unknown; unseen surfaces and full room coverage are not guaranteed.")
        print("Original photo-depth clues are not automatically transferred to this reconstruction.")
        return 0
    except (ReconstructionError, OSError, zipfile.BadZipFile, RuntimeError, KeyboardInterrupt) as error:
        report["status"] = "sparse_complete_dense_failed" if dense_started else "failed"
        report["error"] = "Interrupted by user" if isinstance(error, KeyboardInterrupt) else str(error)
        write_report(output, report)
        print("\nERROR: " + report["error"], file=sys.stderr)
        print(f"Partial files and logs are retained in {output}; use a new output folder to retry.", file=sys.stderr)
        if dense_started:
            print(f"Sparse output remains usable: {output / 'sparse.ply'}", file=sys.stderr)
        return 130 if isinstance(error, KeyboardInterrupt) else 3


def parse_arguments():
    parser = argparse.ArgumentParser(
        description="Turn a Braindance capture ZIP into a COLMAP point cloud. No uploads.",
        epilog=("Example: python3 reconstruct.py bedroom.zip bedroom-reconstruction --single-camera\n"
                "Dense example: python3 reconstruct.py bedroom.zip bedroom-dense --single-camera --dense\n"
                "Only image files under images/ are extracted. Existing output folders are refused."),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("capture_zip", type=Path, help="Exported ZIP containing images/frame-0001.jpg, etc.")
    parser.add_argument("output", type=Path, help="New output folder; must not already exist")
    parser.add_argument("--colmap", default="colmap", help="COLMAP executable name or absolute path")
    parser.add_argument("--dense", action="store_true", help="Also run dense stereo/fusion; needs compatible GPU build (usually CUDA)")
    parser.add_argument("--single-camera", action="store_true", help="Share calibration only if every image uses the same camera, resolution and lens settings")
    parser.add_argument("--matcher", choices=("exhaustive", "sequential"), default="exhaustive", help="Exhaustive works well for small sets; sequential is faster for ordered video frames")
    parser.add_argument("--max-image-size", type=int, default=1600, help="Maximum processing image side, pixels (default: 1600)")
    parser.add_argument("--threads", type=int, default=4, help="CPU feature-extraction threads (default: 4)")
    args = parser.parse_args()
    if not 320 <= args.max_image_size <= 4096:
        parser.error("--max-image-size must be between 320 and 4096")
    if not 1 <= args.threads <= 64:
        parser.error("--threads must be between 1 and 64")
    return args


def main():
    args = parse_arguments()
    try:
        capture = args.capture_zip.expanduser().resolve()
        raw_output = args.output.expanduser()
        if raw_output.exists() or raw_output.is_symlink():
            raise ReconstructionError("Output folder already exists. Choose a new name; no files were changed.")
        output = raw_output.resolve()
        if not capture.is_file():
            raise ReconstructionError(f"Capture ZIP does not exist: {capture}")
        if capture.stat().st_size > MAX_ARCHIVE_BYTES:
            raise ReconstructionError("Capture ZIP exceeds the 1 GiB limit.")
        executable = shutil.which(args.colmap)
        if not executable:
            raise ReconstructionError(
                "COLMAP was not found. Install it from https://colmap.github.io/install.html "
                "(macOS/Homebrew: brew install colmap), or pass --colmap /path/to/colmap."
            )
        if os.name == "nt" and Path(executable).suffix.lower() in {".bat", ".cmd"}:
            raise ReconstructionError("Pass --colmap pointing to colmap.exe, not a batch wrapper. See RECONSTRUCTION.md.")
        with zipfile.ZipFile(capture) as archive:
            entries = inspect_archive(archive)
            output.mkdir(parents=True, exist_ok=False)
            return reconstruct(args, executable, output, archive, entries)
    except (ReconstructionError, OSError, zipfile.BadZipFile) as error:
        print("ERROR: " + str(error), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
