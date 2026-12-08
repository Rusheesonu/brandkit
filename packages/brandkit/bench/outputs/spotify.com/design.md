# Spotify Web Player — Design System

## Brand Essence
A dark, content-first music app. The interface recedes so album art and artist photography carry the color. Chrome is minimal, rounded, and quiet. The brand speaks in short, friendly, reassuring lines.

## Color Palette
| Token | Hex | Use |
|---|---|---|
| Background | `#000000` | App canvas, top bar, gutters between panels |
| Surface | `#121212` | Main content panel and library sidebar |
| Surface Elevated | `#1F1F1F` | Cards in the sidebar ("Create your first playlist"), search field, icon buttons |
| Surface Hover | `#2A2A2A` | Hover and pressed states on cards and rows |
| Text Primary | `#FFFFFF` | Headings, titles, primary labels |
| Text Secondary | `#B3B3B3` | Artist names, metadata, "Show all", footer links |
| Inverse Button | `#FFFFFF` bg / `#000000` text | Primary CTAs: "Log in", "Sign up free", "Create playlist" |
| Spotify Green | `#1ED760` | Logo, play buttons, active and playing states. Use sparingly. |
| Promo Gradient | `#AF2896` → `#509BF5` (left to right) | Bottom sign-up banner only |

Never use bright color for large UI areas. Color comes from imagery.

## Typography
- **Family:** Spotify Mix / Circular. Fallback: `"Helvetica Neue", Arial, sans-serif`.
- **Section heading:** 24px, Bold (700), white, tight tracking ("Trending songs").
- **Card title:** 16px, Regular/Medium (400–500), white, clamp to 2 lines with an ellipsis.
- **Card subtitle:** 14px, Regular, `#B3B3B3`, clamp to 2 lines.
- **Panel title / sidebar card heading:** 16px, Bold.
- **Buttons:** 14–16px, Bold.
- **Footer / legal:** 11–12px, Regular, `#B3B3B3`.
- **Case:** Use sentence case everywhere. Never use all caps.

## Logo Usage
- Use the circular three-wave icon, in white or green, at the top-left of the top bar, about 32px.
- Keep at least 16px of clear space around it.
- Place it on black or dark surfaces only.
- Do not recolor, stretch, or add effects.

## Layout & Spacing
- **Shell:** a 64px top bar holds:
  - the logo,
  - a round home button,
  - a pill search field,
  - nav links,
  - auth buttons.
- **Panels:** a left library panel (~320px) and a main content panel. Panels have 8px radius and 8px gaps on the black background.
- **Content padding:** 24–40px inside panels.
- **Sections:** stack them with ~48px between. Each section has a heading row with a "Show all" link right-aligned.
- **Rows:** cards are ~170px wide with ~24px gaps, scroll horizontally, and are cropped at the panel edge.
- **Base unit:** use 4px/8px multiples.
- **Corner shapes:**
  - Buttons and search: full pill (`999px`).
  - Cards: 8px.
  - Album art: 4–6px.
  - Artist images: full circle.
- **Promo banner:** fixed to the bottom, gradient fill, 8px radius, with a white pill CTA on the right.

## Imagery & Iconography
- **Album and playlist art:** square, with a subtle shadow.
- **Artist photos:** circular crops.
- **Image treatment:** let imagery be vivid and full-bleed within its shape, with no overlays except a green play button on hover.
- **Icons:** simple line icons, 1.5–2px stroke, white or `#B3B3B3`, 20–24px (home, search, browse, plus, globe, download).

## Tone of Voice
Use a warm, plain, helpful, and low-pressure voice. Address the user as "you". Keep lines short. Reassure the user and remove friction.

**Examples**
- "What do you want to play?"
- "Create your first playlist — It's easy, we'll help you"
- "Let's find some podcasts to follow"
- "We'll keep you updated on new episodes"
- "Sign up to get unlimited songs and podcasts with occasional ads. No credit card needed."
- CTAs: "Sign up free", "Browse podcasts", "Show all"

**Do:** use verbs first in buttons, speak casually, and be honest about trade-offs ("occasional ads").

**Don't:** use jargon, exclamation overload, or aggressive urgency.
