# Vercel Design System

## Brand Essence
Monochrome, precise, engineered. Vercel presents itself as infrastructure for developers and their agents. The design stays out of the way: lots of whitespace, one strong geometric mark, and short declarative copy.

## Color Palette
| Token | Hex | Use |
|---|---|---|
| Background | `#FAFAFA` | Page canvas (off-white, never pure white) |
| Surface | `#FFFFFF` | Secondary buttons, cards |
| Ink | `#000000` | Logo triangle, hero glyph |
| Text Primary | `#171717` | Headlines, body, primary button fill |
| Text Secondary | `#4D4D4D` | Nav links, supporting copy |
| Border | `#EBEBEB` | Outlined buttons, dividers, card edges |

Accent colors are absent by design. Color comes only from customer logos and product imagery. Do not add gradients or brand hues to the core UI.

## Typography
- **Family:** Geist Sans (fallback: Inter, system sans). Use Geist Mono for code, commands and technical labels.
- **Display (H1):** about 64px, weight 500 to 600, tight tracking (−0.04em), line-height 1.0. Break onto two lines, for example "Agentic / Infrastructure".
- **H2:** 40 to 48px, weight 600, tracking −0.03em.
- **Body / lists:** 16px, weight 400, line-height 1.5.
- **Nav / buttons:** 14px, weight 500.
- **Hero CTA:** 16px, weight 500.

## Logo Usage
- The mark is a solid equilateral triangle in black (`#000`) on light backgrounds and white on dark backgrounds.
- In the nav it is shown alone at about 20px, with no wordmark.
- The mark can be scaled up to hero size (about 190px wide) as the central visual.
- Never outline, rotate, recolor, add effects to, or crop the triangle.
- Keep clear space of at least half the triangle's width on all sides.

## Layout & Spacing
- Full-width layout with 24px outer gutters and a 1440px reference width.
- **Hero:** three columns.
  - Left: headline plus CTAs.
  - Center: the triangle.
  - Right: a stack of three short taglines.
- Vertical whitespace is generous: the hero takes up most of the viewport.
- Spacing follows a 4px base scale (8, 12, 16, 24, 48, 96).
- **Buttons:**
  - Primary: dark fill (`#171717`) with white text.
  - Secondary: white fill with a 1px `#EBEBEB` border.
  - Nav buttons: 6px radius, about 32px tall.
  - Hero CTAs: pill-shaped (full radius), about 40px tall.
- **Customer logo strip:** monochrome logos, evenly distributed across the page bottom, edge to edge.

## Imagery & Iconography
- Prefer geometric, flat, black-and-white visuals. No stock photography.
- Customer logos appear in grayscale or black only.
- Icons are thin-stroke (1.5px) line icons in the Geist icon style, set at 16 or 24px.
- Chevrons on dropdown nav items are small and subtle.
- Product screenshots and code snippets sit inside bordered cards with a subtle radius (8 to 12px).

## Tone of Voice
Confident, terse, technical, and outcome-driven. The copy is written for developers and increasingly references AI agents as users. It pairs a capability with a concrete proof point.

Guidelines:
- Keep headlines short. Use imperatives or noun phrases.
- Back claims with a named customer and a number.
- Do not use exclamation marks, hype adjectives or emoji.
- Use feature names as plain nouns: "Fluid Compute", "Preview URLs".

Example phrases:
- "Agentic Infrastructure"
- "Ship apps that scale from zero to millions instantly"
- "Build agents on infrastructure that thinks like them"
- "The safest way to run code you didn't write."
- "Zapier serves over 100 million monthly website visits on Vercel."
- CTAs: "Deploy now", "Talk to sales", "Get a Demo"
