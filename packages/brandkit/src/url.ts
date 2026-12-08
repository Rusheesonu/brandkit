/** Accept "stripe.com", "www.stripe.com", "https://stripe.com/about" and friends. */
export function normalizeUrl(input: string): string {
  let s = input.trim();
  if (!s) throw new Error("Empty URL");
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  const u = new URL(s);
  if (!u.hostname.includes(".")) throw new Error(`Not a public hostname: ${u.hostname}`);
  u.hash = "";
  return u.href;
}

/** Registrable-ish domain used as the cache key: www. stripped, lowercased. */
export function domainOf(input: string): string {
  const u = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`);
  return u.hostname.toLowerCase().replace(/^www\./, "");
}
