# Playwright design — coordinated manual EFT release

| Field | Value |
|---|---|
| execution | live-stack-seeded |
| stub_mode | forbidden |
| seed_pack | Project `seed-billing` extended for manual EFT |
| status | Target design; execution pending |

Seed a trial provider and a paid provider, a TOTP billing admin, a South African holiday calendar, and one configured beneficiary. Use controlled bank inputs with distinct IDs, a repeated ID, an alias, an unidentified credit, and partial versus contiguous complete source coverage. Disable PSP rails. Use the real UI and authenticated application ingress and no browser route mocks or substituted API responses. Skip explicitly if the live prerequisites are unavailable.

| Journey | Steps and evidence |
|---|---|
| Provider setup and quote | Publish without choosing a day; pick a different date on mobile; confirm exact lines, then change the listing price before issue. Verify saved total, copy actions, ordinary choice and dates from the actual billing page. |
| Settlement and replay | Import via the admin UI and verify exact settlement in the provider history. Replay through the actual ingress and verify unchanged balance, one application, one receipt and one outbox effect. Import an alias and a partial credit and resolve via authenticated admin screens. |
| Hold and recovery | Let grace pass with incomplete evidence; verify live listing and hold. Certify complete coverage while an unknown credit remains and verify hold persists. Triage it, rerun lifecycle, verify one lapse, and settle one ordinary reactivation month anchored at confirmed application, with any anniversary alignment deferred to the next uncovered boundary. |
| Role and cancellation | Try decision controls as provider and without TOTP. Cancel renewal, import funds after cancellation, verify no automatic spend, and explicitly resume. |

Record viewport, seed inputs, job times, screenshots/trace, source IDs, sanitized ledger totals and outbox counts. Use [release operations](../../09-deployment-operational-documents/manual-eft-billing-runbook.md) for bank and deployment evidence.
