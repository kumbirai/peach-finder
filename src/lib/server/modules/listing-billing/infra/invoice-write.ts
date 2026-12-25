import { and, asc, eq, inArray, isNotNull, lt, sql } from 'drizzle-orm';
import type { Database, Transaction } from '../../../db';
import { newId, type InvoiceId, type ProviderProfileId } from '../../../shared/ids';
import { isUniqueConstraintViolation } from '../../../shared/unique-constraint';
import { eftReferenceFromRandomBytes, EFT_REFERENCE_BODY_LENGTH } from '../domain/eft-reference';
import type { InvoiceLineItem } from '../domain/invoice';
import type { PaymentRail } from '../domain/payment-rails';
import { invoices } from './schema';

export type InvoiceRecord = typeof invoices.$inferSelect;

/** Rails whose pending invoice carries a PSP transaction that may still complete. */
export const HOSTED_ATTEMPT_RAILS = ['card', 'paystack_eft', 'open_banking'] as const;

export async function lockInvoice(
	tx: Transaction,
	invoiceId: string
): Promise<InvoiceRecord | null> {
	const rows = await tx.select().from(invoices).where(eq(invoices.id, invoiceId)).for('update');
	return rows[0] ?? null;
}

export async function findOpenInvoice(
	db: Database | Transaction,
	providerProfileId: ProviderProfileId,
	lineItem: InvoiceLineItem
): Promise<InvoiceRecord | null> {
	const rows = await db
		.select()
		.from(invoices)
		.where(
			and(
				eq(invoices.providerProfileId, providerProfileId),
				eq(invoices.lineItem, lineItem),
				eq(invoices.status, 'pending')
			)
		)
		.limit(1);
	return rows[0] ?? null;
}

export async function listOpenInvoices(
	db: Database | Transaction,
	providerProfileId: ProviderProfileId
): Promise<InvoiceRecord[]> {
	return db
		.select()
		.from(invoices)
		.where(and(eq(invoices.providerProfileId, providerProfileId), eq(invoices.status, 'pending')))
		.orderBy(asc(invoices.lineItem));
}

/**
 * Returns the line item's open invoice, locked, creating it at today's price if there is none.
 * The partial unique index `invoice_one_open_idx` makes a concurrent creator lose the race and
 * pick up the winner's row, so a provider can never have two bills for the same month.
 */
export async function getOrCreateOpenInvoice(
	tx: Transaction,
	input: {
		providerProfileId: ProviderProfileId;
		lineItem: InvoiceLineItem;
		amountCents: number;
		now: Date;
	}
): Promise<InvoiceRecord> {
	await tx
		.insert(invoices)
		.values({
			id: newId<'InvoiceId'>(),
			providerProfileId: input.providerProfileId,
			lineItem: input.lineItem,
			amountCents: input.amountCents,
			currency: 'ZAR',
			status: 'pending',
			issuedAt: input.now
		})
		.onConflictDoNothing();
	const rows = await tx
		.select()
		.from(invoices)
		.where(
			and(
				eq(invoices.providerProfileId, input.providerProfileId),
				eq(invoices.lineItem, input.lineItem),
				eq(invoices.status, 'pending')
			)
		)
		.for('update');
	const open = rows[0];
	if (!open) throw new Error('Open invoice vanished inside its own transaction');
	return open;
}

/** Records which rail an in-flight attempt is on and the PSP reference that identifies it. */
export async function recordInvoiceAttempt(
	tx: Transaction,
	invoiceId: InvoiceId,
	attempt: { rail: PaymentRail; pspInvoiceRef: string; now: Date }
): Promise<void> {
	await tx
		.update(invoices)
		.set({
			rail: attempt.rail,
			pspInvoiceRef: attempt.pspInvoiceRef,
			attemptStartedAt: attempt.now
		})
		.where(and(eq(invoices.id, invoiceId), eq(invoices.status, 'pending')));
}

/** Forgets an attempt the PSP never saw (it does not exist there), so a new one can start. */
export async function clearInvoiceAttempt(tx: Transaction, invoiceId: InvoiceId): Promise<void> {
	await tx
		.update(invoices)
		.set({ rail: null, pspInvoiceRef: null, attemptStartedAt: null })
		.where(and(eq(invoices.id, invoiceId), eq(invoices.status, 'pending')));
}

export async function markInvoiceFailed(
	tx: Transaction,
	invoiceId: InvoiceId,
	pspInvoiceRef: string | null
): Promise<void> {
	await tx
		.update(invoices)
		.set({ status: 'failed', rail: 'card', pspInvoiceRef })
		.where(and(eq(invoices.id, invoiceId), eq(invoices.status, 'pending')));
}

/**
 * Closes open invoices that received no money within the validity window, counted from the latest
 * attempt (or from issue when none started). Invoices with a PSP attempt in flight are left to the
 * status check. A payment that arrives later is not lost: it lands as account credit (LLD §13.2).
 */
export async function voidStaleOpenInvoices(
	db: Database,
	input: { activeBefore: Date }
): Promise<InvoiceRecord[]> {
	return db
		.update(invoices)
		.set({ status: 'void' })
		.where(
			and(
				eq(invoices.status, 'pending'),
				eq(invoices.amountPaidCents, 0),
				sql`coalesce(${invoices.attemptStartedAt}, ${invoices.issuedAt}) < ${input.activeBefore.toISOString()}::timestamptz`,
				sql`(${invoices.rail} is null or ${invoices.rail} not in ('card', 'paystack_eft', 'open_banking'))`
			)
		)
		.returning();
}

/** Pending invoices whose PSP attempt started before `startedBefore` — due a status check. */
export async function listStalePspAttempts(
	db: Database,
	input: { startedBefore: Date }
): Promise<InvoiceRecord[]> {
	return db
		.select()
		.from(invoices)
		.where(
			and(
				eq(invoices.status, 'pending'),
				inArray(invoices.rail, [...HOSTED_ATTEMPT_RAILS]),
				isNotNull(invoices.pspInvoiceRef),
				lt(invoices.attemptStartedAt, input.startedBefore)
			)
		);
}

export async function findInvoiceByPaymentReference(
	db: Database | Transaction,
	paymentReference: string
): Promise<InvoiceRecord | null> {
	const rows = await db
		.select()
		.from(invoices)
		.where(eq(invoices.paymentReference, paymentReference))
		.limit(1);
	return rows[0] ?? null;
}

const REFERENCE_ATTEMPTS = 5;

/**
 * Gives an open invoice its manual-EFT reference, keeping an existing one so the provider's
 * banking-app beneficiary stays valid. Retries the (vanishingly rare) unique collision.
 */
export async function ensureEftReference(
	db: Database,
	invoiceId: InvoiceId,
	now: Date
): Promise<{ reference: string; issuedAt: Date }> {
	for (let attempt = 0; attempt < REFERENCE_ATTEMPTS; attempt++) {
		const reference = eftReferenceFromRandomBytes(
			crypto.getRandomValues(new Uint8Array(EFT_REFERENCE_BODY_LENGTH))
		);
		try {
			const result = await db.transaction(async (tx) => {
				const invoice = await lockInvoice(tx, invoiceId);
				if (!invoice) throw new Error(`Invoice ${invoiceId} not found`);
				if (invoice.paymentReference) {
					return {
						reference: invoice.paymentReference,
						issuedAt: invoice.attemptStartedAt ?? invoice.issuedAt
					};
				}
				await tx
					.update(invoices)
					.set({ paymentReference: reference, rail: 'manual_eft', attemptStartedAt: now })
					.where(eq(invoices.id, invoiceId));
				return { reference, issuedAt: now };
			});
			return result;
		} catch (error) {
			if (!isUniqueConstraintViolation(error)) throw error;
		}
	}
	throw new Error('Could not allocate a unique EFT payment reference');
}
