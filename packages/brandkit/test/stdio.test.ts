import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FileCache } from "../src/cache.js";
import { extractBrand } from "../src/extract.js";
import { brandKitJsonSchema, SCHEMA_VERSION } from "../src/schema.js";
import { FakeFetcher, recorded } from "./helpers.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cli = path.join(root, "dist/cli.js");

describe("published JSON Schema", () => {
  it("matches the zod schema (run `npm run schema` after changing it)", async () => {
    const file = JSON.parse(await readFile(path.join(root, "schema", `brandkit-${SCHEMA_VERSION}.json`), "utf8"));
    expect(file).toEqual(JSON.parse(JSON.stringify(brandKitJsonSchema())));
  });
});

// The README's Claude Desktop and Cursor snippets run `npx -y @rushi98/brandkit mcp`, which executes
// dist/cli.js with the `mcp` subcommand. Drive exactly that over real stdio.
describe.skipIf(!existsSync(cli))("MCP over stdio, as the client snippets launch it", () => {
  let dir: string;
  let client: Client;

  beforeAll(async () => {
    dir = await mkdtemp(path.join(tmpdir(), "brandkit-stdio-"));
    await extractBrand("vercel.com", { fetcher: new FakeFetcher(recorded("vercel.com")), provider: null, cache: new FileCache(dir) });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [cli, "mcp"],
      env: { ...(process.env as Record<string, string>), BRANDKIT_CACHE_DIR: dir, ANTHROPIC_API_KEY: "" },
      stderr: "pipe",
    });
    client = new Client({ name: "stdio-test", version: "0" });
    await client.connect(transport);
  });

  afterAll(async () => {
    await client?.close();
    await rm(dir, { recursive: true, force: true });
  });

  it("lists the five tools", async () => {
    const names = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(names).toEqual(["brand_prompt", "check_on_brand", "compare_sources", "extract_brand", "get_brand"]);
  });

  it("serves cached kits as resources and prompts", async () => {
    expect((await client.listResources()).resources.map((r) => r.uri)).toContain("brand://vercel.com");
    const r = await client.callTool({ name: "brand_prompt", arguments: { domain: "vercel.com", for: "design" } });
    expect((r.content as { text: string }[])[0]!.text).toMatch(/<brand name="Vercel"/);
  });
});
