import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { createBraindanceSceneHandler, validateBraindanceScene, BRAINDANCE_SCENE_PROMPT } from "../braindance/openai-scene-server.ts";

const image = (() => {
  const bytes = Buffer.alloc(512,21);
  bytes[0]=0xff;bytes[1]=0xd8;bytes[510]=0xff;bytes[511]=0xd9;
  return "data:image/jpeg;base64,"+bytes.toString("base64");
})();
const scene = {
  title:"Shared bedroom from two photos",
  room:{width:5,depth:6,height:2.8,wallColor:"#dcd5cb",floorColor:"#705344",ceilingColor:"#ffffff"},
  objects:[
    {id:"bed",label:"Bed",shape:"box",position:[-1,.25,-1],dimensions:[2,.5,2.2],rotationY:0,color:"#6d80a3",material:"fabric",confidence:.84,evidence:"both",description:"Bed visible from both viewpoints"},
    {id:"table",label:"Desk",shape:"box",position:[1,.7,-2],dimensions:[1.3,1.4,.6],rotationY:0,color:"#765644",material:"wood",confidence:.6,evidence:"one",description:"Desk"}
  ],
  camera:{position:[4,3,5],target:[0,1,0]},
  observations:["The bed and desk share the same room."],
  uncertainties:["Dimensions and occluded walls are inferred."]
};
const env = { OPENAI_API_KEY:"server-only-test-key", PUBLIC_BASE_URL:"http://localhost:8080" };
const fakeReply = sceneValue=>new Response(JSON.stringify({
  status:"completed",output:[{content:[{type:"output_text",text:JSON.stringify(sceneValue)}]}]
}),{status:200,headers:{"content-type":"application/json"}});
function request(images=[image,image], extra={}, origin="http://localhost:8080") {
  return new Request("http://localhost:8080/api/braindance/openai-scene",{
    method:"POST",headers:{"origin":origin,"content-type":"application/json","sec-fetch-site":"same-origin",...(extra.headers||{})},
    body:JSON.stringify({images,notes:"Keep bed and shelving accurate"})
  });
}

describe("Braindance two-photo OpenAI scene reconstruction",()=>{
  test("supports two images, structured JSON, no stored responses and server-only API key",async()=>{
    let seen=null, auth=null;
    const h=createBraindanceSceneHandler({
      env, fetchImpl:async (url,options)=>{seen=JSON.parse(options.body);auth=options.headers.authorization;return fakeReply(scene);}
    });
    const res=await h(request(),{clientIp:"198.51.100.10"});
    expect(res.status).toBe(200);
    const payload=await res.json();
    expect(payload.scene.objects).toHaveLength(2);
    expect(payload.source).toBe("two-image-visual-inference");
    expect(JSON.stringify(payload)).not.toContain("test-key");
    expect(seen.input[0].content.filter(c=>c.type==="input_image")).toHaveLength(2);
    expect(seen.text.format.type).toBe("json_schema");
    expect(seen.text.format.strict).toBe(true);
    expect(seen.store).toBe(false);
    expect(auth).toBe("Bearer server-only-test-key");
    expect(seen.instructions).toContain("ONE consistent");
    expect(seen.instructions).toContain("headboard");
    expect(BRAINDANCE_SCENE_PROMPT).toContain("NOT measured");
  });

  test("rejects fewer than two or more than twelve frames, invalid bytes and hostile origins before OpenAI",async()=>{
    let calls=0;
    const h=createBraindanceSceneHandler({env,fetchImpl:async()=>{calls++;return fakeReply(scene);}});
    expect((await h(request([image]),{clientIp:"a"})).status).toBe(400);
    expect((await h(request(Array(13).fill(image)),{clientIp:"a"})).status).toBe(400);
    expect((await h(request([image,"data:image/jpeg;base64,"+Buffer.alloc(200).toString("base64")]),{clientIp:"a"})).status).toBe(400);
    expect((await h(request([image,image],{}, "https://evil.example"),{clientIp:"a"})).status).toBe(403);
    expect(calls).toBe(0);
  });

  test("enforces an optional separate owner access code and same-origin status",async()=>{
    const h=createBraindanceSceneHandler({env:{...env,BRAINDANCE_SCENE_ACCESS_TOKEN:"owner-pass"},fetchImpl:async()=>fakeReply(scene)});
    const status=await h(new Request("http://localhost:8080/api/braindance/openai-scene/status"));
    expect((await status.json()).accessCodeRequired).toBe(true);
    expect((await h(request(),{clientIp:"a"})).status).toBe(401);
    expect((await h(request([image,image],{headers:{"x-braindance-scene-access-code":"owner-pass"}}),{clientIp:"a"})).status).toBe(200);
  });

  test("limits paid requests by IP and does not make calls when API key is unavailable",async()=>{
    let calls=0;
    const h=createBraindanceSceneHandler({env,fetchImpl:async()=>{calls++;return fakeReply(scene);},now:()=>1000000});
    for(let i=0;i<2;i++) expect((await h(request(),{clientIp:"198.51.100.5"})).status).toBe(200);
    expect((await h(request(),{clientIp:"198.51.100.5"})).status).toBe(429);
    expect(calls).toBe(2);
    const unconfigured=createBraindanceSceneHandler({env:{},fetchImpl:async()=>{calls++;return fakeReply(scene);}});
    expect((await unconfigured(request(),{clientIp:"z"})).status).toBe(503);
    expect(calls).toBe(2);
  });

  test("validates and clamps model geometry and never treats source bytes as executable code",()=>{
    const modified=JSON.parse(JSON.stringify(scene));
    modified.objects[0].label="<script>alert(1)</script>";
    modified.objects[0].color="javascript:alert(1)";
    modified.objects[0].confidence=2;
    modified.objects[0].position=[300,-20,-300];
    modified.room.width=500;
    const sanitized=validateBraindanceScene(modified);
    expect(sanitized.room.width).toBe(16);
    expect(sanitized.objects[0].color).toBe("#899b9b");
    expect(sanitized.objects[0].confidence).toBe(1);
    expect(sanitized.objects[0].position[0]).toBeLessThanOrEqual(8);
    expect(sanitized.objects[0].position[2]).toBeGreaterThanOrEqual(-3);
  });

  test("accepts six ordered video keyframes with timestamps and sends exactly those images", async()=>{
    let seen=null;
    const h=createBraindanceSceneHandler({
      env,
      fetchImpl:async (_url,options)=>{seen=JSON.parse(options.body);return fakeReply(scene);}
    });
    const body=JSON.stringify({
      images:Array(6).fill(image),
      frameTimes:[0,1.5,3,6,9,12.5],
      notes:"Reconstruct the bed and desk from every view"
    });
    const req=new Request("http://localhost:8080/api/braindance/openai-scene",{
      method:"POST",
      headers:{"origin":"http://localhost:8080","content-type":"application/json"},
      body
    });
    const res=await h(req,{clientIp:"video-user"});
    expect(res.status).toBe(200);
    const payload=await res.json();
    expect(payload.frameCount).toBe(6);
    expect(payload.source).toBe("video-keyframe-visual-inference");
    expect(seen.input[0].content.filter(x=>x.type==="input_image")).toHaveLength(6);
    const labels=seen.input[0].content.filter(x=>x.type==="input_text").map(x=>x.text);
    expect(labels.some(x=>x.includes("Frame 6/6")&&x.includes("12.50s"))).toBe(true);
    expect(seen.input[0].content.every(x=>x.type!=="input_video")).toBe(true);
  });

  test("rejects mismatched and non-finite video times before making a paid call",async()=>{
    let calls=0;
    const h=createBraindanceSceneHandler({env,fetchImpl:async()=>{calls++;return fakeReply(scene);}});
    for(const times of [[0],["0",1],[-1,2],[0,3601],[{},1]]) {
      const req=new Request("http://localhost:8080/api/braindance/openai-scene",{
        method:"POST",headers:{"origin":"http://localhost:8080","content-type":"application/json"},
        body:JSON.stringify({images:[image,image],frameTimes:times})
      });
      expect((await h(req,{clientIp:"invalid-times"})).status).toBe(400);
    }
    expect(calls).toBe(0);
  });

  test("the public museum exposes the two-photo split-view, and GLB is imported through the existing viewer", async()=>{
    const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
    const [html,painting,app,frontend,docs,backend]=await Promise.all([
      read("public/braindance/index.html"),read("public/visualizations/braindance-room-investigator.html"),
      read("public/braindance/app.js"),read("public/braindance/openai-scene-client.js"),
      read("README.md"),read("server.ts")
    ]);
    expect(painting).toBe(html.replace(/<head\b[^>]*>/i,'$&\n  <base href="/braindance/">'));
    expect(html).toContain('id="openai-run"');
    expect(html).toContain('id="openai-photo-a"');
    expect(html).toContain('id="openai-photo-b"');
    expect(html).toContain('id="openai-scene-viewport"');
    expect(html).toContain('id="openai-consent"');
    expect(html).toContain('id="openai-video-file"');
    expect(html).toContain('id="openai-live-video"');
    expect(html).toContain('id="openai-record-toggle"');
    expect(html).toContain('id="openai-frame-list"');
    expect(frontend).toContain("new GLTFExporter()");
    expect(frontend).toContain("new TwoPhotoSceneViewer"); // fixed below if needed
    expect(app).toContain("onUseScene: async file =>");
    expect(docs).toContain("Webcam video and multi-photo reconstruction with OpenAI");
    expect(backend).toContain("createBraindanceSceneHandler");
  });
});
