import { z } from "zod";

/**
 * The brand kit schema. This is the public contract of brandkit: the CLI writes it,
 * the MCP server returns it, the web app renders it. Bump SCHEMA_VERSION on any
 * breaking change and document it in docs/schema.md.
 */
export const SCHEMA_VERSION = "1.0" as const;
/** Where the project lives on GitHub. The schema URL and the web app's links derive from it. */
export const REPO_SLUG = "Rusheesonu/brandkit";
export const SCHEMA_URL = `https://raw.githubusercontent.com/${REPO_SLUG}/main/packages/brandkit/schema/brandkit-${SCHEMA_VERSION}.json`;

const Hex = z
  .string()
  .regex(/^#[0-9a-f]{6}$/, "lowercase 6-digit hex, e.g. #635bff")
  .describe("Lowercase 6-digit hex color");

const Confidence = z.number().min(0).max(1).describe("0 = guess, 1 = certain");

export const Evidence = z
  .object({
    source: z.string().describe("Page URL the evidence came from"),
    method: z.enum([
      "computed-style",
      "css-variable",
      "stylesheet",
      "screenshot",
      "html",
      "meta-tag",
      "manifest",
      "llm",
      "vision",
    ]),
    selector: z.string().optional().describe("CSS selector of the element, when the evidence is an element"),
    quote: z.string().optional().describe("Verbatim text from the page, when the evidence is copy"),
    detail: z.string().optional().describe("Anything else worth knowing, e.g. the CSS property"),
  })
  .describe("Where a value came from, so every field can be audited");
export type Evidence = z.infer<typeof Evidence>;

export const ColorRole = z.enum([
  "primary",
  "secondary",
  "accent",
  "background",
  "surface",
  "text",
  "muted",
  "border",
  "other",
]);
export type ColorRole = z.infer<typeof ColorRole>;

export const Color = z.object({
  hex: Hex,
  role: ColorRole,
  name: z.string().optional().describe("CSS variable name when the brand defines one, e.g. --color-primary"),
  score: z.number().describe("Relative prominence on the site (weighted area x frequency); higher is more prominent"),
  usage: z.array(z.string()).describe("Where the color is used, e.g. 'button background', 'link text'"),
  confidence: Confidence,
  evidence: z.array(Evidence).max(5),
});
export type Color = z.infer<typeof Color>;

export const ContrastPair = z.object({
  foreground: Hex,
  background: Hex,
  ratio: z.number(),
  aa: z.boolean().describe("WCAG AA for normal text (>= 4.5)"),
  aaLarge: z.boolean().describe("WCAG AA for large text and UI (>= 3)"),
  aaa: z.boolean().describe("WCAG AAA for normal text (>= 7)"),
});
export type ContrastPair = z.infer<typeof ContrastPair>;

export const Colors = z.object({
  roles: z.object({
    primary: Hex.nullable(),
    secondary: Hex.nullable(),
    accent: Hex.nullable(),
    background: Hex.nullable(),
    surface: Hex.nullable(),
    text: Hex.nullable(),
    muted: Hex.nullable(),
  }),
  palette: z.array(Color).describe("Distinct brand colors, most prominent first"),
  contrast: z.array(ContrastPair).describe("WCAG contrast for the role pairs that matter"),
  cssVariables: z
    .array(z.object({ name: z.string(), value: Hex }))
    .describe("Color custom properties declared on :root"),
});
export type Colors = z.infer<typeof Colors>;

export const FontSource = z.object({
  kind: z.enum(["google-fonts", "adobe-fonts", "self-hosted", "system", "unknown"]),
  url: z.string().optional().describe("Stylesheet or font file URL"),
});

export const Font = z.object({
  family: z.string(),
  role: z.enum(["heading", "body", "mono", "display"]),
  weights: z.array(z.number()).describe("Weights seen in use, ascending"),
  fallbacks: z.array(z.string()),
  source: FontSource,
  confidence: Confidence,
  evidence: z.array(Evidence).max(5),
});
export type Font = z.infer<typeof Font>;

export const Typography = z.object({
  fonts: z.array(Font),
  scale: z
    .array(z.object({ px: z.number(), role: z.string(), sample: z.string().optional() }))
    .describe("Font sizes in use, largest first, with the element role they belong to"),
  lineHeight: z.number().nullable().describe("Body line-height as a unitless ratio"),
  letterSpacing: z.object({ heading: z.string().nullable(), body: z.string().nullable() }),
  textTransform: z.object({ heading: z.string().nullable(), button: z.string().nullable() }),
});
export type Typography = z.infer<typeof Typography>;

export const LogoAsset = z.object({
  kind: z.enum(["logo", "wordmark", "symbol", "favicon", "apple-touch-icon", "og-image", "manifest-icon"]),
  url: z.string().nullable().describe("Absolute URL, or null when the logo only exists as inline SVG"),
  format: z.enum(["svg", "png", "jpg", "webp", "ico", "gif", "avif", "unknown"]),
  svg: z.string().optional().describe("Inline SVG markup, sanitized"),
  width: z.number().nullable(),
  height: z.number().nullable(),
  variant: z.enum(["light", "dark", "unknown"]).describe("light = for light backgrounds (dark ink)"),
  confidence: Confidence,
  evidence: z.array(Evidence).max(3),
});
export type LogoAsset = z.infer<typeof LogoAsset>;

export const Logo = z.object({
  primary: LogoAsset.nullable(),
  variants: z.array(LogoAsset),
  favicon: LogoAsset.nullable(),
  appleTouchIcon: LogoAsset.nullable(),
  ogImage: LogoAsset.nullable(),
});
export type Logo = z.infer<typeof Logo>;

export const Voice = z.object({
  source: z.enum(["llm", "heuristic"]).describe("heuristic = measured in code only, no model judgment"),
  summary: z.string().nullable().describe("One sentence on how the brand sounds"),
  traits: z.array(z.object({ trait: z.string(), description: z.string() })).max(6),
  do: z.array(z.string()).max(8),
  dont: z.array(z.string()).max(8),
  vocabulary: z.object({
    prefer: z.array(z.string()).describe("Words and phrases the brand reaches for"),
    avoid: z.array(z.string()).describe("Words that would sound off-brand"),
  }),
  sentenceStyle: z.object({
    avgWords: z.number().describe("Measured average words per sentence in site copy"),
    person: z.enum(["first-plural", "second", "third", "mixed"]).describe("Measured from pronoun counts"),
    readingGrade: z.number().describe("Flesch-Kincaid grade of site copy, measured in code"),
    headlineCase: z.enum(["sentence", "title", "upper", "mixed"]),
    notes: z.string().nullable(),
  }),
  examples: z
    .array(z.object({ quote: z.string(), source: z.string() }))
    .max(3)
    .describe("Real lines from the site, verified to appear verbatim"),
  rewrite: z.object({ generic: z.string(), onBrand: z.string() }).nullable(),
  confidence: Confidence,
});
export type Voice = z.infer<typeof Voice>;

export const Visual = z.object({
  source: z.enum(["vision", "heuristic"]),
  imagery: z.string().nullable().describe("Photography, illustration, 3D, product UI, abstract..."),
  density: z.enum(["airy", "balanced", "dense"]),
  cornerRadius: z.object({ px: z.number().nullable(), style: z.enum(["sharp", "soft", "rounded", "pill"]) }),
  shadows: z.enum(["none", "subtle", "pronounced"]),
  gradients: z.boolean(),
  iconography: z.string().nullable(),
  motifs: z.array(z.string()).max(5),
  layout: z.array(z.string()).max(5).default([]).describe("How the first screen is composed: hero arrangement, headline treatment, buttons, section rhythm"),
  confidence: Confidence,
  evidence: z.array(Evidence).max(5),
});
export type Visual = z.infer<typeof Visual>;

export const Section = z.enum(["colors", "typography", "logo", "voice", "visual"]);
export type Section = z.infer<typeof Section>;

export const BrandKit = z.object({
  $schema: z.string().optional(),
  schemaVersion: z.literal(SCHEMA_VERSION),
  domain: z.string(),
  name: z.string().describe("Brand name, from og:site_name, the title, or the domain"),
  url: z.string(),
  description: z.string().nullable(),
  extractedAt: z.string().describe("ISO timestamp"),
  contentHash: z.string().describe("Hash of the fetched pages; the cache key for model calls"),
  pages: z.array(z.object({ url: z.string(), title: z.string(), kind: z.string() })),
  colors: Colors,
  typography: Typography,
  logo: Logo,
  voice: Voice,
  visual: Visual,
  meta: z.object({
    generator: z.string(),
    fetcher: z.string(),
    durationMs: z.number(),
    partial: z.boolean().describe("True when a timeout, budget cap or error skipped a section"),
    skipped: z.array(z.object({ section: Section, reason: z.string() })),
    warnings: z.array(z.string()),
    cost: z.object({
      usd: z.number(),
      inputTokens: z.number(),
      outputTokens: z.number(),
      modelCalls: z.number(),
      cached: z.boolean().describe("True when model outputs came from cache"),
    }),
    model: z.string().nullable(),
  }),
});
export type BrandKit = z.infer<typeof BrandKit>;

/** JSON Schema (draft 2020-12) for non-TypeScript consumers. */
export function brandKitJsonSchema(): Record<string, unknown> {
  return {
    $id: SCHEMA_URL,
    title: "BrandKit",
    ...(z.toJSONSchema(BrandKit) as Record<string, unknown>),
  };
}
