# Manual EFT billing — operations runbook

**Status:** Target for the coordinated release. Follow the [production checklist](../../../09-deployment-operational-documents/production-deploy-checklist.md#12-manual-eft-launch-gate) and record results against the [acceptance cases](../07-test-artifacts/02-test-cases/manual-eft-billing.md).

Use the [launch configuration and evidence record](launch-inputs-and-evidence.md) for approved values, operating thresholds and evidence IDs. Assign a billing operator and backup for each South African business day.

## Daily reconciliation runbook

1. Each South African business day, obtain the complete bank export for each relevant beneficiary account and certify through the previous local calendar date by 12:00 SAST where evidence exists. Verify account, opening/closing dates, credit totals, and whether the bank marks the export complete. Import it. Review parser errors, duplicate warnings, feed overlap, and unidentified credits.
2. Certify a batch's account and through-date only after comparing import totals and source coverage. A manual line or feed heartbeat is never a completeness certification. Record operator, source identifier, totals, and reason. Advance the watermark only over contiguous complete dates.
3. Resolve exact-match failures: invalid/multiple/old references, partial/excess amounts, possible duplicates, closed accounts, and conflicting payer data. Use the bank's transaction identity or source evidence before assigning money. Record a reason for each decision; do not delete or silently dismiss a real credit.
4. Inspect watermark age, unresolved amount/count, lapse holds, grace deadlines, and failed notification/issue jobs. Escalate stale data before any EFT lapse. Keep affected listings live under the hold until the source is complete and exceptions are resolved.
5. Reconcile bank credit totals to applied invoice payments, held liabilities, refunds, and account credit. Investigate any difference the same day. Export the audit trail for a dispute without exposing unrelated provider data.

## Release and rollback gates

- Backfill count equals historic EFT invoice-reference count; every old reference resolves to its prior owner; no collisions, deleted financial facts, negative credit, or duplicate bank applications.
- [AC 1–42](../07-test-artifacts/02-test-cases/manual-eft-billing.md#acceptance-matrix) pass in the release environment. Reconciliation and lifecycle jobs run against seeded late/partial feeds; no false lapse occurs. Admin permissions and mobile accessibility pass.
- The actual beneficiary details and manual EFT rail are reviewed in the admin console; bank source signing/authentication and certification are operational. An owner-visible test invoice and a real bank confirmation path are exercised before general availability.
- Alerting is live for stale watermark, unresolved credits near grace end, holds, and ledger invariant failure. An operator is assigned for each business-day import.
- If issue or matching fails after deployment, disable new manual EFT invoice issue and keep reconciliation, alias lookup, credit, existing coverage, and lapse holds running. Restore from forward fixes and audited corrections; never replay an already claimed bank line or roll back the financial ledger.

## Cutover and recovery

| Proposed phase | New manual EFT issue | Settlement and lapse |
|---|---|---|
| Compatibility | Earlier behavior for legacy obligations; coordinated issue disabled | Preserve legacy rows and provider history. Backfill accounts and aliases and certify opening source evidence. Unresolved migration cannot enable new auto-lapse. |
| Rehearsal | Test scope only; production coordinated issue remains gated | Reconcile bank samples and verify the real credit, hold and recovery evidence. Compare all financial totals and verify deletion and retention. |
| Active | Coordinated issue enabled after BIL-E01–E05 pass | Settle through the shared posting transaction. Evaluate EFT lapse only under the complete predicate and outside billing holiday. |
| Paused | Stop new coordinated issue, including worker-generated issue and user actions on a new boundary | Keep existing invoice access, intake, reconciliation, authorized settlement/refunds and cover. Hold EFT auto-lapse for the affected scope while the data or lifecycle defect remains unresolved. |

1. Capture the deploy revision, current variables/config versions, invoice/reference/credit totals, evidence-store access, and backup restore rehearsal before schema change.
2. Deploy additive migrations and compatible reads first. Compare pre/post ledger and bank totals by account and verify older aliases, deleted profiles and in-flight legacy invoices. Resolve incompatible in-flight state before moving an account to new issue.
3. Rehearse with a controlled account, test scope and no PSP dependencies. Record acceptance layers and BIL-E01–E05; flip new issue only after evidence review. Check applied credits, public profile state and alert delivery after activation.
4. If financial state, evidence or worker behavior diverges, record the current phase and batch boundaries, pause new issue and unsafe lapse, and compare statement totals with committed allocations. Treat already issued invoices and posted money as immutable. Continue verified operations within the unaffected scope and use audited corrections and forward fixes.
5. Resume only after affected batch and ledger totals reconcile, holds are recalculated, replay is idempotent, and the remediation is verified against the recorded failure.

## Release evidence record

| Gate | Record before activation |
|---|---|
| Configuration | Beneficiary version and effective date, price and grace settings, authorization of bank source and calendar version |
| Migration | Release revision, migration run, original versus retained alias ownership counts, credit totals and sampled in-flight invoices |
| Bank and worker | Sanitized bank transaction ID, import/batch identifiers, certified account and through-date, resulting invoice/credit movement, and reconciliation totals |
| Product and access | Acceptance run reference, device/viewport, authorized owner and admin outcomes, and rejected access from other identities |
| Recovery | Issue paused and resumed with audit evidence, fresh reconciliation totals and observed alert/hold/settlement behavior |

Record the operator, reviewer, environment, date and actual result for each gate. Keep any unverified gate open. Use synthetic identifiers in broadly shared evidence and keep raw statements in the approved restricted store.
