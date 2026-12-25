import { createHash } from 'node:crypto';
import { desc, eq, inArray } from 'drizzle-orm';
import type { Database, Transaction } from '../../../db';
import { writeAudit } from '../../../shared/audit';
import { newId, type InvoiceId, type ProviderProfileId, type UserId } from '../../../shared/ids';
import { Err, Ok, type Result, type UseCaseError } from '../../../shared/result';
import { extractEftReference, normalizeEftReference } from '../domain/eft-reference';
import {
	parseBankStatementCsv,
	type ParsedStatementLine,
	type StatementRowError
} from '../domain/statement-csv';
import { classifyStatementLine } from '../domain/statement-matching';
import { appendCreditEntry } from './credit-ledger';
import { findInvoiceByPaymentReference } from './invoice-write';
import { claimPaymentEvent } from './payment-ledger';
import {
	recordPayment,
	settleOverdueListingFromCredit,
	type RecordPaymentOutcome
} from './record-payment';
import { eftStatementLines, listings } from './schema';

export type StatementLineState = 'unmatched' | 'suggested' | 'applied' | 'dismissed';

export type StatementLineView = {
	id: string;
	postedOn: string;
	amountCents: number;
	description: string;
	state: StatementLineState;
	matchNote: string | null;
	invoiceId: string | null;
	providerProfileId: string | null;
	resolutionNote: string | null;
	resolvedAt: string | null;
	importedAt: string;
};

export type StatementImportResult = {
	imported: number;
	duplicates: number;
	suggested: number;
	unmatched: number;
	skippedDebits: number;
	errors: StatementRowError[];
};

type Admin = { id: UserId };

function lineKey(identity: string): string {
	return createHash('sha256').update(identity).digest('hex');
}

function toView(row: typeof eftStatementLines.$inferSelect): StatementLineView {
	return {
		id: row.id,
		postedOn: row.postedOn,
		amountCents: row.amountCents,
		description: row.description,
		state: row.state as StatementLineState,
		matchNote: row.matchNote,
		invoiceId: row.invoiceId,
		providerProfileId: row.providerProfileId,
		resolutionNote: row.resolutionNote,
		resolvedAt: row.resolvedAt?.toISOString() ?? null,
		importedAt: row.importedAt.toISOString()
	};
}

async function classify(
	db: Database | Transaction,
	line: { amountCents: number; description: string }
) {
	const extracted = extractEftReference(line.description);
	const invoice =
		extracted.kind === 'found'
			? await findInvoiceByPaymentReference(db, extracted.reference)
			: null;
	return {
		match: classifyStatementLine({ amountCents: line.amountCents, extracted, invoice }),
		invoice
	};
}

async function insertLine(
	db: Database,
	line: Pick<ParsedStatementLine, 'postedOn' | 'amountCents' | 'description'> & { key: string },
	input: { importedBy: UserId | null; now: Date }
): Promise<{ outcome: 'duplicate' | 'suggested' | 'unmatched'; id: string }> {
	const { match, invoice } = await classify(db, line);
	const id = newId();
	const inserted = await db
		.insert(eftStatementLines)
		.values({
			id,
			bankLineKey: line.key,
			postedOn: line.postedOn,
			amountCents: line.amountCents,
			description: line.description,
			state: match.state,
			matchNote: match.note,
			invoiceId: invoice?.id ?? null,
			providerProfileId: invoice?.providerProfileId ?? null,
			importedBy: input.importedBy,
			importedAt: input.now
		})
		.onConflictDoNothing()
		.returning({ id: eftStatementLines.id });
	return { outcome: inserted.length === 0 ? 'duplicate' : match.state, id };
}

/**
 * Imports a bank-statement CSV (FR-ADM-10). Lines are de-duplicated on a key from the bank's
 * transaction id, or the full line content, so re-importing an overlapping statement adds nothing.
 * Exact matches are suggested; nothing is applied until an admin confirms it.
 */
export async function importStatement(
	db: Database,
	input: { csv: string; admin: Admin; now: Date; correlationId: string }
): Promise<Result<StatementImportResult, UseCaseError>> {
	const parsed = parseBankStatementCsv(input.csv);
	if ('kind' in parsed) {
		return Err({
			kind: 'validation_failed',
			issues: [{ path: 'statement', message: parsed.message }]
		});
	}
	const result: StatementImportResult = {
		imported: 0,
		duplicates: 0,
		suggested: 0,
		unmatched: 0,
		skippedDebits: parsed.skippedDebits,
		errors: parsed.errors
	};
	for (const line of parsed.lines) {
		const { outcome } = await insertLine(
			db,
			{ ...line, key: lineKey(line.identity) },
			{ importedBy: input.admin.id, now: input.now }
		);
		if (outcome === 'duplicate') {
			result.duplicates += 1;
			continue;
		}
		result.imported += 1;
		result[outcome] += 1;
	}
	await db.transaction((tx) =>
		writeAudit(tx, {
			actorId: input.admin.id,
			actorRole: 'admin',
			action: 'listing-billing.statement_imported',
			targetType: 'eft_statement_import',
			targetId: newId(),
			metadata: { ...result, errors: result.errors.length },
			correlationId: input.correlationId
		})
	);
	return Ok(result);
}

/** One line typed in by hand (for a payment seen in the banking app before the export is ready). */
export async function addManualStatementLine(
	db: Database,
	input: {
		postedOn: string;
		amountCents: number;
		description: string;
		admin: Admin;
		now: Date;
		correlationId: string;
	}
): Promise<Result<{ state: 'suggested' | 'unmatched' }, UseCaseError>> {
	const { outcome: state, id } = await insertLine(
		db,
		{ ...input, key: lineKey(`manual:${newId()}`) },
		{ importedBy: input.admin.id, now: input.now }
	);
	if (state === 'duplicate') throw new Error('A fresh manual line key collided');
	await db.transaction((tx) =>
		writeAudit(tx, {
			actorId: input.admin.id,
			actorRole: 'admin',
			action: 'listing-billing.statement_line_added',
			targetType: 'eft_statement_line',
			targetId: id,
			metadata: { postedOn: input.postedOn, amountCents: input.amountCents, state },
			correlationId: input.correlationId
		})
	);
	return Ok({ state });
}

export type BankFeedLine = {
	transactionId: string;
	postedOn: string;
	amountCents: number;
	description: string;
};

export type BankFeedResult = Omit<StatementImportResult, 'errors'>;

/**
 * Statement lines pushed by an automated bank feed (FR-ADM-10, billing LLD §13.4). They land in the
 * same queue as a CSV import — keyed on the bank's transaction id exactly as a CSV row with that id
 * is, so a line that arrives both ways is stored once — and are applied only by an admin.
 * Debits and zero amounts are skipped.
 */
export async function ingestBankFeed(
	db: Database,
	input: { lines: BankFeedLine[]; now: Date; correlationId: string }
): Promise<BankFeedResult> {
	const result: BankFeedResult = {
		imported: 0,
		duplicates: 0,
		suggested: 0,
		unmatched: 0,
		skippedDebits: 0
	};
	for (const line of input.lines) {
		if (line.amountCents <= 0) {
			result.skippedDebits += 1;
			continue;
		}
		const { outcome } = await insertLine(
			db,
			{ ...line, key: lineKey(`txn:${line.transactionId}`) },
			{ importedBy: null, now: input.now }
		);
		if (outcome === 'duplicate') {
			result.duplicates += 1;
			continue;
		}
		result.imported += 1;
		result[outcome] += 1;
	}
	await db.transaction((tx) =>
		writeAudit(tx, {
			actorId: null,
			actorRole: 'system',
			action: 'listing-billing.bank_feed_received',
			targetType: 'eft_statement_import',
			targetId: newId(),
			metadata: { received: input.lines.length, ...result },
			correlationId: input.correlationId
		})
	);
	return result;
}

export async function listStatementLines(
	db: Database,
	input: { states: StatementLineState[]; limit: number }
): Promise<StatementLineView[]> {
	const rows = await db
		.select()
		.from(eftStatementLines)
		.where(inArray(eftStatementLines.state, input.states))
		.orderBy(desc(eftStatementLines.postedOn), desc(eftStatementLines.importedAt))
		.limit(Math.min(Math.max(input.limit, 1), 200));
	return rows.map(toView);
}

async function lockLine(tx: Transaction, lineId: string) {
	const rows = await tx
		.select()
		.from(eftStatementLines)
		.where(eq(eftStatementLines.id, lineId))
		.for('update');
	return rows[0] ?? null;
}

const ALREADY_RESOLVED: UseCaseError = { kind: 'conflict', reason: 'EFT_LINE_ALREADY_APPLIED' };

export type ApplyTarget =
	| { kind: 'suggested' }
	| { kind: 'reference'; reference: string }
	| { kind: 'credit'; providerProfileId: ProviderProfileId };

export type AppliedLine = {
	line: StatementLineView;
	outcome: RecordPaymentOutcome | { status: 'credited_only'; providerProfileId: string };
};

/**
 * Applies a statement line once an admin confirms it: to the suggested invoice, to an invoice the
 * admin identifies by its reference, or straight to a provider's account credit. Anything but the
 * system's own exact match needs a recorded reason. A line can be applied at most once (row lock +
 * state guard + payment ledger). This is bookkeeping, never moderation: nothing here can
 * unpublish or gate a profile.
 */
export async function applyStatementLine(
	db: Database,
	input: {
		lineId: string;
		target: ApplyTarget;
		note: string;
		admin: Admin;
		now: Date;
		correlationId: string;
	}
): Promise<Result<AppliedLine, UseCaseError>> {
	const note = input.note.trim();
	return db.transaction(async (tx) => {
		const line = await lockLine(tx, input.lineId);
		if (!line) return Err({ kind: 'not_found', resource: 'statement_line' });
		if (line.state !== 'unmatched' && line.state !== 'suggested') return Err(ALREADY_RESOLVED);

		const usesSuggestion = input.target.kind === 'suggested' && line.state === 'suggested';
		if (!usesSuggestion && note.length === 0) {
			return Err({
				kind: 'validation_failed',
				issues: [{ path: 'note', message: 'Record why this payment is applied here.' }]
			});
		}

		const resolved = await resolveTarget(tx, line, input.target);
		if (!resolved.ok) return resolved;

		let outcome: AppliedLine['outcome'];
		if (resolved.value.kind === 'invoice') {
			outcome = await recordPayment(tx, {
				invoiceId: resolved.value.invoiceId,
				source: 'manual_eft',
				externalId: line.id,
				rail: 'manual_eft',
				amountCents: line.amountCents,
				externalRef: `Bank transfer ${line.postedOn}`,
				now: input.now,
				correlationId: input.correlationId,
				actor: { id: input.admin.id, role: 'admin' }
			});
			if (outcome.status === 'duplicate') return Err(ALREADY_RESOLVED);
			if (outcome.status === 'invoice_not_found') {
				return Err({ kind: 'not_found', resource: 'invoice' });
			}
		} else {
			if (!(await claimPaymentEvent(tx, 'manual_eft', line.id, input.now)))
				return Err(ALREADY_RESOLVED);
			await appendCreditEntry(tx, {
				providerProfileId: resolved.value.providerProfileId,
				amountCents: line.amountCents,
				reason: 'unapplied_payment',
				sourceRef: `manual_eft:${line.id}`,
				now: input.now,
				correlationId: input.correlationId
			});
			await settleOverdueListingFromCredit(tx, {
				providerProfileId: resolved.value.providerProfileId,
				now: input.now,
				correlationId: input.correlationId
			});
			outcome = { status: 'credited_only', providerProfileId: resolved.value.providerProfileId };
		}

		const [updated] = await tx
			.update(eftStatementLines)
			.set({
				state: 'applied',
				invoiceId: resolved.value.kind === 'invoice' ? resolved.value.invoiceId : line.invoiceId,
				providerProfileId: resolved.value.providerProfileId,
				resolvedBy: input.admin.id,
				resolutionNote: note || null,
				resolvedAt: input.now
			})
			.where(eq(eftStatementLines.id, line.id))
			.returning();
		await writeAudit(tx, {
			actorId: input.admin.id,
			actorRole: 'admin',
			action: 'listing-billing.eft_applied',
			targetType: 'eft_statement_line',
			targetId: line.id,
			reason: note || null,
			metadata: {
				target: input.target.kind,
				providerProfileId: resolved.value.providerProfileId,
				invoiceId: resolved.value.kind === 'invoice' ? resolved.value.invoiceId : null,
				amountCents: line.amountCents,
				outcome: outcome.status
			},
			correlationId: input.correlationId
		});
		return Ok({ line: toView(updated!), outcome });
	});
}

type ResolvedTarget =
	| { kind: 'invoice'; invoiceId: InvoiceId; providerProfileId: ProviderProfileId }
	| { kind: 'credit'; providerProfileId: ProviderProfileId };

async function resolveTarget(
	tx: Transaction,
	line: typeof eftStatementLines.$inferSelect,
	target: ApplyTarget
): Promise<Result<ResolvedTarget, UseCaseError>> {
	switch (target.kind) {
		case 'suggested': {
			if (!line.invoiceId || !line.providerProfileId) {
				return Err({
					kind: 'precondition_failed',
					reason: 'This line has no matching invoice. Choose an invoice reference or a provider.'
				});
			}
			return Ok({
				kind: 'invoice',
				invoiceId: line.invoiceId as InvoiceId,
				providerProfileId: line.providerProfileId as ProviderProfileId
			});
		}
		case 'reference': {
			const reference = normalizeEftReference(target.reference);
			const invoice = reference ? await findInvoiceByPaymentReference(tx, reference) : null;
			if (!invoice) return Err({ kind: 'not_found', resource: 'invoice' });
			return Ok({
				kind: 'invoice',
				invoiceId: invoice.id as InvoiceId,
				providerProfileId: invoice.providerProfileId as ProviderProfileId
			});
		}
		case 'credit': {
			const rows = await tx
				.select({ id: listings.providerProfileId })
				.from(listings)
				.where(eq(listings.providerProfileId, target.providerProfileId))
				.limit(1);
			if (rows.length === 0) return Err({ kind: 'not_found', resource: 'listing' });
			return Ok({ kind: 'credit', providerProfileId: target.providerProfileId });
		}
	}
}

export async function dismissStatementLine(
	db: Database,
	input: { lineId: string; note: string; admin: Admin; now: Date; correlationId: string }
): Promise<Result<StatementLineView, UseCaseError>> {
	const note = input.note.trim();
	if (!note) {
		return Err({
			kind: 'validation_failed',
			issues: [{ path: 'note', message: 'Record why this line is not a Peach Finder payment.' }]
		});
	}
	return db.transaction(async (tx) => {
		const line = await lockLine(tx, input.lineId);
		if (!line) return Err({ kind: 'not_found', resource: 'statement_line' });
		if (line.state !== 'unmatched' && line.state !== 'suggested') return Err(ALREADY_RESOLVED);
		const [updated] = await tx
			.update(eftStatementLines)
			.set({
				state: 'dismissed',
				resolvedBy: input.admin.id,
				resolutionNote: note,
				resolvedAt: input.now
			})
			.where(eq(eftStatementLines.id, line.id))
			.returning();
		await writeAudit(tx, {
			actorId: input.admin.id,
			actorRole: 'admin',
			action: 'listing-billing.eft_dismissed',
			targetType: 'eft_statement_line',
			targetId: line.id,
			reason: note,
			metadata: { amountCents: line.amountCents, postedOn: line.postedOn },
			correlationId: input.correlationId
		});
		return Ok(toView(updated!));
	});
}
