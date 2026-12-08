import { pct, type BenchResults, type ConditionSummary } from "./bench.js";
import { CONDITIONS, LABELS } from "./conditions.js";
import { FIELDS } from "./score.js";

const FIELD_LABEL = { primary: "Primary color", background: "Background", text: "Text color", headingFont: "Heading font", bodyFont: "Body font" };
const ci = ([lo, hi]: [number, number], f: (x: number) => string) => (Number.isFinite(lo) ? `${f(lo)}–${f(hi)}` : "–");
const num = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : "–");

export function report(r: BenchResults): string {
  const s = r.summary;
  const head = `| | ${CONDITIONS.map((c) => LABELS[c]).join(" | ")} |\n|---|${CONDITIONS.map(() => ":-:").join("|")}|`;
  const row = (label: string, f: (c: ConditionSummary) => string) => `| ${label} | ${CONDITIONS.map((c) => f(s.all[c])).join(" | ")} |`;
  const lines = [
    `# BrandBench ${r.version}`,
    "",
    `${s.all.brands} brands × ${CONDITIONS.length} conditions × ${r.runs} runs. Generator and judges: \`${r.model}\`. Cost $${r.cost.totalUsd.toFixed(2)}.`,
    "",
    head,
    row("**On-brand fields** (rendered colors and fonts match gold)", (c) => `**${pct(c.fieldAccuracy)}** <sub>${ci(c.fieldCi, pct)}</sub>`),
    ...FIELDS.map((f) => row(`&nbsp;&nbsp;${FIELD_LABEL[f]}`, (c) => pct(c.perField[f]))),
    row("**Looks like the brand** (blind visual judge, 1–10)", (c) => `**${num(c.visual)}** <sub>${ci(c.visualCi, num)}</sub>`),
    row("**Sounds like the brand** (pairwise voice win rate)", (c) => pct(c.voiceWinRate)),
    "",
    "### Brands the model already knows vs. brands it doesn't",
    "",
    `| On-brand fields | ${CONDITIONS.map((c) => LABELS[c]).join(" | ")} |\n|---|${CONDITIONS.map(() => ":-:").join("|")}|`,
    `| Familiar (${s.familiar.brands}) | ${CONDITIONS.map((c) => pct(s.familiar[c].fieldAccuracy)).join(" | ")} |`,
    `| Unfamiliar (${s.unfamiliar.brands}) | ${CONDITIONS.map((c) => pct(s.unfamiliar[c].fieldAccuracy)).join(" | ")} |`,
    "",
    `Voice judge consistency across order swaps: ${pct(r.judge.voiceConsistency)} of ${r.judge.voiceComparisons} pairs (inconsistent pairs count as ties). Intervals are 95% bootstrap over brands.`,
  ];
  const failed = r.brands.filter((b) => b.error);
  if (failed.length) lines.push("", `Failed: ${failed.map((b) => `${b.domain} (${b.error})`).join("; ")}`);
  return lines.join("\n") + "\n";
}
