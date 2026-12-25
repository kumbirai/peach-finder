import { and, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Database } from '../../../db';
import type { InvoiceId, ProviderProfileId } from '../../../shared/ids';
import { decodeCursor, encodeCursor } from '../../../shared/api';
import type { InvoiceLineItem, InvoiceStatus } from '../domain/invoice';
import type { SettlementRail } from '../domain/payment-rails';
import { invoices } from './schema';

export type InvoiceRow = {
	id: InvoiceId;
	providerProfileId: ProviderProfileId;
	lineItem: InvoiceLineItem;
	amountCents: number;
	currency: 'ZAR';
	status: InvoiceStatus;
	rail: SettlementRail | null;
	pspInvoiceRef: string | null;
	issuedAt: string;
	paidAt: string | null;
};

const invoiceCursor = z.object({
	issuedAt: z.iso.datetime(),
	id: z.uuid()
});

export async function listInvoicesForProfile(
	db: Database,
	providerProfileId: ProviderProfileId,
	input: { cursor: string | null; limit: number }
): Promise<{ items: InvoiceRow[]; nextCursor: string | null }> {
	const limit = Number.isFinite(input.limit)
		? Math.min(Math.max(Math.trunc(input.limit), 1), 50)
		: 20;
	const decoded = input.cursor && input.cursor.length <= 256 ? decodeCursor(input.cursor) : null;
	const cursor = invoiceCursor.safeParse(decoded);
	const beforeCursor = cursor.success
		? sql`(${invoices.issuedAt}, ${invoices.id}) <
			(${cursor.data.issuedAt}::timestamptz, ${cursor.data.id}::uuid)`
		: undefined;

	const rows = await db
		.select({
			...getTableColumns(invoices),
			// JavaScript Date truncates PostgreSQL timestamps to milliseconds.
			cursorIssuedAt: sql<string>`to_char(
				${invoices.issuedAt} AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'
			)`
		})
		.from(invoices)
		.where(and(eq(invoices.providerProfileId, providerProfileId), beforeCursor))
		.orderBy(desc(invoices.issuedAt), desc(invoices.id))
		.limit(limit + 1);

	const last = rows.length > limit ? rows[limit - 1] : undefined;
	return {
		items: rows.slice(0, limit).map(mapInvoiceRow),
		nextCursor: last ? encodeCursor({ issuedAt: last.cursorIssuedAt, id: last.id }) : null
	};
}

export async function findPaidInvoice(
	db: Database,
	providerProfileId: ProviderProfileId,
	invoiceId: InvoiceId
): Promise<InvoiceRow | null> {
	const [row] = await db
		.select()
		.from(invoices)
		.where(
			and(
				eq(invoices.id, invoiceId),
				eq(invoices.providerProfileId, providerProfileId),
				eq(invoices.status, 'paid')
			)
		)
		.limit(1);
	return row ? mapInvoiceRow(row) : null;
}

export async function insertInvoice(
	db: Database,
	input: {
		id: InvoiceId;
		providerProfileId: ProviderProfileId;
		lineItem: InvoiceLineItem;
		amountCents: number;
		status: InvoiceStatus;
		pspInvoiceRef?: string | null;
		issuedAt?: Date;
		paidAt?: Date | null;
	}
): Promise<void> {
	await db.insert(invoices).values({
		id: input.id,
		providerProfileId: input.providerProfileId,
		lineItem: input.lineItem,
		amountCents: input.amountCents,
		currency: 'ZAR',
		status: input.status,
		pspInvoiceRef: input.pspInvoiceRef ?? null,
		issuedAt: input.issuedAt ?? new Date(),
		paidAt: input.paidAt ?? null
	});
}

export async function countInvoicesForProfile(
	db: Database,
	providerProfileId: ProviderProfileId
): Promise<number> {
	const result = await db
		.select({ count: sql<number>`count(*)::int` })
		.from(invoices)
		.where(eq(invoices.providerProfileId, providerProfileId));
	return result[0]?.count ?? 0;
}

function mapInvoiceRow(row: typeof invoices.$inferSelect): InvoiceRow {
	return {
		id: row.id as InvoiceId,
		providerProfileId: row.providerProfileId as ProviderProfileId,
		lineItem: row.lineItem as InvoiceLineItem,
		amountCents: row.amountCents,
		currency: 'ZAR',
		status: row.status as InvoiceStatus,
		rail: row.rail as SettlementRail | null,
		pspInvoiceRef: row.pspInvoiceRef,
		issuedAt: row.issuedAt.toISOString(),
		paidAt: row.paidAt?.toISOString() ?? null
	};
}
