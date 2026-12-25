---
title: DDD — US-BILL-07 — Losing a payment provider never costs me my listing
updated: 2026-12-23
---

# US-BILL-07 — Losing a payment provider never costs me my listing

**Epic:** Pay to be listed & featured (BILL) — `user-stories.md` §14
**Priority:** M

## 1. Story

As a provider, if the platform loses a payment provider I never get unpublished for it; as the platform, an admin can pause the lapse lifecycle while a rail is replaced.

## 2. Acceptance criteria

- While the billing holiday is on, nobody enters grace or is unpublished for non-payment; payments still land.
- When it ends, everyone overdue or in grace gets a full fresh grace period and dunning restarts from day 1.
- Turning it on and off is audit-logged; manual EFT keeps working with every PSP disabled.

## 3. Traces

FR-MONET-12, SR-AVL-06, FR-ADM-06, FR-ADM-08. Test cases TC-BILL-07a..d; E2E `e2e-billing-non-card-rails` step 7.

## 4. Build blueprint

**Primary LLD module:** `listing-billing` (`../../05-low-level-design/09-listing-billing/listing-billing-lld.md`) — §13.7 Billing holiday, plus the §3/§5/§6/§8/§10/§11 amendments dated 2026-12-23

Implement against that module's data model (§3 of its LLD doc), API contract, and domain-events sections; do not re-derive data shapes here — the LLD is the single source of truth for schema and contracts. Build tasks:

- [x] Backend: implement/extend the endpoint(s) and event publishers/subscribers this story requires, per the primary module's API-contract and domain-events sections.
- [x] Frontend: implement the surface(s) this story is user-visible on on the SvelteKit client, matching the interactive prototype (`06-ui-ux-design/prototypes/seeker-and-provider-prototype.html`) pixel-for-pixel on tokens and in spirit on interaction.
- [x] Tests: runnable Playwright spec(s) authored from the relevant `07-test-artifacts/05-playwright-spec-designs/*.spec-design.md` file(s) and the story-level test cases in `07-test-artifacts/03-test-cases/`; unit/integration coverage per `05-low-level-design/14-test-strategy/test-strategy.md`'s module-by-module matrix.

## 5. Visual & UX acceptance (mission-driven)

This delivery's driving mission is a top-10-app bar on visual look, premium feel, and flawless usability (see `00-foundations/frontend-design-system-implementation.ddd.md`). Every surface this story touches must satisfy, at minimum:

- **Token conformance** — only Terracotta Deep (`#B34625`, action/availability) and Verified Pine (`#2F5D50`, trust/verification) carry meaning (Two-Hue Rule, `DESIGN.md` §2); no status is color-only (Never-Color-Alone Rule); shadows tint toward Terracotta/Ink, never neutral gray (Warm Shadow Rule, `DESIGN.md` §4); Fraunces appears only at Display/Headline scale (One-Serif Rule, `DESIGN.md` §3); interactive controls are full-pill (999px) per `DESIGN.md` §5, with the documented exceptions (inputs 14px, cards 20px/14px nested).
- **Accessibility** — WCAG 2.2 AA (4.5:1 text / 3:1 UI), ≥44px touch targets at 360px, a visible Terracotta focus ring on every focusable element (never a bare browser outline, never `outline: none` with nothing replacing it), and `prefers-reduced-motion` respected wherever this story's surface animates (`PRODUCT.md` Accessibility & Inclusion; `DESIGN.md` §5 Signature Component).
- **Perceived performance** — skeleton/optimistic states on the loading path, never a bare spinner (FR-UX-05); no visible layout shift as photography/content resolves; server-rendered meaningful content pre-hydration where this surface is a first-load entry point (FR-UX-08).
- **Release gate** — enforced by `07-test-artifacts/05-playwright-spec-designs/e2e-visual-quality-design-system.spec-design.md` and, where this story affects a measured budget, `e2e-performance-and-perceived-quality.spec-design.md`. Both are live-stack-seeded designs (`stub_mode: forbidden`); the runnable `.spec.ts` is written at implementation time against this DDD.

## 6. Definition of Done

- All acceptance criteria in section 2 verified against the live-seeded stack (`seed-core` or the relevant seed pack) — no stubbed HTTP, no `page.route` interception, per this project's live-stack-seeded testing convention.
- Visual regression baseline captured/approved for every surface this story adds or changes; token-conformance and accessibility assertions above pass.
- `07-test-artifacts/04-traceability-matrix.md` row for US-BILL-03 cross-references this DDD (applied in the stage-9 traceability pass).

## 7. Implementation Notes

**Implemented 2026-12-23.** Config key `listing-billing.lapse_paused` (Admin → Platform config, "Billing holiday"). The hourly billing tick syncs `listing_billing.lapse_pause` with it (`infra/lapse-pause.ts`): turning it on opens a pause; turning it off closes it and, in the same transaction, re-arms a full grace for every listing in grace (`GraceEntered` reason `holiday_ended`, so dunning restarts). While paused the tick skips renewals, grace entry, unpublish and featuring lapse for non-payment; payments, reminders, stale-attempt checks and reconciliation continue. The admin Payments page shows when a holiday is on.

**Deviation:** synced by the billing tick rather than a `ConfigChanged` subscriber — one code path, self-healing after a missed event. Effect lag: config cache (≤ 5 min) + tick (≤ 1 h).

**Tests:** `prepaid-lifecycle.integration.test.ts` (TC-BILL-07a–c), `domain/renewal-plan.test.ts`; E2E `billing-non-card-rails.e2e.ts` (TC-BILL-07a/b). TC-BILL-07d (EFT with every PSP off) is covered by `payment-rails.integration.test.ts` plus `infra/payment-adapters.test.ts` (production build has no PSP fallback).
