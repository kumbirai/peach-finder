---
name: peach-finder
description: Find and message a trustworthy, available massage therapist near you, fast.
colors:
  peach: "#E7C4C8"
  peach-deep: "#492739"
  pine: "#45553A"
  pine-deep: "#303E29"
  blush: "#F0E5DD"
  cream: "#F8F2E8"
  paper: "#FFFAF4"
  ink: "#492739"
  stone: "#725C68"
  divider: "#D9D0C1"
  availability-surface: "#EBEDDF"
  error-surface: "#F6E2E4"
typography:
  display:
    fontFamily: "'Peach Fold Serif', 'Times New Roman', serif"
    fontSize: "clamp(2.25rem, 5vw, 3.5rem)"
    fontWeight: 400
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "'Peach Fold Serif', 'Times New Roman', serif"
    fontSize: "1.75rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  title:
    fontFamily: "'Lato', system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "normal"
  body:
    fontFamily: "'Lato', system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "normal"
  label:
    fontFamily: "'Lato', system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "0.02em"
rounded:
  sm: "8px"
  md: "14px"
  lg: "20px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
components:
  button-primary:
    backgroundColor: "{colors.peach-deep}"
    textColor: "{colors.paper}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    padding: "14px 28px"
  button-primary-hover:
    backgroundColor: "#351A2A"
    textColor: "{colors.paper}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.pill}"
    padding: "13px 27px"
  chip-filter:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  chip-filter-selected:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "8px 16px"
  badge-available:
    backgroundColor: "{colors.availability-surface}"
    textColor: "{colors.pine}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
  badge-verified:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
---

# Design System: peach-finder

## 1. Overview

**Peach Fold · Peach Studio**

Peach Finder should make it easy to compare nearby massage therapists and contact them. Discovery and profile surfaces prioritise the provider’s photo and name, with availability and verification shown when the provider has those signals.

This explicitly rejects cold enterprise SaaS defaults (navy-and-gray dashboards, hero-metric tiles, identical icon-cards), clinical white-and-teal medical portal styling, dense spreadsheet-style directory listings, and anything moody or overly intimate in photography or tone. This is a wellness services marketplace; it must read unambiguously as licensed, professional, and safe on every screen, never adjacent to anything else.

**Key Characteristics:**
- Warm cream and paper surfaces, never stark white, never cold gray.
- Mulberry anchors the logo, text and primary interactions. Leaf carries live availability. Dusty rose and linen add softer surfaces.
- Large, real photography with generous whitespace around it; nothing is reduced to a data row.
- Soft, pill-shaped, human-scaled components. No sharp enterprise rectangles.
- Calm at rest, warm on interaction. Motion is a response, not a performance.

## 2. Colors

Warm Ivory (`#F8F2E8`) is the page surface. Warm Paper (`#FFFAF4`) lifts cards and fields. Dusty Rose (`#E7C4C8`) and Rose Wash (`#F0E5DD`) are decorative and selected surfaces. Linen (`#D9D0C1`) is a decorative divider. Use Muted Mulberry (`#725C68`) for secondary text and boundaries that need to be visible.

Mulberry (`#492739`) is the working ink, primary action and focus colour. Leaf (`#45553A`) signals live availability. Show its icon and visible status text. Verification uses a shield with “Identity verified”. Activity badges, sponsored placement and availability each keep distinct labels and shapes. Danger and validation use a dedicated red-brown with a written explanation.

Use at least 4.5:1 for text and 3:1 for essential controls and outlines. The automated palette checks cover the working foreground and background pairs.

## 3. Typography

**Display Font:** Peach Fold Serif (local Nimbus Roman, with a bundled Liberation Serif derivative and Times New Roman fallback)
**Body Font:** Lato (with system-ui and sans-serif fallbacks)

Nimbus Roman gives discovery and profile headlines an editorial tone. Lato keeps control labels, prices and messaging easy to scan. The lowercase wordmark has its own outlined letterforms.

### Hierarchy
- **Display** (400, `clamp(2.25rem, 5vw, 3.5rem)`, 1.05): hero headlines only, one per screen. "Find a massage therapist near you, right now."
- **Headline** (400, 1.75rem, 1.15): section headers, therapist name on the profile page.
- **Title** (600, 1.125rem, 1.3): card titles, therapist name inside a result card, modal and sheet titles.
- **Body** (400, 1rem, 1.55): descriptions, messages, form copy. Capped at 70ch measure.
- **Label** (600, 0.8125rem, 1.2, +0.02em tracking): chips, badges, nav labels, timestamps, metadata.

### Named Rules
**The One-Serif Rule.** Nimbus Roman appears only at Display and Headline sizes. It never appears in body copy, buttons, or UI chrome; those stay in Lato so the interface remains fast to scan.

## 4. Elevation

Mostly flat with tonal layering: surfaces separate from each other by moving one step up the Cream → Paper → Rose Wash scale. Cards use a barely-perceptible Ambient rest shadow at idle; stronger Lift-hover and Sheet shadows are reserved as a response to interaction, so the interface stays calm until something is actively lifted.

### Shadow Vocabulary
- **Ambient rest** (`box-shadow: 0 1px 2px rgba(73, 39, 57, 0.06)`): default card separation from the page background, barely perceptible.
- **Lift-hover** (`box-shadow: 0 12px 24px rgba(73, 39, 57, 0.14)`): therapist cards and buttons on hover/focus, warm-tinted (uses Mulberry, not neutral gray) so the lift feels like warmth rising, not a generic drop shadow.
- **Sheet** (`box-shadow: 0 -8px 32px rgba(73, 39, 57, 0.12)`): bottom sheets and modals (message composer, filter sheet) rising over content.

### Named Rules
**The Warm Shadow Rule.** Shadows are tinted toward Mulberry or Ink, never neutral gray. A gray shadow on a warm-cream surface is the fastest way to make this look like a generic template.

## 5. Components

### Buttons
- **Shape:** full pill (999px radius). Never a sharp rectangle; this is a consumer product, not a dashboard.
- **Primary:** Mulberry background, Warm Paper text, 14px/28px padding, Title-scale weight. Used once per screen for the single most important action ("Send message", "Search").
- **Secondary:** Warm Paper background, Mulberry text, 1px Muted Mulberry border, same shape and padding as primary.
- **Ghost:** transparent background, Mulberry text at link weight with no horizontal padding, so it aligns with the column edge; underline on hover. Used for tertiary actions ("Back", "Load earlier messages").
- **Disabled (all variants):** no fill, Muted Mulberry text and a divider-coloured outline, so a disabled action never reads as a pale primary.
- **Pending:** use the shared button loading state and a verb such as “Signing in…” or “Sending…”. Prevent repeat submission until the request resolves, then announce the result.
- **Text links:** `.text-link` (Mulberry, 600, underline on hover) for inline navigation; `.back-link` ("← Back to dashboard") sits above a page title, flush with the column. Never ship browser-default blue links.
- **Hover/Focus:** background shifts to `#351A2A` (primary) with Lift-hover shadow; a 2px Mulberry focus ring on keyboard focus, offset 2px, never removed.

### Chips (filter pills)
- **Style:** Warm Paper background, Ink text, 1px Muted Mulberry border, full pill shape, Label typography.
- **State:** selected chips invert to Ink background with Warm Paper text plus a check icon; never rely on a color shift alone, and never use text such as "SELECTED" as the cue.

### Cards / Containers
- **Corner Style:** 20px radius (`rounded.lg`) for therapist result cards and the profile hero card; 14px for smaller nested elements (photo thumbnails, message bubbles).
- **Background:** Warm Paper on a Warm Ivory page background.
- **Shadow Strategy:** Ambient rest at idle, Lift-hover on hover/focus/press.
- **Border:** none at rest; cards separate by the Paper/Cream tonal shift, not a stroke.
- **Internal Padding:** 24px (`spacing.lg`) on result and profile cards; 16px on compact list items.

### Inputs / Fields
- **Style:** Warm Paper background, 1px Muted Mulberry border, 14px radius, Body typography, 16px vertical padding minimum (prevents iOS zoom-on-focus).
- **Focus:** border shifts to Mulberry, 2px, plus a soft Mulberry focus ring; never border-color-only, always paired with the shadow so low-vision users get a second cue.
- **Error / Disabled:** error state uses a dedicated warm red-brown (`#933B45`) border and helper text below the field, never a color change alone (always includes an inline message). Disabled fields drop to 50% opacity with `cursor: not-allowed`.
- **Form outcomes:** use the `Alert` component (icon + message on blush, `role="alert"` for errors). Mark only the fields at fault; forms use `novalidate` with branded inline errors rather than browser bubbles. Password fields offer Show/Hide.

### Badges
One badge component in two tones: verification is Mulberry-filled, activity ("Active this week") is outlined. The status pill on a card is reserved for the positive "Available now"; unavailable cards show a quiet activity signal instead of "Not available".

Status text aligns with the card's content inset. Interactive badges have a 44px minimum target and an explanation that stays within the viewport. Escape closes the explanation and returns focus to its trigger. The explanation link has its own 44px minimum target.

### Applied search filters
Home and area search use the same removable chips. Each chip has a visible label and close icon, a 44px minimum target, and a screen-reader suffix that explains the removal action. Show the outlined “Clear all” action when at least two filters are active.

### Disclosure
Show/hide sections use the shared `Disclosure` (chevron that rotates, 44px hit area, motion off under `prefers-reduced-motion`), never an unstyled native `details` marker.

### Avatars and photo fallbacks
People without a photo get their initials in Nimbus Roman on Rose Wash in Mulberry (`Avatar`); provider cards use the same treatment at card size with a faint folded peach motif. Never show a flat coloured block or "No photo available".

### Brand assets and iconography

The primary lockup pairs the folded peach with the lowercase wordmark. Use the reversed lockup on the Mulberry admin strip and the standalone peach for compact or illustrative placements. Keep “Peach Finder” in accessible names and metadata.

Interface icons share a 24 × 24 grid and 1.75 px rounded strokes. Use a 20–24 px icon with a visible label for core navigation and actions. The icon sprite and wordmarks live in `src/lib/assets/peach-fold/`. The manifest, app icons, and social image live in `static/`. The default social card gives way to the therapist’s photo when a profile has one.

### Navigation
- **Unread messages:** keep the visible destination label short. Show the count in the icon badge on mobile and announce the full unread count in the link's accessible name.
- **Sticky chrome:** reserve scroll clearance below sticky headers and above fixed tabs. Check that Tab and Shift+Tab keep content links and buttons visible on narrow screens.
- **One instance:** navigation is rendered once by the root layout; the active destination comes from the URL (`$lib/navigation`). Pages never place their own navigation or force a variant.
- **Mobile (primary surface):** a slim sticky brand header (Peach Fold wordmark centred, back chevron on detail pages) and a bottom tab bar, Warm Paper background: Search, Messages, Dashboard (providers), List practice (signed out), and Account — shown as "Sign in" when signed out. Favorites is **not** a V1 feature (no FRS requirement). Active tab: Mulberry icon + Label text; inactive: Muted Mulberry icon + Label text. Always icon + label together, never icon-only. Unread counts sit top-right of the icon, capped at "9+". The tab bar steps aside where a page owns the bottom edge (a conversation's composer, a profile's contact bar).
- **Desktop:** left-aligned top bar, Warm Ivory background, logo left, destinations, Account (or Sign in) right. Sign out lives on the Account page, not in primary navigation. No sidebar; this product is not a dashboard-density tool.

### Signature Component: Availability Pill
A small pill combining a 6px Leaf dot and the Label-weight text "Available now". The dot pulses twice on entry and stays still under `prefers-reduced-motion`. Place the pill at the top left of the photo on cards and profiles when the therapist is available. Keep the wording tied to the current status (FR-AVAIL-08).

## 6. Do's and Don'ts

### Do:
- **Do** lead every therapist card and profile with a real photo, first name, availability pill, and verified badge, in that order.
- **Do** use full-pill shapes (999px) for every interactive control; it is the product's signature shape.
- **Do** tint every shadow toward Mulberry or Ink; never a neutral gray drop shadow.
- **Do** pair every color-coded status (available, verified) with an icon and a text label.
- **Do** cap body text measure at 65-75ch and keep Nimbus Roman confined to Display/Headline sizes only.

### Don't:
- **Don't** use navy-and-gray dashboard styling, hero-metric tiles, or identical icon-card grids; this is a cold enterprise SaaS default this product explicitly rejects.
- **Don't** use clinical white-and-teal medical-portal styling; it reads sterile, not caring.
- **Don't** present therapists as dense spreadsheet/directory rows; every person gets a photo-forward card, never a table line.
- **Don't** use moody, dim, or intimate photography, lighting, or copy tone anywhere; every surface must read as licensed wellness services, never adjacent to anything else. This is a trust-and-safety requirement, not a style preference.
- **Don't** use `border-left`/`border-right` as a colored accent stripe on cards or list items.
- **Don't** use gradient text (`background-clip: text`) for emphasis; use weight or the Mulberry color instead.
- **Don't** add a booking calendar or date/time picker anywhere; V1 booking is messaging-only by product constraint.
- **Don't** use Dusty Rose (`#E7C4C8`) for small text or icons; it fails the 3:1 non-text contrast floor on Cream. Use Mulberry instead.

### Admin console exception
The consumer product is a single warm-light visual world — no dark theme. The **admin console** may invert Ink-on-paper for a thin identity strip (Peach Fold wordmark and Admin label) so staff can tell the internal surface from the public product at a glance. That strip uses Ink (a neutral), not a third semantic hue. Admin KPI tiles are a denser register, not a seeker-facing pattern; do not copy them onto consumer screens.
