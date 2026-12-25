# Manual EFT billing — acceptance and operations

**Status:** Release contract. **Requirement IDs:** [BIL-F01–F33](02-functional-specification.md). Test against the live Postgres-backed application with a controlled, authenticated bank source; fake PSPs are irrelevant to manual EFT.

## Acceptance matrix

| ID | Given / action | Required evidence |
|---|---|---|
| AC 1 | New provider publishes with no day selection | Publication succeeds, free period starts once, exact end shown, no day-choice gate. |
| AC 2 | Re-register verified number used for a trial | Billing continuity resumes; no second free period. |
| AC 3 | Default cover ends on 29, 30, or 31 | First paid month has no bridge; later boundaries use each month's actual last day, including February/leap year. |
| AC 4 | Create and revisit EFT instructions and renew next month | Same permanent reference and bank beneficiary appear on billing page, invoice, notice, receipt; amount/period change only as appropriate. |
| AC 5 | Backfilled old invoice reference arrives | Alias maps to original provider, applies/credits once, provider sees permanent reference for next payment. |
| AC 6 | Reference is mistyped, unknown, multiple, or belongs to closed account | No automatic entitlement; line is held for reasoned admin resolution/refund. |
| AC 7 | Select each valid day kind during trial | Trial end unchanged; preview lists two actual dates, precise intervals, total, and payment timing. |
| AC 8 | R300 cover ends 20 Jan 10:00 SAST; choose 1st | Bridge R116.13, full month R300, one R416.13 invoice, cover through 1 Mar 10:00 after confirmation. |
| AC 9 | Select same local day as current end | Zero bridge, one normal-month amount. |
| AC 10 | Select earlier day that makes bridge near a full month | Nearly two months' price is plainly shown and must be confirmed; no paid days lost. |
| AC 11 | Confirm quote, then admin changes price before issue | Issued bridge/full-month lines equal confirmed quote; subsequent ordinary renewal uses new issue-time price. |
| AC 12 | Race quote replacement against invoice issue | One immutable invoice for the boundary; stale action returns conflict and current quote. |
| AC 13 | Change day with open/unpaid invoice or in-flight card charge | Existing balance/attempt resolved first; no overlapping interval or double charge; featuring schedule unchanged. |
| AC 14 | Pay an ordinary renewal early | Next month starts at current cover end; no lost days, no duplicate grant on retry. |
| AC 15 | Import exact EFT credit with permanent reference | One oldest eligible obligation settles automatically; coverage, receipt, notification, and audit agree. |
| AC 16 | Import less/more than remaining due | Admin review; partial amount leaves visible balance; excess after settlement becomes credit. |
| AC 17 | Send two separate equal credits; reimport overlapping statement/feed | Both distinct credits counted, same bank transaction counted once, possible duplicate without ID reviewed. |
| AC 18 | Credit exists before invoice issue | Oldest listing obligation uses credit first; payable transfer amount and receipt show gross/credit/net; featuring follows. |
| AC 19 | Cancel renewal, then receive EFT | Paid cover remains; no new invoice or credit auto-spend; money remains refundable credit pending explicit action. |
| AC 20 | Trial/paid cover ends unpaid | Listing stays live in configured grace; messages identify EFT state and outstanding amount. |
| AC 21 | Grace deadline passes with stale/partial statement source | Audited hold, admin alert, no auto-unpublish or false paid status. |
| AC 22 | Certified batch covers deadline but related candidate/exception remains | Hold persists until resolved; only then rerun lapse predicate. |
| AC 23 | Certified complete through deadline, no candidate, grace expired | One audited non-payment lapse; repeated job does not duplicate it. |
| AC 24 | Pay during grace versus after actual lapse | During grace buys original continuous intervals; after lapse new cover starts at allocation instant, excludes unpublished gap, and republish follows full settlement. |
| AC 25 | Billing holiday starts and ends | No non-payment lapse while active; overdue listings get full fresh grace on end; reconciliation/payment continues. |
| AC 26 | Bank-beneficiary change | Authorized, audited, versioned effective date; provider instructions/notices agree and warn before use. |
| AC 27 | Bank import has malformed rows or uncertain date range | Batch cannot certify completeness; errors visible; no erroneous lapse. |
| AC 28 | Admin applies, dismisses, refunds, or pays out credit | Role/TOTP enforced, reason and financial evidence retained, ledger reconciles exactly. |
| AC 29 | Public analytics/notifications are inspected | No reference, full bank narrative, or individual payment information leaks; aggregate metrics remain available. |
| AC 30 | Disable all PSP rails | Manual EFT quote, instruction, statement import, settlement, and renewal still work end to end. |

Automate pure calendar/proration/reference and state-transition cases as unit tests; concurrency, migration, ledger, holiday, and watermark behavior as integration tests; and owner/admin mobile flows as live-stack Playwright tests. Use a clock and source batches with deterministic dates. Test weekends, observed South African public holidays, February in leap and non-leap years, month end, price edit, duplicate feed/CSV delivery, manual line then import, and a delayed bank import. Assert database ledger totals and outbox count, not only screen text.

## Daily reconciliation runbook

1. Each South African business day, obtain the complete bank source for the configured beneficiary account. Verify account, opening/closing dates, credit totals, and whether the bank marks the export complete. Import it. Review parser errors, duplicate warnings, feed overlap, and unidentified credits.
2. Certify a batch's account and through-date only after comparing import totals and source coverage. A manual line or feed heartbeat is never a completeness certification. Record operator, source identifier, totals, and reason. Advance the watermark only over contiguous complete dates.
3. Resolve exact-match failures: invalid/multiple/old references, partial/excess amounts, possible duplicates, closed accounts, and conflicting payer data. Use the bank's transaction identity or source evidence before assigning money. Record a reason for each decision; do not delete or silently dismiss a real credit.
4. Inspect watermark age, unresolved amount/count, lapse holds, grace deadlines, and failed notification/issue jobs. Escalate stale data before any EFT lapse. Keep affected listings live under the hold until the source is complete and exceptions are resolved.
5. Reconcile bank credit totals to applied invoice payments, held liabilities, refunds, and account credit. Investigate any difference the same day. Export the audit trail for a dispute without exposing unrelated provider data.

## Release and rollback gates

- Backfill count equals historic EFT invoice-reference count; every old reference resolves to its prior owner; no collisions, deleted financial facts, negative credit, or duplicate bank applications.
- AC 1–30 pass in the release environment. Reconciliation and lifecycle jobs run against seeded late/partial feeds; no false lapse occurs. Admin permissions and mobile accessibility pass.
- The actual beneficiary details and manual EFT rail are reviewed in the admin console; bank source signing/authentication and certification are operational. An owner-visible test invoice and a real bank confirmation path are exercised before general availability.
- Alerting is live for stale watermark, unresolved credits near grace end, holds, and ledger invariant failure. An operator is assigned for each business-day import.
- If issue or matching fails after deployment, disable new manual EFT invoice issue and keep reconciliation, alias lookup, credit, existing coverage, and lapse holds running. Restore from forward fixes and audited corrections; never replay an already claimed bank line or roll back the financial ledger.

## Documentation completion gate

Before marking the pack delivered, update the canonical FRS/SRS/HLD/billing LLD, E11/E13 stories, test cases, Playwright designs, traceability matrix, provider billing copy, and deployment checklist identified in the [decision register](01-decisions-and-traceability.md). Mark the previous per-invoice-reference and one-month-only manual EFT tests as superseded by these acceptance cases.
