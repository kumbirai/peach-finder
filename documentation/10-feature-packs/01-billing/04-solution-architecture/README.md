# Manual EFT solution architecture

The existing modular monolith remains the deployment boundary. The web process handles owner/admin requests and authenticated bank ingress. The worker handles invoice issue, reconciliation follow-up, grace and communications. PostgreSQL in listing-billing is the system of record for quotes, invoices, bank evidence and allocations. See the project [HLD](../../../04-solution-architecture/hld.md#hld-dec-13--payment-rail-resilience-non-card-rails-out-of-the-box-2026-12-23).

| Boundary | Ownership and trust decision |
|---|---|
| Provider-profile ↔ listing-billing | Billing alone decides funded cover and billing lapse. Provider-profile consumes committed, deduplicated lifecycle events and keeps moderation separate. |
| Source ↔ web/admin | Authenticated CSV custody or feed ingress supplies bank evidence. A confirmed line and certified source completeness are separate facts. Keep original identities for audit and replay. |
| Commands ↔ worker | Both use the same serialized account/obligation transaction. Resolve duplicate identities and stale versions before granting any entitlement. Publish through the same transaction’s outbox. |
| Platform configuration ↔ financial records | Pricing and beneficiary settings follow explicit version/effective dates. Issued facts and prior aliases remain readable after new versions and feature shutoff. |
| Ledger ↔ support and metrics | Provider access is owner-scoped. Billing-admin access to narratives and financial corrections is restricted and audited. Report aggregate monitoring without individual data. |

## Scoped supersession

| Earlier manual EFT behavior | Launch target | Compatibility boundary |
|---|---|---|
| Per-invoice reference and expiry | Permanent provider reference; retained aliases | Resolve old aliases to their original owner through review, even after the invoice closes |
| Every EFT invoice covers one month | Ordinary month or confirmed bridge plus next month | Preserve existing granted cover and settle any in-flight obligation before switching |
| Confirmation required for every statement match | Exact, unambiguous confirmed credits can auto-apply | Reuse common posting and audit; exceptions require admin review |
| Grace expiry drives automatic unpublish by time alone | Certified source watermark and unresolved-credit check | Continue reconciliation and protection while new issue is disabled |
| Legacy bank-feed envelope contains lines only | Separate certification of reviewed bank exports | Accept compatible line evidence without using it to advance lapse eligibility |

The [shared technical design](../05-technical-design-documents/README.md) describes contracts and locks. The [release runbook](../09-deployment-operational-documents/manual-eft-billing-runbook.md) defines activation evidence.
