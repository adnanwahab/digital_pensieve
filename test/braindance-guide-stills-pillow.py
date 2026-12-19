#!/usr/bin/env python3
"""Make a rights-attributed temporary review artifact of published Cyberpunk gameplay screenshots.
These images are NOT exact frames from the user's YouTube URLs and are not committed to the museum.
"""
import json, pathlib, urllib.request, io
from PIL import Image, ImageOps, ImageDraw, ImageFont
out=pathlib.Path("artifacts/braindance-published-stills")
out.mkdir(parents=True,exist_ok=True)
data=json.loads(pathlib.Path("public/braindance/webgpu-casebook.json").read_text())
records=[]
for scene in data.get("scenes",[]):
    ref=scene.get("visual_audit",{}).get("reference_frame") or {}
    if not ref.get("url"):continue
    rec=dict(scene_id=scene["id"],source_url=ref["url"],source_page=ref.get("source_page"),
             video_frame=False,calibrated_camera=False,kind="published_walkthrough_still")
    try:
        images=None
        for referer in [ref.get("source_page"),None]:
            try:
                headers={"User-Agent":"Mozilla/5.0","Accept":"image/webp,image/avif,image/jpeg,image/png,image/*;q=0.8"}
                if referer:headers["Referer"]=referer
                req=urllib.request.Request(ref["url"],headers=headers)
                with urllib.request.urlopen(req,timeout=14) as response:raw=response.read(12_000_001)
                if len(raw)>12_000_000:raise ValueError("source image too large")
                images=Image.open(io.BytesIO(raw)).convert("RGB")
                break
            except Exception as err:
                rec["retry_error"]=str(err)[:100]
        if images is None:raise RuntimeError("source image inaccessible")
        canvas=Image.new("RGB",(960,540),(9,18,26))
        fit=ImageOps.contain(images,(960,540),method=Image.Resampling.LANCZOS)
        canvas.paste(fit,((960-fit.width)//2,(540-fit.height)//2))
        fname=scene["id"]+"-published-reference.png"
        canvas.save(out/fname)
        rec.update(status="ok",image_file=fname,original_dimensions=images.size)
    except Exception as e:
        rec.update(status="unavailable",error=str(e)[:200])
    records.append(rec)
    print(scene["id"],rec["status"],flush=True)
(out/"reference-stills-manifest.json").write_text(json.dumps({
 "schema":"braindance-source-stills/1.0",
 "note":"Unmatched published quest-guide screenshots; not exact YouTube chapter frames and no pixel fidelity measurement",
 "references":records},indent=2))
print("stills",sum(x["status"]=="ok" for x in records),"/",len(records))
