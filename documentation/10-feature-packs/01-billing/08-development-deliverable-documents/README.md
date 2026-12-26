# Manual EFT development deliverables

Deploy all slices as one coordinated release. The proposed order allows isolated verification before activation and follows the [technical design](../05-technical-design-documents/README.md).

| Deliverable | Scope | Depends on |
|---|---|---|
| [BIL-01](EPIC-BIL-EFT/BIL-01.md) | Publication and reusable instructions | None |
| [BIL-02](EPIC-BIL-EFT/BIL-02.md) | Anniversary quote and interval invoices | BIL-01 |
| [BIL-03](EPIC-BIL-EFT/BIL-03.md) | Settlement and credit | BIL-02 |
| [BIL-04](EPIC-BIL-EFT/BIL-04.md) | Statement batches and exception admin | BIL-01 for ownership, BIL-03 for posting |
| [BIL-05](EPIC-BIL-EFT/BIL-05.md) | Lifecycle, reminders and reactivation | BIL-02, BIL-03, BIL-04 |
| [BIL-06](EPIC-BIL-EFT/BIL-06.md) | Migration, observability and release evidence | BIL-01–05 |

Begin with the existing workflow baseline, then verify each dependency with the real application. Stage the additive schema and compatibility reads before new issue. Exercise the flagged target in a release rehearsal and enable it in production only after recorded BIL-E01–E05 evidence clears the [runbook gates](../09-deployment-operational-documents/manual-eft-billing-runbook.md#release-and-rollback-gates).

## Implementation driver

[implement-bil-manual-eft-billing.sh](../../../../scripts/implement-bil-manual-eft-billing.sh) drives this exact sequence using `grok` with default model `grok-4.7-high`. Creating the script does not start implementation. Preview from the repository root:

```bash
scripts/implement-bil-manual-eft-billing.sh --dry-run
scripts/implement-bil-manual-eft-billing.sh --list --wave W1
```

After preserving existing work and explicitly choosing to launch implementation, run the same script without `--dry-run`, optionally with `--only BIL-01` or `--start-from BIL-0N`. `MODEL` or `--model` selects another model; `AGENT_BIN` selects the Grok executable; `LOG_DIR` defaults to ignored `logs/implementation-bil`. `--help` describes all controls.

Each story runs implementation, separate `/impeccable critique` and `/impeccable polish` agents for every built/allocated screen, adversarial review/fix, supervisor-executed verification commands, independent stranger-test acceptance and a mandatory local commit. Unit and integration checks require fresh positive JUnit reports; live Playwright requires its real JSON report with no failures/skips/flakes. Production BIL-E01–E05 evidence remains a separate release gate. The driver never pushes, deploys, enables production flags or creates real-money transactions.
