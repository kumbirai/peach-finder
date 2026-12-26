# BIL-02 — Anniversary quote and interval invoices

| Status | Dependencies | Required evidence |
|---|---|---|
| Pending implementation | BIL-01 | AC 7–14, 31–32 |

## Implementation boundary

Implement exact local-calendar proration, quote snapshot, confirm/replace/cancel, and future-boundary scheduling. Re-read current cover under the account lock; issue at the saved price with immutable bridge and full-month lines.

## Verification and handoff

Reuse listing-billing commands and transactions. Cover no-choice and same-day renewal, leap month end, stale version, amount-and-interval changes, and confirm versus issue races.

Source contracts: [epic](../../03-user-stories/README.md), [technical design](../../05-technical-design-documents/README.md), [requirement trace](../../07-test-artifacts/traceability-matrix.md), and [acceptance plan](../../07-test-artifacts/README.md).

Completion requires implementation review, actual test results and links to evidence. Keep release-gate results in the [operations runbook](../../09-deployment-operational-documents/manual-eft-billing-runbook.md).
