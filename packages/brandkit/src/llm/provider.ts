import type { z } from "zod";

export type ContentPart =
  | { type: "text"; text: string }
  | { type: "image"; mediaType: "image/png" | "image/jpeg"; base64: string };

export interface CompletionRequest<T extends z.ZodType> {
  /** Stable task name, part of the cache key (e.g. "voice@3"). Bump the version when the prompt changes. */
  task: string;
  system: string;
  content: ContentPart[];
  schema: T;
  maxOutputTokens: number;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  usd: number;
}

export interface CompletionResult<T> {
  data: T;
  usage: Usage;
  model: string;
}

/** Anything that can turn a prompt + schema into validated JSON. */
export interface LlmProvider {
  readonly name: string;
  readonly model: string;
  complete<T extends z.ZodType>(req: CompletionRequest<T>, signal?: AbortSignal): Promise<CompletionResult<z.infer<T>>>;
  /** Upper-bound cost of a request before sending it, for the budget check. */
  estimateUsd(req: CompletionRequest<z.ZodType>): number;
}

/** USD per million tokens [input, output]. */
export const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
  "claude-fable-5-2": [8, 40],
  "claude-opus-5": [5, 25],
  "claude-sonnet-5": [2, 10],
};

export function priceOf(model: string): [number, number] {
  return PRICES[model] ?? [5, 25];
}

/** Rough token estimate: ~4 chars per token for text, ~1,600 per 1440x900 image after resize. */
export function estimateInputTokens(content: ContentPart[], system: string): number {
  let t = Math.ceil(system.length / 4) + 50;
  for (const p of content) t += p.type === "text" ? Math.ceil(p.text.length / 4) : 1_600;
  return t;
}
