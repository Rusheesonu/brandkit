import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

const hits = new Map<string, number[]>();
const LIMIT = 6; // extractions per IP per 10 minutes

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > LIMIT;
}

export async function POST(req: Request) {
  const { url } = (await req.json().catch(() => ({}))) as { url?: string };
  if (!url || typeof url !== "string" || url.length > 300) return NextResponse.json({ error: "Send { url }" }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many extractions. Try again in a few minutes." }, { status: 429 });

  const brandkit = await import("@rushi98/brandkit");
  let fetcher: import("@rushi98/brandkit").Fetcher;
  if (process.env.FIRECRAWL_API_KEY) fetcher = new brandkit.FirecrawlFetcher();
  else if (!process.env.VERCEL) fetcher = new brandkit.PlaywrightFetcher();
  else {
    return NextResponse.json(
      { error: "Live extraction on this deployment needs FIRECRAWL_API_KEY. Browse the gallery, or run brandkit locally: npx @rushi98/brandkit <url>" },
      { status: 501 },
    );
  }

  try {
    const kit = await brandkit.extractBrand(url, {
      fetcher,
      maxUsd: Number(process.env.BRANDKIT_MAX_USD ?? 0.25),
      timeoutMs: 55_000,
      maxPages: 3,
      cache: process.env.VERCEL ? new brandkit.FileCache("/tmp/brandkit") : undefined,
    });
    return NextResponse.json(kit);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 502 });
  } finally {
    await fetcher.close?.();
  }
}
