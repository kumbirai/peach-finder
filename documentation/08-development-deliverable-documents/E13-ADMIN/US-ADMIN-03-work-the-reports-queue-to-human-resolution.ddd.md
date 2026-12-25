---
title: DDD — US-ADMIN-03 — Work the reports queue to human resolution
updated: 2026-12-23
---

# US-ADMIN-03 — Work the reports queue to human resolution

**Epic:** Keep the platform honest (admin) (ADMIN) — `user-stories.md` §16
**Priority:** M

## 1. Story

As an admin, I want each report with reporter, reported party, reason, the content in context (for message reports: the reported thread), and the reported party's history, resolved by my explicit dismiss-with-note or act decision, so that nothing auto-resolves and nothing festers.

## 2. Acceptance criteria

- Every report reaches a recorded human resolution; nothing auto-resolves or auto-expires.
- Open reports against one party form one case. Each collapsed case row shows severity, open-report count, reasons, the reporter's name, and a one-line report excerpt. The queue sorts oldest-first (default), newest-first, or by highest severity, filters by reason, and states the page's overdue count once in the header. Severity orders the queue only and never resolves or acts on anything (FR-ADM-03).
- Given I select up to 25 cases and enter one dismissal note, when I review and then confirm the dismissal, then every open report in those cases is dismissed individually — each with the note, its own audit entry, and its reporter notified — and the result counts the reports dismissed. Reports already resolved are skipped and never counted. There is no bulk act (FR-ADM-03a).
- Message-content access exists *only* through a filed report's thread — the console has no general message-browsing capability.

## 3. Traces

FR-ADM-03, FR-ADM-03a, FR-ADM-04, FR-MSG-09.

## 4. Build blueprint

**Primary LLD module:** `moderation-admin` (`../../05-low-level-design/08-moderation-admin/moderation-admin-lld.md`)
**Supporting modules:** `trust-and-safety` (`../../05-low-level-design/07-trust-and-safety/trust-and-safety-lld.md`); `direct-messaging` (`../../05-low-level-design/05-direct-messaging/direct-messaging-lld.md`)

Implement against that module's data model (§3 of its LLD doc), API contract, and domain-events sections; do not re-derive data shapes here — the LLD is the single source of truth for schema and contracts. Build tasks:

- [x] Backend: implement/extend the endpoint(s) and event publishers/subscribers this story requires, per the primary module's API-contract and domain-events sections.
- [x] Frontend: implement the surface(s) this story is user-visible on on the SvelteKit client, matching the interactive prototype (`06-ui-ux-design/prototypes/seeker-and-provider-prototype.html`) pixel-for-pixel on tokens and in spirit on interaction.
- [x] Tests: runnable Playwright spec(s) authored from the relevant `07-test-artifacts/05-playwright-spec-designs/*.spec-design.md` file(s) and the story-level test cases in `07-test-artifacts/03-test-cases/`; unit/integration coverage per `05-low-level-design/14-test-strategy/test-strategy.md`'s module-by-module matrix.

## 5. Visual & UX acceptance (mission-driven)

This delivery's driving mission is a top-10-app bar on visual look, premium feel, and flawless usability (see `00-foundations/frontend-design-system-implementation.ddd.md`). Every surface this story touches must satisfy, at minimum:

- **Token conformance** — only Terracotta Deep (`#B34625`, action/availability) and Verified Pine (`#2F5D50`, trust/verification) carry meaning (Two-Hue Rule, `DESIGN.md` §2); no status is color-only (Never-Color-Alone Rule); shadows tint toward Terracotta/Ink, never neutral gray (Warm Shadow Rule, `DESIGN.md` §4); Fraunces appears only at Display/Headline scale (One-Serif Rule, `DESIGN.md` §3); interactive controls are full-pill (999px) per `DESIGN.md` §5, with the documented exceptions (inputs 14px, cards 20px/14px nested).
- **Accessibility** — WCAG 2.2 AA (4.5:1 text / 3:1 UI), ≥44px touch targets at 360px, a visible Terracotta focus ring on every focusable element (never a bare browser outline, never `outline: none` with nothing replacing it), and `prefers-reduced-motion` respected wherever this story's surface animates (`PRODUCT.md` Accessibility & Inclusion; `DESIGN.md` §5 Signature Component).
- **Perceived performance** — skeleton/optimistic states on the loading path, never a bare spinner (FR-UX-05); no visible layout shift as photography/content resolves; server-rendered meaningful content pre-hydration where this surface is a first-load entry point (FR-UX-08).
- **Release gate** — enforced by `07-test-artifacts/05-playwright-spec-designs/e2e-visual-quality-design-system.spec-design.md` and, where this story affects a measured budget, `e2e-performance-and-perceived-quality.spec-design.md`. Both are live-stack-seeded designs (`stub_mode: forbidden`); the runnable `.spec.ts` is written at implementation time against this DDD.

## 6. Definition of Done

- All acceptance criteria in section 2 verified against the live-seeded stack (`seed-core` or the relevant seed pack) — no stubbed HTTP, no `page.route` interception, per this project's live-stack-seeded testing convention.
- Visual regression baseline captured/approved for every surface this story adds or changes; token-conformance and accessibility assertions above pass.
- `07-test-artifacts/04-traceability-matrix.md` row for US-ADMIN-03 cross-references this DDD (applied in the stage-9 traceability pass).
- No application code exists yet for this story; this document is the blueprint an implementer builds from, not the implementation.

## 7. Implementation Notes

**Approach (2026-09-06):** Implemented the reports queue as a thin admin delivery surface over `trust-and-safety` facades, mirroring US-ADMIN-02 identity queue patterns. Added `listReportsQueue`, `getReportsQueueStats`, `getReportContext`, `dismissReport`, and `actOnReport` (unpublish only for the act path in this story). Message content for thread reports is exposed only via `direct-messaging.listThreadMessagesForReport`, gated on a matching filed report row — no general admin message browser. Migration `0019_us_admin_03_reports_queue.sql` adds `trust_and_safety.moderation_action`. Seed pack `scripts/seed-reports.ts` resets fixture reports each E2E boot. Playwright coverage lives in `testing/playwright/admin-reports-queue.e2e.ts` (extends the `e2e-report-resolution` design).

**Deviation:** Full moderation-action picker (remove photo/review, suspend, reinstate, revoke badge) is deferred to US-ADMIN-04; the reports queue "Take action" path supports `unpublish` only, which satisfies the E2E spec-design act example and links `moderation_action.report_id`.

**Follow-ups:** Wire remaining moderation commands and the moderation action panel (US-ADMIN-04); add `provider-profile.moderation-effect` worker subscriber if event-only unpublish is preferred over the synchronous facade call inside `actOnReport`.

### Pre-release UX audit remediation (2026-12-23)

Source: audit finding #25. Cases come from `reportCaseKey` (thread reports split by reporter; review vs reply split by author; otherwise one case per target) and are scored by `reportCaseSeverity` (`trust-and-safety/domain/report-case-severity.ts`). The `/admin/reports` form action `bulkDismiss` accepts 1–25 `reportId`s plus a 1–2000-character note, expands each to its open case via `findOpenReportCaseByMember`, and calls `dismissReport` once per member report (audit `report.dismiss` + `ReportResolved` each); `not_found` results are skipped. Covered by `admin-reports-queue.e2e.ts` ("bulk dismiss closes every open report in the selected case, once").
