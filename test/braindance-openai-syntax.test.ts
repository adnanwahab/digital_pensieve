import { test, expect } from "bun:test";
import { readFile } from "node:fs/promises";

test("Braindance OpenAI client and server compile without resolving the Three.js CDN", async () => {
  const root = new URL("../", import.meta.url);
  const paths = [
    ["public/braindance/openai-scene-client.js", "js"],
    ["public/braindance/app.js", "js"],
    ["braindance/openai-scene-server.ts", "ts"]
  ];
  for (const [path, loader] of paths) {
    const source = await readFile(new URL(path, root), "utf8");
    const transpiler = new Bun.Transpiler({ loader });
    const transformed = transpiler.transformSync(source);
    expect(transformed.length).toBeGreaterThan(200);
  }
});
