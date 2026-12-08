import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { estimateInputTokens, priceOf, type CompletionRequest, type CompletionResult, type LlmProvider } from "./provider.js";

export const DEFAULT_MODEL = "claude-opus-5-5";

export interface AnthropicProviderOptions {
  model?: string;
  apiKey?: string;
  /** Required for org-level keys that are not scoped to one workspace. */
  workspaceId?: string;
  /** Effort trades depth for tokens. Extraction is easy work, so low is the default. */
  effort?: "low" | "medium" | "high";
}

export class AnthropicProvider implements LlmProvider {
  readonly name = "anthropic";
  readonly model: string;
  private client: Anthropic;
  private effort: "low" | "medium" | "high";

  constructor(opts: AnthropicProviderOptions = {}) {
    this.model = opts.model ?? process.env.BRANDKIT_MODEL ?? DEFAULT_MODEL;
    this.effort = opts.effort ?? "low";
    const workspaceId = opts.workspaceId ?? process.env.ANTHROPIC_WORKSPACE_ID;
    this.client = new Anthropic({
      ...(opts.apiKey ? { apiKey: opts.apiKey } : {}),
      ...(workspaceId ? { defaultHeaders: { "anthropic-workspace-id": workspaceId } } : {}),
      maxRetries: 2,
    });
  }

  estimateUsd(req: CompletionRequest<z.ZodType>): number {
    const [inP, outP] = priceOf(this.model);
    // Thinking tokens bill as output; budget 2x the visible output for them at low effort.
    return (estimateInputTokens(req.content, req.system) * inP + req.maxOutputTokens * 3 * outP) / 1e6;
  }

  async complete<T extends z.ZodType>(req: CompletionRequest<T>, signal?: AbortSignal): Promise<CompletionResult<z.infer<T>>> {
    const content: Anthropic.ContentBlockParam[] = req.content.map((p) =>
      p.type === "text"
        ? { type: "text", text: p.text }
        : { type: "image", source: { type: "base64", media_type: p.mediaType, data: p.base64 } },
    );
    const response = await this.client.messages.parse(
      {
        model: this.model,
        max_tokens: req.maxOutputTokens * 4,
        system: req.system,
        messages: [{ role: "user", content }],
        output_config: { effort: this.effort, format: zodOutputFormat(req.schema) },
      },
      { signal },
    );
    if (response.stop_reason === "refusal") throw new Error("Model declined the request");
    if (response.stop_reason === "max_tokens") throw new Error("Model output was cut off (max_tokens)");
    if (response.parsed_output == null) throw new Error("Model returned output that did not match the schema");
    const [inP, outP] = priceOf(this.model);
    const u = response.usage;
    const inputTokens = u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    return {
      data: response.parsed_output as z.infer<T>,
      model: response.model,
      usage: { inputTokens, outputTokens: u.output_tokens, usd: (inputTokens * inP + u.output_tokens * outP) / 1e6 },
    };
  }
}

/** The default provider when credentials are present, else null (heuristic-only run). */
export function defaultProvider(opts: AnthropicProviderOptions = {}): LlmProvider | null {
  const hasKey = opts.apiKey || process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN;
  return hasKey ? new AnthropicProvider(opts) : null;
}
