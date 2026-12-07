"""
Optional, authenticated-by-Modal-CLI Gaussian-splat training for Braindance.

This is a separate GPU app, NOT the deployed Fly/Modal point-cloud endpoint.
Only 'modal run' by an authenticated workspace member invokes paid compute.
The image and Nerfstudio/COLMAP dependency combination require a real GPU smoke
test before treating this as production-ready.
"""
from __future__ import annotations

import io
from pathlib import Path
import subprocess
import tempfile
import zipfile

import modal

app = modal.App("braindance-splatfacto")
image = (
    modal.Image.from_registry("nvidia/cuda:12.4.1-devel-ubuntu22.04", add_python="3.10")
    .apt_install(
        "ffmpeg", "colmap", "libgl1", "libglib2.0-0", "libsm6",
        "libxext6", "libxrender1", "ninja-build", "build-essential", "git"
    )
    .pip_install("numpy<2", "pillow>=10,<12", "nerfstudio>=1.1,<2", "gsplat>=1.3")
)

MAX_ARCHIVE_BYTES = 64 * 1024 * 1024
MAX_EXPANDED_BYTES = 180 * 1024 * 1024
MAX_SPLAT_BYTES = 80 * 1024 * 1024


def extract_room_images(data: bytes, destination: Path) -> int:
    """Validate a bounded Braindance case; never extract arbitrary ZIP paths."""
    if not 0 < len(data) <= MAX_ARCHIVE_BYTES:
        raise ValueError("Room ZIP must be under 64 MiB.")
    total = 0
    seen = set()
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        images = [item for item in archive.infolist() if item.filename.startswith("images/")]
        if len(archive.infolist()) > 200 or not 3 <= len(images) <= 60:
            raise ValueError("Expect 3–60 captured JPEG images.")
        for image in images:
            name = image.filename
            if not (name.startswith("images/frame-") and name.endswith(".jpg")):
                raise ValueError("Unexpected image path in capture archive.")
            if name in seen:
                raise ValueError("Duplicate frame name.")
            seen.add(name)
            total += image.file_size
            if total > MAX_EXPANDED_BYTES or image.file_size > 18 * 1024 * 1024:
                raise ValueError("Uncompressed frame data exceeds safety limits.")
            content = archive.read(image)
            if not content.startswith(bytes((0xFF, 0xD8))):
                raise ValueError("Expected encoded JPEG frames.")
            (destination / name.rsplit("/", 1)[1]).write_bytes(content)
    return len(images)


def run_checked(args: list[str], timeout_seconds: int) -> None:
    subprocess.run(args, check=True, timeout=timeout_seconds)


@app.function(
    image=image,
    gpu="L4",
    min_containers=0,
    max_containers=1,
    buffer_containers=0,
    scaledown_window=3600,
    timeout=3600,
    ephemeral_disk=20 * 1024,
)
def train_splat(case_zip: bytes, steps: int = 3000) -> bytes:
    if not 500 <= steps <= 7000:
        raise ValueError("Steps must be 500–7000.")
    with tempfile.TemporaryDirectory(prefix="braindance-splat-") as temporary:
        root = Path(temporary)
        images = root / "images"
        processed = root / "processed"
        training = root / "training"
        exported = root / "exported"
        images.mkdir()
        count = extract_room_images(case_zip, images)
        # Nerfstudio estimates a shared camera coordinate system with COLMAP;
        # the existing single-frame relative depth maps are NOT used as poses.
        run_checked(
            ["ns-process-data", "images", "--data", str(images), "--output-dir", str(processed)],
            timeout_seconds=1500,
        )
        run_checked(
            ["ns-train", "splatfacto",
             "--data", str(processed),
             "--max-num-iterations", str(steps),
             "--output-dir", str(training),
             "--vis", "tensorboard"],
            timeout_seconds=1800,
        )
        configs = list(training.rglob("config.yml"))
        if not configs:
            raise RuntimeError("Splatfacto training did not produce config.yml.")
        config = max(configs, key=lambda item: item.stat().st_mtime)
        run_checked(
            ["ns-export", "gaussian-splat", "--load-config", str(config),
             "--output-dir", str(exported)],
            timeout_seconds=240,
        )
        splats = list(exported.rglob("*.ply"))
        if not splats:
            raise RuntimeError("No trained Gaussian splat PLY was exported.")
        output = max(splats, key=lambda item: item.stat().st_size)
        if not 0 < output.stat().st_size <= MAX_SPLAT_BYTES:
            raise RuntimeError("Output exceeds the 80 MiB browser import limit.")
        # Returning output bytes keeps source frames in the ephemeral worker
        # only. No public URL or persistent volume is created here.
        return output.read_bytes()


@app.local_entrypoint()
def main(archive: str, output: str = "braindance-splat.ply", steps: int = 3000):
    input_path = Path(archive).expanduser().resolve(strict=True)
    result_path = Path(output).expanduser().resolve()
    if result_path.exists():
        raise FileExistsError("Choose a new output path so an earlier result cannot be overwritten.")
    result = train_splat.remote(input_path.read_bytes(), steps)
    result_path.parent.mkdir(parents=True, exist_ok=True)
    result_path.write_bytes(result)
    print(f"Saved trained Gaussian splat to {result_path} ({len(result)} bytes).")
