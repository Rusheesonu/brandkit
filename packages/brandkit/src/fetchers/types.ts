/**
 * A fetcher turns a URL into SiteSnapshot: plain data collected from rendered pages.
 * Extractors are pure functions of a snapshot, which keeps them fast to test with
 * fixtures and lets any fetcher (Playwright, Firecrawl, a saved file) feed them.
 */

export type PageKind = "home" | "about" | "pricing" | "product" | "other";

export type ColorValue = { hex: string; alpha: number };

export type ElementKind =
  | "button"
  | "link"
  | "heading"
  | "text"
  | "nav"
  | "header"
  | "footer"
  | "section"
  | "card"
  | "input"
  | "badge";

export interface ElementSample {
  selector: string;
  tag: string;
  kind: ElementKind;
  level?: number; // heading level 1-6
  text: string;
  area: number; // px^2 of the element's box, clamped to the viewport width
  top: number; // document y of the element
  aboveFold: boolean;
  color: ColorValue | null;
  backgroundColor: ColorValue | null;
  effectiveBackground: string; // hex of the first opaque ancestor background
  borderColor: ColorValue | null;
  backgroundImage: string | null; // gradient or url(), truncated
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number | null; // px
  letterSpacing: string;
  textTransform: string;
  borderRadius: string;
  boxShadow: string;
}

export interface CssVariable {
  name: string;
  value: string; // raw value
  hex: string | null; // when the variable is a color
}

export interface FontFaceInfo {
  family: string;
  weight: string;
  style: string;
  src: string[]; // font file URLs
  stylesheet: string | null; // href of the stylesheet declaring it, if readable
}

export interface LogoCandidate {
  type: "svg" | "img" | "background";
  selector: string;
  src: string | null; // absolute URL for img/background
  srcDark: string | null; // <picture> source for prefers-color-scheme: dark
  svg: string | null; // outerHTML, with <use> references inlined
  alt: string;
  hint: string; // class/id/aria-label text, lowercased
  width: number;
  height: number;
  top: number;
  left: number;
  inHeader: boolean;
  linksHome: boolean;
  effectiveBackground: string;
  fillColors: string[]; // hex fills/strokes found in the svg or currentColor resolved
  hidden: boolean; // e.g. a dark-mode variant that is display:none right now
}

export interface HeadLink {
  rel: string;
  href: string;
  sizes: string | null;
  type: string | null;
  media: string | null;
  color: string | null;
}

export interface CopyBlock {
  tag: string;
  text: string;
}

export interface PageSnapshot {
  url: string;
  finalUrl: string;
  kind: PageKind;
  title: string;
  lang: string | null;
  meta: Record<string, string>; // og:*, twitter:*, description, theme-color...
  headLinks: HeadLink[];
  manifest: { name?: string; short_name?: string; theme_color?: string; background_color?: string; icons?: { src: string; sizes?: string; type?: string; purpose?: string }[] } | null;
  rootBackground: string; // hex
  rootColor: string; // hex
  elements: ElementSample[];
  cssVariables: CssVariable[];
  fontFaces: FontFaceInfo[];
  resources: { url: string; type: "font" | "stylesheet" }[];
  logoCandidates: LogoCandidate[];
  copy: CopyBlock[];
  screenshotPalette: { hex: string; share: number }[];
  screenshot?: string; // base64 image of the first viewport; omitted when not captured
  screenshotMediaType?: "image/png" | "image/jpeg"; // defaults to png
  internalLinks: { href: string; text: string }[];
}

export interface SiteSnapshot {
  inputUrl: string;
  domain: string;
  fetcher: string;
  pages: PageSnapshot[];
  warnings: string[];
}

export interface FetchOptions {
  maxPages?: number; // total pages including the homepage, default 4
  timeoutMs?: number; // per-page navigation budget
  screenshots?: boolean;
  signal?: AbortSignal;
}

export interface Fetcher {
  readonly name: string;
  fetch(url: string, opts?: FetchOptions): Promise<SiteSnapshot>;
  close?(): Promise<void>;
}
