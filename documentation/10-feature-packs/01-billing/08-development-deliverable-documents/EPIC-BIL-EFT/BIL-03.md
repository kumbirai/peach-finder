# BIL-03 — Settlement and credit

| Status | Dependencies | Required evidence |
|---|---|---|
| Pending implementation | BIL-02 | AC 14–19, 24, 28, 32, 34 |

## Implementation boundary

Route verified credits through the common billing settlement command. Claim bank identity with the account and obligation locked, write balanced allocations and outbox together, and avoid duplicate entitlement. Preserve cancellation intent and reactivation credit.

## Verification and handoff

Verify two distinct equal transfers, duplicate imports, partial and excess payments, cancellation and failed committed settlement boundaries against Postgres. Check source totals and ledger conservation.

Source contracts: [epic](../../03-user-stories/README.md), [technical design](../../05-technical-design-documents/README.md), [requirement trace](../../07-test-artifacts/traceability-matrix.md), and [acceptance plan](../../07-test-artifacts/README.md).

Completion requires implementation review, actual test results and links to evidence. Keep release-gate results in the [operations runbook](../../09-deployment-operational-documents/manual-eft-billing-runbook.md).
