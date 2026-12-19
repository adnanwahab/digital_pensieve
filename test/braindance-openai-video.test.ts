import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { evenlySpacedIndices, sampleTimestamps, candidateSummary, sourceFrameLabel, MAX_OPENAI_SCENE_FRAMES, MAX_VIDEO_CANDIDATES } from "../public/braindance/openai-video-frames.js";

describe("Braindance OpenAI webcam video frame selection",()=>{
  test("spreads camera frames across the clip without duplicates",()=>{
    expect(evenlySpacedIndices(24,8)).toEqual([0,3,7,10,13,16,20,23]);
    expect(evenlySpacedIndices(3,8)).toEqual([0,1,2]);
    expect(evenlySpacedIndices(1,8)).toEqual([0]);
    expect(evenlySpacedIndices(0)).toEqual([]);
    expect(MAX_OPENAI_SCENE_FRAMES).toBe(12);
    expect(MAX_VIDEO_CANDIDATES).toBe(36);
  });
  test("uses time-spaced samples, preserving the first and last usable video views",()=>{
    const times=sampleTimestamps(60,36);
    expect(times.length).toBeGreaterThan(10);
    expect(times.length).toBeLessThanOrEqual(36);
    expect(times[0]).toBeGreaterThanOrEqual(0);
    expect(times.at(-1)).toBeLessThanOrEqual(60);
    for(let i=1;i<times.length;i++)expect(times[i]).toBeGreaterThan(times[i-1]);
    expect(()=>sampleTimestamps(121,36)).toThrow("2 minutes");
    expect(()=>sampleTimestamps(NaN)).toThrow();
  });
  test("preserves candidate order while selecting only checked frame IDs",()=>{
    const frames=[{id:"a"},{id:"b"},{id:"c"}];
    const summary=candidateSummary(frames,new Set(["a","c","stale"]));
    expect(summary).toMatchObject({total:3,selected:2,valid:true,frameIds:["a","c"],staleKeys:["stale"]});
    expect(sourceFrameLabel({name:"Desk",time:3.5},1)).toContain("3.5s");
  });
  test("the video modal includes explicit recording, preview and multi-frame consent",async()=>{
    const read=p=>readFile(new URL("../"+p,import.meta.url),"utf8");
    const [source,painting,client,server]=await Promise.all([
      read("public/braindance/index.html"),
      read("public/visualizations/braindance-room-investigator.html"),
      read("public/braindance/openai-scene-client.js"),
      read("braindance/openai-scene-server.ts")
    ]);
    expect(painting).toBe(source.replace(/<head\b[^>]*>/i,'$&\n  <base href="/braindance/">'));
    for(const id of ["openai-live-video","openai-clip-video","openai-record-toggle","openai-capture-still","openai-frame-list","openai-video-file","openai-photo-files","openai-consent"])
      expect(source).toContain('id="'+id+'"');
    expect(client).toContain("new RoomVideoRecorder");
    expect(client).toContain("setInterval(recordFrame,2000)");
    expect(client).toContain("frameTimes:shots.map");
    expect(client).toContain("recorder?.dispose()");
    expect(client).toContain("requestController?.abort()");
    expect(client).toContain("!$('openai-consent').checked");

    expect(server).toContain("maxImages:MAX_SCENE_IMAGES");
    expect(source).toContain("The original video stays in my browser");
  });
});
