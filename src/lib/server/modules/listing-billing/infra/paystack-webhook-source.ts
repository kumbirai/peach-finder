/**
 * Paystack's published webhook source addresses (Paystack docs, Webhooks → "IP whitelisting").
 * The signature is what authenticates a webhook; the address check is defence in depth, applied in
 * production only. `PAYSTACK_WEBHOOK_ALLOWED_IPS` (comma-separated) replaces the list if Paystack
 * changes it before a release does — a rejected event is retried by Paystack for 72 hours.
 */
export const PAYSTACK_WEBHOOK_IPS = ['52.31.139.75', '52.49.173.169', '52.214.14.220'] as const;

export function paystackWebhookSourceAllowed(
	clientIp: string,
	env: Record<string, string | undefined> = process.env
): boolean {
	if (env.NODE_ENV !== 'production') return true;
	const configured = (env.PAYSTACK_WEBHOOK_ALLOWED_IPS ?? '')
		.split(',')
		.map((address) => address.trim())
		.filter((address) => address.length > 0);
	const allowed: readonly string[] = configured.length > 0 ? configured : PAYSTACK_WEBHOOK_IPS;
	return allowed.includes(clientIp);
}
