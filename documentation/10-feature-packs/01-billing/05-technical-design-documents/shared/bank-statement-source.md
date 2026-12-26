# Bank-statement source and certification contract

**Design decision BIL-L03.** Use the existing bank CSV importer and authenticated ingestion as entry points. Add normalized source identity and certification based on actual bank evidence.

## Launch import and validation

| Input | Contract |
|---|---|
| Source account | Internal stable ID bound to the verified beneficiary version; compare the selected account to the bank-issued statement account before importing |
| Original export identity | Retain the bank’s export identifier where present, an immutable file digest and restricted evidence pointer. Same account and identical export identity with changed content is a conflict for operator review. |
| Date coverage | Explicit inclusive `fromPostedOn` and `throughPostedOn` in Africa/Johannesburg from the bank source, ending on a fully closed posting date. Transaction dates cannot imply a date range. |
| Totals | Compare imported debit, credit and row totals against the original bank export and available balances. Record skipped zero/debit rows and errors. For zero-activity days, retain explicit bank-issued evidence of the date range even when there are no credit rows. |
| Transaction row | Record stable bank transaction ID when present, original row position, local posting date, signed integer ZAR cents and narrative in the restricted evidence path. Import positive confirmed credits for settlement. |
| Certification | Billing admin with TOTP certifies reviewed account, closed date range and totals only after the batch has committed and import errors and identity conflicts affecting totals are resolved. Record actor, time, reason, source and result. |

Reuse supported CSV column/date formats via the existing [parser](../../../../../src/lib/server/modules/listing-billing/domain/statement-csv.ts). If a bank export’s layout is unsupported, add a tested adapter preserving an original row ledger. A convenience re-export or manually added line alone cannot certify coverage. A weekend, holiday or empty source day needs bank coverage evidence to advance the contiguous watermark.

## Identity and watermark

- With a bank transaction ID, scope uniqueness to the source account. Repeated identical entries return the existing disposition. Changed financial facts under the same ID cause an explicit conflict and do not overwrite a settled line.
- Without a bank ID, deduplicate only by source account, original export identity and row position. Normalize narrative/date/amount for possible-duplicate review across sources. Distinct identical-looking rows within one verified file remain distinct. Ambiguous cross-source credits wait for reviewed linkage before application.
- Bootstrap a watermark from a reviewed successful opening reconciliation or a verified certified range that starts at the earliest unresolved manual EFT exposure. A gap never becomes certified because a later file arrived. Merge only validated overlapping or adjacent complete ranges. Reject future or still-open posting days.
- For an invoice drawing on an earlier beneficiary or receiving-account version, check all sources that could receive funds for that obligation. Hold when any source is incomplete or an unresolved candidate could affect the deadline. Apply results from individually confirmed funds even while lapse remains held.
- For the launch, the signed line-only feed is never a completeness signal. A later feed certification protocol would need authenticated account binding, a closed inclusive range and the same totals and duplicate guarantees. It must independently pass the release evidence checks before becoming a certification authority.

If source evidence supersedes a prior certification, freeze affected lapse evaluation, record the correction without deleting earlier certification history, recompute contiguous coverage and investigate any affected lapse. Record the discrepancy and remediation in the release/incident record.
