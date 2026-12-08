"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { brandPrompt, contrastRatio, type BrandKit, type Color, type Evidence } from "@rushi98/brandkit/browser";
import { brandFontCss, displayFamily, fontStack, ink, isDark, LogoArt, logoGround, Mark, needsKnockout, REPO } from "@/lib/ui";

type Tab = "overview" | "json" | "prompt" | "mcp";

export function BrandView({ kit }: { kit: BrandKit }) {
  const [tab, setTab] = useState<Tab>("overview");
  const r = kit.colors.roles;
  const bg = r.background ?? "#ffffff";
  const fg = r.text ?? ink(bg);
  const sub = r.muted ?? fg;
  const heading = kit.typography.fonts.find((f) => f.role === "heading");
  const themeVars = {
    "--b-bg": bg,
    "--b-fg": fg,
    "--b-sub": sub,
    "--b-heading": fontStack(kit, "heading"),
    "--b-body": fontStack(kit, "body"),
    "--b-heading-weight": String(heading?.weights.at(-1) ?? 650),
  } as React.CSSProperties;

  return (
    <>
      <style>{brandFontCss(kit)}</style>
      <header className="bhero" style={themeVars}>
        <div className="wrap">
          <nav className="nav">
            <Link href="/" className="mark">
              <Mark colors={[r.primary, r.secondary ?? r.accent, r.text, r.surface ?? r.muted].filter((x): x is string => !!x)} /> brandkit
            </Link>
            <div className="nav-links">
              <Link href="/">All brands</Link>
              <a href={REPO}>GitHub</a>
            </div>
          </nav>
          <div className="bhero-body">
            <div>
              <div className="domain">
                <a href={kit.url} target="_blank" rel="noreferrer">
                  {kit.domain} ↗
                </a>
                <span>{kit.pages.length} pages read</span>
                <span>{kit.extractedAt.slice(0, 10)}</span>
                <span>{kit.meta.model ? `${kit.meta.model} · $${kit.meta.cost.usd.toFixed(3)}` : "deterministic run, no model"}</span>
              </div>
              <h1>{kit.name}</h1>
              {kit.description ? <p className="desc">{kit.description}</p> : null}
            </div>
            <div className="logo-box" style={{ background: logoGround(kit, kit.logo.primary) }}>
              <LogoArt asset={kit.logo.primary} kit={kit} knockout={needsKnockout(kit.logo.primary, logoGround(kit, kit.logo.primary))} />
            </div>
          </div>
        </div>
      </header>

      <div className="tabs">
        <div className="wrap tabs-inner" role="tablist">
          {(["overview", "json", "prompt", "mcp"] as Tab[]).map((t) => (
            <button key={t} role="tab" className="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {{ overview: "Overview", json: "JSON", prompt: "Agent prompt", mcp: "Use over MCP" }[t]}
            </button>
          ))}
          <span className="spacer" />
          <DownloadButton kit={kit} />
        </div>
      </div>

      <main className="wrap" style={{ paddingBottom: 96 }}>
        {tab === "overview" && <Overview kit={kit} />}
        {tab === "json" && <JsonTab kit={kit} />}
        {tab === "prompt" && <PromptTab kit={kit} />}
        {tab === "mcp" && <McpTab kit={kit} />}
      </main>
    </>
  );
}

// ---------------------------------------------------------------------------

function Overview({ kit }: { kit: BrandKit }) {
  return (
    <>
      <ColorsBlock kit={kit} />
      <TypeBlock kit={kit} />
      <LogoBlock kit={kit} />
      <VoiceBlock kit={kit} />
      <VisualBlock kit={kit} />
      {kit.meta.skipped.length || kit.meta.warnings.length ? (
        <section className="block">
          <div className="block-head">
            <h2>Notes from this run</h2>
          </div>
          <div className="panel" style={{ fontSize: 14, color: "var(--ink-2)" }}>
            {kit.meta.skipped.map((s) => (
              <div key={s.section}>
                <b>{s.section}</b> measured without a model: {s.reason}
              </div>
            ))}
            {kit.meta.warnings.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

function Confidence({ value }: { value: number }) {
  const on = Math.round(value * 5);
  return (
    <span className="ev" title={`confidence ${value.toFixed(2)}`}>
      <span className="conf" aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} className={i < on ? "on" : ""} />
        ))}
      </span>
      {Math.round(value * 100)}%
    </span>
  );
}

function EvidenceList({ items, label = "Evidence" }: { items: Evidence[]; label?: string }) {
  if (!items.length) return null;
  return (
    <details className="evidence">
      <summary>{label}</summary>
      <ul className="ev-list">
        {items.map((e, i) => (
          <li key={i}>
            <b>{e.method}</b>
            <span>
              {e.detail ?? e.quote}
              {e.selector ? (
                <>
                  <br />
                  <code>{e.selector}</code>
                </>
              ) : null}
              <br />
              <code>{e.source}</code>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Swatch({ color, role, big, flat, bg }: { color: Color | undefined; role: string; big?: boolean; flat?: boolean; bg: string }) {
  const [copied, setCopied] = useState(false);
  if (!color) return null;
  const fg = ink(color.hex);
  const vsBg = contrastRatio(color.hex, bg);
  return (
    <button
      className={`swatch${big ? " big" : ""}${big && flat ? " flat" : ""}${copied ? " is-copied" : ""}`}
      style={{ background: color.hex, color: fg }}
      onClick={() => {
        void navigator.clipboard?.writeText(color.hex);
        setCopied(true);
        setTimeout(() => setCopied(false), 1200);
      }}
      title={`Copy ${color.hex}`}
    >
      <span className="copied">copied</span>
      <span className="role">{role}</span>
      <span>
        <span className="hex">{color.hex.toUpperCase()}</span>
        <span className="meta" style={{ display: "block" }}>
          {big ? `${color.usage.slice(0, 3).join(" · ")}` : color.usage[0] ?? ""}
          {big && role !== "background" ? ` · ${vsBg.toFixed(1)}:1 on background` : ""}
        </span>
      </span>
    </button>
  );
}

function ColorsBlock({ kit }: { kit: BrandKit }) {
  const r = kit.colors.roles;
  const byHex = new Map(kit.colors.palette.map((p) => [p.hex, p]));
  const roles = (["primary", "secondary", "accent", "background", "surface", "text", "muted"] as const).filter((k) => r[k]);
  const extra = kit.colors.palette.filter((p) => !roles.some((k) => r[k] === p.hex));
  const primary = r.primary ? byHex.get(r.primary) : undefined;
  return (
    <section className="block">
      <div className="block-head">
        <h2>Color</h2>
        <span className="hint">Click a swatch to copy. Roles come from where each color is used.</span>
      </div>
      <div className="swatches">
        {roles.map((role, i) => (
          <Swatch key={role} role={role} color={byHex.get(r[role]!) ?? { hex: r[role]!, role, score: 0, usage: [], confidence: 0.5, evidence: [] }} big={i === 0} flat={roles.length <= 5} bg={r.background ?? "#ffffff"} />
        ))}
      </div>
      <div className="grid-2" style={{ marginTop: 14 }}>
        <div className="panel">
          <div className="label" style={{ marginBottom: 6 }}>
            Contrast
          </div>
          <table className="contrast">
            <thead>
              <tr>
                <th>Pair</th>
                <th>Ratio</th>
                <th>Text</th>
                <th>Large / UI</th>
              </tr>
            </thead>
            <tbody>
              {kit.colors.contrast.map((c) => (
                <tr key={c.foreground + c.background}>
                  <td>
                    <span className="pair" style={{ background: c.background, color: c.foreground }}>
                      Aa
                    </span>{" "}
                    <span className="mono" style={{ fontSize: 12, color: "var(--ink-3)", marginLeft: 8 }}>
                      {c.foreground} on {c.background}
                    </span>
                  </td>
                  <td className="mono">{c.ratio.toFixed(2)}</td>
                  <td>{c.aaa ? <span className="badge ok">AAA</span> : c.aa ? <span className="badge ok">AA</span> : <span className="badge bad">Fail</span>}</td>
                  <td>{c.aaLarge ? <span className="badge ok">Pass</span> : <span className="badge bad">Fail</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel">
          <div className="label" style={{ marginBottom: 12, display: "flex", justifyContent: "space-between" }}>
            <span>Why {r.primary} is primary</span>
            {primary ? <Confidence value={primary.confidence} /> : null}
          </div>
          {primary ? (
            <ul className="ev-list" style={{ marginTop: 0 }}>
              {primary.evidence.map((e, i) => (
                <li key={i}>
                  <b>{e.method}</b>
                  <span>
                    {e.detail}
                    {e.selector ? (
                      <>
                        <br />
                        <code>{e.selector}</code>
                      </>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ color: "var(--ink-3)" }}>No clear primary color.</p>
          )}
          {extra.length ? (
            <>
              <div className="label" style={{ margin: "20px 0 10px" }}>
                Also in the palette
              </div>
              <div className="palette">
                {extra.slice(0, 10).map((p) => (
                  <span key={p.hex} className="chip-color" title={p.usage.join(", ")}>
                    <i style={{ background: p.hex }} />
                    {p.hex}
                  </span>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
      {kit.colors.cssVariables.length ? (
        <details className="evidence">
          <summary>{kit.colors.cssVariables.length} color variables declared on :root</summary>
          <div className="palette" style={{ marginTop: 12 }}>
            {kit.colors.cssVariables.slice(0, 60).map((v) => (
              <span key={v.name} className="chip-color">
                <i style={{ background: v.value }} />
                {v.name}
              </span>
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}

function TypeBlock({ kit }: { kit: BrandKit }) {
  const fonts = kit.typography.fonts.filter((f) => f.role !== "mono");
  const mono = kit.typography.fonts.find((f) => f.role === "mono");
  const sample = kit.voice.examples[0]?.quote ?? kit.description ?? kit.name;
  const sourceLabel = { "google-fonts": "Google Fonts", "adobe-fonts": "Adobe Fonts", "self-hosted": "Self-hosted", system: "System font", unknown: "Source unknown" };
  return (
    <section className="block">
      <div className="block-head">
        <h2>Type</h2>
        <span className="hint">Rendered in the brand&rsquo;s own font files where the site allows it.</span>
      </div>
      <div className="grid-2">
        {fonts.slice(0, 2).map((f) => (
          <div key={f.role} className="panel font-card">
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span className="label">{f.role}</span>
              <Confidence value={f.confidence} />
            </div>
            <div className="aa" style={{ fontFamily: fontStack(kit, f.role), fontWeight: f.weights.at(-1) ?? 600 }}>
              Aa
            </div>
            <div>
              <div className="name">{displayFamily(f.family)}</div>
              <div className="sub">
                {sourceLabel[f.source.kind]}
                {f.source.kind === "google-fonts" ? (
                  <>
                    {" · "}
                    <a href={`https://fonts.google.com/specimen/${encodeURIComponent(f.family).replace(/%20/g, "+")}`} target="_blank" rel="noreferrer">
                      specimen ↗
                    </a>
                  </>
                ) : null}
                {f.fallbacks.length ? ` · falls back to ${f.fallbacks.slice(0, 2).join(", ")}` : ""}
              </div>
            </div>
            <div className="weights" style={{ fontFamily: fontStack(kit, f.role) }}>
              {f.weights.slice(0, 6).map((w) => (
                <span key={w} style={{ fontWeight: w }}>
                  Ag<small>{w}</small>
                </span>
              ))}
            </div>
            <EvidenceList items={f.evidence} />
          </div>
        ))}
      </div>
      <div className="panel" style={{ marginTop: 14 }}>
        <div className="label" style={{ marginBottom: 4 }}>
          Scale {kit.typography.lineHeight ? `· body line-height ${kit.typography.lineHeight}` : ""}
          {mono ? ` · code in ${displayFamily(mono.family)}` : ""}
        </div>
        <div className="scale">
          {kit.typography.scale.map((s) => (
            <div key={s.role + s.px} className="scale-row">
              <span className="k">
                {s.role} · {s.px}px
              </span>
              <span
                className="v"
                style={{
                  fontSize: Math.min(s.px, 72),
                  fontFamily: fontStack(kit, s.role.startsWith("h") ? "heading" : "body"),
                  fontWeight: s.role.startsWith("h") ? (kit.typography.fonts.find((f) => f.role === "heading")?.weights.at(-1) ?? 600) : 400,
                }}
              >
                {s.sample && s.sample.length > 8 ? s.sample : sample}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function LogoBlock({ kit }: { kit: BrandKit }) {
  const p = kit.logo.primary;
  const variants = kit.logo.variants;
  const light = p?.variant === "dark" ? variants.find((v) => v.variant === "light") : p;
  const dark = p?.variant === "dark" ? p : variants.find((v) => v.variant === "dark");
  return (
    <section className="block">
      <div className="block-head">
        <h2>Logo</h2>
        <span className="hint">{p ? `${p.kind}, ${p.format}${p.svg ? ", inline SVG" : ""}` : "No confident header logo; favicon and social image below."}</span>
      </div>
      <div className="logos">
        <div className="logo-tile">
          <div className="art" style={{ background: light ? "#ffffff" : logoGround(kit, p), color: "#141414" }}>
            <LogoArt asset={light ?? p} kit={kit} />
          </div>
          <div className="cap">
            <span>{light ? "On light" : "Primary"}</span>
            {p ? <Confidence value={p.confidence} /> : null}
          </div>
        </div>
        <div className="logo-tile">
          <div className="art" style={{ background: dark ? (isDark(kit.colors.roles.background) ? kit.colors.roles.background! : "#141414") : kit.colors.roles.primary ?? "#141414" }}>
            <LogoArt asset={dark ?? p} kit={kit} knockout={!dark} />
          </div>
          <div className="cap">
            <span>{dark ? "On dark" : "On primary"}</span>
            {(dark ?? p)?.url ? (
              <a href={(dark ?? p)!.url!} target="_blank" rel="noreferrer">
                file ↗
              </a>
            ) : null}
          </div>
        </div>
        {[kit.logo.appleTouchIcon, kit.logo.favicon].map((a, i) =>
          a?.url ? (
            <div key={i} className="logo-tile">
              <div className="art">
                <img className="square" src={a.url} alt="" referrerPolicy="no-referrer" />
              </div>
              <div className="cap">
                <span>{a.kind === "favicon" ? "Favicon" : "App icon"}</span>
                <span className="mono">{a.format}</span>
              </div>
            </div>
          ) : null,
        )}
        {kit.logo.ogImage?.url ? (
          <div className="logo-tile og">
            <img src={kit.logo.ogImage.url} alt="Social sharing image" referrerPolicy="no-referrer" />
            <div className="cap">
              <span>og:image</span>
              <a href={kit.logo.ogImage.url} target="_blank" rel="noreferrer">
                open ↗
              </a>
            </div>
          </div>
        ) : null}
      </div>
      {p ? <EvidenceList items={p.evidence} label="Why this is the logo" /> : null}
    </section>
  );
}

function VoiceBlock({ kit }: { kit: BrandKit }) {
  const v = kit.voice;
  const s = v.sentenceStyle;
  const person = { second: "you", "first-plural": "we", third: "they", mixed: "we + you" }[s.person];
  return (
    <section className="block">
      <div className="block-head">
        <h2>Voice</h2>
        <span className="hint">{v.source === "llm" ? "Model judgment, grounded in quotes verified against the site." : "Measured in code from the site's copy."}</span>
      </div>
      {v.summary ? <p className="voice-summary" style={{ fontFamily: fontStack(kit, "heading") }}>{v.summary}</p> : null}
      <div className="panel" style={{ marginBottom: 14 }}>
        <div className="measures">
          <div>
            <b>{s.avgWords}</b>
            <span>words per sentence</span>
          </div>
          <div>
            <b>{s.readingGrade}</b>
            <span>reading grade</span>
          </div>
          <div>
            <b>&ldquo;{person}&rdquo;</b>
            <span>point of view</span>
          </div>
          <div>
            <b style={{ textTransform: "capitalize" }}>{s.headlineCase}</b>
            <span>headline case</span>
          </div>
        </div>
        {s.notes ? <p style={{ margin: "16px 0 0", color: "var(--ink-2)" }}>{s.notes}</p> : null}
      </div>
      {v.traits.length ? (
        <div className="traits" style={{ marginBottom: 14 }}>
          {v.traits.map((t) => (
            <div key={t.trait} className="panel trait">
              <b>{t.trait}</b>
              <span>{t.description}</span>
            </div>
          ))}
        </div>
      ) : null}
      {v.do.length || v.dont.length ? (
        <div className="grid-2" style={{ marginBottom: 14 }}>
          <div className="panel">
            <span className="label">Do</span>
            <ul className="rules">
              {v.do.map((d) => (
                <li key={d}>
                  <span className="y">✓</span>
                  {d}
                </li>
              ))}
            </ul>
          </div>
          <div className="panel">
            <span className="label">Don&rsquo;t</span>
            <ul className="rules">
              {v.dont.map((d) => (
                <li key={d}>
                  <span className="n">✕</span>
                  {d}
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
      <div className="panel" style={{ marginBottom: 14 }}>
        <span className="label">Vocabulary</span>
        <div className="words">
          {v.vocabulary.prefer.map((w) => (
            <span key={w} className="word">
              {w}
            </span>
          ))}
          {v.vocabulary.avoid.map((w) => (
            <span key={w} className="word avoid">
              {w}
            </span>
          ))}
        </div>
      </div>
      {v.examples.length ? (
        <div className="quotes" style={{ marginBottom: 14 }}>
          {v.examples.map((e) => (
            <blockquote key={e.quote} className="panel quote" style={{ fontFamily: fontStack(kit, "body") }}>
              &ldquo;{e.quote}&rdquo;
              <cite>
                <a href={e.source} target="_blank" rel="noreferrer">
                  {new URL(e.source).pathname === "/" ? kit.domain : new URL(e.source).pathname}
                </a>
              </cite>
            </blockquote>
          ))}
        </div>
      ) : null}
      {v.rewrite ? (
        <div className="panel rewrite" style={{ padding: 0 }}>
          <div className="before">
            <span className="label">Generic</span>
            <p>{v.rewrite.generic}</p>
          </div>
          <div>
            <span className="label">In {kit.name}&rsquo;s voice</span>
            <p style={{ fontFamily: fontStack(kit, "body") }}>{v.rewrite.onBrand}</p>
          </div>
        </div>
      ) : (
        <div className="note">Traits, do/don&rsquo;t rules and an on-brand rewrite are added by one small model call when ANTHROPIC_API_KEY is set.</div>
      )}
    </section>
  );
}

function VisualBlock({ kit }: { kit: BrandKit }) {
  const r = kit.colors.roles;
  const v = kit.visual;
  const bg = r.background ?? "#ffffff";
  const fg = r.text ?? ink(bg);
  const primary = r.primary ?? fg;
  const surface = r.surface ?? (isDark(bg) ? "#1b1b1b" : "#f5f5f5");
  const radius = v.cornerRadius.px === null ? 8 : Math.min(v.cornerRadius.px, 999);
  const shadow = v.shadows === "pronounced" ? "0 18px 40px -16px rgba(0,0,0,.35)" : v.shadows === "subtle" ? "0 6px 18px -10px rgba(0,0,0,.25)" : "none";
  const headline = kit.voice.examples[0]?.quote ?? kit.description ?? kit.name;
  const body = kit.voice.examples.find((e) => e.quote.split(" ").length > 10)?.quote ?? kit.description ?? "";
  return (
    <section className="block">
      <div className="block-head">
        <h2>Visual style</h2>
        <span className="hint">A mock section drawn only from the kit&rsquo;s tokens.</span>
      </div>
      <div className="preview" style={{ background: bg, color: fg }}>
        <div className="pv">
          <div>
            <h3 style={{ fontFamily: fontStack(kit, "heading"), fontWeight: kit.typography.fonts.find((f) => f.role === "heading")?.weights.at(-1) ?? 650 }}>
              {headline.length > 90 ? `${headline.slice(0, 88).replace(/\s\S*$/, "")}…` : headline}
            </h3>
            {body && body !== headline ? <p style={{ fontFamily: fontStack(kit, "body"), color: r.muted ?? fg }}>{body.length > 180 ? `${body.slice(0, 178).replace(/\s\S*$/, "")}…` : body}</p> : <div style={{ height: 24 }} />}
            <div className="actions">
              <span className="b1" style={{ background: primary, color: ink(primary), borderRadius: radius, boxShadow: shadow, fontFamily: fontStack(kit, "body") }}>
                Get started
              </span>
              <span className="b2" style={{ borderColor: r.muted ?? fg, color: fg, borderRadius: radius, fontFamily: fontStack(kit, "body") }}>
                Learn more
              </span>
            </div>
          </div>
          <div className="card" style={{ background: surface, color: ink(surface) === "#ffffff" && !isDark(surface) ? fg : ink(surface), borderRadius: Math.max(radius, 4) * 1.5 > 40 ? 24 : Math.max(radius, 4) * 1.5, boxShadow: shadow }}>
            <span className="k" style={{ fontFamily: fontStack(kit, "body") }}>
              {kit.name}
            </span>
            <span className="v" style={{ fontFamily: fontStack(kit, "heading"), color: r.accent ?? r.secondary ?? primary }}>
              {r.primary?.toUpperCase()}
            </span>
            <span style={{ fontFamily: fontStack(kit, "body"), fontSize: 14, opacity: 0.8 }}>
              {displayFamily(kit.typography.fonts[0]?.family ?? "System")} · {v.cornerRadius.style} corners
            </span>
          </div>
        </div>
      </div>
      <div className="facts">
        <div className="panel fact">
          <b>{v.cornerRadius.style}</b>
          <span>corners{v.cornerRadius.px !== null ? ` · ${v.cornerRadius.px}px` : ""}</span>
        </div>
        <div className="panel fact">
          <b>{v.shadows === "none" ? "Flat" : v.shadows}</b>
          <span>shadows</span>
        </div>
        <div className="panel fact">
          <b>{v.density}</b>
          <span>layout density</span>
        </div>
        <div className="panel fact">
          <b>{v.gradients ? "Yes" : "No"}</b>
          <span>gradients</span>
        </div>
      </div>
      {v.imagery || v.iconography || v.motifs.length || v.layout?.length ? (
        <div className="panel" style={{ marginTop: 14, display: "grid", gap: 8 }}>
          {v.imagery ? (
            <div>
              <span className="label">Imagery</span> <span>{v.imagery}</span>
            </div>
          ) : null}
          {v.iconography ? (
            <div>
              <span className="label">Icons</span> <span>{v.iconography}</span>
            </div>
          ) : null}
          {v.motifs.length ? (
            <div>
              <span className="label">Motifs</span> <span>{v.motifs.join(" · ")}</span>
            </div>
          ) : null}
          {v.layout?.length ? (
            <div>
              <span className="label">Layout</span>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
                {v.layout.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------

function highlight(json: string): string {
  const esc = json.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return esc.replace(/("(\\u[a-fA-F0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+-]?\d+)?)/g, (m) => {
    if (m.startsWith('"')) return m.endsWith(":") ? `<span class="k">${m}</span>` : `<span class="s">${m}</span>`;
    if (/true|false|null/.test(m)) return `<span class="b">${m}</span>`;
    return `<span class="n">${m}</span>`;
  });
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="btn sm ghost"
      onClick={() => {
        void navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}

function DownloadButton({ kit }: { kit: BrandKit }) {
  return (
    <button
      className="btn sm"
      onClick={() => {
        const blob = new Blob([JSON.stringify(kit, null, 2)], { type: "application/json" });
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${kit.domain}.brand.json`;
        a.click();
        URL.revokeObjectURL(a.href);
      }}
    >
      Download brand.json
    </button>
  );
}

function JsonTab({ kit }: { kit: BrandKit }) {
  const [compact, setCompact] = useState(true);
  const text = useMemo(() => {
    if (!compact) return JSON.stringify(kit, null, 2);
    const slim = { ...kit, logo: { ...kit.logo, primary: kit.logo.primary && { ...kit.logo.primary, svg: kit.logo.primary.svg ? `<svg … ${kit.logo.primary.svg.length} chars>` : undefined } } };
    return JSON.stringify(slim, null, 2);
  }, [kit, compact]);
  return (
    <section className="block">
      <div className="toolbar">
        <span className="grow">
          Schema {kit.schemaVersion} · {(JSON.stringify(kit).length / 1024).toFixed(0)} KB · validated with zod, published as JSON Schema
        </span>
        <button className="btn sm ghost" onClick={() => setCompact(!compact)}>
          {compact ? "Show inline SVG" : "Hide inline SVG"}
        </button>
        <CopyButton text={JSON.stringify(kit, null, 2)} label="Copy JSON" />
      </div>
      <pre className="json" dangerouslySetInnerHTML={{ __html: highlight(text) }} />
    </section>
  );
}

function PromptTab({ kit }: { kit: BrandKit }) {
  const [mode, setMode] = useState<"both" | "writing" | "design">("both");
  const text = brandPrompt(kit, { for: mode });
  return (
    <section className="block">
      <div className="toolbar">
        <span className="grow">
          What <code>brand_prompt</code> returns: about {Math.round(text.length / 4)} tokens to put in any agent&rsquo;s context.
        </span>
        {(["both", "writing", "design"] as const).map((m) => (
          <button key={m} className={`btn sm ${mode === m ? "" : "ghost"}`} onClick={() => setMode(m)}>
            {m}
          </button>
        ))}
        <CopyButton text={text} />
      </div>
      <pre className="json" style={{ whiteSpace: "pre-wrap" }}>
        {text}
      </pre>
    </section>
  );
}

function McpTab({ kit }: { kit: BrandKit }) {
  const desktop = JSON.stringify({ mcpServers: { brandkit: { command: "npx", args: ["-y", "@rushi98/brandkit", "mcp"], env: { ANTHROPIC_API_KEY: "sk-ant-..." } } } }, null, 2);
  const cursor = JSON.stringify({ mcpServers: { brandkit: { command: "npx", args: ["-y", "@rushi98/brandkit", "mcp"] } } }, null, 2);
  const tools = [
    ["extract_brand", `{ "url": "${kit.domain}" }`, "The full kit. 10-40s the first time, cached after."],
    ["get_brand", `{ "domain": "${kit.domain}" }`, "The cached kit, no fetching."],
    ["brand_prompt", `{ "domain": "${kit.domain}", "for": "writing" }`, "A compact block of voice rules, colors and type for any agent's context."],
    ["check_on_brand", `{ "domain": "${kit.domain}", "text": "…", "colors": ["${kit.colors.roles.primary ?? "#000000"}"] }`, "A 0-100 score with specific fixes."],
  ];
  return (
    <section className="block">
      <div className="grid-2">
        <div className="panel">
          <span className="label">Claude Desktop · claude_desktop_config.json</span>
          <pre className="code" style={{ marginTop: 12 }}>
            {desktop}
          </pre>
          <div style={{ marginTop: 10 }}>
            <CopyButton text={desktop} />
          </div>
        </div>
        <div className="panel">
          <span className="label">Cursor · .cursor/mcp.json</span>
          <pre className="code" style={{ marginTop: 12 }}>
            {cursor}
          </pre>
          <div style={{ marginTop: 10 }}>
            <CopyButton text={cursor} />
          </div>
        </div>
      </div>
      <div className="panel" style={{ marginTop: 14 }}>
        <span className="label">Tools</span>
        <table className="contrast" style={{ marginTop: 8 }}>
          <tbody>
            {tools.map(([name, args, what]) => (
              <tr key={name}>
                <td className="mono" style={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                  {name}
                </td>
                <td className="mono" style={{ fontSize: 12, color: "var(--ink-2)" }}>
                  {args}
                </td>
                <td style={{ color: "var(--ink-2)" }}>{what}</td>
              </tr>
            ))}
            <tr>
              <td className="mono" style={{ fontWeight: 600 }}>
                brand://{kit.domain}
              </td>
              <td className="mono" style={{ fontSize: 12, color: "var(--ink-2)" }}>
                resource
              </td>
              <td style={{ color: "var(--ink-2)" }}>Every cached kit, readable as an MCP resource.</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  );
}
