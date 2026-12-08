import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";
import { CONDITIONS, FIELD_LABEL, FIELDS, LABELS, loadBench, one, pct, type Bench, type Condition } from "@/lib/data";
import { BASE, REPO } from "@/lib/ui";

export const metadata: Metadata = {
  title: "BrandBench · does brand context make agents on-brand?",
  description: "The same model, the same brief, three kinds of brand context. Every page rendered in a browser and scored against independent labels.",
};

const TONE: Record<Condition, string> = { none: "#b9b6ad", "design-md": "#8a8983", "brandkit-mcp": "#141414" };

function Bars({ b, value, max, fmt, label }: { b: Bench; value: (c: Condition) => number; max: number; fmt: (x: number) => string; label: string }) {
  return (
    <div className="bars">
      <h3>{label}</h3>
      {CONDITIONS.map((c) => {
        const v = value(c);
        return (
          <div className="bar-row" key={c}>
            <span className="bar-label">{LABELS[c]}</span>
            <span className="bar-track">
              <i style={{ width: `${Number.isFinite(v) ? Math.max(2, (v / max) * 100) : 0}%`, background: TONE[c] }} />
            </span>
            <b>{fmt(v)}</b>
          </div>
        );
      })}
      <p className="bar-n">{b.summary.all.brands} brands</p>
    </div>
  );
}

export default async function BenchPage() {
  const b = await loadBench();
  const dry = !b || b.model === "fake";
  const s = b?.summary;
  const lift = s ? s.all["brandkit-mcp"].fieldAccuracy - s.all["design-md"].fieldAccuracy : NaN;
  return (
    <div className="wrap">
      <SiteNav />
      <section className="hero bench-hero">
        <div className="eyebrow">
          <span className="dot" /> BrandBench {b?.version ?? "1.0"} · open methodology · reproducible
        </div>
        <h1>
          Does brand context make agents on-brand? <em>{dry ? "Here's how we measure it." : "We measured it."}</em>
        </h1>
        <p className="lede">
          The same model gets the same brief for {s?.all.brands ?? 24} brands: design the hero announcing an AI assistant. Once with no brand context, once with
          a design.md, once with brandkit over MCP. Every page is rendered in a real browser and scored against labels made without brandkit.
        </p>
      </section>

      {dry ? (
        <div className="notice">
          {b ? (
            <>
              <b>Pipeline check, not results.</b> These numbers come from a dry run with a scripted stand-in model that copies whatever context it gets, so they
              show the plumbing and the ceiling of brandkit&rsquo;s extraction, not how a real model behaves. The live run with Claude replaces this page&rsquo;s
              data.
            </>
          ) : (
            <>
              <b>Results are coming.</b> The harness, gold labels and scoring are in the repo and tested end to end; the live run with Claude publishes here.
            </>
          )}
        </div>
      ) : null}

      {b && s ? (
        <>
          <div className="bench-result">
            <Bars b={b} label="On-brand fields" value={(c) => s.all[c].fieldAccuracy} max={1} fmt={pct} />
            <Bars b={b} label="Looks like the brand (1–10)" value={(c) => s.all[c].visual} max={10} fmt={one} />
            <Bars b={b} label="Sounds like the brand (win rate)" value={(c) => s.all[c].voiceWinRate} max={1} fmt={pct} />
          </div>
          {Number.isFinite(lift) ? (
            <p className="bench-takeaway">
              brandkit over MCP: <b>{lift >= 0 ? "+" : ""}{Math.round(lift * 100)} points</b> of on-brand fields over a design.md written by the same model from the
              same site. 95% intervals: {pct(s.all["design-md"].fieldCi[0])}–{pct(s.all["design-md"].fieldCi[1])} vs {pct(s.all["brandkit-mcp"].fieldCi[0])}–
              {pct(s.all["brandkit-mcp"].fieldCi[1])}.
            </p>
          ) : null}
          {!dry ? (
            <p className="bench-takeaway" style={{ opacity: 0.8 }}>
              Where it loses: design.md looks more like the real homepage, narrowly, because it is written from the screenshot and carries layout and imagery. And
              20 of these 24 brands are the set brandkit&rsquo;s extraction was tuned on, so its kits here are better than average; on sites it hasn&rsquo;t seen,
              extraction scores 89%.
            </p>
          ) : null}

          <div className="section-head">
            <h2>Field by field</h2>
            <p>What the page renders, checked against gold. Colors within ΔE 0.04 in OKLab; font families matched strictly.</p>
          </div>
          <table className="table">
            <thead>
              <tr>
                <th />
                {CONDITIONS.map((c) => (
                  <th key={c}>{LABELS[c]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {FIELDS.map((f) => (
                <tr key={f}>
                  <td>{FIELD_LABEL[f]}</td>
                  {CONDITIONS.map((c) => (
                    <td key={c} className="num">
                      {pct(s.all[c].perField[f])}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="sub">
                <td>Brands the model already knew ({s.familiar.brands})</td>
                {CONDITIONS.map((c) => (
                  <td key={c} className="num">
                    {pct(s.familiar[c].fieldAccuracy)}
                  </td>
                ))}
              </tr>
              <tr className="sub">
                <td>Brands it didn&rsquo;t ({s.unfamiliar.brands})</td>
                {CONDITIONS.map((c) => (
                  <td key={c} className="num">
                    {pct(s.unfamiliar[c].fieldAccuracy)}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
          <p className="fine">
            &ldquo;Already knew&rdquo;: asked cold, before any context, the model named the brand&rsquo;s primary color or typeface correctly. Voice judge agreed with
            itself across order swaps on {pct(b.judge.voiceConsistency)} of {b.judge.voiceComparisons} pairs; disagreements count as ties.
            {dry ? null : ` Logged cost of the final pass: $${b.cost.totalUsd.toFixed(2)}. The run was resumed once to finish faster, so the full run cost more, about $23.`}
          </p>

          <div className="section-head" id="pages">
            <h2>Every page</h2>
            <p>The real homepage, then what the model made under each condition (run 1). Scores: fields matched of 5, and the visual judge.</p>
          </div>
          <div className="viewer">
            <div className="viewer-head">
              <span>Real homepage</span>
              {CONDITIONS.map((c) => (
                <span key={c}>{LABELS[c]}</span>
              ))}
            </div>
            {b.brands
              .filter((x) => !x.error)
              .map((brand) => (
                <div className="viewer-row" key={brand.domain} id={brand.domain}>
                  <figure>
                    <img loading="lazy" src={`${BASE}/bench/reference/${brand.domain}.jpg`} alt={`${brand.name} homepage`} />
                    <figcaption>
                      <b>{brand.name}</b>
                      {brand.familiar ? <span className="tag">known to the model</span> : null}
                    </figcaption>
                  </figure>
                  {CONDITIONS.map((c) => {
                    const p = b.pages.find((x) => x.domain === brand.domain && x.condition === c && x.run === 1);
                    if (!p) return <figure key={c} className="empty" />;
                    const hits = FIELDS.filter((f) => p.fields[f]).length;
                    return (
                      <figure key={c}>
                        <img loading="lazy" src={`${BASE}/bench/${brand.domain}/${c}-1.jpg`} alt={`${LABELS[c]} page for ${brand.name}`} />
                        <figcaption>
                          <span className={`score s${hits}`}>{hits}/5</span>
                          {p.visual ? <span title={p.visual.reason}>looks {p.visual.score}/10</span> : null}
                          <span className="misses" title="Fields that missed">
                            {FIELDS.filter((f) => !p.fields[f])
                              .map((f) => FIELD_LABEL[f].toLowerCase())
                              .join(", ")}
                          </span>
                        </figcaption>
                      </figure>
                    );
                  })}
                </div>
              ))}
          </div>
        </>
      ) : null}

      <div className="section-head" id="method">
        <h2>Method</h2>
        <p>Everything here reruns with one command, and every page, verdict and cost is saved.</p>
      </div>
      <div className="method">
        <div>
          <h3>Same everything, except context</h3>
          <p>
            One model, one system prompt, one brief per brand. The design.md is written by that same model from what any agent could see: a screenshot of the
            homepage and its text. That makes it a fair best effort, not a strawman. With brandkit, the agent gets two read-only tools over a real MCP connection
            and decides what to call.
          </p>
        </div>
        <div>
          <h3>Scored on what renders</h3>
          <p>
            Each page renders in Chromium with the network closed except Google Fonts. Code measures the first call-to-action&rsquo;s fill, the background, the
            heading color and the declared fonts, then compares them with gold labels that independent labellers took from the live sites, never from brandkit.
          </p>
        </div>
        <div>
          <h3>Judges that can&rsquo;t peek</h3>
          <p>
            A vision judge compares each page with the real homepage, not knowing the condition. A voice judge picks which of two pages sounds more like lines
            from the real site, in both orders; when it flips with the order, that pair is a tie. Intervals are 95% bootstrap over brands.
          </p>
        </div>
      </div>
      <pre className="code run">
        <span className="c">$</span> npm run bench -w packages/brandkit{"            "}
        <span className="c"># live: 24 brands × 3 × 3, about $23</span>
        {"\n"}
        <span className="c">$</span> npm run bench -w packages/brandkit -- --dry{"   "}
        <span className="c"># the whole pipeline with scripted models, free</span>
      </pre>

      <footer className="foot">
        <span>
          Gold labels, prompts and scoring live in <a href={`${REPO}/tree/main/packages/brandkit/bench`}>bench/</a>. Found a flaw?{" "}
          <a href={`${REPO}/issues`}>Open an issue</a>.
        </span>
        <Link href="/conflicts/">Next: when the site and the repo disagree →</Link>
      </footer>
    </div>
  );
}
