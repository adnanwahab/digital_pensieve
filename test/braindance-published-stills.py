#!/usr/bin/env python3
"""Download published quest-guide screenshots for VISUAL CONTEXT only.

They are not asserted to be frames from the user's five specific YouTube videos.
Artifacts are temporary CI QA outputs and are not deployed to the public museum.
"""
import json,os,urllib.request,subprocess,pathlib
OUT=pathlib.Path(os.getenv("BRAINDANCE_CAPTURE_OUT","artifacts/braindance-frames"))
OUT.mkdir(parents=True,exist_ok=True)
doc=json.loads(pathlib.Path("public/braindance/webgpu-casebook.json").read_text())
entries=[]
for scene in doc["scenes"]:
 ref=scene.get("visual_audit",{}).get("reference_frame")
 if not ref or not ref.get("url"):continue
 scene_id=scene["id"];url=ref["url"]
 record={"scene_id":scene_id,"original_url":url,"source_page":ref.get("source_page"),
 "same_youtube_video_frame":False,"comparison_kind":"published_gameplay_still_not_camera_registered"}
 try:
  req=urllib.request.Request(url,headers={"User-Agent":"Mozilla/5.0 (compatible; ResearchScreenshotAudit/1.0)","Referer":ref.get("source_page","")})
  with urllib.request.urlopen(req,timeout=12) as response:data=response.read(15*1024*1024+1)
  if len(data)<2000 or len(data)>15*1024*1024:raise ValueError("source returned invalid size")
  raw=OUT/(scene_id+"-guide-original.bin");raw.write_bytes(data)
  target=OUT/(scene_id+"-published-reference.png")
  cmd=subprocess.run(["ffmpeg","-hide_banner","-loglevel","error","-y","-i",str(raw),"-vf",
   "scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2",
   "-frames:v","1",str(target)],capture_output=True,text=True,timeout=14)
  raw.unlink(missing_ok=True)
  if cmd.returncode or not target.exists():raise ValueError("Invalid source image: "+cmd.stderr[-140:])
  record["status"]="ok";record["saved_file"]=str(target)
 except Exception as ex:
  record["status"]="unavailable";record["reason"]=str(ex)[:220]
 print(scene_id,record["status"],flush=True)
 entries.append(record)
(OUT/"published-stills-report.json").write_text(json.dumps({"schema":"braindance-published-stills/1.0","notes":"Published screenshots, not the supplied YouTube video's exact frames.","references":entries},indent=2))
