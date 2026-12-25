import { createHmac, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { fakePaymentsAllowed } from './fake-mode';

/**
 * Paystack webhook signatures (Paystack docs, Webhooks → "Verify the event"): the
 * `Paystack-Signature` header is `t=<unix seconds>,v1=<key id>:<hex HMAC-SHA512>`, computed over
 * `<t>.<raw body>` with the webhook signing secret (`whsec_…`, Developers → API configuration).
 * During a secret rotation the header carries one `v1` per secret; any match is genuine. Events
 * older or newer than five minutes are rejected, so a captured event cannot be replayed later.
 */
export const PAYSTACK_SIGNATURE_HEADER = 'paystack-signature';
export const SIGNATURE_TOLERANCE_SECONDS = 300;

const FAKE_SIGNING_SECRET = 'whsec_peach_finder_fake_paystack';
const FAKE_SIGNING_KEY_ID = 'whk_fake';

export function hmacHex(algorithm: 'sha256' | 'sha512', payload: string, secret: string): string {
	return createHmac(algorithm, secret).update(payload).digest('hex');
}

export function constantTimeEquals(expected: string, actual: string): boolean {
	if (expected.length !== actual.length) return false;
	return timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}

export function verifyHmacSignature(
	algorithm: 'sha256' | 'sha512',
	rawBody: string,
	signature: string | null,
	secret: string
): boolean {
	return signature !== null && constantTimeEquals(hmacHex(algorithm, rawBody, secret), signature);
}

export type ParsedTimestampedSignature = { timestamp: number; signatures: string[] };

/**
 * Parses `t=<unix seconds>,v1=[<key id>:]<hex>[,v1=…]` — Paystack's `Paystack-Signature` shape,
 * also used for the bank feed. Several `v1` entries cover a secret rotation.
 */
export function parseTimestampedSignature(
	header: string | null
): ParsedTimestampedSignature | null {
	if (!header) return null;
	let timestamp: number | null = null;
	const signatures: string[] = [];
	for (const part of header.split(',')) {
		const separator = part.indexOf('=');
		if (separator < 0) continue;
		const name = part.slice(0, separator).trim();
		const value = part.slice(separator + 1).trim();
		if (name === 't' && /^\d+$/.test(value)) timestamp = Number(value);
		if (name === 'v1') signatures.push(value.slice(value.lastIndexOf(':') + 1));
	}
	return timestamp !== null && signatures.length > 0 ? { timestamp, signatures } : null;
}

/** HMAC of `<t>.<raw body>` within ±300 s of `now`; any `v1` may match. Constant-time compare. */
export function verifyTimestampedSignature(input: {
	algorithm: 'sha256' | 'sha512';
	rawBody: string;
	header: string | null;
	secret: string;
	now: Date;
}): boolean {
	const parsed = parseTimestampedSignature(input.header);
	if (!parsed) return false;
	const nowSeconds = Math.floor(input.now.getTime() / 1000);
	if (Math.abs(nowSeconds - parsed.timestamp) > SIGNATURE_TOLERANCE_SECONDS) return false;
	const expected = hmacHex(input.algorithm, `${parsed.timestamp}.${input.rawBody}`, input.secret);
	return parsed.signatures.some((signature) => constantTimeEquals(expected, signature));
}

export function verifyPaystackWebhookSignature(input: {
	rawBody: string;
	header: string | null;
	signingSecret: string;
	now: Date;
}): boolean {
	return verifyTimestampedSignature({
		algorithm: 'sha512',
		rawBody: input.rawBody,
		header: input.header,
		secret: input.signingSecret,
		now: input.now
	});
}

/** A `t=…,v1=…` header for a body, as a sender would compute it (fakes, tests, connectors). */
export function timestampedSignatureHeader(input: {
	algorithm: 'sha256' | 'sha512';
	rawBody: string;
	secret: string;
	keyId?: string;
	now: Date;
}): string {
	const timestamp = Math.floor(input.now.getTime() / 1000);
	const signature = hmacHex(input.algorithm, `${timestamp}.${input.rawBody}`, input.secret);
	return `t=${timestamp},v1=${input.keyId ? `${input.keyId}:` : ''}${signature}`;
}

/** The header value Paystack would send, signed with the given secret (fakes and tests). */
export function paystackSignatureHeader(input: {
	rawBody: string;
	signingSecret: string;
	keyId: string;
	now: Date;
}): string {
	return timestampedSignatureHeader({
		algorithm: 'sha512',
		rawBody: input.rawBody,
		secret: input.signingSecret,
		keyId: input.keyId,
		now: input.now
	});
}

export function fakeWebhookSigningSecret(): string {
	return process.env.FAKE_PAYSTACK_WEBHOOK_SECRET?.trim() || FAKE_SIGNING_SECRET;
}

export function signFakeWebhookPayload(rawBody: string, now = new Date()): string {
	return paystackSignatureHeader({
		rawBody,
		signingSecret: fakeWebhookSigningSecret(),
		keyId: FAKE_SIGNING_KEY_ID,
		now
	});
}

/**
 * The webhook signing secret: `PAYSTACK_WEBHOOK_SECRET` for live Paystack, the fake secret when
 * fakes run and no live key is set, otherwise none (every webhook is then rejected). A production
 * build with `PAYSTACK_SECRET_KEY` but no signing secret fails its startup config check.
 */
export function paystackWebhookSigningSecret(
	env: Record<string, string | undefined> = process.env
): string | null {
	const signingSecret = env.PAYSTACK_WEBHOOK_SECRET?.trim();
	if (signingSecret) return signingSecret;
	if (env.PAYSTACK_SECRET_KEY?.trim()) return null;
	return fakePaymentsAllowed(env) ? fakeWebhookSigningSecret() : null;
}

/** Cents. Charge events send a number; refund events send the same value as a digit string. */
const PaystackAmount = z.union([
	z.number().int().nonnegative(),
	z
		.string()
		.regex(/^\d+$/)
		.transform((value) => Number(value))
]);

/**
 * Paystack webhook body: `{ event, data }`; there is no top-level id. Charge events identify the
 * transaction by our `data.reference`; refund events by `data.transaction_reference`, with the
 * refund's own `data.refund_reference` (null until the processor assigns one).
 */
const PaystackWebhookSchema = z.object({
	event: z.string().min(1),
	data: z.object({
		reference: z.string().min(1).optional(),
		transaction_reference: z.string().min(1).optional(),
		refund_reference: z.string().min(1).nullable().optional(),
		status: z.string().optional(),
		amount: PaystackAmount.optional(),
		currency: z.string().optional(),
		channel: z.string().optional()
	})
});

export type PaystackWebhookEvent = z.infer<typeof PaystackWebhookSchema>;

export function parsePaystackWebhookBody(rawBody: string): PaystackWebhookEvent | null {
	try {
		const parsed = PaystackWebhookSchema.safeParse(JSON.parse(rawBody));
		return parsed.success ? parsed.data : null;
	} catch {
		return null;
	}
}
