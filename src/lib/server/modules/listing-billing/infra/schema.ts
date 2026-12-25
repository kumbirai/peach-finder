import {
	boolean,
	date,
	index,
	integer,
	primaryKey,
	text,
	timestamp,
	uniqueIndex,
	uuid
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { pgSchema } from 'drizzle-orm/pg-core';

export const listingBillingSchema = pgSchema('listing_billing');

export const listings = listingBillingSchema.table(
	'listing',
	{
		providerProfileId: uuid('provider_profile_id').primaryKey(),
		state: text('state').notNull().default('building'),
		trialStartedAt: timestamp('trial_started_at', { withTimezone: true, mode: 'date' }),
		trialEndsAt: timestamp('trial_ends_at', { withTimezone: true, mode: 'date' }),
		phoneHistoryRef: text('phone_history_ref'),
		graceEndsAt: timestamp('grace_ends_at', { withTimezone: true, mode: 'date' }),
		billingContinuity: text('billing_continuity').notNull().default('new'),
		pspCustomerRef: text('psp_customer_ref'),
		pspCustomerEmail: text('psp_customer_email'),
		pspAuthorizationCode: text('psp_authorization_code'),
		cardLast4: text('card_last4'),
		cardBrand: text('card_brand'),
		cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
		currentPeriodEndsAt: timestamp('current_period_ends_at', { withTimezone: true, mode: 'date' }),
		updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow()
	},
	(table) => [index('listing_phone_history_ref_idx').on(table.phoneHistoryRef)]
);

export const invoices = listingBillingSchema.table(
	'invoice',
	{
		id: uuid('id').primaryKey(),
		providerProfileId: uuid('provider_profile_id')
			.notNull()
			.references(() => listings.providerProfileId, { onDelete: 'cascade' }),
		lineItem: text('line_item').notNull(),
		amountCents: integer('amount_cents').notNull(),
		currency: text('currency').notNull().default('ZAR'),
		status: text('status').notNull(),
		rail: text('rail'),
		pspInvoiceRef: text('psp_invoice_ref'),
		paymentReference: text('payment_reference'),
		amountPaidCents: integer('amount_paid_cents').notNull().default(0),
		refundedCents: integer('refunded_cents').notNull().default(0),
		attemptStartedAt: timestamp('attempt_started_at', { withTimezone: true, mode: 'date' }),
		issuedAt: timestamp('issued_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
		paidAt: timestamp('paid_at', { withTimezone: true, mode: 'date' })
	},
	(table) => [index('invoice_provider_idx').on(table.providerProfileId, table.issuedAt)]
);

export const processedPaymentEvents = listingBillingSchema.table(
	'processed_payment_events',
	{
		source: text('source').notNull(),
		externalId: text('external_id').notNull(),
		processedAt: timestamp('processed_at', { withTimezone: true, mode: 'date' })
			.notNull()
			.defaultNow()
	},
	(table) => [primaryKey({ columns: [table.source, table.externalId] })]
);

export const creditEntries = listingBillingSchema.table(
	'credit_entry',
	{
		id: uuid('id').primaryKey(),
		providerProfileId: uuid('provider_profile_id')
			.notNull()
			.references(() => listings.providerProfileId, { onDelete: 'cascade' }),
		amountCents: integer('amount_cents').notNull(),
		reason: text('reason').notNull(),
		sourceRef: text('source_ref').notNull(),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow()
	},
	(table) => [index('credit_entry_provider_idx').on(table.providerProfileId)]
);

export const eftStatementLines = listingBillingSchema.table(
	'eft_statement_line',
	{
		id: uuid('id').primaryKey(),
		bankLineKey: text('bank_line_key').notNull().unique(),
		postedOn: date('posted_on', { mode: 'string' }).notNull(),
		amountCents: integer('amount_cents').notNull(),
		description: text('description').notNull(),
		state: text('state').notNull().default('unmatched'),
		matchNote: text('match_note'),
		invoiceId: uuid('invoice_id').references(() => invoices.id, { onDelete: 'set null' }),
		providerProfileId: uuid('provider_profile_id').references(() => listings.providerProfileId, {
			onDelete: 'set null'
		}),
		resolvedBy: uuid('resolved_by'),
		resolutionNote: text('resolution_note'),
		resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'date' }),
		importedBy: uuid('imported_by'),
		importedAt: timestamp('imported_at', { withTimezone: true, mode: 'date' })
			.notNull()
			.defaultNow()
	},
	(table) => [index('eft_statement_line_state_idx').on(table.state, table.postedOn)]
);

export const voucherRedemptions = listingBillingSchema.table(
	'voucher_redemption',
	{
		id: uuid('id').primaryKey(),
		invoiceId: uuid('invoice_id')
			.notNull()
			.references(() => invoices.id, { onDelete: 'cascade' }),
		issuer: text('issuer').notNull(),
		merchantRef: text('merchant_ref').notNull().unique(),
		pinLast4: text('pin_last4').notNull(),
		status: text('status').notNull(),
		issuerTxnRef: text('issuer_txn_ref'),
		redeemedCents: integer('redeemed_cents'),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
		resolvedAt: timestamp('resolved_at', { withTimezone: true, mode: 'date' })
	},
	(table) => [
		uniqueIndex('voucher_redemption_one_unknown_idx')
			.on(table.invoiceId)
			.where(sql`${table.status} = 'unknown'`)
	]
);

export const lapsePauses = listingBillingSchema.table('lapse_pause', {
	id: uuid('id').primaryKey(),
	startedAt: timestamp('started_at', { withTimezone: true, mode: 'date' }).notNull(),
	endedAt: timestamp('ended_at', { withTimezone: true, mode: 'date' })
});

export const topUpReminders = listingBillingSchema.table(
	'top_up_reminder',
	{
		providerProfileId: uuid('provider_profile_id')
			.notNull()
			.references(() => listings.providerProfileId, { onDelete: 'cascade' }),
		lineItem: text('line_item').notNull(),
		dueAt: timestamp('due_at', { withTimezone: true, mode: 'date' }).notNull(),
		dispatchedAt: timestamp('dispatched_at', { withTimezone: true, mode: 'date' })
			.notNull()
			.defaultNow()
	},
	(table) => [primaryKey({ columns: [table.providerProfileId, table.lineItem, table.dueAt] })]
);

export const featuringAddons = listingBillingSchema.table(
	'featuring_addon',
	{
		id: uuid('id').primaryKey(),
		providerProfileId: uuid('provider_profile_id')
			.notNull()
			.references(() => listings.providerProfileId, { onDelete: 'cascade' }),
		state: text('state').notNull(),
		currentPeriodEndsAt: timestamp('current_period_ends_at', { withTimezone: true, mode: 'date' }),
		cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow()
	},
	(table) => [index('featuring_renewal_due_idx').on(table.currentPeriodEndsAt)]
);

export const dunningDispatches = listingBillingSchema.table(
	'dunning_dispatches',
	{
		providerProfileId: uuid('provider_profile_id')
			.notNull()
			.references(() => listings.providerProfileId, { onDelete: 'cascade' }),
		graceEndsAt: timestamp('grace_ends_at', { withTimezone: true, mode: 'date' }).notNull(),
		dayInGrace: integer('day_in_grace').notNull(),
		dispatchedAt: timestamp('dispatched_at', { withTimezone: true, mode: 'date' })
			.notNull()
			.defaultNow()
	},
	(table) => [
		primaryKey({ columns: [table.providerProfileId, table.graceEndsAt, table.dayInGrace] })
	]
);

export const cardAuthorizationRefunds = listingBillingSchema.table(
	'card_authorization_refund',
	{
		id: uuid('id').primaryKey(),
		providerProfileId: uuid('provider_profile_id').references(() => listings.providerProfileId, {
			onDelete: 'set null'
		}),
		transactionReference: text('transaction_reference').notNull().unique(),
		refundReference: text('refund_reference').notNull().unique(),
		amountCents: integer('amount_cents').notNull(),
		status: text('status').notNull().default('pending'),
		attempts: integer('attempts').notNull().default(0),
		lastError: text('last_error'),
		nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true, mode: 'date' })
			.notNull()
			.defaultNow(),
		createdAt: timestamp('created_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow(),
		updatedAt: timestamp('updated_at', { withTimezone: true, mode: 'date' }).notNull().defaultNow()
	},
	(table) => [index('card_authorization_refund_due_idx').on(table.nextAttemptAt)]
);
