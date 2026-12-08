import { describe, expect, it } from "vitest";
import { MemoryCache } from "../src/cache.js";
import { checkColors, checkOnBrand, checkTextRules } from "../src/check.js";
import { extractBrand, getCachedBrand } from "../src/extract.js";
import { brandPrompt } from "../src/prompt.js";
import { BrandKit, brandKitJsonSchema } from "../src/schema.js";
import { FakeFetcher, FakeProvider, recorded } from "./helpers.js";

const voice = {
  summary: "Confident and precise, written for builders.",
  traits: [{ trait: "Precise", description: "Concrete numbers over adjectives" }],
  do: ["Lead with the outcome"],
  dont: ["Use hype words"],
  prefer: ["infrastructure", "revenue"],
  avoid: ["synergy"],
  styleNotes: "Short declaratives.",
  exampleQuotes: ["Financial infrastructure to grow your revenue.", "This line was invented by the model."],
  rewrite: "Grow your revenue on financial infrastructure built for it.",
};
const visual = { imagery: "Product UI and soft gradients", iconography: "Line icons", motifs: ["Diagonal stripes"], density: "balanced", layout: ["Left-aligned hero with product UI on the right"] };

describe("extractBrand on a recorded site", () => {
  it("produces a schema-valid kit with no model when none is configured", async () => {
    const kit = await extractBrand("stripe.com", { fetcher: new FakeFetcher(recorded("stripe.com")), provider: null, cache: new MemoryCache() });
    expect(BrandKit.safeParse(kit).success).toBe(true);
    expect(kit.colors.roles.primary).toBeTruthy();
    expect(kit.voice.source).toBe("heuristic");
    expect(kit.meta.cost.modelCalls).toBe(0);
    expect(kit.meta.skipped.map((s) => s.section).sort()).toEqual(["visual", "voice"]);
  });

  it("calls the model once per pass, verifies quotes, and caches by content", async () => {
    const snap = recorded("stripe.com");
    snap.pages[0]!.screenshot = "iVBORw0KGgo="; // the visual pass only needs *a* screenshot
    const cache = new MemoryCache();
    const provider = new FakeProvider({ voice, visual });
    const first = await extractBrand("stripe.com", { fetcher: new FakeFetcher(snap), provider, cache });
    expect(provider.calls).toBe(2);
    expect(first.voice.source).toBe("llm");
    expect(first.voice.examples.map((e) => e.quote)).toContain("Financial infrastructure to grow your revenue.");
    expect(first.voice.examples.map((e) => e.quote)).not.toContain("This line was invented by the model.");
    expect(first.meta.warnings.some((w) => w.includes("verbatim"))).toBe(true);
    expect(first.meta.cost.usd).toBeCloseTo(0.02);
    expect(first.visual.source).toBe("vision");
    expect(first.visual.layout).toEqual(["Left-aligned hero with product UI on the right"]);

    const second = await extractBrand("stripe.com", { fetcher: new FakeFetcher(snap), provider, cache });
    expect(provider.calls).toBe(2); // unchanged site: no new model calls
    expect(second.meta.cost).toMatchObject({ modelCalls: 0, usd: 0, cached: true });
    expect(await getCachedBrand("https://www.stripe.com/pricing", cache)).not.toBeNull();
  });

  it("skips model passes that would exceed the cost cap, and says so", async () => {
    const provider = new FakeProvider({ voice, visual }, 0.3);
    const snap = recorded("stripe.com");
    snap.pages[0]!.screenshot = "iVBORw0KGgo=";
    const kit = await extractBrand("stripe.com", { fetcher: new FakeFetcher(snap), provider, cache: new MemoryCache(), maxUsd: 0.4 });
    expect(provider.calls).toBe(1);
    expect(kit.meta.partial).toBe(true);
    expect(kit.meta.skipped.some((s) => s.reason.startsWith("budget"))).toBe(true);
    expect(kit.meta.cost.usd).toBeLessThanOrEqual(0.4);
  });
});

describe("on-brand checks and prompt", async () => {
  const kit = await extractBrand("linear.app", { fetcher: new FakeFetcher(recorded("linear.app")), provider: null, cache: new MemoryCache() });

  it("matches colors by perceptual distance", () => {
    const primary = kit.colors.roles.primary!;
    const { results } = checkColors(kit, [primary, "#ff0000"]);
    expect(results[0]?.status).toBe("match");
    expect(results[1]?.status).toBe("off");
  });

  it("flags hype words, exclamation marks and Title Case headlines", () => {
    const { checks, fixes } = checkTextRules(kit, "Leverage Our Cutting-Edge Platform Today!");
    expect(checks.find((c) => c.rule === "avoided words")?.pass).toBe(false);
    expect(fixes.length).toBeGreaterThanOrEqual(2);
  });

  it("scores and returns a verdict without a model", async () => {
    const r = await checkOnBrand(kit, { colors: [kit.colors.roles.primary!] });
    expect(r.score).toBe(100);
    expect(r.verdict).toBe("on-brand");
  });

  it("writes a compact prompt block", () => {
    const p = brandPrompt(kit);
    expect(p).toContain(`primary ${kit.colors.roles.primary}`);
    expect(p.length).toBeLessThan(3000);
    expect(brandPrompt(kit, { for: "writing" })).not.toContain("## Visual");
  });

  it("publishes a JSON Schema", () => {
    const schema = brandKitJsonSchema();
    expect(schema.type).toBe("object");
    expect(Object.keys(schema.properties as object)).toContain("colors");
  });
});
