<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';
	import ListingBillingStatus from '$lib/components/provider/ListingBillingStatus.svelte';
	import TopUpPanel from '$lib/components/provider/TopUpPanel.svelte';
	import { formatBillingDate } from '$lib/format-datetime';
	import { noticeForProgress } from './payment-notice';

	type Rail = 'card' | 'paystack_eft' | 'open_banking' | 'voucher' | 'manual_eft';
	type OpenInvoice = {
		invoiceId: string;
		lineItem: 'listing' | 'featuring';
		amountDueCents: number;
		amountDueLabel: string;
		partlyPaid: boolean;
		eftReference: string | null;
		payByLabel: string | null;
	};

	let {
		data,
		form
	}: {
		form?: { message?: string };
		data: {
			billing: {
				dashboard: {
					headline: string;
					stateChipLabel: string;
					trialEndsAt: string | null;
					graceEndsAt: string | null;
					endDateLabel: string | null;
					endDatePrefix: string | null;
					whatHappensNext: string;
				} | null;
				paymentMethod: {
					onFile: boolean;
					cardLast4: string | null;
					cardBrand: string | null;
				};
				canCancelRenewal: boolean;
				cancelAtPeriodEnd: boolean;
				currentPeriodEndsLabel: string | null;
				featuringPriceCents: number;
				state: string;
				featuring: {
					active: boolean;
					cancelAtPeriodEnd: boolean;
					currentPeriodEndsLabel: string | null;
					canPurchase: boolean;
					canCancelRenewal: boolean;
				};
				payment: {
					renewalMode: 'card' | 'prepaid';
					creditBalanceCents: number;
					creditBalanceLabel: string;
					rails: Array<{ id: Rail; label: string }>;
					voucherIssuers: Array<{ id: string; label: string }>;
					bankDetails: {
						bankName: string;
						accountName: string;
						accountNumber: string;
						branchCode: string;
						accountType: 'current' | 'savings';
					} | null;
					openInvoices: OpenInvoice[];
					canPayListing: boolean;
					canPayFeaturing: boolean;
				};
			} | null;
			price: {
				listing: { amountLabel: string };
				featuring: { amountLabel: string };
			} | null;
			history: Array<{
				id: string;
				lineItemLabel: string;
				amountLabel: string;
				statusLabel: string;
				railLabel: string | null;
				status: string;
				issuedAt: string;
				paidAt: string | null;
				pspInvoiceRef: string | null;
			}>;
			notice: string | null;
			nextCursor: string | null;
			olderActivity: boolean;
		};
	} = $props();

	const NOTICES: Record<string, string> = {
		republish: 'Payment received — your profile is republished instantly.',
		paid: 'Payment received — your listing billing is up to date.',
		credited: 'Payment received and added to your account credit. It pays your next bill.',
		partial: 'We received part of your payment. Pay the rest to complete this month.',
		pending: 'We are confirming your payment with the bank. This page updates once it is through.',
		cancel_renewal:
			'Renewal cancelled. Your listing stays live until the end of your current paid period.',
		featuring_active: 'Featuring is active — your placement boost follows the fairness rules.',
		featuring_renewal_cancelled:
			'Featuring renewal cancelled. Your boost stays active until the end of your current featuring period.',
		card_removed: 'Card removed. Top up each month with any way to pay.'
	};

	const ERROR_NOTICES: Record<string, string> = {
		declined:
			'That payment did not go through. Nothing was charged — try again or choose another way to pay.'
	};

	const cardRails = $derived(data.billing?.payment.rails ?? []);
	const nonCardRails = $derived(cardRails.filter((rail) => rail.id !== 'card'));
	const listingInvoice = $derived(openInvoiceFor('listing'));
	const featuringInvoice = $derived(openInvoiceFor('featuring'));
	const listingOverdue = $derived(
		data.billing?.state === 'grace' || data.billing?.state === 'unpublished'
	);
	const showListingTopUp = $derived(
		Boolean(
			data.billing?.payment.canPayListing &&
			(listingOverdue || data.billing?.payment.renewalMode === 'prepaid')
		)
	);
	const showFeaturingTopUp = $derived(
		Boolean(
			data.billing?.payment.canPayFeaturing &&
			data.billing?.payment.renewalMode === 'prepaid' &&
			!data.billing?.featuring.cancelAtPeriodEnd
		)
	);

	function openInvoiceFor(lineItem: 'listing' | 'featuring'): OpenInvoice | null {
		return (
			data.billing?.payment.openInvoices.find((invoice) => invoice.lineItem === lineItem) ?? null
		);
	}

	function eftFor(invoice: OpenInvoice | null) {
		if (!invoice?.eftReference || !invoice.payByLabel) return null;
		return {
			reference: invoice.eftReference,
			amountDueCents: invoice.amountDueCents,
			payByLabel: invoice.payByLabel
		};
	}

	let paymentBusy = $state(false);
	let actionError = $state<string | null>(null);

	async function addPaymentMethod() {
		actionError = null;
		paymentBusy = true;
		try {
			const res = await fetch('/api/billing/payment-method', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					returnUrl: `${window.location.origin}/provider/billing?payment=complete`
				})
			});
			const body = await res.json();
			if (!res.ok) {
				actionError = body?.error?.message ?? 'Could not start secure card capture.';
				return;
			}
			const url = body?.data?.authorizationUrl as string | undefined;
			if (!url) {
				actionError = 'Could not start secure card capture.';
				return;
			}
			window.location.href = url;
		} catch {
			actionError = 'Could not start secure card capture. Check your connection and try again.';
		} finally {
			paymentBusy = false;
		}
	}

	async function settled(
		progress: { outcome: 'paid' | 'partial' | 'credited' | 'declined' | 'pending' },
		lineItem: 'listing' | 'featuring'
	) {
		const notice = noticeForProgress(progress, {
			wasUnpublished: data.billing?.state === 'unpublished'
		});
		const code = lineItem === 'featuring' && notice === 'paid' ? 'featuring_active' : notice;
		await goto(`/provider/billing?notice=${code}`, { refreshAll: true, replace: true });
	}
</script>

<svelte:head>
	<title>Listing billing — Peach Finder</title>
</svelte:head>

<main class="page" data-testid="provider-billing-page">
	<h1 class="headline">Listing billing</h1>
	<p class="body intro">
		Pay by card, EFT, Capitec Pay or voucher, see prices before you buy, cancel renewal, and
		download itemized receipts — all self-serve.
	</p>

	{#if !data.billing}
		<Card>
			<p class="body">Publish your profile first to manage listing billing.</p>
			<Button variant="primary" href="/provider/onboarding">Continue setup</Button>
		</Card>
	{:else}
		{#if data.notice && NOTICES[data.notice]}
			<p class="notice body" role="status" data-testid="billing-action-message">
				{NOTICES[data.notice]}
			</p>
		{/if}
		{#if form?.message}
			<p class="error label" role="alert" data-testid="billing-action-error">{form.message}</p>
		{:else if actionError}
			<p class="error label" role="alert" data-testid="billing-action-error">{actionError}</p>
		{:else if data.notice && ERROR_NOTICES[data.notice]}
			<p class="error label" role="alert" data-testid="billing-action-error">
				{ERROR_NOTICES[data.notice]}
			</p>
		{/if}

		{#if data.billing.payment.creditBalanceCents > 0}
			<p class="body credit" data-testid="billing-credit-balance">
				<span class="payment-on-file__label">
					Account credit {data.billing.payment.creditBalanceLabel}
				</span>
				It pays your next listing or featuring bill automatically.
			</p>
		{/if}

		{#if data.billing.dashboard}
			<ListingBillingStatus billing={data.billing.dashboard} />
		{/if}

		{#if showListingTopUp}
			<section class="section" aria-labelledby="pay-listing-heading">
				<h2 id="pay-listing-heading" class="title">
					{listingOverdue ? 'Pay for listing' : 'Pay for next month'}
				</h2>
				<Card>
					<p class="body helper">
						{#if data.billing.state === 'unpublished'}
							Pay now to republish instantly — no review step. This is billing, not moderation.
						{:else if data.billing.state === 'grace'}
							Pay now to stay visible in search after your grace period.
						{:else}
							Paying early adds a month to the end of your current period — you never lose days.
						{/if}
						{#if listingInvoice?.partlyPaid}
							{listingInvoice.amountDueLabel} is still due on this month.
						{/if}
					</p>
					<TopUpPanel
						lineItem="listing"
						rails={data.billing.payment.rails}
						voucherIssuers={data.billing.payment.voucherIssuers}
						bankDetails={data.billing.payment.bankDetails}
						openEftReference={eftFor(listingInvoice)}
						priceLabel={listingInvoice?.amountDueLabel ?? data.price?.listing.amountLabel ?? ''}
						submitLabel={`Pay ${listingInvoice?.amountDueLabel ?? data.price?.listing.amountLabel ?? ''}`}
						testId="billing-pay-listing"
						onSettled={(progress) => settled(progress, 'listing')}
					/>
				</Card>
			</section>
		{/if}

		<section class="section" aria-labelledby="payment-method-heading">
			<h2 id="payment-method-heading" class="title" tabindex="-1">Payment method</h2>
			<Card>
				<p class="body helper">
					Card details are entered on our secure payment partner page — they never pass through
					Peach Finder.
				</p>
				{#if data.billing.paymentMethod.onFile}
					<p class="body payment-on-file" data-testid="billing-payment-on-file">
						<span class="payment-on-file__label">Card on file</span>
						{data.billing.paymentMethod.cardBrand} ending in {data.billing.paymentMethod.cardLast4}
					</p>
					<div class="action-row">
						<Button
							variant="secondary"
							disabled={paymentBusy}
							onclick={addPaymentMethod}
							ariaLabel="Update payment method on secure partner page"
						>
							{paymentBusy ? 'Opening secure page…' : 'Update payment method'}
						</Button>
						<form
							method="POST"
							action="?/removePaymentMethod"
							use:enhance
							class="inline-form"
							data-testid="billing-remove-card"
						>
							<Button variant="ghost" type="submit">Remove card</Button>
						</form>
					</div>
					<p class="body helper">
						Without a saved card nothing renews automatically — you top up each month instead.
					</p>
				{:else}
					<p class="body helper">
						No card saved, so nothing renews automatically. Save a card for automatic renewals, or
						top up each month with any way to pay.
					</p>
					<div class="action-row" data-testid="billing-add-payment-method">
						<Button
							variant="primary"
							disabled={paymentBusy}
							onclick={addPaymentMethod}
							ariaLabel="Add payment method on secure partner page"
						>
							{paymentBusy ? 'Opening secure page…' : 'Add payment method'}
						</Button>
					</div>
				{/if}
			</Card>
		</section>

		<section class="section" aria-labelledby="featuring-heading">
			<h2 id="featuring-heading" class="title">Featuring add-on</h2>
			<Card>
				<p class="body helper">
					Boost placement within the fairness rules — availability still outranks everything.
					Requires an active listing.
				</p>
				{#if data.billing.featuring.active}
					<p class="body payment-on-file" data-testid="billing-featuring-active">
						<span class="payment-on-file__label">✓ Featuring active</span>
						{#if data.billing.featuring.currentPeriodEndsLabel}
							Active until {data.billing.featuring.currentPeriodEndsLabel}.
						{/if}
						{#if data.billing.payment.renewalMode === 'prepaid'}<span>
								Top up before then to keep featuring — nothing renews automatically without a saved
								card.
							</span>{:else if data.billing.featuring.canCancelRenewal}<span>
								Renews at {data.price?.featuring.amountLabel ?? 'the listed price'}/month unless
								cancelled.
							</span>{/if}
					</p>
				{/if}
				<div class="action-row" data-testid="billing-featuring-actions">
					{#if data.billing.featuring.canPurchase && data.billing.paymentMethod.onFile && cardRails.some((rail) => rail.id === 'card')}
						<form method="POST" action="?/purchaseFeaturing" use:enhance class="inline-form">
							<Button variant="primary" type="submit">
								Add featuring {data.price?.featuring.amountLabel ?? ''}/month
							</Button>
						</form>
					{:else if data.billing.featuring.canPurchase}
						<TopUpPanel
							lineItem="featuring"
							rails={nonCardRails}
							voucherIssuers={data.billing.payment.voucherIssuers}
							bankDetails={data.billing.payment.bankDetails}
							openEftReference={eftFor(featuringInvoice)}
							priceLabel={data.price?.featuring.amountLabel ?? ''}
							submitLabel={`Add featuring ${data.price?.featuring.amountLabel ?? ''}`}
							testId="billing-buy-featuring"
							onSettled={(progress) => settled(progress, 'featuring')}
						/>
					{:else if !data.billing.featuring.active}
						<p class="body helper renewal-helper">
							{#if data.billing.state === 'grace' || data.billing.state === 'unpublished'}
								Restore your listing before adding featuring.
							{:else if data.billing.payment.rails.length === 0}
								No way to pay is available right now. Try again later.
							{:else}
								Featuring is not available for your current billing state.
							{/if}
						</p>
					{/if}
				</div>
				{#if showFeaturingTopUp}
					<div class="featuring-top-up">
						<TopUpPanel
							lineItem="featuring"
							rails={data.billing.payment.rails}
							voucherIssuers={data.billing.payment.voucherIssuers}
							bankDetails={data.billing.payment.bankDetails}
							openEftReference={eftFor(featuringInvoice)}
							priceLabel={featuringInvoice?.amountDueLabel ??
								data.price?.featuring.amountLabel ??
								''}
							submitLabel={`Pay next featuring month ${featuringInvoice?.amountDueLabel ?? data.price?.featuring.amountLabel ?? ''}`}
							testId="billing-top-up-featuring"
							onSettled={(progress) => settled(progress, 'featuring')}
						/>
					</div>
				{/if}
				{#if data.billing.featuring.canCancelRenewal}
					<div class="action-row" data-testid="billing-cancel-featuring-renewal">
						<form method="POST" action="?/cancelFeaturingRenewal" use:enhance class="inline-form">
							<Button variant="secondary" type="submit">Cancel featuring</Button>
						</form>
						<p class="body helper">
							Stays active until {data.billing.featuring.currentPeriodEndsLabel ??
								'the end of this period'}.
						</p>
					</div>
				{:else if data.billing.featuring.active && data.billing.featuring.cancelAtPeriodEnd}
					<p class="body" data-testid="billing-featuring-renewal-cancelled">
						Featuring renewal is already cancelled. Your boost stays active until
						{data.billing.featuring.currentPeriodEndsLabel ?? 'period end'}.
					</p>
				{/if}
			</Card>
		</section>

		<section class="section" aria-labelledby="pricing-heading">
			<h2 id="pricing-heading" class="title">Prices before you buy</h2>
			<Card>
				<dl class="price-list" data-testid="billing-price-list">
					<div>
						<dt class="label">Listing subscription</dt>
						<dd class="price-value">{data.price?.listing.amountLabel ?? '—'}/month</dd>
					</div>
					<div>
						<dt class="label">Featuring add-on</dt>
						<dd class="price-value">{data.price?.featuring.amountLabel ?? '—'}/month</dd>
					</div>
				</dl>
				<p class="body helper">
					Prices apply to new billing periods. Featuring requires an active listing.
				</p>
			</Card>
		</section>

		{#if data.billing.canCancelRenewal}
			<section class="section" aria-labelledby="cancel-renewal-heading">
				<h2 id="cancel-renewal-heading" class="title">Cancel renewal</h2>
				<Card>
					<p class="body">
						Cancel renewal to stop the next charge. Your listing stays live and discoverable until
						{data.billing.currentPeriodEndsLabel ?? 'the end of your paid period'}, then follows the
						normal grace and unpublish lifecycle.
					</p>
					<div class="action-row" data-testid="billing-cancel-renewal">
						<form method="POST" action="?/cancelListingRenewal" use:enhance class="inline-form">
							<Button variant="secondary" type="submit">Cancel renewal at period end</Button>
						</form>
					</div>
				</Card>
			</section>
		{:else if data.billing.cancelAtPeriodEnd}
			<section class="section" aria-labelledby="cancel-renewal-heading">
				<h2 id="cancel-renewal-heading" class="title">Cancel renewal</h2>
				<Card>
					<p class="body" data-testid="billing-renewal-cancelled">
						Renewal is already cancelled. Your listing stays live until
						{data.billing.currentPeriodEndsLabel ?? 'period end'}.
					</p>
				</Card>
			</section>
		{/if}

		<section class="section" aria-labelledby="history-heading">
			<h2 id="history-heading" class="title">Billing history</h2>
			{#if data.history.length === 0}
				<Card>
					<p class="body" data-testid="billing-history-empty">
						{data.olderActivity ? 'No older billing activity.' : 'No billing activity yet.'}
					</p>
				</Card>
			{:else}
				<ul class="history-list" data-testid="billing-history-list">
					{#each data.history as invoice (invoice.id)}
						<li>
							<Card>
								<div class="history-row">
									<div>
										<p class="history-line label">{invoice.lineItemLabel}</p>
										<p class="body history-meta">
											{formatBillingDate(invoice.issuedAt)}
											{#if invoice.railLabel}
												· {invoice.railLabel}
											{/if}
											{#if invoice.pspInvoiceRef}
												· Ref {invoice.pspInvoiceRef}
											{/if}
										</p>
									</div>
									<div class="history-amount">
										<p class="price-value">{invoice.amountLabel}</p>
										<p class="label history-status">{invoice.statusLabel}</p>
										{#if invoice.status === 'paid'}
											<a href={`/api/billing/receipts/${invoice.id}`} download>Download receipt</a>
										{/if}
									</div>
								</div>
							</Card>
						</li>
					{/each}
				</ul>
			{/if}
			{#if data.olderActivity || data.nextCursor}
				<nav class="history-pagination" aria-label="Billing history pages">
					{#if data.olderActivity}
						<Button href="/provider/billing#history-heading" variant="ghost">
							Recent activity
						</Button>
					{/if}
					{#if data.nextCursor}
						<Button
							href={`/provider/billing?${new URLSearchParams({ cursor: data.nextCursor })}#history-heading`}
							variant="secondary"
						>
							Older activity
						</Button>
					{/if}
				</nav>
			{/if}
		</section>
	{/if}
</main>

<style>
	.page {
		max-width: 45rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-xl);
	}

	.intro,
	.helper {
		margin: 0;
		color: var(--color-stone);
		max-width: 60ch;
	}

	.section {
		display: grid;
		gap: var(--space-md);
	}

	.action-row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		margin-top: var(--space-md);
	}

	.inline-form {
		display: contents;
	}
	.renewal-helper {
		flex-basis: 100%;
	}

	.notice {
		margin: 0;
		padding: var(--space-md);
		border-radius: var(--radius-lg);
		background: color-mix(in srgb, var(--color-pine) 10%, var(--color-paper));
		color: var(--color-ink);
	}

	.error {
		margin: 0;
		color: var(--color-error);
	}

	.payment-on-file {
		margin: 0;
		display: grid;
		gap: var(--space-xs);
	}

	.credit {
		margin: 0;
		display: grid;
		gap: var(--space-xs);
		padding: var(--space-md);
		border-radius: var(--radius-lg);
		background: var(--color-availability-surface);
	}

	.featuring-top-up {
		margin-top: var(--space-lg);
	}

	.payment-on-file__label {
		font-weight: 700;
		color: var(--color-pine);
	}

	.price-list {
		margin: 0;
		display: grid;
		gap: var(--space-md);
	}

	.price-list dt {
		margin: 0;
		color: var(--color-stone);
	}

	.price-list dd {
		margin: var(--space-xs) 0 0;
	}

	.price-value {
		margin: 0;
		font-size: var(--font-title-size);
		font-weight: 600;
		color: var(--color-ink);
	}
	section:has(> [id='payment-method-heading']) {
		scroll-margin-top: calc(var(--sticky-offset) + var(--space-md));
	}

	.history-pagination {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
	.history-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-md);
	}

	.history-row {
		flex-wrap: wrap;
		overflow-wrap: anywhere;
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--space-md);
		align-items: flex-start;
	}

	.history-line {
		margin: 0 0 var(--space-xs);
		color: var(--color-ink);
		font-weight: 700;
	}

	.history-meta {
		margin: 0;
		color: var(--color-stone);
	}

	.history-amount {
		text-align: right;
	}

	.history-status {
		margin: var(--space-xs) 0 0;
		color: var(--color-pine);
	}
</style>
