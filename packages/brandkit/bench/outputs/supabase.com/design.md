# Supabase Design System

## Brand Essence
Supabase is the open-source Postgres development platform. The visual language is calm, technical, and developer-first. It uses near-white surfaces, crisp hairline borders, a single confident green, and line illustrations that look like product diagrams.

## Color Palette

| Role | Hex | Usage |
|---|---|---|
| Brand Green | `#3ECF8E` | Logo mark, highlights, terminal command accents |
| Action Green | `#16794A` (approx `#1F7A4C`) | Primary button fills |
| Headline Green | `#1F9D5C` | Second line of hero headline ("Scale to millions") |
| Ink | `#171717` | Headlines, nav links, emphasized body text |
| Muted Text | `#707070` | Secondary body copy, descriptions |
| Border | `#E6E6E6` | Card outlines, nav divider, secondary buttons |
| Surface | `#FCFCFC` | Page background |
| Card | `#FFFFFF` | Feature cards |
| Line Art | `#D4D4D4` | Illustrations, grids, globe wireframes |

Green is reserved for primary actions and brand emphasis. Never flood large areas with it.

## Typography
- **Primary:** Circular / custom geometric sans. Inter is an acceptable fallback.
- **Mono:** Source Code Pro or similar, for code, emails, and CLI snippets (`$ supabase functions deploy`).
- **Hero H1:** 48–56px, regular weight (400), tight leading (~1.0), letter-spacing -0.02em. The line is split in two, with the second line in green.
- **Lead paragraph:** 16–18px, 400, muted gray, 1.5 line-height.
- **Card H2:** 18px, 400–500, ink.
- **Body:** 14px, 400. Key phrases are set in ink while the rest stays muted gray, so the eye can skim.
- **Nav / buttons:** 14px, 400–500.

Headlines are light and calm. Avoid heavy bold display type.

## Logo
- A green lightning-bolt mark followed by a lowercase "supabase" wordmark in ink, semibold.
- Place it top-left in the nav. Keep clear space at least equal to the mark's height.
- On light backgrounds use an ink wordmark. On dark backgrounds use a white wordmark.
- The bolt is always brand green. Do not recolor, outline, or rotate the logo.

## Layout & Spacing
- Centered container about 1100px wide with generous side margins.
- 8px spacing scale. Leave roughly 160px of vertical breathing room above the hero.
- The hero uses a two-column split: headline and CTAs on the left, lead text on the right.
- Feature content sits in a bento grid of white cards:
  - 1px border, about 12–16px radius, no shadow.
  - Card content: icon and title, then description, then illustration.
- The nav is sticky, with a hairline bottom border. A slim announcement bar runs above it.
- Buttons are small with about 6px radius.
  - Primary: solid green with white text.
  - Secondary: white with a 1px border.

## Imagery & Iconography
- **Icons:** 16–20px outline icons with a 1.5px stroke, in ink.
- **Illustrations:** monochrome gray line art.
  - Examples: a wireframe Postgres elephant, a globe grid with node dots, faux UI fragments such as email input fields.
  - Optionally add a subtle fade or blur at the edges.
- **Campaign moments** (e.g., Launch Week) may use playful pixel-art stickers. Keep these confined to the announcement area.
- Do not use stock photography. Show the product and code instead.

## Tone of Voice
Confident, concise, and builder-to-builder. Lead with outcomes, then name concrete technology.

Write with these habits:
- Short declarative pairs.
- Real product nouns, such as Postgres, Row Level Security, and Edge Functions.
- No hype adjectives.

Example phrases:
- "Build in a weekend. Scale to millions."
- "Every project is a full Postgres database."
- "Easily write custom code without deploying or scaling servers."
- "Use one or all. Best of breed products. Integrated as a platform."
- "Instant ready-to-use REST APIs."

CTA labels:
- Primary: "Start your project"
- Secondary: "Request a demo" or "Read docs"
