# UC-BIL-02 — Reconcile a confirmed credit

**Actors:** Authenticated source, worker, billing admin. **Preconditions:** Source account is identified; the admin is authorized with TOTP for restricted decisions.

1. Import a statement batch, retain source evidence and recognize replays.
2. Normalize the reference and identify the single provider and oldest eligible obligation. Apply an unambiguous exact confirmed match transactionally.
3. Keep mismatches, legacy aliases, possible duplicates, ambiguous payers and closed accounts in review. An admin records a reason and allocation, credit, dismissal or refund disposition.
4. Certify the batch only after comparing account, dates, totals and input errors with the source. Advance contiguous coverage independently of line settlement.
5. Provider sees amount paid, balance and applied cover; admins can reconcile credits, payments and liabilities to the bank.

**Postcondition:** Every distinct credit has one traceable disposition or remains visible as a held liability. See BIL-F19–23, 28–32 and AC 5–6, 15–18, 27–29.
