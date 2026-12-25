# Manual EFT billing — technical design

**Status:** Target design, not current implementation.
**Trace:** [Business requirements](00-business-requirements/billing-business-requirements.md) → [functional contract](02-functional-specification.md) → [acceptance](04-acceptance-and-operations.md). Follow the existing `listing-billing` module boundary, shared money/idempotency/audit conventions, outbox, and provider-profile events in the [billing LLD](../../05-low-level-design/09-listing-billing/listing-billing-lld.md).

## 1. Current baseline and migration boundary

The current `listing_billing.invoice.payment_reference` is invoice-specific. `infra/daily-lifecycle-job.ts` voids old EFT invoices, `infra/eft-reconciliation.ts` suggests exact matches for admin confirmation, and `listing` has no chosen-day or quote columns. These are migration inputs. Do not reinterpret old invoice references as permanent ones or mark existing payments again.

The coordinated release requires one database migration and one compatible application rollout. Before enabling new EFT issue, backfill accounts/references/aliases, preserve historic statement keys and credit balances, deploy code that reads both old aliases and new references, then enable the new issuing flow. Keep rollback ability to disable **new invoice issue**; do not roll back applied money or reassign references. Reconcile any in-flight old invoice before switching its owner to new issue rules.

## 2. Domain model and state boundaries

Use existing `listing` as the serialized billing account owner and existing `invoice`, `credit_entry`, `processed_payment_events`, `eft_statement_line`, audit, and outbox tables. Add normalized tables with explicit constraints:

| Table / fields | Invariant |
|---|---|
| `eft_account_reference(provider_profile_id, reference, assigned_at, closed_at)` | Unique provider ID and globally unique normalized reference; no physical delete or reuse. Generate with current `domain/eft-reference.ts` alphabet/check algorithm, cryptographic randomness, collision retry. |
| `eft_reference_alias(reference, provider_profile_id, original_invoice_id, created_at)` | Unique normalized reference and immutable owner; backfill every issued old EFT invoice reference. Collision with permanent references aborts migration for manual resolution. |
| `listing_anniversary(provider_profile_id, day_kind, anchor_local_time, version, effective_boundary)` | `day_kind` is 1–28 or `last_day`; one current selection. Store local time with sufficient precision to reproduce the prior cover-end instant. No implicit UTC day arithmetic. |
| `billing_quote(id, provider_profile_id, boundary_at, target_day, bridge_end_at, paid_end_at, price_cents, price_version, bridge_cents, total_cents, status, version, created_at, confirmed_at)` | `status` is draft/confirmed/issued/replaced/cancelled. One confirmed pending quote per provider/boundary and one issued boundary. Formula inputs and output immutable after confirmation. |
| `invoice` additions: `coverage_start_at`, `bridge_end_at`, `coverage_end_at`, `quote_id`, `gross_amount_cents`, `beneficiary_version` | One listing invoice per provider and coverage start. Line items live in a child table or immutable JSON with kind, cents, `[start,end)`, calculation inputs. Retain old columns for read compatibility until backfill is verified. |
| `eft_import_batch(id, source_account, source_kind, source_id, through_posted_on, complete, status, imported_at, certified_by)` | A bank account/date watermark is advanced only by a successful complete source batch. Feed delivery without a completeness declaration cannot advance it. |
| `eft_statement_line` additions: `source_account`, `bank_transaction_id`, `batch_id`, `fingerprint`, `resolution_kind`, `applied_at` | Unique `(source_account, bank_transaction_id)` where ID exists. Without ID, retain source row identity and detect possible duplicates for review; never auto-merge two real credits solely because date/amount/narrative match. |
| `eft_lapse_hold(provider_profile_id, grace_deadline_at, reason, opened_at, released_at)` | At most one open hold per provider/deadline. Audit all state changes; hold is not paid entitlement. |

Use database checks for positive incoming credit amounts, valid day kind, nonnegative invoice balances, ordered interval instants, unique external payment IDs, and one active boundary. Credit ledger debits remain signed negative entries. Issued invoice lines and gross amount are immutable; paid balance and lifecycle status change only through audited transactions. Keep financial records under retention rules even if the profile is deleted; detach access to personal profile rather than cascading away the ledger. This changes current invoice/credit `onDelete: cascade` behavior and needs a migration review.

## 3. Calendar and pricing algorithm

Store authoritative instants as `timestamptz`; calculate local anniversaries in `Africa/Johannesburg`. `E` is the free or paid coverage end. Preserve its local clock time. For a selected day, choose the first local calendar occurrence on or after `E`; for `last_day`, calculate each month's actual last date. If the occurrence is on E's local day, set `A = E`. Otherwise use that occurrence with the preserved local time. Derive `M` by moving E to the normal next month using the existing chosen/default day, clamped to that month. Derive `N` from A and the new selected day. Assert `E <= A < N`, `A <= M` for the quoted bridge, and no overlap with stored granted cover.

Calculate `bridge_cents = floor((P * seconds(E,A) * 2 + seconds(E,M)) / (2 * seconds(E,M)))` using arbitrary-precision integer arithmetic or exact decimal half-up rounding; never pass through a binary float. Same-day yields zero. Store the input seconds, price/version, rounding rule, bridge cents and full-month cents. Check the example in BR §7.2 (R300, 20 Jan → 1 Feb = R116.13 bridge and R416.13 total). The example is a regression oracle, not a configured price.

Confirmed quotes are commands with optimistic version checking. Use a provider row lock around confirm, replace, cancel, invoice issue, and credit settlement. Issue the saved quote verbatim at its boundary's 10-day lead window, or immediately if already inside that window. A price change does not mutate it. On issue, append immutable invoice lines and apply available credit in the same transaction. A newly selected day after an already issued invoice targets that invoice's coverage end.

## 4. Application contracts and transactions

Expose owner endpoints under existing `/api/billing` conventions and authenticated owner scoping:

| Operation | Contract |
|---|---|
| `GET /anniversary` | Current selection, current cover, effective boundary, next two actual dates, pending quote, open invoice and source-of-truth amounts. |
| `POST /anniversary/quote` | `{dayKind, expectedVersion}` → exact interval lines, price, credit, payable amount and quote ID/version. No selection change yet. |
| `POST /anniversary/confirm` | `{quoteId, expectedVersion, idempotencyKey}` → persisted commitment or 409 with fresh quote. |
| `DELETE /anniversary/pending` | Cancel only before invoice issue; idempotent. |
| `GET /eft/instructions` | Current beneficiary version, permanent reference, exact remaining amount, due date, recommended initiation date and state. |

Reuse existing status/history/receipt and admin billing page actions. Extend their response schemas without breaking card/other-rail consumers. Protect all writes with CSRF/session checks, owner or billing-admin authorization, rate limits, request IDs, and audit/outbox in the same transaction. Return a stable 409 for stale boundary/quote and 422 for invalid day; never accept a client-computed amount. Provide readable copy actions for account number, reference, and amount at 360px width.

Invoice settlement runs under the listing lock: lock open obligation and account credit, consume credit entries once, claim the bank event ID, update paid balance, grant interval only on full settlement, append audit and outbox event. An overdue but still-live grace invoice keeps its originally quoted intervals. For a closed post-lapse invoice, put incoming money in credit and construct a fresh reactivation quote starting at allocation time. A non-cancelled account's incoming EFT is a reactivation instruction: spend that credit against the fresh obligation and republish on full settlement. A cancelled renewal is different; retain its later incoming money as credit until explicit renewal. This removes retrospective billing and duplicate grants.

## 5. Reconciliation and lapse safety

Parse CSV/feed into a source batch. A bank transaction ID is the preferred idempotency key; scope it to the bank account. With no ID, retain the source document/row and a normalized fingerprint. Reimporting the same source row is idempotent; matching fingerprints from different sources are *possible duplicates* requiring a human decision. A hand-entered line must be linked to a bank transaction or supporting source and must be reconciled against later imports; it never certifies completeness. Store debit/zero counts and import errors for batch review. A batch with parse errors or missing date coverage cannot be certified complete.

Extract and normalize references using the current parser, then resolve permanent reference before historical alias. Multiple distinct owner matches, invalid check digits, conflicting payer evidence, closed account, partial/excess amount, or ambiguous source identity goes to exception review. For exact auto-application, require an authenticated bank-confirmed credit, permanent reference, one oldest open eligible invoice, exact remaining amount and no hold/conflict. A complete source batch is required for lapse certification, not for applying an individually confirmed credit. Under a row lock, claim `(source_account, bank_transaction_id)` or the reviewed source identity, then settle once. Admin decisions use the same `recordPayment`/credit pathway and require a reason. A dismissed credit remains in the financial register as unresolved liability or documented non-platform money; dismissal cannot remove the bank transaction.

Define `reconciled_through(account)` as the greatest contiguous posted-through date of certified complete batches for that account. Before `unpublishAfterGrace`, check: grace deadline passed; no billing holiday; watermark covers that local date; no unapplied candidate/exception associated with the provider or a possible alias; no pending batch that could include the interval. Otherwise upsert an audited `eft_lapse_hold` and alert admins. Release a hold only after reconciliation catches up and candidates are resolved; then rerun the normal lapse predicate under the lock. An unknown-reference credit cannot be proved unrelated to a particular provider; unresolved credits within the at-risk posting window block automatic EFT lapses globally until triaged or certified unrelated. This is intentionally conservative and must be surfaced as an operations alert.

The bank source must declare both the account and completeness through a date. The existing `/api/billing/bank-feed` payload does not; extend its authenticated contract before using it to advance a watermark. For CSV, a billing admin certifies after comparing the bank export account, date range, totals, and import error report. Certification is audited. A feed outage, partial import, or missed business-day import leaves the watermark stale and holds lapse.

## 6. State and event integration

Keep `provider-profile` writes event-driven. Publish existing `SubscriptionActivated` and `ListingLapsed` only after committed financial/lifecycle transitions. Add events or payload versions for `BillingQuoteConfirmed`, `InvoiceIssued`, `EftCreditImported`, `PaymentPartiallyApplied`, `PaymentConfirmed`, `CreditChanged`, `EftLapseHeld`, and `EftLapseReleased`. Consumers deduplicate by event ID; notifications deduplicate by invoice/boundary and template kind.

The lifecycle job issues invoices before due dates, dispatches the 10-calendar-day and 3-business-day notices, enters grace, checks certified completeness before lapse, and reports stale batches/holds. Store notification send keys so hourly retries cannot spam. Maintain the platform billing holiday semantics. Use a versioned South African holiday calendar in the date service and test observed holidays; a missing calendar must delay guidance/lapse decisions rather than guess.

## 7. Security, privacy, and observability

Restrict bank details edit, completeness certification, exception allocation, and refunds to billing admins with TOTP. Use least privilege for bank-feed signing keys. Never log full bank narratives in routine application logs or analytics. Encrypt or restrict them at rest according to existing privacy controls; show only authorized admins, with access audited. Receipts may show a masked bank transaction identifier, not full statement narrative. Retain immutable financial facts under the configured financial retention schedule and remove public profile visibility on deletion.

Emit metrics for batch age, certified watermark lag, unresolved credit amount/count, auto-match rate, median import-to-application time, held listings, failed issue jobs, duplicate suppression, and quote conversion. Alert on stale import after one business day, any attempted lapse blocked by missing completeness, unresolved candidates nearing grace end, and any ledger invariant failure. Do not put provider identity or reference in metric labels.

## 8. Build order and release migration

1. Add schema constraints and backfill reference ownership and aliases; verify counts, uniqueness, and historic credit/statement totals before any new issue.
2. Add pure calendar/quote calculations and persistence, then owner quote/confirm/instruction surfaces.
3. Add immutable interval invoices, credit allocation, permanent-reference matching, and shared settlement transaction.
4. Add source-batch certification, watermark/hold gate, reminders, admin review, metrics, and operational alerts.
5. Reconcile legacy in-flight invoices, enable the new issue path behind a rollout flag, run the release gates, and then enable manual EFT. Keep old reference lookup enabled for retained aliases.
