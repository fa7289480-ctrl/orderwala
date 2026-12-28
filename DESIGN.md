# OrderWala Design System

This document records the existing product identity and the interface rules to use when refining OrderWala. It is a project-specific reference for future UI work, not a claim that any external skill runtime has been installed.

## Product character

OrderWala is a multi-tenant restaurant operations and QR-ordering SaaS for Pakistani restaurants. The interface should feel dependable, clear, warm, fast, and practical. Staff screens prioritize scanability and operational speed; customer menu screens prioritize food imagery, legible prices, and low-friction ordering.

## Brand tokens

Use the existing CSS variables in `src/index.css`. Do not introduce a competing palette.

| Token | Existing value | Use |
| --- | --- | --- |
| Forest | `#19532B` | Primary actions, brand anchor, active navigation |
| Cream | `#F3E8CC` | Main light surface |
| Card | `#FAF4E2` | Elevated light surfaces |
| Sunshine | `#FFCA26` | Limited highlight and dark-theme focus |
| Carrot | `#F86015` | Secondary accent and emphasis |
| Tomato | `#D42518` | Destructive, urgent, or failed states |
| Kiwi | `#9ABC04` | Success, ready, available, and paid states |
| Ink | `#10281A` | Primary text |
| Muted | `#405E4A` | Secondary text |
| Hairline | `#D6C9A8` | Structural borders and dividers |

Dark theme values remain defined by the existing `.dark` token overrides.

## Typography

- Display headings use the existing Fraunces stack.
- Interface/body text uses DM Sans.
- Urdu display and body text use the existing Noto Nastaliq Urdu / Noto Naskh Arabic stacks.
- Keep headings balanced and avoid tiny secondary text.
- Apply tabular numerals to changing counts, totals, timers, and prices.

## Surfaces and layout

- Extend the existing Tailwind v4 utility conventions and CSS component classes. Do not add another styling framework.
- Use the existing `.container-staff` and `.container-customer` layout primitives.
- Use consistent control and card radii; nested surfaces should use concentric radii (outer radius equals inner radius plus the intervening padding).
- Use shadows for elevation and borders for structure, separation, selection, and focus.
- Keep cards visually quiet. Avoid cards nested inside cards unless the content hierarchy requires it.
- Keep touch controls at least 44px high where practical; avoid shrinking hit areas to make a layout fit.

## Motion and interaction

- Use the existing `motion/react` dependency and the shared primitives in `src/components/shared/MotionPrimitives.tsx`. Do not add another animation package for simple transitions.
- Use the existing `EASE_OUT` curve from MotionPrimitives for shared entrances.
- Prefer interruptible transitions for interactive states. Reserve keyframes for brief, one-shot emphasis.
- Prefer `transform` and `opacity`; do not animate layout dimensions for routine interactions.
- Keep routine actions quick and restrained. Do not animate every list update, keystroke, or navigation element.
- Gate hover-only effects behind `(hover: hover) and (pointer: fine)`; touch gets immediate `:active` feedback.
- Use a restrained press scale (0.96) on shared button controls.
- Honor `prefers-reduced-motion`; animation must never be the only indicator of state.
- Avoid blanket `transition: all` and avoid persistent `will-change` unless profiling identifies a real first-frame issue.

## Responsive and accessibility rules

- Preserve the existing mobile-first layout and 44px touch target baseline.
- Preserve `viewport-fit=cover`, safe-area handling, and dynamic viewport sizing already used by the app.
- Keep mobile form controls at 16px or larger to avoid iOS focus zoom.
- Do not disable browser zoom.
- Keep visible keyboard focus for buttons, links, form controls, and custom interactive elements.
- Use semantic controls, labels, and accessible names. Maintain color contrast in both themes.
- Test on a real phone before claiming mobile behavior is verified; desktop device emulation is not sufficient.

## Role-specific priorities

- **Owner / Super Admin:** information hierarchy, clear status and financial summaries, predictable navigation, dense but readable management tables.
- **Waiter / Cashier:** fast table/order lookup, prominent bill totals, large touch targets, minimal decorative motion.
- **Kitchen:** high-contrast order status, readable item modifiers, rapid status updates; avoid distracting animations on incoming high-frequency order changes.
- **Customer menu:** food imagery, category/search clarity, legible prices, obvious quantity/cart feedback, and a simple checkout path.

## Review checklist

Before merging a visual change:
1. Check light and dark themes.
2. Check narrow mobile, tablet, and desktop widths.
3. Walk hover, focus, active, loading, empty, error, and success states that apply.
4. Confirm that motion is purposeful, interruptible where needed, and reduced-motion aware.
5. Confirm no change to Firebase Auth, Firestore tenant isolation, cart math, pricing, order status, or payment behavior unless separately requested.
6. Run the repository build and TypeScript check; record unrun checks honestly.

## Design references used

These public repositories informed the review principles and this project-specific guide:
- [UI/UX Pro Max Skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill)
- [Impeccable](https://github.com/pbakaus/impeccable)
- [Emil Kowalski — Skills for Designers and Engineers](https://github.com/emilkowalski/skills)
- [Make Interfaces Feel Better](https://github.com/jakubkrehel/make-interfaces-feel-better)

The references are guidance. Existing OrderWala architecture, brand tokens, product behavior, and accessibility requirements take precedence.
