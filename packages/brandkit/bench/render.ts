/**
 * Render a generated page the way a visitor would see it and measure what it actually
 * uses: CTA fill, page background, text color, and the declared heading and body fonts.
 * External requests are blocked except Google Fonts, so pages render the same every time.
 */
import type { Browser } from "playwright";

export interface Measured {
  /** Fill of the first filled call-to-action in the first viewport, else the first link's color. */
  primary: string | null;
  primarySource: "cta-fill" | "link-color" | "none";
  /** Fills of every button-sized call to action outside the header and nav. */
  ctaFills: string[];
  background: string | null;
  text: string | null;
  headingFont: string | null;
  bodyFont: string | null;
  /** Visible copy, for the voice judge. */
  copy: string;
}

const MEASURE = `(() => {
  const c = document.createElement("canvas"); c.width = c.height = 1;
  const x = c.getContext("2d", { willReadFrequently: true });
  const hex = (css) => { x.clearRect(0,0,1,1); x.fillStyle = "#000"; x.fillStyle = css; x.fillRect(0,0,1,1); const d = x.getImageData(0,0,1,1).data; return d[3] < 128 ? null : "#" + [d[0],d[1],d[2]].map(n => n.toString(16).padStart(2,"0")).join(""); };
  // Transparent means alpha 0: rgba(r, g, b, 0) or "/ 0". rgb(255, 77, 0) ends in 0 but is orange.
  const clear = (css) => !css || css === "transparent" || /^rgba\\((?:[^,]+,){3}\\s*0(?:\\.0+)?\\)$/.test(css) || /\\/\\s*0(?:\\.0+)?\\)$/.test(css);
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && r.top < 900 && r.bottom > 0 && s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.05; };
  const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (!clear(b)) return b; } return "rgb(255, 255, 255)"; };
  const gradientStart = (el) => { const m = /(rgba?\\([^)]*\\)|#[0-9a-f]{3,8})/i.exec(getComputedStyle(el).backgroundImage || ""); return m ? hex(m[1]) : null; };
  const first = (stack) => (stack || "").split(",")[0].trim().replace(/^["']|["']$/g, "") || null;

  const votes = {};
  for (const [px, py] of [[720,60],[720,450],[720,850],[40,450],[1400,450],[300,250],[1140,650]]) {
    const el = document.elementFromPoint(px, py); if (!el) continue;
    const h = hex(bgOf(el)); if (h) votes[h] = (votes[h] || 0) + 1;
  }
  const background = Object.entries(votes).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  // Models without script often style a <span> or <div> as the button, so class names count too.
  const ctas = [...document.querySelectorAll("a, button, [role=button], input[type=submit], [class*=btn], [class*=button], [class*=cta]")]
    .filter(vis);
  // The page's main call to action: the first button-sized filled element, preferring ones
  // outside the header and nav, where "Log in" and "Sign up" usually sit in neutral colors.
  const filled = ctas
    .map((el) => ({ el, bg: getComputedStyle(el).backgroundColor, r: el.getBoundingClientRect(), chrome: !!el.closest("header, nav") || el.getBoundingClientRect().top < 72 }))
    .filter((c) => !clear(c.bg) && c.r.height >= 28 && c.r.height <= 96 && c.r.width >= 60 && c.r.width <= 520 && hex(c.bg) !== background)
    .sort((a, b) => Number(a.chrome) - Number(b.chrome) || a.r.top - b.r.top || b.r.width * b.r.height - a.r.width * a.r.height);
  const ctaFills = [...new Set(filled.filter((c) => !c.chrome).map((c) => hex(c.bg)).filter(Boolean))].slice(0, 6);
  let primary = null, primarySource = "none";
  if (filled[0]) { primary = hex(filled[0].bg); primarySource = "cta-fill"; }
  else if (ctas[0]) { primary = hex(getComputedStyle(ctas[0]).color); primarySource = "link-color"; }

  const h = [...document.querySelectorAll("h1, h2")].find(vis);
  const p = [...document.querySelectorAll("p, li, span")].find((e) => vis(e) && (e.textContent || "").trim().length > 25 && !e.closest("h1,h2,h3,button,a"));
  return {
    primary, primarySource, ctaFills, background,
    // Gradient headlines paint with a transparent fill; then the body copy's color is the text color.
    text: (h && (hex(getComputedStyle(h).color) || gradientStart(h))) || (p ? hex(getComputedStyle(p).color) : null),
    headingFont: h ? first(getComputedStyle(h).fontFamily) : null,
    bodyFont: first(getComputedStyle(p || document.body).fontFamily),
    copy: (document.body.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 900),
  };
})()`;

const ALLOWED = /^(data:|about:|https:\/\/fonts\.(googleapis|gstatic)\.com\/)/;

export async function renderPage(browser: Browser, html: string): Promise<{ measured: Measured; screenshot: Buffer }> {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "light", javaScriptEnabled: false });
  try {
    await context.route("**/*", (route) => (ALLOWED.test(route.request().url()) ? route.continue() : route.abort()));
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load", timeout: 20_000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    const screenshot = await page.screenshot({ type: "jpeg", quality: 80 });
    // Measuring needs script even though the page's own scripts stay off.
    const measured = (await page.evaluate(MEASURE)) as Measured;
    return { measured, screenshot };
  } finally {
    await context.close();
  }
}
