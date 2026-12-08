# Coinbase Design System

## Brand Essence
Clean, confident, trustworthy finance. The visual language is restrained: lots of white space, one electric blue, near-black type, and real product UI as hero imagery.

## Color Palette

| Role | Hex | Usage |
|---|---|---|
| Coinbase Blue | `#0052FF` | Logo, primary CTAs ("Sign up", "Buy & sell"), active nav icons, chart lines |
| Ink | `#0A0B0D` | Headlines, body text, nav labels |
| White | `#FFFFFF` | Page background, cards |
| Cool Gray 100 | `#EEF0F3` | Secondary buttons ("Sign in"), icon buttons, hero image panels, search fields |
| Gray 600 | `#5B616E` | Secondary text, ticker symbols (BTC, ETH) |
| Light Blue | `#D8E4FF` | Secondary/tonal buttons ("Transfer") |
| Positive Green | `#098551` | Price gains, upward percentages |
| Negative Red | `#CF202F` | Price losses only |
| Dark Band | `#16181C` | Full-bleed dark sections following the hero |
| Divider | `#DEE1E6` | Header bottom border, hairlines |

Blue is the only accent. Never use it decoratively in large fills. Reserve green and red strictly for market data.

## Typography
- **Display:** Coinbase Display (fallback: Inter Tight, Helvetica Neue). Regular weight (400), tight tracking (about -2%), line-height 1.0–1.05. Hero H1 is about 80px.
- **Text/UI:** Coinbase Sans (fallback: Inter).
  - Body: 18px, regular.
  - Nav: 17px, medium (500).
  - Buttons: 18px, semibold (600).
- **Data:** Coinbase Mono or tabular figures for prices. Use locale currency, e.g. ₹1,30,535.80.
- Use sentence case throughout. Headlines end with a period.

## Logo
- The logo is a blue "C" mark in a solid circle with a white counter, in `#0052FF`. It sits top-left at about 40px with 32px left padding.
- On dark backgrounds, use the white version.
- Keep clear space equal to half the mark's width.
- Never recolor, outline, stretch, or add effects.

## Layout & Spacing
- Use a 1440px canvas with 32px outer margins and a 12-column grid.
- **Header:** 68px tall, white, with a 1px bottom divider.
  - Nav sits left, next to the logo, spaced about 52px apart.
  - Utility icons and CTAs sit right.
- **Hero:** split 50/50.
  - Left column holds the headline, subline, and CTA, vertically centered.
  - Right column holds a gray rounded panel (radius about 48px) framing a phone UI.
- **Spacing scale:** 4, 8, 16, 24, 32, 48, 64, 96, 128. Hero sections use 96px or more vertical padding.
- **Shapes:**
  - Buttons are pill-shaped (fully rounded), 44–56px tall.
  - Cards use 16–24px radius.
  - Use soft shadows only on floating device mockups.

## Imagery & Iconography
- Hero imagery is real product UI (app screens, price lists, sparklines) on neutral gray panels. Avoid stock photos of people as heroes.
- Show crypto assets with their official circular coin logos.
- Icons are simple, line-based, 1.5px stroke, and rounded. Icon buttons sit in 44px gray circles.
- Small 3D or flat geometric illustrations in blue and cyan are acceptable for promotional cards, such as the USDC earn card.

## Tone of Voice
The voice is clear, confident, and concise. It is optimistic about crypto without hype. Lead with benefits, use plain verbs, and emphasize security and simplicity.

**Example phrases:**
- "The future of finance is here."
- "Buy, sell and trade crypto on a platform you can trust."
- "Simply and securely buy, sell, and manage hundreds of cryptocurrencies."
- "Trade any market view."
- "Put your crypto to work simply by holding USDC."

**Guidelines:**
- Headlines: 3–7 words, declarative, with a period.
- CTAs: 1–3 words ("Sign up", "Trade Options", "See more assets").
- Back claims with specifics ("#1 global crypto options liquidity") and add footnote asterisks where required.
- Avoid slang, "moon/lambo" language, exclamation marks, and promises of returns.
