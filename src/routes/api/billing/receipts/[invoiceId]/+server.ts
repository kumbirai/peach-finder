import { json, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { getDb } from '$lib/server/db';
import { getPaidReceiptForOwner } from '$lib/server/modules/listing-billing';
import { useCaseErrorToHttp } from '$lib/server/shared/api';
import { asId } from '$lib/server/shared/ids';
import type { Role } from '$lib/server/shared/auth-context';

export const _requiredRole: Role = 'provider';

export const GET: RequestHandler = async ({ locals, params }) => {
	const id = z.uuidv7().safeParse(params.invoiceId);
	const receipt = id.success
		? await getPaidReceiptForOwner(getDb(), locals.auth.userId!, asId<'InvoiceId'>(id.data))
		: null;
	if (!receipt) {
		const { body, status } = useCaseErrorToHttp({ kind: 'not_found', resource: 'receipt' });
		return json(body, { status, headers: { 'cache-control': 'private, no-store' } });
	}

	const document = [
		'Peach Finder payment receipt',
		`Receipt number: ${receipt.id}`,
		`Issued: ${receipt.issuedAt.slice(0, 10)}`,
		...(receipt.paidAt ? [`Paid: ${receipt.paidAt.slice(0, 10)}`] : []),
		...(receipt.pspInvoiceRef ? [`Payment reference: ${receipt.pspInvoiceRef}`] : []),
		'',
		`${receipt.lineItemLabel}    ${receipt.amountLabel}`,
		`Total paid: ${receipt.amountLabel} (${receipt.currency})`,
		''
	].join('\n');

	return new Response(document, {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'content-disposition': `attachment; filename="peach-finder-receipt-${receipt.id}.txt"`,
			'cache-control': 'private, no-store'
		}
	});
};
