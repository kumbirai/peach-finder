---
title: Peach Finder — Test Cases — Billing, Analytics & Privacy
updated: 2026-12-23
---

# Test Cases — Billing, Analytics & Privacy (BILL, ANLY, PRIV)

## Document Control

| Field | Value |
|---|---|
| Upstream | `user-stories.md` §14 (E11 BILL), §13 (E10 ANLY), §17 (E14 PRIV), `frs.md` §13 MONET / §12 ANLY / §16 PRIV |
| Seed pack | `seed-billing` for BILL; `seed-core` for ANLY/PRIV |
| Status | Living document — updated in place |
| Note | Billing idempotency is this platform's other stop-the-line risk class alongside human-only moderation (`01-test-strategy.md` §2.2/§6). Every webhook/state-transition case here is written to fail on any double-charge, double-grant, or corrupted transition. |

## US-BILL-01 (M) — A free period I can trust

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-BILL-01a | Clock starts at publish, not registration | Provider registered 5 days ago, publishes today | Free-period start = today's publish timestamp |
| TC-BILL-01b | End date and consequence always visible | View provider dashboard at any point in the free period | Free-period end date and what happens after are shown |
| TC-BILL-01c | Trial-ending notification fires | Provider approaches the configured trial-ending threshold | "Trial ending soon" notification dispatched per E12 rules |

**Traces:** FR-MONET-01, FR-MONET-02, FR-ADM-06.

## US-BILL-02 (M) — One free period per person, enforced quietly

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-BILL-02a | Re-registration with used number resumes, doesn't grant new trial | Register a new account with a phone number that already has `phone_registry_history` | Resulting subscription starts directly in prior/payment-required billing state, not a fresh free period |
| TC-BILL-02b | Messaging is plain, not accusatory | Trigger the resumed-state case | Copy states the resumed billing state factually, with no accusatory framing |

**Traces:** FR-MONET-03.

## US-BILL-03 (M) — Painless self-serve billing

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-BILL-03a | Card capture never touches Peach Finder | Add a payment method | Card entry happens via PSP-hosted/tokenized capture; raw card data never appears in Peach Finder request logs or storage (SAQ-A) |
| TC-BILL-03b | Price shown before purchase | Attempt to add featuring | Price displayed before the purchase is confirmed |
| TC-BILL-03c | Cancel renewal keeps listing live to period end | Cancel renewal mid-period | Listing stays live/discoverable until the paid period's end, then follows the lapse lifecycle |
| TC-BILL-03e | The R1 card check is refunded | Save a card; run the billing tick; deliver `refund.processed` | One refund request queued per authorization; sent once (a lost response is looked up, not re-sent); closed by the webhook; a refusal is marked failed and audited |
| TC-BILL-03f | Dashboard refunds land on the invoice | Pay by card; deliver `refund.processed` twice for a partial refund, then one for the rest, then one more | Partial recorded once; invoice `refunded` once fully refunded; the extra is capped (nothing recorded); listing state unchanged; `refund.failed` changes nothing |
| TC-BILL-03d | Itemized billing history | View billing history after 2+ billing events | Itemized receipts available for each |

**Traces:** FR-MONET-06, SR-INT-03, SR-PRIV-03.

## US-BILL-04 (M) — Lapse with grace, return instantly

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-BILL-04a | Grace period, listing stays live, dunning sent | Seeded `Grace`-state provider | Listing remains publicly discoverable throughout grace; dunning notifications dispatched |
| TC-BILL-04b | Auto-unpublish at grace end, data retained | Grace period elapses unpaid | Profile auto-unpublished; all profile data/media/reviews retained intact |
| TC-BILL-04c | Instant republish on payment, no review step | Pay while `Unpublished` | Profile republished immediately; no admin review step anywhere in the path |
| TC-BILL-04d | Webhook idempotency — no double-charge/transition | Replay the identical PSP webhook event ID twice | Exactly one state transition, one invoice, one audit entry; second call is a fast no-op with zero side effects |
| TC-BILL-04h | Webhook source address (production) | Send a validly signed Paystack webhook from a non-Paystack address in production | 403 before the body is read; Paystack's published addresses (or `PAYSTACK_WEBHOOK_ALLOWED_IPS`) are accepted |
| TC-BILL-04e | Webhook signature verification | Send a tampered-payload webhook with an invalid signature | Rejected with 401 before touching any state or `processed_payment_events` record |
| TC-BILL-04f | Daily job heals a missed webhook | Simulate a PSP event that never arrives, run the daily lifecycle job | `free_listed → grace → unpublished` still transitions correctly from stored timestamps alone |
| TC-BILL-04g | Lapse messaging framed as billing, not moderation | View all copy shown during grace/unpublish | No moderation-toned language anywhere in the flow |

**Traces:** FR-MONET-04, SR-APP-12, FR-NOTIF-01.

## US-BILL-05 (M) — Buy fair featuring

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-BILL-05a | Featuring requires active listing | Attempt to buy featuring on a lapsed listing | Blocked until the listing itself is active |
| TC-BILL-05b | Listing lapse auto-suspends featuring | Provider with active featuring enters `Grace` then `Unpublished` | Featuring is force-lapsed in the same transaction as the listing transition — never a separate async step, never a hidden provider shown as featured |
| TC-BILL-05c | Ranking/labeling behaves per US-DISC-06 | Featured provider appears in results | Same rules as `TC-DISC-06b/c` apply unchanged |

**Traces:** FR-MONET-05, FR-SRCH-08.

---

## US-BILL-06 (M) — Pay without a card

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-BILL-06a | Only enabled rails offered | Set `enabled_rails` to `['card','manual_eft']`; open billing page; POST a `voucher` top-up directly | Page shows card + EFT only; API returns 412 `RAIL_DISABLED` |
| TC-BILL-06b | Manual EFT listing instructions | Open a renewal or choose a new billing day | Show the permanent reference and the correct ordinary or combined quote. Verify eligibility, quote changes and historical aliases with [AC 4–13](../../10-feature-packs/01-billing/07-test-artifacts/02-test-cases/manual-eft-billing.md#acceptance-matrix). Existing one-month/per-invoice assertions cover the earlier implementation. |
| TC-BILL-06c | Voucher pays the month, overflow to credit | Fake full-value-only issuer; redeem a voucher worth more than the price | Invoice paid with `rail = voucher`; credit balance = voucher − price; credit shown on billing page |
| TC-BILL-06d | Partial-redemption issuer takes only the amount due | Fake partial issuer; redeem a voucher worth more than the price | Exactly the price redeemed; no credit entry |
| TC-BILL-06e | Voucher PIN never persisted | Redeem a voucher (success and failure) | PIN absent from request logs, DB rows and audit (only issuer + last 4) |
| TC-BILL-06f | Wrong PINs throttled, generically | Submit `voucher_max_attempts_per_hour` + 1 PINs in an hour | Each wrong PIN returns the same `VOUCHER_REJECTED` copy; the attempt over the limit returns 429 `VOUCHER_ATTEMPTS_EXCEEDED` |
| TC-BILL-06g | Voucher timeout never redeems twice | Fake issuer times out after redeeming; provider retries | Adapter resolves the first attempt via `status`; exactly one redemption and one paid invoice |
| TC-BILL-06h | Paystack EFT / Capitec Pay top-up lands via webhook | Start a `paystack_eft` top-up; replay the `charge.success` webhook twice | One paid invoice with `rail = paystack_eft`; `renewal_mode` stays `prepaid`; no authorization stored |
| TC-BILL-06i | Open-banking top-up, signature first | Send an open-banking webhook with a bad signature, then a valid one twice | 401 with no ledger row; then exactly one paid invoice |
| TC-BILL-06j | Prepaid reminder, then "top up" grace | Prepaid listing approaching period end with no credit; run daily job across the end | `TopUpDueSoon` once; then `GraceEntered` reason `top_up_due`; dunning copy says "top up", never "card failed" |
| TC-BILL-06k | Credit pays the renewal before grace | Prepaid listing with credit ≥ price at period end; run daily job | Period extended one month from credit; no grace; credit reduced by price |
| TC-BILL-06l | Non-card payment republishes instantly | Unpublished listing; pay by voucher | Republished immediately; no review step anywhere |
| TC-BILL-06m | Paying early loses no days | `paid_listed` with 10 days left; top up | `current_period_ends_at` = previous end + 1 month |
| TC-BILL-06n | Disabled card rail degrades to prepaid | Card-mode listing; remove `card` from `enabled_rails`; run daily job at period end | No charge attempted; grace reason `top_up_due`; billing page offers the remaining rails |

**Traces:** FR-MONET-10, FR-MONET-11, SR-INT-08, SR-SEC-10.

---

## US-BILL-07 (M) — Losing a payment provider never costs me my listing

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-BILL-07a | Pause stops lapse, not payments | Set `lapse_paused = true`; seed providers overdue, in grace and past grace end; run daily job; pay one by EFT | Nobody enters grace or is unpublished; the EFT payment lands normally |
| TC-BILL-07b | Ending the pause re-arms a full grace | Set `lapse_paused = false` | Every in-grace provider gets `grace_ends_at = now + grace_period_days` and `GraceEntered` reason `holiday_ended`; overdue providers enter a full grace on the next daily run |
| TC-BILL-07c | Pause is idempotent and audited | Re-deliver the same `ConfigChanged` twice | One `lapse_pause` row opened/closed; config change audit-logged once |
| TC-BILL-07d | EFT works with every PSP off | `enabled_rails = ['manual_eft']`, no PSP credentials | Provider can start an EFT top-up; admin can apply it; listing becomes `paid_listed` |

**Traces:** FR-MONET-12, SR-AVL-06.

**W-guard:** TC-BILL-GUARD-01 — audit every screen for any seeker-to-provider payment affordance (checkout, deposit, tip, "pay through us"); none may exist (FR-MONET-08). This includes the non-card rails: EFT references, vouchers and top-ups exist only on provider billing surfaces.

---

## US-ANLY-01 (M) — My four numbers

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-ANLY-01a | Exactly the BR-17 metric set, with trend + comparison | View dashboard at default 30-day range | Profile views, search appearances, contact requests, most-searched services each show current total, trend, prior-period comparison |
| TC-ANLY-01b | Range selector | Switch between 7/30/90-day ranges | Metrics recompute correctly per range |
| TC-ANLY-01c | Definitions shown in-product | Locate metric definitions on the dashboard | View/appearance/contact defined exactly per FR-ANLY-02 wording |

**Traces:** FR-ANLY-01, FR-ANLY-02.

## US-ANLY-02 (M) — Aggregate always, identifiable never

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-ANLY-02a | No per-viewer identification anywhere | Inspect every analytics API response and UI surface | No field or view exposes who viewed/searched |
| TC-ANLY-02b | Small-count floor | Provider with 3 profile views in the period | Dashboard shows "< 5", never the literal small number |

**Traces:** FR-ANLY-03, FR-PRIV-06, SR-APP-08.

## US-ANLY-03 (M) — Demand signal I can act on

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-ANLY-03a | Platform-wide top tags with own tags highlighted | View "most-searched services" on a provider who doesn't offer a trending tag | Trending tag shown; provider's own offered tags visually distinguished from tags they don't offer |

**Traces:** FR-ANLY-04.

## US-ANLY-04 (S) — Cause and effect on the chart

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-ANLY-04a | Event annotations on trend chart | Provider went available 5× and became featured within the chart's period | Both event types annotated on the chart at their correct dates |

**Traces:** FR-ANLY-05.

**W-guard:** TC-ANLY-GUARD-01 — confirm no seeker-facing analytics, funnels, or export exist anywhere (FR-ANLY-06).

---

## US-PRIV-01 (M) — My number leaks nowhere I didn't allow

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-PRIV-01a | Server-side absence, not CSS-hidden | Provider phone-visibility OFF, anonymous request | Raw server response contains no phone field/value — verified at the network layer, not just the rendered DOM |

**Traces:** FR-PRIV-01, FR-PROF-08, SR-SEC-09. (Cross-ref `TC-PONB-07a`.)

## US-PRIV-02 (M) — My address isn't in the system at all

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-PRIV-02a | No street-address field anywhere | Audit every provider-facing form and the underlying schema | No field exists for street address at any granularity finer than area |
| TC-PRIV-02b | EXIF/GPS stripped | Cross-ref `TC-PONB-03c` | Same result applies |

**Traces:** FR-PROF-04, FR-PRIV-02, SR-MEDIA-03.

## US-PRIV-03 (M) — Data that expires on schedule

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-PRIV-03a | Identity docs purge ≤90 days post-decision | Seed a decided case at exactly 90 days and at 89 days | 90-day case purged (photo objects gone, decision metadata retained); 89-day case not yet purged |
| TC-PRIV-03b | Dormant thread purge at 24 months | Seed a thread with no activity for 24 months, and one at 23 months | 24-month thread purged; 23-month thread retained |
| TC-PRIV-03c | Deletion anonymization ≤30 days | Cross-ref `TC-ACC-05d` | Same result applies |
| TC-PRIV-03d | Raw analytics destroyed ≤90 days | Seed raw analytics events at 90 and 89 days | 90-day events destroyed, aggregates survive; 89-day events still present |

**Traces:** FR-PRIV-03/04/05, SR-DATA-03, SR-APP-10, SR-PRIV-05.

## US-PRIV-04 (M) — Terms I actually agreed to

| TC ID | Scenario | Steps | Expected result |
|---|---|---|---|
| TC-PRIV-04a | Links present in all three locations | Check footer, sign-up, provider onboarding | Privacy policy and ToS linked from all three |
| TC-PRIV-04b | Affirmative acceptance required at registration | Attempt registration without checking acceptance | Registration blocked until affirmative acceptance is given |

**Traces:** FR-PRIV-07.

## Visual & interaction quality (billing/analytics surfaces)

| TC ID | Scenario | Expected result |
|---|---|---|
| TC-BILL-VIS-01 | Billing state never uses moderation-toned color | Grace/Unpublished states use neutral/informational styling, not a "violation" red or warning treatment that implies wrongdoing |
| TC-ANLY-VIS-01 | Charts use the accessible palette, never color-only encoding | Trend-chart series are distinguishable by more than hue alone (pattern/label), consistent with the Never-Color-Alone Rule's spirit |
