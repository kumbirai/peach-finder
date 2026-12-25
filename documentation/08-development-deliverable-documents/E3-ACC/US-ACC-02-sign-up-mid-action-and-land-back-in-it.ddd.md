---
title: DDD — US-ACC-02 — Sign up mid-action and land back in it
updated: 2026-12-23
---

# US-ACC-02 — Sign up mid-action and land back in it

**Epic:** Get an account without losing my place (ACC) — `user-stories.md` §6
**Priority:** M

## 1. Story

As an anonymous seeker who tapped Message, I want a single-screen sign-up (one-tap OAuth or email+password) that returns me to the exact thing I was doing, so that the interruption costs me seconds, not my intent.

## 2. Acceptance criteria

- Given I tap an account-gated action, when I complete sign-up or sign-in, then I am returned to the same profile/thread with my context intact — including a message draft I had started composing.
- The interruption is one screen; Google OAuth is available at launch (Apple S); email+password always remains available.
- Gated-action links (Message, review, report, block) are root-relative (`/sign-in?returnTo=…`) so the flow never leaves the host the seeker is on; absolute `PUBLIC_APP_ORIGIN` URLs are reserved for emails and share links. The screen copy matches the flow: the account-creation subtitle invites a new seeker ("Create an account to connect with therapists near you."), and "Welcome back." appears only in sign-in mode.
- Given I registered by email, I must verify my email before my first message sends; the pending message is held and sent on verification, not lost.

## 3. Traces

FR-ACC-02, FR-ACC-05, FR-UX-06, SR-INT-04.

## 4. Build blueprint

**Primary LLD module:** `identity-and-access` (`../../05-low-level-design/01-identity-and-access/identity-and-access-lld.md`)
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
- `07-test-artifacts/04-traceability-matrix.md` row for US-ACC-02 cross-references this DDD (applied in the stage-9 traceability pass).
- No application code exists yet for this story; this document is the blueprint an implementer builds from, not the implementation.

## 7. Implementation Notes

### Session 2026-09-04 — feat/initial-implementation — Cursor

**Approach**

- Extended `identity-and-access` with seeker registration, password login, email verification, Google OAuth PKCE (Apple deferred per SRS D-7), session cookies, and `buildPostAuthRedirect` that routes gated `message` actions to `/messages/compose/:id` preserving `?draft=` query param.
- Added `direct-messaging` schema (`thread`, `message`, `pending_message`) and commands: `sendOrHoldMessage` (holds first message when email unverified), `releaseHeldMessagesForUser` (on `EmailVerified`), thread queries.
- Migration `drizzle/migrations/0002_us_acc_02_auth_messaging.sql` adds `oauth_link`, `email_verification_token`, and direct-messaging tables.
- UI: single-screen `/sign-in` (Google OAuth + email/password toggle), `/verify-email`, `/messages/compose/[providerId]` with server form action for send (progressive enhancement), profile contact bar appends sessionStorage draft via `static/message-draft-nav.js` (CSP-safe capture-phase listener).
- Dev helpers gated by `ALLOW_DEV_HELPERS=1`: verification token lookup, message-state probe for E2E.

**Deviations**

- Apple OAuth not implemented (Google only at launch per product scope).
- Compose send uses SvelteKit form action `?/send` rather than client-only fetch, so held-message status SSRs without waiting for hydration (required for Playwright live-stack tests).
- OAuth callback does not yet thread `messageDraft` through state cookie (email/password path fully supports draft continuity).

**Verification**

- `npm run check`, `npm run lint`, `npm run test` (59), `npm run test:integration` (3), `npm run boundaries`, `npm run build` — pass.
- `CI=1 npx playwright test e2e/sign-up-mid-action.e2e.ts` — 4/4 pass (TC-ACC-02a/c/d + axe on sign-in).

**Follow-ups**

- Thread `messageDraft` through Google OAuth state for TC-ACC-02b parity when OAuth credentials are configured in CI.
- Update `.env.example` with `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `ALLOW_DEV_HELPERS`.

### Pre-release UX audit remediation (2026-12-23)

Source: audit findings #6 and #23. `resolveProfileActionHrefs` / `gatedActionHref` no longer take an origin and emit root-relative `/sign-in?…` links (`profile-action-hrefs.test.ts`); `/sign-in` copy branches by mode. Covered by `application-improvements.e2e.ts` ("profile message links stay on the current host…").
