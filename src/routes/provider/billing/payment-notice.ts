/** The billing page's ?notice= codes for a payment outcome, shared by every way to pay. */
export type PaymentNotice = 'paid' | 'republish' | 'credited' | 'partial' | 'pending' | 'declined';

export function noticeForProgress(
	progress: { outcome: 'paid' | 'partial' | 'credited' | 'declined' | 'pending' },
	context: { wasUnpublished: boolean }
): PaymentNotice {
	switch (progress.outcome) {
		case 'paid':
			return context.wasUnpublished ? 'republish' : 'paid';
		case 'credited':
		case 'partial':
		case 'pending':
		case 'declined':
			return progress.outcome;
	}
}
