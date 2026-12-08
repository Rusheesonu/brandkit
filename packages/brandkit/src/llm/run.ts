import type { z } from "zod";
import { sha256, type Cache } from "../cache.js";
import type { CompletionRequest, LlmProvider } from "./provider.js";

/**
 * Wraps a provider with the three guarantees extraction relies on:
 *   cache:    same task + model + content hash -> no model call
 *   budget:   a call that could push the run past maxUsd is skipped, not sent
 *   deadline: calls are aborted when the run's time is up
 * Every skip is recorded so the kit can say what's missing and why.
 */
export class ModelRunner {
  usd = 0;
  inputTokens = 0;
  outputTokens = 0;
  calls = 0;
  cacheHits = 0;
  private reserved = 0;

  constructor(
    readonly provider: LlmProvider,
    private cache: Cache,
    private maxUsd: number,
    private deadline: number,
  ) {}

  async run<T extends z.ZodType>(req: CompletionRequest<T>, contentHash: string): Promise<{ data: z.infer<T> } | { skipped: string }> {
    const key = `llm/${sha256(`${req.task}|${this.provider.model}|${contentHash}`)}`;
    const hit = await this.cache.get<{ data: unknown }>(key);
    if (hit) {
      const parsed = req.schema.safeParse(hit.data);
      if (parsed.success) {
        this.cacheHits++;
        return { data: parsed.data };
      }
    }
    const estimate = this.provider.estimateUsd(req);
    const left = this.maxUsd - this.usd - this.reserved;
    if (estimate > left) {
      return { skipped: `budget: needs up to $${estimate.toFixed(3)}, $${Math.max(0, left).toFixed(3)} left of the $${this.maxUsd} cap` };
    }
    const remaining = this.deadline - Date.now();
    if (remaining < 3_000) return { skipped: "timeout: no time left for a model call" };

    // Reserve the worst case now so parallel calls can't jointly overshoot the cap.
    this.reserved += estimate;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), remaining);
    try {
      const res = await this.provider.complete(req, ac.signal);
      this.calls++;
      this.usd += res.usage.usd;
      this.inputTokens += res.usage.inputTokens;
      this.outputTokens += res.usage.outputTokens;
      await this.cache.set(key, { data: res.data, model: res.model, at: new Date().toISOString() });
      return { data: res.data };
    } catch (err) {
      if (ac.signal.aborted) return { skipped: "timeout: model call ran past the deadline" };
      return { skipped: `model error: ${err instanceof Error ? err.message.split("\n")[0]!.slice(0, 160) : String(err)}` };
    } finally {
      clearTimeout(timer);
      this.reserved -= estimate;
    }
  }
}
