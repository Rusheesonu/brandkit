# Tailwind CSS — Design System

## Brand Essence
Engineered minimalism for developers. The page is itself a demo of the product: precise grids, visible class annotations, real code. It feels technical, confident and a little cheeky.

## Color Palette
| Role | Hex | Usage |
|---|---|---|
| Ink / Primary text | `#030712` (gray-950) | Headlines, body text, primary button fill |
| Background | `#FFFFFF` | Page canvas |
| Grid lines | `#F3F4F6` / `#E5E7EB` | Hairline layout rules and hatched gutters |
| Muted text | `#6B7280` (gray-500) | Secondary copy, placeholders, ⌘K hints |
| Annotation text | `#D1D5DB` (gray-300) | Monospace class-name labels above elements |
| Brand cyan | `#38BDF8` (sky-400) | Logo, inline code tokens, accents |
| Link / code blue | `#0284C7` (sky-600) | Inline utility names in copy, active "Plus" state |
| Code surface | `#030712` / `#111827` | Editor window backgrounds |
| Syntax pink | `#F472B6` | HTML tags in code |
| Syntax cyan | `#7DD3FC` | Attribute values |

Use vivid colors sparingly. The canvas stays monochrome, and color shows up in code, imagery and small accents.

## Typography
- **Sans:** Inter (or the system sans stack). Use it for all UI and headlines.
  - H1: ~96px (`text-8xl`), weight 500, tracking very tight (`-0.05em`), line-height ~1. Use balanced wrapping.
  - H2: 36–48px, weight 600, tight tracking.
  - Body lead: 18px (`text-lg`), weight 500, gray-950.
  - Nav and UI: 14–15px, weight 400–500.
  - Eyebrows: 12–14px, uppercase, monospace, wide tracking (e.g., "WHY TAILWIND CSS?").
- **Mono:** IBM Plex Mono or a similar mono. Use it for code, inline class tokens (weight 500, sky blue) and gray annotation labels.

## Logo
- The logo is a double cyan wave mark with the lowercase "tailwindcss" wordmark in gray-950.
- Place it top-left with a version pill (`v4.3`) beside it. The pill is a gray-100 rounded-full chip.
- Never recolor the wave. Never stretch the logo or place it on busy imagery. On dark backgrounds the wordmark goes white.

## Layout & Spacing
- Use a centered max-width container framed by vertical hairlines. The outer gutters get a subtle diagonal hatch.
- Horizontal hairlines separate every text row, so the layout reads like a blueprint.
- Build on a 4px spacing scale. Sections are generously spaced (96–128px).
- Small mono labels (e.g., `text-8xl text-gray-950 tracking-tighter`) annotate elements to expose how they are built.
- Navigation is a slim header with right-aligned links, a ⌘K search pill and a GitHub icon.
- **Buttons:**
  - Primary: pill-shaped, black fill, white text, 14px semibold.
  - Secondary: outlined, rounded-full search fields.
- Use a bento grid of feature cards, each one a live demo.

## Imagery & Iconography
- Show real code in dark editor windows with traffic-light dots, line numbers and syntax color.
- Product demos use bold editorial photography with vivid duotone or gradient treatments (pink, amber, cyan).
- Icons are minimal outline glyphs (search, GitHub) at 16–20px in gray.
- Use no decorative illustration. The UI is the illustration.

## Tone of Voice
The voice is direct, developer-to-developer, dryly funny and self-aware. Lead with a clear benefit, then undercut it with humor.

**Do:**
- Keep sentences short and concrete.
- Name actual class names.
- Joke lightly about designers and CSS pain.

**Don't:**
- Use marketing fluff or excessive exclamation marks.
- Over-explain.

**Example phrases:**
- "Rapidly build modern websites without ever leaving your HTML."
- "Tailwind is unapologetically modern."
- "Keep stacking filters until your designer asks you to please, please stop."
- "If you're not a fan of burning your retinas, just stick `dark:` in front of any color."
- "Okay, it's not exactly cutting edge, but…"
- "Throw a few utilities on an element and you're in business."
