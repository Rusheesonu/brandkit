import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseTokenColor } from "../src/color.js";
import { reconcile, sameFamily } from "../src/conflicts.js";
import { extractBrand } from "../src/extract.js";
import { MemoryCache } from "../src/cache.js";
import { fetchSources, parseRepoSpec, pickRef } from "../src/sources/repo.js";
import { declarationsOf, formatOf, json5ToJson, parseTokens } from "../src/sources/tokens.js";
import { FakeFetcher, recorded } from "./helpers.js";

const fx = (f: string) => readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures/tokens", f), "utf8");
const parse = (f: string) => parseTokens(fx(f), formatOf(f)!);
const byName = (ts: ReturnType<typeof parse>, name: string) => ts.find((t) => t.name === name);

describe("token colors", () => {
  it.each([
    ["#533AFD", "#533afd"],
    ["rgb(83, 58, 253)", "#533afd"],
    ["hsl(222.2 47.4% 11.2%)", "#0f172a"],
    ["222.2 47.4% 11.2%", "#0f172a"], // shadcn-style bare HSL
    ["153.1deg 60.2% 52.7%", "#3ecf8e"], // Supabase's brand
    ["83 58 253", "#533afd"], // bare RGB channels
    ["oklch(0.645 0.246 16.439)", "#ff2056"], // checked against Chromium
    ["oklch(68.5% 0.169 237.323)", "#00a6f4"],
  ])("%s -> %s", (input, hex) => expect(parseTokenColor(input)).toBe(hex));

  it("ignores translucent overlays and non-colors", () => {
    for (const v of ["rgba(0,0,0,.1)", "#fa5d1966", "transparent", "var(--x)", "8px", "1 2"]) expect(parseTokenColor(v)).toBeNull();
  });
});

describe("token parsers", () => {
  it("reads CSS custom properties and resolves var() within the file", () => {
    const ts = parse("site.css");
    expect(byName(ts, "brand-primary")?.value).toBe("#533afd");
    expect(byName(ts, "accent")?.value).toBe("#533afd"); // var(--brand-primary)
    expect(byName(ts, "background")?.value).toBe("#ffffff"); // bare HSL
    expect(byName(ts, "font-sans")).toMatchObject({ kind: "font", value: "Sohne", line: 6 });
    expect(byName(ts, "font-size-lg")).toBeUndefined();
    // The first declaration wins: :root over .dark.
    expect(ts.filter((t) => t.name === "brand-primary")).toHaveLength(1);
  });

  it("reads SCSS and Less variables with references", () => {
    const ts = parse("vars.scss");
    expect(byName(ts, "color-link")?.value).toBe("#0060df");
    expect(byName(ts, "font-family-heading")?.value).toBe("Mozilla Headline");
    expect(byName(ts, "primary-less")?.value).toBe("#543afd");
  });

  it("reads W3C and Style Dictionary JSON with {references}", () => {
    const ts = parse("tokens.json");
    expect(byName(ts, "color.brand.primary")).toMatchObject({ value: "#ff5a36", line: 3 });
    expect(byName(ts, "color.text.default")?.value).toBe("#141414");
    expect(byName(ts, "font.family.body")).toMatchObject({ kind: "font", value: "Inter" });
  });

  it("reads JSON5 with object values and bare hex, without mangling quotes in strings", () => {
    const ts = parse("primer.json5");
    expect(byName(ts, "base.color.blue.5")).toMatchObject({ value: "#0969da", line: 5 });
    expect(byName(ts, "fgColor.accent")?.value).toBe("#0969da");
    expect(byName(ts, "palette.heat-100")?.value).toBe("#fa5d19");
    expect(JSON.parse(json5ToJson(`{ a: "'Mona Sans VF', sans-serif", b: 'it\\'s', }`))).toEqual({ a: "'Mona Sans VF', sans-serif", b: "it's" });
    const obj = parseTokens(`{ base: { black: { $value: { colorSpace: 'hsl', hex: '#1f2328' }, $type: 'color' } } }`, "json");
    expect(obj[0]?.value).toBe("#1f2328");
  });

  it("reads Tailwind-style theme objects, including one-line nested objects", () => {
    const ts = parse("tailwind.config.js");
    expect(byName(ts, "theme.extend.colors.brand.DEFAULT")?.value).toBe("#3ecf8e");
    expect(byName(ts, "theme.extend.colors.brand.dark")?.value).toBe("#1f1f1f");
    expect(byName(ts, "theme.extend.colors.background")?.value).toBe("#ffffff");
    expect(byName(ts, "theme.extend.fontFamily.sans")).toMatchObject({ kind: "font", value: "Manrope", line: 10 });
  });

  it("reads exported constants, as fonts when the file is about fonts", () => {
    const src = `export const POSTBOX = '#B80000';\nexport const REITH_SERIF =\n  'ReithSerif, Helvetica, serif';\n`;
    expect(parseTokens(src, "js")[0]).toMatchObject({ name: "POSTBOX", value: "#b80000" });
    expect(parseTokens(src, "js", { fontFile: true }).find((t) => t.kind === "font")).toMatchObject({ name: "REITH_SERIF", value: "ReithSerif", line: 2 });
  });

  it("reads YAML aliases", () => {
    const ts = parseTokens(`aliases:\n  # Colors\n  color-blue-50: '#0060df'\n  font-stack-mozilla-headline: "'Mozilla Headline', Arial, sans-serif"\n`, "yaml");
    expect(ts.map((t) => [t.name, t.value, t.line])).toEqual([
      ["color-blue-50", "#0060df", 3],
      ["font-stack-mozilla-headline", "Mozilla Headline", 4],
    ]);
  });

  it("resolves SCSS module references through a scope built from other files", () => {
    const yaml = `aliases:\n  font-stack-mozilla-text: "'Mozilla Text', Arial, sans-serif"\n`;
    const scss = `@use '../tokens';\n%theme {\n  --token-body-font-family: #{tokens.$font-stack-mozilla-text};\n}\n`;
    expect(parseTokens(scss, "scss")).toEqual([]); // alone, the value is unknown
    const ts = parseTokens(scss, "scss", { scope: declarationsOf(yaml, "yaml") });
    expect(ts[0]).toMatchObject({ name: "token-body-font-family", value: "Mozilla Text", line: 3 });
  });

  it("reads the family from a font-loader variable the repo never declares", () => {
    const ts = parseTokens(`:root {\n  --font-sans: var(--font-inter), Inter, sans-serif;\n  --font-heading: var(--font-manrope, var(--font-sans));\n}`, "css");
    expect(byName(ts, "font-heading")?.value).toBe("Manrope");
    expect(byName(ts, "font-sans")?.value).toBe("Inter");
  });
});

describe("fetching sources", () => {
  it("pins to the exact ref, not a branch that merely ends with the same name", () => {
    const out = ["f0f3784633aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\trefs/heads/someone/master", "f88693deb5bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb\trefs/heads/master"].join("\n");
    expect(pickRef(out, "master")).toBe("f88693deb5bbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
    expect(pickRef(out, "main")).toBeNull();
  });

  it("parses specs and fetches every repo before resolving across them", async () => {
    expect(parseRepoSpec("mozilla/protocol@main:a.scss, b.yml")).toEqual({ repo: "mozilla/protocol", ref: "main", paths: ["a.scss", "b.yml"] });
    const files: Record<string, string> = {
      "https://raw.githubusercontent.com/o/site/sha1/theme.scss": `--token-heading-font-family: #{tokens.$font-stack-headline};\n$brand: #533afd;`,
      "https://raw.githubusercontent.com/o/tokens/sha2/aliases.yml": `aliases:\n  font-stack-headline: "Sohne, sans-serif"\n`,
    };
    const fetchImpl = (async (url: string) => (files[url] ? new Response(files[url]) : new Response("", { status: 404 }))) as typeof fetch;
    const shas: Record<string, string> = { "o/site": "sha1", "o/tokens": "sha2" };
    const r = await fetchSources([parseRepoSpec("o/site@main:theme.scss,missing.css"), parseRepoSpec("o/tokens@main:aliases.yml")], { fetchImpl, resolveSha: async (repo) => shas[repo]! });
    expect(r.tokens.find((t) => t.name === "token-heading-font-family")).toMatchObject({ value: "Sohne", url: "https://github.com/o/site/blob/sha1/theme.scss#L1" });
    expect(r.tokens.find((t) => t.name === "brand")?.value).toBe("#533afd");
    expect(r.warnings.some((w) => w.includes("missing.css: 404"))).toBe(true);
  });
});

describe("reconcile", () => {
  it("matches families written differently, but not different families", () => {
    expect(sameFamily("BBC Reith Serif", "ReithSerif")).toBe(true);
    expect(sameFamily("Mona Sans VF", "Mona Sans")).toBe(true);
    expect(sameFamily("Mona Sans Mono", "Mona Sans VF")).toBe(false);
    expect(sameFamily("$font-stack-mozilla-headline", "Mozilla Headline")).toBe(false);
  });

  it("classes each role and font as agrees, drift, site-only or repo-only, citing both sides", async () => {
    const kit = await extractBrand("stripe.com", { fetcher: new FakeFetcher(recorded("stripe.com")), provider: null, cache: new MemoryCache() });
    const primary = kit.colors.roles.primary!;
    const at = (name: string, value: string, line: number) => ({ name, kind: "color" as const, value, raw: value, line, file: "t.css", url: `https://x/t.css#L${line}` });
    const report = reconcile(kit, {
      repo: "o/r",
      ref: "main",
      sha: "abc",
      warnings: [],
      tokens: [
        at("brand-primary", primary, 1),
        at("color-background", "#f4f4f4", 2), // visibly off-white: close, not equal
        at("brand-legacy", "#00ff00", 3), // a brand token the site never renders
        { name: "font-sans", kind: "font", value: "Inter", raw: "Inter", line: 4, file: "t.css", url: "https://x/t.css#L4" },
      ],
    });
    const item = (s: string) => report.items.find((i) => i.subject === s);
    expect(item("primary")).toMatchObject({ status: "agrees", repo: { name: "brand-primary", where: "t.css:1" } });
    expect(item("background")?.status).toBe("drift");
    expect(item("brand-legacy")?.status).toBe("repo-only");
    expect(item("heading font")).toMatchObject({ status: "drift", repo: { name: "font-sans", value: "Inter" } });
    expect(item("primary")?.site?.url).toMatch(/^https:\/\//);
    expect(report.summary.agrees + report.summary.drift + report.summary.siteOnly + report.summary.repoOnly).toBe(report.items.length);
  });
});
