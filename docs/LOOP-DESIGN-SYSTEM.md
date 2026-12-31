# LOOP visual design system

## Identity

LOOP uses a deep-navy structural identity with user-selectable accent colours. The interface should feel clear, confident, social and contemporary without resembling a generic social-app starter kit.

The identity comes from the relationship between typography, spacing, colour, information hierarchy and interaction—not from gradients, decorative glass effects or excessive rounded cards.

## Structural palette

The structural layer stays consistent across all accent themes:

- Deep navy text and headings: `#10233F` in light mode and `#ECF4FF` in dark mode.
- App canvas: `#F4F8FD` in light mode and `#081629` in dark mode.
- Surfaces: white and restrained ice/navy variations.
- Muted text and borders retain dedicated neutral tokens.
- Incoming chat bubbles use soft ice blue; outgoing bubbles and active actions use the selected accent.

## User-selectable accent themes

Users can choose one of ten accent presets in Settings → Appearance → Colour theme:

| Theme | Light accent | Dark accent |
|---|---|---|
| Blue | `#1D5FCC` | `#8AB8FF` |
| Red | `#B4233A` | `#FF9AAA` |
| Green | `#16734A` | `#82D6A8` |
| Purple | `#7041B8` | `#C3A6FF` |
| Orange | `#B45309` | `#FFC18A` |
| Teal | `#087E83` | `#83DAD6` |
| Pink | `#B83280` | `#FFA6D4` |
| Indigo | `#414FB5` | `#A7B2FF` |
| Amber | `#946200` | `#F4D17A` |
| Cyan | `#0879A8` | `#8BDCF5` |

The accent selection changes primary actions, active navigation, links, selected states and highlights. It does not recolour structural text, neutral surfaces, incoming chat bubbles or semantic success/warning/error states. Each preset has separate light and dark values.

The selected accent is stored per account in `user_appearance_preferences.accent_theme`. Existing accounts default to Blue. Light, Dark and System appearance remain independent of the accent selection. The SQL migration `20261231135547_add_accent_theme_preferences.sql` adds the accent column.

## Appearance preferences

- Light, dark and system modes are supported.
- System mode follows the operating system.
- A signed-in user's appearance mode, accent selection and font selection are saved to their account and restored across sessions.
- Accent, font and appearance preferences are independent.

## User-selectable fonts

Users can choose a font style in Settings → Font style. The curated presets are:

- **System** — the platform's standard interface font; the default.
- **Serif** — a traditional serif family for users who prefer that reading style.
- **Rounded** — a softer sans-serif family while preserving readable letterforms.
- **Monospace** — a fixed-width family for users who prefer its distinct character spacing.

The app uses platform-native font families rather than downloading remote font files. The selected font is applied to interface text and text inputs throughout the authenticated app, and is stored per account in `user_appearance_preferences.font_theme`. Existing accounts default to System. The migration `20261231140844_add_font_theme_preferences.sql` adds the column with a four-value constraint. Font selection is a personalisation option; it does not change text size, reduce accessibility support, or gate any core functionality.
- All themed screens should consume semantic tokens from the appearance context; avoid hard-coded brand colours.

## Contrast and accessibility

- Accent presets provide separate light and dark values to maintain legible text and control states.
- Use white text on primary action surfaces only where the selected preset's action colour supports sufficient contrast.
- Keep text on neutral structural surfaces; do not use the accent as body text by default.
- Do not communicate meaning by colour alone. Pair selected states with labels, borders, icons or other non-colour cues.
- Validate every actual component pairing, including badges, disabled states, focus indicators, overlays and chat bubbles, against WCAG 2.2 AA. Palette-level checks do not establish that the whole app conforms.

## Component direction

- **Navigation:** use deep navy structure, restrained separators and a clear selected accent state.
- **Primary actions:** use the selected accent action token; reserve it for the most important action in a view.
- **Secondary actions:** use text or outlined controls with selected accent labels.
- **Badges:** use restrained accent tints and compact labels. Avoid turning every metadata item into a badge.
- **Chat:** incoming bubbles remain soft ice blue; outgoing bubbles use the selected accent action colour with readable text.
- **Content surfaces:** prefer a deliberate mix of open canvas, structured sections and occasional panels over wrapping every element in a card.
- **Typography:** preserve a clear editorial hierarchy, readable body size and restrained weight changes.
- **Motion:** use short, purposeful transitions and respect reduced-motion settings.

## Distinctiveness rules

- No generic purple gradients, glassmorphism or decorative glow effects.
- No endless grids of identical rounded cards.
- Do not use the same visual treatment for posts, chats, communities and settings; each area should have a clear information structure.
- Keep whitespace intentional and use consistent spacing tokens.
- Avoid arbitrary per-screen colour choices. Add a named semantic theme token when a genuine new role is needed.
