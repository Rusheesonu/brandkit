import Link from "next/link";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { BrandKit } from "brandkit/browser";
import { ExtractForm } from "@/components/ExtractForm";
import { galleryKits } from "@/lib/kits";
import { displayFamily, ink, LogoArt, logoGround, Mark, needsKnockout, REPO } from "@/lib/ui";

async function evalSummary(): Promise<{ dev?: { overall: number; brands: number; fields: Record<string, number> }; holdout?: { overall: number; brands: number } }> {
  try {
    return JSON.parse(await readFile(path.join(process.cwd(), "data", "eval.json"), "utf8"));
  } catch {
    return {};
  }
}

function Tile({ kit }: { kit: BrandKit }) {
  const r = kit.colors.roles;
  const ground = logoGround(kit, kit.logo.primary);
  const strip = [r.primary, r.secondary, r.accent, r.text, r.surface ?? r.background].filter((x): x is string => !!x);
  const heading = kit.typography.fonts.find((f) => f.role === "heading") ?? kit.typography.fonts[0];
  return (
    <Link href={`/brand/${kit.domain}`} className="tile">
      <div className="tile-face" style={{ background: ground, color: ink(ground) }}>
        <LogoArt asset={kit.logo.primary} kit={kit} knockout={needsKnockout(kit.logo.primary, ground)} />
      </div>
      <div className="tile-strip">
        {strip.map((c, i) => (
          <i key={i} style={{ background: c }} />
        ))}
      </div>
      <div className="tile-meta">
        <b>{kit.name}</b>
        <span>{heading ? displayFamily(heading.family) : kit.domain}</span>
      </div>
    </Link>
  );
}

export default async function Home() {
  const kits = await galleryKits();
  const ev = await evalSummary();
  const pct = (x?: number) => (x === undefined ? "–" : `${Math.round(x * 100)}%`);
  return (
    <>
      <div className="wrap">
        <nav className="nav">
          <Link href="/" className="mark">
            <Mark /> brandkit
          </Link>
          <div className="nav-links">
            <a href="#agents">MCP</a>
            <a href={`${REPO}#evals`}>Evals</a>
            <a href={REPO}>GitHub</a>
          </div>
        </nav>

        <section className="hero">
          <div className="eyebrow">
            <span className="dot" /> open source · MCP server · CLI · JSON schema 1.0
          </div>
          <h1>
            Any website in. <em>A brand kit your agents can use.</em>
          </h1>
          <p className="lede">
            Colors with roles and contrast, fonts with their sources, the logo as SVG, and a tone of voice grounded in the brand&rsquo;s real copy. Every value
            carries the evidence it came from.
          </p>
          <ExtractForm examples={kits.map((k) => k.domain)} />
          <div className="try">
            Try
            {kits.slice(0, 5).map((k) => (
              <Link key={k.domain} href={`/brand/${k.domain}`}>
                {k.domain}
              </Link>
            ))}
          </div>
        </section>

        <div className="stats">
          <div className="stat">
            <b>{pct(ev.dev?.overall)}</b>
            <span>field accuracy on {ev.dev?.brands ?? 20} hand-labelled brands</span>
          </div>
          <div className="stat">
            <b>{pct(ev.holdout?.overall)}</b>
            <span>on {ev.holdout?.brands ?? 10} held-out brands never tuned on</span>
          </div>
          <div className="stat">
            <b>~10s</b>
            <span>per brand, 4 pages rendered in a real browser</span>
          </div>
          <div className="stat">
            <b>$0</b>
            <span>to re-run an unchanged site: model calls are cached</span>
          </div>
        </div>

        <div className="section-head">
          <h2>Gallery</h2>
          <p>Extracted from the live sites. Click one to see the full kit, its evidence and the JSON.</p>
        </div>
        <div className="gallery">
          {kits.map((k) => (
            <Tile key={k.domain} kit={k} />
          ))}
        </div>

        <div className="section-head" id="agents">
          <h2>Built for agents</h2>
          <p>The same kit, wherever your agent works.</p>
        </div>
        <div className="how">
          <div className="how-card">
            <h3>CLI</h3>
            <p>Writes brand.json and a brand card image.</p>
            <pre className="code">
              <span className="c">$</span> npx brandkit stripe.com{"\n"}
              <span className="c">  primary   </span>
              <span className="n">#533afd</span>
              {"\n"}
              <span className="c">  heading   </span>Sohne 300/400/500{"\n"}
              <span className="c">  logo      </span>wordmark, svg
            </pre>
          </div>
          <div className="how-card">
            <h3>MCP</h3>
            <p>Four tools and a brand:// resource for Claude, Cursor, any MCP client.</p>
            <pre className="code">
              {"{ "}
              <span className="k">&quot;mcpServers&quot;</span>
              {": {\n  "}
              <span className="k">&quot;brandkit&quot;</span>
              {": {\n    "}
              <span className="k">&quot;command&quot;</span>: <span className="s">&quot;npx&quot;</span>,{"\n    "}
              <span className="k">&quot;args&quot;</span>: [<span className="s">&quot;-y&quot;</span>, <span className="s">&quot;brandkit&quot;</span>, <span className="s">&quot;mcp&quot;</span>]{"\n  }\n} }"}
            </pre>
          </div>
          <div className="how-card">
            <h3>On-brand checks</h3>
            <p>Agents score their own copy and colors before handing work back.</p>
            <pre className="code">
              <span className="n">check_on_brand</span>({"{"} domain: <span className="s">&quot;stripe.com&quot;</span>,{"\n"}
              {"  "}text: <span className="s">&quot;Leverage our synergies!&quot;</span> {"}"}){"\n"}
              <span className="c">{"→"} 42, off-brand: &quot;leverage&quot;,{"\n"}  exclamation marks, ...</span>
            </pre>
          </div>
        </div>

        <footer className="foot">
          <span>brandkit · MIT licensed · deterministic first, models only for judgment</span>
          <a href={REPO}>Source on GitHub</a>
        </footer>
      </div>
    </>
  );
}
