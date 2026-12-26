# Admin reconciliation screens

| Surface | Display | Actions and evidence |
|---|---|---|
| Payments overview | Configured source account, last certified posting date, lag, unresolved count and amount, listing holds | Navigate by source batch, unresolved reason or held listing. Show independent line and batch outcomes. |
| Import review | Source identifier, dates, bank and parsed totals, debit/zero counts, parse errors and possible duplicates | Preview evidence before certifying account and through-date. Disable certification for incomplete or failed import. Report repeat imports without suggesting duplicate money. |
| Exception detail | Authorized access to source data, transaction identity, reference/alias resolution, candidate obligation, balance and current disposition | Apply, credit, dismiss or record refund only with appropriate privilege, TOTP and a reason. On stale decision, reload state before submitting again. |
| Hold detail | Grace deadline, source coverage and unresolved candidates driving the hold | Resolve the evidence and rerun the lifecycle predicate. Show why a hold remains after unrelated actions. |
| Beneficiary configuration | Current and scheduled version, effective date and provider notification status | Confirm changes with authorization and audit reason. Existing documents retain their version and the user gets current transfer instructions when details take effect. |

Keep sensitive bank narratives out of the list preview and normal exports. Support keyboard review and confirmation. Show destructive and financial decisions with their exact impact before submission. See BIL-F15/19–23/25/28–29.
