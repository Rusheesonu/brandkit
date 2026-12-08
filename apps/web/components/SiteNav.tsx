import Link from "next/link";
import { Mark, REPO } from "@/lib/ui";

export function SiteNav({ colors }: { colors?: string[] }) {
  return (
    <nav className="nav">
      <Link href="/" className="mark">
        <Mark colors={colors} /> brandkit
      </Link>
      <div className="nav-links">
        <Link href="/bench/">Benchmark</Link>
        <Link href="/conflicts/">Conflicts</Link>
        <Link href="/#agents">MCP</Link>
        <a href={REPO}>GitHub</a>
      </div>
    </nav>
  );
}
