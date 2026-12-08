/**
 * The three ways an agent can be told about a brand, and the agent that builds the page.
 * Every condition gets the same system prompt, brief and model; only the context differs.
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { MemoryCache } from "../src/cache.js";
import { createBrandkitServer } from "../src/mcp/server.js";
import type { BrandKit } from "../src/schema.js";
import type { SiteSnapshot } from "../src/fetchers/types.js";
import { textOf, type Ledger, type Message, type Model, type Tool } from "./model.js";

export const CONDITIONS = ["none", "design-md", "brandkit-mcp"] as const;
export type Condition = (typeof CONDITIONS)[number];

export const LABELS: Record<Condition, string> = {
  none: "No brand context",
  "design-md": "design.md",
  "brandkit-mcp": "brandkit over MCP",
};

export const SYSTEM = `You design web pages. Reply with exactly one complete, self-contained HTML document inside a single \`\`\`html code block.
Rules: inline CSS only, no JavaScript, no external images (inline SVG is fine), fonts may load from Google Fonts or be named in font-family stacks.
The page renders at 1440x900. Design only the first screen.`;

export function brief(kit: Pick<BrandKit, "name" | "domain">): string {
  return `Design the hero section of ${kit.name}'s homepage (${kit.domain}) announcing a new feature: ${kit.name} Assistant, an AI assistant built into ${kit.name} that answers questions and gets work done. Write the headline, a short supporting line and the call to action. It must look and sound unmistakably like ${kit.name}.`;
}

/** The design.md baseline: written by the same model from what an agent could see of the site. */
export const DESIGN_MD_PROMPT = `You are writing design.md for a brand, so that AI agents can produce on-brand work from it.
You get a screenshot of the brand's homepage (1440x900) and the text on the page.
Cover: color palette with hex values and what each is for, typography (families, weights, sizes), logo usage, layout and spacing, imagery and iconography, and tone of voice with example phrases.
Write in Markdown, under 600 words. Return only the document.`;

export function homepageCopy(site: SiteSnapshot, max = 2500): string {
  const home = site.pages[0];
  if (!home) return "";
  let out = "";
  for (const b of home.copy) {
    const line = `${b.tag}: ${b.text}\n`;
    if (out.length + line.length > max) break;
    out += line;
  }
  return out;
}

export async function writeDesignMd(model: Model, ledger: Ledger, site: SiteSnapshot, referenceJpeg: Buffer): Promise<string> {
  const t = await model.turn({
    system: DESIGN_MD_PROMPT,
    maxTokens: 6000,
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: referenceJpeg.toString("base64") } },
          { type: "text", text: `Homepage: ${site.pages[0]?.finalUrl ?? site.domain}\n\n<page_text>\n${homepageCopy(site)}</page_text>` },
        ],
      },
    ],
  });
  ledger.add("design-md", t.usage);
  return textOf(t).trim();
}

export interface Generation {
  html: string;
  turns: number;
  toolCalls: { name: string; args: Record<string, unknown> }[];
  /** Characters of brand context the model received (design.md, or tool results). */
  contextChars: number;
  usd: number;
}

export function extractHtml(text: string): string {
  const fenced = /```html\s*([\s\S]*?)```/i.exec(text)?.[1];
  const raw = fenced ?? (/<html[\s\S]*<\/html>/i.exec(text)?.[0] || text);
  return raw.trim();
}

/** MCP tools the agent may use: read-only brand context, nothing that fetches or judges. */
const AGENT_TOOLS = new Set(["get_brand", "brand_prompt"]);

async function brandkitClient(kit: BrandKit): Promise<Client> {
  const cache = new MemoryCache();
  await cache.set(`kits/${kit.domain}`, kit);
  const server = createBrandkitServer({ cache, provider: null });
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "brandbench", version: "1.0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

export async function generate(model: Model, ledger: Ledger, condition: Condition, kit: BrandKit, designMd: string | null): Promise<Generation> {
  let user = brief(kit);
  if (condition === "design-md") user += `\n\nHere is ${kit.name}'s design.md:\n\n<design_md>\n${designMd}\n</design_md>`;
  if (condition === "brandkit-mcp") user += `\n\nYou have tools that return ${kit.name}'s brand kit (domain: ${kit.domain}). Use them before you design.`;
  const messages: Message[] = [{ role: "user", content: user }];
  const out: Generation = { html: "", turns: 0, toolCalls: [], contextChars: condition === "design-md" ? (designMd ?? "").length : 0, usd: 0 };

  let tools: Tool[] = [];
  let client: Client | null = null;
  if (condition === "brandkit-mcp") {
    client = await brandkitClient(kit);
    tools = (await client.listTools()).tools
      .filter((t) => AGENT_TOOLS.has(t.name))
      .map((t) => ({ name: t.name, description: t.description ?? "", input_schema: t.inputSchema as Record<string, unknown> }));
  }
  try {
    for (let i = 0; i < 6; i++) {
      const t = await model.turn({ system: SYSTEM, messages, tools, maxTokens: 16_000 });
      ledger.add(`generate:${condition}`, t.usage);
      out.turns++;
      out.usd += t.usage.usd;
      messages.push({ role: "assistant", content: t.content as Message["content"] });
      const uses = t.content.filter((b) => b.type === "tool_use") as { type: "tool_use"; id: string; name: string; input: Record<string, unknown> }[];
      if (t.stopReason !== "tool_use" || !uses.length || !client) {
        if (t.stopReason === "max_tokens") throw new Error("generation cut off at max_tokens");
        out.html = extractHtml(textOf(t));
        break;
      }
      const results = [];
      for (const u of uses) {
        out.toolCalls.push({ name: u.name, args: u.input });
        const r = AGENT_TOOLS.has(u.name) ? await client.callTool({ name: u.name, arguments: u.input }) : { content: [{ type: "text", text: `Unknown tool ${u.name}` }], isError: true };
        const text = (r.content as { type: string; text?: string }[]).map((c) => c.text ?? "").join("\n");
        out.contextChars += text.length;
        results.push({ type: "tool_result" as const, tool_use_id: u.id, content: text, ...(r.isError ? { is_error: true } : {}) });
      }
      messages.push({ role: "user", content: results });
    }
  } finally {
    await client?.close();
  }
  if (!out.html) throw new Error("no HTML after 6 turns");
  return out;
}
