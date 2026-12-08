#!/usr/bin/env python3
"""Download an accessible YouTube reference clip and extract frames for a synthetic 3D golem.
Does not bypass DRM, authentication or regional restrictions. Does not commit raw video.
"""
from __future__ import annotations
import glob, json, math, os, pathlib, subprocess, sys, urllib.request
from PIL import Image, ImageDraw

VIDEO_URL = "https://www.youtube.com/watch?v=qK41CWRLxEs"
ROOT = pathlib.Path("artifacts/fire-golem-reference")
ROOT.mkdir(parents=True, exist_ok=True)
COMMON = ["yt-dlp", "--no-playlist", "--js-runtimes", "node", "--no-warnings", "--no-progress"]

def run(args, *, capture=False, timeout=360):
    print("$", " ".join(map(str, args)), flush=True)
    result = subprocess.run(args, check=True, text=True,
                            capture_output=capture, timeout=timeout)
    return result.stdout if capture else ""

try:
    info = json.loads(run(COMMON + ["--dump-single-json", "--skip-download", VIDEO_URL], capture=True, timeout=180))
except Exception as exc:
    (ROOT / "ERROR.txt").write_text("Could not retrieve the video's metadata with yt-dlp.\\n" + repr(exc) + "\\n", encoding="utf-8")
    (ROOT / "status.json").write_text(json.dumps({"source_video_downloaded": False, "metadata_only": True, "reason": str(exc)}, indent=2))
    (ROOT / "README.txt").write_text("Cloud-IP playback was blocked. Only the public YouTube thumbnail is available.\\n")
    try:
        thumbnail_url = "https://i.ytimg.com/vi/qK41CWRLxEs/hqdefault.jpg"
        urllib.request.urlretrieve(thumbnail_url, ROOT / "youtube_thumbnail.jpg")
        print("Saved public thumbnail despite metadata access block", flush=True)
    except Exception as thumb_exc:
        print("Thumbnail download also failed:", thumb_exc, flush=True)
    sys.exit(0)

duration = float(info.get("duration") or 0)
max_seconds = int(min(duration or 90, 90))
metadata = {
    "source": VIDEO_URL,
    "title": info.get("title"), "channel": info.get("channel"),
    "duration_seconds": duration, "reference_clip_seconds": max_seconds,
    "note": "Frames are visual reference only; a real 3D Gaussian splat requires multi-view capture or synthetic geometry."
}
(ROOT / "metadata.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
print(json.dumps(metadata, indent=2), flush=True)
try:
    thumbnail = info.get("thumbnail")
    if thumbnail:
        urllib.request.urlretrieve(thumbnail, ROOT / "youtube_thumbnail.jpg")
        print("Saved public YouTube thumbnail", flush=True)
except Exception as exc:
    print(f"Thumbnail unavailable: {exc}", flush=True)


cmd = COMMON + [
    "--format", "bv*[height<=720]+ba/b[height<=720]/best",
    "--merge-output-format", "mp4",
    "--max-filesize", "160M",
    "--output", str(ROOT / "source.%(ext)s"),
]
if duration > max_seconds or not duration:
    cmd += ["--download-sections", f"*0-{max_seconds}", "--force-keyframes-at-cuts"]
try:
    run(cmd + [VIDEO_URL], timeout=420)
except Exception as exc:
    message = "yt-dlp could not download this clip from the GitHub runner.\\n" + repr(exc) + "\\n"
    (ROOT / "ERROR.txt").write_text(message, encoding="utf-8")
    (ROOT / "status.json").write_text(json.dumps({"source_video_downloaded": False, "reason": str(exc), "metadata_only": True}, indent=2))
    (ROOT / "README.txt").write_text(
        "The cloud runner retrieved the original video metadata and public thumbnail, but not the video frames.\\n"
        "YouTube may request a sign-in or block cloud IPs. No cookies or credentials are used.\\n"
        "For frame-faithful 3D, upload the relevant short clip directly into ChatGPT.\\n"
    )
    print("Clip download blocked. Only metadata and thumbnail were saved.", flush=True)
    sys.exit(0)

videos = [p for p in ROOT.glob("source.*") if p.suffix.lower() in (".mp4", ".webm", ".mkv")]
if not videos:
    raise RuntimeError("yt-dlp produced no playable video file")
video = sorted(videos, key=lambda p: p.stat().st_size, reverse=True)[0]
frames = ROOT / "frames"
frames.mkdir(exist_ok=True)
run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(video),
     "-vf", "fps=1/3,scale=640:-2", "-q:v", "3", str(frames / "frame_%03d.jpg")], timeout=120)
paths = sorted(frames.glob("*.jpg"))
if not paths:
    raise RuntimeError("Frame extraction returned no frames")
thumb_w, thumb_h = 320, 220
cols = 4
rows = math.ceil(len(paths) / cols)
sheet = Image.new("RGB", (cols * thumb_w, rows * thumb_h), (15, 17, 23))
draw = ImageDraw.Draw(sheet)
for i, path in enumerate(paths):
    im = Image.open(path).convert("RGB")
    im.thumbnail((thumb_w - 10, thumb_h - 32))
    x = (i % cols) * thumb_w + (thumb_w - im.width) // 2
    y = (i // cols) * thumb_h + 6
    sheet.paste(im, (x, y))
    draw.text(((i % cols) * thumb_w + 8, (i // cols) * thumb_h + thumb_h - 21),
              f"t ≈ {i*3:02d}s", fill=(242, 244, 255))
sheet.save(ROOT / "contact_sheet.jpg", quality=88)
(ROOT / "README.txt").write_text(
    f"Video: {metadata['title']}\nSource: {VIDEO_URL}\nExtracted {len(paths)} frames.\n"
    "Only extracted reference frames/metadata are kept as the workflow artifact.\n"
)
print(f"Saved {len(paths)} frames and contact_sheet.jpg", flush=True)
(ROOT / "status.json").write_text(json.dumps({"source_video_downloaded": True, "frame_count": len(paths)}, indent=2))
video.unlink()  # do not distribute copyrighted video in the GitHub artifact
