# Manual EFT launch decisions and evidence

**Design disposition:** Resolved. **Activation disposition:** Pending implementation and production evidence. The launch values and rules below apply to the coordinated manual EFT rollout. Record the release version and actual settings during cutover.

## BIL-L01 — Launch configuration

| Setting | Approved launch value | Existing config key |
|---|---|---|
| Monthly provider listing | R199.00 (19900 ZAR cents) | `listing-billing.listing_price_cents` |
| Monthly featuring | R99.00 (9900 ZAR cents) | `listing-billing.featuring_price_cents` |
| First-publication trial | 14 calendar days, starting at first publication | `listing-billing.trial_period_days` |
| Grace | Seven calendar days from the recorded EFT grace start; preserve its deadline once entered | `listing-billing.grace_period_days` |
| Grace reminders | Days 1, 3 and 6 only while an active payable amount remains due | `listing-billing.dunning_offset_days` |
| Billing calendar | Africa/Johannesburg | `platform-configuration.operating_timezone` |

The trial, grace, reminder and calendar values are defaults in the [config registry](../../../../src/lib/server/modules/platform-configuration/domain/config-registry.ts). The two prices have no default in code. Each deployment supplies them through `BILLING_DEFAULT_LISTING_PRICE_CENTS` and `BILLING_DEFAULT_FEATURING_PRICE_CENTS` when it runs `npm run db:seed` (see the [production deploy checklist](../../../09-deployment-operational-documents/production-deploy-checklist.md) §3.3). After that, admins change them in the console. Deployment must compare actual persisted config with the launch values and verify an owner-visible invoice and grace dates. An approved price change affects future ordinary issue and does not alter an issued invoice or confirmed date-change quote. A holiday re-arms full grace for overdue or grace accounts when it ends. The existing `top_up_reminder_days` setting governs legacy behavior; the new EFT lead times are ten calendar days and three South African business days. The old EFT reference-validity setting cannot reject money sent to a permanent reference or recognized historical alias.

## BIL-L02 — Beneficiary and activation scope

Use one verified South African business beneficiary for new manual EFT issue in ZAR. Required fields are beneficiary legal name, bank name, account number, branch code, account type and effective local timestamp. Bind its version to an internal immutable source-account ID, never to free-text bank descriptions. A billing admin prepares the record with TOTP. A second authorized reviewer compares it against bank-issued account evidence through the approved bank channel and records approval in the restricted release record. Store only the internal version and masked identifier in shared evidence.

At launch, enable manual EFT for the coordinated listing flow after the [runbook gates](manual-eft-billing-runbook.md#release-and-rollback-gates) pass. Keep featuring and the other rails on their existing independent flows. A beneficiary change creates a new version, preserves the history of old instructions, and alerts affected providers before the effective time. Keep each old source account reconcilable while its open instructions or liabilities could affect a listing. If we cannot reconcile an old source that could receive a payment on an open obligation, hold automatic lapse for that obligation.

## BIL-L03 — Bank source and identity

A bank-originated export obtained by an authorized billing operator is the launch authority for source completeness. The existing authenticated [bank-feed endpoint](../../../../src/routes/api/billing/bank-feed/+server.ts) stays optional, supplies individual credit evidence and cannot certify a day. Keep it disabled if the connector or source-account binding has not been verified. Use the [source contract](../05-technical-design-documents/shared/bank-statement-source.md) for validation, overlapping imports, zero-activity days and watermark rules.

Production acceptance needs a sanitized export sample including an ordinary day, an intervening weekend or zero-activity day, and an overlap replay. Witness one real incoming credit and match bank identity, provider attribution, invoice, ledger, receipt and audit. File evidence in the restricted release record.

## BIL-L04 — Calendar and operating thresholds

Use a source-controlled, versioned South African holiday calendar containing explicit local dates for the current and next calendar year. Record the source and review date. Include official proclaimed holidays and observed Mondays where applicable. Saturday and Sunday are non-business days. Ops updates the calendar before year rollover and upon official changes, and reruns the date fixtures. A missing date range or calendar version blocks derived guidance and automatic EFT lapse while settlement remains available. Use the official published calendar. [South African government public holidays](https://www.gov.za/nso/about-sa/public-holidays)

| Signal | Launch threshold and response |
|---|---|
| Statement certification late | By 12:00 SAST on each business day, certify through the previous local calendar date where complete evidence exists. Alert the billing operator and backup once per source/account and missed checkpoint. |
| Candidate nearing grace | Alert when an unresolved candidate is within one South African business day of a potentially affected deadline. Reassess while unresolved; keep lapse held after the deadline. |
| Lapse held | Record every held decision; notify the operator on the first hold per account and grace boundary and summarize outstanding holds daily. |
| Worker, issue or notice failing | Alert on two consecutive failed or missed hourly lifecycle ticks, or immediately if the failure prevents safe issue/settlement. Continue reconciliation when notification delivery alone is affected. |
| Ledger invariant or contradictory certified data | Alert immediately, halt new issue and EFT auto-lapse for the affected scope, keep source ingest and reviewed investigation available, and escalate to the billing and delivery owners. Where scope is uncertain, pause globally until it is known. |

These thresholds are operational goals. A grace deadline always requires the completeness predicate even when the next alert checkpoint has not arrived. A missed certification checkpoint is never permission to lapse.

## BIL-L05 — Retention and deletion

Use the [financial evidence policy](financial-evidence-retention.md) for record classification, fiscal-year and tax retention, account deletion, holds and disposal. The finance operator records the production entity’s fiscal dates, tax filing or assessment inputs and holds. Deployment must demonstrate deletion with surviving financial records and restoration with expired personal data suppressed.

## BIL-L06 — Activation evidence

| Evidence ID | Accountable role | Required result | Status |
|---|---|---|---|
| BIL-E01 | Billing owner and verifier | Verified beneficiary version, masked account ID, effective date, bank-export access and named primary and backup operators | Pending live evidence |
| BIL-E02 | Release operator | Effective price/period values and version, invoice and grace-date proof, source calendar version and alert routing | Pending release evidence |
| BIL-E03 | Billing operator and reviewer | Real credit witnessed end to end, certified date range and totals, overlap/zero-day proof, test of a delayed or incomplete import | Pending live evidence |
| BIL-E04 | Finance/privacy operator | Fiscal and tax retention inputs, hold and deletion rehearsal, restricted store access checks and restore proof | Pending release evidence |
| BIL-E05 | Delivery reviewer | Implementation revision, acceptance results by layer, migration totals, access checks, alert drill, tested pause/resume and protected cover | Pending implementation and rehearsal |

Release records must identify the actor, environment, timestamp and artifact/result for each evidence ID. A role’s approval is recorded after reviewing the evidence. Keep issue and scoped cutover disabled until all five are recorded and verified.
