import type { Database } from '../../../db';
import type { InvoiceId, ProviderProfileId, UserId } from '../../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import { toProviderInvoiceView, type ProviderInvoiceView } from '../domain/invoice';

type BillingPage = { cursor: string | null; limit: number };
type InvoiceData = Parameters<typeof toProviderInvoiceView>[0];

type BillingHistoryReader = {
	getOwnedProfileId(db: Database, ownerId: UserId): Promise<ProviderProfileId | null>;
	listInvoices(
		db: Database,
		profileId: ProviderProfileId,
		input: BillingPage
	): Promise<{ items: InvoiceData[]; nextCursor: string | null }>;
	findPaidInvoice(
		db: Database,
		profileId: ProviderProfileId,
		invoiceId: InvoiceId
	): Promise<InvoiceData | null>;
};

export function createBillingHistoryQueries(reader: BillingHistoryReader) {
	return {
		async getBillingHistoryForOwner(
			db: Database,
			ownerId: UserId,
			input: BillingPage
		): Promise<Result<{ items: ProviderInvoiceView[]; nextCursor: string | null }, UseCaseError>> {
			const profileId = await reader.getOwnedProfileId(db, ownerId);
			if (!profileId) return Err({ kind: 'not_found', resource: 'listing' });

			const page = await reader.listInvoices(db, profileId, input);
			return Ok({
				items: page.items.map(toProviderInvoiceView),
				nextCursor: page.nextCursor
			});
		},

		async getPaidReceiptForOwner(db: Database, ownerId: UserId, invoiceId: InvoiceId) {
			const profileId = await reader.getOwnedProfileId(db, ownerId);
			if (!profileId) return null;
			const invoice = await reader.findPaidInvoice(db, profileId, invoiceId);
			return invoice ? toProviderInvoiceView(invoice) : null;
		}
	};
}
