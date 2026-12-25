export type VerificationDecision = 'approved' | 'rejected' | string;

export function threadDeepLinkPath(threadId: string): string {
	return `/messages/${threadId}`;
}

export function billingDeepLinkPath(): string {
	return '/provider/billing';
}

export function verificationDeepLinkPath(decision: VerificationDecision): string {
	return decision === 'rejected' ? '/provider/verify' : '/provider/dashboard';
}

export function reviewDeepLinkPath(): string {
	return '/provider/reviews';
}

export function availabilityRenewalDeepLinkPath(): string {
	return '/provider/dashboard?renewAvailability=1';
}

export function profileDeepLinkPath(): string {
	return '/profile';
}

export function providerDashboardDeepLinkPath(): string {
	return '/provider/dashboard';
}

export function welcomeDeepLinkPath(registrationIntent: string): string {
	return registrationIntent === 'provider' ? '/provider/onboarding' : '/';
}

export function moderationDeepLinkPath(action: string): string {
	if (action === 'suspend' || action === 'reinstate') {
		return profileDeepLinkPath();
	}
	return providerDashboardDeepLinkPath();
}

export function notificationOpenPath(notificationId: string): string {
	return `/api/notifications/in-app/${notificationId}/open`;
}

export function actionLabelForCategory(
	category: string,
	context?: { verificationDecision?: VerificationDecision }
): string {
	switch (category) {
		case 'new_message':
			return 'Open thread';
		case 'billing_payment':
		case 'billing_grace':
		case 'billing_unpublished':
		case 'billing_trial_ending':
		case 'billing_top_up_due':
			return 'Manage billing';
		case 'identity_outcome':
			return context?.verificationDecision === 'rejected'
				? 'Resubmit verification'
				: 'View dashboard';
		case 'review_received':
			return 'Read review';
		case 'availability_expiry_warning':
			return 'Still available';
		case 'report_receipt':
		case 'report_resolution':
			return 'View profile';
		case 'moderation_outcome':
			return 'View account';
		case 'account_welcome':
			return 'Get started';
		default:
			return 'Open';
	}
}

export function newMessageCopy(
	senderName: string,
	messageCount = 1
): { title: string; body: string } {
	if (messageCount <= 1) {
		return {
			title: `New message from ${senderName}`,
			body: 'Open the thread to read and reply.'
		};
	}
	return {
		title: `${messageCount} new messages from ${senderName}`,
		body: 'Open the thread to catch up.'
	};
}

export function verificationOutcomeCopy(decision: VerificationDecision): {
	title: string;
	body: string;
} {
	if (decision === 'approved') {
		return {
			title: 'Identity verified',
			body: 'Your verified badge is live on your profile.'
		};
	}
	return {
		title: 'Verification needs another look',
		body: 'Open the resubmission form to try again with clearer documents.'
	};
}

export function reviewReceivedCopy(rating: number): { title: string; body: string } {
	return {
		title: 'New review on your profile',
		body: `You received a ${rating}-star review. Read it on your reviews page.`
	};
}

export type BillingLineItem = 'listing' | 'featuring';

export type BillingGraceReason =
	'payment_failed' | 'trial_ended' | 'top_up_due' | 'renewal_cancelled' | 'holiday_ended';

export function billingPaymentCopy(input: { succeeded: boolean; lineItem: BillingLineItem }): {
	title: string;
	body: string;
} {
	const what = input.lineItem === 'featuring' ? 'featuring' : 'listing';
	if (input.succeeded) {
		return {
			title: 'Payment received',
			body: `Your ${what} payment went through. View the receipt on billing.`
		};
	}
	return {
		title: 'Payment failed',
		body: `We couldn't charge your card for your ${what}. Update your card or pay another way on billing.`
	};
}

const GRACE_STARTED_COPY: Record<
	BillingGraceReason,
	(graceLabel: string) => { title: string; body: string }
> = {
	payment_failed: (graceLabel) => ({
		title: 'Payment failed — grace period started',
		body: `We couldn't charge your card. Your listing stays visible in search until ${graceLabel}. Update your card or pay another way on billing.`
	}),
	trial_ended: (graceLabel) => ({
		title: 'Free period ended — grace period started',
		body: `Your free listing period has ended. Your listing stays visible in search until ${graceLabel} — pay for a month on billing to keep it.`
	}),
	top_up_due: (graceLabel) => ({
		title: 'Time to top up — grace period started',
		body: `Your paid month has ended. Your listing stays visible in search until ${graceLabel} — top up on billing to keep it.`
	}),
	renewal_cancelled: (graceLabel) => ({
		title: 'Paid month ended — grace period started',
		body: `You cancelled renewal, so your paid month has ended. Your listing stays visible in search until ${graceLabel} if you want to pay for another month.`
	}),
	holiday_ended: (graceLabel) => ({
		title: 'Grace period restarted',
		body: `Billing is running again. You have a full grace period, until ${graceLabel}, to pay — your listing stays visible in search until then.`
	})
};

/** Copy for the start of a grace period, by why it started (billing LLD §11 GraceEntered.reason). */
export function billingGraceStartedCopy(
	graceLabel: string,
	reason: BillingGraceReason
): { title: string; body: string } {
	return GRACE_STARTED_COPY[reason](graceLabel);
}

/** Dunning reminder on a day of the grace period; prepaid listings top up, card listings fix the card. */
export function billingGraceReminderCopy(input: {
	graceLabel: string;
	dayInGrace: number;
	renewalMode: 'card' | 'prepaid';
}): { title: string; body: string } {
	const action = input.renewalMode === 'prepaid' ? 'top up' : 'update your card or pay another way';
	return {
		title: 'Grace period reminder',
		body: `Day ${input.dayInGrace} of your billing grace period — ${action} by ${input.graceLabel} to keep your profile visible in search.`
	};
}

export function billingUnpublishedCopy(): { title: string; body: string } {
	return {
		title: 'Listing unpublished',
		body: 'Your profile was unpublished after the grace period. Pay on billing to republish instantly.'
	};
}

export function billingTrialEndingCopy(endsLabel: string): { title: string; body: string } {
	return {
		title: 'Free trial ending soon',
		body: `Your free listing trial ends on ${endsLabel}. Save a card or top up on billing to stay published.`
	};
}

export function billingTopUpDueCopy(input: { lineItem: BillingLineItem; dueLabel: string }): {
	title: string;
	body: string;
} {
	if (input.lineItem === 'featuring') {
		return {
			title: 'Featuring top-up due soon',
			body: `Your featuring boost is paid until ${input.dueLabel}. Top up another month on billing to keep it.`
		};
	}
	return {
		title: 'Top-up due soon',
		body: `Your listing is paid until ${input.dueLabel}. Top up another month on billing to stay listed.`
	};
}

export function billingCreditAddedCopy(input: { amountLabel: string; balanceLabel: string }): {
	title: string;
	body: string;
} {
	return {
		title: 'Account credit added',
		body: `${input.amountLabel} was added to your account credit (balance ${input.balanceLabel}). It pays your next bill automatically.`
	};
}

export function availabilityExpiryCopy(expiryLabel: string): { title: string; body: string } {
	return {
		title: 'Your availability expires soon',
		body: `Your "Available now" status expires at ${expiryLabel}. Tap Still available to stay visible to seekers.`
	};
}

export function reportReceiptCopy(): { title: string; body: string } {
	return {
		title: 'Report received',
		body: 'Thanks — we received your report and will review it.'
	};
}

export function reportResolutionCopy(acted: boolean): { title: string; body: string } {
	if (acted) {
		return {
			title: 'Report reviewed',
			body: 'We reviewed your report and took action.'
		};
	}
	return {
		title: 'Report closed',
		body: 'We reviewed your report and closed it without further action.'
	};
}

export function moderationOutcomeCopy(
	action: string,
	reason?: string
): { title: string; body: string } {
	const reasonSuffix = reason ? ` Reason: ${reason}` : '';
	switch (action) {
		case 'suspend':
			return {
				title: 'Account suspended',
				body: `Your account has been suspended.${reasonSuffix}`
			};
		case 'unpublish':
			return {
				title: 'Profile unpublished',
				body: `Your profile was unpublished by our team.${reasonSuffix}`
			};
		case 'remove_photo':
			return {
				title: 'Photo removed',
				body: `A photo was removed from your profile.${reasonSuffix}`
			};
		case 'remove_review':
			return {
				title: 'Review removed',
				body: `A review on your profile was removed.${reasonSuffix}`
			};
		case 'reinstate':
			return {
				title: 'Account reinstated',
				body: 'Your account access has been restored.'
			};
		case 'revoke_badge':
			return {
				title: 'Identity badge removed',
				body: `Your identity verified badge was removed.${reasonSuffix}`
			};
		default:
			return {
				title: 'Moderation update',
				body: `A moderation action was taken on your account.${reasonSuffix}`
			};
	}
}
