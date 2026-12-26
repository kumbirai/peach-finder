# BIL-01 — Publication and reusable instructions

| Status | Dependencies | Required evidence |
|---|---|---|
| Pending implementation | None | AC 1–7, 26, 36 |

## Implementation boundary

Keep initial publication and OTP trial checks independent of billing choice. Backfill one immutable provider reference and preserve each legacy alias before new issue. Read the effective beneficiary for instructions while retaining issued snapshots.

## Verification and handoff

Use the owner-scoped billing contract and the existing provider dashboard. Test month-end defaults, historical aliases and beneficiary version changes. Show instruction copy controls only once payable data exists.

Source contracts: [epic](../../03-user-stories/README.md), [technical design](../../05-technical-design-documents/README.md), [requirement trace](../../07-test-artifacts/traceability-matrix.md), and [acceptance plan](../../07-test-artifacts/README.md).

Completion requires implementation review, actual test results and links to evidence. Keep release-gate results in the [operations runbook](../../09-deployment-operational-documents/manual-eft-billing-runbook.md).
