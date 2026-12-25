---
title: DDD — US-BILL-03 — Painless self-serve billing
updated: 2026-09-04
---

# US-BILL-03 — Painless self-serve billing

**Epic:** Pay to be listed & featured (BILL) — `user-stories.md` §14
**Priority:** M

## 1. Story

As a provider, I want to add/update a payment method, see the price before I buy, cancel renewal (staying live to period end), and get itemized receipts, so that billing never needs a support email.

## 2. Acceptance criteria

- Card capture is hosted/tokenized by the PSP — card data never touches Peach Finder (SAQ-A); price shown pre-purchase; billing history with itemized receipts.
- Cancel renewal keeps the listing live until the paid period ends.

## 3. Traces

FR-MONET-06, SR-INT-03, SR-PRIV-03.

## 4. Build blueprint

**Primary LLD module:** `listing-billing` (`../../05-low-level-design/09-listing-billing/listing-billing-lld.md`)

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
- No application code exists yet for this story; this document is the blueprint an implementer builds from, not the implementation.

## 7. Implementation Notes

**Approach (2026-09-06):** Implemented FR-MONET-06 self-serve billing on the simplified `listing_billing.listing` + new `listing_billing.invoice` tables (consistent with US-BILL-01/02 deviation — full `subscription` schema still deferred to US-BILL-04):

- Migration `0021_us_bill_03_self_serve_billing.sql` adds payment-method refs (`psp_customer_ref`, `psp_authorization_code`, `card_last4`, `card_brand`), renewal cancel fields (`cancel_at_period_end`, `current_period_ends_at`), and itemized `invoice` rows.
- Paystack gateway (`infra/paystack-gateway.ts`) when `PAYSTACK_SECRET_KEY` is set; `FakePaymentGateway` otherwise with hosted checkout at `/provider/billing/payment-method/hosted` (SAQ-A — card fields rejected at API boundary via `assertNoCardDataInBody`).
- Self-serve API: `POST /api/billing/payment-method` (init + `PUT` complete), `GET /api/billing/price`, `POST /api/billing/subscription/cancel-renewal`, `GET /api/billing/history` (cursor pagination).
- Provider UI: `/provider/billing` (payment method, prices-before-buy, cancel renewal, itemized history) + dashboard “Manage billing” link; notification deep links to `/provider/billing` now resolve.
- Dev helpers (ALLOW_DEV_HELPERS): `POST /api/dev/billing-paid-listing`, `POST /api/dev/billing-seed-invoices`, `POST /api/dev/billing-complete-fake-auth`.
- Tests: `domain/payment-method.test.ts`, `domain/invoice.test.ts`, `self-serve-billing.integration.test.ts`, `testing/playwright/billing-self-serve.e2e.ts` (TC-BILL-03a..d, axe on billing page).

**Deviations:** Featuring purchase (`POST /api/billing/featuring`) deferred to US-BILL-05. Webhook/daily-job lifecycle remains US-BILL-04 scope. `psp_authorization_code` stored for renewal initiation in US-BILL-04 but not exposed in provider serializers.

**Follow-up 2026-12-23 — refunds (TC-BILL-03e/f).** Saving a card queues a refund of the R1 authorization charge (`infra/authorization-refunds.ts`, migration `0018_card_authorization_refunds.sql`); the billing tick sends it with our own refund reference, looks it up after a lost response instead of re-sending, retries with backoff, and marks a refusal failed and audited. Paystack `refund.processed` webhooks close those requests and record dashboard refunds on invoices (`infra/refunds.ts#recordPspInvoiceRefund`). In production the Paystack webhook route accepts only Paystack's published source addresses (`infra/paystack-webhook-source.ts`). Tests: `refunds-and-bank-feed.integration.test.ts`, `infra/paystack-gateway.test.ts`, `infra/paystack-webhook-source.test.ts`, `domain/retry-backoff.test.ts`.

