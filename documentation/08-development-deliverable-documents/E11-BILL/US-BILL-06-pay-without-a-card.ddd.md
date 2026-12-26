---
title: DDD — US-BILL-06 — Pay without a card
updated: 2026-12-23
---

# US-BILL-06 — Pay without a card

> The [manual EFT requirements](../../10-feature-packs/01-billing/01-functional-requirements-specification/manual-eft-billing-frs.md), [LLD](../../10-feature-packs/01-billing/05-technical-design-documents/shared/manual-eft-billing-lld.md) and [acceptance cases](../../10-feature-packs/01-billing/07-test-artifacts/02-test-cases/manual-eft-billing.md) govern the coordinated release. The checked implementation notes below cover the earlier flow.

**Epic:** Pay to be listed & featured (BILL) — `user-stories.md` §14
**Priority:** M

## 1. Story

As a provider who doesn't have — or doesn't want to use — a card, I want to pay my listing or featuring for a month by instant EFT, Capitec Pay, a voucher (1Voucher, OTT, BluVoucher) or a plain bank transfer, so that a card is never the price of being listed.

## 2. Acceptance criteria

- The billing page offers every rail enabled in platform config; a disabled rail is not shown and is rejected server-side.
- Each top-up buys exactly one month at the configured price; paying early never loses days.
- Manual EFT shows a unique reference, the amount and the bank details, with an honest "up to 2 business days" note; no proof-of-payment upload.
- A voucher worth more than the price leaves account credit (when the issuer can't redeem part of it), shown on the billing page and applied automatically next time.
- Prepaid listings get a "top up due" reminder before the period ends; if not topped up, the normal grace lifecycle runs with "top up" copy, never "your card failed".
- A non-card payment republishes an unpublished listing immediately, exactly like a card payment — no review step.
- Voucher PINs never appear in logs or storage; repeated wrong PINs are throttled.

## 3. Traces

FR-MONET-01, FR-MONET-06, FR-MONET-10, FR-MONET-11, SR-INT-08, SR-SEC-10; HLD-DEC-13. Test cases TC-BILL-06a..n; E2E `e2e-billing-non-card-rails`.

## 4. Build blueprint

**Primary LLD module:** `listing-billing` (`../../05-low-level-design/09-listing-billing/listing-billing-lld.md`) — §13 Payment rails & prepaid mode, plus the §3/§5/§6/§8/§10/§11 amendments dated 2026-12-23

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

**Implemented 2026-12-23.**

- **Migration** `drizzle/migrations/0017_billing_payment_rails.sql` (idempotent; re-run tested): `psp_customer_email` (backfilled from the owner's account email for cards saved earlier); invoice `rail`, `payment_reference`, `amount_paid_cents`, `refunded_cents`, `attempt_started_at`, `void` status, one-open-bill-per-line-item index; `processed_payment_events (source, external_id)` replacing `processed_webhooks` (rows copied); `credit_entry`, `eft_statement_line`, `voucher_redemption`, `lapse_pause`, `top_up_reminder`; dunning ledger re-keyed per grace period; default config rows for the eleven new keys.
- **Core:** `infra/record-payment.ts` is the single landing function for every rail (claim → allocate → credit overflow → transition). Domain: `payment-rails`, `payment-allocation`, `eft-reference`, `renewal-plan`, `voucher-pin`, `statement-csv`, `statement-matching`, `credit`, `payment-outcomes`.
- **Rails:** card (`infra/card-charges.ts`, synchronous `charge_authorization`, unknown outcomes resolved by verify before any re-charge), Paystack EFT / Capitec Pay and open banking (hosted checkout + `/provider/billing/top-up/complete` verify + webhooks), vouchers (`infra/top-ups.ts#redeemVoucher`), manual EFT (reference + admin reconciliation, US-ADMIN-09). Offered = enabled in config ∩ operational in this deployment (`infra/rails-availability.ts`).
- **API:** `POST /api/billing/top-ups`, `POST /api/billing/top-ups/:invoiceId/voucher`, `GET /api/billing/rails`, `DELETE /api/billing/payment-method`, `POST /api/billing/featuring { rail }`, `POST /api/billing/webhooks/open-banking`.
- **UI:** `$lib/components/provider/TopUpPanel.svelte` (rail picker, EFT instructions with copy button, voucher form) on `/provider/billing` for overdue and prepaid listings and for featuring; credit balance; remove card; rail label in history.
- **Notifications:** reason-aware grace copy, prepaid dunning wording, `TopUpDueSoon` (`billing_top_up_due`, essential), `CreditChanged` notice.
- **Card-path defects fixed on the way:** charges were sent at 100× the price; `email` carried the Paystack customer code; the webhook parser required a top-level id Paystack does not send and divided amounts by 100; the gateway factory fell back to the fake PSP in production; a cancelled renewal was still charged; the dunning ledger stopped a second grace period being reminded.

**Deviations from the original plan:** renewal mode is derived from the saved card (no column); EFT bank details are five scalar config keys and manual EFT is off by default until they are filled in; voucher throttling counts attempts, not failures; a late payment on a closed bill becomes credit (and pays an overdue month at once) instead of re-opening the bill; voucher and open-banking adapters exist only as dev/test fakes — those rails are not operational in production until real adapters ship (billing LLD §12 Q5, Q6, Q12).

**Tests:** unit — `domain/*.test.ts` (EFT reference typo/transposition detection, allocation, statement CSV parsing and matching, renewal plan, PIN handling, rails), `infra/paystack-gateway.test.ts`, `infra/payment-adapters.test.ts`, `infra/webhook-signature.test.ts`, `infra/psp-reference.test.ts`; integration — `payment-rails.integration.test.ts`, `prepaid-lifecycle.integration.test.ts`, `featuring.integration.test.ts`, `billing-lifecycle.integration.test.ts`; E2E — `testing/playwright/billing-non-card-rails.e2e.ts`.

## Manual EFT build and rollout sequence

The [billing feature-pack DDD index](../../10-feature-packs/01-billing/08-development-deliverable-documents/README.md) defines the six build slices and dependency order for the coordinated rollout. Pair with [US-ADMIN-09](../E13-ADMIN/US-ADMIN-09-every-bank-transfer-lands-exactly-once.ddd.md) and record evidence against the [release gates](../../10-feature-packs/01-billing/09-deployment-operational-documents/manual-eft-billing-runbook.md#release-and-rollback-gates).
