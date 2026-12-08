import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteNav } from "@/components/SiteNav";
import { loadConflicts, type ConflictItem } from "@/lib/data";
import { galleryKits } from "@/lib/kits";

type Props = { params: Promise<{ domain: string }> };

export const dynamicParams = false;

export async function generateStaticParams() {
  return (await loadConflicts()).map((r) => ({ domain: r.domain }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { domain } = await params;
  return { title: `${domain}: site vs design tokens · brandkit` };
}

const STATUS: Record<ConflictItem["status"], string> = { agrees: "Agrees", drift: "Drift", "site-only": "Site only", "repo-only": "Repo only" };
const isColor = (v: string) => /^#[0-9a-f]{6}$/i.test(v);

function Side({ value, where, url, name }: { value: string; where: string; url?: string; name?: string }) {
  return (
    <div className="side">
      <div className="side-value">
        {isColor(value) ? <i className="sw" style={{ background: value }} /> : null}
        <code>{value}</code>
        {name ? <span className="tok">{name}</span> : null}
      </div>
      {url ? (
        <a className="where" href={url} target="_blank" rel="noreferrer" title={where}>
          {where} ↗
        </a>
      ) : (
        <span className="where" title={where}>
          {where}
        </span>
      )}
    </div>
  );
}

export default async function ConflictPage({ params }: Props) {
  const { domain } = await params;
  const r = (await loadConflicts()).find((x) => x.domain === domain);
  if (!r) notFound();
  // Only gallery kits have pages in the static site.
  const hasKit = (await galleryKits()).some((k) => k.domain === r.domain);
  const order: ConflictItem["status"][] = ["drift", "site-only", "repo-only", "agrees"];
  const items = [...r.items].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return (
    <div className="wrap">
      <SiteNav />
      <section className="conflict-hero">
        <Link href="/conflicts/" className="back">
          ← All brands
        </Link>
        <h1>{r.domain}</h1>
        <p>
          The live site against <code>{r.repo}</code>
          {r.sha ? (
            <>
              {" "}
              at <code>{r.sha.slice(0, 12)}</code>
            </>
          ) : null}
          , checked {r.checkedAt.slice(0, 10)}.{r.closeness ? ` ${r.closeness}` : ""}
        </p>
        <div className="cc-sum big">
          <span>{r.summary.agrees} agree</span>
          <span className="st-drift-t">{r.summary.drift} drift</span>
          <span className="st-site-only-t">{r.summary.siteOnly} only on the site</span>
          <span className="st-repo-only-t">{r.summary.repoOnly} only in the repo</span>
        </div>
      </section>
      <div className="conflict-list">
        <div className="cl-head">
          <span>Status</span>
          <span>What</span>
          <span>On the site</span>
          <span>In the repo</span>
        </div>
        {items.map((i, k) => (
          <div className="cl-row" key={k}>
            <span className={`pill st-${i.status}`}>{STATUS[i.status]}</span>
            <div>
              <b>{i.subject}</b>
              <p>{i.note}</p>
            </div>
            {i.site ? <Side {...i.site} /> : <span className="none">—</span>}
            {i.repo ? <Side {...i.repo} /> : <span className="none">—</span>}
          </div>
        ))}
      </div>
      {r.warnings.length ? (
        <ul className="fine warnings">
          {r.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
      <p className="fine">
        Site values come from brandkit&rsquo;s own extraction of the live pages, so an extraction mistake shows up here as a conflict. That is one reason the
        report flags rather than decides.
      </p>
      <footer className="foot">
        {hasKit ? <Link href={`/brand/${r.domain}/`}>{r.domain} brand kit</Link> : <span />}
        <Link href="/conflicts/">All brands →</Link>
      </footer>
    </div>
  );
}
