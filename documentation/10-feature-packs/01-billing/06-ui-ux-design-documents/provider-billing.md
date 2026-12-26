# Provider billing screens

| Entry | Required display | Action and failure handling |
|---|---|---|
| Publication confirmation | Current trial and exact cover end | Link to billing. A payment choice is optional and cannot block publication. |
| Billing overview | Cover end, renewal mode, amount due, outstanding credit, status and next action | Open EFT instructions, choose a day, or manage renewal. Preserve the separate featuring entry and due date. |
| Anniversary editor | Valid days 1–28 or last day; two dated examples; current cover end | Preview before confirming. Make the ordinary default clear. If already invoiced, show the later effective boundary. |
| Quote review | Gross, bridge and next-month intervals, available credit, remaining transfer, dates and price commitment | Confirm once. Show a replaced or stale quote with its new amount and require a new confirmation. Explain if combined price approaches two monthly fees. |
| EFT instructions | Effective beneficiary, account/branch details, permanent reference, ZAR amount, recommended send date, due date and coverage | Separate copy actions for account, reference and amount. Expose copy feedback to assistive technology and retain readable text when copying fails. Notify visibly of beneficiary changes. |
| History and receipt | Gross lines, applied credit, actual amount, remaining balance and granted dates; masked bank transaction identifier | Read-only financial history. Expose an appropriate support action for an unresolved item. |
| Cancel and return | Current paid cover, what cancellation changes, retained credit | Require explicit renewal before spending credit from an unsolicited transfer after cancellation. After actual lapse, show that new cover starts when funds apply. |

| Billing condition | Provider-facing status |
|---|---|
| Instructions displayed, no imported candidate | “Payment requested” |
| Unresolved imported bank credit | “Awaiting bank confirmation” |
| Partial application | “Part-paid” with remaining amount |
| Full settled application | “Paid and covered until [date]” |
| Cover ended and grace active | “In grace” with current amount due |
| Reconciliation hold | “Reconciliation pending” and current listing visibility |
| Validated lapse | “Listing unpublished for non-payment” with reactivation action |

Verify at 360px and desktop. Keep status text, amount and primary action in reading order. Preserve keyboard focus across preview and confirmation, provide accessible names for copy controls, and announce asynchronous status or conflict changes. See BIL-F05–18, 24–27.
