# brandkit

**Any website in. A brand kit your agents can use.**

brandkit renders a brand's site in a real browser and turns it into structured JSON: colors with roles and WCAG contrast, fonts with weights, scale and where they're served from, the logo as clean SVG with light and dark variants, and a tone of voice grounded in quotes from the site's own copy. Every value carries the evidence it came from and a confidence score. You can use it as a CLI, a library, an MCP server, or a web app.

Two things it does that a snapshot can't:

- **[BrandBench](#brandbench-does-brand-context-make-agents-on-brand)** measures whether brand context actually makes an agent's work on-brand: the same model and brief, with no context, a design.md, or brandkit over MCP, rendered and scored against independent labels. **brandkit pages got 95% of colors and fonts right, vs 63% with a design.md and 46% with nothing.**
- **[Conflict reports](#conflicts-when-the-site-and-the-repo-disagree)** line up what a site renders with the design tokens its public repos declare, and cite both sides.

**Site:** [rusheesonu.github.io/brandkit](https://rusheesonu.github.io/brandkit/)

![The brandkit gallery](docs/home.png)

| Stripe, as a brand kit | Linear, themed from its own kit |
|---|---|
| ![Stripe brand page](docs/brand-page.png) | ![Linear brand page](docs/brand-page-dark.png) |

## Quickstart (60 seconds)

```bash
npx @rushi98/brandkit stripe.com
```

```
  Stripe https://stripe.com/

   primary     #533afd
   secondary   #81b81a
   accent      #b51145
   background  #ffffff
   surface     #f8fafd
   text        #061b31
   muted       #425466

  heading          sohne-var 300/400/425/500/700 · self-hosted
  body             sohne-var 300/400/425/500 · self-hosted
  mono             SourceCodePro 300/400/500 · self-hosted
  logo             wordmark, svg (inline)
  voice            10.8 words/sentence, grade 9.3, second person

  4 pages · 6.7s · 0 model calls · $0.0000

  Wrote brand.json and brand-card.png in 9.0s
```

(In a terminal, each color prints with a truecolor swatch.)

The first run downloads Chromium through Playwright (`npx playwright install chromium`). Without an API key you still get colors, fonts, logo and measured voice and visual statistics, because all of that is deterministic. Add a key and two small model calls fill in voice traits, do and don't rules, an on-brand rewrite, and a vision read of the imagery:

```bash
ANTHROPIC_API_KEY=sk-ant-... npx @rushi98/brandkit stripe.com
```

`brand-card.png` is a shareable one-page summary:

![Stripe brand card](docs/card-stripe.png)

Other commands:

```bash
npx @rushi98/brandkit prompt stripe.com --for writing   # a compact block for any agent's context
npx @rushi98/brandkit check stripe.com -t "Leverage our synergies!" -c "#ff00aa"
npx @rushi98/brandkit schema > brandkit-1.0.json        # the published JSON Schema
npx @rushi98/brandkit mcp [--http --port 3333]          # MCP server, stdio or Streamable HTTP
```

## Use it from Claude, Cursor or any MCP client

**Claude Desktop:** add this to `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS (`%APPDATA%\Claude\claude_desktop_config.json` on Windows), then restart Claude Desktop.

```json
{
  "mcpServers": {
    "brandkit": {
      "command": "npx",
      "args": ["-y", "@rushi98/brandkit", "mcp"],
      "env": { "ANTHROPIC_API_KEY": "sk-ant-..." }
    }
  }
}
```

**Cursor:** add this to `.cursor/mcp.json` in your project, or `~/.cursor/mcp.json` for every project.

```json
{
  "mcpServers": {
    "brandkit": { "command": "npx", "args": ["-y", "@rushi98/brandkit", "mcp"] }
  }
}
```

> The package is `@rushi98/brandkit`; the command it installs is `brandkit`. The unscoped npm names `brandkit` and `brandkit-mcp` aren't this project.

To run it from a clone, use `"command": "node"` with `"args": ["/path/to/brandkit/packages/brandkit/dist/mcp/bin.js"]`. The repo includes a test that drives these exact commands through the MCP SDK's stdio client.

| Tool | What it does |
|---|---|
| `extract_brand { url }` | The full kit. Sends progress notifications while it works. Takes 10-40s the first time; cached after that. |
| `get_brand { domain }` | A cached kit, with no fetching. |
| `brand_prompt { domain, for }` | A few hundred tokens of colors, type and voice rules, written for a model to follow. |
| `check_on_brand { domain, text?, colors? }` | A 0-100 score with specific fixes, for example *"leverage" sounds off-brand* or *#ff00aa is not in the palette; use the primary #5e6ad2*. |
| `compare_sources { domain, repos }` | The site against the design tokens in public GitHub repos: each color role and font as agrees, drift, site-only or repo-only, with both citations. |

Every cached kit is also exposed as a `brand://{domain}` resource, and the `on_brand` prompt wraps a task in the brand's rules.

## Conflicts: when the site and the repo disagree

A brand lives in more than one place, and the places drift. `brandkit conflicts` reads a brand's token files from GitHub and lines them up with what the live site renders:

```
$ npx @rushi98/brandkit conflicts supabase.com -r "supabase/supabase@master:apps/www/styles/globals.css,packages/ui/build/css/source/global.css"

  supabase.com vs supabase/supabase @ f88693deb5b1

  = primary       The site's primary is declared as variables-colors-brand-primary.
  = background    The site's background is declared as colors-gray-light-100.
  ~ text          Close but not equal: the site renders #030303, the nearest token is colors-slate-light-alpha-1200 #00080c.
      site  #030303  div.section-container > … > h1.text-foreground.text-4xl (color of h1)
      repo  #00080c  https://github.com/supabase/supabase/blob/f88693de…/packages/ui/build/css/source/global.css#L99
  = heading font  Manrope is declared as font-heading.
  = body font     Inter is declared as font-sans.
  = mono font     Source Code Pro is declared as font-mono.

  5 agree · 1 drift · 0 only on the site · 0 only in the repo
```

- **Formats:** CSS custom properties, SCSS and Less, YAML aliases, W3C and Style Dictionary JSON (and JSON5), Tailwind configs and JS/TS theme objects or exported constants.
- **References resolve across every file and repo you pass.** mozilla/protocol's SCSS reads its font stacks from protocol-tokens' YAML; `var(--font-manrope)` set by next/font at runtime is read as the family Manrope.
- **Colors convert without a browser**, including `oklch()` (matches Chromium within ΔE 0.002) and the bare `222 47% 11%` channel lists design systems keep in variables. Translucent tokens are overlays and are skipped.
- **Citations are permalinks pinned to a commit**, resolved with `git ls-remote` (no API token, no rate limit).
- **It flags; it doesn't decide.** Site values come from brandkit's own extraction, so an extraction miss shows up as a conflict too.

Reports for 8 brands are on the [site](https://rusheesonu.github.io/brandkit/conflicts/), from the sources in [`evals/conflict-sources.ts`](packages/brandkit/evals/conflict-sources.ts) (`npm run conflicts -w packages/brandkit`).

## How it works

```mermaid
flowchart LR
  URL[url] --> F{Fetcher}
  F -->|default| PW[Playwright<br/>home + 2-4 key pages]
  F -->|optional| FC[Firecrawl]
  PW --> S[(Site snapshot<br/>computed styles, CSS vars,<br/>@font-face, logo candidates,<br/>copy, screenshot)]
  FC --> S
  S --> C[Colors<br/>vote + OKLab cluster<br/>→ roles + WCAG]
  S --> T[Typography<br/>stacks → families,<br/>weights, scale, source]
  S --> L[Logo<br/>score candidates,<br/>sanitize SVG, variants]
  S --> V[Voice<br/>measure in code,<br/>then 1 model call]
  S --> VI[Visual<br/>measure in code,<br/>then 1 vision call]
  V & VI -.-> R[ModelRunner<br/>cache · budget · deadline]
  C & T & L & V & VI --> K[BrandKit JSON<br/>zod-validated, schema 1.0]
  K --> CLI[CLI + card]
  K --> MCP[MCP server]
  K --> WEB[Web app]
```

1. **Fetch.** Chromium loads the homepage, then picks up to three key pages (about, pricing, product) from the navigation. A collector script runs inside each page and records computed styles for buttons, links, headings, body text, cards, sections and the header. It also collects root CSS custom properties, `@font-face` rules (cross-origin stylesheets are fetched from Node, since the page can't read them), every plausible logo element, the page copy, and a screenshot. Every color is normalised to sRGB hex through a canvas, so `oklch()` and `color(display-p3 …)` come out right.
2. **Extract, deterministically.** Colors are *voted on*: each use is a signal with a weight (a button fill counts for more than a border; a single-ink logo counts for a lot). Signals get diminishing returns, so forty footer links can't outvote a logo. Votes are clustered in OKLab, and roles come from where each cluster is used. Fonts are resolved from their stacks to real families and matched to their source (Google Fonts, Adobe Fonts, self-hosted, system). Logo candidates are scored on position, link-to-home, naming and shape, then sanitised.
3. **Judge, sparingly.** Only two things need a model: describing a voice, and reading imagery. Both get pre-measured facts (sentence length, reading grade, person, headline case, vocabulary) and return structured output validated by zod. Every quote the model cites is checked against the site's copy, and quotes that can't be found are dropped.
4. **Validate.** The result is parsed against the versioned zod schema before anything sees it. The same schema is published as [JSON Schema](packages/brandkit/schema/brandkit-1.0.json).

## Evals

`npm run eval` scores six fields against hand-made gold labels, offline, from recorded snapshots. That keeps it deterministic and free, so it runs on every pull request. CI fails if any field drops below **main's** baseline. The baseline comes from main, so a PR can't pass by editing its own.

The gold labels were made independently of the extractor, from computed styles measured on the live sites and from screenshots, and sometimes accept more than one answer (for example, a monochrome brand's ink and its CTA color). The **held-out set** was labelled the same way and is never used to choose a change: it is scored after each change, and no change that lowers it ships. Its score is the closest estimate for a site brandkit hasn't seen.

| Field | Dev set (20 brands) | Held-out (9 brands) |
|---|:-:|:-:|
| Primary color | 90% | 89% |
| Background | 100% | 100% |
| Text color | 95% | 89% |
| Heading font | 100% | 89% |
| Body font | 95% | 100% |
| Logo | 80% | 67% |
| **Overall** | **93%** | **89%** |

<details>
<summary>Per-brand results</summary>

**Dev set**

| Brand | Primary | Background | Text | Heading font | Body font | Logo |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| stripe.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| linear.app | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| vercel.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| notion.com | ✓ | ✓ | ✗ | ✓ | ✓ | ✓ |
| airbnb.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| spotify.com | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| github.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| figma.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| slack.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| shopify.com | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| supabase.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| tailwindcss.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| duolingo.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| mailchimp.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| dropbox.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| theverge.com | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ |
| allbirds.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| firecrawl.dev | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| coinbase.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| discord.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |

**Held-out set**

| Brand | Primary | Background | Text | Heading font | Body font | Logo |
|---|:-:|:-:|:-:|:-:|:-:|:-:|
| apple.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| asana.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| canva.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| zapier.com | ✓ | ✓ | ✓ | ✗ | ✓ | ✓ |
| posthog.com | ✓ | ✓ | ✗ | ✓ | ✓ | ✗ |
| ramp.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| raycast.com | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ |
| mozilla.org | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| bbc.com | ✗ | ✓ | ✓ | ✓ | ✓ | ✗ |

</details>

**What the numbers say.** Primary color was the hard field (65% dev, 44% held out). Three general bugs explained most of it, not per-site quirks. No filled button ever counted as one, because the collector measured each button's background starting from the button itself. Dozens of muted footer links outvoted the real call to action (Duolingo). And a color the site barely used beat the fill on nearly every main button (Notion's black, Letter's ink). Body fonts had the same shape of bug: a stack that leads with the OS font was read as the locale face further down (Notion came out as Noto Sans Arabic), and code samples voted for the body font (Tailwind). Fixing those lifted primary to 90% dev and 89% held out. What's left is genuinely ambiguous: Shopify's site is purple and black while its logo is green, and Spotify's homepage snapshot is the dark app shell.

```bash
npm run eval                 # dev set, from snapshots
npm run eval -- --holdout    # held-out set
npm run eval -- --live -v    # re-fetch the live sites and list every miss
npm run eval:record          # refresh the snapshots
```

## BrandBench: does brand context make agents on-brand?

The question every brand tool for agents has to answer. For each of 24 brands (the 20 dev-set brands, plus Rainbrand and three of its customers), the same model gets the same brief, *design the hero announcing an AI assistant for this brand*, under three conditions:

| Condition | What the agent gets |
|---|---|
| No brand context | The brief. |
| design.md | The brief plus a design.md written **by the same model** from what any agent could see: a homepage screenshot and the page's text. A fair best effort, not a strawman. |
| brandkit over MCP | The brief plus `get_brand` and `brand_prompt` over a real MCP client connection. The agent decides what to call. |

Each page is rendered in Chromium with the network closed except Google Fonts, then scored three ways:

1. **What it renders**, measured by code: the main call-to-action fills, the background, the heading color, and the declared fonts, against gold labels taken from the live sites independently of brandkit. Same ΔE tolerance as the extraction eval; font families matched strictly ("Mona Sans Mono" is not "Mona Sans").
2. **Does it look like the brand?** A vision judge compares it with the real homepage, blind to the condition.
3. **Does it sound like the brand?** A pairwise judge picks which of two pages sounds more like real lines from the site, **in both orders**. If it flips with the order, the pair counts as a tie, and the consistency rate is reported.

Brands are split by whether the model already knew the color or typeface when asked cold, since context should matter most for brands it doesn't know. Intervals are 95% bootstrap over brands.

```bash
npm run bench -w packages/brandkit                  # live: 24 brands × 3 conditions × 3 runs, about $23 on Opus 5.5
npm run bench -w packages/brandkit -- --dry         # the whole pipeline with scripted models, free (the tests use this)
npm run bench -w packages/brandkit -- --score-only  # re-render and re-score saved pages, no model calls
```

Every page, verdict and cost is written to disk as it's produced, so a run that hits `--max-usd` resumes where it stopped.

### Results

24 brands × 3 conditions × 3 runs = 216 pages. Generator and judges: Claude Opus 5.5. Every page is on the [results page](https://rusheesonu.github.io/brandkit/bench/), beside the real homepage.

| | No brand context | design.md | brandkit over MCP |
|---|:-:|:-:|:-:|
| **On-brand fields** (rendered colors and fonts match gold) | 46% <sub>35–56%</sub> | 63% <sub>53–73%</sub> | **95%** <sub>91–98%</sub> |
| &nbsp;&nbsp;Primary color | 49% | 71% | **89%** |
| &nbsp;&nbsp;Background | 54% | 88% | **96%** |
| &nbsp;&nbsp;Text color | 56% | 75% | **96%** |
| &nbsp;&nbsp;Heading font | 29% | 33% | **100%** |
| &nbsp;&nbsp;Body font | 42% | 49% | **94%** |
| **On-brand fields, brands the model didn't know** (4) | 27% | 43% | **95%** |
| **Looks like the brand** (blind visual judge, 1–10) | 6.4 | **8.1** | 7.7 |
| **Sounds like the brand** (pairwise win rate) | 20% | 64% | **65%** |

**What it says.**

- **Structured context wins where a brand is exact.** Hex values and font families are the facts a screenshot-derived design.md gets wrong. Its heading font is right a third of the time, because it can only guess the typeface from pixels.
- **The gap is widest where it matters.** On the four brands the model didn't know (Rainbrand, Letter, Autumn, The GTM Co-Founder), design.md got 43% and brandkit got 95%. On rainbrand.com itself, design.md scored 0% and brandkit 100%.
- **design.md still wins on looks, narrowly: 8.1 vs 7.7.** It's written from the screenshot and carries layout and imagery. brandkit's visual pass describes layout too, but the agent gets values, not a picture.
- **Voice is a tie** (65% vs 64%).
- **The voice judge was consistent** in 82% of order swaps.

**How it got here.** The first run scored brandkit 78%. Most misses came from the measurement, not the agent:
- It read a nav button as the call to action.
- It read transparent gradient text as black.
- It read `rgb(…, 0)` as transparent.

The rest came from wrong kits and from the agent ignoring correct ones:
- The kit bugs are the ones in [Evals](#evals).
- When the agent ignored a correct kit, it was usually by building a dark hero for a light brand. That was fixed by telling it how to apply the values, not just what they are ([`applyRules`](packages/brandkit/src/prompt.ts)).
- The bench had also been building kits without a screenshot, so brandkit's visual pass never ran while design.md was written from one. Both now see the same image.

Every fix was checked on 2–3 brands before the full run.

**Caveat.** 20 of these 24 brands are the extraction dev set I tuned on, so the kits here are better than average. For a site brandkit hasn't seen, the extraction eval's held-out score (89%) is the honest estimate. The full run cost about $23 (estimated: it was resumed once to finish faster, and only the second half's $13.99 was logged).

## Cost

The deterministic passes cost nothing. With a model, each extraction makes **two calls**, and the budget is checked *before* each one with a worst-case estimate.

| | Claude Opus 5.5 (default) | Claude Sonnet 5.5 | Claude Haiku 5.5 |
|---|:-:|:-:|:-:|
| Voice (about 3.3k input tokens) | ~$0.04 | ~$0.02 | <$0.01 |
| Visual (1 screenshot) | ~$0.02 | ~$0.01 | <$0.01 |
| **Per brand, typical** | **~$0.06** | **~$0.03** | **<$0.01** |
| Re-run on an unchanged site | $0 | $0 | $0 |

The input sizes are measured across the 20 recorded brands (median 3,345 tokens for voice). The per-call output size is an estimate. Responses are cached by a hash of exactly what the model would see, so an unchanged site never pays twice. `--max-usd` (or `BRANDKIT_MAX_USD`, default $0.50) is a hard cap. A pass that would exceed it is skipped and recorded under `meta.skipped`, and the rest of the kit is still returned. Change the model with `BRANDKIT_MODEL`.

## Design decisions

- **Deterministic first.** Anything code can measure, code measures: colors, fonts, the logo, sentence length, reading grade. The model only gets the parts that need judgment, and it receives the measurements as facts. That makes the core reproducible, testable and free, and keeps model calls small.
- **Evidence on every field.** A brand kit is only useful if you can trust it. Every color records the elements and variables that voted for it. Every font records its stack and source, and every quote links to the page it came from. The web app shows all of it.
- **Rendered pages, not HTML.** Brand colors live in computed styles, CSS variables and cross-origin stylesheets, not in markup. A real browser is slower than a fetch but gets the answer right.
- **Partial over nothing.** A global deadline, per-pass budgets and per-page timeouts all degrade gracefully. You get a valid kit with `meta.partial` and `meta.skipped` explaining what's missing.
- **Pluggable fetchers.** `Fetcher` is one method. Playwright is the default; Firecrawl is included for serverless hosts that can't run a browser; `SnapshotFetcher` replays recorded sites for tests and evals.
- **A versioned schema.** `schemaVersion: "1.0"`, validated by zod, published as JSON Schema, so other tools can depend on the shape.

## Honest limits

- **Bot-blocked sites.** Some sites refuse headless browsers (nytimes.com returns 403). The Firecrawl adapter is the workaround, but it is **untested against a live Firecrawl account**.
- **Primary color and logo** are the weakest fields (see Evals). Primary goes wrong when the brand color and the site's own UI disagree: Shopify's logo is green, but its homepage is purple and black.
- **Image-only logos** come back as a URL, not an SVG, and the light/dark guess for them relies on file names and the surrounding background.
- **Regional redirects.** Sites redirect by IP (stripe.com/in, airbnb.co.in), so the kit reflects the region you run it from.
- **App shells.** If the homepage is a web app rather than a marketing site (spotify.com opens the web player), you get the app's palette.
- **Font files** often can't be embedded elsewhere because of CORS or licensing. The web app proxies them for previews only; using them in your product is up to the font's license.
- **Single-page sites with no about or pricing pages** give the voice pass less to read, and the confidence scores reflect that.
- **BrandBench is one brief per brand** (a hero section), so it measures first impressions, not a whole site. Fonts are scored as declared, because most brand fonts are licensed and can't be loaded into a test page. The judges are Claude too; the order-swap check measures their consistency, not their taste.
- **Conflict reports need you to name the token files.** There's no repo discovery yet, and the closest-token rule can pair a site color with a token that was never meant for it.

## The web app

`apps/web` is a Next.js app with a gallery of the 20 dev-set brands, and a page per brand that re-themes itself from the kit. It shows colors with their evidence and contrast, type specimens rendered in the brand's own font files, logo variants, voice, and a mock section built only from the tokens. It also has JSON, agent prompt and MCP setup tabs.

```bash
npm install && npm run build && npm run dev:web    # http://localhost:3000
```

It also builds as a static site for GitHub Pages (`PAGES=1 npx next build`, deployed by [`.github/workflows/pages.yml`](.github/workflows/pages.yml)) with the gallery, the benchmark and the conflict reports. Pages can't run a browser, so the static extract form points to the CLI.

It deploys to Vercel as is. Serverless functions can't run Chromium, so live extraction there needs `FIRECRAWL_API_KEY`; without it the gallery still works. Extraction is rate-limited per IP and capped at `BRANDKIT_MAX_USD` (default $0.25 there).

## Library

```ts
import { extractBrand, brandPrompt, checkOnBrand } from "@rushi98/brandkit";

const kit = await extractBrand("linear.app", { maxUsd: 0.1, timeoutMs: 45_000 });
kit.colors.roles.primary;        // "#5e6ad2"
kit.typography.fonts[0].family;  // "Inter Variable"
brandPrompt(kit, { for: "design" });
```

`brandkit/browser` exports the schema, prompt builder and color math without Node dependencies.

## Development

```bash
npm install
npx playwright install chromium
npm run build && npm test && npm run lint && npm run typecheck
npm run eval -- --check
npm run bench -w packages/brandkit -- --dry
```

The repo is laid out as `packages/brandkit` (core, CLI, MCP server, evals) and `apps/web` (Next.js). Configuration is in [.env.example](.env.example).

## License

MIT
