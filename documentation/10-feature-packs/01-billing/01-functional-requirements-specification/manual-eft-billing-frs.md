# Manual EFT billing — functional requirements

**Status:** Target for the coordinated release. **Priority:** Must-have.
**Trace:** [Business requirements](../00-business-requirements/billing-business-requirements.md) · [FRS §13](../../../01-functional-requirements-specification/frs.md#13-monetization--billing-monet) · [Manual EFT traceability](../../../07-test-artifacts/04-traceability-matrix.md#manual-eft-launch-target)

Requirement IDs `BIL-F01`–`BIL-F33` detail the manual EFT launch rules under FR-MONET and FR-ADM-10.

## 1. Boundary and invariants

- **BIL-F01:** Manual EFT listing billing works with every PSP disabled. It sells platform listing cover only. Featuring retains its independent entitlement, invoice, and due date.
- **BIL-F02:** All money is ZAR integer cents. A confirmed bank credit is the only EFT payment evidence. Issued invoices and applied bank transactions are immutable financial facts; corrections use linked reversal/refund entries with a reason.
- **BIL-F03:** One provider billing account has one permanent reference. Reference ownership and historical aliases are immutable and never reassigned, including after account closure. A reference is an allocation key, not an invoice number.
- **BIL-F04:** Coverage intervals are half-open, contiguous when bought before lapse, and never overlap for the same listing. Pending instructions, a proof of payment, and a candidate bank line grant no cover.

## 2. Publication and anniversary

- **BIL-F05:** First publication starts the configured free period once per OTP-verified number. Billing-day selection is optional and cannot block publication or alter that free period.
- **BIL-F06:** The owner may choose days 1–28 or “last day of month.” Before saving, display the next two actual boundary dates and current cover end in Africa/Johannesburg. No choice uses the existing cover-end day; 29–31 normalize to “last day” after the first paid month.
- **BIL-F07:** Save a pending change against the earliest uncovered boundary. If an invoice already exists for that boundary, place the change after the cover that invoice would buy. An outstanding amount remains due; no change erases or defers it.
- **BIL-F08:** A pending change can be replaced or cancelled until its invoice is issued. The UI shows the old and new intervals and total before confirmation. Serialize confirmations and invoice issue so only one effective change exists per boundary.
- **BIL-F09:** Card-to-EFT migration is explicit. Resolve an in-flight card charge before issuing an EFT invoice for the same interval. A day choice never changes the card billing mandate or featuring schedule by itself.

## 3. Quote and invoice

- **BIL-F10:** Quote the earliest new anniversary on or after cover end, evaluated at the cover-end local time of day. Same-day choice produces a normal one-month invoice. Otherwise show bridge `[E,A)` and full month `[A,N)` as separate lines on one invoice and one total.
- **BIL-F11:** Bridge cents equal half-up rounded `P × seconds(E,A) / seconds(E,M)`, where `M` is the end of a normal month beginning at `E`. Sum the bridge and full `P` in cents. Store every formula input, output, price version, selected day, and actual interval instant.
- **BIL-F12:** Confirmation persists the quote and locks its price for this bridge and following month. Later price edits cannot alter it. Ordinary renewals price at invoice issue. Invoice issue uses the saved quote verbatim and is idempotent.
- **BIL-F13:** Issue an upcoming manual EFT invoice and send notice at least 10 calendar days before existing cover ends where the provider's first publication/change timing allows. If the provider acts inside that window, issue immediately and show reduced transfer lead time; do not pretend a past reminder was sent.
- **BIL-F14:** Apply existing credit to the oldest open listing obligation before asking for a transfer, then to featuring. Show gross invoice, credit applied, paid amount, and remaining EFT amount. An issued invoice retains its gross lines and records credit as an allocation.
- **BIL-F15:** The invoice, billing page, reminder, and receipt display identical beneficiary details, permanent reference, amount, due instant/date, and coverage intervals. A bank-detail change is versioned, admin controlled, effective dated, and conspicuously communicated before use.

## 4. Renewal and cancellation

- **BIL-F16:** Each ordinary renewal buys one calendar month from existing cover end. Early payment cannot shorten cover. Do not create another renewal for the same boundary, including after job retries or an account-credit settlement.
- **BIL-F17:** Cancelling renewal leaves already-granted cover intact, stops future requests/reminders and automatic credit spending, and records the choice. Later incoming EFT is retained as credit. Explicit renewal may spend that credit.
- **BIL-F18:** During grace, settlement of the existing invoice grants its originally quoted continuous intervals. After confirmed lapse, close the unpaid invoice; quote one ordinary reactivation month, anchored when confirmed funds apply. Any anniversary alignment starts at the next uncovered boundary. No charge covers the unpublished gap. If a late transfer exceeds the new obligation, retain the excess as credit.

## 5. Statement and money handling

- **BIL-F19:** Import only bank-confirmed credits from a statement or authenticated feed. Preserve original source, bank account, transaction ID where present, posting date, amount, narrative, and batch lineage. Reimport is idempotent across overlapping files and feed delivery.
- **BIL-F20:** Extract reference case-insensitively with supported separators and known character aliases. One valid permanent reference can identify a provider even when the amount differs. Historical aliases identify the same provider. Missing, invalid, multiple, unknown, or conflicting identifiers go to the exception queue; amount alone never identifies a provider.
- **BIL-F21:** Auto-apply only if one valid permanent reference identifies one active billing account, there is exactly one oldest eligible open listing invoice, its remaining amount equals the confirmed credit, and no conflicting evidence exists. Apply and settle in one transaction; notify once. All other lines require an authorized, reasoned decision.
- **BIL-F22:** Partial payment reduces the open balance without granting the full quoted interval. Excess money settles obligations in priority order and becomes visible, nonexpiring credit. Distinct transfers are distinct money; the same bank transaction is never applied twice. Credit can be refunded only through the authorized recorded process.
- **BIL-F23:** A valid transfer with no eligible invoice becomes credit. A transfer to a deleted/closed account is held for investigation or refund and never recreates a listing. A dismissed line must retain evidence and reason; dismissal does not silently dispose of bank funds.

## 6. Lifecycle and provider communication

- **BIL-F24:** Send initial notice ≥10 calendar days before end and a reminder three South African business days before end, subject to late setup. Recommend initiating EFT ≥3 business days before the anniversary. Use the configured holiday calendar, including observed holidays. Suppress pay requests after full settlement or cancellation.
- **BIL-F25:** At cover end, enter the configured grace period and keep the listing live. Before non-payment lapse, require certified bank-export coverage through the local posting date of that listing’s grace deadline across every relevant beneficiary account and no unresolved credit that could belong to the provider. An unidentified credit in the at-risk posting window holds automatic EFT lapses until it is triaged or certified unrelated. A hold is audited, alerts admins, and leaves payment application available.
- **BIL-F26:** A billing holiday pauses non-payment lapse. At its end, overdue and grace listings receive the existing full fresh grace protection. Payment import and settlement continue throughout.
- **BIL-F27:** After settlement, show “paid and covered until” and notify the owner. When reactivation settles, republish immediately without moderation review. Distinguish requested, imported candidate, part-paid, grace, held reconciliation, and unpublished states in copy; never say an EFT is paid solely because instructions were opened.

## 7. Admin, security, and reporting

- **BIL-F28:** Authorized admins can inspect account reference/aliases, selected day, committed quote, invoices, credit, bank batches, candidate lines, completeness, and hold reasons; resolve or refund with an audit reason. Bank details and exception decisions require elevated billing permission and existing admin TOTP protection.
- **BIL-F29:** Record actor, correlation ID, timestamp, before/after state, amount, bank-line source, and reason for reference assignment, day/quote change, invoice issue, credit movement, application, exception, refund, bank-detail change, hold, lapse, and republish. Keep sensitive bank narratives and provider identities out of public analytics and routine notification payloads.
- **BIL-F30:** Measure quote views/confirmations, first payment, second/third renewal, grace/lapse/reactivation, exact auto-match, exceptions, reconciliation lag, disputes, and support contact by cohort. Public metrics are aggregated; the billing ledger remains access controlled.

## 8. Error and concurrency behavior

- **BIL-F31:** Reject stale quote confirmation with current quote/date/price; never substitute a different total silently. Reject an invoice issue if the saved boundary no longer matches current cover and require re-quote.
- **BIL-F32:** Concurrent statement imports, admin decisions, automatic matching, credit spending, and lifecycle ticks lock the same provider obligation and bank-line identity. Retried requests return the existing result or a conflict; none may double-spend credit or grant duplicate cover.
- **BIL-F33:** When bank data is missing, a holiday service fails, or a lifecycle run cannot prove completeness, fail closed on lapse and alert operations. Payment processing remains available when one notification channel fails.
