import { describe, expect, it } from "vitest";
import { brandVarWeight, extractColors } from "../src/extract/colors.js";
import { extractLogo, sanitizeSvg, scoreCandidate } from "../src/extract/logo.js";
import { cleanFamily, extractTypography, familyKey } from "../src/extract/typography.js";
import { measure, syllables, verifyQuotes } from "../src/extract/voice.js";
import type { LogoCandidate } from "../src/fetchers/types.js";
import { el, page, site } from "./helpers.js";

describe("colors", () => {
  it("elects the chromatic color that fills the buttons as primary", () => {
    const s = site([
      page({
        elements: [
          el({ kind: "button", backgroundColor: { hex: "#635bff", alpha: 1 }, color: { hex: "#ffffff", alpha: 1 }, text: "Start now" }),
          el({ kind: "button", backgroundColor: { hex: "#635bff", alpha: 1 }, color: { hex: "#ffffff", alpha: 1 }, text: "Contact sales" }),
          el({ kind: "link", color: { hex: "#635bff", alpha: 1 }, text: "Docs" }),
          el({ kind: "heading", level: 1, color: { hex: "#0a2540", alpha: 1 } }),
          el({ kind: "text", color: { hex: "#0a2540", alpha: 1 } }),
          el({ kind: "text", color: { hex: "#425466", alpha: 1 }, text: "Muted secondary copy, a little lighter than the body" }),
          el({ kind: "section", backgroundColor: { hex: "#f6f9fc", alpha: 1 }, area: 1440 * 600 }),
        ],
      }),
    ]);
    const { roles, contrast } = extractColors(s);
    expect(roles.primary).toBe("#635bff");
    expect(roles.background).toBe("#ffffff");
    expect(roles.text).toBe("#0a2540");
    expect(roles.surface).toBe("#f6f9fc");
    expect(contrast.find((c) => c.foreground === "#0a2540" && c.background === "#ffffff")?.aaa).toBe(true);
  });

  it("treats a monochrome brand's button fill as primary", () => {
    const s = site([
      page({
        elements: [
          el({ kind: "button", backgroundColor: { hex: "#000000", alpha: 1 }, color: { hex: "#ffffff", alpha: 1 } }),
          el({ kind: "button", backgroundColor: { hex: "#000000", alpha: 1 }, color: { hex: "#ffffff", alpha: 1 } }),
          el({ kind: "text", color: { hex: "#000000", alpha: 1 } }),
        ],
      }),
    ]);
    expect(extractColors(s).roles.primary).toBe("#000000");
  });

  it("ignores browser-default link blue and syntax-highlight variables", () => {
    const s = site([
      page({
        elements: [el({ kind: "link", color: { hex: "#0000ee", alpha: 1 } }), el({ kind: "button", backgroundColor: { hex: "#e11d48", alpha: 1 } })],
        cssVariables: [{ name: "--geist-highlight-magenta", value: "#eb367f", hex: "#eb367f" }],
      }),
    ]);
    const { roles, palette } = extractColors(s);
    expect(roles.primary).toBe("#e11d48");
    expect(palette.some((p) => p.hex === "#0000ee")).toBe(false);
  });

  it("reads variable names for meaning, not keywords", () => {
    expect(brandVarWeight("--color-brand-bg")).toBeGreaterThan(brandVarWeight("--accent"));
    expect(brandVarWeight("--color-text-primary")).toBe(0);
    expect(brandVarWeight("--primary")).toBeGreaterThan(0);
    expect(brandVarWeight("--brand-hover")).toBe(0);
    expect(brandVarWeight("--shiki-token-keyword")).toBe(0);
  });

  it("flattens translucent fills onto what's behind them", () => {
    const s = site([page({ elements: [el({ kind: "button", backgroundColor: { hex: "#000000", alpha: 0.5 }, effectiveBackground: "#ffffff" })] })]);
    expect(extractColors(s).palette.some((p) => p.hex === "#808080")).toBe(true);
  });
});

describe("typography", () => {
  it("cleans next/font and quoted family names", () => {
    expect(cleanFamily("__Inter_d65c78")).toBe("Inter");
    expect(cleanFamily("'Söhne'")).toBe("Söhne");
    expect(familyKey("Söhne Var")).toBe(familyKey("sohne-var"));
  });

  it("separates heading, body and mono fonts and finds their source", () => {
    const s = site([
      page({
        elements: [
          el({ kind: "heading", level: 1, fontFamily: '"GT Super", Georgia, serif', fontSize: 64, fontWeight: 700 }),
          el({ kind: "heading", level: 2, fontFamily: '"GT Super", Georgia, serif', fontSize: 40, fontWeight: 600 }),
          el({ kind: "text", fontFamily: "Inter, sans-serif", fontSize: 16 }),
          el({ kind: "text", fontFamily: "Inter, sans-serif", fontSize: 16 }),
          el({ kind: "text", tag: "code", fontFamily: '"JetBrains Mono", monospace', fontSize: 14 }),
        ],
        fontFaces: [{ family: "GT Super", weight: "700", style: "normal", src: ["https://acme.test/fonts/gt-super.woff2"], stylesheet: null }],
        resources: [{ url: "https://fonts.googleapis.com/css2?family=Inter:wght@400;600&family=JetBrains+Mono", type: "stylesheet" }],
      }),
    ]);
    const t = extractTypography(s);
    const by = Object.fromEntries(t.fonts.map((f) => [f.role, f]));
    expect(by.heading?.family).toBe("GT Super");
    expect(by.heading?.source.kind).toBe("self-hosted");
    expect(by.body?.family).toBe("Inter");
    expect(by.body?.source.kind).toBe("google-fonts");
    expect(by.mono?.family).toBe("JetBrains Mono");
    expect(t.scale[0]).toMatchObject({ role: "h1", px: 64 });
  });
});

describe("logo", () => {
  const cand = (p: Partial<LogoCandidate>): LogoCandidate => ({
    type: "svg", selector: "header a > svg", src: null, srcDark: null, svg: "<svg></svg>", alt: "", hint: "", width: 100, height: 28,
    top: 20, left: 24, inHeader: true, linksHome: true, effectiveBackground: "#ffffff", fillColors: ["#111111"], hidden: false, ...p,
  });

  it("prefers the header logo linking home over icons and customer logos", () => {
    const logo = cand({});
    const icon = cand({ hint: "icon chevron-down", width: 16, height: 16, linksHome: false });
    const customer = cand({ hint: "customer-logos marquee", top: 1800, inHeader: false, linksHome: false });
    expect(scoreCandidate(logo, "acme")).toBeGreaterThan(scoreCandidate(icon, "acme"));
    expect(scoreCandidate(logo, "acme")).toBeGreaterThan(scoreCandidate(customer, "acme"));
  });

  it("returns favicon and og:image alongside the logo", () => {
    const k = extractLogo(site([page({
      logoCandidates: [cand({ type: "img", svg: null, src: "https://acme.test/logo-white.svg", fillColors: [], effectiveBackground: "#000000" })],
      headLinks: [{ rel: "icon", href: "https://acme.test/favicon.svg", sizes: null, type: "image/svg+xml", media: null, color: null }],
      meta: { "og:image": "/og.png" },
    })]));
    expect(k.primary?.url).toBe("https://acme.test/logo-white.svg");
    expect(k.primary?.variant).toBe("dark");
    expect(k.favicon?.format).toBe("svg");
    expect(k.ogImage?.url).toBe("https://acme.test/og.png");
  });

  it("strips scripts and handlers from inline SVG", () => {
    const dirty = `<svg onload="alert(1)"><script>alert(2)</script><a href="javascript:alert(3)"><path d="M0 0"/></a><foreignObject><div/></foreignObject></svg>`;
    const clean = sanitizeSvg(dirty);
    expect(clean).not.toMatch(/onload|script|javascript:|foreignObject/i);
    expect(clean).toContain("<path");
  });
});

describe("voice measurements", () => {
  it("counts syllables well enough for a reading grade", () => {
    expect(syllables("payments")).toBe(2);
    expect(syllables("infrastructure")).toBeGreaterThanOrEqual(4);
    expect(syllables("the")).toBe(1);
  });

  it("measures sentence length, point of view and headline case", () => {
    const corpus = {
      text: "",
      blocks: [
        { tag: "h1", text: "Payments infrastructure for the internet", page: "p" },
        { tag: "h2", text: "Build what your customers need next", page: "p" },
        { tag: "p", text: "You can accept payments in minutes. Your team ships faster with fewer moving parts.", page: "p" },
        { tag: "p", text: "You get one dashboard for everything", page: "p" },
      ],
    };
    const m = measure(corpus);
    expect(m.person).toBe("second");
    expect(m.headlineCase).toBe("sentence");
    expect(m.avgWords).toBeGreaterThan(5);
    expect(m.avgWords).toBeLessThan(10);
  });

  it("keeps only quotes that appear verbatim on the site", () => {
    const corpus = { text: "", blocks: [{ tag: "h1", text: "Financial infrastructure to grow your revenue.", page: "https://stripe.com/" }] };
    const out = verifyQuotes(["Financial infrastructure to grow your revenue.", "Payments made delightfully simple."], corpus);
    expect(out).toEqual([{ quote: "Financial infrastructure to grow your revenue.", source: "https://stripe.com/" }]);
  });
});
