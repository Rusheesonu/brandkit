/**
 * The script that runs inside each rendered page. It is plain JavaScript in a string
 * on purpose: bundlers rewrite functions passed to page.evaluate (helper injection,
 * renamed identifiers), and a string survives every toolchain untouched.
 *
 * It returns everything the extractors need as JSON (see PageSnapshot), with every
 * color normalized to hex by the browser itself, so oklch(), color-mix() and named
 * colors all come out right.
 */
export const COLLECTOR_SOURCE = String.raw`
(() => {
  const VIEW_H = window.innerHeight || 900;
  const VIEW_W = window.innerWidth || 1440;
  const MAX_ELEMENTS = 1500;

  // ---------- color normalization via canvas ----------
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colorCache = new Map();
  function norm(value) {
    if (!value || value === 'none' || value === 'transparent' || value.startsWith('rgba(0, 0, 0, 0)')) return null;
    if (colorCache.has(value)) return colorCache.get(value);
    let out = null;
    try {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#010203';
      const before = ctx.fillStyle;
      ctx.fillStyle = value;
      if (ctx.fillStyle !== before || value.replace(/\s/g, '').toLowerCase() === '#010203') {
        ctx.fillRect(0, 0, 1, 1);
        const d = ctx.getImageData(0, 0, 1, 1).data;
        const a = d[3] / 255;
        if (a > 0) {
          const hex = '#' + [d[0], d[1], d[2]].map((n) => n.toString(16).padStart(2, '0')).join('');
          out = { hex, alpha: Math.round(a * 100) / 100 };
        }
      }
    } catch (e) {}
    colorCache.set(value, out);
    return out;
  }

  // ---------- selectors ----------
  function cssEsc(s) { try { return CSS.escape(s); } catch (e) { return s; } }
  function part(el) {
    let s = el.tagName.toLowerCase();
    if (el.id && !/\d{3,}|^[:_]/.test(el.id) && el.id.length < 40) return s + '#' + cssEsc(el.id);
    const cls = Array.from(el.classList || [])
      .filter((c) => c.length < 32 && !/^(css|sc|jsx|svelte|emotion|tw)-|__[a-z0-9]{5,}$|^[a-z]{1,3}\d|[0-9a-f]{6,}/i.test(c))
      .slice(0, 2);
    if (cls.length) s += '.' + cls.map(cssEsc).join('.');
    return s;
  }
  function selectorOf(el) {
    const parts = [];
    let cur = el;
    for (let i = 0; cur && cur.nodeType === 1 && i < 4; i++) {
      parts.unshift(part(cur));
      if (cur.id && parts[0].includes('#')) break;
      cur = cur.parentElement;
      if (cur && (cur === document.body || cur === document.documentElement)) break;
    }
    return parts.join(' > ');
  }

  // ---------- backgrounds ----------
  const rootBgRaw = norm(getComputedStyle(document.body).backgroundColor) || norm(getComputedStyle(document.documentElement).backgroundColor);
  const rootBackground = rootBgRaw && rootBgRaw.alpha > 0.5 ? rootBgRaw.hex : '#ffffff';
  const rootColor = (norm(getComputedStyle(document.body).color) || { hex: '#000000' }).hex;
  const bgCache = new WeakMap();
  function effectiveBg(el) {
    let cur = el;
    const chain = [];
    while (cur && cur.nodeType === 1) {
      if (bgCache.has(cur)) { const v = bgCache.get(cur); chain.forEach((c) => bgCache.set(c, v)); return v; }
      chain.push(cur);
      const c = norm(getComputedStyle(cur).backgroundColor);
      if (c && c.alpha >= 0.85) { chain.forEach((x) => bgCache.set(x, c.hex)); return c.hex; }
      cur = cur.parentElement;
    }
    chain.forEach((x) => bgCache.set(x, rootBackground));
    return rootBackground;
  }

  // ---------- visibility ----------
  function visible(el, cs, r) {
    if (r.width < 2 || r.height < 2) return false;
    if (cs.visibility === 'hidden' || cs.display === 'none' || parseFloat(cs.opacity) < 0.1) return false;
    if (r.bottom + window.scrollY < 0 || r.right < 0 || r.left > VIEW_W) return false;
    return true;
  }
  function ownText(el) {
    let t = '';
    for (const n of el.childNodes) if (n.nodeType === 3) t += n.textContent;
    return t.replace(/\s+/g, ' ').trim();
  }
  function undouble(t) {
    // Animated headlines often render the same text twice (visible + measuring copy).
    const h = Math.floor(t.length / 2);
    for (const cut of [h, h + 1, h - 1]) {
      const a = t.slice(0, cut).trim(), b = t.slice(cut).trim();
      if (a.length > 8 && a === b) return a;
    }
    return t;
  }
  function textOf(el) { return undouble((el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim()); }

  function classify(el, cs, r) {
    const tag = el.tagName.toLowerCase();
    const cls = ((el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) || '') + ' ' + (el.id || '');
    if (/^h[1-6]$/.test(tag)) return 'heading';
    if (tag === 'button' || el.getAttribute('role') === 'button' || (tag === 'input' && /submit|button/.test(el.type))) return 'button';
    if (tag === 'a') {
      const bg = norm(cs.backgroundColor);
      const padded = parseFloat(cs.paddingLeft) >= 8 && parseFloat(cs.paddingTop) >= 4;
      const bordered = parseFloat(cs.borderTopWidth) > 0 && norm(cs.borderTopColor);
      const pill = bg && bg.alpha > 0.5 && r.height >= 24 && r.height <= 72 && r.width <= 480 && bg.hex !== effectiveBg(el.parentElement || el);
      if (/\b(btn|button|cta)/i.test(cls) || pill || (padded && ((bg && bg.alpha > 0.5) || bordered))) return 'button';
      return 'link';
    }
    if (tag === 'input' || tag === 'textarea' || tag === 'select') return 'input';
    if (tag === 'header') return 'header';
    if (tag === 'nav') return 'nav';
    if (tag === 'footer') return 'footer';
    if (/badge|pill|tag|chip|eyebrow/i.test(cls) && r.height < 48) return 'badge';
    if (tag === 'p' || tag === 'li' || tag === 'span' || tag === 'blockquote' || tag === 'label' || tag === 'small' || tag === 'strong' || tag === 'em') return 'text';
    if (tag === 'section' || tag === 'main' || tag === 'article' || tag === 'aside') return 'section';
    if (tag === 'div') {
      const bg = norm(cs.backgroundColor);
      if (bg && bg.alpha > 0.5) return r.width * r.height > VIEW_W * 300 ? 'section' : 'card';
      if (ownText(el).length > 20) return 'text';
    }
    return null;
  }

  // ---------- elements ----------
  const elements = [];
  const all = document.body ? document.body.querySelectorAll('*') : [];
  for (const el of all) {
    if (elements.length >= MAX_ELEMENTS) break;
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript' || tag === 'svg' || el.closest('svg')) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (!visible(el, cs, r)) continue;
    const kind = classify(el, cs, r);
    if (!kind) continue;
    const text = kind === 'text' ? ownText(el) || textOf(el).slice(0, 200) : textOf(el);
    if ((kind === 'text' || kind === 'heading' || kind === 'link') && text.length < 2) continue;
    if (kind === 'text' && el.parentElement && /^(p|li|h[1-6]|a|button)$/i.test(el.parentElement.tagName) && tag !== 'p') continue;
    const top = r.top + window.scrollY;
    const lh = parseFloat(cs.lineHeight);
    const bgImg = cs.backgroundImage && cs.backgroundImage !== 'none' ? cs.backgroundImage.slice(0, 300) : null;
    elements.push({
      selector: selectorOf(el),
      tag,
      kind,
      level: kind === 'heading' ? +tag[1] : undefined,
      text: text.slice(0, 160),
      area: Math.round(Math.min(r.width, VIEW_W) * Math.min(r.height, VIEW_H * 1.5)),
      top: Math.round(top),
      aboveFold: top < VIEW_H,
      color: norm(cs.color),
      backgroundColor: norm(cs.backgroundColor),
      effectiveBackground: effectiveBg(el),
      borderColor: parseFloat(cs.borderTopWidth) > 0 || parseFloat(cs.borderBottomWidth) > 0 ? norm(cs.borderTopWidth !== '0px' ? cs.borderTopColor : cs.borderBottomColor) : null,
      backgroundImage: bgImg,
      fontFamily: cs.fontFamily,
      fontSize: parseFloat(cs.fontSize),
      fontWeight: parseInt(cs.fontWeight, 10) || 400,
      lineHeight: isNaN(lh) ? null : lh,
      letterSpacing: cs.letterSpacing,
      textTransform: cs.textTransform,
      borderRadius: cs.borderRadius,
      boxShadow: cs.boxShadow === 'none' ? '' : cs.boxShadow.slice(0, 200),
    });
  }

  // ---------- stylesheets: css variables + @font-face ----------
  const varNames = new Set();
  const fontFaces = [];
  function walkRules(rules, href, depth) {
    if (!rules || depth > 4) return;
    for (const rule of rules) {
      try {
        if (rule.type === 1 && rule.selectorText && /(^|,)\s*(:root|html|body|\:host|\[data-theme[^\]]*\]|\.light|\.theme-light)\s*(,|$)/.test(rule.selectorText)) {
          for (let i = 0; i < rule.style.length; i++) {
            const p = rule.style[i];
            if (p.startsWith('--')) varNames.add(p);
          }
        } else if (rule.type === 5) {
          const st = rule.style;
          const src = st.getPropertyValue('src') || '';
          const urls = [];
          src.replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, (_, u) => { try { urls.push(new URL(u, href || location.href).href); } catch (e) {} return ''; });
          fontFaces.push({
            family: (st.getPropertyValue('font-family') || '').replace(/^['"]|['"]$/g, '').trim(),
            weight: st.getPropertyValue('font-weight') || '400',
            style: st.getPropertyValue('font-style') || 'normal',
            src: urls.slice(0, 3),
            stylesheet: href || null,
          });
        } else if (rule.cssRules) {
          walkRules(rule.cssRules, href, depth + 1);
        }
      } catch (e) {}
    }
  }
  for (const sheet of Array.from(document.styleSheets)) {
    let rules = null;
    try { rules = sheet.cssRules; } catch (e) { continue; }
    walkRules(rules, sheet.href, 0);
  }
  const rootCs = getComputedStyle(document.documentElement);
  const bodyCs = getComputedStyle(document.body);
  const cssVariables = [];
  for (const name of Array.from(varNames).slice(0, 600)) {
    const value = (rootCs.getPropertyValue(name) || bodyCs.getPropertyValue(name)).trim();
    if (!value || value.length > 120) continue;
    let hex = null;
    if (/^(#|rgb|hsl|oklch|oklab|lab|lch|color\(|hwb)/i.test(value) || /^[a-z]+$/i.test(value)) {
      const c = norm(value);
      if (c && c.alpha > 0.5) hex = c.hex;
    } else if (/^\d+(\.\d+)?%?\s+\d+(\.\d+)?%?\s+\d+(\.\d+)?%?$/.test(value)) {
      // Tailwind/shadcn style channels: "222 47% 11%" (hsl) or "99 91 255" (rgb)
      const c = value.includes('%') ? norm('hsl(' + value + ')') : norm('rgb(' + value + ')');
      if (c) hex = c.hex;
    }
    cssVariables.push({ name, value, hex });
  }

  // ---------- resources (font files and stylesheets actually loaded) ----------
  const resources = [];
  for (const e of performance.getEntriesByType('resource')) {
    if (/\.(woff2?|ttf|otf|eot)(\?|$)/i.test(e.name) || e.initiatorType === 'css' && /font/i.test(e.name)) resources.push({ url: e.name, type: 'font' });
    else if (/\.css(\?|$)|fonts\.googleapis|use\.typekit|fonts\.bunny/i.test(e.name)) resources.push({ url: e.name, type: 'stylesheet' });
  }
  for (const l of document.querySelectorAll('link[rel~="stylesheet"][href]')) {
    if (!resources.some((r) => r.url === l.href)) resources.push({ url: l.href, type: 'stylesheet' });
  }

  // ---------- head ----------
  const meta = {};
  for (const m of document.querySelectorAll('meta[property], meta[name]')) {
    const k = (m.getAttribute('property') || m.getAttribute('name') || '').toLowerCase();
    const v = m.getAttribute('content');
    if (k && v && /^(og:|twitter:|description$|theme-color$|application-name$|apple-mobile-web-app-title$|msapplication-tilecolor$)/.test(k) && !(k in meta)) meta[k] = v.slice(0, 500);
  }
  const headLinks = [];
  for (const l of document.querySelectorAll('link[rel][href]')) {
    const rel = l.getAttribute('rel').toLowerCase();
    if (/icon|apple-touch|manifest|mask-icon|logo/.test(rel)) {
      headLinks.push({ rel, href: l.href, sizes: l.getAttribute('sizes'), type: l.getAttribute('type'), media: l.getAttribute('media'), color: l.getAttribute('color') });
    }
  }

  // ---------- logo candidates ----------
  const host = location.hostname.replace(/^www\./, '');
  const brandWord = host.split('.')[0].toLowerCase();
  const siteName = (meta['og:site_name'] || meta['application-name'] || '').toLowerCase();
  function isHomeLink(a) {
    if (!a) return false;
    try {
      const u = new URL(a.href, location.href);
      return u.hostname.replace(/^www\./, '') === host && /^\/?([a-z]{2}(-[a-z]{2})?\/?)?$/i.test(u.pathname) && !u.hash;
    } catch (e) { return false; }
  }
  function inlineUses(svg) {
    const clone = svg.cloneNode(true);
    const uses = clone.querySelectorAll('use');
    if (uses.length) {
      const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      for (const u of uses) {
        const ref = u.getAttribute('href') || u.getAttribute('xlink:href') || '';
        if (ref.startsWith('#')) {
          const target = document.getElementById(ref.slice(1));
          if (target && !defs.querySelector('#' + cssEsc(ref.slice(1)))) defs.appendChild(target.cloneNode(true));
        }
      }
      if (defs.childNodes.length) clone.insertBefore(defs, clone.firstChild);
    }
    // Resolve currentColor so the SVG renders the same outside the page.
    const cur = getComputedStyle(svg).color;
    const curHex = (norm(cur) || { hex: '#000000' }).hex;
    let html = clone.outerHTML.replace(/currentColor/gi, curHex);
    if (!/xmlns=/.test(html)) html = html.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    // Bake computed fills for paths that inherit their color from CSS.
    return html.length > 60000 ? null : html;
  }
  function svgFills(svg) {
    const set = new Set();
    for (const n of [svg, ...svg.querySelectorAll('path,rect,circle,polygon,ellipse,g,text,use')].slice(0, 200)) {
      const cs = getComputedStyle(n);
      for (const v of [cs.fill, cs.stroke]) {
        if (!v || v === 'none' || v.startsWith('url(')) continue;
        const c = norm(v);
        if (c && c.alpha > 0.3) set.add(c.hex);
      }
    }
    return Array.from(set).slice(0, 8);
  }
  const logoCandidates = [];
  const seen = new Set();
  function addCandidate(el, type) {
    if (seen.has(el) || logoCandidates.length >= 24) return;
    seen.add(el);
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const hidden = cs.display === 'none' || cs.visibility === 'hidden' || r.width < 2 || r.height < 2;
    const a = el.closest('a');
    const hintEls = [el, el.parentElement, a].filter(Boolean);
    const hint = hintEls.map((h) => [h.id, typeof h.className === 'string' ? h.className : (h.className && h.className.baseVal) || '', h.getAttribute('aria-label') || '', h.getAttribute('title') || ''].join(' ')).join(' ').toLowerCase().slice(0, 300);
    let src = null, srcDark = null, svg = null, alt = '';
    if (type === 'img') {
      src = el.currentSrc || el.src || null;
      alt = el.getAttribute('alt') || '';
      const pic = el.closest('picture');
      if (pic) {
        const s = pic.querySelector('source[media*="dark"]');
        if (s) { const first = (s.getAttribute('srcset') || '').split(',')[0].trim().split(/\s+/)[0]; if (first) try { srcDark = new URL(first, location.href).href; } catch (e) {} }
      }
    } else if (type === 'svg') {
      svg = inlineUses(el);
      const t = el.querySelector('title');
      alt = (t && t.textContent) || el.getAttribute('aria-label') || '';
    } else {
      const m = /url\(\s*['"]?([^'")]+)/.exec(cs.backgroundImage);
      if (m) try { src = new URL(m[1], location.href).href; } catch (e) {}
    }
    logoCandidates.push({
      type, selector: selectorOf(el), src, srcDark, svg, alt: alt.slice(0, 120), hint,
      width: Math.round(r.width), height: Math.round(r.height), top: Math.round(r.top + window.scrollY), left: Math.round(r.left),
      inHeader: !!el.closest('header, nav, [role="banner"], [class*="header" i], [class*="navbar" i], [id*="header" i]') || (r.top + window.scrollY) < 140,
      linksHome: isHomeLink(a),
      effectiveBackground: effectiveBg(el),
      fillColors: type === 'svg' ? svgFills(el) : [],
      hidden,
    });
  }
  const logoish = /logo|brand|wordmark|logotype/;
  for (const el of document.querySelectorAll('header svg, nav svg, [role="banner"] svg, a svg, header img, nav img, a img, [class*="logo" i], [id*="logo" i], img[alt*="logo" i], img[src*="logo" i], svg[aria-label], a[aria-label] svg')) {
    let target = el;
    const tag = el.tagName.toLowerCase();
    if (tag !== 'svg' && tag !== 'img') {
      target = el.querySelector('svg, img');
      if (!target) {
        const cs = getComputedStyle(el);
        if (cs.backgroundImage && cs.backgroundImage.includes('url(')) addCandidate(el, 'background');
        continue;
      }
    }
    if (target.closest('svg') && target.closest('svg') !== target) target = target.closest('svg');
    const r = target.getBoundingClientRect();
    const top = r.top + window.scrollY;
    const hintText = (target.outerHTML.slice(0, 400) + ' ' + (target.closest('a') ? target.closest('a').outerHTML.slice(0, 300) : '')).toLowerCase();
    const relevant = top < 400 || logoish.test(hintText) || (siteName && hintText.includes(siteName)) || hintText.includes(brandWord);
    if (!relevant) continue;
    if (r.width > 0 && r.width < 12 && r.height < 12) continue;
    addCandidate(target, target.tagName.toLowerCase() === 'svg' ? 'svg' : 'img');
  }

  // ---------- copy ----------
  const copy = [];
  const seenText = new Set();
  for (const el of document.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, button, a, [role="button"], figcaption, dd')) {
    if (copy.length >= 400) break;
    if (el.closest('nav, footer, [aria-hidden="true"], [class*="cookie" i], [id*="cookie" i], [class*="consent" i]')) continue;
    const tag = el.tagName.toLowerCase();
    if ((tag === 'a' || tag === 'li') && el.querySelector('p, h1, h2, h3, h4, li')) continue;
    const t = textOf(el);
    if (t.length < (tag === 'p' || /^h/.test(tag) ? 3 : 2) || t.length > 600 || seenText.has(t)) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    seenText.add(t);
    copy.push({ tag, text: t });
  }

  // ---------- links for page discovery ----------
  const internalLinks = [];
  const seenHref = new Set();
  for (const a of document.querySelectorAll('a[href]')) {
    let u;
    try { u = new URL(a.href, location.href); } catch (e) { continue; }
    if (u.hostname.replace(/^www\./, '') !== host) continue;
    u.hash = ''; u.search = '';
    if (seenHref.has(u.href) || /\.(pdf|zip|png|jpg|svg|mp4)$/i.test(u.pathname)) continue;
    seenHref.add(u.href);
    internalLinks.push({ href: u.href, text: textOf(a).slice(0, 60) });
    if (internalLinks.length > 300) break;
  }

  return {
    title: document.title || '',
    lang: document.documentElement.getAttribute('lang'),
    meta, headLinks, rootBackground, rootColor,
    elements, cssVariables, fontFaces, resources, logoCandidates, copy, internalLinks,
  };
})()
`;

/** Runs on about:blank with a screenshot data URL; returns a quantized palette. */
export const PALETTE_SOURCE = String.raw`
async (dataUrl) => {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const w = 360, h = Math.round(img.height * 360 / img.width);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const buckets = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const key = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
    const b = buckets.get(key);
    if (b) { b.n++; b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2]; }
    else buckets.set(key, { n: 1, r: d[i], g: d[i + 1], b: d[i + 2] });
  }
  const total = w * h;
  return Array.from(buckets.values())
    .sort((a, b) => b.n - a.n)
    .slice(0, 40)
    .map((b) => ({
      hex: '#' + [b.r / b.n, b.g / b.n, b.b / b.n].map((v) => Math.round(v).toString(16).padStart(2, '0')).join(''),
      share: Math.round((b.n / total) * 10000) / 10000,
    }));
}
`;
