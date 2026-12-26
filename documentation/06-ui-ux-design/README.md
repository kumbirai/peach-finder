---
title: Peach Finder — UI/UX Design & Prototypes
updated: 2026-12-23
---

# UI/UX Design & Prototypes

The live app uses **Peach Fold**, the selected Peach Studio identity. The visual source of truth is [DESIGN.md](../../DESIGN.md). The prototype below records the original interaction design and uses the previous visual theme.

## 1. Document Control

| Field | Value |
|---|---|
| Product | Peach Finder |
| Document | UI/UX Design System & Interactive Prototype |
| Owner | Kumbirai (kumbirai@gmail.com) |
| Upstream | BRD §6.1, §7.8–7.9 (BR-22, BR-23, BR-24); FRS §4 (ACC), §6 (SRCH), §7 (PROF), §8 (MSG), §10 (TRUST), §11 (ADM), §12 (ANLY), §15 (UX); LLD `01-identity-and-access`, `07-trust-and-safety`, `08-moderation-admin` |
| Design system source | `/PRODUCT.md`, `/DESIGN.md`, `/.impeccable/design.json` (repo root) |
| Prototype | `prototypes/seeker-and-provider-prototype.html` |
| Status | Living document — updated in place |

**What this document is:** the design system (visual language, tokens, component rules) and an interactive, self-contained HTML prototype covering the primary seeker journey (discover → profile → message), a provider dashboard, a provider onboarding wizard, an identity-verification submission flow, and an admin console (identity queue, reports queue, account lookup). It is the first visual pass following the completed BRD → FRS → SRS → user stories → HLD → LLD chain; no application code exists yet, so this prototype is the reference the eventual frontend implementation should match pixel-for-pixel on tokens and match in spirit on interaction.

---

## 2. Where things live

| What | Where |
|---|---|
| Strategic brand/product brief (users, purpose, anti-references, principles) | `/PRODUCT.md` |
| Visual design system (colors, type, elevation, components, do's/don'ts) | `/DESIGN.md` |
| Machine-readable tokens + component HTML/CSS snippets | `/.impeccable/design.json` |
| Interactive prototype (open directly in any browser, no build step) | `documentation/06-ui-ux-design/prototypes/seeker-and-provider-prototype.html` |

The prototype is a single self-contained HTML file (fonts embedded as base64, no external requests, no build tooling) — open it directly in a browser. It uses a demo-only "Prototype: Seeker / Provider / Admin" switch in the top bar (wraps to its own row below 480px rather than disappearing, since Admin has no other entry point in the demo) to jump between the three personas; that switch is not part of the real product chrome. Within the Provider persona, the dashboard's "Continue setup" button opens the onboarding wizard (resuming at the first incomplete step, not always step 1) and "Get verified" opens the identity-verification sub-flow.

## 3. Design direction

**North star: "The Trusted Concierge."** Full rationale is in `/PRODUCT.md` and `/DESIGN.md`; summary:

- **Palette:** warm cream/paper neutrals (never stark white), one confident Terracotta accent for action and availability, a deep Pine green for trust and verification. A fourth neutral tint (Blush Sand) carries badge and hover surfaces. This was chosen over the cold navy-and-gray or clinical white-and-teal defaults common to both enterprise SaaS and medical-portal products — competitive research (Apollo, Clay, Linear, Airbnb-adjacent consumer-wellness apps) consistently pointed at warm neutrals plus a single deliberate accent as the antidote to both.
- **Typography:** Fraunces (warm editorial serif) for display/headline text only; Plus Jakarta Sans (geometric-humanist) for everything else. Confined per the "One-Serif Rule" in `DESIGN.md` so the interface stays fast to scan.
- **Accessibility:** every color pair in the palette was checked against WCAG AA (4.5:1 text, 3:1 UI) before being committed to `DESIGN.md`; see that file's Colors section for the actual ratios. Availability and verification are never color-only — always icon + text label.
- **The Two-Hue Rule:** only Terracotta (action/availability) and Pine (trust/verification) carry meaning. "Featured" placement (FR-SRCH-08) deliberately does **not** get a third hue — it renders as a neutral ink-on-paper label so it can never be confused with a trust or availability signal.

## 4. What the prototype demonstrates, and why it looks the way it does

- **Discover screen** (FR-SRCH-01–11): functional free-text search, fast filters for price, language, rating, verification, and service type, plus availability-first ordering. Results are explicitly split into an "N available now" group and a "More therapists nearby" group below a divider, matching FR-SRCH-01. Cards show starting price (FR-SRCH-11), unclipped trust badges, rating, distance, and response time. A demo control exercises the designed empty state.
- **Trust badges** (FR-TRUST-01): exactly two, independently earned — **Identity verified** and **Active this week** — never combined into one signal and never implied by each other. The mock data deliberately includes providers with only one badge, or neither, to avoid implying badges are universal. Cards and profiles use the exact FRS strings.
- **Therapist profile** (FR-PROF-01–12): photo gallery, availability with recency phrasing, independently rendered trust badges, online status, services with per-service pricing, languages, reviews, share, one-tap profile safety actions, phone reveal, and sticky Call plus Message actions. Every result card now opens the matching provider content instead of a single fixed profile.
- **Messaging** (FR-MSG-01–09): thread view with quick-reply prompts that insert editable plain text (never structured booking data, per the no-calendar constraint; incall-only copy). Report and confirmed-block actions are reachable from the thread header in one tap.
- **Provider dashboard**: one-tap availability toggle (FR-AVAIL-01/02), expiry and active-badge transparency (FR-AVAIL-07), a guided profile-completeness checklist that opens the relevant editor step (FR-UX-07), and the exact FR-ANLY-01 metric set with 7/30-day ranges.
- **Provider onboarding wizard** (FR-UX-07): a six-step stepper — photos → intro → services → languages → area → publish — matching the exact order in the FRS. Resumable: the dashboard's "Continue setup" jumps to the first step not yet marked done, not back to step 1. The publish step is a read-only review, and its tip states plainly that publishing is immediate with no review step (FR-PROF-02/FR-ACC-04).
- **Identity verification sub-flow** (FR-TRUST-02): a separate, optional entry point from the dashboard (not part of the onboarding checklist, since verification gates the badge, never the profile).
- **Admin console** (partial FR-ADM): denser treatment of the same tokens — a dark `peach·finder Admin` strip (DESIGN.md admin-console exception: Ink neutral, not a third hue). Built: identity queue, reports queue, account lookup, KPI row (FR-ADM-01..04, 07, 09). Not built: config editor (FR-ADM-06), moderation-action picker (FR-ADM-05), audit-log viewer (FR-ADM-08).

## 5. Known gaps / next steps

Scoped out of this pass, flagged here rather than silently omitted:

- "Preview as seeker" mode on the provider's own profile (FR-PROF-12).
- Platform configuration editor (FR-ADM-06: free-period length, availability auto-expiry, highly-rated threshold, response-time window, service-tag vocabulary, pricing, search lexicon) — the admin console's identity queue, reports queue, and account lookup are built; the config editor and the tag-vocabulary-proposal review surface are not.
- The moderation-action picker itself (remove photo / remove review / unpublish / suspend / revoke badge) — the reports queue's "Take action" button surfaces what it will do but doesn't yet present the actual picker (FR-ADM-05).
- Audit-log viewer (FR-ADM-08).
- Natural-language search parsing (FR-SRCH-02/05) is represented as a plain text input with static filter chips; the transparent NL-to-filter-chip translation behavior isn't wired up.
- Full value-picker sheets for price range, all configured languages, and arbitrary minimum rating (FR-SRCH-04); the prototype currently demonstrates the behavior with fast preset chips. Empty-state one-tap per-filter relaxation (FR-SRCH-10) remains represented by the all-filter reset.
- Anonymous-to-signed-in continuity screen (FR-UX-06 / FR-ACC-05) — the single-screen sign-up interruption on the contact path.
- Report/block entry points on individual reviews and photos (FR-TRUST-07/08); profile and message-thread entry points are built.
- Provider phone-visibility *setting* (FR-PROF-08) and unpublish control (FR-PROF-09); seeker-facing phone reveal, Sticky Call, share/copy link, and online status are built.
- Error and skeleton states (FR-UX-05); destructive blocking now includes an inline confirmation step.
- Safety-information page and badge tap explanation (FR-TRUST-09).
- Real photography is obviously absent; all photo surfaces use a clearly labeled placeholder treatment rather than fabricated or stock images of people.
- No consumer dark theme: `DESIGN.md` commits to a single warm-light visual world; the admin Ink strip is a documented internal-surface exception, not a product dark mode.

## 6. Adopted UX rules — pre-release UX/UI audit (2026-12)

The December 2026 pre-release audit (36 findings) was worked through in the app. The rules below are what the product now does, so treat them as design requirements: a regression against one is a defect. Audit finding numbers are in brackets. Tokens refer to the Peach Fold system in `/DESIGN.md`. Functional changes are specified where they belong and only cross-referenced here: FR-PROF-06, FR-PROF-14, FR-MSG-06, FR-ADM-03, FR-ADM-03a and FR-ADM-05 in the FRS, with matching acceptance criteria in US-VIEW-01/02, US-ACC-02, US-MSG-04 and US-ADMIN-03/04.

### 6.1 Discovery and area pages

- **Open filters never overlap the area control** [#1]. On mobile the Filters disclosure uses the shared `Disclosure` component, and its panel spans the full row below "Near me / Choose area" with no horizontal overflow at 390px.
- **Never lead with a negative** [#3]. When nobody in the results is available, there is no "No therapists are available" banner. One positive line ("Explore therapists and send a message to arrange a time.") sits above the grid, titled "Therapists near {area}" when results are nearby, otherwise "Therapists". This holds on the homepage and on area pages alike (US-DISC-01 "never apologises").
- **Area copy makes no supply claim** [#20], such as "hundreds of therapists". It invites the seeker to explore instead.
- **Location controls look like controls** [#36]. "Near me" and "Choose area" are Paper pills with a divider outline. Hero copy says "right now" on every viewport. The compact search hint reads "Search by service or need".

### 6.2 Cards, badges and activity

- **Badges follow the badge spec** [#4]. Identity verified: pill, Mulberry (Ink) fill, Paper text, shield icon. Active this week: transparent fill, 1px Stone outline, clock icon. The two never look alike.
- **No reserved badge slot** [#9]. A card with no status badge collapses the space rather than leaving a gap. A card that isn't available shows either "Active this week" or "Away right now", never both.
- **One activity scale** [#34]: "Active today" → "Active this week" → no label (FR-PROF-06).
- **One primary per surface** [#35]. Card Message buttons use the secondary style, and the whole card is the click target. On the dashboard the availability toggle is the only primary button, so "Edit profile" is secondary.

### 6.3 Profile

- **Desktop hero is a portrait** [#8]. At desktop widths the layout has three columns: a 4:5 photo column (about 19–25rem), the content, and the contact card. The photo is never a wide crop that cuts off the face.
- **Contact card** [#13] is titled "Contact {name}", is sticky (`top: 96px`), and does not repeat header facts.
- **Photo viewer** [#22]: the hero is a button that opens a modal `<dialog>` (FR-PROF-14).

### 6.4 Accounts and provider registration

- **Sign-up copy fits the flow** [#6]. "Welcome back." appears in sign-in mode only.
- **Registration validates in-product** [#7]. The form is `novalidate`, and all field errors (area included) return together as field-level helper text, never as native browser bubbles.
- **Registration sells the listing** [#21]. Three benefit points sit above the form: nearby client messages, a free listing period with visible pricing and cancel-anytime, and the exact address never shown.
- **Page titles use Headline scale** [#11]; Display is reserved for the home hero, area-landing H1s and the profile name. Legal, support, auth and provider pages use Headline.

### 6.5 Messaging

- **Composer gutter** [#2]. The mobile composer keeps the standard side gutter and safe-area padding.
- **Compact desktop send** [#32]. Send sits inline beside the textarea; ⌘/Ctrl+Enter sends.
- **Inbox scale and states** [#5, #10, #17]. These follow FR-MSG-06: 30 threads per page, All/Unread, name search, a preview line or "No messages yet", distinct unread rows, the empty-thread invitation, and the unread badge on Messages only.
- **Signed-out Messages** [#36]: "Sign in" is the primary action and "Browse therapists" the secondary.
- **Standard footer everywhere** [#33], including the compose page; the Safety link always shows.

### 6.6 Provider dashboard, edit and billing

- **Analytics tiles show one secondary line** [#16]: the trend when there is enough data, otherwise the privacy note, never both. Availability activity reads "Availability set or renewed in the last 7 days" rather than an implausible count.
- **Featuring status is one state-specific sentence** [#15]. "✓ Featuring active", "Active until {date}.", then either "Renews at {price}/month unless cancelled." or "Add a payment method to keep featuring after this period…". The helper text goes under the button.
- **No border-left accent stripes** [#18] on any surface (reviews, billing, admin). Callouts separate by tonal surface (`/DESIGN.md` §4 Elevation), not a coloured edge.
- **Edit profile** [#14, #36] starts with "← Back to dashboard". The header states which fields save on change and which need Save. Textarea text is Mulberry ink on Paper.
- **Availability toggle** [#24]: see provider-availability LLD §7.3 (disabled while saving, no stale expiry, correlation-ID logging).
- **Destructive actions use the danger style** [#31]. This applies to "Confirm block", "Remove review", "Yes, hide my profile" and the dashboard's hide link, with their confirmation steps kept.

**Manual EFT launch:** Billing setup stays optional during publication. Show current cover, the next two actual anniversary dates, and itemized bridge and following-month amounts before confirmation. On the billing page, provide separate mobile copy controls for account number, permanent reference and remaining transfer amount. Show the initiation recommendation, due date and cover separately. Distinguish payment requested, bank credit awaiting confirmation, part-paid, paid through a date, grace, reconciliation hold and unpublished. See [BIL-F05–18 and BIL-F24–27](../10-feature-packs/01-billing/01-functional-requirements-specification/manual-eft-billing-frs.md).

### 6.7 Admin console

- **Reports queue** [#25] follows FR-ADM-03/03a: cases, a scannable collapsed row, an overdue count in the header, the shared `AdminSelect` for reason and order, and bulk dismiss with a review-then-confirm step.
- **Moderation** [#26] follows FR-ADM-05: target search and preview, and Record action disabled until a target and a reason exist.
- **Identity queue** [#27] uses the `Avatar` initials fallback. "View submitted documents" is a secondary button. A document error renders inside the affected case, not at the page top.
- **Platform config** [#28]. "Copy key" is an icon button with a visually hidden label. The save bar names what is pending ("N unsaved changes to billing and platform settings").
- **Shared select** [#19]. Admin selects use `AdminSelect`, which carries `aria-invalid` and `aria-describedby` for field errors.
- **Report form** [#36]. While no reason is chosen, the form says "Choose a reason to continue."

**Manual EFT launch:** Show the last certified posting date and source account, import errors, unresolved credits, and affected listing holds. Show the bank evidence and candidate obligation before an admin records an exception decision or certifies a batch. See [BIL-F28–29](../10-feature-packs/01-billing/01-functional-requirements-specification/manual-eft-billing-frs.md#7-admin-security-and-reporting).

### 6.8 Not adopted or partly adopted (still open)

- [#14] There is no single save model per page yet. Edit profile still mixes save-on-change and explicit Save, and only the copy now explains which is which.
- [#29] Seed hygiene is only partly addressed. The dual-role fixture's intro reads as real copy, but `seed-core` photos are still shared and e2e fixtures still load into dev data.
- [#30] Recent notifications show 3 items before "View all", but repeats are not grouped ("5 reports received").
- [#36] The provider-reviews "› Reply" toggle is not yet a `Disclosure`. Preview-as-seeker still shows two identical columns when phone visibility makes them equal.
