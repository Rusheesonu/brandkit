import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BENCH_EXTRA, BRANDS } from "../evals/brands.js";
import type { GoldBrand } from "../evals/run.js";

const evals = path.join(path.dirname(fileURLToPath(import.meta.url)), "../evals");

/** The 20 dev-set brands plus Rainbrand and three of its customers. */
export const BENCH_BRANDS = [...BRANDS, ...BENCH_EXTRA];

/** Independent gold labels: gold.json for the dev set, gold.bench.json for the extra four. */
export function benchGold(): Record<string, GoldBrand> {
  const read = (f: string) => (JSON.parse(readFileSync(path.join(evals, f), "utf8")) as { brands: Record<string, GoldBrand> }).brands;
  return { ...read("gold.json"), ...read("gold.bench.json") };
}
