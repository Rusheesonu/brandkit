import { z } from "zod";
import type { ElementSample, SiteSnapshot } from "../fetchers/types.js";
import type { ModelRunner } from "../llm/run.js";
import type { Evidence, Visual } from "../schema.js";

/**
 * Visual style. Corner radius, shadows and gradients are read from computed styles.
 * Imagery, iconography and motifs need eyes, so one vision call looks at the
 * homepage screenshot. Density is measured, and the model may only refine it.
 */

function px(v: string): number | null {
  const m = /^([\d.]+)px/.exec(v.trim());
  return m ? parseFloat(m[1]!) : null;
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

export function measureVisual(site: SiteSnapshot): Omit<Visual, "source" | "imagery" | "iconography" | "motifs" | "layout" | "confidence"> {
  const els = site.pages.flatMap((p) => p.elements.map((e) => ({ e, page: p.finalUrl })));
  const evidence: Evidence[] = [];
  const shaped = els.filter(({ e }) => e.kind === "button" || e.kind === "card" || e.kind === "input");
  const radii = shaped.map(({ e }) => ({ r: px(e.borderRadius), e })).filter((x): x is { r: number; e: ElementSample } => x.r !== null);
  const buttons = radii.filter((x) => x.e.kind === "button");
  const r = median((buttons.length >= 3 ? buttons : radii).map((x) => x.r));
  const btnHeights = shaped.filter(({ e }) => e.kind === "button").map(({ e }) => Math.sqrt(e.area / 4));
  let style: Visual["cornerRadius"]["style"] = "sharp";
  if (r !== null) {
    if (r >= 999 || (btnHeights.length && r >= (median(btnHeights) ?? 40) / 2 - 2) || r >= 24) style = "pill";
    else if (r >= 10) style = "rounded";
    else if (r >= 3) style = "soft";
  }
  const ex = radii.find((x) => x.r === r);
  if (ex) evidence.push({ source: site.pages[0]!.finalUrl, method: "computed-style", selector: ex.e.selector, detail: `border-radius: ${ex.e.borderRadius}` });

  const cards = els.filter(({ e }) => e.kind === "card" || e.kind === "button");
  const shadowed = cards.filter(({ e }) => e.boxShadow && !/^(rgba\([^)]*,\s*0\)\s*)?0px 0px 0px/.test(e.boxShadow));
  const share = cards.length ? shadowed.length / cards.length : 0;
  const blur = median(shadowed.map(({ e }) => parseFloat(/\b\d+px\s+(\d+(?:\.\d+)?)px/.exec(e.boxShadow)?.[1] ?? "0")));
  const shadows: Visual["shadows"] = share < 0.05 ? "none" : share > 0.3 && (blur ?? 0) >= 16 ? "pronounced" : "subtle";
  if (shadowed[0]) evidence.push({ source: shadowed[0].page, method: "computed-style", selector: shadowed[0].e.selector, detail: `box-shadow: ${shadowed[0].e.boxShadow.slice(0, 80)}` });

  const gradients = els.some(({ e }) => e.backgroundImage?.includes("gradient") && e.area > 40_000);

  // Density: share of the first viewport covered by text-bearing elements.
  const home = site.pages[0]!;
  const fold = home.elements.filter((e) => e.aboveFold && (e.kind === "text" || e.kind === "heading" || e.kind === "button" || e.kind === "link"));
  const covered = fold.reduce((s, e) => s + Math.min(e.area, 200_000), 0) / (1440 * 900);
  const density: Visual["density"] = covered < 0.12 ? "airy" : covered > 0.32 ? "dense" : "balanced";

  return { density, cornerRadius: { px: r, style }, shadows, gradients, evidence };
}

const VisualLlm = z.object({
  imagery: z.string(),
  iconography: z.string(),
  motifs: z.array(z.string()),
  layout: z.array(z.string()),
  density: z.enum(["airy", "balanced", "dense"]),
});

const SYSTEM = `You are an art director describing a brand's visual style for designers and image-generation agents.
You see the first screen of the brand's homepage. Describe only what is visible. Be specific and short.
- imagery: the kind of imagery used (photography, illustration, 3D renders, product UI screenshots, abstract shapes...) and its treatment, in one sentence.
- iconography: icon style in one short phrase (line, filled, duotone, emoji, none visible...).
- motifs: 2-4 recurring visual motifs, a few words each.
- density: airy, balanced or dense.
- layout: 3-5 short lines a designer needs to rebuild this first screen: how the hero is arranged (centered, split, left-aligned), how the headline is treated (size, weight, case, color), what sits beside or under it (product UI, photo, illustration), what the buttons look like (fill, shape, outline), and how sections are separated. Describe structure, not copy.`;

export async function extractVisual(site: SiteSnapshot, runner: ModelRunner | null, contentHash: string): Promise<{ visual: Visual; skipped?: string }> {
  const measured = measureVisual(site);
  const base: Visual = { source: "heuristic", imagery: null, iconography: null, motifs: [], layout: [], confidence: 0.5, ...measured };
  const shot = site.pages[0]?.screenshot;
  if (!shot) return { visual: base, skipped: "no screenshot (fetcher does not render pages)" };
  if (!runner) return { visual: base, skipped: "no model configured (set ANTHROPIC_API_KEY)" };

  const res = await runner.run(
    {
      task: "visual@1",
      system: SYSTEM,
      content: [
        { type: "image", mediaType: site.pages[0]!.screenshotMediaType ?? "image/png", base64: shot },
        { type: "text", text: `Brand: ${site.domain}. Measured from CSS: corner radius ${measured.cornerRadius.px ?? "n/a"}px (${measured.cornerRadius.style}), shadows ${measured.shadows}, density ${measured.density}.` },
      ],
      schema: VisualLlm,
      maxOutputTokens: 400,
    },
    contentHash,
  );
  if ("skipped" in res) return { visual: base, skipped: res.skipped };
  return {
    visual: {
      ...base,
      source: "vision",
      imagery: res.data.imagery,
      iconography: res.data.iconography,
      motifs: res.data.motifs.slice(0, 5),
      layout: res.data.layout.slice(0, 5),
      density: res.data.density,
      confidence: 0.75,
      evidence: [...measured.evidence, { source: site.pages[0]!.finalUrl, method: "vision" as const, detail: "homepage first viewport, 1440x900" }].slice(0, 5),
    },
  };
}
