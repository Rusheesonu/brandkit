/**
 * Public design-token sources per brand, verified on 2026-12-08 (see token-sources.json for
 * how close each is to the live site). Shopify is left out: its token repo is archived and
 * belongs to the admin UI, not shopify.com. Mozilla's YAML tokens are covered by the SCSS.
 */
export const CONFLICT_SOURCES: Record<string, { specs: string[]; closeness: string }> = {
  "supabase.com": {
    specs: ["supabase/supabase@master:apps/www/styles/globals.css,packages/ui/build/css/source/global.css,packages/config/css/theme.css"],
    closeness: "Same repo as the website",
  },
  "posthog.com": { specs: ["PostHog/posthog.com@master:tailwind.config.js,src/styles/global.css"], closeness: "Same repo as the website" },
  "github.com": {
    specs: ["primer/primitives@main:src/tokens/base/color/light/light.json5,src/tokens/functional/color/fgColor.json5,src/tokens/functional/typography/font-stack.json5"],
    closeness: "Primer, the design system github.com is built with",
  },
  "tailwindcss.com": {
    specs: ["tailwindlabs/tailwindcss.com@main:src/app/globals.css", "tailwindlabs/tailwindcss@main:packages/tailwindcss/theme.css"],
    closeness: "Same repo as the website, plus the framework's default theme",
  },
  "mozilla.org": { specs: ["mozilla/protocol@main:assets/sass/protocol/includes/themes/_mozilla.scss", "mozilla/protocol-tokens@main:tokens/_aliases.yml"], closeness: "Protocol, the design system mozilla.org is built with" },
  "firecrawl.dev": { specs: ["firecrawl/open-lovable@main:styles/colors.json"], closeness: "An official Firecrawl app sharing its palette; the site's own source is private" },
  "raycast.com": { specs: ["raycast/ray-so@main:app/globals.css,tailwind.config.ts"], closeness: "ray.so, a sibling site built by Raycast" },
  "bbc.com": {
    specs: ["bbc/simorgh@latest:src/app/components/ThemeProvider/palette.ts,src/app/components/ThemeProvider/fontFamilies.ts"],
    closeness: "BBC's World Service site code, not the bbc.com homepage",
  },
};
