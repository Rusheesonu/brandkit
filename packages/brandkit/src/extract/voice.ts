import { z } from "zod";
import type { CopyBlock, SiteSnapshot } from "../fetchers/types.js";
import type { ModelRunner } from "../llm/run.js";
import type { Voice } from "../schema.js";

/**
 * Tone of voice in two layers. Code measures what can be measured (sentence length,
 * reading grade, pronoun mix, headline casing, recurring phrases). One small model
 * call adds the judgment (traits, do/don't, a rewrite), and its example quotes are
 * checked against the real copy: anything not found verbatim on the site is dropped.
 */

export const GENERIC_SENTENCE = "We offer a wide range of solutions to help your business grow and succeed.";

const STOP = new Set(
  "a an the and or but if of to in on for with at by from as is are was were be been being it its this that these those you your yours we our us they them their i me my he she his her not no so do does did can could will would should may might must have has had more most all any some each every than then there here what which who whom when where why how into over under about after before up down out off just also only very get got make made new now one two see learn read sign log start try free get more today".split(
    " ",
  ),
);

export interface Corpus {
  blocks: (CopyBlock & { page: string })[];
  text: string;
}

export function buildCorpus(site: SiteSnapshot, maxChars = 14_000): Corpus {
  const seen = new Set<string>();
  const blocks: Corpus["blocks"] = [];
  for (const page of site.pages) {
    for (const b of page.copy) {
      const t = b.text.trim();
      if (seen.has(t) || /^(©|copyright)|cookie|privacy policy|all rights reserved/i.test(t)) continue;
      seen.add(t);
      blocks.push({ ...b, page: page.finalUrl });
    }
  }
  let text = "";
  for (const b of blocks) {
    const line = `[${b.tag}] ${b.text}\n`;
    if (text.length + line.length > maxChars) break;
    text += line;
  }
  return { blocks, text };
}

export function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
    .map((s) => s.trim())
    .filter((s) => s.split(" ").length >= 3);
}

export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

export function measure(corpus: Corpus): Voice["sentenceStyle"] {
  const prose = corpus.blocks.filter((b) => b.tag === "p" || b.tag === "li" || b.tag === "blockquote" || b.tag === "dd").map((b) => b.text);
  // Each block ends a sentence even without punctuation (cards, list items).
  const sents = prose.flatMap((p) => sentences(/[.!?]$/.test(p.trim()) ? p : `${p.trim()}.`));
  const words = sents.flatMap((s) => s.split(/\s+/));
  const avgWords = sents.length ? words.length / sents.length : 0;
  const syl = words.reduce((s, w) => s + syllables(w), 0);
  const grade = sents.length && words.length ? 0.39 * avgWords + 11.8 * (syl / words.length) - 15.59 : 0;

  const all = corpus.blocks.map((b) => b.text.toLowerCase()).join(" ");
  const count = (re: RegExp) => all.match(re)?.length ?? 0;
  const we = count(/\b(we|our|us|we're|we've)\b/g);
  const you = count(/\b(you|your|you're|yours)\b/g);
  const total = we + you;
  const person: Voice["sentenceStyle"]["person"] = total < 4 ? "third" : you > we * 2 ? "second" : we > you * 2 ? "first-plural" : "mixed";

  const heads = corpus.blocks.filter((b) => /^h[1-3]$/.test(b.tag)).map((b) => b.text).filter((t) => t.split(" ").length >= 3);
  const caseOf = (t: string) => {
    if (t === t.toUpperCase() && /[A-Z]/.test(t)) return "upper";
    const ws = t.split(/\s+/).filter((w) => /^[A-Za-z]/.test(w) && w.length > 3);
    if (ws.length >= 2 && ws.every((w) => /^[A-Z]/.test(w))) return "title";
    return "sentence";
  };
  const cases = heads.map(caseOf);
  const top = (["sentence", "title", "upper"] as const).map((c) => ({ c, n: cases.filter((x) => x === c).length })).sort((a, b) => b.n - a.n)[0]!;
  const headlineCase = !cases.length ? "sentence" : top.n / cases.length >= 0.7 ? top.c : "mixed";

  return {
    avgWords: Math.round(avgWords * 10) / 10,
    person,
    readingGrade: Math.round(Math.max(0, grade) * 10) / 10,
    headlineCase,
    notes: null,
  };
}

/** Recurring content words and two-word phrases, a crude but honest vocabulary. */
export function vocabulary(corpus: Corpus, brand: string): string[] {
  const counts = new Map<string, number>();
  for (const b of corpus.blocks) {
    const ws = b.text.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").split(/\s+/).filter(Boolean);
    const boost = /^h[1-3]$/.test(b.tag) ? 2 : 1;
    for (let i = 0; i < ws.length; i++) {
      const w = ws[i]!;
      if (w.length > 3 && !STOP.has(w) && w !== brand && !/^\d+$/.test(w)) counts.set(w, (counts.get(w) ?? 0) + boost);
      const n = ws[i + 1];
      if (n && !STOP.has(w) && !STOP.has(n) && w.length > 2 && n.length > 2 && w !== brand && n !== brand) {
        counts.set(`${w} ${n}`, (counts.get(`${w} ${n}`) ?? 0) + boost * 1.5);
      }
    }
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= 3)
    .sort((a, b) => b[1] - a[1])
    .map(([w]) => w)
    .slice(0, 10);
}

function heuristicExamples(corpus: Corpus): Voice["examples"] {
  const pick: Voice["examples"] = [];
  const h1 = corpus.blocks.find((b) => b.tag === "h1" && b.text.split(" ").length >= 2);
  if (h1) pick.push({ quote: h1.text, source: h1.page });
  const h2 = corpus.blocks.find((b) => b.tag === "h2" && b.text.split(" ").length >= 4 && b !== h1);
  if (h2) pick.push({ quote: h2.text, source: h2.page });
  const p = corpus.blocks.find((b) => b.tag === "p" && b.text.split(" ").length >= 10 && b.text.split(" ").length <= 40);
  if (p) pick.push({ quote: p.text, source: p.page });
  return pick.slice(0, 3);
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

/** Keep only quotes that really appear on the site, and attach the page they came from. */
export function verifyQuotes(quotes: string[], corpus: Corpus): Voice["examples"] {
  const out: Voice["examples"] = [];
  for (const q of quotes) {
    const nq = norm(q).replace(/^["']|["']$/g, "");
    if (nq.length < 8) continue;
    const block = corpus.blocks.find((b) => norm(b.text).includes(nq));
    if (block && !out.some((o) => norm(o.quote) === nq)) out.push({ quote: q.trim().replace(/^["“]|["”]$/g, ""), source: block.page });
  }
  return out.slice(0, 3);
}

const VoiceLlm = z.object({
  summary: z.string(),
  traits: z.array(z.object({ trait: z.string(), description: z.string() })),
  do: z.array(z.string()),
  dont: z.array(z.string()),
  prefer: z.array(z.string()),
  avoid: z.array(z.string()),
  styleNotes: z.string(),
  exampleQuotes: z.array(z.string()),
  rewrite: z.string(),
});

const SYSTEM = `You are a brand strategist who writes voice guidelines that other writers and AI agents follow.
You are given copy scraped from a company's website, one block per line, tagged with its HTML element.
Describe how this specific brand sounds, grounded in the copy. Be concrete and specific to this brand; never generic advice that would fit any company.
- summary: one sentence.
- traits: 3-5 voice traits, each with a one-line description tied to how the copy actually reads.
- do / dont: 4-6 short imperative rules each, specific enough to act on.
- prefer: 6-10 words or short phrases the brand reaches for (from the copy). avoid: 4-8 words that would sound off-brand.
- styleNotes: one or two sentences on rhythm, sentence shape, punctuation habits.
- exampleQuotes: exactly 5 lines copied VERBATIM from the copy that best show the voice (character for character, no edits, no ellipses).
- rewrite: rewrite the generic sentence you are given in this brand's voice. Keep the meaning, match their length and rhythm.`;

export async function extractVoice(site: SiteSnapshot, runner: ModelRunner | null, contentHash: string, warnings: string[]): Promise<{ voice: Voice; skipped?: string }> {
  const corpus = buildCorpus(site);
  const style = measure(corpus);
  const brand = site.domain.split(".")[0]!;
  const heuristic: Voice = {
    source: "heuristic",
    summary: null,
    traits: [],
    do: [],
    dont: [],
    vocabulary: { prefer: vocabulary(corpus, brand), avoid: [] },
    sentenceStyle: style,
    examples: heuristicExamples(corpus),
    rewrite: null,
    confidence: corpus.blocks.length > 20 ? 0.45 : 0.25,
  };
  if (corpus.text.length < 200) return { voice: heuristic, skipped: "not enough copy on the site" };
  if (!runner) return { voice: heuristic, skipped: "no model configured (set ANTHROPIC_API_KEY)" };

  const res = await runner.run(
    {
      task: "voice@1",
      system: SYSTEM,
      content: [
        {
          type: "text",
          text: `Brand: ${site.domain}\nMeasured: average ${style.avgWords} words per sentence, reading grade ${style.readingGrade}, addresses the reader in ${style.person} person, ${style.headlineCase}-case headlines.\n\nGeneric sentence to rewrite: "${GENERIC_SENTENCE}"\n\n<copy>\n${corpus.text}</copy>`,
        },
      ],
      schema: VoiceLlm,
      maxOutputTokens: 1_400,
    },
    contentHash,
  );
  if ("skipped" in res) return { voice: heuristic, skipped: res.skipped };
  const v = res.data;
  let examples = verifyQuotes(v.exampleQuotes, corpus);
  const dropped = v.exampleQuotes.length - examples.length;
  if (dropped > 0) warnings.push(`voice: dropped ${dropped} example quote(s) the model returned that do not appear verbatim on the site`);
  if (examples.length < 3) examples = [...examples, ...heuristic.examples.filter((h) => !examples.some((e) => e.quote === h.quote))].slice(0, 3);
  return {
    voice: {
      source: "llm",
      summary: v.summary,
      traits: v.traits.slice(0, 6),
      do: v.do.slice(0, 8),
      dont: v.dont.slice(0, 8),
      vocabulary: { prefer: v.prefer.slice(0, 12), avoid: v.avoid.slice(0, 10) },
      sentenceStyle: { ...style, notes: v.styleNotes },
      examples,
      rewrite: { generic: GENERIC_SENTENCE, onBrand: v.rewrite },
      confidence: Math.min(0.9, 0.55 + Math.min(corpus.blocks.length, 100) / 400 + (dropped === 0 ? 0.05 : -0.1)),
    },
  };
}
