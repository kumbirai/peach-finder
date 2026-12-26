# Manual EFT verification traceability

Start with the [BRD decision index](../00-business-requirements/billing-business-requirements.md#14-decision-index) and [project billing trace](../../../07-test-artifacts/04-traceability-matrix.md#manual-eft-launch-target). Verify the FRs in the [functional contract](../01-functional-requirements-specification/manual-eft-billing-frs.md), NFRs in the [SRS](../02-system-requirements-specification/manual-eft-billing-srs.md), build slices in the [DDD index](../08-development-deliverable-documents/README.md), and planned evidence in [acceptance cases](02-test-cases/manual-eft-billing.md#acceptance-matrix).

| Functional requirement | Primary story | Acceptance cases |
|---|---|---|
| BIL-F01 | BIL-06 | AC 30, 35 |
| BIL-F02 | BIL-03 | AC 15, 17, 28, 32 |
| BIL-F03 | BIL-01 | AC 4–6, 35–36 |
| BIL-F04 | BIL-02 | AC 8–10, 14, 24, 34 |
| BIL-F05 | BIL-01 | AC 1–2 |
| BIL-F06 | BIL-01 | AC 3, 7 |
| BIL-F07 | BIL-02 | AC 12–13, 32 |
| BIL-F08 | BIL-02 | AC 10–12, 32 |
| BIL-F09 | BIL-02 | AC 13 |
| BIL-F10 | BIL-02 | AC 7–10 |
| BIL-F11 | BIL-02 | AC 8–10 |
| BIL-F12 | BIL-02 | AC 11–12, 32 |
| BIL-F13 | BIL-05 | AC 31 |
| BIL-F14 | BIL-03 | AC 16, 18 |
| BIL-F15 | BIL-01 | AC 4, 26 |
| BIL-F16 | BIL-03 | AC 14, 17–18, 32 |
| BIL-F17 | BIL-03 | AC 19, 31 |
| BIL-F18 | BIL-05 | AC 20, 24 |
| BIL-F19 | BIL-04 | AC 17, 27, 33 |
| BIL-F20 | BIL-04 | AC 5–6, 15, 17 |
| BIL-F21 | BIL-03 | AC 15–17, 32 |
| BIL-F22 | BIL-03 | AC 16–18, 28 |
| BIL-F23 | BIL-04 | AC 6, 19, 28, 36 |
| BIL-F24 | BIL-05 | AC 20, 31 |
| BIL-F25 | BIL-05 | AC 21–23, 33 |
| BIL-F26 | BIL-05 | AC 25 |
| BIL-F27 | BIL-05 | AC 15, 20, 24, 34 |
| BIL-F28 | BIL-04 | AC 6, 26–28 |
| BIL-F29 | BIL-04 | AC 26, 28–29, 36 |
| BIL-F30 | BIL-06 | AC 29, 36 |
| BIL-F31 | BIL-02 | AC 11–12, 32 |
| BIL-F32 | BIL-03 | AC 12, 15, 17, 32 |
| BIL-F33 | BIL-05 | AC 21–23, 27, 31, 33–35 |

Use the [test index](README.md) for evidence types. AC mappings are planned coverage; record the actual run when implemented.

## Launch evidence coverage

| Launch decision | System requirements | Story | Additional acceptance cases |
|---|---|---|---|
| BIL-L01 — Configuration | BIL-S01/02/06 | BIL-01/02/05 | AC 37 |
| BIL-L02 — Beneficiary | BIL-S02/04/05 | BIL-01/04 | AC 38 |
| BIL-L03 — Statement authority | BIL-S03/04/05 | BIL-03/04/05 | AC 39 |
| BIL-L04 — Calendar and alert thresholds | BIL-S01/04/06 | BIL-05/06 | AC 40 |
| BIL-L05 — Retention | BIL-S02/03/05 | BIL-04/06 | AC 41 |
| BIL-L06 — Activation evidence | BIL-S07 | BIL-06 | AC 42 |

The additional cases verify the [launch decisions](../09-deployment-operational-documents/launch-inputs-and-evidence.md). Bank and production evidence still require witnessed execution.
