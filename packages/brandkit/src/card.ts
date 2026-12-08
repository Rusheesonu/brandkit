import { contrastRatio, lightness } from "./color.js";
import type { BrandKit } from "./schema.js";

/**
 * The brand card: one image that shows a kit at a glance. Rendered from HTML in the
 * same headless browser, using the brand's own font files where the CDN allows it.
 */

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function ink(bg: string) {
  return contrastRatio("#ffffff", bg) >= contrastRatio("#111111", bg) ? "#ffffff" : "#111111";
}

function fontFaceCss(kit: BrandKit, embedded: Map<string, string> = new Map()): string {
  return kit.typography.fonts
    .filter((f) => f.source.url && /\.(woff2?|ttf|otf)(\?|$)/i.test(f.source.url))
    .map((f) => `@font-face{font-family:"bk-${f.role}";src:url("${embedded.get(f.source.url!) ?? f.source.url}");font-weight:100 900;font-display:block}`)
    .join("\n");
}

/** Font CDNs often refuse cross-origin loads; fetch the files as the site would and inline them. */
export async function embedFonts(kit: BrandKit): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const urls = [...new Set(kit.typography.fonts.map((f) => f.source.url).filter((u): u is string => !!u && /\.(woff2?|ttf|otf)(\?|$)/i.test(u)))];
  await Promise.all(
    urls.map(async (u) => {
      try {
        const res = await fetch(u, { headers: { referer: kit.url, origin: new URL(kit.url).origin }, signal: AbortSignal.timeout(8_000) });
        if (!res.ok) return;
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 3_000_000) return;
        const ext = /\.(woff2?|ttf|otf)/i.exec(u)![1]!.toLowerCase();
        const mime = ext === "woff2" ? "font/woff2" : ext === "woff" ? "font/woff" : ext === "otf" ? "font/otf" : "font/ttf";
        out.set(u, `data:${mime};base64,${buf.toString("base64")}`);
      } catch {
        /* fall back to the family name and system fonts */
      }
    }),
  );
  return out;
}

/** "sohne-var" -> "Sohne", "__Inter_abc123" is already cleaned upstream. */
export function displayFamily(family: string): string {
  const f = family.replace(/[-_ ]?(variable|var|vf|webfont|web)$/i, "");
  return f === f.toLowerCase() ? f.replace(/(^|[-_ ])([a-z])/g, (_, sep, c) => (sep ? " " : "") + c.toUpperCase()) : f;
}

function stack(kit: BrandKit, role: "heading" | "body" | "mono") {
  const f = kit.typography.fonts.find((x) => x.role === role) ?? (role === "heading" ? kit.typography.fonts.find((x) => x.role === "body") : undefined);
  const generic = role === "mono" ? "ui-monospace, Menlo, monospace" : "Inter, ui-sans-serif, system-ui, -apple-system, sans-serif";
  if (!f) return generic;
  return `"bk-${f.role}", "${f.family}", ${f.fallbacks.map((x) => `"${x}"`).join(", ")}${f.fallbacks.length ? ", " : ""}${generic}`;
}

export function cardHtml(kit: BrandKit, embedded?: Map<string, string>): string {
  const r = kit.colors.roles;
  const bg = r.background ?? "#ffffff";
  const dark = lightness(bg) < 0.5;
  const paper = dark ? "#0c0c0d" : "#f5f4f0";
  const card = dark ? "#151517" : "#ffffff";
  const fg = dark ? "#f2f2f2" : "#111111";
  const sub = dark ? "#9a9aa0" : "#6b6b6b";
  const line = dark ? "#2a2a2e" : "#e7e5df";

  const roles = (["primary", "secondary", "accent", "background", "surface", "text", "muted"] as const).filter((k) => r[k]);
  const swatches = roles
    .map((role, i) => {
      const hex = r[role]!;
      const big = i === 0;
      const ratio = contrastRatio(ink(hex), hex);
      return `<div class="sw${big ? " big" : ""}" style="background:${hex};color:${ink(hex)}">
        <div class="sw-role">${role}</div>
        <div class="sw-hex">${hex.toUpperCase()}</div>
        ${big ? `<div class="sw-aa">${ratio >= 4.5 ? "AA" : ratio >= 3 ? "AA large" : "fails AA"} · ${ratio.toFixed(1)}:1</div>` : ""}
      </div>`;
    })
    .join("");

  const heading = kit.typography.fonts.find((f) => f.role === "heading") ?? kit.typography.fonts[0];
  const body = kit.typography.fonts.find((f) => f.role === "body");
  const sample = kit.voice.examples[0]?.quote ?? kit.description ?? kit.name;
  const logo = kit.logo.primary;
  const logoBg = logo?.variant === "dark" ? "#111111" : logo?.variant === "light" ? "#ffffff" : bg;
  const logoHtml = logo?.svg
    ? logo.svg.replace(/<svg/, '<svg class="logo-svg"')
    : logo?.url
      ? `<img class="logo-img" src="${esc(logo.url)}" alt="">`
      : kit.logo.appleTouchIcon?.url || kit.logo.favicon?.url
        ? `<img class="logo-img icon" src="${esc((kit.logo.appleTouchIcon?.url ?? kit.logo.favicon?.url)!)}" alt="">`
        : `<span class="logo-fallback">${esc(kit.name)}</span>`;

  const traits = kit.voice.traits.length
    ? kit.voice.traits.slice(0, 4).map((t) => `<span class="chip">${esc(t.trait)}</span>`).join("")
    : [
        `${Math.round(kit.voice.sentenceStyle.avgWords)} words / sentence`,
        `grade ${Math.round(kit.voice.sentenceStyle.readingGrade)}`,
        { second: "speaks to “you”", "first-plural": "speaks as “we”", third: "third person", mixed: "we + you" }[kit.voice.sentenceStyle.person],
        `${kit.voice.sentenceStyle.headlineCase} case`,
      ]
        .map((t) => `<span class="chip">${esc(t)}</span>`)
        .join("");

  const v = kit.visual;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fontFaceCss(kit, embedded)}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:760px;background:${paper};color:${fg};font-family:Inter,ui-sans-serif,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
.wrap{padding:36px;display:grid;grid-template-columns:1.25fr 1fr;grid-template-rows:auto 1fr auto;gap:16px;height:100%}
.top{grid-column:1/3;display:flex;align-items:center;justify-content:space-between;gap:24px}
.name{font-family:${stack(kit, "heading")};font-size:44px;font-weight:${heading?.weights.at(-1) ?? 600};letter-spacing:-0.02em;line-height:1}
.domain{font-family:ui-monospace,Menlo,monospace;font-size:13px;color:${sub};margin-top:8px}
.logo{height:84px;min-width:84px;max-width:340px;padding:18px 24px;border-radius:16px;background:${logoBg};border:1px solid ${line};display:flex;align-items:center;justify-content:center}
.logo-svg,.logo-img{max-height:48px;max-width:290px;width:auto;height:48px}
.logo-img.icon{height:48px;width:48px;border-radius:10px}
.logo-fallback{font-weight:700;font-size:22px;color:${ink(logoBg)}}
.panel{background:${card};border:1px solid ${line};border-radius:20px;padding:22px;overflow:hidden;position:relative}
.label{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:${sub};font-weight:600;margin-bottom:14px}
.swatches{display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:92px;gap:10px}
.sw{border-radius:12px;padding:12px;display:flex;flex-direction:column;justify-content:flex-end;box-shadow:inset 0 0 0 1px rgba(127,127,127,.18)}
.sw.big{grid-column:span 2;grid-row:span 2;padding:18px}
.sw-role{font-size:11px;text-transform:uppercase;letter-spacing:.1em;opacity:.8;font-weight:600}
.sw-hex{font-family:ui-monospace,Menlo,monospace;font-size:14px;margin-top:2px}
.sw.big .sw-hex{font-size:22px}
.sw-aa{font-size:11px;margin-top:6px;opacity:.85}
.type .aa{font-family:${stack(kit, "heading")};font-size:112px;line-height:.9;letter-spacing:-0.04em;font-weight:${heading?.weights.at(-1) ?? 600}}
.type .fam{font-size:15px;font-weight:600;margin-top:14px}
.type .meta{font-size:12px;color:${sub};margin-top:3px}
.type .sample{font-family:${stack(kit, "body")};font-weight:400;font-size:15px;line-height:1.45;margin-top:16px;color:${fg};display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.voice{grid-column:1/3;display:flex;gap:28px;align-items:center}
.chips{display:flex;gap:8px;flex-wrap:wrap;flex:0 0 auto;max-width:440px}
.chip{font-size:13px;padding:7px 12px;border-radius:999px;border:1px solid ${line};background:${paper}}
.quote{font-family:${stack(kit, "heading")};font-size:20px;line-height:1.3;letter-spacing:-0.01em;flex:1;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.foot{position:absolute;right:22px;bottom:18px;font-size:11px;color:${sub};font-family:ui-monospace,Menlo,monospace}
.colors{display:flex;flex-direction:column}
.colors .swatches{flex:1}
.extra{display:flex;gap:6px;margin-top:12px}
.extra span{width:22px;height:22px;border-radius:6px;box-shadow:inset 0 0 0 1px rgba(127,127,127,.2)}
.type{display:flex;flex-direction:column}
.scale{display:flex;gap:18px;margin-top:auto;padding-top:14px;border-top:1px solid ${line}}
.scale div{display:flex;flex-direction:column}
.scale b{font-family:ui-monospace,Menlo,monospace;font-size:15px;font-weight:500}
.scale span{font-size:11px;color:${sub};text-transform:uppercase;letter-spacing:.08em;margin-top:2px}
.shape{display:flex;gap:10px;margin-top:16px}
.shape .note{font-size:12px;color:${sub};align-self:center}
.shape .demo-btn{display:inline-flex;align-items:center;height:36px;padding:0 16px;font-size:14px;font-weight:600;font-family:${stack(kit, "body")};background:${r.primary ?? fg};color:${ink(r.primary ?? fg)};border-radius:${v.cornerRadius.px === null ? 8 : Math.min(v.cornerRadius.px, 999)}px;${v.shadows !== "none" ? "box-shadow:0 4px 14px rgba(0,0,0,.15);" : ""}}
</style></head><body><div class="wrap">
  <div class="top">
    <div><div class="name">${esc(kit.name)}</div><div class="domain">${esc(kit.domain)} · ${kit.pages.length} pages read</div></div>
    <div class="logo">${logoHtml}</div>
  </div>
  <div class="panel colors"><div class="label">Color</div><div class="swatches">${swatches}</div>
    <div class="extra">${kit.colors.palette.filter((p) => !roles.some((k) => r[k] === p.hex)).slice(0, 10).map((p) => `<span style="background:${p.hex}" title="${p.hex}"></span>`).join("")}</div></div>
  <div class="panel type"><div class="label">Type</div>
    <div class="aa">Aa</div>
    <div class="fam">${esc(displayFamily(heading?.family ?? "System"))}${body && body.family !== heading?.family ? ` + ${esc(displayFamily(body.family))}` : ""}</div>
    <div class="meta">${heading ? `${heading.weights.join(" · ")} · ${heading.source.kind.replace("-", " ")}` : ""}${kit.typography.scale[0] ? ` · h1 ${kit.typography.scale[0].px}px` : ""}</div>
    <div class="sample">${esc(sample)}</div>
    <div class="shape"><span class="demo-btn">Get started</span><span class="note">${v.cornerRadius.style} corners · ${v.shadows === "none" ? "no" : v.shadows} shadows</span></div>
    <div class="scale">${kit.typography.scale.slice(0, 6).map((sz) => `<div><b>${sz.px}</b><span>${esc(sz.role)}</span></div>`).join("")}</div>
  </div>
  <div class="panel voice"><div><div class="label">Voice</div><div class="chips">${traits}</div></div><div class="quote">“${esc(kit.voice.examples[1]?.quote ?? sample)}”</div>
    <div class="foot">brandkit · schema ${kit.schemaVersion} · ${kit.extractedAt.slice(0, 10)}</div></div>
</div></body></html>`;
}

/** Render the card to PNG. Reuses Playwright, which brandkit already depends on. */
export async function renderCard(kit: BrandKit): Promise<Buffer> {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: 2 });
    await page.setContent(cardHtml(kit, await embedFonts(kit)), { waitUntil: "load", timeout: 15_000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.waitForTimeout(200);
    return await page.screenshot({ type: "png" });
  } finally {
    await browser.close();
  }
}
