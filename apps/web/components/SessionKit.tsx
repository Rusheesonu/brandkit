"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { BrandKit } from "@rushi98/brandkit/browser";
import { BrandView } from "./BrandView";

export function SessionKit({ domain }: { domain: string }) {
  const [kit, setKit] = useState<BrandKit | null | undefined>(undefined);
  useEffect(() => {
    const raw = sessionStorage.getItem(`brandkit:${domain}`);
    setKit(raw ? (JSON.parse(raw) as BrandKit) : null);
  }, [domain]);
  if (kit === undefined) return null;
  if (kit) return <BrandView kit={kit} />;
  return (
    <div className="wrap" style={{ padding: "120px 28px" }}>
      <h1 style={{ fontSize: 40, letterSpacing: "-0.03em", margin: 0 }}>No kit for {domain} yet</h1>
      <p style={{ color: "var(--ink-2)", fontSize: 17 }}>Extract it from the home page, or run it locally:</p>
      <pre className="code" style={{ maxWidth: 420 }}>npx @rushi98/brandkit {domain}</pre>
      <p>
        <Link href="/">← Back to brandkit</Link>
      </p>
    </div>
  );
}
