/**
 * The bench talks to models through this one interface, so the whole pipeline (agent
 * loop over MCP, judges, scoring) runs against a scripted fake in tests and --dry runs.
 */
import Anthropic from "@anthropic-ai/sdk";
import { priceOf } from "../src/llm/provider.js";

export type Block = Anthropic.ContentBlockParam;
export type Message = { role: "user" | "assistant"; content: string | Block[] };
export interface Tool {
  name: string;
  description: string;
  input_schema: Record<string, unknown>;
}

export interface Turn {
  /** Assistant content blocks, as the API returns them. */
  content: (Anthropic.TextBlock | Anthropic.ToolUseBlock | { type: "thinking" | "redacted_thinking"; [k: string]: unknown })[];
  stopReason: string | null;
  usage: { input: number; output: number; usd: number };
}

export interface Model {
  readonly id: string;
  turn(req: { system: string; messages: Message[]; tools?: Tool[]; maxTokens: number; effort?: "low" | "medium" | "high" }): Promise<Turn>;
}

export function textOf(t: Turn): string {
  return t.content.flatMap((b) => (b.type === "text" ? [(b as Anthropic.TextBlock).text] : [])).join("\n");
}

/** Claude through the official SDK. Streams, because page generation runs long. */
export class ClaudeModel implements Model {
  private client: Anthropic;
  constructor(
    readonly id: string,
    workspaceId = process.env.ANTHROPIC_WORKSPACE_ID,
  ) {
    this.client = new Anthropic({ maxRetries: 3, ...(workspaceId ? { defaultHeaders: { "anthropic-workspace-id": workspaceId } } : {}) });
  }

  async turn(req: Parameters<Model["turn"]>[0]): Promise<Turn> {
    const msg = await this.client.messages
      .stream({
        model: this.id,
        max_tokens: req.maxTokens,
        system: req.system,
        messages: req.messages as Anthropic.MessageParam[],
        ...(req.tools?.length ? { tools: req.tools as Anthropic.Tool[] } : {}),
        output_config: { effort: req.effort ?? "low" },
      })
      .finalMessage();
    const [inP, outP] = priceOf(this.id);
    const u = msg.usage;
    const input = u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    return { content: msg.content as Turn["content"], stopReason: msg.stop_reason, usage: { input, output: u.output_tokens, usd: (input * inP + u.output_tokens * outP) / 1e6 } };
  }
}

/** Running cost across a bench run, by phase. */
export class Ledger {
  readonly phases: Record<string, { calls: number; input: number; output: number; usd: number }> = {};
  add(phase: string, u: Turn["usage"]) {
    const p = (this.phases[phase] ??= { calls: 0, input: 0, output: 0, usd: 0 });
    p.calls++;
    p.input += u.input;
    p.output += u.output;
    p.usd += u.usd;
  }
  get usd() {
    return Object.values(this.phases).reduce((s, p) => s + p.usd, 0);
  }
}
