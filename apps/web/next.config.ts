import type { NextConfig } from "next";

/**
 * PAGES=1 builds the static site for GitHub Pages: no server, so the API routes (the only
 * .ts route files) are left out via pageExtensions, and everything lives under /brandkit.
 */
const pages = process.env.PAGES === "1";
const basePath = pages ? (process.env.BASE_PATH ?? "/brandkit") : "";

const config: NextConfig = {
  ...(pages ? { output: "export" as const, basePath, trailingSlash: true, pageExtensions: ["tsx"] } : {}),
  env: { NEXT_PUBLIC_STATIC: pages ? "1" : "", NEXT_PUBLIC_BASE_PATH: basePath },
  // brandkit drives a browser on the server; keep it (and Playwright) out of the bundle.
  serverExternalPackages: ["@rushi98/brandkit", "playwright", "playwright-core", "@mendable/firecrawl-js"],
  outputFileTracingIncludes: { "/**": ["./data/**"] },
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
};

export default config;
