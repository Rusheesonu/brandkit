import type { Metadata } from "next";
import Link from "next/link";
import { SiteNav } from "@/components/SiteNav";
import { loadConflicts } from "@/lib/data";

export const metadata: Metadata = {
  title: "Conflicts · when a brand's site and its design tokens disagree",
  description: "brandkit compares what a website renders with the design tokens its public repos declare, and cites both sides.",
};

export default async function ConflictsIndex() {
  const reports = await loadConflicts();
  const total = reports.reduce((n, r) => n + r.items.length, 0);
  const off = reports.reduce((n, r) => n + r.summary.drift + r.summary.siteOnly + r.summary.repoOnly, 0);
  return (
    <div className="wrap">
      <SiteNav />
      <section className="hero">
        <div className="eyebrow">
          <span className="dot" /> brandkit conflicts · compare_sources over MCP
        </div>
        <h1>
          A brand lives in more than one place. <em>They drift.</em>
        </h1>
        <p className="lede">
          brandkit reads what a website actually renders and the design tokens its public repos declare, then lines them up. Each disagreement cites the page
          element and the token&rsquo;s file and line, pinned to a commit. It flags; a person decides which side is right.
        </p>
      </section>
      <div className="stats three">
        <div className="stat">
          <b>{reports.length}</b>
          <span>brands with public token sources</span>
        </div>
        <div className="stat">
          <b>{total}</b>
          <span>colors and fonts compared</span>
        </div>
        <div className="stat">
          <b>{off}</b>
          <span>disagreements, each with both citations</span>
        </div>
      </div>
      <div className="conflict-grid">
        {reports.map((r) => (
          <Link key={r.domain} href={`/conflicts/${r.domain}/`} className="conflict-card">
            <div className="cc-head">
              <b>{r.domain}</b>
              <span>{r.repo}</span>
            </div>
            <div className="cc-dots">
              {r.items.map((i, k) => (
                <i key={k} className={`st-${i.status}`} title={`${i.subject}: ${i.status}`} />
              ))}
            </div>
            <div className="cc-sum">
              <span>{r.summary.agrees} agree</span>
              {r.summary.drift ? <span className="st-drift-t">{r.summary.drift} drift</span> : null}
              {r.summary.siteOnly ? <span className="st-site-only-t">{r.summary.siteOnly} site only</span> : null}
              {r.summary.repoOnly ? <span className="st-repo-only-t">{r.summary.repoOnly} repo only</span> : null}
            </div>
          </Link>
        ))}
      </div>
      <pre className="code run">
        <span className="c">$</span> npx @rushi98/brandkit conflicts supabase.com --repo supabase/supabase@master:apps/www/styles/globals.css
      </pre>
      <footer className="foot">
        <span>Token files read: CSS variables, SCSS and Less, YAML, W3C and Style Dictionary JSON, Tailwind and JS theme objects.</span>
        <Link href="/bench/">← The benchmark</Link>
      </footer>
    </div>
  );
}
