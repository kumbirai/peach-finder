# Manual EFT billing system requirements

The project [SRS](../../../02-system-requirements-specification/srs.md) remains the platform baseline, particularly SR-INT-08, SR-APP-09–12 and the security and monitoring controls. This pack adds these measurable requirements for its [functional contract](../01-functional-requirements-specification/manual-eft-billing-frs.md).

| ID | System requirement and observable acceptance | Functional trace |
|---|---|---|
| BIL-S01 | Resolve local calendar and holidays against an explicit, versioned South African calendar. Preserve cover instants and calculate exact integer-cent proration. Run month-end, leap-year, observed-holiday and fixed-price quote cases with an injected clock. | BIL-F04/06/10–13/24/33 |
| BIL-S02 | Commit references, price snapshots and invoice lines durably. One active boundary per account and immutable issued lines survive worker retry and price changes. Verify rollback on a failed issue and reject stale versions. | BIL-F03/07–09/12/15/31 |
| BIL-S03 | Apply transaction identity, ledger allocations, settlement, coverage and committed outbox in one consistent transition. Concurrent replay must conserve funds and grant each interval once. | BIL-F02/14/16–23/27/32 |
| BIL-S04 | Import each authenticated bank credit with source identity and lineage. Advance a source-account watermark only through contiguous certified dates. Uncertain identity, incomplete coverage or unresolved at-risk credits hold lapse and raise an alert. | BIL-F19–21/25–26/33 |
| BIL-S05 | Enforce owner scoping, billing-admin permission with TOTP and auditable changes. Keep bank narratives and personal/payment identifiers out of ordinary logs, public analytics and notification payloads. Verify negative-access cases and retention on account deletion. | BIL-F02/03/23/28–30 |
| BIL-S06 | Execute renewal notice, lifecycle and hold checks idempotently. Opening instructions, retries, a worker restart or a notification delivery failure cannot change a payment result by itself. Use deterministic dates and verify notice deduplication. | BIL-F05/13/17/24–27/32–33 |
| BIL-S07 | Operate manual EFT with all PSP rails disabled. Allow new issue to be halted while continuing reconciliation, account-credit accounting and protection of existing cover. Verify in a rollback rehearsal. | BIL-F01/19/25/28/33 |

Apply [launch configuration, time thresholds and evidence rules](../09-deployment-operational-documents/launch-inputs-and-evidence.md) and [financial retention and deletion](../09-deployment-operational-documents/financial-evidence-retention.md) when verifying these requirements.

See [acceptance traceability](../07-test-artifacts/traceability-matrix.md) for case IDs and [release gates](../09-deployment-operational-documents/manual-eft-billing-runbook.md#release-and-rollback-gates) for evidence that depends on live configuration.
