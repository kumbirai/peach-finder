---
title: DDD — US-VIEW-02 — Honest presence, not surveillance
updated: 2026-12-23
---

# US-VIEW-02 — Honest presence, not surveillance

**Epic:** Judge a provider from their profile (VIEW) — `user-stories.md` §5
**Priority:** M

## 1. Story

As a seeker, I want to see whether the provider is online or roughly when they were last active, so that I can gauge whether to expect a quick reply — without anyone being trackable.

## 2. Acceptance criteria

- Online status shows "online" (recent heartbeat) or coarse buckets only: "today", "this week", "a while ago". Exact last-seen timestamps are never exposed by UI or API (server-side coarsening, SR-APP-06). The UI renders one scale everywhere — "Active today" → "Active this week" → no label; the "a while ago" bucket shows nothing rather than a stale-sounding claim (FR-PROF-06).
- Response time appears in honest buckets ("usually replies within 30 minutes / within a few hours / within a day"); providers with too little data show no claim rather than a fabricated one.

## 3. Traces

FR-PROF-06, FR-MSG-08, SR-APP-06.

## 4. Build blueprint

**Primary LLD module:** `provider-profile` (`../../05-low-level-design/02-provider-profile/provider-profile-lld.md`)
**Supporting modules:** `direct-messaging` (`../../05-low-level-design/05-direct-messaging/direct-messaging-lld.md`)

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
- `07-test-artifacts/04-traceability-matrix.md` row for US-VIEW-02 cross-references this DDD (applied in the stage-9 traceability pass).
- No application code exists yet for this story; this document is the blueprint an implementer builds from, not the implementation.

## 7. Implementation Notes

### Session 2026-09-05 — feat/initial-implementation — Cursor Composer (US-VIEW-02)

- **Backend:** Added migration `0012_us_view_02_presence.sql` (`direct_messaging.presence` unlogged table + `message_sender_sent_idx`). Updated `getPresence` to coarsen from `GREATEST(last_heartbeat_at, latest message sent_at)` per direct-messaging LLD §5.3. Added `upsertPresenceHeartbeat` facade for heartbeat writes. Response-time remains median-first-reply with minimum 3 samples (`null` = no claim).
- **Frontend:** No new surface — US-VIEW-01 `PublicProfileView` already renders coarse labels via `formatOnlineStatus` / `formatResponseTime`; this story hardens server-side coarsening and omits response-time markup when `null`.
- **Seed:** `seedView02PresenceFixtures` gives Thandi M. a message from two days ago (coarse presence, not online) with no first-reply samples (no response-time claim). Amara retains three samples for positive-path coverage.
- **Tests:** `presence-contract.test.ts`, extended bucket/display/serializer tests, `presence-read.integration.test.ts`, `presence-honesty.integration.test.ts` (TC-VIEW-02a/b), Playwright TC-VIEW-02a/b in `search-to-contact.e2e.ts`.
- **Assumption:** Daily `response_time_stat` materialized rollup and WebSocket `presence.heartbeat` delivery remain US-MSG scope; profile reads use live computation and message/heartbeat data until those land.

### Pre-release UX audit remediation (2026-12-23)

Source: audit finding #34. `formatOnlineStatus` (`src/lib/profile-display.ts`) returns no label for the "a while ago" bucket; the API bucket is unchanged (SR-APP-06).
