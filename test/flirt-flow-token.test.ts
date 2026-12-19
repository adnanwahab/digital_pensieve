import { describe, expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { handleFlirtFlowToken, mintLiveKitToken } from "../flirt-flow-token.ts";

const ENV = { LIVEKIT_URL: "wss://example.livekit.cloud", LIVEKIT_API_KEY: "APIkey", LIVEKIT_API_SECRET: "s3cret" };

function decode(token: string) {
  const [h, p, s] = token.split(".");
  const expected = createHmac("sha256", ENV.LIVEKIT_API_SECRET).update(`${h}.${p}`).digest("base64url");
  return { header: JSON.parse(Buffer.from(h, "base64url").toString()), payload: JSON.parse(Buffer.from(p, "base64url").toString()), validSig: s === expected };
}

const call = (path: string, env: Record<string, string | undefined> = ENV, headers: Record<string, string> = {}) => {
  const req = new Request(`http://localhost:8080${path}`, { headers });
  return handleFlirtFlowToken(req, new URL(req.url), env);
};

describe("flirt flow token", () => {
  test("mints a correctly signed LiveKit JWT", async () => {
    const t = await mintLiveKitToken({ apiKey: "APIkey", apiSecret: "s3cret", room: "r", identity: "me", canPublish: true });
    const { header, payload, validSig } = decode(t);
    expect(validSig).toBe(true);
    expect(header.alg).toBe("HS256");
    expect(payload.iss).toBe("APIkey");
    expect(payload.sub).toBe("me");
    expect(payload.video).toMatchObject({ room: "r", roomJoin: true, canPublish: true, canSubscribe: true });
    expect(payload.exp).toBeGreaterThan(payload.nbf);
  });

  test("ignores other paths", async () => {
    expect(await call("/api/other")).toBeNull();
  });

  test("503 when LiveKit env is missing", async () => {
    expect((await call("/api/flirt-flow/token", {}))!.status).toBe(503);
  });

  test("viewer token cannot publish", async () => {
    const res = (await call("/api/flirt-flow/token?room=abc"))!;
    const body = await res.json();
    expect(body.url).toBe(ENV.LIVEKIT_URL);
    expect(body.room).toBe("abc");
    expect(decode(body.token).payload.video.canPublish).toBe(false);
  });

  test("publisher allowed on localhost without a key", async () => {
    const body = await (await call("/api/flirt-flow/token?role=publisher"))!.json();
    expect(decode(body.token).payload.video.canPublish).toBe(true);
  });

  test("publisher behind Fly needs the key", async () => {
    expect((await call("/api/flirt-flow/token?role=publisher", ENV, { "fly-client-ip": "1.2.3.4" }))!.status).toBe(403);
    const env = { ...ENV, FLIRT_FLOW_PUBLISH_KEY: "pk" };
    expect((await call("/api/flirt-flow/token?role=publisher&key=nope", env))!.status).toBe(403);
    expect((await call("/api/flirt-flow/token?role=publisher&key=pk", env))!.status).toBe(200);
  });

  test("bad room names fall back to the default", async () => {
    const body = await (await call("/api/flirt-flow/token?room=../../x"))!.json();
    expect(body.room).toBe("flirt-flow");
  });
});
