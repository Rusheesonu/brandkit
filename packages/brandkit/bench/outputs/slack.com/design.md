# Slack Design System (design.md)

## Brand Essence
Slack is where people and AI agents work together. The brand is confident, friendly, and modern: clean white space, bold headlines, aubergine purple as the anchor, and touches of the four-color logo for warmth.

## Color Palette

| Role | Hex | Usage |
|---|---|---|
| Aubergine (primary) | `#611F69` | Primary CTA fills ("GET STARTED"), outline-button borders and text, links |
| Deep Aubergine | `#4A154B` | App chrome, sidebar, dark surfaces |
| Ink | `#1D1C1D` | Headlines and body text |
| Mid Gray | `#616061` | Secondary text, captions ("Trusted by top teams") |
| White | `#FFFFFF` | Page background, cards, text on purple |
| Lavender Wash | `#F4EDF9` → `#E8D5F7` | Soft bottom-of-hero gradient behind product shots |
| Slack Blue | `#36C5F0` | Logo and accent only |
| Slack Green | `#2EB67D` | Logo and accent only |
| Slack Yellow | `#ECB22E` | Logo and accent only |
| Slack Red | `#E01E5A` | Logo and accent only |

Keep the four logo colors to small accents such as illustrations, the Slackbot avatar, and the iridescent AI input glow. Never use them for large fills or CTAs.

## Typography
- **Headlines:** a geometric grotesk (Slack uses its proprietary Salesforce Avant Garde; fallback: `"Circular", "Inter", sans-serif`).
  - Weight 700, with tight letter-spacing of about -0.02em.
  - H1 is about 72px with a line-height of 1.0–1.05, centered, and runs to at most two lines.
  - H2 is 40–48px.
- **Body/UI:** Lato or a similar humanist sans-serif.
  - Body text is 18–20px at weight 400.
  - Product UI text is 15–16px.
- **Buttons:** 14–15px, weight 600–700, ALL CAPS, letter-spacing about 0.06em.
- **Nav:** 16px, weight 500, sentence case, with chevrons on dropdown items.

## Logo
- Use the four-color hash mark plus the lowercase "slack" wordmark, with "from Salesforce" set beneath.
- Place it top-left with clear space at least equal to the height of the hash mark.
- Use it only on white or very light backgrounds. On aubergine, use the all-white version.
- Never recolor, stretch, or rotate the hash mark.

## Layout & Spacing
- **Grid:** max content width of about 1280px, with roughly 80px side gutters at 1440px.
- **Spacing scale:** 8px base, using 8/16/24/32/48/64/96 steps.
- **Header:** about 80px tall.
  - Nav links sit on the left.
  - Search, "Sign in", an outline "REQUEST A DEMO" button, and a solid "GET STARTED" button sit on the right.
- **Hero:** centered stack in this order: headline, then subhead (24px gap), then a pair of CTAs (32px gap), then a logo strip, then a large product mockup.
- **Buttons:**
  - About 56px tall in the hero and 44px in the nav.
  - 4px corner radius.
  - Solid aubergine primary; the secondary button is outlined in aubergine with a 1px border and white fill.
  - Add a trailing arrow (→) on navigational CTAs.
- **Cards and windows:** 8–12px radius with subtle shadows.

## Imagery & Iconography
- **Product mockups:** realistic Slack UI shown in a macOS-style window with an aubergine sidebar, presented as the hero visual. Content should be warm and personal, e.g. "Good morning, Karandeep!"
- **Slackbot:** a friendly, colorful character avatar that embodies the AI.
- **AI moments:** use a soft rainbow gradient border on input fields.
- **Icons:** outline style, 1.5–2px stroke, rounded caps, monochrome. Typical examples include home, DMs, bell, mic, and arrows.
- **Customer logos:** shown in grayscale in a single row, introduced with "Trusted by top teams."

## Tone of Voice
Clear, optimistic, and benefit-led. Keep sentences short and punchy, address the reader as "you," and back up every claim with a concrete benefit.

- Pair a big idea with a crisp explanation: "Slack connects your team. Slackbot multiplies what they can do."
- Use a before/after contrast: "Your apps now live inside Slack, fully interactive, not just a preview."
- Highlight relief from busywork: "…no more asking every user to connect their own account."
- Write aspirational headers: "Reimagine what's possible with AI and agents," "We're in the business of growing businesses."
- Use action-verb CTAs: "Get started," "See all updates," "Learn about workflows."

**Do:** be human and witty, speak in plain words, and center the outcome.
**Don't:** use jargon without payoff, add exclamation-heavy hype, or take a cold enterprise tone.
