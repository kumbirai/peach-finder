import { getConfig } from '../../platform-configuration';
import type { InvoiceLineItem } from '../domain/invoice';

/** Today's monthly price for a line item (FR-MONET-07); applies to newly opened invoices only. */
export function priceFor(lineItem: InvoiceLineItem): number {
	return lineItem === 'listing'
		? getConfig('listing-billing.listing_price_cents')
		: getConfig('listing-billing.featuring_price_cents');
}
