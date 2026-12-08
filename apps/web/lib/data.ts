import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const DATA = path.join(process.cwd(), "data");

export type Condition = "none" | "design-md" | "brandkit-mcp";
export const CONDITIONS: Condition[] = ["none", "design-md", "brandkit-mcp"];
export const LABELS: Record<Condition, string> = { none: "No brand context", "design-md": "design.md", "brandkit-mcp": "brandkit over MCP" };
export const FIELDS = ["primary", "background", "text", "headingFont", "bodyFont"] as const;
export type Field = (typeof FIELDS)[number];
export const FIELD_LABEL: Record<Field, string> = { primary: "Primary color", background: "Background", text: "Text color", headingFont: "Heading font", bodyFont: "Body font" };

export interface Summary {
  fieldAccuracy: number;
  fieldCi: [number, number];
  perField: Record<Field, number>;
  visual: number;
  visualCi: [number, number];
  voiceWinRate: number;
  pages: number;
}

export interface Bench {
  version: string;
  model: string;
  runs: number;
  createdAt: string;
  brands: { domain: string; name: string; familiar: boolean; error?: string }[];
  pages: {
    domain: string;
    condition: Condition;
    run: number;
    measured: { primary: string | null; background: string | null; text: string | null; headingFont: string | null; bodyFont: string | null; copy: string };
    fields: Record<Field, boolean>;
    fieldScore: number;
    visual: { score: number; reason: string } | null;
    toolCalls: string[];
    contextChars: number;
  }[];
  summary: Record<"all" | "familiar" | "unfamiliar", Record<Condition, Summary> & { brands: number }>;
  judge: { voiceConsistency: number; voiceComparisons: number };
  cost: { totalUsd: number };
}

export async function loadBench(): Promise<Bench | null> {
  const raw = await readFile(path.join(DATA, "bench.json"), "utf8").catch(() => null);
  return raw ? (JSON.parse(raw) as Bench) : null;
}

export interface ConflictItem {
  subject: string;
  status: "agrees" | "drift" | "site-only" | "repo-only";
  site: { value: string; where: string; url?: string } | null;
  repo: { name: string; value: string; where: string; url?: string } | null;
  deltaE: number | null;
  note: string;
}

export interface ConflictReport {
  domain: string;
  repo: string;
  sha: string | null;
  checkedAt: string;
  summary: { agrees: number; drift: number; siteOnly: number; repoOnly: number };
  items: ConflictItem[];
  warnings: string[];
  closeness?: string;
}

export async function loadConflicts(): Promise<ConflictReport[]> {
  const dir = path.join(DATA, "conflicts");
  const files = (await readdir(dir).catch(() => [])).filter((f) => f.endsWith(".json"));
  const all = await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(dir, f), "utf8")) as ConflictReport));
  return all.sort((a, b) => b.summary.drift + b.summary.siteOnly - (a.summary.drift + a.summary.siteOnly) || a.domain.localeCompare(b.domain));
}

export const pct = (x: number | undefined) => (x === undefined || !Number.isFinite(x) ? "–" : `${Math.round(x * 100)}%`);
export const one = (x: number | undefined) => (x === undefined || !Number.isFinite(x) ? "–" : x.toFixed(1));
