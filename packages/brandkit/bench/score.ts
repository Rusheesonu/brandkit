/** Deterministic scoring of a rendered page against independent gold labels, plus summary stats. */
import { deltaE } from "../src/color.js";
import { sameFamily } from "../src/conflicts.js";
import type { GoldBrand } from "../evals/run.js";
import type { Measured } from "./render.js";

/** The same tolerance as the extraction eval: about one just-noticeable difference. */
export const COLOR_TOLERANCE = 0.04;
export const FIELDS = ["primary", "background", "text", "headingFont", "bodyFont"] as const;
export type Field = (typeof FIELDS)[number];
export type FieldScores = Record<Field, boolean>;

export function colorOk(got: string | null, want: string[]): boolean {
  return !!got && want.some((w) => deltaE(got, w) < COLOR_TOLERANCE);
}

/** Strict family match: spelling and vendor/format affixes may differ, the family may not. */
export function fontOk(got: string | null, want: string[]): boolean {
  return !!got && want.some((w) => sameFamily(got, w));
}

export function scorePage(m: Measured, gold: GoldBrand): FieldScores {
  return {
    // Any main call to action in the brand's primary counts: pages often pair it with a
    // neutral secondary button, and which one comes first is layout, not brand.
    primary: colorOk(m.primary, gold.primary) || (m.ctaFills ?? []).some((c) => colorOk(c, gold.primary)),
    background: colorOk(m.background, gold.background),
    text: colorOk(m.text, gold.text),
    headingFont: fontOk(m.headingFont, gold.headingFont),
    bodyFont: fontOk(m.bodyFont, gold.bodyFont),
  };
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

/** Seeded PRNG, so the confidence intervals in a report reproduce exactly. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/**
 * 95% bootstrap interval over brands: resample brands with replacement, keeping each
 * brand's runs together, because runs of one brand are not independent samples.
 */
export function bootstrap(perBrand: number[][], iters = 2000, seed = 7): [number, number] {
  const brands = perBrand.filter((xs) => xs.length);
  if (brands.length < 2) return [NaN, NaN];
  const r = rng(seed);
  const stats: number[] = [];
  for (let i = 0; i < iters; i++) {
    const sample: number[] = [];
    for (let j = 0; j < brands.length; j++) sample.push(...brands[Math.floor(r() * brands.length)]!);
    stats.push(mean(sample));
  }
  stats.sort((a, b) => a - b);
  return [stats[Math.floor(iters * 0.025)]!, stats[Math.floor(iters * 0.975)]!];
}
