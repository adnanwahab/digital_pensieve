import {test,expect} from "bun:test";
import {readFile} from "node:fs/promises";
test("Fly production image includes the server-only Braindance OpenAI module",async()=>{
  const root=new URL("../",import.meta.url);
  const [dockerfile,server,module]=await Promise.all([
    readFile(new URL("Dockerfile",root),"utf8"),
    readFile(new URL("server.ts",root),"utf8"),
    readFile(new URL("braindance/openai-scene-server.ts",root),"utf8")
  ]);
  expect(dockerfile).toContain("COPY braindance ./braindance");
  expect(server).toContain('from "./braindance/openai-scene-server.ts"');
  expect(module).toContain("export function createBraindanceSceneHandler");
});
