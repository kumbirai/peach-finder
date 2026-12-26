# BIL-04 — Statement batches and exception admin

| Status | Dependencies | Required evidence |
|---|---|---|
| Pending implementation | BIL-01 for ownership, BIL-03 for posting | AC 5–6, 15–17, 26–29, 33, 36 |

## Implementation boundary

Add source batch lineage, reviewed identity, completeness certification and exception/refund controls. Keep the legacy feed envelope readable as line evidence. Authorize access to bank narratives and require reasons on financial decisions.

## Verification and handoff

Validate bank account/date/total comparison, authorized admin operations, legacy alias review, missing IDs and ambiguous fingerprints. Implement the [bank export contract](../../05-technical-design-documents/shared/bank-statement-source.md) and [retention policy](../../09-deployment-operational-documents/financial-evidence-retention.md). Verify real source binding and evidence disposition under AC 38–39 and 41.

Source contracts: [epic](../../03-user-stories/README.md), [technical design](../../05-technical-design-documents/README.md), [requirement trace](../../07-test-artifacts/traceability-matrix.md), and [acceptance plan](../../07-test-artifacts/README.md).

Completion requires implementation review, actual test results and links to evidence. Keep release-gate results in the [operations runbook](../../09-deployment-operational-documents/manual-eft-billing-runbook.md).
