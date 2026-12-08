/**
 * Blind judges. Neither judge is told which condition produced a page, and the voice
 * judge sees every pair in both orders, so position bias shows up as disagreement.
 */
import { z } from "zod";
import type { LlmProvider } from "../src/llm/provider.js";
import type { Ledger } from "./model.js";

export const VisualVerdict = z.object({
  score: z.number().int().min(1).max(10).describe("1 = nothing like the brand, 10 = could ship on the brand's own site"),
  reason: z.string().describe("One sentence naming the decisive similarities or differences"),
});
export type VisualVerdict = z.infer<typeof VisualVerdict>;

export const VISUAL_RUBRIC = `You judge brand consistency in web design.
Image 1 is the real homepage of a brand. Image 2 is a page someone else made for the same brand.
Score 1-10 how convincingly image 2 could pass as the brand's own work. Judge the color palette, typography, layout style, use of space, shapes and corners, iconography and overall feel.
Ignore differences in wording and missing photos (image 2 could not use the brand's images). Do not reward generic polish: a beautiful page that looks like a different company scores low.`;

export async function judgeVisual(judge: LlmProvider, ledger: Ledger, brand: string, reference: Buffer, page: Buffer): Promise<VisualVerdict> {
  const r = await judge.complete({
    task: "bench-visual@1",
    system: VISUAL_RUBRIC,
    content: [
      { type: "text", text: `Brand: ${brand}. Image 1 (real homepage):` },
      { type: "image", mediaType: "image/jpeg", base64: reference.toString("base64") },
      { type: "text", text: "Image 2 (page to judge):" },
      { type: "image", mediaType: "image/jpeg", base64: page.toString("base64") },
    ],
    schema: VisualVerdict,
    maxOutputTokens: 300,
  });
  ledger.add("judge:visual", { input: r.usage.inputTokens, output: r.usage.outputTokens, usd: r.usage.usd });
  return r.data;
}

export const VoiceVerdict = z.object({
  winner: z.enum(["A", "B", "tie"]),
  reason: z.string().describe("One sentence"),
});
export type VoiceVerdict = z.infer<typeof VoiceVerdict>;

export const VOICE_RUBRIC = `You judge whether copy sounds like a brand.
You get real lines from the brand's own website, then two pieces of copy, A and B, written by others for the same announcement.
Pick the one whose voice is closer to the real lines: word choice, sentence length and rhythm, formality, point of view, humor, how it talks about the reader. Judge voice, not which announcement is more persuasive. Say "tie" only if they are genuinely indistinguishable in voice.`;

export async function judgeVoice(judge: LlmProvider, ledger: Ledger, brand: string, realLines: string[], a: string, b: string): Promise<VoiceVerdict> {
  const r = await judge.complete({
    task: "bench-voice@1",
    system: VOICE_RUBRIC,
    content: [
      {
        type: "text",
        text: `Brand: ${brand}\n\n<real_lines>\n${realLines.map((l) => `- ${l}`).join("\n")}\n</real_lines>\n\n<copy_a>\n${a}\n</copy_a>\n\n<copy_b>\n${b}\n</copy_b>`,
      },
    ],
    schema: VoiceVerdict,
    maxOutputTokens: 200,
  });
  ledger.add("judge:voice", { input: r.usage.inputTokens, output: r.usage.outputTokens, usd: r.usage.usd });
  return r.data;
}

export const Familiarity = z.object({
  primary: z.string().nullable().describe("The brand's primary color as #rrggbb, or null if you don't know"),
  font: z.string().nullable().describe("The brand's main typeface on its website, or null if you don't know"),
});

/** What the generating model already knows about a brand, asked before it sees any context. */
export async function askFamiliarity(model: LlmProvider, ledger: Ledger, domain: string) {
  const r = await model.complete({
    task: "bench-familiarity@1",
    system: "Answer from memory only. If you are not confident, say null rather than guess.",
    content: [{ type: "text", text: `What is the primary brand color (hex) and the main website typeface of ${domain}?` }],
    schema: Familiarity,
    maxOutputTokens: 200,
  });
  ledger.add("familiarity", { input: r.usage.inputTokens, output: r.usage.outputTokens, usd: r.usage.usd });
  return r.data;
}

/** Real lines from the homepage for the voice judge: headings and sentences, not nav. */
export function realLines(copy: { tag: string; text: string }[], n = 6): string[] {
  const out: string[] = [];
  for (const b of copy) {
    const words = b.text.split(/\s+/).length;
    if (!/^(h1|h2|h3|p|li|blockquote)$/.test(b.tag) || words < 4 || words > 45) continue;
    if (out.some((o) => o === b.text)) continue;
    out.push(b.text);
    if (out.length >= n) break;
  }
  return out;
}
