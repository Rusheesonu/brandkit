import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { MemoryCache } from "../src/cache.js";
import { createBrandkitServer } from "../src/mcp/server.js";
import { FakeFetcher, recorded } from "./helpers.js";

async function connect() {
  const server = createBrandkitServer({ cache: new MemoryCache(), fetcher: new FakeFetcher(recorded("vercel.com")), provider: null });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}
const text = (r: Awaited<ReturnType<Client["callTool"]>>) => (r.content as { text: string }[])[0]!.text;

describe("MCP server", () => {
  it("exposes the five tools with descriptions", async () => {
    const c = await connect();
    const tools = (await c.listTools()).tools;
    expect(tools.map((t) => t.name).sort()).toEqual(["brand_prompt", "check_on_brand", "compare_sources", "extract_brand", "get_brand"]);
    expect(tools.every((t) => (t.description ?? "").length > 40)).toBe(true);
  });

  it("extracts, caches, and serves the kit as a tool result and a resource", async () => {
    const c = await connect();
    const miss = await c.callTool({ name: "get_brand", arguments: { domain: "vercel.com" } });
    expect(miss.isError).toBe(true);

    const res = await c.callTool({ name: "extract_brand", arguments: { url: "https://vercel.com" } });
    expect(res.isError).toBeFalsy();
    expect(JSON.parse(text(res)).domain).toBe("vercel.com");

    const got = await c.callTool({ name: "get_brand", arguments: { domain: "www.vercel.com" } });
    expect(JSON.parse(text(got)).name).toBeTruthy();

    const list = await c.listResources();
    expect(list.resources.map((r) => r.uri)).toContain("brand://vercel.com");
    const read = await c.readResource({ uri: "brand://vercel.com" });
    expect(JSON.parse((read.contents[0] as { text: string }).text).schemaVersion).toBe("1.0");

    const prompt = await c.callTool({ name: "brand_prompt", arguments: { domain: "vercel.com", for: "design" } });
    expect(text(prompt)).toMatch(/^<brand name=/);

    const check = await c.callTool({ name: "check_on_brand", arguments: { domain: "vercel.com", colors: ["#ff00ff"] } });
    expect(JSON.parse(text(check)).verdict).toBe("off-brand");

    const empty = await c.callTool({ name: "check_on_brand", arguments: { domain: "vercel.com" } });
    expect(empty.isError).toBe(true);
  });
});
