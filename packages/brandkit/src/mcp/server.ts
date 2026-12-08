import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "node:http";
import { z } from "zod";
import { reconcile } from "../conflicts.js";
import { fetchSources, parseRepoSpec } from "../sources/repo.js";
import { FileCache, type Cache } from "../cache.js";
import { checkOnBrand } from "../check.js";
import { extractBrand, getCachedBrand, GENERATOR, listCachedBrands } from "../extract.js";
import { PlaywrightFetcher } from "../fetchers/playwright.js";
import type { Fetcher } from "../fetchers/types.js";
import { defaultProvider } from "../llm/anthropic.js";
import type { LlmProvider } from "../llm/provider.js";
import { brandPrompt } from "../prompt.js";
import type { BrandKit } from "../schema.js";
import { domainOf } from "../url.js";

export interface ServerDeps {
  cache?: Cache;
  fetcher?: Fetcher;
  provider?: LlmProvider | null;
  maxUsd?: number;
}

const json = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value, null, 2) }] });
const error = (message: string) => ({ isError: true, content: [{ type: "text" as const, text: message }] });

/** Kits carry inline SVG and long evidence trails; agents rarely need all of it in context. */
function compact(kit: BrandKit) {
  return {
    ...kit,
    colors: { ...kit.colors, cssVariables: kit.colors.cssVariables.slice(0, 24) },
    logo: {
      ...kit.logo,
      primary: kit.logo.primary && { ...kit.logo.primary, svg: kit.logo.primary.svg && kit.logo.primary.svg.length > 4000 ? `${kit.logo.primary.svg.slice(0, 200)}… (truncated; full SVG at brand://${kit.domain})` : kit.logo.primary.svg },
    },
  };
}

export function createBrandkitServer(deps: ServerDeps = {}): McpServer {
  const cache = deps.cache ?? new FileCache();
  const provider = deps.provider === undefined ? defaultProvider() : deps.provider;
  let fetcher = deps.fetcher;
  const getFetcher = () => (fetcher ??= new PlaywrightFetcher());

  const server = new McpServer(
    { name: "brandkit", version: GENERATOR.split("@")[1]! },
    {
      instructions:
        "brandkit gives you a brand's colors, fonts, logo, voice and visual style as structured JSON. " +
        "Before writing copy or designing for a brand, call brand_prompt (or extract_brand first if the brand is new). " +
        "Use check_on_brand to verify copy or colors before you hand them back.",
    },
  );

  server.registerTool(
    "extract_brand",
    {
      title: "Extract brand kit",
      description:
        "Read a brand's website (homepage plus about, pricing and product pages) and return its brand kit: color roles with hex values and WCAG contrast, fonts with sources, logo URLs and inline SVG, tone of voice, and visual style. Every field carries evidence and a confidence score. Takes 10-40s on first run; unchanged sites are served from cache without model calls.",
      inputSchema: {
        url: z.string().describe("Website URL or bare domain, e.g. stripe.com"),
        pages: z.number().int().min(1).max(6).optional().describe("Pages to read including the homepage (default 4)"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ url, pages }, extra) => {
      const token = extra._meta?.progressToken;
      let step = 0;
      try {
        const kit = await extractBrand(url, {
          fetcher: getFetcher(),
          provider,
          cache,
          maxUsd: deps.maxUsd ?? Number(process.env.BRANDKIT_MAX_USD ?? 0.5),
          maxPages: pages,
          onProgress: (message) => {
            if (token !== undefined) {
              void extra.sendNotification({ method: "notifications/progress", params: { progressToken: token, progress: ++step, total: 4, message } }).catch(() => {});
            }
          },
        });
        return json(compact(kit));
      } catch (err) {
        return error(`Could not extract ${url}: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
  );

  server.registerTool(
    "get_brand",
    {
      title: "Get cached brand kit",
      description: "Return the most recently extracted brand kit for a domain, without fetching anything. Fails if the brand hasn't been extracted yet.",
      inputSchema: { domain: z.string().describe("e.g. stripe.com") },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ domain }) => {
      const kit = await getCachedBrand(domain, cache);
      return kit ? json(compact(kit)) : error(`No kit cached for ${domainOf(domain)}. Call extract_brand first.`);
    },
  );

  server.registerTool(
    "check_on_brand",
    {
      title: "Check on-brand",
      description:
        "Score copy and/or colors against a brand (0-100) and return specific fixes. Colors are matched to the palette by perceptual distance; copy is checked for sentence length, point of view, off-brand words, punctuation and headline case, plus a model review when available.",
      inputSchema: {
        domain: z.string().describe("A domain that has been extracted"),
        text: z.string().optional().describe("Copy to check"),
        colors: z.array(z.string()).optional().describe("Hex colors to check, e.g. ['#635bff']. Two colors are also checked as a text/background pair."),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ domain, text, colors }) => {
      if (!text && !colors?.length) return error("Pass text, colors, or both.");
      const kit = await getCachedBrand(domain, cache);
      if (!kit) return error(`No kit cached for ${domainOf(domain)}. Call extract_brand first.`);
      return json(await checkOnBrand(kit, { text, colors }, provider));
    },
  );

  server.registerTool(
    "compare_sources",
    {
      title: "Compare brand sources",
      description:
        "Compare what a brand's website renders with the design tokens it publishes in public GitHub repos. Returns each color role and font as agrees, drift (close or same-named but different), site-only, or repo-only, citing the page element and the token file line (pinned to a commit) for both sides. It reports conflicts; it does not decide which source is right.",
      inputSchema: {
        domain: z.string().describe("A domain that has been extracted"),
        repos: z
          .array(z.string())
          .min(1)
          .max(4)
          .describe("Token sources as owner/name[@ref]:path[,path], e.g. 'supabase/supabase@master:apps/www/styles/globals.css'"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ domain, repos }) => {
      const kit = await getCachedBrand(domain, cache);
      if (!kit) return error(`No kit cached for ${domainOf(domain)}. Call extract_brand first.`);
      let specs;
      try {
        specs = repos.map(parseRepoSpec);
      } catch (e) {
        return error(e instanceof Error ? e.message : String(e));
      }
      return json(reconcile(kit, await fetchSources(specs)));
    },
  );

  server.registerTool(
    "brand_prompt",
    {
      title: "Brand prompt",
      description: "Return a compact system-prompt block (about 400 tokens) with the brand's voice rules, colors, type and visual style. Put it in your context before writing or designing for the brand.",
      inputSchema: {
        domain: z.string().describe("A domain that has been extracted"),
        for: z.enum(["writing", "design", "both"]).optional().describe("Trim the block to what the task needs (default both)"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ domain, for: mode }) => {
      const kit = await getCachedBrand(domain, cache);
      if (!kit) return error(`No kit cached for ${domainOf(domain)}. Call extract_brand first.`);
      return { content: [{ type: "text", text: brandPrompt(kit, { for: mode }) }] };
    },
  );

  server.registerResource(
    "brand",
    new ResourceTemplate("brand://{domain}", {
      list: async () => ({
        resources: (await listCachedBrands(cache)).map((d) => ({ uri: `brand://${d}`, name: d, mimeType: "application/json", description: `Brand kit for ${d}` })),
      }),
      complete: { domain: async (value) => (await listCachedBrands(cache)).filter((d) => d.startsWith(value)) },
    }),
    { title: "Brand kit", description: "A cached brand kit as JSON (schema brandkit 1.0)", mimeType: "application/json" },
    async (uri, { domain }) => {
      const kit = await getCachedBrand(String(domain), cache);
      if (!kit) throw new Error(`No kit cached for ${domain}`);
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(kit, null, 2) }] };
    },
  );

  server.registerPrompt(
    "on_brand",
    {
      title: "Write on-brand",
      description: "Start a writing or design task with the brand's guidelines loaded",
      argsSchema: { domain: z.string(), task: z.string() },
    },
    async ({ domain, task }) => {
      const kit = await getCachedBrand(domain, cache);
      const block = kit ? brandPrompt(kit) : `(No kit for ${domain} yet: call extract_brand first.)`;
      return { messages: [{ role: "user", content: { type: "text", text: `${block}\n\nFollow the brand guidelines above.\n\nTask: ${task}` } }] };
    },
  );

  return server;
}

export async function startStdio(deps?: ServerDeps) {
  const server = createBrandkitServer(deps);
  await server.connect(new StdioServerTransport());
  process.stderr.write(`brandkit MCP server on stdio (${GENERATOR})\n`);
}

/** Stateless Streamable HTTP at POST /mcp: one server per request, shared cache and browser. */
export async function startHttp(port: number, deps: ServerDeps = {}) {
  const shared: ServerDeps = { ...deps, cache: deps.cache ?? new FileCache(), fetcher: deps.fetcher ?? new PlaywrightFetcher() };
  const http = createServer(async (req, res) => {
    if (req.url === "/health") {
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ ok: true, version: GENERATOR }));
      return;
    }
    if (!req.url?.startsWith("/mcp")) {
      res.writeHead(404).end();
      return;
    }
    if (req.method !== "POST") {
      res.writeHead(405, { allow: "POST" }).end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed (stateless server: POST only)" }, id: null }));
      return;
    }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    let body: unknown;
    try {
      body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    } catch {
      res.writeHead(400).end(JSON.stringify({ jsonrpc: "2.0", error: { code: -32700, message: "Parse error" }, id: null }));
      return;
    }
    const server = createBrandkitServer(shared);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  });
  await new Promise<void>((resolve) => http.listen(port, resolve));
  process.stderr.write(`brandkit MCP server on http://localhost:${port}/mcp (${GENERATOR})\n`);
  return http;
}
