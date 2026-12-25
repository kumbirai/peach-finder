/**
 * The automated bank feed authenticates like Paystack: `Bank-Feed-Signature: t=<unix s>,v1=<hex>`,
 * an HMAC-SHA256 of `<t>.<raw body>` with `BANK_FEED_SECRET`, within five minutes. The feed is off
 * (404) until a secret is configured — there is no default or fake secret.
 */
export const BANK_FEED_SIGNATURE_HEADER = 'bank-feed-signature';

export function bankFeedSecret(
	env: Record<string, string | undefined> = process.env
): string | null {
	const secret = env.BANK_FEED_SECRET?.trim();
	return secret && secret.length >= 32 ? secret : null;
}
