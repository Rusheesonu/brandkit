import { NextResponse } from "next/server";

/**
 * Font proxy. Brand fonts are often served without CORS headers, so browsers refuse
 * to load them on another origin. This fetches the file as the brand's own site would
 * and serves it back. Only https font files, only GET, size-capped, no private hosts.
 */
export const runtime = "nodejs";

const PRIVATE = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[?::1\]?|.*\.local$|.*\.internal$)/i;

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const raw = searchParams.get("url") ?? "";
  const referer = searchParams.get("site") ?? undefined;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return new NextResponse("bad url", { status: 400 });
  }
  if (u.protocol !== "https:" || PRIVATE.test(u.hostname) || !/\.(woff2?|ttf|otf)$/i.test(u.pathname)) {
    return new NextResponse("not a font", { status: 400 });
  }
  const res = await fetch(u, { headers: referer ? { referer, origin: new URL(referer).origin } : {}, signal: AbortSignal.timeout(8_000), redirect: "error" }).catch(() => null);
  if (!res?.ok) return new NextResponse("upstream failed", { status: 502 });
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > 4_000_000) return new NextResponse("too large", { status: 413 });
  const buf = await res.arrayBuffer();
  if (buf.byteLength > 4_000_000) return new NextResponse("too large", { status: 413 });
  const ext = u.pathname.split(".").pop()!.toLowerCase();
  const type = ext === "woff2" ? "font/woff2" : ext === "woff" ? "font/woff" : ext === "otf" ? "font/otf" : "font/ttf";
  return new NextResponse(buf, { headers: { "content-type": type, "cache-control": "public, max-age=604800, immutable" } });
}
