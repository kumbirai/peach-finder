# Workflows, roles and validation

| Actor | Allowed actions | Boundary |
|---|---|---|
| Provider | View own cover, instructions, invoices and credit; choose, confirm, replace or cancel a pending billing day; cancel or restart renewal | View and mutate only their own account. Beneficiary and reference ownership are platform-controlled. |
| Billing admin with TOTP | Inspect batches and exceptions, certify complete coverage, assign, apply, dismiss or record a refund, and manage beneficiary configuration | Require reason and audit on financial decisions. Access to bank narratives is restricted and audited. |
| Authenticated bank source | Submit statement credits and source evidence | Cannot grant coverage or certify incomplete data. For launch, only a reviewed bank-issued export establishes completeness; the feed supplies line evidence. |
| Worker | Issue invoices, consume credit, send notices, evaluate expiry, hold and lapse | Can settle only from eligible confirmed funds. Retrying jobs cannot duplicate benefit or notices. |
| Public/other providers | See currently discoverable listings through normal profile surfaces | Billing, payment reference, bank records and individual metrics are private. |

## Decision order

1. Publication grants the one-time free period independently of billing setup. Existing cover and a previously issued invoice determine the earliest available boundary.
2. A pending date-change quote retains the confirmed price and intervals until replaced, cancelled or issued. An issued quote becomes an immutable invoice. Apply available credit to listing obligations before featuring.
3. After a confirmed credit arrives, resolve the account and transaction identity first. Auto-apply only to the exact remaining amount on the single oldest eligible listing invoice, with a permanent reference and clear source identity. Review aliases, short/excess amounts and conflicting identities.
4. Before running lapse, check for a billing holiday, elapsed grace, certified coverage through the deadline and unresolved at-risk credits. A missing input produces a hold. During grace, payment buys the original intervals. After actual lapse, allocate late money to a fresh obligation starting from application.
5. Cancellation stops renewal requests, future automatic credit spend and reactivation through unsolicited funds. Explicit renewal or an authorized refund resolves retained credit. A duplicate import provides no new funds; a distinct second transfer is real credit.

See [BIL-F05–18](manual-eft-billing-frs.md#2-publication-and-anniversary), [BIL-F19–30](manual-eft-billing-frs.md#5-statement-and-money-handling), and the [technical state and race contracts](../05-technical-design-documents/shared/state-and-concurrency.md).
