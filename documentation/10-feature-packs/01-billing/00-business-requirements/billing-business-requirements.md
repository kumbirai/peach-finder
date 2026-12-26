# Peach Finder — Manual EFT Billing Business Requirements

**Status:** Living business requirements document

**Release approach:** One coordinated release

**Launch payment method:** Manual electronic funds transfer (EFT)

**Market:** South Africa; amounts in South African rand (ZAR)

**Delivery references:** [Feature pack index](../README.md) · [Functional requirements](../01-functional-requirements-specification/manual-eft-billing-frs.md) · [Traceability](../07-test-artifacts/traceability-matrix.md) · [Operations runbook](../09-deployment-operational-documents/manual-eft-billing-runbook.md)

## 1. Decision and purpose

Peach Finder will launch provider listing billing with manual EFT. A provider may choose the calendar day on which their paid listing renews and may change that day later. The platform will issue one combined amount for the prorated interval needed to reach a newly chosen day **and the full month following that day**. The provider makes one transfer for that amount.

Each provider receives a permanent, unique EFT payment reference. They may save Peach Finder as a beneficiary in their banking app and reuse the same bank details and reference for every payment. The platform reconciles transfers against its bank statement and tells the provider when money is confirmed and how long their listing is covered.

This feature pack implements the whole experience together. It does not depend on a later phase to make manual EFT renewals usable or to deliver the chosen-day and combined-payment rules.

This document states business outcomes and rules. Where it changes the existing monetization requirements, this document governs the manual EFT launch behaviour. In particular, the existing rule that every prepaid payment buys exactly one month does not apply to the **single combined bridge-plus-month payment** defined here. Ordinary renewals continue to buy one calendar month.

## 2. Product and market context

Peach Finder's first providers are independent, incall massage therapists in South Africa. They pay for discoverability and may separately pay for featured placement. The massage session and its payment remain between seeker and therapist; Peach Finder collects only platform fees. Providers may publish first and receive the existing configurable free listing period, which starts at first publication.

Manual EFT suits a provider who lacks a suitable card, does not want recurring card charges, or prefers to pay from a bank account. Its costs are repeated manual action, bank clearing time, matching errors, and uncertainty while a transfer is pending. A controllable renewal day can help a provider plan around income, but its effect on retention is a hypothesis to measure.

Market evidence informing the decision:

- The South African Reserve Bank's 2023 payments study found a larger share of payment activity around month end than mid-month. This is general South African payment behaviour, not therapist-specific evidence. [SARB Payments Study](https://www.sarb.co.za/content/dam/sarb/publications/media-releases/2024/payments/SARB%20Payments%20Study%20Report%202023.pdf#page=22)
- Standard Bank says most local payments take up to two business days; providers need guidance to initiate a standard EFT before cover expires. [Standard Bank payment guidance](https://www.standardbank.co.za/southafrica/personal/products-and-services/ways-to-bank/help-centre/send-proof-of-payment)
- A close South African directory competitor advertises a monthly therapist listing after a free period. The competitor's price is context, not Peach Finder's price. [MassageFind](https://massagefind.co.za/how-it-works)

Peach Finder's current manual EFT implementation creates a reference per invoice, gives it a validity window, and sends a top-up reminder near period end. Those implementation details must be revised to meet this document.

## 3. Business objectives and measures

| Objective | Primary measure | Supporting measures |
|---|---|---|
| Convert providers after the free period | Share of first-published providers with confirmed paid cover after trial | Share who view a quote; share who initiate an EFT; time from trial end to confirmation |
| Retain paying providers | Renewal rate at the second and third paid anniversaries | Grace entry, lapse, republish, and churn by chosen day and by EFT timing |
| Reduce provider effort | Share of renewals paid with the permanent reference and no support contact | Repeated beneficiary use where observable; billing support contacts; reference errors |
| Keep payment matching reliable | Share of statement credits matched and applied without manual exception handling | Unmatched credits; duplicate applications; time from bank posting/import to confirmation |
| Make cost and cover predictable | Share of date changes completed with the quoted amount and dates | Billing disputes, refunds, quote abandonment, date-change reversals |

Report these measures by cohort and billing state without exposing individual provider payment information in public analytics. Compare chosen-day users with default-day users cautiously; selection is not a causal experiment. Interview providers before and after launch about payment timing and the combined first charge.

## 4. Actors and terms

| Term | Meaning |
|---|---|
| Provider | Owner of a Peach Finder therapist profile and its listing billing account. |
| Billing anniversary | The provider's selected calendar day on which a new paid month starts. It is the coverage boundary and the amount-due date; it is not a claim that a standard EFT will clear that day. |
| Coverage end | Instant through which current free or paid listing cover has been granted. The next interval begins at that instant. |
| Pay-by recommendation | Earlier date by which the provider is asked to initiate a standard EFT so it is likely to be confirmed before the coverage end. Payment remains due by the anniversary. |
| Bridge | Coverage from the existing coverage end to the next occurrence of a newly selected billing anniversary. Its price is prorated. |
| Following month | One full calendar month beginning at the new anniversary, included with the bridge in one combined invoice and transfer. |
| Permanent EFT reference | Unique check-digited identifier assigned to a provider billing account, reused for all its manual EFTs. It is not an invoice number and has no expiry date. |
| Confirmed payment | A bank-statement credit that has been matched, allocated, and recorded once. A provider's proof of payment or a bank-app screenshot alone is not confirmation. |

## 5. Scope and business boundaries

### Included in this release

- Manual EFT setup, bank details, permanent provider reference, copy/share-friendly payment instructions, and billing status.
- Optional billing-day selection during the free period or before the first paid invoice; default date when no choice is made; later self-service changes.
- Prorated bridge plus following full month billed together in one amount and settled by one EFT.
- Ordinary monthly EFT renewals, early payments without lost cover, account credit, partial/overpayments, invoices, receipts, reminders, grace, lapse, and republish.
- Bank-statement import, exact-match application, exception handling, audit trail, and operational safeguards against delayed reconciliation.
- Provider and admin notifications and measurement of the outcomes in section 3.

### Boundaries

- No payment for a massage session passes through Peach Finder.
- A manual EFT is initiated by the provider. Selecting a billing day does not create a debit order or authorize Peach Finder to pull funds.
- Featured placement remains a separate paid entitlement and amount. Its existing lifecycle remains separate unless a later business decision expressly aligns it. A provider must see its own due date and payment amount.
- Other payment rails may remain in the product, but manual EFT must work at launch without any payment service provider. This document does not redefine their charging rules.
- No invoice or listing entitlement is granted merely because a provider says they paid. Money must be confirmed from a bank statement or an authorized bank feed.

## 6. Provider journey

### 6.1 First publication and free period

1. The free listing period starts at first publication, under the existing one-trial-per-verified-number rule. Registration alone does not start it.
2. The provider can view the free-period end, what will happen next, the monthly listing price, and the manual EFT option at any time.
3. Choosing a billing day is optional. The provider can do it during the free period, at the first billing setup, or later. Profile publication cannot be blocked by this choice.
4. Before the first payment request, the provider sees a quote with the exact amount, coverage intervals, payment reference, recommended payment-initiation date, amount-due date, and the point at which bank confirmation will appear.
5. The free period is neither shortened nor extended by selecting a day. Paid bridge coverage starts at its existing end.

### 6.2 Ordinary renewal

1. Peach Finder prepares the next one-month invoice sufficiently early for the provider to make a standard EFT before the coverage end.
2. The provider sees the amount due, the permanent reference, fixed beneficiary details, the recommended initiation date, the anniversary, and current cover end in one place.
3. A payment received before the current cover end buys the next month from that end. It never replaces remaining paid days.
4. The provider sees distinct states: **payment requested**, **awaiting bank confirmation** when a candidate bank credit has been imported, **part-paid**, **paid and covered until [date]**, **in grace**, or **listing unpublished for non-payment**. The UI does not imply that opening instructions or initiating an EFT confirms payment.

### 6.3 Choosing or changing the anniversary

1. Allowed choices are calendar days **1 through 28** and **last day of month**. “Last day” means 28, 29, 30, or 31 according to that month. The provider sees the next two actual renewal dates before saving.
2. The default for a provider who makes no choice is the current free or paid coverage end: the first paid invoice is one normal monthly fee with **no bridge**. A coverage end on the 29th, 30th, or 31st sets **last day of month** for later renewals, starting with the end of that first paid month. This normalization is disclosed before the first paid invoice.
3. A change is scheduled from already-granted cover. It cannot take away paid days or erase an unpaid balance.
4. If the chosen day coincides with the current coverage-end calendar day, the next invoice is the ordinary full month. Otherwise the next invoice contains a prorated bridge to the next occurrence of that chosen day **and one full month from that occurrence**.
5. The provider sees the combined total before confirming the change. The confirmed quote locks the price for that bridge and following month, even if the invoice is issued later. Because the bridge can approach a full month, the combined total can approach two monthly fees. The interface must state this plainly; the default date remains available as the lower-friction choice.
6. A pending date change can be replaced or cancelled until its invoice is issued. Once issued, the invoice and its price are fixed; a further change is scheduled from the end of the coverage that invoice buys. A provider cannot create two overlapping bridge invoices.
7. An overdue provider may choose a future day, but that choice cannot reduce or defer the existing amount due. Any outstanding invoice is settled first; the change applies from the resulting coverage end. A provider already unpublished for non-payment receives an ordinary one-month reactivation quote. Confirmed application anchors the month start. A requested billing day can be aligned at the next uncovered boundary; the reactivation purchase does not charge a bridge across unpublished time.
8. A date selection is a listing-billing choice only. It does not move the featuring anniversary or convert a card subscription to manual EFT without the provider explicitly selecting that rail. A provider switching rails must first resolve any in-flight card charge, so a single interval is never sold twice.

## 7. Pricing, coverage, and allocation rules

### 7.1 Calendar and quote rules

- All provider-facing dates use the platform operating time zone, **Africa/Johannesburg**. Stored payment and coverage instants retain their exact time. A selected anniversary is evaluated on the local calendar day at the current coverage-end time of day; “last day” is recalculated every month.
- The time of day is carried from the already-granted coverage end when changing an anniversary. For reactivation after lapse, the first paid interval starts at the instant confirmed funds are applied; the provider sees the start rule before invoice issue and the exact effective time after funds are applied. The bank posting date is evidence of payment, not the retrospective start of unpublished cover.
- A normal calendar month ends on the same selected day in the following month, or on that month's last day for the “last day” selection. Month addition must clamp to the last valid day and never roll into a later month.
- The next chosen anniversary is the first occurrence on or after the existing coverage end. If it is the same local day, no bridge is charged. Otherwise the bridge ends at the next occurrence after that end.
- The amount and coverage shown in a confirmed date-change quote use the listing price in effect when the provider confirms it. That price is held for the bridge and following month even if the invoice is issued later or admin changes the price meanwhile. An ordinary renewal uses the price applicable when its invoice is issued. All issued invoice amounts are fixed; later price changes affect later invoices and are communicated before payment is requested.
- Money is calculated and stored in integer cents. The bridge amount is rounded **half up to the nearest cent**. The invoice and receipt show the formula inputs, not only the total.
- A confirmed date-change quote is a persisted price commitment attached to one coverage boundary. Its calculation, target day, currency, price version, interval instants, and total cannot be recomputed silently. A changed price or an asynchronous invoice job cannot alter it. A provider must explicitly replace a pending quote before issue; an issued invoice is immutable.

### 7.2 Proration formula

For locked listing price `P`, existing coverage end `E`, next chosen anniversary `A`, and the end of a normal calendar month beginning at `E`, `M`:

`bridge cents = round_half_up(P × elapsed_seconds(E, A) ÷ elapsed_seconds(E, M))`

The combined amount is `bridge cents + P`. A same-day alignment has a zero bridge and one full-month amount `P`. The bridge and following month are separate receipt line items under **one invoice, one total, one EFT reference, and one transfer**. The quoted full month covers `[A, next anniversary)`. The bridge covers `[E, A)`. Both intervals are half-open, so no instant is charged twice.

**Illustration only:** If monthly listing is R300, current cover ends 20 January at 10:00 SAST, and the provider chooses the 1st, the bridge runs to 1 February at 10:00. It is 12 of the 31 days in the normal 20 January–20 February month: R116.13. The following 1 February–1 March month is R300. The provider transfers **R416.13 once** using their permanent reference. Real invoices use the configured price and exact dates.

### 7.3 Payment allocation

- Existing account credit is applied to the oldest open listing obligation before requesting a transfer; the payable transfer amount is the remaining combined total. Featuring follows listing in credit priority.
- A bank transfer bearing the provider's valid permanent reference is associated with that provider even when its amount differs from the invoice. An exact remaining amount may be applied automatically when imported if all matching conditions below hold. Underpayment remains on the open invoice; the provider sees the remaining amount. Overpayment becomes account credit after the invoice is settled.
- Automatic application requires one unambiguous permanent provider reference, one oldest eligible open listing obligation, a bank-confirmed credit, and an exact remaining amount. Otherwise the credit is held for a documented admin decision. Reference extraction is not proof that the named payer is the provider; conflicting bank data goes to review.
- A duplicate transfer is real additional money, not a duplicate entitlement: it becomes account credit after current obligations are paid. A reimport of the **same bank transaction** must not apply money again.
- Incoming money with a valid provider reference but no open invoice becomes account credit. It can settle the next issued obligation. Credit never silently expires.
- An unpaid combined invoice remains valid through grace: the listing stayed live, and settling it grants the originally quoted continuous intervals. After a genuine lapse, an unpaid invoice is closed. A later transfer becomes provider credit and is applied to a newly quoted reactivation obligation; the platform does not sell retrospective cover for time the listing was unpublished.
- Old invoice-specific references already issued before migration remain recognizable aliases for their original provider. They are never reassigned. An authorized admin reviews and allocates a transfer using an alias to that provider, even if its old invoice is closed; the provider is shown the new permanent reference for future payments.
- A missing, invalid, ambiguous, or conflicting reference is held in an admin exception queue. The platform does not guess the provider from amount alone. Admin allocation requires a recorded reason and must never lose, duplicate, or silently discard money.
- Transfers to a deleted or closed billing account are held for authorized refund or resolution; they do not recreate a listing or a new free period.

## 8. Permanent reference and bank instructions

1. Assign exactly one unique, check-digited reference to each provider billing account. Keep its mapping for the account's life and for the necessary financial retention period afterward. Never reassign it to another provider.
2. Show the same beneficiary name, bank, account number, branch details, reference, and amount due on the billing page, invoice, reminder, and copyable payment instructions. Changes to platform bank details require conspicuous provider notification and an admin-controlled effective date.
3. Label the reference **“Use this reference for every Peach Finder EFT.”** Explain that the amount may change when prices change, a date is realigned, featuring is purchased, or credit is applied.
4. The reference itself does not expire. An invoice's amount-due date and status may change; a valid transfer arriving after that date still belongs to the provider and is allocated or credited under section 7.3.
5. Preserve the current no-proof-of-payment approach. A screenshot may be useful in a support conversation but cannot independently grant coverage.
6. All payment instructions must be readable and usable on a small mobile screen, with separate copy actions for account number, reference, and exact amount. Avoid requiring the provider to re-enter their reference each month.

## 9. Reminders, bank delay, and lifecycle

1. Issue and display each upcoming invoice early enough to allow payment by standard EFT. Send an initial renewal notice at least **10 calendar days** before coverage end and a second reminder **three business days** before it. When the provider sets up payment inside the notice window, issue the invoice and notify immediately, and show the shorter lead time. Notifications include the current amount due and link directly to the billing page. Do not continue “please pay” reminders after full settlement.
2. The amount is due at the coverage end. Recommend initiating a standard EFT **at least three South African business days earlier**. Business-day calculations exclude weekends and South African public holidays. Do not promise that a standard transfer will arrive by a particular hour.
3. The listing remains live during the existing configurable grace period after cover ends. Reminder copy says “EFT still to be confirmed” when the platform has an imported candidate payment awaiting resolution, and “payment not yet received” when there is none. It does not say “card failed.”
4. Do not auto-unpublish a manual-EFT listing solely because the platform has not imported or processed a current bank statement. Before a grace-period lapse, require confirmation that reconciliation has covered bank activity through the relevant period and that no candidate credit or exception for the provider remains unresolved. If bank data or admin processing is behind, hold the lapse and surface it to admins. A hold is audited and never marks an unconfirmed transfer paid.
   The relevant period ends at the grace deadline. A completed import or bank-feed batch must explicitly certify its account and through-date, covering contiguous posted dates; merely receiving a file, a manually entered line, or a feed heartbeat does not certify completeness. A payment posted after that deadline is still allocated or credited under section 7.3, but does not make an earlier lapse erroneous.
5. Once a confirmed payment settles the invoice, update coverage and notify the provider without waiting for a separate approval. If the listing was already unpublished, republish it immediately under the existing billing return rule; no content review is introduced.
6. Cancellation of renewal preserves already-paid cover. The platform stops asking for the next month and does not spend account credit on a cancelled renewal. Money received afterward remains credit pending the provider's explicit renewal or authorized refund process.
7. A billing holiday continues to pause non-payment lapse without preventing reconciliation or new payments. When it ends, the existing fresh-grace protection applies.

## 10. Admin and operational requirements

- Admins can import bank statements, inspect matched and unmatched credits, resolve exceptions, and see each provider's permanent reference, aliases, open invoice, credit balance, chosen day, and current cover.
- A credit meeting the automatic application conditions in §7.3 may be applied after statement import. Other amounts or conflicting data go to review; an admin may apply a partial payment, allocate an overpayment, move money to credit, or record a refund with a reason. Every bank line is applied at most once.
- Statement import is idempotent across overlapping files. Matching, allocation, credit, refund, anniversary change, invoice issue, grace hold, lapse, and republish are auditable with actor, time, amount, provider, and reason where relevant.
- The launch operating procedure requires bank data to be imported and exceptions reviewed **each business day**, and requires a reconciliation check before EFT lapse decisions. Admins see stale-import and unresolved-credit alerts. The system must make a missed operating step visible instead of quietly penalizing providers.
- Only authorized admins may change bank beneficiary details or resolve ambiguous transfers. Provider self-service cannot edit the reference or bank account used for reconciliation.
- Receipts itemize the bridge and following month, any credit applied, amount received, remaining amount, coverage dates, and the bank statement transaction used for settlement.

## 11. Illustrative acceptance scenarios

| Scenario | Required result |
|---|---|
| Provider publishes and does not choose a day | Free period starts at publication; first invoice uses the default anniversary; publishing has no billing-choice gate. |
| Provider chooses a later day during trial | Trial end is unchanged; one invoice quotes bridge plus following month; one EFT fully settles it and cover runs through the end of that full month. |
| Provider chooses a day just before their current day | Quote may approach two months' price; exact total and dates are shown before confirmation; no paid days are lost. |
| Provider pays an ordinary renewal early | Next month starts at existing cover end, with no lost days or second grant. |
| Provider saves the beneficiary and pays again next month | Same bank details and permanent reference identify the provider; only the amount and invoice period change. |
| Provider sends less or more than requested | Underpayment leaves a visible balance; overpayment becomes visible credit after obligations are covered. |
| Provider sends two transfers or admin reimports the same statement | Distinct transfers are both accounted for; the same bank transaction is never applied twice. |
| Provider pays using an old invoice reference | Money is matched to that provider, applied or credited, and the permanent reference is shown for next time. |
| Provider pays near a weekend or public holiday | Business-day guidance and grace account for standard EFT clearing; a stale bank import or unresolved candidate prevents avoidable auto-unpublish. |
| Provider changes day while an invoice is open | Outstanding amount is unchanged; the new date is scheduled from already-purchased cover and cannot create overlapping bridge charges. |
| Provider cancels renewal | Current cover remains; no new invoice or automatic credit spend is made; later incoming money is safely held. |
| Provider is unpublished after genuine non-payment, then pays | Confirmed funds settle the obligation and republish the listing promptly without moderation review. |
| Month ends in February or a leap year | “Last day” yields the actual last calendar day; billing does not drift into March or skip a month. |

## 12. Release acceptance

The coordinated release is ready when:

1. A provider can publish, choose or change a day, inspect an exact combined quote, make one manual EFT with a reusable reference, and see confirmed coverage and an itemized receipt.
2. Ordinary renewals require one clear transfer instruction and preserve early-paid cover.
3. Statement matching and exception handling account for every imported credit exactly once, including partial, excess, duplicate, late, old-reference, and ambiguous payments.
4. Reminder timing, grace, stale-statement holds, cancellation, lapse, and republish work together across weekends, public holidays, short months, and price changes.
5. Admin operations and alerts can keep up with statement imports and exception resolution before any EFT listing lapses.
6. Product reporting can measure conversion, renewal, friction, and reconciliation outcomes in section 3.

## 13. Relationship to existing product requirements

This document elaborates BR-18 through BR-21 and FR-MONET-01 through FR-MONET-12 for the manual EFT launch. It retains the first-publication free-period rule, phone-based trial eligibility, paid listing visibility, featuring independence, grace and republish behaviour, account-credit treatment, and the prohibition on seeker-to-provider payments. It changes the EFT reference from invoice-specific to provider-specific, removes reference expiry, permits the defined combined bridge-plus-month purchase, and adds selected anniversaries and reconciliation-aware lapse protection.

The requirements, design, and acceptance cases define the launch target. The [listing-billing baseline](../../../05-low-level-design/09-listing-billing/listing-billing-lld.md) documents the existing integration, including the earlier manual EFT flow. Delivery requires implementation, updated provider billing copy, and recorded results against the release gates.

## 14. Decision index

The [launch decisions](../09-deployment-operational-documents/launch-inputs-and-evidence.md) adopt R199/month for listing, R99/month for featuring, a 14-day trial and seven calendar days of grace. Operations verifies the production settings, beneficiary and bank evidence before activation.

| Decision | Rule location |
|---|---|
| BIL-D01 — Permanent reference and historical aliases | §7.3 and §8 |
| BIL-D02 — Combined payment and ordinary renewals | §6.2, §6.3 and §7.2 |
| BIL-D03 — Default and month-end normalization | §6.3 |
| BIL-D04 — Binding quote and invoice immutability | §6.3 and §7.1 |
| BIL-D05 — Start of reactivation cover | §7.1 and §7.3 |
| BIL-D06 — Rail change and separate featuring schedule | §5 and §6.3 |
| BIL-D07 — Automatic application and exceptions | §7.3 and §10 |
| BIL-D08 — Completeness and lapse holds | §9 |
| BIL-D09 — Cancellation and credit | §9 |
| BIL-D10 — Statement identity without bank transaction ID | [Reconciliation design](../05-technical-design-documents/shared/manual-eft-billing-lld.md#5-reconciliation-and-lapse-safety) |
