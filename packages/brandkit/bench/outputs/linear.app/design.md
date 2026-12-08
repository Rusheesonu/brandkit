# Linear — Design System

## Brand Essence
A precise, quiet, near-black interface for serious product teams. Restraint does the work: dark canvas, crisp white type, few accents, and real product UI as the hero.

## Color Palette
| Role | Hex | Use |
|---|---|---|
| Background | `#08090A` | Page canvas, nav bar |
| Surface | `#0F1011` | App frames, cards |
| Elevated surface | `#1C1D1F` | Panels, chat bubbles, inline code, hover states |
| Border | `#23252A` | Hairline dividers, card outlines (1px) |
| Text primary | `#F7F8F8` | Headlines, key labels |
| Text secondary | `#8A8F98` | Body copy, nav links, subheads |
| Text tertiary | `#62666D` | Timestamps, metadata, section labels |
| Brand accent | `#5E6AD2` | Indigo for links, icons, and PR/git glyphs. Use sparingly. |
| Status yellow | `#F2C94C` | In-progress status, favorites/stars |
| Button light | `#E6E6E6` | Primary CTA fill ("Sign up") with dark text |

Rules:
- Never use pure white backgrounds.
- Keep accent colors to small signals, never large fills.
- Gradients may only be subtle dark-to-darker vignettes.

## Typography
- **Family:** Inter Display for headings, Inter for UI and body, Berkeley Mono or a similar monospace for code and issue IDs (e.g. `DRV-8852`).
- **Hero H1:** 64px, weight 510–600, letter-spacing −0.022em, line-height 1.05.
- **H2:** 40–48px, weight 510, tight tracking.
- **H3 / card title:** 20px, weight 500.
- **Body:** 15–16px, weight 400, line-height 1.5, secondary color.
- **UI / nav:** 13–14px, weight 400–500.
- **Eyebrow labels:** 12px uppercase, wide tracking, tertiary color (e.g. "POWERING THE COMPANIES BUILDING THE FUTURE").

## Logo
- The mark is a circle filled with diagonal parallel stripes, followed by the "Linear" wordmark.
- Display it in white on dark backgrounds, top-left of the nav, at about 24px mark height.
- Keep clear space of at least the mark's width on all sides.
- Do not recolor, outline, or place it on busy imagery.
- The mark alone may serve as an avatar or app icon.

## Layout & Spacing
- **Grid:** max content width of about 1280px with 80px side gutters at 1440px.
- **Hero:** left-aligned, with generous top whitespace (about 200px). A secondary link ("New Documents →") sits right-aligned on the subhead baseline.
- **Spacing scale:** 4/8 base (4, 8, 12, 16, 24, 32, 48, 64, 96, 128). Section gaps are 128px or more.
- **Radii:**
  - 6px for inputs and chips
  - 12px for cards and app frames
  - Fully rounded for pill buttons
- **Nav:** sticky, with a 1px bottom border. Links sit right-aligned, followed by a vertical divider, "Log in", and a pill "Sign up".

## Imagery & Iconography
- Imagery is real, high-fidelity product UI (issues, activity feeds, agent chat panels, PR lists) shown in framed dark windows. Avoid stock photos and illustrations.
- Show realistic data: issue IDs, labels (`Performance`, `iOS`), timestamps ("2min ago"), and code identifiers.
- Icons are 16px line icons with a 1.5px stroke, in monochrome gray, with an accent color only for status.
- Feature lists use expandable rows with a "+" affordance.

## Tone of Voice
- Confident, concise, engineered. Short declarative sentences, no exclamation marks, no hype emojis.
- Frame humans and AI agents as equal teammates.
- Favor verbs of momentum: *plan, build, ship, route, streamline*.

**Example phrases:**
- "The product development system for teams and agents"
- "Purpose-built for planning and building products. Designed for the AI era."
- "A new species of product tool."
- "Reduces noise and restores momentum."
- "From drafting PRDs to pushing PRs."
- "Learn more →" (CTAs are terse and end with an arrow)

**Avoid:** filler superlatives, playful jokes, generic "revolutionize your workflow" language.
