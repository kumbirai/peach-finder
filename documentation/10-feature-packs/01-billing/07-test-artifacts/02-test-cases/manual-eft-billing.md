# Manual EFT billing — acceptance cases

**Status:** Release verification plan. [BIL-F01–F33](../../01-functional-requirements-specification/manual-eft-billing-frs.md) define the target. Use the live Postgres-backed application with a controlled, authenticated bank source.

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
| AC 31 | Issue across the 10-day and three-business-day windows, a weekend and an observed holiday; repeat with late setup | Correct issue and send-by dates, immediate late notice, no fictional prior reminder. Re-run jobs and settle/cancel to verify dedupe and suppression. |
| AC 32 | Try a stale quote against a moved boundary; retry invoice issue and force settlement rollback before commit | Conflict with current quote; no duplicate invoice. Failed settlement leaves no applied balance, entitlement or outbox record. |
| AC 33 | Import overlapping CSV/feed batches with a gap, a manual line and an unrelated candidate | Only contiguous certified evidence advances the watermark. An unknown candidate in the at-risk window holds lapse until resolved or proved unrelated. |
| AC 34 | Open instructions without sending, import a partial credit, settle it while notices fail, and restore delivery | No paid status before settlement. Correct part-paid balance, no reversal on delivery failure, one committed payment and one logical confirmation. |
| AC 35 | Exercise the rollback switch with issued invoices, unresolved evidence, and balances | New invoice issue stops. Prior aliases, reporting, reconciliation and lapse holds continue. Reconcile totals before resuming. |
| AC 36 | Delete a provider profile with retained statement and ledger history; inspect role-controlled reads and aggregates | No public profile or unauthorized financial access, required records and alias ownership retained, redacted analytics and notices. |

| AC 37 | Release operator reads persisted config, issues a baseline invoice and reaches the first grace boundary | R199 listing, R99 separate featuring, 14-day trial, seven calendar days of grace; reminders within active grace at days 1, 3 and 6; changed defaults do not rewrite a persisted deadline or quote. |
| AC 38 | Change the beneficiary with open prior-version instructions and import an old-account credit | Prior evidence remains attributable to its original source; provider sees versioned instructions and advance warning; old-source coverage still protects affected EFT lapse. |
| AC 39 | Certify a zero-activity weekend, overlap exports, and submit altered content for an already identified bank transaction | Watermark advances only on bank-proven closed dates; repeats are idempotent; changed financial facts become an audited conflict and pause affected lapse. |
| AC 40 | Remove calendar coverage, miss a certification checkpoint and simulate two consecutive failed hourly ticks | Hold unsafe lapse, keep safe settlement available, send alerts to the expected recipients, and deduplicate hold and checkpoint notices. |
| AC 41 | Exercise records at fiscal and tax retention boundaries, under active hold, on account deletion and after restore | Only eligible objects are disposed of; held evidence and accounting links are retained; no deleted personal data resurfaces. |
| AC 42 | Rehearse cutover and rollback, and inspect BIL-E01–E05 with one result missing | New coordinated issue stays gated until every evidence entry passes. Pausing issue preserves invoice history, intake and reconciliation, existing cover, and necessary holds. |

Automate pure calendar/proration/reference and state-transition cases as unit tests; concurrency, migration, ledger, holiday, and watermark behavior as integration tests; and owner/admin mobile flows as live-stack Playwright tests. Use a clock and source batches with deterministic dates. Test weekends, observed South African public holidays, February in leap and non-leap years, month end, price edit, duplicate feed/CSV delivery, manual line then import, and a delayed bank import. Assert database ledger totals and outbox count, not only screen text.
