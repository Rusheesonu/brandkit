# GitHub Design System

## Color Palette

| Role | Hex | Usage |
|---|---|---|
| Ink / Primary text | `#000000` | Headlines, nav text, "Sign up" header button fill |
| Announcement bar | `#24292F` | Top promo banner background, white text |
| Canvas | `#FFFFFF` | Page and hero background, cards |
| Subtle surface | `#F3F4F3` | Section backgrounds below hero, input fills, secondary buttons |
| Border | `#D0D7DE` | Inputs, pills, buttons, framing hairlines |
| Primary green | `#1F883D` | Primary CTA ("Sign up for GitHub"), success accents |
| Deep green | `#116329` | Accent rules, card edge highlights |
| Accent blue | `#0969DA` | Divider stripe segments, links, pixel confetti |
| Accent purple | `#C297FF` | Pixel confetti, stripe segments |
| Accent pink | `#F778BA` | Pixel confetti, stripe segments |
| Accent orange | `#D18616` | Sparse pixel accents |

Use color sparingly. The interface is black on white. Green is reserved for the single most important action. The multicolor accents appear only as a segmented divider stripe and as pixel "confetti" squares.

## Typography

- **Family:** Mona Sans, a geometric grotesque. Fall back to `-apple-system, "Segoe UI", Helvetica, Arial, sans-serif`. Use a monospace face for code and the `/` keyboard hint.
- **H1:** 56–64px, weight 600, tight tracking (-0.02em), line-height ~1.1, centered.
- **H2:** 40px, weight 600.
- **H3:** 20–24px, weight 600.
- **Body / nav:** 16px, weight 400–500.
- **Buttons:** 16–18px, weight 600.
- **Banner:** 14–15px, weight 500, with an underlined link.

## Logo

- Use the Octocat mark in solid black, 32px, at the far left of the header.
- Use it only in monochrome: black on light backgrounds and white on dark.
- Do not recolor, outline, or add effects to the logo.
- The pixel-art Mascot (Mona, the pink Octocat character) is an illustrative companion. It is never a substitute for the logo.

## Layout & Spacing

- **Header:** 1280px max container, with the nav at a height of ~68px and a 1px bottom border.
- **Header arrangement:** logo, then menus with caret dropdowns on the left. Search (with a `/` shortcut chip), "Sign in", and a black "Sign up" button sit on the right.
- **Hero:** centered within thin vertical hairline gutters at ~128px inset.
- **Hero order:** pill announcement, then H1, then an inline email field paired with the CTA, then a secondary button.
- **Spacing:** 8px base unit. Use 24–40px between hero elements and 96px+ between sections.
- **Radius:** 6px for buttons and inputs, full radius for pills, 8–12px for cards.
- **Section transitions:** lower sections sit on a subtle grid-paper texture over `#F3F4F3`. Introduce each new section with a segmented rainbow stripe.

## Imagery & Iconography

- **Pixel art:** use 8-bit-style square confetti and pixel mascots for delight moments.
- **Icons:** Octicons, line-based at 16–24px, monochrome.
- **Product imagery:** UI screenshots in white rounded cards with soft borders.
- **Social proof:** live activity feeds such as "push from…", "repo starred by…", alongside big numerals ("225M+", "90%").
- **Pill badges:** may include a small colorful illustration, like the Universe duck.

## Tone of Voice

Confident, developer-first, plainspoken. Use short declaratives, put the human first, and avoid hype. Support claims with concrete metrics.

**Examples:**
- "Software still starts with you"
- "Let Copilot handle the models"
- "Whatever you're building, you can build it on GitHub"
- "Vulnerability detection and response"
- "Explore Actions" / "Get started for free"

**Guidelines:**
- Use sentence case everywhere.
- Write feature descriptors as noun phrases ("CI/CD and automation").
- Make CTAs verb-led and specific.
- Let numbers and customer quotes carry proof ("Mercado Libre cuts coding time by 50%").
