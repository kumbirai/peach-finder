# BIL-05 — Lifecycle, reminders and reactivation

| Status | Dependencies | Required evidence |
|---|---|---|
| Pending implementation | BIL-02, BIL-03, BIL-04 | AC 19–25, 31, 33–35 |

## Implementation boundary

Use the existing worker and outbox to issue notices and evaluate grace, certification, candidate holds and billing holiday. After true lapse, close the old obligation and apply funds to fresh cover without selling the unpublished gap.

## Verification and handoff

Race settlement and lapse using the same account lock. Verify holidays, delayed batches, global unknown candidates, cancellation, restart-safe notices, and idempotent lapse and republish events.

Source contracts: [epic](../../03-user-stories/README.md), [technical design](../../05-technical-design-documents/README.md), [requirement trace](../../07-test-artifacts/traceability-matrix.md), and [acceptance plan](../../07-test-artifacts/README.md).

Completion requires implementation review, actual test results and links to evidence. Keep release-gate results in the [operations runbook](../../09-deployment-operational-documents/manual-eft-billing-runbook.md).
