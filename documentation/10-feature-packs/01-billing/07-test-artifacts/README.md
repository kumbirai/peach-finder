# Manual EFT test artifacts

| Artifact | Purpose |
|---|---|
| [Acceptance cases](02-test-cases/manual-eft-billing.md) | AC 1–30 preserve the release contract. AC 31–36 make time, retry, and rollout checks explicit. AC 37–42 verify launch inputs, source controls, retention and activation. |
| [Traceability matrix](traceability-matrix.md) | Maps each BIL-F requirement to the delivery slice and test evidence |
| [Live-stack Playwright design](03-playwright-designs/manual-eft-release.spec-design.md) | Owner/admin workflows, real PostgreSQL and statement ingress |
| [Operations evidence](../09-deployment-operational-documents/manual-eft-billing-runbook.md#release-and-rollback-gates) | Bank proof, runtime alerts, migration and rollback |

Execution is pending. Report unit, integration, browser, bank acceptance and operations evidence separately. Calendar and rounding cases are unit tests. Replay, simultaneous mutations and fail-closed decisions require committed before/after state in Postgres. The browser journey verifies real UI state and access. A bank test credit verifies production source behavior separately.
