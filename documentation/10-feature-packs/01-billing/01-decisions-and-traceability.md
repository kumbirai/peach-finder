# Manual EFT billing — decisions and traceability

**Status:** Design baseline for the coordinated feature pack; implementation is not implied.
**Source of truth:** [Business requirements](00-business-requirements/billing-business-requirements.md). This pack governs manual EFT launch behavior where the older FRS, LLD, stories, tests, or UI differ.

## Open-question disposition

There are **no unresolved product-design questions blocking specification**. The decisions below resolve the gaps found in the business requirements against the existing documentation and code. Deployment still requires the platform's actual bank beneficiary, listing price, grace configuration, and an authorized statement source; these are operational inputs, not rules to invent in documentation.

| ID | Question or conflict | Decision | Trace |
|---|---|---|---|
| BIL-D01 | Invoice-specific reference and expiry in the current LLD/code | One permanent, unique, check-digited reference per provider billing account. Prior invoice references remain non-reassigned aliases. Never use expiry to reject incoming money. | BR §8; FR-MONET-10; LLD §13.4 |
| BIL-D02 | FRS says every prepaid top-up buys exactly one month | A date-change purchase is one invoice with a prorated bridge and one following month. Ordinary renewals stay one month. | BR §1, §7; FR-MONET-09 |
| BIL-D03 | Which day is the default, especially 29–31? | Start with the free or current paid cover end. Map 29–31 to “last day” after the first paid interval and show the next two actual dates before purchase. | BR §6.3 |
| BIL-D04 | How long is a quote binding? | A confirmed change creates a persisted commitment for one coverage boundary. Its locked price and intervals survive later config changes. Replace/cancel only before issue; an issued invoice is immutable. No arbitrary silent quote expiry. | BR §6.3, §7.1 |
| BIL-D05 | When does cover start after actual lapse? | At confirmed allocation, never at the earlier bank posting date or during unpublished time. Any late money on a closed invoice is credit toward the new obligation. | BR §6.3, §7.3 |
| BIL-D06 | Does choosing a day change card or featuring billing? | No. Choice affects listing manual EFT. Explicit rail migration must settle or cancel an in-flight card attempt before an EFT obligation is issued. Featuring stays separate. | BR §5, §6.3 |
| BIL-D07 | Can a valid reference alone pay an invoice automatically? | Only a bank-confirmed credit with one unambiguous provider, one oldest eligible invoice, and exact remaining amount. Partial, excess, alias, conflict, or uncertain identity goes to review. | BR §7.3, §10 |
| BIL-D08 | What proves reconciliation is current enough to lapse? | A successful, complete source batch certifies the bank account and through-date covering the grace deadline. Manual entry and feed heartbeat do not certify coverage. Candidate or unresolved exception holds lapse. | BR §9.4 |
| BIL-D09 | Can credit purchase a cancelled renewal? | No. Cancellation preserves cover and credit until the provider explicitly renews or an authorized refund is recorded. | BR §9.6 |
| BIL-D10 | How to handle bank-line identity without a transaction ID? | Preserve source account, source file/batch, row identity, and an operator-verifiable bank fingerprint; do not equate two identical-looking credits without evidence. Ambiguous duplicates remain in review. | BR §7.3, §10 |

## Requirements to delivery map

| Business outcome | Functional contract | Technical design | Verification |
|---|---|---|---|
| Publish without billing choice; free period unchanged | [FS §2](02-functional-specification.md) | [TD §2–3](03-technical-design.md) | [AC 1–3](04-acceptance-and-operations.md) |
| Permanent reference, reusable instructions | FS §3, §6 | TD §3–5 | AC 4–6 |
| Day selection, locked combined quote, fair coverage | FS §2–4 | TD §3–4 | AC 7–13 |
| Credit, partial/excess/late payment | FS §5 | TD §4–5 | AC 14–19 |
| Reconciliation-aware grace and recovery | FS §5–7 | TD §5–6 | AC 20–25 |
| Admin, audit, metrics, release | FS §7–8 | TD §6–8 | AC 26–30 and operational gates |

## Alignment work required before release

1. Amend FRS FR-MONET-01/04/06/09–12 and FR-ADM-10; SRS SR-INT-08/SR-APP-12; HLD billing flows; billing LLD §3–13; and E11/E13 user stories to point to this pack. Remove the old one-month-only and per-invoice-reference assertions for manual EFT.
2. Revise billing test cases, Playwright designs, traceability matrix, provider copy, and production checklist. Existing `US-BILL-06` and `US-ADMIN-09` checkboxes describe the previous implementation and are not evidence of this pack's completion.
3. Implement the database, API, lifecycle, reconciliation, and UI changes in [the technical design](03-technical-design.md); run the [release gates](04-acceptance-and-operations.md) before enabling manual EFT in production.

The current code still attaches `payment_reference` to an invoice, expires open EFT invoices, requires admin application of every statement line, and lacks persisted anniversary/quote and source-completeness data. These are known implementation gaps, not optional variants of this specification.
