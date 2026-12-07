/** Multi-frame, semantic Three.js scene reconstruction through OpenAI vision.
 * No user-submitted code is ever executed; only a bounded JSON scene graph is returned.
 */
const OPENAI_RESPONSES = "https://api.openai.com/v1/responses";
const MAX_JSON_BYTES = 16 * 1024 * 1024;
export const MIN_SCENE_IMAGES = 2;
export const MAX_SCENE_IMAGES = 12;
const MAX_IMAGE_BYTES = 1024 * 1024;
const MAX_REQUESTS_PER_DAY = 12;
const MAX_REQUESTS_PER_IP_HOUR = 2;
const MAX_OBJECTS = 36;

export const BRAINDANCE_SCENE_PROMPT = `
You are an expert environment artist and careful photogrammetry analyst.
Given 2–12 ordered reference frames from a video walkthrough or overlapping photographs of the SAME physical room, produce ONE consistent,
interactive THREE.JS-compatible semantic scene graph made from primitive objects.
The goal is to reconstruct the shared architecture and furnishings as faithfully
as the images allow, for a Braindance / Pensieve memory-investigation experience.
The user wants to compare the source video frames/photographs against the generated Three.js scene
side by side, orbit the room, click on whole objects (especially a bed, mattress,
pillows, furniture, desk, shelving, windows and doors), annotate them as clues,
and iteratively improve the approximation with additional references.

Use ALL available viewpoints and timestamps: identify corresponding objects, preserve relative positions,
proportions, material colors, major shapes and distinctive layout. Build a usable
floor, four walls and a ceiling from the room box; do not add them as objects.
Coordinate convention: floor at Y=0, Y increases upward; X increases to the
right; negative Z is the back wall when looking toward the room from its entrance.
Place all furniture inside the room; use approximate meters with room height
around 2.5–3 meters unless the photos justify a different estimate.
Return up to 36 primitives (box, cylinder, sphere, plane). Separate major parts
of furniture where that helps fidelity, e.g. mattress, frame, pillows and headboard
for a bed. Use object IDs and labels with clear meaning so items can be selected.
Favor a coherent, walkable interior over many tiny invented details.

IMPORTANT: This is an INFERRED visual reconstruction, NOT measured camera geometry.
Do not claim exact metric accuracy, hidden sides, identity, or forensic certainty.
Use evidence "both" for objects visible in multiple reference frames, "one"/"two" for objects specifically visible in only the first/second frame, "single" for objects seen in only one other frame, and "inferred" for plausible geometry you had to guess. State
uncertainties/occlusions in the notes. Do not invent windows, people, brands,
text, physical events, or hidden objects not supported by the images.
Materials are simple labels: fabric, wood, metal, glass, plastic, paint, stone.
Only output the requested JSON structure; no executable code, HTML or markdown.
`.trim();

export const sceneSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    room: {
      type: "object", additionalProperties: false,
      properties: {
        width: { type: "number" }, depth: { type: "number" }, height: { type: "number" },
        wallColor: { type: "string" }, floorColor: { type: "string" },
        ceilingColor: { type: "string" }
      },
      required: ["width","depth","height","wallColor","floorColor","ceilingColor"]
    },
    objects: {
      type: "array", items: {
        type: "object", additionalProperties: false,
        properties: {
          id: { type: "string" }, label: { type: "string" },
          shape: { type: "string", enum: ["box","cylinder","sphere","plane"] },
          position: { type: "array", items: { type: "number" } },
          dimensions: { type: "array", items: { type: "number" } },
          rotationY: { type: "number" },
          color: { type: "string" },
          material: { type: "string", enum: ["fabric","wood","metal","glass","plastic","paint","stone"] },
          confidence: { type: "number" },
          evidence: { type: "string", enum: ["both","one","two","single","inferred"] },
          description: { type: "string" }
        },
        required: ["id","label","shape","position","dimensions","rotationY","color","material","confidence","evidence","description"]
      }
    },
    camera: {
      type: "object", additionalProperties: false,
      properties: {
        position: { type: "array", items: { type: "number" } },
        target: { type: "array", items: { type: "number" } }
      },
      required: ["position","target"]
    },
    observations: { type: "array", items: { type: "string" } },
    uncertainties: { type: "array", items: { type: "string" } }
  },
  required: ["title","room","objects","camera","observations","uncertainties"],
  additionalProperties: false
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const number = (v, lo, hi, name) => {
  if (typeof v !== "number" || !Number.isFinite(v)) throw Error("Invalid " + name);
  return clamp(v, lo, hi);
};
const vec3 = (v, min, max, name) => {
  if (!Array.isArray(v) || v.length !== 3) throw Error("Invalid " + name);
  return v.map((n,i) => number(n,min,max,name + "." + i));
};
const label = (v, max) => String(v ?? "").slice(0,max).replace(/[\u0000-\u001f\u007f]/g," ").trim();
const color = v => /^#[0-9a-fA-F]{6}$/.test(v) ? v.toLowerCase() : "#899b9b";
const allowedShapes = new Set(["box","sphere","cylinder","plane"]);
const allowedMaterials = new Set(["wood","fabric","plastic","glass","metal","paint","stone"]);
const evidenceKinds = new Set(["both","one","two","single","inferred"]);
export function validateBraindanceScene(raw) {
  if (!raw || typeof raw !== "object" || !raw.room || !Array.isArray(raw.objects)) throw Error("Invalid scene format");
  const r=raw.room;
  const room = {
    width: number(r.width,2,16,"room.width"),
    depth: number(r.depth,2,16,"room.depth"),
    height: number(r.height,2,6,"room.height"),
    wallColor: color(r.wallColor), floorColor: color(r.floorColor), ceilingColor: color(r.ceilingColor)
  };
  const ids=new Set();
  const objects = raw.objects.slice(0,MAX_OBJECTS).map((o,i)=>{
    if (!o || !allowedShapes.has(o.shape)) throw Error("Invalid scene shape");
    const id = label(o.id,48).replace(/[^a-zA-Z0-9_-]/g,"-") || "object-"+i;
    const unique = ids.has(id) ? id+"-"+i : id;
    ids.add(unique);
    const center=vec3(o.position,-20,20,"position");
    center[0]=clamp(center[0], -room.width/2, room.width/2);
    center[1]=clamp(center[1], -1, room.height);
    center[2]=clamp(center[2], -room.depth/2, room.depth/2);
    return {
      id:unique, label:label(o.label,80)||"Object "+(i+1),
      shape:o.shape, position:center,
      dimensions:vec3(o.dimensions,0.02,10,"dimensions").map(n=>clamp(n,0.02,10)),
      rotationY:number(o.rotationY,-12.6,12.6,"rotationY"),
      color:color(o.color),
      material:allowedMaterials.has(o.material)?o.material:"paint",
      confidence:number(o.confidence,0,1,"confidence"),
      evidence:evidenceKinds.has(o.evidence)?o.evidence:"inferred",
      description:label(o.description,280)
    };
  });
  if (objects.length < 2) throw Error("Insufficient scene objects");
  const notes = v => Array.isArray(v)?v.slice(0,8).map(x=>label(x,220)).filter(Boolean):[];
  return {
    title:label(raw.title,90)||"Two-photo room reconstruction",
    room, objects,
    camera:{
      position:vec3(raw.camera?.position??[room.width/3,room.height*.8,room.depth*.6],-25,25,"camera.position"),
      target:vec3(raw.camera?.target??[0,room.height/2,0],-25,25,"camera.target")
    },
    observations:notes(raw.observations),
    uncertainties:notes(raw.uncertainties)
  };
}

const fail = (message,status) => Response.json({ error:message },{status,headers:{"Cache-Control":"no-store","Content-Type":"application/json"}});
const success = data => Response.json(data,{headers:{"Cache-Control":"no-store","Content-Type":"application/json"}});
function validImage(raw) {
  if (typeof raw !== "string" || raw.length > MAX_IMAGE_BYTES * 1.45 + 100) return null;
  const match=/^data:image\/(jpeg|png|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(raw);
  if(!match) return null;
  const decoded=Buffer.from(match[2],"base64");
  if(decoded.length<100 || decoded.length>MAX_IMAGE_BYTES) return null;
  const kind=match[1];
  if(kind==="jpeg" && !(decoded[0]===0xff && decoded[1]===0xd8)) return null;
  if(kind==="png" && !decoded.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return null;
  if(kind==="webp" && (decoded.toString("ascii",0,4)!=="RIFF" || decoded.toString("ascii",8,12)!=="WEBP")) return null;
  return raw;
}
function extractText(response) {
  if(typeof response.output_text==="string") return response.output_text;
  return (response.output||[]).flatMap(o=>o.content||[]).filter(c=>c.type==="output_text").map(c=>c.text||"").join("\n");
}
async function readJsonLimited(req) {
  const declared=Number(req.headers.get("content-length")||0);
  if(declared>MAX_JSON_BYTES) throw Error("too_large");
  if(!req.body) throw Error("missing_body");
  const reader=req.body.getReader(); const chunks=[]; let total=0;
  while(true) {
    const {done,value}=await reader.read(); if(done) break;
    total+=value.length;
    if(total>MAX_JSON_BYTES) {await reader.cancel().catch(()=>{});throw Error("too_large");}
    chunks.push(value);
  }
  return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks.map(x=>Buffer.from(x)))));
}

export function createBraindanceSceneHandler({env=process.env, fetchImpl=fetch, now=()=>Date.now()}={}) {
  let inFlight=0, currentDay=-1, usedToday=0;
  const history=new Map();
  const allowedOrigin = req => {
    const url=new URL(req.url);
    try {
      return env.PUBLIC_BASE_URL ? new URL(env.PUBLIC_BASE_URL).origin :
        env.FLY_APP_NAME ? `https://${env.FLY_APP_NAME}.fly.dev` : url.origin;
    } catch { return null; }
  };
  const handler = async (req, {clientIp="unknown"}={}) => {
    const pathname=new URL(req.url).pathname;
    if(pathname!=="/api/braindance/openai-scene" && pathname!=="/api/braindance/openai-scene/status") return null;
    if(pathname.endsWith("/status") && req.method==="GET") return success({
      available:Boolean(env.OPENAI_API_KEY), model:env.BRAINDANCE_OPENAI_SCENE_MODEL||"gpt-4.1",
      minImages:MIN_SCENE_IMAGES, maxImages:MAX_SCENE_IMAGES, maxBodyBytes:MAX_JSON_BYTES, dailyCap:MAX_REQUESTS_PER_DAY, perIpHour:MAX_REQUESTS_PER_IP_HOUR,
      accessCodeRequired:Boolean(env.BRAINDANCE_SCENE_ACCESS_TOKEN)
    });
    if(req.method!=="POST" || pathname.endsWith("/status")) return fail("Method not allowed.",405);
    const origin=req.headers.get("origin");
    if(!origin || origin!==allowedOrigin(req) || req.headers.get("sec-fetch-site")==="cross-site") return fail("Open Braindance on the museum's own website.",403);
    if(!env.OPENAI_API_KEY) return fail("OpenAI reconstruction is not configured on this server.",503);
    if(env.BRAINDANCE_SCENE_ACCESS_TOKEN && req.headers.get("x-braindance-scene-access-code")!==env.BRAINDANCE_SCENE_ACCESS_TOKEN) return fail("Scene access code required.",401);
    if(!(req.headers.get("content-type")||"").includes("application/json")) return fail("Expected JSON.",415);
    if(inFlight>=1) return fail("A scene is already being reconstructed. Try after it finishes.",429);
    const t=now(), day=Math.floor(t/86400000);
    if(day!==currentDay){currentDay=day;usedToday=0;history.clear();}
    if(usedToday>=MAX_REQUESTS_PER_DAY) return fail("Daily scene reconstruction budget reached.",429);
    const ip=String(clientIp).slice(0,120);
    const validTimes=(history.get(ip)||[]).filter(x=>x>t-3600000);
    if(validTimes.length>=MAX_REQUESTS_PER_IP_HOUR) return fail("Hourly scene limit reached. Try later.",429);
    let payload;
    try { payload=await readJsonLimited(req); }
    catch(e) { return fail(e.message==="too_large"?"Selected frames exceed the 16 MiB upload limit.":"Invalid JSON.", e.message==="too_large"?413:400); }
    if(!payload || !Array.isArray(payload.images) || payload.images.length<MIN_SCENE_IMAGES || payload.images.length>MAX_SCENE_IMAGES) return fail("Select 2–12 overlapping video frames or photographs.",400);
    const images=payload.images.map(validImage);
    if(images.some(x=>!x)) return fail("Each selected frame must be JPEG, PNG or WebP, smaller than 1 MiB.",400);
    const frameTimes = payload.frameTimes;
    if(frameTimes!==undefined && (!Array.isArray(frameTimes) || frameTimes.length!==images.length || frameTimes.some(v => v!==null && (typeof v!=="number" || !Number.isFinite(v) || v<0 || v>3600)))) return fail("Frame times are invalid.",400);
    const extra=label(payload.notes,900);
    history.set(ip,[...validTimes,t]); usedToday++; inFlight++;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),90000);
    try {
      const model=env.BRAINDANCE_OPENAI_SCENE_MODEL||"gpt-4.1";
      const body={
        model,
        store:false,
        instructions:BRAINDANCE_SCENE_PROMPT,
        input:[{role:"user",content:[
          {type:"input_text",text:`The next ${images.length} images are overlapping views of ONE room in video/capture order. Use shared features across the entire sequence to infer ONE editable room. Camera positions are NOT measured. `+(extra?"Additional user reconstruction priorities: "+extra:"")},
          ...images.flatMap((image,i)=>[
            {type:"input_text",text:`Frame ${i+1}/${images.length}`+(typeof frameTimes?.[i]==="number"?` · ${frameTimes[i].toFixed(2)}s from recording`:"")},
            {type:"input_image",image_url:image,detail:"high"}
          ])
        ]}],
        max_output_tokens:6500,
        text:{format:{type:"json_schema",name:"braindance_room_scene",strict:true,schema:sceneSchema}}
      };
      const response=await fetchImpl(OPENAI_RESPONSES,{
        method:"POST",headers:{"authorization":"Bearer "+env.OPENAI_API_KEY,"content-type":"application/json"},
        body:JSON.stringify(body),signal:controller.signal
      });
      if(!response.ok){console.warn("[braindance] OpenAI scene request rejected",response.status);return fail("OpenAI could not reconstruct this scene. Check API configuration or try different photographs.",502);}
      const output=await response.json();
      if(output.status==="incomplete") return fail("Scene description was incomplete. Try again with clearer images.",502);
      const raw=extractText(output);
      if(!raw || raw.length>160000) return fail("The scene description could not be read.",502);
      const scene=validateBraindanceScene(JSON.parse(raw));
      return success({scene,model,frameCount:images.length,source:images.length===2?"two-image-visual-inference":"video-keyframe-visual-inference",warning:"Illustrative 3D inference from overlapping frames; not calibrated photogrammetry or forensic geometry."});
    } catch(e) {
      console.warn("[braindance] OpenAI scene request failed",{kind:e?.name||"Error"});
      return fail(e?.name==="AbortError"?"Scene request timed out.":"Scene reconstruction failed. Try clearer overlapping photos.",502);
    } finally {clearTimeout(timer);inFlight--;}
  };
  return handler;
}
