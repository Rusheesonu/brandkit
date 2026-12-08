/**
 * Scripted stand-ins for the generating model and the judges. A --dry run and the tests
 * exercise every moving part (MCP tool loop, rendering, scoring, judging, stats) with them,
 * at no cost. The fake "agent" only knows what its context tells it, which is the point:
 * with no context it falls back to a generic page, so the pipeline's signal is visible.
 */
import type { z } from "zod";
import type { CompletionRequest, CompletionResult, LlmProvider } from "../src/llm/provider.js";
import type { Message, Model, Turn } from "./model.js";

const USAGE = { input: 0, output: 0, usd: 0 };

function page(o: { primary: string; background: string; text: string; heading: string; body: string; headline: string }) {
  return `\`\`\`html
<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;background:${o.background};color:${o.text};font-family:"${o.body}",sans-serif}
main{padding:140px 120px}h1{font:600 72px/1.05 "${o.heading}",sans-serif;margin:0 0 24px;color:${o.text}}
p{font-size:22px;max-width:640px;margin:0 0 40px}
a.cta{display:inline-block;background:${o.primary};color:#fff;padding:18px 28px;border-radius:8px;text-decoration:none}
</style></head><body><main><h1>${o.headline}</h1><p>Ask anything, get work done, right where you already work.</p><a class="cta" href="#">Try it now</a></main></body></html>
\`\`\``;
}

const GENERIC = { primary: "#2563eb", background: "#ffffff", text: "#111827", heading: "Inter", body: "Inter" };

function lastUserText(messages: Message[]): string {
  const m = [...messages].reverse().find((x) => x.role === "user");
  if (!m) return "";
  if (typeof m.content === "string") return m.content;
  return m.content.map((b) => ("text" in b ? b.text : "content" in b && typeof b.content === "string" ? b.content : "")).join("\n");
}

export class FakeModel implements Model {
  readonly id = "fake";
  async turn(req: Parameters<Model["turn"]>[0]): Promise<Turn> {
    if (req.system.includes("design.md")) {
      return { content: [{ type: "text", text: "# Design\n\n## Colors\n- Text: #111111\n- Background: #ffffff\n\n## Type\nA clean sans-serif.", citations: null }], stopReason: "end_turn", usage: USAGE };
    }
    const first = typeof req.messages[0]?.content === "string" ? req.messages[0].content : "";
    const name = /Design the hero section of (.+?)'s homepage/.exec(first)?.[1] ?? "Brand";
    const headline = `Meet ${name} Assistant`;
    if (req.tools?.length && req.messages.length === 1) {
      const domain = /\(domain: ([^)]+)\)/.exec(first)?.[1] ?? "";
      return {
        content: [{ type: "tool_use", id: "toolu_fake_1", name: "get_brand", input: { domain }, caller: { type: "direct" } } as Turn["content"][number]],
        stopReason: "tool_use",
        usage: USAGE,
      };
    }
    let o = { ...GENERIC, headline };
    const tool = req.messages.length > 1 ? lastUserText(req.messages) : "";
    if (tool) {
      try {
        const kit = JSON.parse(tool) as { colors: { roles: Record<string, string> }; typography: { fonts: { family: string; role: string }[] } };
        const r = kit.colors.roles;
        const font = (role: string) => kit.typography.fonts.find((f) => f.role === role)?.family;
        o = { ...o, primary: r.primary ?? o.primary, background: r.background ?? o.background, text: r.text ?? o.text, heading: font("heading") ?? o.heading, body: font("body") ?? font("heading") ?? o.body };
      } catch {
        /* not a kit: stay generic */
      }
    } else if (first.includes("<design_md>")) {
      const hex = /#[0-9a-f]{6}/i.exec(first.split("<design_md>")[1] ?? "")?.[0];
      if (hex) o = { ...o, text: hex };
    }
    return { content: [{ type: "text", text: page(o), citations: null }], stopReason: "end_turn", usage: USAGE };
  }
}

/** Judges that always answer the same way: a 5, a tie, and "I don't know this brand". */
export class FakeJudge implements LlmProvider {
  readonly name = "fake";
  readonly model = "fake";
  estimateUsd() {
    return 0;
  }
  async complete<T extends z.ZodType>(req: CompletionRequest<T>): Promise<CompletionResult<z.infer<T>>> {
    const data = req.task.startsWith("bench-visual")
      ? { score: 5, reason: "fake judge" }
      : req.task.startsWith("bench-voice")
        ? { winner: "tie", reason: "fake judge" }
        : { primary: null, font: null };
    return { data: req.schema.parse(data), model: "fake", usage: { inputTokens: 0, outputTokens: 0, usd: 0 } };
  }
}
