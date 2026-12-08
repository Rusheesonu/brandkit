import "server-only";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { BrandKit } from "@rushi98/brandkit/browser";

const DIR = path.join(process.cwd(), "data", "kits");

/** Pre-extracted kits that ship with the app, so the demo works with no keys. */
export async function galleryKits(): Promise<BrandKit[]> {
  const files = (await readdir(DIR).catch(() => [])).filter((f) => f.endsWith(".json"));
  const kits = await Promise.all(files.map(async (f) => JSON.parse(await readFile(path.join(DIR, f), "utf8")) as BrandKit));
  const order = ["stripe.com", "linear.app", "airbnb.com", "vercel.com", "duolingo.com", "dropbox.com", "supabase.com", "theverge.com", "coinbase.com", "firecrawl.dev", "slack.com", "discord.com"];
  return kits.sort((a, b) => rank(order, a.domain) - rank(order, b.domain));
}

function rank(order: string[], d: string) {
  const i = order.indexOf(d);
  return i < 0 ? 99 : i;
}

export async function findKit(domain: string): Promise<BrandKit | null> {
  const clean = domain.toLowerCase().replace(/^www\./, "").replace(/[^a-z0-9.-]/g, "");
  const local = await readFile(path.join(DIR, `${clean}.json`), "utf8").catch(() => null);
  if (local) return JSON.parse(local) as BrandKit;
  // Kits extracted on this server (local dev, or a warm serverless instance).
  try {
    const { getCachedBrand } = await import("@rushi98/brandkit");
    return await getCachedBrand(clean);
  } catch {
    return null;
  }
}
