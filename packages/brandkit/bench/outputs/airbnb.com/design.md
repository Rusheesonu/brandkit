# Airbnb Design System

## Color Palette

| Role | Hex | Usage |
|---|---|---|
| Rausch (brand red) | `#FF385C` | Logo, primary search button, key CTAs. Use sparingly. |
| Rausch deep | `#E00B41` | Hover and pressed states for primary buttons. |
| Ink | `#222222` | Headings, listing titles, nav labels, icons. |
| Secondary text | `#6A6A6A` | Subtitles, prices, ratings, placeholder text. |
| Divider | `#DDDDDD` | Search-field separators, header bottom border. |
| Surface light | `#F7F7F7` | Header band background, circular icon buttons, disabled arrows. |
| White | `#FFFFFF` | Page background, cards, search pill, badges. |

Red is the only saturated color in the interface. Photography carries the rest of the visual interest.

## Typography

- **Family:** Airbnb Cereal (fallback: `Circular, -apple-system, "Helvetica Neue", sans-serif`).
- **Section headings:** 22px, weight 600, color Ink, tight letter-spacing (e.g., "Guest favourite homes in Hyderabad").
- **Section subtitles:** 14px, weight 400, Secondary text.
- **Nav tabs:** 14–15px, weight 500. The active tab is Ink with a 2px underline. Inactive tabs are gray.
- **Card title:** 14px, weight 500, Ink.
- **Card meta (price and rating):** 13px, weight 400, Secondary text.
- **Search labels:** 12px, weight 600 ("Where"), with 14px placeholders below.
- **Badges:** 12px, weight 600.

## Logo

- The Bélo symbol and the lowercase "airbnb" wordmark appear in Rausch on white, top-left of the page.
- Keep clear space of at least the height of the Bélo symbol on all sides.
- Never recolor the logo, except to all-white on dark photography.
- Do not stretch the logo or add effects to it.

## Layout & Spacing

- **Grid:** Content is full-width with about 48px side margins at 1440px. Listing rows hold 7 cards with 12px gutters and scroll horizontally.
- **Spacing scale:** Use an 8px base (8, 12, 16, 24, 32, 48). Leave about 48px between sections.
- **Header:**
  - The logo, centered category tabs, and right-side actions ("Become a host", profile, menu) sit in one row.
  - Below that row sits a large pill-shaped search bar (about 66px tall, fully rounded) with a soft shadow.
- **Radius:**
  - Cards and images: 16px.
  - Pills, buttons, and badges: fully rounded.
  - Circular icon buttons: 40px.
- **Shadows:** Keep them soft and diffuse, e.g. `0 6px 20px rgba(0,0,0,0.2)`. Use shadows only on floating elements such as the search bar and toasts.
- **Section header pattern:** Each section header has a heading followed by a circular arrow button. Carousel prev/next arrows sit right-aligned.

## Imagery & Iconography

- **Photography:**
  - Bright, warm, real interior photos at roughly a 1:1 crop, filling the card edge to edge.
  - Never add filters or text overlays.
  - The only allowed overlays are a "Guest favourite" white pill badge (top-left) and a heart save icon (top-right, white outline with a translucent fill).
- **Category icons:** Playful, glossy 3D illustrated objects (globe, house, hot-air balloon, cloche), about 40px, placed beside the tab labels.
- **UI icons:** Simple 2px line icons in Ink (search, arrows, user, menu). The search icon appears white inside a red circle.

## Tone of Voice

The voice is warm, concise, and reassuring. Write in sentence case, use plain words, and avoid exclamation marks. Copy should speak to belonging and trust, and it should be personalized by location.

Example phrases:
- "Guest favourite homes in Hyderabad"
- "Indian guests often rate these homes highly"
- "Available next month in Tiruvannamalai"
- "Prices include all fees"
- "Become a host"
- Search placeholders: "Search destinations", "Add dates", "Add guests"

Guidelines:
- Keep listing copy factual, in the form "Flat in Hyderabad · ₹8,258 for 2 nights · ★ 5.0".
- Use local currency and spelling (e.g., "favourite" for en-IN).
