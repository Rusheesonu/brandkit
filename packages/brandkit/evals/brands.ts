/** The gold-set brands, chosen to cover different kinds of sites. */
export const BRANDS: { domain: string; type: string }[] = [
  { domain: "stripe.com", type: "fintech / B2B SaaS" },
  { domain: "linear.app", type: "dev tool, dark theme" },
  { domain: "vercel.com", type: "dev tool, monochrome" },
  { domain: "notion.com", type: "productivity SaaS" },
  { domain: "airbnb.com", type: "consumer marketplace, JS-heavy app" },
  { domain: "spotify.com", type: "consumer media" },
  { domain: "github.com", type: "dev platform" },
  { domain: "figma.com", type: "design tool" },
  { domain: "slack.com", type: "enterprise SaaS" },
  { domain: "shopify.com", type: "commerce platform" },
  { domain: "supabase.com", type: "dev tool, dark theme" },
  { domain: "tailwindcss.com", type: "open-source docs site" },
  { domain: "duolingo.com", type: "consumer edtech, playful" },
  { domain: "mailchimp.com", type: "marketing SaaS, illustrated" },
  { domain: "dropbox.com", type: "consumer + business SaaS" },
  { domain: "theverge.com", type: "news publisher" },
  { domain: "allbirds.com", type: "DTC e-commerce" },
  { domain: "firecrawl.dev", type: "dev tool, startup" },
  { domain: "coinbase.com", type: "fintech, consumer" },
  { domain: "discord.com", type: "consumer social" },
];

/**
 * Held-out brands: never used for tuning. Their score is the honest estimate of how
 * brandkit does on a site it hasn't seen. Don't change extractor code to fix these.
 */
export const HOLDOUT: { domain: string; type: string }[] = [
  { domain: "apple.com", type: "consumer hardware, image-led" },
  { domain: "asana.com", type: "work management SaaS" },
  { domain: "canva.com", type: "design tool, consumer" },
  { domain: "zapier.com", type: "automation SaaS" },
  { domain: "posthog.com", type: "dev tool, playful" },
  { domain: "ramp.com", type: "fintech, B2B" },
  { domain: "raycast.com", type: "dev tool, dark theme" },
  { domain: "mozilla.org", type: "non-profit" },
  { domain: "bbc.com", type: "news publisher" },
];

/**
 * Extra brands for the brand bench only: Rainbrand's own site and three of its customers.
 * Lesser-known brands are where brand context should matter most. Labelled independently
 * in gold.bench.json; never used for tuning the extractor.
 */
export const BENCH_EXTRA: { domain: string; type: string }[] = [
  { domain: "rainbrand.com", type: "brand infrastructure startup" },
  { domain: "letter.dev", type: "AI growth agent startup" },
  { domain: "useautumn.com", type: "billing infrastructure startup" },
  { domain: "gtmcofounder.com", type: "open-source GTM agent skills" },
];
