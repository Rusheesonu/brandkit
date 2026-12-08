import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ElementSample, Fetcher, PageSnapshot, SiteSnapshot } from "../src/fetchers/types.js";
import type { CompletionRequest, CompletionResult, LlmProvider } from "../src/llm/provider.js";
import type { z } from "zod";

const here = path.dirname(fileURLToPath(import.meta.url));

export function recorded(domain: string): SiteSnapshot {
  return JSON.parse(gunzipSync(readFileSync(path.join(here, "../evals/snapshots", `${domain}.json.gz`))).toString("utf8"));
}

let n = 0;
export function el(partial: Partial<ElementSample> & Pick<ElementSample, "kind">): ElementSample {
  return {
    selector: `div.e${n++}`,
    tag: partial.kind === "heading" ? `h${partial.level ?? 1}` : partial.kind === "button" ? "button" : partial.kind === "link" ? "a" : "p",
    text: "Some text that is long enough to count as copy",
    area: 20_000,
    top: 100,
    aboveFold: true,
    color: { hex: "#111111", alpha: 1 },
    backgroundColor: null,
    effectiveBackground: "#ffffff",
    borderColor: null,
    backgroundImage: null,
    fontFamily: "Inter, sans-serif",
    fontSize: 16,
    fontWeight: 400,
    lineHeight: 24,
    letterSpacing: "normal",
    textTransform: "none",
    borderRadius: "0px",
    boxShadow: "",
    ...partial,
  };
}

export function page(partial: Partial<PageSnapshot> = {}): PageSnapshot {
  return {
    url: "https://acme.test/",
    finalUrl: "https://acme.test/",
    kind: "home",
    title: "Acme | Build faster",
    lang: "en",
    meta: {},
    headLinks: [],
    manifest: null,
    rootBackground: "#ffffff",
    rootColor: "#111111",
    elements: [],
    cssVariables: [],
    fontFaces: [],
    resources: [],
    logoCandidates: [],
    copy: [],
    screenshotPalette: [],
    internalLinks: [],
    ...partial,
  };
}

export function site(pages: PageSnapshot[], domain = "acme.test"): SiteSnapshot {
  return { inputUrl: domain, domain, fetcher: "fake", pages, warnings: [] };
}

export class FakeFetcher implements Fetcher {
  readonly name = "fake";
  calls = 0;
  constructor(private snap: SiteSnapshot) {}
  async fetch() {
    this.calls++;
    return structuredClone(this.snap);
  }
}

/** A provider that returns canned data per task and counts calls. */
export class FakeProvider implements LlmProvider {
  readonly name = "fake";
  readonly model = "claude-opus-5-5";
  calls = 0;
  constructor(private responses: Record<string, unknown>, private usd = 0.01) {}
  estimateUsd() {
    return this.usd;
  }
  async complete<T extends z.ZodType>(req: CompletionRequest<T>): Promise<CompletionResult<z.infer<T>>> {
    this.calls++;
    const task = req.task.split("@")[0]!;
    if (!(task in this.responses)) throw new Error(`no fake response for ${task}`);
    return { data: req.schema.parse(this.responses[task]), model: this.model, usage: { inputTokens: 1000, outputTokens: 200, usd: this.usd } };
  }
}
