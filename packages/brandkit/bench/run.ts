/**
 * npm run bench                   live run: Claude generates and judges (needs ANTHROPIC_API_KEY)
 * npm run bench -- --dry          the whole pipeline with scripted fakes: no key, no cost
 * npm run bench -- --score-only   re-render and re-score saved pages, no model calls
 * Flags: --brands a.com,b.com  --runs 2  --model claude-opus-5-5  --max-usd 40  --out <dir>
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { AnthropicProvider } from "../src/llm/anthropic.js";
import { runBench } from "./bench.js";
import { BENCH_BRANDS, benchGold } from "./brands.js";
import { FakeJudge, FakeModel } from "./fake.js";
import { ClaudeModel } from "./model.js";
import { report } from "./report.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values: a } = parseArgs({
  options: {
    dry: { type: "boolean" },
    "score-only": { type: "boolean" },
    brands: { type: "string" },
    runs: { type: "string", default: "2" },
    model: { type: "string", default: "claude-opus-5-5" },
    "max-usd": { type: "string", default: "40" },
    out: { type: "string" },
    concurrency: { type: "string", default: "3" },
  },
});

const dry = !!a.dry;
const outDir = path.resolve(a.out ?? path.join(here, dry ? "outputs-dry" : "outputs"));
const only = a.brands?.split(",").map((s) => s.trim());
const brands = only ? BENCH_BRANDS.filter((b) => only.includes(b.domain)) : BENCH_BRANDS;
// Credentials: ANTHROPIC_API_KEY, or a CLI sign-in (`ant auth login`), which the SDK reads itself.
if (!dry && !a["score-only"]) {
  try {
    await new ClaudeModel(a.model!).turn({ system: "Reply with ok.", messages: [{ role: "user", content: "ok" }], maxTokens: 16 });
  } catch (e) {
    console.error(`Can't reach the Claude API: ${e instanceof Error ? e.message : e}`);
    console.error("Sign in with `ant auth login` or set ANTHROPIC_API_KEY. --dry runs the pipeline with no model; --score-only re-scores saved pages.");
    process.exit(1);
  }
}

const t0 = Date.now();
const results = await runBench({
  brands,
  gold: benchGold(),
  model: dry ? new FakeModel() : new ClaudeModel(a.model!),
  judge: dry ? new FakeJudge() : new AnthropicProvider({ model: a.model!, effort: "low" }),
  kitProvider: dry ? null : new AnthropicProvider({ model: a.model! }),
  runs: Number(a.runs),
  outDir,
  snapshotDir: path.join(here, "../evals/snapshots"),
  referenceDir: path.join(here, "reference"),
  scoreOnly: !!a["score-only"],
  maxUsd: Number(a["max-usd"]),
  concurrency: Number(a.concurrency),
  log: (l) => console.error(l),
});
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "results.json"), JSON.stringify(results, null, 2) + "\n");
await writeFile(path.join(outDir, "REPORT.md"), report(results));
console.log(report(results));
console.error(`\n${results.pages.length} pages, $${results.cost.totalUsd.toFixed(2)}, ${Math.round((Date.now() - t0) / 1000)}s -> ${path.relative(process.cwd(), outDir)}`);
