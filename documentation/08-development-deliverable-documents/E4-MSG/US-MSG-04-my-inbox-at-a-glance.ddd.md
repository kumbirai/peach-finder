---
title: DDD — US-MSG-04 — My inbox, at a glance
updated: 2026-12-23
---

# US-MSG-04 — My inbox, at a glance

**Epic:** Contact & arrange by message (MSG) — `user-stories.md` §7
**Priority:** M

## 1. Story

As a provider juggling clients (Naledi), I want threads ordered by latest activity with unread indicators surfaced in the app chrome, so that no enquiry silently goes cold.

## 2. Acceptance criteria

- Thread list ordered by latest activity; unread state per thread; unread count in app chrome for both roles.
- Every thread row shows a last-message preview, or "No messages yet"; unread rows are visually distinct (dot, weight, surface) from read rows. An empty thread opens on "Start the conversation with {name}" with the counterpart's avatar instead of a blank pane.
- The provider (practice) inbox shows 30 threads per page with "Newer conversations" / "Older conversations" links, an All / Unread filter, and a "Find a conversation" search by seeker name (case-insensitive, ≤100 characters, `%` and `_` matched literally). Filter and search carry across pages; a filter with no matches says "No conversations match this filter." The dashboard inbox summary shows the latest 30 and flags when more exist (FR-MSG-06).
- The unread count badge sits on Messages only; Dashboard carries no duplicate message count.
- New-message notifications follow E12 rules (delay-if-unread email, batching, block silence).

## 3. Traces

FR-MSG-06, FR-MSG-07, FR-NOTIF-01/03.

## 4. Build blueprint

**Primary LLD module:** `direct-messaging` (`../../05-low-level-design/05-direct-messaging/direct-messaging-lld.md`)
**Supporting modules:** `user-notifications` (`../../05-low-level-design/11-user-notifications/user-notifications-lld.md`)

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
- `07-test-artifacts/04-traceability-matrix.md` row for US-MSG-04 cross-references this DDD (applied in the stage-9 traceability pass).
- No application code exists yet for this story; this document is the blueprint an implementer builds from, not the implementation.

## 7. Implementation Notes

**2026-09-05 — US-MSG-04 implemented**

- **Backend (`direct-messaging`):** `unread-queries.ts` adds per-thread and chrome-level unread counts; `ThreadSummary.unreadCount` on `listSeekerThreads` / `listProviderInbox`; `GET /api/messaging/threads` (optional `?audience=provider`) with `toThreadListItem` serializer; facade exports `countTotalUnreadForSeeker`, `countTotalUnreadForProviderOwner`, `areMessagesStillUnreadByRecipient`, `getThreadIdForMessage`.
- **Backend (`user-notifications`, supporting):** Migration `0015_us_msg_04_inbox_notifications.sql` for `notification_batch_window` and `block_cache`; `handleMessageSent` subscriber (in-app on first message, burst batching, email on flush if still unread); `flushDueNotificationBatchWindows` on worker minute tick; block-silence via `user-notifications.block-silence` / `UserUnblocked` subscribers.
- **Frontend:** `ThreadListItem.svelte` + `UnreadBadge.svelte` (dot + count per TC-MSG-VIS-03); `Navigation` shows seeker unread on Messages and provider unread on Dashboard; `+layout.server.ts` supplies `unreadCounts`; messages list and provider dashboard inbox use shared thread row component with activity time labels.
- **Tests:** `inbox-unread.integration.test.ts` (TC-MSG-04a); `message-notifications.integration.test.ts` (TC-NOTIF-03a/b, email suppress when read); `format-thread-time.test.ts`; Playwright `TC-MSG-04a` in `testing/playwright/messaging-live.e2e.ts`.
- **Assumption:** Push channel deferred (S-priority per FR-NOTIF-01); in-app + email-on-flush satisfy M baseline for this story. E2E stack runs dev server without worker — unread UI is DB-backed; notification subscriber is integration-tested directly.

### Pre-release UX audit remediation (2026-12-23)

Source: audit findings #5, #10 and #17. `listProviderInbox(db, ownerId, { limit, offset, unreadOnly, search })` (`direct-messaging/infra/messaging-commands.ts`) pages by `last_activity_at desc, id desc` and escapes LIKE metacharacters (`ESCAPE '\'`); `/messages` loads 31 rows to detect a next page and renders 30. `ThreadListItem` adds the preview fallback and unread treatment; `ThreadConversation` adds the empty-thread state; `Navigation` drops the Dashboard unread badge. Covered by `inbox-unread.integration.test.ts` (paging, unread filter, literal-wildcard search) and `one-person-both-roles.e2e.ts` (inbox search).
