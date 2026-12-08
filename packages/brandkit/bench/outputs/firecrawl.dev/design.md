# Firecrawl Design System

## Brand Essence
Firecrawl is developer infrastructure that connects AI agents to the web and to Alexandria, its data library. The look is warm and technical: an off-white canvas, a precise grid, and monospace accents, with one hot orange carrying the energy.

## Color Palette
| Token | Hex | Use |
|---|---|---|
| Fire Orange | `#FF4C00` | Primary CTAs, announcement bar, logo flame, emphasized headline word, sparkle markers, ASCII accents |
| Ink | `#262626` | Headlines, primary text |
| Body Gray | `#3D3D3D` | Paragraphs, nav links |
| Muted Gray | `#8A8A8A` | Inactive tabs, placeholders, mono labels |
| Canvas | `#F9F9F9` | Page background |
| Surface | `#FFFFFF` | Cards, input panels, pills |
| Hairline | `#E8E8E8` | Grid lines, borders, dividers |
| Chip Gray | `#EDEDED` | Secondary buttons, inline text highlights |

Use orange sparingly. Give it to one CTA, one highlighted word, and small markers per view. Never use it for body text.

## Typography
- **Primary:** Suisse Intl / Inter-style neo-grotesk.
  - H1: 56–60px, weight 500, letter-spacing −2%, line-height 1.05.
  - H2: 36–40px, weight 500.
  - Body: 16–17px, weight 400, line-height 1.5.
  - Nav and buttons: 14–15px, weight 450–500.
- **Mono:** Geist Mono / JetBrains Mono, 11–12px, uppercase, muted gray.
  - Use for bracketed labels such as `[ 200 OK ]`, `[ .JSON ]`, `[ SCRAPE ]`, and `[ .MD ]`.
  - Also use for code blocks and ASCII art.
- Highlight the key word of a headline in Fire Orange (e.g., "smarter").

## Logo
- Orange flame glyph followed by the "Firecrawl" wordmark in Ink, weight 500.
- Place top-left in the nav at roughly 24px tall.
- Keep clear space of at least the flame's width.
- On orange backgrounds, use an all-white version.
- Don't recolor the flame or separate it from the wordmark in the nav.

## Layout & Spacing
- Centered container about 1100px wide.
- Visible square grid of hairline cells (about 100px) behind the hero, with small dots or squares at intersections.
- Base spacing unit is 4px. Common steps are 8, 12, 16, 24, 48, and 96px. Sections are separated by about 120px.
- Corner radii:
  - Buttons: 8–10px.
  - Cards and input panels: 16–20px.
  - Pills: full radius.
- The announcement bar is a full-width orange rounded strip above the nav.
- The hero is centered: pill badge, then headline, subcopy, a pair of CTAs, and an interactive input card.
- The input card has tabs (Search / Scrape / Map / Crawl) and an orange arrow submit button.
- Shadows are soft, diffuse, and low-opacity. Never use harsh shadows.

## Imagery & Iconography
- **ASCII / dot-matrix art:** gray and orange character fields (`:+*X`) that fade into the hero and suggest data being parsed.
- **Four-point sparkle stars:** orange, inside thin circles, placed on grid intersections.
- **Icons:** thin-line, monochrome, 16–20px, in the style of a globe or arrow. Tab icons are dotted glyphs.
- **Product screenshots:** shown inside minimal browser-chrome frames with hairline borders.
- **Partner logos** (AI assistants) appear as small overlapping circular avatars.
- No stock photography.

## Buttons
- **Primary:** Fire Orange fill, white text, 8px radius, 10×16px padding.
- **Secondary:** Chip Gray fill, Ink text.
- **Badge pill:** white with a hairline border, plus a dark circular arrow.

## Tone of Voice
- **Plain:** short declarative sentences, confident without hype, and written for builders.
- **Concrete:** name the outcomes, such as clean data, fewer tokens, and live web.
- **Casual:** contractions and second person ("your agents") are fine.

Example phrases:
- "Knowledge infrastructure to make your agents smarter"
- "Agents do real jobs now"
- "Search and read the live web"
- "Get clean context from any page."
- "Everything else, straight from the source"
- "Connect once. It works in the tools you already use."
- "Fast, reliable and light on tokens"
- "We handle the hard parts"

Prefer "Start for free," "Learn more," and "See benchmarks" over marketing superlatives. Mention open source and proof such as 1.5M users and GitHub stars.
