# Feature-pack coverage review

The reference is CheckinPrep’s Stripe billing and host payouts feature pack at `documentation/10-feature-packs/08-stripe-billing-and-host-payouts/` in the CheckinPrep repository. Its numbering and artifact roles inform this pack. Stripe Connect, guest checkout, payout routing, foreign-exchange handling and host payout proof belong to CheckinPrep’s product scope. Peach Finder’s comparable financial controls apply to provider listing invoices, confirmed inbound EFT credits, and recorded refunds.

| Stage | CheckinPrep reference coverage | Peach Finder before this pass | Where to verify coverage now |
|---|---|---|---|
| 00 BRD | Product scope, risks, decisions and acceptance | Billing BRD and decision index | [Billing BRD](00-business-requirements/billing-business-requirements.md) |
| 01 FRS | Functional modules, workflows, roles and criteria | One functional contract elsewhere in the repo | [Requirements, roles and workflows](01-functional-requirements-specification/README.md) and [test trace](07-test-artifacts/traceability-matrix.md) |
| 02 SRS | System requirements, acceptance and traceability | Two project-level requirement extensions | [System acceptance and trace](02-system-requirements-specification/manual-eft-billing-srs.md) |
| 03 Stories | Epic, scoped stories, use cases and open questions | Existing project-level provider/admin stories | [Epic, use cases and six delivery slices](03-user-stories/README.md) |
| 04 HLD | Ownership, domain/security model and supersession | A single project architecture decision and limited flows | [Ownership, failure boundaries and replaced behavior](04-solution-architecture/README.md) |
| 05 TDD | Shared contracts and detailed designs tied to stories | One technical design with proposed model and routes | [Shared design and cross-story contracts](05-technical-design-documents/README.md) plus each story’s [implementation plan](08-development-deliverable-documents/README.md) |
| 06 UX | Route inventory, screen specs and cross-cutting status copy | A paragraph in the project UX rules | [Provider screens, admin workflows and status model](06-ui-ux-design-documents/README.md) |
| 07 Test | Test plans, case suites, live-stack designs and evidence | 30 acceptance cases plus one amendment in a shared journey | [Cases, coverage by requirement and dedicated journey](07-test-artifacts/README.md) |
| 08 DDD | Story-level build plans, implementation order and evidence | Sequence embedded in one project-level DDD | [Six deliverables and dependency order](08-development-deliverable-documents/README.md) |
| 09 Operations | Reference pack’s release material is distributed across design and verification | Project checklist and a runbook | [Dedicated operations and release evidence](09-deployment-operational-documents/manual-eft-billing-runbook.md) |

## Release decisions and evidence

The [launch input record](09-deployment-operational-documents/launch-inputs-and-evidence.md) closes the previous design questions: price and grace defaults, beneficiary authorization, statement authority, holiday sources, alert thresholds and retention. [Activation evidence](09-deployment-operational-documents/launch-inputs-and-evidence.md#bil-l06--activation-evidence) tracks the production facts and rehearsal results required before issue can be enabled. The [runbook](09-deployment-operational-documents/manual-eft-billing-runbook.md) defines the order and stop criteria.
