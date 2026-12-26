# UC-BIL-03 — Handle unpaid cover and reactivation

**Actors:** Provider, worker, billing admin. **Preconditions:** An unpaid renewal reaches the cover boundary.

1. Send dated notices while an active amount is due. Keep the listing live in configured grace.
2. At grace expiry, check holiday, certified completeness and unresolved at-risk credits. Hold and alert if a predicate fails and continue processing incoming payments.
3. When the predicates allow, lapse exactly once and close the unpaid interval. If settlement occurred during grace, grant the already-quoted intervals instead.
4. After lapse, confirmed funds applied to a fresh obligation start at application time. Publish the active listing when that obligation settles.
5. Preserve paid cover after cancellation. Hold later incoming funds as credit pending an explicit renewal or an authorized refund.

**Postcondition:** Provider sees the actual payment and listing state; payment never buys the unpublished gap. See BIL-F17–18/24–27/33 and AC 19–25.
