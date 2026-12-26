# BIL-06 — Migration, observability and release evidence

| Status | Dependencies | Required evidence |
|---|---|---|
| Pending implementation | BIL-01–05 | AC 1–42 and BIL-E01–E05 |

## Implementation boundary

Rehearse additive schema and alias migration with historical data; reconcile balances and keep compatibility reads. Gate new invoice issue, preserve settlement and hold protections on rollback, and surface lag, hold and ledger alerts.

## Verification and handoff

Run the whole acceptance set with PSPs disabled. Collect sanitized evidence of bank confirmation, permissions, ledger reconciliation, notifications, hold recovery and rollback. Record approvals and block release on missing evidence.

Source contracts: [epic](../../03-user-stories/README.md), [technical design](../../05-technical-design-documents/README.md), [requirement trace](../../07-test-artifacts/traceability-matrix.md), and [acceptance plan](../../07-test-artifacts/README.md).

Completion requires implementation review, actual test results and links to evidence. Keep release-gate results in the [operations runbook](../../09-deployment-operational-documents/manual-eft-billing-runbook.md).
