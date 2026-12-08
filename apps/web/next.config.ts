import type { NextConfig } from "next";

const config: NextConfig = {
  // brandkit drives a browser on the server; keep it (and Playwright) out of the bundle.
  serverExternalPackages: ["brandkit", "playwright", "playwright-core", "@mendable/firecrawl-js"],
  outputFileTracingIncludes: { "/**": ["./data/**"] },
  agentRules: false,
  experimental: { agentUpgrade: false },
  images: { unoptimized: true },
};

export default config;
