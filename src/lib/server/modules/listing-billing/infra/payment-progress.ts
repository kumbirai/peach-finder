import type { InvoiceId } from '../../../shared/ids';
import type { PaymentProgress } from '../domain/payment-outcomes';
import type { PspSettlement } from './psp-settlement';
import type { RecordPaymentOutcome } from './record-payment';

export function progressFromRecord(
	invoiceId: InvoiceId,
	outcome: RecordPaymentOutcome
): PaymentProgress {
	switch (outcome.status) {
		case 'paid':
			return { outcome: 'paid', invoiceId };
		case 'duplicate':
			return outcome.invoiceStatus === 'paid'
				? { outcome: 'paid', invoiceId }
				: { outcome: 'pending', invoiceId };
		case 'partial':
			return { outcome: 'partial', invoiceId, remainingDueCents: outcome.remainingDueCents };
		case 'credited':
			return { outcome: 'credited', invoiceId };
		case 'invoice_not_found':
			return { outcome: 'pending', invoiceId };
	}
}

export function progressFromSettlement(
	invoiceId: InvoiceId,
	settlement: PspSettlement
): PaymentProgress {
	switch (settlement.status) {
		case 'declined':
		case 'attempt_cleared':
			return { outcome: 'declined', invoiceId };
		case 'still_pending':
		case 'unknown_reference':
		case 'amount_mismatch':
			return { outcome: 'pending', invoiceId };
		default:
			return progressFromRecord(invoiceId, settlement);
	}
}
