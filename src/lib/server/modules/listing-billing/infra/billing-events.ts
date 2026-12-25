import { asInstant } from '../../../shared/clock';
import type { DomainEvent } from '../../../shared/events';
import type { DomainEventName } from '../../../shared/event-catalog';
import { newId, type InvoiceId, type ProviderProfileId } from '../../../shared/ids';
import { money, type Money } from '../../../shared/money';
import type { CreditReason } from '../domain/credit';
import type { FeaturingLapseReason } from '../domain/featuring-state';
import type { InvoiceLineItem } from '../domain/invoice';
import type { SettlementRail } from '../domain/payment-rails';
import type { GraceReason } from '../domain/renewal-plan';

/** Billing events (event-catalog.md §2). `subscriptionId` is the provider profile id (one listing each). */
function billingEvent<Name extends DomainEventName, Payload>(
	eventName: Name,
	payload: Payload,
	correlationId: string,
	now: Date
): DomainEvent<Name, Payload> {
	return {
		eventId: newId<'OutboxEventId'>(),
		eventName,
		version: 1,
		occurredAt: asInstant(now.toISOString()),
		correlationId,
		payload
	};
}

export type PaymentSucceededPayload = {
	subscriptionId: string;
	invoiceId: string;
	amount: Money;
	rail: SettlementRail;
	lineItem: InvoiceLineItem;
};

export function paymentSucceededEvent(
	input: {
		providerProfileId: ProviderProfileId;
		invoiceId: InvoiceId;
		amountCents: number;
		rail: SettlementRail;
		lineItem: InvoiceLineItem;
	},
	correlationId: string,
	now: Date
): DomainEvent<'PaymentSucceeded', PaymentSucceededPayload> {
	return billingEvent(
		'PaymentSucceeded',
		{
			subscriptionId: input.providerProfileId,
			invoiceId: input.invoiceId,
			amount: money(input.amountCents),
			rail: input.rail,
			lineItem: input.lineItem
		},
		correlationId,
		now
	);
}

export type PaymentFailedPayload = {
	subscriptionId: string;
	invoiceId: string;
	amount: Money;
	lineItem: InvoiceLineItem;
};

export function paymentFailedEvent(
	input: {
		providerProfileId: ProviderProfileId;
		invoiceId: InvoiceId;
		amountCents: number;
		lineItem: InvoiceLineItem;
	},
	correlationId: string,
	now: Date
): DomainEvent<'PaymentFailed', PaymentFailedPayload> {
	return billingEvent(
		'PaymentFailed',
		{
			subscriptionId: input.providerProfileId,
			invoiceId: input.invoiceId,
			amount: money(input.amountCents),
			lineItem: input.lineItem
		},
		correlationId,
		now
	);
}

export type GraceEnteredPayload = {
	subscriptionId: string;
	graceEndsAt: string;
	reason: GraceReason;
};

export function graceEnteredEvent(
	providerProfileId: ProviderProfileId,
	graceEndsAt: Date,
	reason: GraceReason,
	correlationId: string,
	now: Date
): DomainEvent<'GraceEntered', GraceEnteredPayload> {
	return billingEvent(
		'GraceEntered',
		{ subscriptionId: providerProfileId, graceEndsAt: graceEndsAt.toISOString(), reason },
		correlationId,
		now
	);
}

export function listingLapsedEvent(
	providerProfileId: ProviderProfileId,
	correlationId: string,
	now: Date
): DomainEvent<'ListingLapsed', { subscriptionId: string; providerProfileId: string }> {
	return billingEvent(
		'ListingLapsed',
		{ subscriptionId: providerProfileId, providerProfileId },
		correlationId,
		now
	);
}

export function subscriptionActivatedEvent(
	providerProfileId: ProviderProfileId,
	correlationId: string,
	now: Date
): DomainEvent<'SubscriptionActivated', { subscriptionId: string; providerProfileId: string }> {
	return billingEvent(
		'SubscriptionActivated',
		{ subscriptionId: providerProfileId, providerProfileId },
		correlationId,
		now
	);
}

export function featuringActivatedEvent(
	providerProfileId: ProviderProfileId,
	correlationId: string,
	now: Date
): DomainEvent<'FeaturingActivated', { subscriptionId: string; providerProfileId: string }> {
	return billingEvent(
		'FeaturingActivated',
		{ subscriptionId: providerProfileId, providerProfileId },
		correlationId,
		now
	);
}

export function featuringLapsedEvent(
	providerProfileId: ProviderProfileId,
	reason: FeaturingLapseReason,
	correlationId: string,
	now: Date
): DomainEvent<
	'FeaturingLapsed',
	{ subscriptionId: string; providerProfileId: string; reason: FeaturingLapseReason }
> {
	return billingEvent(
		'FeaturingLapsed',
		{ subscriptionId: providerProfileId, providerProfileId, reason },
		correlationId,
		now
	);
}

export type TopUpDueSoonPayload = {
	subscriptionId: string;
	providerProfileId: string;
	lineItem: InvoiceLineItem;
	dueAt: string;
};

export function topUpDueSoonEvent(
	input: { providerProfileId: ProviderProfileId; lineItem: InvoiceLineItem; dueAt: Date },
	correlationId: string,
	now: Date
): DomainEvent<'TopUpDueSoon', TopUpDueSoonPayload> {
	return billingEvent(
		'TopUpDueSoon',
		{
			subscriptionId: input.providerProfileId,
			providerProfileId: input.providerProfileId,
			lineItem: input.lineItem,
			dueAt: input.dueAt.toISOString()
		},
		correlationId,
		now
	);
}

export type CreditChangedPayload = {
	subscriptionId: string;
	balance: Money;
	change: Money;
	reason: CreditReason;
};

export function creditChangedEvent(
	input: {
		providerProfileId: ProviderProfileId;
		balanceCents: number;
		changeCents: number;
		reason: CreditReason;
	},
	correlationId: string,
	now: Date
): DomainEvent<'CreditChanged', CreditChangedPayload> {
	return billingEvent(
		'CreditChanged',
		{
			subscriptionId: input.providerProfileId,
			balance: money(input.balanceCents),
			change: money(input.changeCents),
			reason: input.reason
		},
		correlationId,
		now
	);
}
