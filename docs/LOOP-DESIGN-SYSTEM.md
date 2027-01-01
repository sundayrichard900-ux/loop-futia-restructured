# LOOP visual design system

## Identity

LOOP uses a deep-navy and blue visual identity. The interface should feel clear, confident, social and contemporary without resembling a generic social-app starter kit.

The identity comes from the relationship between typography, spacing, colour, information hierarchy and interaction—not from gradients, decorative glass effects or excessive rounded cards.

## Core palette

| Token | Light | Dark | Purpose |
|---|---|---|---|
| Deep navy text | `#10233F` | `#ECF4FF` | Primary text, headings and high-priority information |
| Deep navy structure | `#F4F8FD` / `#FFFFFF` | `#081629` / `#10233B` | App canvas, navigation and structural surfaces |
| Primary blue text/action | `#1D5FCC` | `#8AB8FF` | Links, active icons, selected labels and action emphasis |
| Primary action surface | `#1D5FCC` | `#245DB5` | Main buttons and outgoing message bubbles |
| Sky accent | `#69B7F5` | `#83C9FF` | Highlights, small badges, status indicators and secondary emphasis |
| Soft ice blue | `#E6F2FC` | `#183550` | Incoming chat bubbles, quiet panels and supportive surfaces |
| Muted text | `#526781` | `#A8BDD5` | Secondary information and metadata |
| Borders | `#D5E2F0` | `#29435F` | Dividers, outlines and control boundaries |

Use semantic tokens from `src/constants/theme.ts`. Do not introduce one-off brand colours in screens. Feedback colours for success, warning and errors remain separate from the brand palette.

## Appearance preferences

- Light, dark and system modes are supported.
- System mode follows the operating system.
- A signed-in user's choice is saved in `user_appearance_preferences` and restored across sessions.
- The preference is account-specific; signing out does not transfer it to another account.
- All authenticated routes and shared themed components consume the same appearance context.
- Do not implement a light/dark toggle that changes only one screen.

## Contrast and accessibility

The current palette was checked against WCAG contrast calculations for representative combinations:

- Light deep-navy text on the light canvas: approximately 14.8:1.
- Light muted text on the light canvas: approximately 5.5:1.
- Light primary blue on white: approximately 5.9:1.
- Dark primary-blue text on the dark canvas: approximately 9.0:1.
- Dark primary-action surface with white text: approximately 6.4:1.
- Dark muted text on the dark canvas: approximately 9.4:1.
- Sky badge text on its tint: above 5:1 in both modes.

These are token-pair checks, not a claim that every screen is already WCAG-conformant. Verify actual rendered components, focus indicators, disabled states, images and overlays. Do not communicate meaning by colour alone.

## Component direction

- **Navigation:** use deep navy structure, restrained separators and clear active-state blue. Keep labels readable and active states obvious without relying on colour alone.
- **Primary actions:** use the primary-action surface with white text; reserve it for the most important action in a view.
- **Secondary actions:** use text or outlined controls with primary-blue labels.
- **Badges:** use sky-blue tints and compact labels. Avoid turning every piece of metadata into a badge.
- **Chat:** use a clear distinction between outgoing primary-blue bubbles and incoming soft-ice-blue bubbles. Keep message text high contrast and timestamps secondary.
- **Content surfaces:** prefer a deliberate mix of open canvas, structured sections and occasional panels over wrapping every element in a card.
- **Typography:** preserve a clear editorial hierarchy, readable body size and restrained weight changes. Avoid all-caps labels as the default treatment.
- **Motion:** use short, purposeful transitions and respect reduced-motion settings.

## Distinctiveness rules

- No generic purple gradients, glassmorphism or decorative glow effects.
- No endless grids of identical rounded cards.
- Do not use the same visual treatment for posts, chats, communities and settings; each area should have a clear information structure.
- Use asymmetric editorial composition selectively where it improves hierarchy, not as decoration.
- Keep whitespace intentional and use consistent spacing tokens.
- Avoid arbitrary per-screen colour choices. Extend the semantic token system when a genuine new role is needed.

## Planned theme customisation

The current implementation supports light, dark and system appearance. Additional user-selectable accent palettes or cosmetic themes are a later extension. Any future presets must preserve the LOOP navy-and-blue identity, meet contrast requirements, and remain independent of Premium access for essential accessibility settings.
