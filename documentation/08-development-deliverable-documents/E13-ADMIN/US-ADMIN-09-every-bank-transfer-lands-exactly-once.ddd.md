---
title: DDD — US-ADMIN-09 — Every bank transfer lands exactly once
updated: 2026-12-23
---

# US-ADMIN-09 — Every bank transfer lands exactly once

> **Manual EFT launch amendment:** The [billing feature pack](../../10-feature-packs/01-billing/02-functional-specification.md) adds permanent references, safe exact auto-application, source-completeness certification, and reconciliation-aware lapse. The implementation notes below describe the previous admin-confirmation flow; use the pack's [acceptance matrix](../../10-feature-packs/01-billing/04-acceptance-and-operations.md) for the coordinated release.

**Epic:** Keep the platform honest (ADMIN) — `user-stories.md` §16
**Priority:** M

## 1. Story

As an admin, I want to import bank-statement lines, see suggested matches to EFT invoices by reference and amount, confirm them, work the exceptions, and record non-card refunds, so that a provider's transfer always counts and never counts twice.

## 2. Acceptance criteria

- Re-importing the same statement never creates duplicate lines; a line can be applied at most once.
- Exact reference + amount matches are suggested; everything else lands in an exceptions list that needs an admin decision with a reason.
- Overpayments become credit; underpayments are credited and the invoice stays open for the balance.
- A payment against an expired reference still counts once an admin applies it.
- Every apply, dismiss and refund record is audit-logged; nothing in this flow can unpublish or gate a profile.

## 3. Traces

FR-ADM-10, FR-MONET-11, FR-ADM-08, SR-SEC-08. Test cases TC-ADMIN-09a..i; E2E `e2e-billing-non-card-rails` steps 2–3.

## 4. Build blueprint

**Primary LLD module:** `listing-billing` (`../../05-low-level-design/09-listing-billing/listing-billing-lld.md`) — §13.4 Manual EFT and reconciliation, §8 admin endpoints, plus the §3/§5/§6/§8/§10/§11 amendments dated 2026-12-23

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

**Implemented 2026-12-23.** Admin console page `/admin/billing` ("Payments" tab): CSV upload or paste, a hand-entered line, matched list, "Needs a decision" list with the reason for each, apply (matched bill / bill by reference / provider credit — reason required unless it is the system's own match), dismiss (reason required), record refund (non-card bills only; bank transfer or credit), record credit payout, recently resolved. Server: `infra/eft-reconciliation.ts`, `infra/refunds.ts`; parsing and matching are pure domain code (`domain/statement-csv.ts`, `domain/statement-matching.ts`). Every action is audit-logged (`listing-billing.statement_imported`, `statement_line_added`, `eft_applied`, `eft_dismissed`, `refund_recorded`, `credit_paid_out`).

**Deviation:** the LLD's JSON admin endpoints were built as console page actions (as other admin workflows are); the behaviour and audit trail are the same.

**Tests:** `payment-rails.integration.test.ts` (TC-ADMIN-09a–e, g, h), `domain/statement-csv.test.ts`, `domain/statement-matching.test.ts`, `domain/eft-reference.test.ts`; E2E `billing-non-card-rails.e2e.ts`. TC-ADMIN-09i is covered by `testing/playwright/admin-billing-access.e2e.ts`: a guest, a provider, and an admin who entered only a password are all refused the page and its actions; a TOTP-verified admin reaches the same action (positive control).

**Follow-up 2026-12-23 — automated bank feed (TC-ADMIN-09j).** `POST /api/billing/bank-feed` (`routes/api/billing/bank-feed/+server.ts`, `infra/eft-reconciliation.ts#ingestBankFeed`, `infra/bank-feed-auth.ts`): HMAC-SHA256 timestamped signature with `BANK_FEED_SECRET`, off without it; lines join the same queue, keyed on the bank transaction id so feed and CSV never double up; admins still apply every line. Operator runbook: production deploy checklist §11. Tests: `refunds-and-bank-feed.integration.test.ts`, `infra/webhook-signature.test.ts`, `infra/bank-feed-auth.test.ts`.

