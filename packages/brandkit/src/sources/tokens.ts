/**
 * Read design tokens out of the files design systems actually publish: CSS custom
 * properties, SCSS/Less variables, YAML aliases, W3C / Style Dictionary JSON(5), and
 * JS/TS theme objects or constants. Pure functions over text, tested against fixtures.
 *
 * A brand's tokens are often split across files (SCSS that references a YAML palette,
 * CSS that references variables declared elsewhere), so callers can pass a `scope`: the
 * declarations of every file in the source, used to resolve references across files.
 */
import { parseTokenColor } from "../color.js";
import { parseStack } from "../extract/typography.js";

export type TokenFormat = "css" | "scss" | "json" | "js" | "yaml";

export interface Token {
  /** Name as written, without the $ / -- sigil: "brand-primary", "fontFamily.sans", "color.brand.primary". */
  name: string;
  kind: "color" | "font";
  /** #rrggbb for colors; the first family for fonts. */
  value: string;
  /** The text as written, for citations. */
  raw: string;
  line: number;
}

/** Raw declarations shared across a source's files, keyed with their sigil ("--x", "$x"). */
export type Scope = Map<string, string>;

export interface ParseOptions {
  scope?: Scope;
  /** The file is about fonts (e.g. fontFamilies.ts), so plain string constants are font stacks. */
  fontFile?: boolean;
}

export function formatOf(path: string): TokenFormat | null {
  if (/\.(css|pcss)$/i.test(path)) return "css";
  if (/\.(scss|sass|less)$/i.test(path)) return "scss";
  if (/\.json5?$/i.test(path)) return "json";
  if (/\.ya?ml$/i.test(path)) return "yaml";
  if (/\.(js|mjs|cjs|ts|mts)$/i.test(path)) return "js";
  return null;
}

const FONT_NAME = /(^|[-_.$])(font|family|typeface|fontfamily|font-family|font-stack)([-_.]|$)|^font/i;
const NOT_FONT = /size|weight|style|height|spacing|feature|variation|ligature|smoothing|display$/i;

/** First real family from a stack, skipping generics and var() references. */
function firstFamily(stack: string): string | null {
  const fams = parseStack(stack.replace(/var\([^)]*\)/g, "")).filter((f) => !/^(inherit|initial|unset|none)$/i.test(f));
  return fams[0] ?? null;
}

function lineAt(text: string, index: number): number {
  let n = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) n++;
  return n;
}

function classify(name: string, raw: string, line: number, resolved: string, fontFile = false): Token | null {
  const color = parseTokenColor(resolved);
  if (color) return { name, kind: "color", value: color, raw: raw.trim(), line };
  if ((FONT_NAME.test(name) || fontFile) && !NOT_FONT.test(name)) {
    const fam = firstFamily(resolved);
    if (fam && !/^[\d.]+(px|rem|em|%)?$/.test(fam) && !/[#()]/.test(fam) && !/^[$@]|^--|^\{/.test(fam)) return { name, kind: "font", value: fam, raw: raw.trim(), line };
  }
  return null;
}

/**
 * Font loaders (next/font, Fontsource) define variables like --font-manrope at runtime, so
 * they never appear in the repo. When such a reference can't be resolved, its name is the
 * family: var(--font-manrope) means Manrope, not whatever the fallback says.
 */
const ROLE_WORDS = /^(sans|serif|mono|heading|headline|body|display|base|text|title|code|ui|system|primary|secondary|default|brand)$/;
function fontFromVarName(name: string): string | null {
  const m = /^--font-([a-z0-9-]+)$/i.exec(name);
  if (!m || ROLE_WORDS.test(m[1]!) || /size|weight|family|feature|height|spacing/.test(m[1]!)) return null;
  return `"${m[1]!.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join(" ")}"`;
}

function resolver(local: Scope, scope?: Scope) {
  const get = (k: string) => local.get(k) ?? scope?.get(k);
  const resolve = (v: string, depth = 0): string =>
    depth > 10
      ? v
      : v
          .replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]*(?:\([^()]*\))?[^()]*))?\)/g, (_m, n: string, fb?: string) => resolve(get(n) ?? fontFromVarName(n) ?? fb ?? "", depth + 1))
          .replace(/([$@][\w-]+)/g, (m: string) => {
            const hit = get(m);
            return hit !== undefined ? resolve(hit, depth + 1) : m;
          });
  return resolve;
}

// ---------------------------------------------------------------------------
// CSS / SCSS / Less

/** SCSS module syntax down to plain variables: `#{tokens.$x}` and `tokens.$x` become `$x`. */
function normaliseScss(text: string): string {
  return text.replace(/#\{\s*([^}]+?)\s*\}/g, "$1").replace(/\b[\w-]+\.(\$[\w-]+)/g, "$1");
}

function cssDeclarations(text: string, format: "css" | "scss") {
  const src = format === "scss" ? normaliseScss(text) : text;
  const re = format === "css" ? /(--[\w-]+)\s*:\s*([^;{}]+);/g : /(?:^|[\s;{(])([$@][\w-]+|--[\w-]+)\s*:\s*([^;{}]+);/g;
  const decls: { name: string; raw: string; line: number }[] = [];
  // normaliseScss keeps line breaks, so line numbers still match the original file.
  for (const m of src.matchAll(re)) decls.push({ name: m[1]!, raw: m[2]!.replace(/\s*!default\s*$/, ""), line: lineAt(src, m.index! + m[0].indexOf(m[1]!)) });
  return decls;
}

// ---------------------------------------------------------------------------
// YAML (flat or nested `key: value` maps, as token tools like Theo write them)

function yamlDeclarations(text: string) {
  const decls: { name: string; raw: string; line: number }[] = [];
  const stack: { indent: number; key: string }[] = [];
  text.split("\n").forEach((ln, i) => {
    const m = /^(\s*)([\w.$-]+)\s*:\s*(.*?)\s*$/.exec(ln.replace(/\s+#.*$/, ""));
    if (!m || /^\s*#/.test(ln)) return;
    const indent = m[1]!.length;
    while (stack.length && stack[stack.length - 1]!.indent >= indent) stack.pop();
    if (!m[3]) {
      stack.push({ indent, key: m[2]! });
      return;
    }
    const raw = m[3].replace(/^(['"])(.*)\1$/, "$2");
    // Theo-style props: `primary: { value: ... }` written as a nested `value:` key.
    const name = m[2] === "value" && stack.length ? stack[stack.length - 1]!.key : m[2]!;
    const top = stack[0]?.key;
    decls.push({ name: top && !/^(aliases|props|tokens)$/.test(top) && m[2] !== "value" ? `${stack.map((s) => s.key).join("-")}-${name}` : name, raw, line: i + 1 });
  });
  return decls;
}

/** Raw declarations of one CSS/SCSS/YAML file, for building a shared scope. */
export function declarationsOf(text: string, format: TokenFormat): Scope {
  const map: Scope = new Map();
  if (format === "css" || format === "scss") for (const d of cssDeclarations(text, format)) if (!map.has(d.name)) map.set(d.name, d.raw);
  if (format === "yaml")
    for (const d of yamlDeclarations(text)) {
      // YAML token names are consumed as $name (Sass) or --name (CSS).
      for (const k of [`$${d.name}`, `--${d.name}`]) if (!map.has(k)) map.set(k, d.raw.replace(/\{!?([\w.-]+)\}/g, "$$$1"));
    }
  return map;
}

function parseDeclarationFile(text: string, format: "css" | "scss" | "yaml", opts: ParseOptions): Token[] {
  const decls = format === "yaml" ? yamlDeclarations(text).map((d) => ({ ...d, raw: d.raw.replace(/\{!?([\w.-]+)\}/g, "$$$1") })) : cssDeclarations(text, format);
  const local = format === "yaml" ? declarationsOf(text, "yaml") : declarationsOf(text, format);
  const resolve = resolver(local, opts.scope);
  const seen = new Set<string>();
  const out: Token[] = [];
  for (const d of decls) {
    if (seen.has(d.name)) continue; // first declaration (usually :root / light) wins
    seen.add(d.name);
    const t = classify(d.name.replace(/^[$@]|^--/, ""), d.raw, d.line, resolve(d.raw), opts.fontFile);
    if (t) out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------------------
// JSON / JSON5 design tokens

/** JSON5 to JSON with a real scanner: comments, unquoted keys, single quotes, trailing commas. */
export function json5ToJson(src: string): string {
  let out = "";
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i]!;
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < n && src[j] !== c) {
        if (src[j] === "\\" && j + 1 < n) {
          s += src[j + 1] === c ? c : src[j]! + src[j + 1]!;
          j += 2;
        } else s += src[j++]!;
      }
      out += c === '"' ? `"${s}"` : JSON.stringify(s.replace(/\\"/g, '"'));
      i = j + 1;
    } else if (c === "/" && src[i + 1] === "/") {
      while (i < n && src[i] !== "\n") i++;
    } else if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2);
      out += src.slice(i, end < 0 ? n : end + 2).replace(/[^\n]/g, " ");
      i = end < 0 ? n : end + 2;
    } else if (/[A-Za-z_$\d]/.test(c) && /[{,]\s*$/.test(out)) {
      let j = i;
      while (j < n && /[\w$-]/.test(src[j]!)) j++;
      const word = src.slice(i, j);
      const rest = src.slice(j).match(/^\s*:/);
      out += rest ? `"${word}"` : word;
      i = j;
    } else {
      out += c;
      i++;
    }
  }
  return out.replace(/,(\s*[}\]])/g, "$1");
}

function parseJsonTokens(text: string, opts: ParseOptions): Token[] {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    try {
      doc = JSON.parse(json5ToJson(text));
    } catch {
      return [];
    }
  }
  const flat = new Map<string, { raw: string; type?: string }>();
  const scalar = (v: unknown): string | null => {
    if (typeof v === "string") return v;
    if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v.join(", ");
    if (v && typeof v === "object" && typeof (v as { hex?: unknown }).hex === "string") return (v as { hex: string }).hex; // { colorSpace, components, hex }
    return null;
  };
  const walk = (node: unknown, path: string[], inheritedType?: string) => {
    if (!node || typeof node !== "object" || Array.isArray(node)) return;
    const o = node as Record<string, unknown>;
    const type = (typeof o.$type === "string" ? o.$type : typeof o.type === "string" ? o.type : undefined) ?? inheritedType;
    const v = "$value" in o ? o.$value : "value" in o ? o.value : "hex" in o ? o : undefined;
    const raw = v === undefined ? null : scalar(v);
    if (raw !== null) {
      flat.set(path.join("."), { raw, type });
      return;
    }
    for (const [k, child] of Object.entries(o)) if (!k.startsWith("$")) walk(child, [...path, k], type);
  };
  walk(doc, []);
  const resolve = (v: string, depth = 0): string =>
    depth > 10 ? v : v.replace(/\{([^}]+)\}/g, (_m, ref: string) => resolve(flat.get(ref)?.raw ?? opts.scope?.get(`$${ref.replace(/\./g, "-")}`) ?? "", depth + 1));
  const out: Token[] = [];
  let cursor = 0;
  for (const [name, { raw, type }] of flat) {
    // Line of this token's key: its next occurrence after the previous token's.
    const last = name.split(".").pop()!.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const keyRe = new RegExp(`(["']?)${last}\\1\\s*:`, "g");
    keyRe.lastIndex = cursor;
    const hit = keyRe.exec(text);
    if (hit) cursor = hit.index + hit[0].length;
    const line = lineAt(text, hit ? hit.index : cursor);
    let resolved = resolve(raw);
    // Some palettes store hex without the "#" ("fa5d19ff"); only trusted inside token files.
    if (/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(resolved)) resolved = `#${resolved}`;
    const t = type === "fontFamily" ? { name, kind: "font" as const, value: firstFamily(resolved) ?? "", raw, line } : classify(name, raw, line, resolved, opts.fontFile);
    if (t && t.value) out.push(t);
  }
  return out;
}

// ---------------------------------------------------------------------------
// JS / TS: theme objects (Tailwind configs) and exported constants

function parseJs(text: string, opts: ParseOptions): Token[] {
  const out: Token[] = [];
  const stack: string[] = [];
  const code = text.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/[^\n]*/g, "$1");
  // One scan, in source order:
  //   const NAME = '...'   key: {   key: [ ... ]   key: '...'   {   }
  const ev =
    /(?:const|let|var)\s+([\w$]+)\s*(?::\s*[\w<>[\]|' ]+)?=\s*(['"`])([^'"`]+)\2|['"]?([\w$-]+)['"]?\s*:\s*\{|['"]?([\w$-]+)['"]?\s*:\s*\[([^\]]*)\]|['"]?([\w$-]+)['"]?\s*:\s*(['"`])([^'"`\n]+)\8|\{|\}/g;
  for (const m of code.matchAll(ev)) {
    const line = lineAt(code, m.index!);
    if (m[1]) {
      const t = classify(m[1], m[3]!, line, m[3]!, opts.fontFile);
      if (t) out.push(t);
    } else if (m[4]) stack.push(m[4]);
    else if (m[5]) {
      const fam = /['"`]([^'"`]+)['"`]/.exec(m[6]!)?.[1];
      const name = [...stack, m[5]].filter(Boolean).join(".");
      if (fam && (/font/i.test(name) || opts.fontFile) && !/^var\(/.test(fam)) out.push({ name, kind: "font", value: fam, raw: m[6]!.trim(), line });
    } else if (m[7]) {
      const t = classify([...stack, m[7]].filter(Boolean).join("."), m[9]!, line, m[9]!, opts.fontFile);
      if (t) out.push(t);
    } else if (m[0] === "{") stack.push("");
    else stack.pop();
  }
  return out;
}

export function parseTokens(text: string, format: TokenFormat, opts: ParseOptions = {}): Token[] {
  if (format === "json") return parseJsonTokens(text, opts);
  if (format === "js") return parseJs(text, opts);
  return parseDeclarationFile(text, format, opts);
}
