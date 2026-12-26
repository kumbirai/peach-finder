# Deployment and operational documents

Runbooks and checklists for provisioning, releasing, and operating Peach Finder in production.

| Document | Purpose |
| -------- | ------- |
| [`production-deploy-checklist.md`](production-deploy-checklist.md) | First production (and repeat) release steps: DNS, secrets, OAuth, SMTP, migrations, processes, smoke checks |
| [Manual EFT billing runbook](../10-feature-packs/01-billing/09-deployment-operational-documents/manual-eft-billing-runbook.md) | Daily statement reconciliation, lapse holds, release evidence and rollback |

Related references:

- Site identity and SEO constants: `src/lib/seo/site.ts`
- Production boot gate: `src/lib/server/production-config.ts` (`PRODUCTION_REQUIRED_ENV`, `assertProductionConfig`)
- Example env layout: `.env.example`
- Approved runtime topology: `documentation/04-solution-architecture/hld.md` (web + worker, Postgres, MinIO, edge)