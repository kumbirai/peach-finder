---
title: DDD — US-ADMIN-04 — The only hands that take content down
updated: 2026-12-23
---

# US-ADMIN-04 — The only hands that take content down

**Epic:** Keep the platform honest (admin) (ADMIN) — `user-stories.md` §16
**Priority:** M

## 1. Story

As an admin, I want the explicit moderation actions — remove photo, remove review, unpublish profile (provider notified with reason; may edit and republish themself), suspend, reinstate, revoke identity badge — each demanding a recorded reason, so that takedown is always a reasoned human act.

## 2. Acceptance criteria

- These actions are the only mechanisms in the product that remove content; each requires an explicit reason; each notifies the affected party per E12; each is audit-logged in the same transaction (SR-APP-12).
- Admin unpublish is *not* a republish gate: the provider may edit and republish themself.
- The target is found by name, email, or ID and confirmed from a resolved preview; Record action stays disabled until a target is resolved and a reason entered, and the confirmation step remains.

## 3. Traces

FR-ADM-05, FR-TRUST-05, FR-ADM-08, SR-DATA-05.

## 4. Build blueprint

**Primary LLD module:** `moderation-admin` (`../../05-low-level-design/08-moderation-admin/moderation-admin-lld.md`)
**Supporting modules:** `trust-and-safety` (`../../05-low-level-design/07-trust-and-safety/trust-and-safety-lld.md`)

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
- `07-test-artifacts/04-traceability-matrix.md` row for US-ADMIN-04 cross-references this DDD (applied in the stage-9 traceability pass).
- No application code exists yet for this story; this document is the blueprint an implementer builds from, not the implementation.

## 7. Implementation Notes

**Approach (2026-09-06):** Implemented the full FR-ADM-05 moderation command set in `trust-and-safety` (`removePhoto`, `removeReview`, `unpublishProfile`, `suspendAccount`, `reinstateAccount`, `revokeBadge`) with schema-enforced reasons, idempotent `processed_admin_action` dedup, in-transaction audit entries, and `ModerationActionTaken` / `BadgeRevoked` outbox events. Suspension/reinstatement call `identity-and-access.applySuspension` / `applyReinstatement` synchronously in the moderation transaction. Event subscribers wired in the worker for `provider-profile`, `provider-reviews`, `media-processing`, `discovery-search`, and `user-notifications`. Admin delivery: six `POST /admin/api/trust/moderation/*` routes, `/admin/moderation` action panel, and reports-queue action picker extended to all action kinds. Tests: `moderation-commands.integration.test.ts`, `domain/moderation-actions.test.ts`, `testing/playwright/admin-moderation-actions.e2e.ts`.

**Deviation:** `actOnReport` invokes standalone moderation commands then resolves the report in a follow-up transaction (moderation commits first). Profile unpublish side effects are event-driven via `provider-profile.moderation-effect` rather than the synchronous `unpublishProfileForOwner` path US-ADMIN-03 used for the unpublish-only act shortcut.

**Follow-ups:** US-ADMIN-07 audit viewer; extend `e2e-review-lifecycle` once review submit flow lands in provider-reviews commands.

### Pre-release UX audit remediation (2026-12-23)

Source: audit finding #26. The moderation panel searches targets by name, email or ID (`/admin/api/trust/moderation/search`), shows a resolved target preview, and keeps **Record action** disabled until a preview and a reason exist; the action select uses the shared `AdminSelect`.
