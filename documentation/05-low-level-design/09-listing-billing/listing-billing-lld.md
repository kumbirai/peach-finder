---
title: Peach Finder — LLD — Billing (Monetization)
updated: 2026-12-23
---

# Billing Module — Low-Level Design

> **Manual EFT launch target:** See the [manual EFT LLD](../../10-feature-packs/01-billing/05-technical-design-documents/shared/manual-eft-billing-lld.md). The invoice reference, expiry, fixed one-month top-up, and admin-confirmation flow below document the existing implementation.

## 1. Document Control

| Field | Value |
|---|---|
| Product | Peach Finder |
| Module | `listing-billing` (`src/lib/server/modules/listing-billing/`, Postgres schema `listing_billing`) |
| Owner | Kumbirai (kumbirai@gmail.com) |
| Upstream | FRS §13 FR-MONET-01..12, §11 FR-ADM-06, FR-ADM-10; SRS SR-INT-03, SR-INT-08, SR-APP-10, SR-APP-12, SR-AVL-06, SR-PRIV-03; HLD §6.1 (`listing-billing` row), §7.3 (webhook flow), HLD-DEC-12 (Paystack), HLD-DEC-13 (non-card rails); clean-code-guidelines §12 (`listing-billing` row); user-stories §14 E11, §19.6 |
| Foundations (imported, not restated) | `shared-kernel.md` §5 (Money), §6 (outbox/idempotency), §7 (audit); `api-conventions.md` §5 (webhook idempotency contract), §3 (envelope/errors); `event-catalog.md` (billing events, `listing-billing.state_transition` audit, billing error codes); `security-implementation.md` §6 (config cache) |
| Cross-module shapes consumed | `identity_and_access.phone_registry_history` (facade — anti-abuse, §9), `provider_profile.provider_profile` (subscribes `ProviderPublished`; publishes `ListingLapsed`/`SubscriptionActivated` that provider subscribes to), `platform_configuration.config` pricing keys (facade — §8) |
| Status | Living document — updated in place |

**Highest-consequence stance.** Every path in this module is on the money/idempotency critical path. Two invariants hold everywhere and are restated at each use site: **(a) money is integer cents ZAR** (shared-kernel §5, never float); **(b) every subscription/invoice state transition is idempotent, transactional, and audit-logged in the same transaction** (SR-APP-12). Lifecycle is **re-derivable from stored facts** — a missed webhook heals via the daily job (§5). **Billing never writes to `provider-profile`'s schema** — it affects publish state only by publishing events `provider-profile` subscribes to. **(c) Every rail lands through the same transitions** — card, Paystack EFT, open banking, voucher, manual EFT and account credit all end in one `recordPayment` application function (§13.2) that calls the §4 transition functions; no rail has its own path to `paid_listed`.

---

## 2. Module purpose & scope

| In scope | Requirement |
|---|---|
| Listing subscription lifecycle (building → free → paid → grace → unpublished) | FR-MONET-01/02/04; §19.6 |
| Free period start on first publish + one-per-phone anti-abuse | FR-MONET-02/03 |
| Featuring add-on, independent lapse, force-lapse on listing state change | FR-MONET-05 |
| Paystack recurring charges, signed idempotent webhooks, refunds (dashboard-issued) | SR-INT-03, HLD-DEC-12 |
| Self-serve billing (payment method, see-price, cancel-renewal, history) | FR-MONET-06 |
| Daily re-derivation job (trial-end, grace, unpublish, dunning) | SR-APP-10, SR-APP-12 |
| Integer-cents money, SAQ-A (no card data on platform) | shared-kernel §5, SR-PRIV-03 |
| Non-card rails (manual EFT, vouchers, Paystack EFT/Capitec Pay, open banking), prepaid mode | FR-MONET-10, SR-INT-08, HLD-DEC-13 — §13 |
| Account credit ledger | FR-MONET-11 — §13.6 |
| Billing holiday (platform-wide lapse pause) | FR-MONET-12, SR-AVL-06 — §13.7 |
| EFT reconciliation + non-card refund recording (admin) | FR-ADM-10 — §13.4 |

| Explicitly NOT in scope | Where |
|---|---|
| Seeker→provider session payment (no checkout/deposits/tips ever) | FR-MONET-08 (product has no such flow; guards FR-MSG-10) |
| Tiered plans, coupons, auctions, commissions, multi-month prepayment | FR-MONET-09 (W) |
| Storing raw PAN/card data | SR-PRIV-03 — Paystack hosted tokenization only |
| Writing `provider_profile.publish_state` | `provider-profile` (reacts to our events) |

---

## 3. Data model — `listing-billing` schema

All money columns are `integer` cents (shared-kernel §5). All timestamps `timestamptz` UTC (shared-kernel §4).

```sql
-- One listing subscription per provider (FR-MONET-01)
create table listing_billing.subscription (
  id                     uuid primary key,                         -- SubscriptionId (UUIDv7)
  provider_profile_id    uuid not null unique,                     -- provider_profile.provider_profile (no cross-FK per shared-kernel §10); UNIQUE = one per provider
  state                  text not null,                            -- 'building'|'free_listed'|'paid_listed'|'grace'|'unpublished'
  trial_ends_at          timestamptz,                              -- set on first publish (FR-MONET-02); null before publish / after conversion
  grace_ends_at          timestamptz,                              -- set on entering grace; null otherwise
  current_period_ends_at timestamptz,                              -- paid period end (drives renewal + cancel-at-period-end)
  cancel_at_period_end   boolean not null default false,           -- FR-MONET-06 cancel renewal (stays live to period end)
  psp_customer_ref       text,                                     -- Paystack customer code; null until a payment method is added
  psp_customer_email     text,                                     -- email Paystack holds for the customer (charge_authorization requires it); captured at authorization verify
  phone_history_ref      text,                                     -- phone_hash from identity anti-abuse link (FR-MONET-03, §9)
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint subscription_state_chk check (state in
    ('building','free_listed','paid_listed','grace','unpublished'))
);
-- Renewal mode is derived, not stored: 'card' when an authorization (+ customer email) is on file,
-- otherwise 'prepaid' (§13.1). Storing it would be a second copy of the same fact that could drift.
create index subscription_state_idx        on listing_billing.subscription (state);
create index subscription_trial_due_idx    on listing_billing.subscription (trial_ends_at) where state = 'free_listed';
create index subscription_grace_due_idx    on listing_billing.subscription (grace_ends_at) where state = 'grace';
create index subscription_renewal_due_idx  on listing_billing.subscription (current_period_ends_at) where state = 'paid_listed';

-- Featuring add-on, INDEPENDENT lifecycle (FR-MONET-05)
create table listing_billing.featuring_addon (
  id                     uuid primary key,
  subscription_id        uuid not null references listing_billing.subscription(id),
  state                  text not null,                            -- 'active'|'lapsed'
  current_period_ends_at timestamptz,                              -- independent renewal clock
  cancel_at_period_end   boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint featuring_state_chk check (state in ('active','lapsed'))
);
create unique index featuring_one_active_idx on listing_billing.featuring_addon (subscription_id) where state = 'active';  -- at most one active add-on per subscription
create index featuring_renewal_due_idx on listing_billing.featuring_addon (current_period_ends_at) where state = 'active';

-- Invoices / receipts (FR-MONET-06 itemized history)
create table listing_billing.invoice (
  id               uuid primary key,                               -- InvoiceId
  subscription_id  uuid not null references listing_billing.subscription(id),
  line_item        text not null,                                  -- 'listing'|'featuring' (itemization)
  amount_cents     integer not null,                               -- integer cents ZAR (shared-kernel §5)
  currency         text not null default 'ZAR' check (currency = 'ZAR'),
  status           text not null,                                  -- 'pending'|'paid'|'failed'|'refunded'|'void'
  rail             text,                                           -- while pending: the rail of the current attempt; once paid: the rail that settled it
                                                                   --   'card'|'paystack_eft'|'open_banking'|'voucher'|'manual_eft'|'credit' (§13)
  psp_invoice_ref  text,                                           -- current PSP attempt reference while pending; receipt reference once paid
  payment_reference text unique,                                   -- manual-EFT reference shown to the provider (§13.4); null on other rails
  amount_paid_cents integer not null default 0,                    -- running total (part-paid EFT invoices, partial credit, FR-MONET-11)
  refunded_cents   integer not null default 0,                     -- admin-recorded refunds (§13.4); status 'refunded' once = amount_paid_cents
  attempt_started_at timestamptz,                                  -- when the current rail attempt began (staleness, EFT reference expiry)
  issued_at        timestamptz not null default now(),
  paid_at          timestamptz,
  constraint invoice_status_chk check (status in ('pending','paid','failed','refunded','void')),
  constraint invoice_rail_chk   check (rail is null or rail in ('card','paystack_eft','open_banking','voucher','manual_eft','credit')),
  constraint invoice_line_chk   check (line_item in ('listing','featuring'))
);
create index invoice_subscription_idx on listing_billing.invoice (subscription_id, issued_at desc);
-- At most one open bill per line item: the lock that stops a second charge or a duplicate top-up.
create unique index invoice_one_open_idx on listing_billing.invoice (subscription_id, line_item) where status = 'pending';

-- THE payment idempotency ledger (api-conventions.md §5 — billing-specific, NOT the generic Idempotency-Key)
-- One row per external payment fact on any rail: webhook event, voucher redemption, applied statement line.
create table listing_billing.processed_payment_events (
  source        text not null,                                     -- the external system: 'paystack'|'open_banking'|'voucher'|'manual_eft'|'credit'
  external_id   text not null,                                     -- 'success:<psp ref>' | 'failed:<psp ref>' | '<issuer>:<issuer txn ref>' | statement line id | credit spend ref
  processed_at  timestamptz not null default now(),
  primary key (source, external_id)
);

-- Account credit (FR-MONET-11) — append-only; balance = sum(amount_cents)
create table listing_billing.credit_entry (
  id               uuid primary key,
  subscription_id  uuid not null references listing_billing.subscription(id),
  amount_cents     integer not null check (amount_cents <> 0),     -- + credit received, − credit applied/refunded
  reason           text not null,                                  -- 'overpayment'|'unapplied_payment'|'applied_to_invoice'|'refunded_to_credit'|'paid_out'
  source_ref       text not null,                                  -- invoice id / statement line id / admin action id
  created_at       timestamptz not null default now(),
  unique (reason, source_ref)                                      -- the same fact can never credit twice
);
create index credit_entry_subscription_idx on listing_billing.credit_entry (subscription_id);

-- Bank-statement lines for manual-EFT reconciliation (FR-ADM-10)
create table listing_billing.eft_statement_line (
  id               uuid primary key,
  bank_line_key    text not null unique,                           -- bank txn id if present, else sha256(date|amount|description|running balance) — dedupes re-imports
  posted_on        date not null,
  amount_cents     integer not null check (amount_cents > 0),      -- credits only; debits are not imported
  description      text not null,                                  -- raw statement narrative (where the provider's reference appears)
  state            text not null default 'unmatched',              -- 'unmatched'|'suggested'|'applied'|'dismissed'
  match_note       text,                                           -- why it was (or was not) matched, shown to the admin
  invoice_id       uuid references listing_billing.invoice(id) on delete set null,      -- suggested/applied match
  provider_profile_id uuid,                                        -- whose money it is once known (credit-only applies)
  resolved_by      uuid,                                           -- admin user id
  resolution_note  text,
  resolved_at      timestamptz,
  imported_by      uuid,
  imported_at      timestamptz not null default now(),
  constraint eft_line_state_chk check (state in ('unmatched','suggested','applied','dismissed'))
);

-- Billing holiday periods (FR-MONET-12)
create table listing_billing.lapse_pause (
  id          uuid primary key,
  started_at  timestamptz not null,
  ended_at    timestamptz
);
create unique index lapse_pause_one_open_idx on listing_billing.lapse_pause ((true)) where ended_at is null;  -- at most one open pause

-- Voucher redemptions (§13.5): written BEFORE the issuer call so an unknown outcome is resolved, never retried blind
create table listing_billing.voucher_redemption (
  id             uuid primary key,
  invoice_id     uuid not null references listing_billing.invoice(id) on delete cascade,
  issuer         text not null,                                    -- '1voucher'|'ott'|'bluvoucher'
  merchant_ref   text not null unique,                             -- our id for the redemption at the issuer
  pin_last4      text not null,                                    -- the PIN itself is never stored
  status         text not null,                                    -- 'unknown'|'redeemed'|'rejected'
  issuer_txn_ref text,
  redeemed_cents integer,
  created_at     timestamptz not null default now(),
  resolved_at    timestamptz
);

-- One top-up reminder per line item per period end (prepaid mode, §5 step 5)
create table listing_billing.top_up_reminder (
  subscription_id uuid not null references listing_billing.subscription(id),
  line_item       text not null,
  due_at          timestamptz not null,
  dispatched_at   timestamptz not null default now(),
  primary key (subscription_id, line_item, due_at)
);

-- Dunning ledger: one reminder per day of EACH grace period (a second grace, or a re-armed one, is reminded again)
-- primary key (subscription_id, grace_ends_at, day_in_grace)
```

Notes:
- `subscription.provider_profile_id` is `unique` → **one listing subscription per provider** (FR-MONET-01), enforced in the DB not by convention.
- `featuring_one_active_idx` partial-unique → **at most one active featuring add-on** per subscription; lapsed rows retained for history.
- `processed_payment_events` is the ledger the entire idempotency story rests on (§6, §13); primary key is `(source, external_id)`, so a replay from any system is a PK collision. Paystack facts are keyed by **our transaction reference** (`success:`/`failed:` prefix), not Paystack's event id — the synchronous charge response and the later webhook describe the same transaction and must land once. (Replaces `processed_webhooks`; migration 0017 copies its rows under `source = 'paystack'` and drops it.)
- `credit_entry.unique (reason, source_ref)` makes credit idempotent the same way: re-applying a statement line or re-processing a voucher redemption cannot credit twice.
- **Implementation note:** the code's current table is `listing_billing.listing` (simplified schema, US-BILL-01..04 deviation); the new columns land there.
- Refunds of card and Paystack-EFT payments are **issued from the Paystack dashboard** (SR-INT-03); Paystack's `refund.processed` webhook records them on the invoice (§13.8). The only refund the platform initiates itself is the R1 card-authorization charge (§13.8). Non-card refunds are paid out of band and **recorded** by an admin (§13.4).

---

## 4. Listing lifecycle state machine (reproduces §19.6 exactly)

States: `building`, `free_listed`, `paid_listed`, `grace`, `unpublished`. Modeled in `domain/` as a discriminated union with transition functions that return the new state or a typed error (clean-code-guidelines §4 — illegal transitions unrepresentable). **Only** the two rows marked ✱ change `provider_profile.publish_state`, and only indirectly via a published event `provider-profile` subscribes to — billing never writes provider's schema.

| # | From | To | Trigger | Side effects (same TX) | Event published | Affects provider publish_state? |
|---|---|---|---|---|---|---|
| 1 | `building` | `free_listed` | First `ProviderPublished` received (subscriber) | set `trial_ends_at = now + trial_period_days`; write audit `listing-billing.state_transition` | `TrialStarted` | No (provider already published itself) |
| 2 | `free_listed` | `paid_listed` | Payment succeeds before `trial_ends_at` (webhook §6) | mark invoice paid; set `current_period_ends_at = now + 1 month`; clear `trial_ends_at`; audit | `SubscriptionActivated` (+ `PaymentSucceeded`) | No (already live) |
| 3 | `free_listed` | `grace` | Daily job: `trial_ends_at < now` and still `free_listed` (§5) | set `grace_ends_at = now + grace_period_days`; audit | `GraceEntered` | No (listing stays LIVE in grace) |
| 4 | `paid_listed` | `paid_listed` | Renewal payment succeeds (self-loop) | mark renewal invoice paid; `current_period_ends_at += 1 month`; audit | `PaymentSucceeded` | No |
| 5 | `paid_listed` | `grace` | Renewal payment fails (webhook §6) or renewal due unpaid (daily job) | set `grace_ends_at = now + grace_period_days`; audit | `GraceEntered` (+ `PaymentFailed` on webhook path) | No (stays LIVE) |
| 6 | `grace` | `paid_listed` | Payment succeeds during grace (webhook §6) | mark invoice paid; clear `grace_ends_at`; `current_period_ends_at = now + 1 month`; audit | `PaymentSucceeded` (+ `SubscriptionActivated` if first ever paid) | No — **listing never went down**; profile stayed published throughout grace |
| 7 ✱ | `grace` | `unpublished` | Daily job: `grace_ends_at < now` and still `grace` (§5) | force-lapse featuring (§7, same TX); audit; data retained | `ListingLapsed` (+ `FeaturingLapsed` reason `listing_lapsed` if featuring was active) | **Yes** — `provider-profile` subscribes to `ListingLapsed` → auto-unpublish |
| 8 ✱ | `unpublished` | `paid_listed` | Payment succeeds (webhook §6) | mark invoice paid; `current_period_ends_at = now + 1 month`; clear `grace_ends_at`; audit | `SubscriptionActivated` (+ `PaymentSucceeded`) | **Yes** — `provider-profile` subscribes to `SubscriptionActivated` → **immediate republish, no review step** (guard clause per §1 stance: republish is billing state, never moderation) |

- **Grace never takes the listing down** (rows 3/5/6, §19.6 note): `grace_ends_at` is a countdown; the profile is published the whole time. Only row 7 unpublishes.
- **Republish is immediate and un-gated** (row 8): a guard clause in the pay-during-unpublished handler asserts no moderation review is inserted — FR-MONET-04/§1: auto-unpublish here is billing state, not a content judgment.
- Transition functions are **guarded by current-state predicates** — applying transition #3 to a subscription already in `grace` is a rejected/no-op transition, which is what makes the daily job idempotent (§5).
- **Rail-agnostic triggers.** "Payment succeeds" in rows 2/4/6/8 means `recordPayment` (§13.2) on *any* rail, not only a Paystack webhook. In prepaid mode row 4 is a top-up or a credit application, never an automatic charge.
- **Credit before grace.** Before the daily job applies row 3 or row 5 it first tries to pay the period from account credit (§13.6). Only if the balance is short does the subscription enter grace.
- **Billing holiday.** While a lapse pause is open (§13.7), rows 3, 5 and 7 are not applied; payments (rows 2/4/6/8) still land.

---

## 5. Daily billing lifecycle job (SR-APP-10 "daily + webhook-driven")

The re-derivation algorithm HLD §7.3 promises. Runs **hourly** on the `worker` (`runBillingLifecycleTick`); **idempotent** — every transition is guarded by a current-state predicate, every side effect by a ledger. Every payment it makes goes through the same `recordPayment` (§13.2) as the webhook and console paths (no divergent code).

```
now     = clock.now()
paused  = getConfig('listing-billing.lapse_paused')

-- 0. Billing holiday sync (§13.7): open/close lapse_pause; closing re-arms grace in the same TX
-- 1. Stale PSP attempts: pending invoices whose card/Paystack-EFT/open-banking attempt started
--    > 15 min ago are checked with the PSP (verifyTransaction) and settled — a lost webhook or a
--    lost charge response heals here; abandoned/unknown attempts are cleared so the bill can be retried

if not paused:
  -- 2. Cover ended (transitions #2-#5): free_listed with trial_ends_at < now, paid_listed with
  --    current_period_ends_at < now. planRenewal (domain/renewal-plan.ts) decides, in order:
  --      cancel_at_period_end         → grace, reason 'renewal_cancelled' (no charge, credit untouched)
  --      credit ≥ amount due          → pay the month from credit (rail 'credit')
  --      card mode + card rail offered → charge the saved card (synchronous; §6)
  --          ... unless a charge for this bill is already in flight → wait for step 1
  --      otherwise                    → grace, reason 'trial_ended' | 'top_up_due'
  --    A declined card charge → grace, reason 'payment_failed'.
  -- 3. Grace expiry → unpublished (transition #7) — the only billing path that takes a profile down
  -- 4. Featuring whose month ended: same plan; lapse reasons 'cancelled' | 'not_renewed',
  --    a declined charge lapses featuring only ('payment_failed')

-- 5. Dunning (FR-MONET-04): for listings in grace on a configured day, one reminder per
--    (subscription, grace_ends_at, day) — copy says "top up" (prepaid) or "update your card" (card)
-- 6. Top-up reminders (prepaid, FR-MONET-10): paid_listed listings and active featuring whose month
--    ends within top_up_reminder_days, unless credit covers everything coming due; once per
--    (subscription, line item, due_at) → outbox TopUpDueSoon. (Free periods keep the existing
--    trial-ending reminder.)
-- 7. Void open bills with no money and no in-flight PSP attempt whose last attempt (or issue) is
--    older than eft_reference_validity_days. A payment that arrives later lands as credit (§13.2).
```

- **Dunning schedule:** default day **1, 3, 6** of a 7-day grace (`listing-billing.dunning_offset_days`, platform-configuration §4). The fan-out is guarded by a `(subscriptionId, graceEndsAt, dayInGrace)` ledger, so re-running the job is a no-op and a *later* grace period (or a re-armed one) is reminded again. *(Fixed 2026-12-23: the ledger used to be keyed `(subscriptionId, dayInGrace)`, so a provider's second grace period got no reminders at all.)*
- **Missed webhook heals** (HLD §7.3): grace/unpublish transitions (#3, #7) are driven by stored `trial_ends_at` / `grace_ends_at`, not by webhook receipt. If a payment webhook was lost, the daily job still transitions correctly from stored facts; a later-arriving duplicate webhook is absorbed by `processed_payment_events` (§6).
- **PSP-outage safety (SR-AVL-06 made concrete):** *(Short outage. For loss of a rail — termination, freeze — see the billing holiday, §13.7.)* transitions #3 and #7 read only stored timestamps — they need **no** call to Paystack. So even with Paystack fully unreachable, grace→unpublished proceeds on schedule *and* new purchases are blocked (`PSP_UNAVAILABLE`, §10) — the outage "blocks new purchases but never unpublishes anyone" precisely because unpublish is time-driven, not payment-confirmation-driven, and no one is *wrongly* unpublished since grace already tolerates the payment delay.

---

## 6. Webhook handling (HLD §7.3, SR-INT-03, SR-APP-12)

Endpoints: `POST /api/billing/webhooks/paystack` and `POST /api/billing/webhooks/open-banking` (public, unauthenticated — the PSP calls them; auth is the signature, not a session).

**Paystack's payload** is `{ event, data }` — there is **no top-level id**; the transaction is `data`, amounts are ZAR **cents** (the currency subunit), and `data.reference` is **our** reference `pf-<invoice uuid>-<8 random>` (`infra/psp-settlement.ts`). Every attempt gets a fresh reference (Paystack requires unique references), and any reference — even a stale one — resolves to its invoice. *(Checked 2026-12-23 against Paystack's docs — Webhooks, Transaction API, Payment Channels: amounts in the currency subunit; `channels` accepts `eft` and `capitec_pay`; EFT transactions report `channel: "eft"`; documented statuses are `success`, `failed`, `abandoned`; `charge.failed` is not in the documented event list, so card declines are taken from the synchronous charge response and failed or abandoned hosted checkouts from the stale-attempt check.)*

**Sequence** (order is load-bearing):

```
1. Verify the signature at the ROUTE BOUNDARY before reading anything:
     Paystack     — `Paystack-Signature: t=<unix s>,v1=<key id>:<hex>`: HMAC-SHA512 of `<t>.<raw body>` with the
                  webhook signing secret (`PAYSTACK_WEBHOOK_SECRET`, `whsec_…`, Paystack Developers → API
                  configuration); |now − t| ≤ 300 s; any `v1` may match (secret rotation); constant-time compare.
                  The legacy `x-paystack-signature` (body-only HMAC with the API key, no timestamp) is not accepted.
     open banking — the vendor adapter's scheme (OpenBankingProvider.parseWebhook)
   FAIL -> 401 and STOP. Nothing is read or written, not even processed_payment_events.
2. Parse. Paystack: only `charge.success` / `charge.failed` matter; others are acknowledged and ignored.
3. settlePspTransaction(source, { reference, status, amountCents, currency, channel }):
     unknown reference (e.g. the R1 card-authorization charge) -> ignored
     success, currency ZAR      -> ONE TX: lock invoice; claim ('paystack'|'open_banking', 'success:'+ref);
                                   recordPayment (§13.2) -> §4 transition; audit; outbox
     failed, Paystack channel card -> ONE TX: claim 'failed:'+ref; invoice failed; listing -> grace
                                   (reason payment_failed) or featuring lapse; outbox PaymentFailed
     failed (hosted EFT / open banking), abandoned, not found -> clear the attempt (provider can retry)
4. Respond 200.
```

- **Signature before ledger:** an unverified caller can never insert a ledger row or probe references. The 300-second window stops a captured event being replayed later; a replay inside it is a ledger duplicate.
- **Source IPs:** Paystack publishes its webhook source addresses (52.31.139.75, 52.49.173.169, 52.214.14.220). They are not enforced in code — the signature is the authentication — but may be added as a Cloudflare WAF rule for the webhook path.
- **Retries:** Paystack retries live events every 3 minutes for 4 tries, then hourly for 72 hours, until it receives a 200; processing is idempotent, so retries are safe.
- **Claim inside the transaction:** the ledger row commits or rolls back with the state change, so there is no window where the ledger says "done" but the payment did not land; a concurrent duplicate loses the PK race and is a no-op.
- **One key per transaction, not per event:** the synchronous card-charge response (below), the hosted-checkout callback check, the stale-attempt check (§5 step 1) and the webhook all settle through `settlePspTransaction` keyed by reference — whichever arrives first lands the money, the rest are duplicates.
- **Saved-card charges are synchronous.** `charge_authorization` answers `success` or `failed` immediately, so the charge is settled from its response; a 4xx refusal is a definite decline; a 5xx, timeout or network error is an **unknown outcome** — the attempt stays on the invoice and is resolved with `verifyTransaction` before the card can be charged again for that bill (`infra/card-charges.ts`). The open invoice (one per line item, `invoice_one_open_idx`) is what makes a double charge impossible. Charges send the stored `psp_customer_email` (Paystack's required `email`) and the amount in cents unchanged. *(Fixed 2026-12-23: the old gateway multiplied cents by 100 — a 100× charge — sent the customer code as `email`, required a top-level webhook id Paystack never sends, and divided webhook amounts by 100.)*
- **Hosted checkouts** (`paystack_eft` via `channels: ['eft','capitec_pay']`, and `open_banking`) return to `/provider/billing/top-up/complete`, which asks the PSP for the outcome rather than trusting the redirect.

---

## 7. Featuring add-on (FR-MONET-05)

Independent lifecycle, but **structurally subordinate** to the listing state:

- **Purchase:** `POST /api/billing/featuring { rail }` (default `card`) — requires an active listing (`free_listed`/`paid_listed`, else `precondition_failed`) and no active featuring (`conflict`). It opens a `featuring` invoice and pays it on the chosen rail like any top-up (§13); the paid invoice activates the add-on (partial-unique guarantees one active) with its own `current_period_ends_at` and publishes `FeaturingActivated`. Paying for featuring while it is active (prepaid) extends it from the end of its current month.
- **Cancel:** `POST /api/billing/featuring/cancel` — sets `cancel_at_period_end = true`; stays active until its own period end, then lapses (daily job). Distinct from listing cancel (§8).
- **Independent lapse:** a declined card renewal lapses **only** featuring (`FeaturingLapsed` reason `payment_failed`); a prepaid month that ends without a top-up lapses with reason `not_renewed`; the listing is unaffected — the "lapses independently of listing" half of FR-MONET-05.
- **Force-lapse on listing state change (the other half):** when the listing leaves `paid_listed`/`free_listed` (i.e. transition #7 grace→unpublished — and defensively any move out of a featurable state), any active featuring is force-lapsed **in the same transaction** as the listing-state transition (§4 row 7 side effect), emitting `FeaturingLapsed` reason `listing_lapsed`. This is a **same-TX side effect of the listing transition code, not a separate job** — "nothing hidden can be featured" is enforced atomically, so there is never a committed state where an unpublished listing has active featuring.
- **Events:** publishes `FeaturingActivated` / `FeaturingLapsed` (the pair **billing registered** in event-catalog.md §2 — see §11 reconciliation). `discovery-search` subscribes and drives its projection `featured` flag off them; billing never writes discovery's projection.

---

## 8. Self-serve billing API (FR-MONET-06)

All under `/api/billing/...`; RBAC floor `role === 'provider'` + ownership (`requireOwnership(subscription.provider_profile_id`'s owner`)`). Serializer `toProviderBillingView` omits `psp_customer_ref` and any internal refs from provider-facing responses (api-conventions.md §11).

| Method + path | Purpose | Notes |
|---|---|---|
| `POST /api/billing/payment-method` | Add/update card | **Delegates to Paystack hosted tokenization** — the handler never receives a PAN; it stores only the customer code, the customer email Paystack holds, and the authorization code. A card Paystack marks non-reusable is refused. SAQ-A (SR-PRIV-03). |
| `DELETE /api/billing/payment-method` | Remove the card | Clears the authorization; renewals become prepaid top-ups. The listing stays live to the end of what is paid. |
| `GET /api/billing/price` | See price before purchase | Reads `listing-billing.listing_price_cents` / `listing-billing.featuring_price_cents` via `platform-configuration.getConfig` (platform-configuration-lld §4/§5). Returns Money (integer cents). |
| `POST /api/billing/subscription/cancel-renewal` | Cancel listing renewal | Sets `cancel_at_period_end = true`; **remains live until `current_period_ends_at`** — then grace as normal (reason `renewal_cancelled`); credit is not spent and the card is not charged. |
| `POST /api/billing/subscription/pay` | Pay a listing month with the saved card now | Same as `POST /api/billing/top-ups { lineItem: 'listing', rail: 'card' }`. |
| `POST /api/billing/featuring` / `.../featuring/cancel` | Add / stop featuring | §7 |
| `GET /api/billing/history` | Itemized billing history + receipts | Cursor pagination (api-conventions.md §4); each row carries `line_item`, `amount_cents`, `status`, rail label, `issued_at`, `paid_at`, receipt reference. |
| `GET /api/billing/rails` | Ways to pay right now | Offered rails (enabled **and** operational, §13.1), voucher issuers, EFT bank details, credit balance, renewal mode, open invoices (amount due, EFT reference, pay-by date). |
| `POST /api/billing/top-ups` | One month on any offered rail | Body `{ lineItem: 'listing'\|'featuring', rail }`. Spends credit first, then returns the next step: `settled` (card / credit), `redirect` (hosted checkout), `eft_instructions`, or `voucher_form`. §13 |
| `POST /api/billing/top-ups/:invoiceId/voucher` | Redeem a voucher PIN | Body `{ issuer, pin }`. Rate-limited per account (config) and per IP. PIN never logged, stored or echoed. §13.5 |
| `GET /provider/billing/top-up/complete` | Return from a hosted checkout | Verifies the outcome with the PSP, then redirects to billing with a notice. |
| `GET /api/billing/status` | Dashboard billing state | Returns state, `trial_ends_at` / `grace_ends_at` / `current_period_ends_at` so the provider always sees "when the free period ends and what happens then" (FR-MONET-02, US-BILL-01). |

- **See-price reads config, never hardcodes** (FR-MONET-07): pricing applies to *new* billing periods; a mid-period `ConfigChanged` does not retroactively re-price an issued invoice.
- **No seeker payment surface exists** (FR-MONET-08): there is deliberately no endpoint here for session fees/deposits/tips.

Facade (public `index.ts`): `getActiveListingCount()` returns the count of subscriptions in a live listing state (free or paid) for FR-ADM-09. `getSubscription(providerProfileId)` is the admin read (FR-ADM-07). `exportFor(userId)` returns subscription state + invoices + credit entries without PSP customer/authorization refs (SR-DATA-07; platform-configuration LLD §9).

**Admin console (FR-ADM-10):** `/admin/billing` page actions — `importStatement`, `addLine`, `apply`, `dismiss`, `recordRefund`, `payOutCredit` — behind the admin route guard (admin session with TOTP, SR-SEC-08); every action audit-logged. Behaviour in §13.4. (Built as console actions like the other admin workflows rather than separate JSON endpoints.)

---

## 9. Free-period anti-abuse (FR-MONET-03)

The actual anti-abuse mechanism, at **trial-start time** (transition #1, on first `ProviderPublished`):

```
on ProviderPublished(providerProfileId, ownerId):
  phoneHash = identity-and-access.getVerifiedPhoneHash(ownerId)            // identity facade — the OTP-verified number (FR-ACC-03)
  prior = identity_and_access.phoneRegistryHistory(phoneHash)              // identity_and_access.phone_registry_history — survives anonymization
  if prior exists (this phone was registered before):
      -- DO NOT start a new trial.
      existingSub = listing_billing.subscription for a prior profile linked to this phoneHash (via phone_history_ref)
      if existingSub found:
          RESUME: reuse its billing state — attach/continue that subscription's state for this profile
                  (e.g. if it was 'grace'/'unpublished'/'paid_listed', the new publish resumes THAT state,
                   not a fresh 'free_listed'). No new trial_ends_at is granted.
      else (genuinely new account, but phone previously used and no findable prior sub):
          NO free trial — create subscription directly in a payment-required posture:
          state starts at 'grace' with grace_ends_at = now (i.e. immediately due) OR straight to a
          "must pay to list" state, so the provider must pay to become listed. This is the anti-abuse teeth:
          re-using a burned phone number never re-grants free time.
      set phone_history_ref = phoneHash on the (resumed/new) subscription
  else (phone never seen):
      normal transition #1: building→free_listed, trial_ends_at = now + trial_period_days
```

- **"Resume" is precise:** if a prior subscription tied to that phone-history is findable, the new publish reuses that subscription's state and clocks (`grace_ends_at`, `current_period_ends_at`) — listing *continuity*, not a fresh trial (US-BILL-02 "listing continuity, not a fresh trial").
- **Edge case (the actual teeth):** a genuinely new account presenting a previously-used phone with no findable prior subscription still gets **no** free trial — it is placed straight into a payment-required posture. Specified explicitly because this is the case that stops "churn-and-re-register" (BRD risk #6).
- **Phone history lives in identity, queried via facade** — billing never duplicates phone history in its own schema (only stores the opaque `phone_history_ref` link). `identity_and_access.phone_registry_history(phone_hash, first_registered_at)` survives anonymization specifically for this check.
- The `PhoneVerified` event (event-catalog.md §2, subscriber `listing-billing`) primes this: billing can pre-record the phone link at verification time, but the *decision* is made at first-publish (when the trial would otherwise start).

---

## 10. API contract summary

Endpoints in §6 (webhook) and §8 (self-serve). Error codes (event-catalog.md §5):

| Code | `UseCaseError.kind` | HTTP | Raised when |
|---|---|---|---|
| `PAYMENT_METHOD_REQUIRED` | (billing-specific, maps `precondition_failed`) | 412 | Purchase attempted with no card on file |
| `PSP_UNAVAILABLE` | `unavailable` | 503 | Paystack, open-banking PSP or voucher issuer outage on a purchase/charge-init path (never on the unpublish path — §5); `dependency` names which |
| `WEBHOOK_SIGNATURE_INVALID` | (not a UseCaseError) | 401 | Handled at route boundary before any processing (§6 step 1) |
| `RAIL_DISABLED` | `precondition_failed` | 412 | A rail that is switched off in config, or not operational in this deployment (§13.1) |
| `VOUCHER_REJECTED` | `precondition_failed` | 412 | Issuer says invalid, used, expired or wrong issuer — one generic message (no oracle on which) |
| `VOUCHER_ATTEMPTS_EXCEEDED` | `rate_limited` | 429 | Too many voucher attempts for this account or IP within the hour (§13.5) |
| `EFT_LINE_ALREADY_APPLIED` | `conflict` | 409 | A statement line already applied or dismissed |

- **Idempotency-Key** (api-conventions.md §5): accepted on admin-adjacent billing actions (e.g. an admin manually adjusting a subscription state via the console, if exposed) — derived key `(actor, action, target, key)` checked against a module-local processed-ledger. The **webhook path does not use** the generic header — it uses `listing_billing.processed_payment_events` keyed by `(rail, external id)` (api-conventions.md §5 explicitly carves this out).
- Envelope, pagination, rate-limit contract all per api-conventions.md (not restated).

---

## 11. Domain events published / subscribed

**Published** (event-catalog.md §2):

| Event | Trigger | Payload |
|---|---|---|
| `TrialStarted` | Transition #1 | `providerProfileId`, `subscriptionId`, `trialEndsAt` |
| `SubscriptionActivated` | First paid period (rows 2/6/8) | `subscriptionId`, `providerProfileId` |
| `PaymentSucceeded` | `recordPayment` on any rail (§13.2) | `subscriptionId`, `invoiceId`, `amount` (Money), `rail`, `lineItem` |
| `PaymentFailed` | Declined saved-card charge | `subscriptionId`, `invoiceId`, `amount` (Money), `lineItem` |
| `GraceEntered` | Rows 3/5; re-armed at billing-holiday end (§13.7) | `subscriptionId`, `graceEndsAt`, `reason: 'payment_failed' \| 'trial_ended' \| 'top_up_due' \| 'renewal_cancelled' \| 'holiday_ended'` |
| `TopUpDueSoon` | Daily job step 6 (prepaid mode) | `subscriptionId`, `providerProfileId`, `lineItem`, `dueAt` |
| `CreditChanged` | Any `credit_entry` insert (§13.6) | `subscriptionId`, `balance` (Money), `change` (Money), `reason` |
| `ListingLapsed` | Row 7 | `subscriptionId`, `providerProfileId` |
| `FeaturingActivated` | §7 purchase/activate | `subscriptionId`, `providerProfileId` |
| `FeaturingLapsed` | §7 cancel/lapse/force-lapse | `subscriptionId`, `providerProfileId`, `reason: 'cancelled'\|'payment_failed'\|'not_renewed'\|'listing_lapsed'` |

**Subscribed:**

| Event | Publisher | Billing's reaction |
|---|---|---|
| `ProviderPublished` | `provider-profile` | Start/resume free-period clock (transition #1, anti-abuse §9) |
| `PhoneVerified` | `identity-and-access` | Pre-record phone link for anti-abuse (§9) |
| `AccountDeletionRequested` | `identity-and-access` | Cancel subscription (retain billing/tax records per FR-PRIV-03 — statutory survivorship) |

**Reconciliation performed (FeaturingActivated/FeaturingLapsed):** billing and the discovery cluster (`lld-availability-discovery`) each registered a `FeaturingActivated`/`FeaturingLapsed` pair concurrently, producing a duplicate in event-catalog.md §2. Billing reconciled to **exactly one canonical pair**: publisher `listing-billing`, `FeaturingActivated` payload `{subscriptionId, providerProfileId}`, `FeaturingLapsed` payload `{subscriptionId, providerProfileId, reason: 'cancelled'|'payment_failed'|'listing_lapsed'}`, subscriber `discovery-search` driving its projection `is_featured` flag (`is_featured=true` + `featured_since` on activate, `is_featured=false` on lapse — discovery's field names, retained). The duplicate row was removed and the discovery cluster notified.

`listing-billing.state_transition` audit action (event-catalog.md §4, no reason required — the transition name is the reason) is written in-transaction for every §4 transition (SR-APP-12).

---

## 12. Open questions / assumptions

1. **Config key names** cited here (`listing-billing.trial_period_days`, `listing-billing.grace_period_days`, `listing-billing.listing_price_cents`, `listing-billing.featuring_price_cents`, `listing-billing.dunning_offset_days`) match platform-configuration-lld.md §4 — that file is the tiebreaker. Trial length has no FRS/BRD number; its default there is a flagged assumption, admin-set pre-launch. Prices are supplied per deployment to the seed (launch R199 listing / R99 featuring, platform-configuration-lld.md §7 and §10 item 3) and are admin-editable afterwards; billing reads them only through `getConfig`.
2. **Anti-abuse "no findable prior sub" posture** (§9 edge case): modeled as immediate-grace / payment-required. If product prefers an explicit `payment_required` state distinct from `grace`, add it to the state enum — flagged rather than assumed, since §19.6 does not depict it (it is an anti-abuse entry point, not a normal lifecycle edge).
3. **Renewal charge initiation** is daily-job-driven against the stored authorization (§5 step 2, §6), settled from Paystack's synchronous response; if Paystack's own subscription/plan scheduling is used instead, the daily job becomes a reconciliation safety-net rather than the initiator — either way the webhook-heals invariant (§5) holds.
4. **`AccountDeletionRequested` handling** assumes billing cancels the subscription but retains invoice/tax records (FR-PRIV-03 statutory survivorship); the anonymization of `phone_history_ref` is identity's concern (the hash survives per its LLD).
5. **Open-banking vendor (Ozow vs Stitch)** — undecided; the adapter port and fake ship first (§13.3). Decide on fees, ZA bank coverage, webhook signing, settlement time and their own category underwriting.
6. **Voucher issuer contracts** — 1Voucher (Flash), OTT, BluVoucher (Blue Label) each need a merchant agreement, API credentials and their own underwriting. Partial-redemption support per issuer determines whether overflow goes to credit (§13.5); confirm per issuer.
7. **Paystack channel identifiers** — `channels: ['eft', 'capitec_pay']`, confirmed in Paystack's Transaction API docs (2026-12-23). The `channel` a Capitec Pay transaction reports is not shown in the docs; any non-card channel settles as `paystack_eft`, so this does not affect correctness — confirm on a test account for reporting.
8. **Consumer Protection Act and account credit** — prepaid credit may count as a prepaid certificate under the CPA (s63 minimum validity). V1 credit **does not expire**; take legal advice before ever adding expiry, and on how to treat credit at account deletion.
9. **Bank feed automation** — *resolved 2026-12-23*: a signed ingestion endpoint (§13.8) accepts lines from any bank connector into the same queue; an admin still applies them. Which connector pushes to it (the bank's own API, an aggregator) is an operational choice — see the deploy runbook.
10. **Paystack refund webhooks** — *resolved 2026-12-23* (§13.8). Built against the documented fields (`transaction_reference`, `refund_reference`, `amount` as a digit string, `currency`). Paystack's docs show only a `refund.pending` sample and do not say whether dashboard-initiated refunds emit webhooks; confirm with one test-mode dashboard refund before go-live.
11. **Card authorization charge** — *resolved 2026-12-23*: the R1 charge is refunded automatically (§13.8).
12. **Real voucher and open-banking adapters** — only dev/test fakes exist (`infra/fake-voucher-issuers.ts`, `infra/fake-open-banking.ts`). A production build never uses them (`infra/fake-mode.ts`), so those rails are not operational in production — and never offered — until real adapters are written against each issuer's and the chosen vendor's API contract (Q5, Q6).

---

## 13. Payment rails & prepaid mode (FR-MONET-10..12, FR-ADM-10, SR-INT-08, HLD-DEC-13)

### 13.1 Rails, renewal mode, availability

| Rail id | What the provider does | Adapter (port in `app/ports.ts`) | Settles via |
|---|---|---|---|
| `card` | Saves a card once; renews automatically | `PaymentGateway` → `PaystackGateway` | synchronous charge response, webhook as backstop |
| `paystack_eft` | Pays one month in Paystack's checkout (instant EFT / Capitec Pay) | `PaymentGateway.initializeHostedPayment` | callback verify + webhook |
| `open_banking` | Pays one month in the open-banking PSP's checkout | `OpenBankingProvider` (vendor TBD — dev fake only) | callback verify + signed webhook |
| `voucher` | Types a 1Voucher / OTT / BluVoucher PIN | `VoucherIssuer` per issuer (dev fakes only) | synchronous redemption |
| `manual_eft` | Transfers with a reference we issue | none | admin applies a statement line |
| `credit` | — (internal) | none | spent automatically before any rail |

- **Renewal mode is derived:** `card` when an authorization and customer email are on file, else `prepaid`. When the card rail is switched off or not operational, card-mode listings are treated as prepaid at renewal (reason `top_up_due`).
- **Offered = enabled ∩ operational** (`infra/rails-availability.ts`). Enabled is `listing-billing.enabled_rails`; operational means this deployment can take the money: Paystack configured (card, paystack_eft), an open-banking adapter (open_banking), at least one enabled issuer with an adapter (voucher), complete bank details (manual_eft). The billing page, `GET /api/billing/rails` and `POST /api/billing/top-ups` all use the same check.
- **Fakes never run in production** (`infra/fake-mode.ts`: `NODE_ENV !== 'production'`). A production build without `PAYSTACK_SECRET_KEY` offers no card or Paystack-EFT rail; open banking and vouchers are not operational in production until real adapters exist (§12 Q12). *(Fixed 2026-12-23: the old gateway factory returned the fake PSP whenever the key was missing — in production that would have granted paid listings for free.)*
- **One month per payment** (FR-MONET-09). Paying early never loses days: the month starts at the later of now and the end of current cover (trial end or paid period end) — `domain/payment-allocation.ts#periodEndAfterPayment`.
- **Config keys** (platform-configuration-lld §4): `enabled_rails` (default `['card','paystack_eft']`), `voucher_issuers` (`[]`), `eft_bank_name`, `eft_account_name`, `eft_account_number`, `eft_branch_code` (empty until set), `eft_account_type` (`current`), `eft_reference_validity_days` (14), `top_up_reminder_days` (3), `voucher_max_attempts_per_hour` (5), `lapse_paused` (false). Cross-key rules: at least one rail; `manual_eft` needs every bank detail; `voucher` needs at least one issuer; the reminder lead is < 28 days. Bank transfer is therefore **built in but off by default** — it becomes available the moment the bank details are entered and the rail is enabled.

### 13.2 `recordPayment` — the one landing function (`infra/record-payment.ts`)

```
recordPayment(tx, { invoiceId, source, externalId, rail, amountCents, externalRef, actor? }):
  lock invoice                                     -- missing → invoice_not_found (nothing claimed)
  claim (source, externalId)                       -- already claimed → duplicate
  invoice not pending (paid / void / failed / refunded):
      credit the whole amount ('unapplied_payment'); settle anything overdue from credit → credited
  allocate (domain/payment-allocation.ts):  applied = min(amount, due); overflow → credit ('overpayment')
  still owing → amount_paid_cents += applied; audit partial_payment → partial
  settles     → status paid, rail, receipt ref, paid_at
                 listing  → applyListingPayment (#2/#4/#6/#8)  ·  featuring → applyFeaturingPayment
                 not applicable (listing not in a payable state) → void the bill, credit what was paid
                 outbox PaymentSucceeded { rail, lineItem }  → paid
```

Lock order on every payment path is **invoice → listing → featuring**, so concurrent payments cannot deadlock. Card failures use the sibling `recordCardChargeFailure` (claim `failed:<ref>`, invoice `failed`, listing → grace or featuring → lapse, `PaymentFailed`).

### 13.3 Hosted rails and saved-card charges

- **Open bill.** `getOrCreateOpenInvoice` returns the line item's one pending invoice (creating it at today's price); `invoice_one_open_idx` makes a concurrent creator pick up the winner's row. Credit is spent on it first (`payInvoiceFromCredit`, partial spends allowed).
- **Attempt.** Each PSP attempt writes `rail`, `psp_invoice_ref = pf-<invoice>-<random>` and `attempt_started_at`. A failed hosted checkout, an abandoned one, or a transaction the PSP never received clears the attempt, so the provider can try again; a hosted failure never starts grace.
- **Card charge** (`infra/card-charges.ts`): if the bill already has an unresolved card attempt, Paystack is asked first; only "never received / abandoned" allows a new charge, "still processing" refuses with a conflict. Unknown outcomes (timeouts, 5xx) leave the attempt for the daily job's stale-attempt check (§5 step 1, 15 minutes).
- **Callback** `/provider/billing/top-up/complete?psp=&reference=` verifies with the PSP and redirects with a notice (`paid` / `republish` / `credited` / `partial` / `pending` / `declined`).
- **Dev checkout** `/provider/billing/top-up/checkout` stands in for both PSPs' hosted pages (404 unless dev helpers are on and no live Paystack key is set); it can deliver or withhold the webhook to exercise the lost-webhook path.

### 13.4 Manual EFT (`manual_eft`) and reconciliation (FR-ADM-10)

**Reference** (`domain/eft-reference.ts`): `PF` + 7 random Crockford-base32 characters + 1 Luhn-mod-32 check character, e.g. `PF7K3QZ9M4` — 10 characters, case-insensitive, `O`/`I`/`L` read as `0`/`1`. Every single-character typo and every adjacent transposition fails the check (unit-tested exhaustively). The reference stays with the bill; its pay-by date is `attempt_started_at + eft_reference_validity_days`. No proof-of-payment upload: only a statement line pays.

**Admin console** `/admin/billing` (page actions, admin session with TOTP; every action audit-logged):

| Action | Behaviour |
|---|---|
| Import statement | CSV upload or paste (≤ 1 MB, ≤ 5 000 rows). Header found anywhere in the first rows; date (`YYYY-MM-DD`, `YYYY/MM/DD`, `YYYYMMDD`, `DD/MM/YYYY`), one or more narrative columns, and a signed amount or credit/debit columns. Debits and zero rows are skipped; bad rows are reported by row number without stopping the import. Lines are de-duplicated on sha256 of the bank transaction id or, without one, `date|amount|narrative|balance` — re-importing an overlapping statement adds nothing. |
| Add a line by hand | For a payment seen before the export; never de-duplicated. |
| Matching | Exact matches only are **suggested**: one valid reference, on a pending invoice, for exactly the amount still due. Everything else goes to **Needs a decision** with the reason (no reference, mistyped reference, several references, unknown reference, expired or already-paid bill, more/less than due). |
| Apply | To the matched bill, to a bill named by reference, or to a provider's credit. Anything but the system's own match needs a written reason. A line applies once (row lock + state guard + ledger). Over → credit, under → bill stays open for the balance, expired/paid bill → credit (and an overdue listing is paid from it at once). |
| Dismiss | Not a Peach Finder payment — reason required. |
| Record refund | For `manual_eft`, `voucher` or `credit` bills: amount ≤ what is still refundable, as bank transfer or account credit, reason required. Card and Paystack-EFT refunds are refused here — they belong in the Paystack dashboard. Refunds never change listing state. |
| Record credit payout | Credit paid back in cash; cannot exceed the balance; holds the listing lock so it cannot race a spend. |

None of these can unpublish, gate or queue a profile: this is bookkeeping, not moderation (§1).

### 13.5 Vouchers (`voucher`) — `infra/top-ups.ts#redeemVoucher`

```
guard issuer offered; PIN digits only and of the issuer's length (adapter.pinLengths)
guard the bill belongs to the provider
rate limit: voucher_redeem bucket — voucher_max_attempts_per_hour per account, 20/h per IP → VOUCHER_ATTEMPTS_EXCEEDED
resolve every 'unknown' redemption on this bill with issuer.lookup(merchantRef) first
   (issuer unreachable → unavailable; no new PIN is sent while one may have taken the money)
bill no longer pending → paid (or "this payment has closed")
insert voucher_redemption(status 'unknown', merchant_ref, pin_last4)   -- before the issuer call
issuer.redeem({ pin, amountCents: due, merchantRef })
   rejected  → row 'rejected'; VOUCHER_REJECTED (one generic message)
   timeout   → row stays 'unknown'; unavailable (resolved on the next attempt)
   redeemed  → ONE TX: row 'redeemed'; recordPayment(source 'voucher', '<issuer>:<txn>', redeemed cents);
               audit voucher_redeemed with issuer + last 4 digits only
```

Issuers that redeem part of a voucher (`supportsPartialRedemption`) are asked for exactly the amount due; full-value issuers redeem everything and the excess becomes credit. The fakes model 1Voucher as partial and OTT/BluVoucher as full-value; real adapters must declare both values from each issuer's contract.

### 13.6 Account credit (FR-MONET-11) — `infra/credit-ledger.ts`

Append-only `credit_entry`; balance = sum; never negative (checked in the transaction that spends, under the listing lock). Reasons: `overpayment`, `unapplied_payment`, `refunded_to_credit` (incoming), `applied_to_invoice`, `paid_out` (outgoing); `(reason, source_ref)` is unique, so re-processing an external fact cannot credit twice. Credit is spent first on any top-up and on renewals when it covers the month (a cancelled renewal never spends it). `CreditChanged` notifies the provider when credit arrives. No expiry (§12 Q8).

### 13.7 Billing holiday (FR-MONET-12) — `infra/lapse-pause.ts`

The admin sets `listing-billing.lapse_paused` in Platform config (audited as a config change). Each billing tick syncs `lapse_pause` with it: **on** opens a pause; **off** closes it and, in the same transaction, gives every listing in grace `grace_ends_at = now + grace_period_days` with `GraceEntered { reason: 'holiday_ended' }`. While a pause is open the tick skips renewals, grace entry, unpublish and featuring lapse for non-payment; payments, top-ups, reminders, stale-attempt checks and reconciliation run normally. Effect lag: config cache (≤ 5 min) + tick interval (≤ 1 h). A renewal that fell due during the pause gets a full grace from the first tick after it ends. The admin Payments page shows when a holiday is on.

### 13.8 Refunds from Paystack, the card-authorization refund, and the bank feed

**Dashboard refunds (`refund.processed`).** `processPaystackWebhook` routes `refund.processed` and `refund.failed`. The original transaction is `data.transaction_reference`; for one of our invoice references (`pf-<invoice>-…`), a processed refund is recorded on the invoice (`refunded_cents`, `status = 'refunded'` once nothing is left, audit `listing-billing.refund_recorded` with `method: 'paystack'`). The ledger key is `refund:<refund_reference>` (or `refund:<transaction_reference>:<amount>` when Paystack sends no refund reference), so retries record once. An amount above what is still refundable is capped and logged — Paystack is the source of truth for the money. Other refund states (`pending`, `processing`, `needs-attention`, `failed`) change nothing: money has not moved. Refunds never change listing state; an admin decides separately whether to end a listing.

**Card-authorization refund (`card_authorization_refund`).** Saving a card charges R1 (`AUTHORIZATION_AMOUNT_CENTS`). When the card is saved, a refund row is queued (unique per authorization transaction) with our own refund reference (`pfr-…`). The billing tick sends due rows with `POST /refund { transaction, amount, reference, merchant_note }`:

| Paystack answer | Row becomes |
|---|---|
| `pending` / `processing` | `requested` (closed by the webhook) |
| `processed` | `processed` |
| refused (4xx) or `failed` | `failed` — logged as an error and audited (`listing-billing.authorization_refund_failed`) for an admin |
| outage / lost response | stays `pending`; retried after 5 min, doubling to a 24 h cap; after 10 attempts → `failed` |

A retry first asks `GET /refund?reference=<ours>` whether the earlier request was accepted, so a lost response never refunds twice. `refund.processed` / `refund.failed` for the authorization transaction close the row. Queuing — rather than refunding inline — means a Paystack outage never fails saving a card.

**Bank feed (`POST /api/billing/bank-feed`).** Off (404) unless `BANK_FEED_SECRET` (≥ 32 characters) is set. Authenticated like Paystack webhooks: header `Bank-Feed-Signature: t=<unix seconds>,v1=<hex>` — HMAC-SHA256 of `<t>.<raw body>` with the secret, within ±300 s. Body: `{ "lines": [{ "transactionId", "postedOn": "YYYY-MM-DD", "amountCents", "description" }] }`, 1–500 lines. Credits join the reconciliation queue with the same matching as a CSV import; debits and zero amounts are skipped; the key is the bank transaction id, so a line that arrives by feed and by CSV (with a transaction-id column) is stored once. Lines are never applied automatically — FR-ADM-10's admin confirmation still holds. Audit `listing-billing.bank_feed_received`.

**Webhook source addresses.** In production the Paystack webhook route accepts only Paystack's published addresses (`52.31.139.75`, `52.49.173.169`, `52.214.14.220`; override with `PAYSTACK_WEBHOOK_ALLOWED_IPS`), checked before the signature, using the client address derived per SR-SEC-03. A refused event is retried by Paystack for 72 hours, so correcting the list loses nothing.

