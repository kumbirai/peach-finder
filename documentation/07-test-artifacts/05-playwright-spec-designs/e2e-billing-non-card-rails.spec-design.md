---
title: E2E Spec Design — Billing Non-Card Rails
updated: 2026-12-23
---

# E2E-6b — Billing: prepaid top-ups on every rail → reconciliation → billing holiday

> The [manual EFT launch target](#manual-eft-launch-target) defines the new release journey. The existing journey below documents the earlier EFT baseline and coverage for the other rails.

## Document control

| Field | Value |
|---|---|
| execution | live-stack-seeded |
| stub_mode | forbidden (no `page.route`; the voucher, open-banking and Paystack adapters run as the app's own fakes, selected by absent credentials — the same pattern as the existing fake PSP) |
| seed_pack | `seed-billing` (+ prepaid-mode providers, an EFT bank-details config, a fake voucher batch) |
| Traces | US-BILL-06, US-BILL-07, US-ADMIN-09; FR-MONET-10..12, FR-ADM-10, SR-INT-08 |

## Journey

1. Prepaid `free_listed` provider opens billing → only the enabled rails are shown; starts a **manual EFT** top-up → reference, amount, bank details visible.
2. Admin imports a CSV containing that reference and amount (plus one duplicate line and one unreferenced line) → one suggestion, one exception, duplicate skipped; admin applies the suggestion → provider is `paid_listed`.
3. Admin imports the same CSV again → nothing new; applying the same line again → 409.
4. Second provider (unpublished) redeems a **voucher** worth more than the price on a full-value fake issuer → republished immediately; credit balance shown.
5. Advance the second provider to period end → daily job pays the renewal from credit; no grace.
6. Third provider pays by **Paystack EFT** (fake) → webhook replayed twice → one paid invoice.
7. Admin switches the **billing holiday** on; advance past several grace ends → nobody unpublished. Switch it off → in-grace providers show a fresh 7-day grace.

## Key assertions

- Every payment, on every rail, produces exactly one paid invoice, one state transition, one audit entry — replays and re-imports are no-ops (stop-the-line class, `01-test-strategy.md` §7).
- Voucher PINs never appear in network responses, rendered HTML, or the DB.
- Grace copy for prepaid providers says "top up", never "card failed"; no moderation-toned copy anywhere.
- Reconciliation actions never unpublish, gate or queue a profile.

## Out of scope for this design

Real issuer / open-banking APIs (contract-dependent; adapter contract tests cover them once credentials exist). Card renewal (covered by `e2e-billing-lifecycle`).

## Manual EFT launch target

The feature pack’s [dedicated manual EFT Playwright design](../../10-feature-packs/01-billing/07-test-artifacts/03-playwright-designs/manual-eft-release.spec-design.md) covers the coordinated release against a live stack. Use `seed-billing` for both designs and retain the voucher, hosted EFT and platform-wide billing holiday coverage above.
