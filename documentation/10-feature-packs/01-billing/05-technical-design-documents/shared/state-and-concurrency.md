# Shared state and concurrency contracts

The [detailed design](manual-eft-billing-lld.md) specifies the proposed schema and APIs. This document binds transition outcomes used by the implementation slices.

| Input | Committed outcome |
|---|---|
| Quote preview, then another owner action or invoice issue | Preview is advisory. Confirm with current version and coverage boundary. A stale command returns conflict without silently pricing a different amount. |
| Replacement races invoice issue | Serialize on billing account and re-read the open boundary. If issue wins, preserve the invoice and schedule any later change from its coverage end. |
| CSV and feed both carry the same identified transaction | Enforce bank-account plus transaction-ID uniqueness. Where bank ID is absent, same source row is idempotent; matching fingerprints across sources require human review. Never collapse distinct credits by amount/date alone. |
| Admin and worker race to apply one line | Claim the same bank-line identity and use the same settlement command. Only one allocation commits. A retry exposes existing disposition or conflict and emits no second event. |
| Settlement races lapse | Serialize both against the same obligation. Re-read certified source watermark and relevant unresolved credits at the lapse decision. If settlement wins, paid cover suppresses lapse. If lapse validly wins, apply later funds against new cover. |
| Cancellation races issue, import or credit spend | Lock the account, re-read renewal intent and invoice state. Do not add automatic renewal spend after cancellation. Retain incoming funds as credit and preserve granted cover. |
| Notification send fails after settlement | Preserve money and cover. Deliver from outbox using invoice or boundary plus template kind for deduplication. Record and retry delivery independently. |

## Financial reconciliation

For each imported confirmed credit, its applied amount, outstanding review liability, provider credit and recorded refund allocations must account for the credit exactly. Trace reversals back to the original immutable record. Compare pre/post migration counts by reference owner and totals by bank account and credit type, as well as samples including closed accounts and invoices in flight. Retain each original account alias. Incomplete data must not be treated as complete after backfill or rollback.

## Proposed rollout controls

- `listing-billing.manual_eft_issue_enabled` defaults to false. It authorizes creating a new coordinated manual EFT invoice for a migrated billing account. Both interactive requests and the worker check it inside the issue transaction, along with existing rail availability, beneficiary approval and migration eligibility.
- `listing-billing.manual_eft_auto_lapse_enabled` defaults to false. It authorizes running the coordinated lapse predicate for a migrated manual EFT obligation. It never bypasses billing holiday, settlement, grace, certification or candidate checks.
- Record account eligibility at the compatible cutover boundary. Keep earlier invoices readable and settled through the compatible paths. When issue is paused for a financial or completeness incident, also disable EFT auto-lapse for affected accounts, or globally if the scope is unknown. Read current safety control state at the final financial/lifecycle mutation and audit changes. Do not use removal of `manual_eft` from the customer rail list as the emergency issue control; existing invoice reads, bank processing and financial record access must still work.

## Release configuration and race evidence

Use the [bank export contract](bank-statement-source.md) and [retention policy](../../09-deployment-operational-documents/financial-evidence-retention.md). Exercise proposed activation states against the implementation under real retries and worker restarts. Verify the internal feature gate is independent of PSP availability and billing holiday, as specified in the [cutover runbook](../../09-deployment-operational-documents/manual-eft-billing-runbook.md#cutover-and-recovery).
