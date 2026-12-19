#!/usr/bin/env python3
"""Best-effort extraction of five *actual* public YouTube frames using yt-dlp + ffmpeg.

If YouTube refuses access, writes a clear failure report. Never substitutes unrelated pictures
or claims a frame from a walkthrough guide is an exact source-video frame.
"""
import json, os, subprocess, pathlib, time
OUT=pathlib.Path(os.getenv("BRAINDANCE_CAPTURE_OUT","artifacts/braindance-frames"))
OUT.mkdir(parents=True,exist_ok=True)
VIDEOS=[
 ("QmCSfg5jyik",1325,"information-penthouse"),
 ("081wk6DwVzc",910,"disasterpiece-xbd"),
 ("2wQCtvV7C48",323,"double-life-chapel"),
 ("ln_dNy0lz8k",233,"i-fought-the-law"),
 ("SySMZd90s_k",3180,"the-hunt-barn")
]
report=[]
for video_id,t,label in VIDEOS:
 url=f"https://www.youtube.com/watch?v={video_id}"
 output=OUT/f"youtube-{label}.%(ext)s"
 step={
  "video_id":video_id,"youtube_url":url,"requested_video_second":t,
  "target":str(OUT/f"youtube-{label}.png"),
  "kind":"direct_youtube_video_frame",
  "status":"unavailable"
 }
 # Download just a 3-second section rather than the entire copyrighted video.
 args=["yt-dlp","--no-playlist","--no-warnings","--no-progress",
       "--download-sections",f"*{t}-{t+3}",
       "--force-keyframes-at-cuts","--merge-output-format","mp4",
       "-f","bestvideo[height<=720]/best[height<=720]/best",
       "--socket-timeout","15","-o",str(output),url]
 try:
  command=subprocess.run(args,capture_output=True,text=True,timeout=70,check=False)
  files=sorted(OUT.glob(f"youtube-{label}.*"))
  video=next((p for p in files if p.suffix in {".mp4",".webm",".mkv"}),None)
  if video and video.stat().st_size>10000:
   ff=subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y",
       "-i",str(video),"-frames:v","1",str(OUT/f"youtube-{label}.png")],
       capture_output=True,text=True,timeout=20)
   if ff.returncode==0 and (OUT/f"youtube-{label}.png").exists():
    step["status"]="ok";step["source_frame_is_direct_video"]=True
   else: step["error"]="ffmpeg failed: "+ff.stderr[-250:]
   # Keep only extracted still, no copyrighted video is hosted or archived.
   video.unlink(missing_ok=True)
  else:
   step["error"]="Video frame not retrievable: "+(command.stderr or command.stdout)[-450:]
 except subprocess.TimeoutExpired:
  step["error"]="YouTube frame request timed out after 70 seconds"
 except Exception as e:
  step["error"]=str(e)[:250]
 report.append(step)
 print(label+': '+step["status"]+(' — '+step["error"][:150] if "error" in step else ""),flush=True)
(OUT/"reference-frame-report.json").write_text(json.dumps({
 "schema":"braindance-video-frame-extraction/1.0",
 "purpose":"Public YouTube source video screenshot acquisition, not texture extraction",
 "frames":report},indent=2))
print("Direct YouTube screenshots acquired:",sum(x["status"]=="ok" for x in report),"/",len(report),flush=True)
