<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Card from '$lib/components/Card.svelte';
	import Button from '$lib/components/Button.svelte';
	import AvailabilityToggle from '$lib/components/provider/AvailabilityToggle.svelte';
	import ActiveThisWeekTransparency from '$lib/components/provider/ActiveThisWeekTransparency.svelte';
	import ListingBillingStatus from '$lib/components/provider/ListingBillingStatus.svelte';
	import TrialEndingBanner from '$lib/components/provider/TrialEndingBanner.svelte';
	import VerificationStatusBanner from '$lib/components/provider/VerificationStatusBanner.svelte';
	import ThreadListItem from '$lib/components/ThreadListItem.svelte';
	import ProviderAnalyticsSection from '$lib/components/provider/ProviderAnalyticsSection.svelte';
	import type { ProviderDashboardView } from '$lib/server/modules/provider-analytics';
	import type { VerificationOwnerStatus } from '$lib/server/modules/trust-and-safety/domain/verification-status';

	let {
		data,
		form
	}: {
		data: {
			profile: { displayName: string; profileId: string } | null;
			publishState: string | null;
			unpublishConfirm: boolean;
			inbox: Array<{
				threadId: string;
				counterpartName: string;
				lastMessagePreview: string;
				lastMessageFromViewer: boolean;
				lastActivityAt: string;
				unreadCount: number;
			}>;
			inboxHasMore: boolean;
			rangeDays: 7 | 30 | 90;
			availability: {
				state: 'not_available' | 'available' | 'expiry_warned';
				setAt: string | null;
				expiresAt: string | null;
				expiresInSeconds: number | null;
			};
			activeThisWeek: {
				qualifies: boolean;
				badgeActive: boolean;
				sinceIso: string;
				signals: {
					signedIn: boolean;
					availabilitySet: boolean;
					availabilitySetCount: number;
					profileEdited: boolean;
					messageSent: boolean;
				};
			} | null;
			renewalPrompt: { expiresAt: string } | null;
			untaggedServiceTagIds: string[];
			verification: {
				status: VerificationOwnerStatus;
				rejectionReason: string | null;
			} | null;
			billing: {
				headline: string;
				stateChipLabel: string;
				trialEndsAt: string | null;
				graceEndsAt: string | null;
				endDateLabel: string | null;
				endDatePrefix: string | null;
				whatHappensNext: string;
			} | null;
			billingState: string | null;
			trialEndingNotification: {
				id: string;
				title: string;
				body: string;
			} | null;
		};
		form?: { message?: string; issues?: Array<{ path: string; message: string }> };
	} = $props();

	let analytics = $state<ProviderDashboardView | null>(null);
	let analyticsStatus = $state<'loading' | 'ready' | 'error'>('loading');
	$effect(() => {
		if (!data.profile) return;
		const controller = new AbortController();
		analytics = null;
		analyticsStatus = 'loading';
		void fetch(`/api/analytics/dashboard?range=${data.rangeDays}`, { signal: controller.signal })
			.then(async (response) => {
				if (!response.ok) throw new Error('Could not load analytics');
				return (await response.json()) as { data: ProviderDashboardView };
			})
			.then((payload) => {
				if (controller.signal.aborted) return;
				analytics = payload.data;
				analyticsStatus = 'ready';
			})
			.catch(() => {
				if (!controller.signal.aborted) analyticsStatus = 'error';
			});
		return () => controller.abort();
	});

	const paymentRequired = $derived(
		data.billingState === 'grace' || data.billingState === 'unpublished'
	);
	let showAllInbox = $state(false);
	// Unread conversations lead the preview so the next reply is always on top (H-10).
	const sortedInbox = $derived(
		[...data.inbox].sort((a, b) => Number(b.unreadCount > 0) - Number(a.unreadCount > 0))
	);
	const visibleInbox = $derived(
		showAllInbox || sortedInbox.length <= 3 ? sortedInbox : sortedInbox.slice(0, 3)
	);
	const verificationSummary = $derived.by(() => {
		switch (data.verification?.status) {
			case 'approved':
				return 'Verified — the badge shows on your card.';
			case 'pending':
				return 'In review — usually 2–3 business days.';
			case 'rejected':
				return 'Not approved — you can resubmit.';
			default:
				return 'Not started. A government-ID photo and a selfie earn the Identity verified badge.';
		}
	});
</script>

<svelte:head>
	<title>Provider dashboard — Peach Finder</title>
</svelte:head>

<main class="page">
	<h1 class="headline">Your dashboard</h1>

	{#if data.profile}
		{#if data.trialEndingNotification}
			<TrialEndingBanner notification={data.trialEndingNotification} />
		{/if}
		{#if paymentRequired && data.billing}
			<ListingBillingStatus billing={data.billing} />
			<p class="billing-link-row">
				<Button variant="primary" href="/provider/billing">Manage billing</Button>
			</p>
		{/if}

		<div class="dashboard-grid">
			<div class="main-column">
				{#if data.publishState === 'published'}
					<section class="section" aria-labelledby="availability-heading">
						<h2 id="availability-heading" class="visually-hidden">Your availability</h2>
						<AvailabilityToggle
							availability={data.availability}
							renewalDue={Boolean(data.renewalPrompt)}
							variant="hero"
						/>
					</section>
				{/if}

				<section class="section" aria-labelledby="inbox-heading">
					<h2 id="inbox-heading" class="title">Messages from seekers</h2>
					<p class="body muted">
						{data.inbox.length}{data.inboxHasMore ? '+' : ''} conversations · {page.data
							.unreadCounts?.providerInbox ?? 0} unread messages
					</p>
					<a class="text-link" href="/messages">Open inbox →</a>
					{#if data.inbox.length === 0}
						<Card>
							<p class="body muted">
								No seeker messages yet. Going available puts you first in search.
							</p>
						</Card>
					{:else}
						<ul class="inbox-list">
							{#each visibleInbox as thread (thread.threadId)}
								<ThreadListItem
									threadId={thread.threadId}
									counterpartName={thread.counterpartName}
									lastMessagePreview={thread.lastMessagePreview}
									lastMessageFromViewer={thread.lastMessageFromViewer}
									lastActivityAt={thread.lastActivityAt}
									unreadCount={thread.unreadCount}
								/>
							{/each}
						</ul>
						{#if !showAllInbox && data.inbox.length > 3}
							<Button variant="secondary" type="button" onclick={() => (showAllInbox = true)}>
								{data.inboxHasMore
									? `View ${data.inbox.length} recent conversations`
									: `View all ${data.inbox.length} conversations`}
							</Button>
						{/if}
					{/if}
				</section>

				{#if data.activeThisWeek}
					<section
						class="section active-week"
						aria-labelledby="active-week-heading"
						data-testid="dashboard-active-this-week"
					>
						<h2 id="active-week-heading" class="title">Active this week</h2>
						<p class="body muted">
							Seekers see an “Active this week” badge on your card when you've been active in the
							last 7 days.
						</p>
						<ActiveThisWeekTransparency activeThisWeek={data.activeThisWeek} />
					</section>
				{/if}
			</div>

			<aside class="status-column" aria-label="Listing status">
				<section class="tile" aria-labelledby="setup-heading">
					<h2 id="setup-heading" class="tile-title">
						{#if data.publishState === 'published'}
							Your live profile
						{:else if data.publishState === 'unpublished'}
							Your profile is hidden
						{:else}
							Profile setup
						{/if}
					</h2>
					{#if data.publishState === 'published'}
						<p class="body muted">Changes you save go live immediately — no review step.</p>
						<div class="tile-actions">
							<Button variant="secondary" href="/provider/profile/edit">Edit profile</Button>
							<a class="text-link" href="/provider/profile/preview">Preview as seeker</a>
						</div>
						{#if data.unpublishConfirm}
							<form method="POST" action="?/unpublish" use:enhance class="unpublish-form">
								<p class="body muted" role="status">
									Hiding your profile removes it from search immediately. Your photos, services and
									reviews stay saved — republish any time with no re-approval.
								</p>
								<div class="tile-actions">
									<Button variant="danger" type="submit">Yes, hide my profile</Button>
									<a class="text-link" href="/provider/dashboard">Cancel</a>
								</div>
							</form>
						{:else}
							<a
								class="text-link quiet-link danger-link"
								href="/provider/dashboard?unpublishConfirm=1"
							>
								Hide profile
							</a>
						{/if}
					{:else if data.publishState === 'unpublished'}
						<p class="body muted">
							{#if data.billingState === 'unpublished'}
								Hidden after the billing grace period ended — a billing state, not moderation. Pay
								to republish instantly with no review step.
							{:else}
								Hidden from seekers. Everything you built is still here — republish when you are
								ready, with no review step.
							{/if}
						</p>
						{#if data.billingState === 'unpublished'}
							<div class="tile-actions">
								<Button variant="primary" href="/provider/billing">Pay to republish</Button>
								<a class="text-link" href="/provider/profile/edit">Edit profile</a>
							</div>
						{:else}
							{#if form?.issues?.length}
								<p class="error label" role="alert">{form.issues[0]?.message}</p>
							{/if}
							{#if form?.message}
								<p class="error label" role="alert">{form.message}</p>
							{/if}
							<div class="tile-actions">
								<form method="POST" action="?/republish" use:enhance>
									<Button variant="primary" type="submit">Republish profile</Button>
								</form>
								<a class="text-link" href="/provider/profile/edit">Edit profile</a>
								<a class="text-link" href="/provider/profile/preview">Preview as seeker</a>
							</div>
						{/if}
					{:else}
						<p class="body muted">Finish your profile so seekers can find and contact you.</p>
						<div class="tile-actions">
							<Button variant="primary" href="/provider/onboarding">Continue setup</Button>
						</div>
					{/if}
				</section>

				{#if !paymentRequired && data.billing}
					<section class="tile" aria-label="Listing and billing">
						<ListingBillingStatus billing={data.billing} />
						<a class="text-link tile-link" href="/provider/billing">Manage billing →</a>
					</section>
				{/if}

				{#if data.verification}
					<section
						class="tile"
						aria-labelledby="verify-heading"
						data-testid="dashboard-verification"
					>
						<h2 id="verify-heading" class="tile-title">Identity verification</h2>
						{#if data.verification.status === 'never_submitted'}
							<p class="body muted">{verificationSummary}</p>
						{:else}
							<VerificationStatusBanner
								status={data.verification.status}
								rejectionReason={data.verification.rejectionReason}
							/>
						{/if}
						{#if data.verification.status === 'never_submitted' || data.verification.status === 'rejected'}
							<div data-testid="get-verified-cta">
								<a class="text-link tile-link" href="/provider/verify">
									{data.verification.status === 'rejected' ? 'Resubmit →' : 'Get verified →'}
								</a>
							</div>
						{:else if data.verification.status === 'pending'}
							<a class="text-link tile-link" href="/provider/verify">View status →</a>
						{/if}
					</section>
				{/if}

				<section class="tile" aria-labelledby="reviews-heading">
					<h2 id="reviews-heading" class="tile-title">Reviews</h2>
					<p class="body muted">Reply publicly, once, to any review on your profile.</p>
					<a class="text-link tile-link" href="/provider/reviews">Manage reviews →</a>
				</section>
			</aside>
		</div>

		{#if analyticsStatus === 'loading'}
			<p class="body muted" role="status">Loading your reach…</p>
		{:else if analyticsStatus === 'ready' && analytics}
			<ProviderAnalyticsSection
				{analytics}
				rangeDays={data.rangeDays}
				untaggedServiceTagIds={data.untaggedServiceTagIds}
			/>
		{:else}
			<p class="body muted" role="status">Your reach is temporarily unavailable.</p>
		{/if}
	{/if}
</main>

<style>
	.page {
		max-width: 65rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md) 6rem;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-xl);
		overflow-wrap: anywhere;
	}
	.dashboard-grid,
	.main-column,
	.status-column,
	.section {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		align-content: start;
		min-width: 0;
	}
	.dashboard-grid,
	.main-column {
		gap: var(--space-xl);
	}
	.status-column {
		gap: var(--space-md);
	}
	.section {
		gap: var(--space-md);
	}
	.muted {
		margin: 0;
		color: var(--color-stone);
	}
	.billing-link-row {
		margin: calc(-1 * var(--space-sm)) 0 0;
	}
	.inbox-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--space-md);
	}
	.active-week {
		padding: var(--space-lg);
		border-radius: var(--radius-lg);
		border: 1px solid var(--color-divider);
	}
	.tile {
		display: grid;
		gap: var(--space-sm);
		padding: var(--space-lg);
		border-radius: var(--radius-lg);
		background: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
	}
	.tile :global(.billing-status .card) {
		box-shadow: none;
		background: transparent;
	}
	.tile :global(.billing-status .card-body) {
		padding: 0;
	}
	.tile-title {
		margin: 0;
		font-family: var(--font-body-family);
		font-size: 1.0625rem;
		font-weight: 600;
		color: var(--color-ink);
	}
	.tile-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-sm) var(--space-md);
	}
	.tile-link {
		justify-self: start;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.quiet-link {
		justify-self: start;
		color: var(--color-stone);
		font-weight: 500;
	}
	.danger-link {
		color: var(--color-error);
	}
	.unpublish-form {
		display: grid;
		gap: var(--space-sm);
	}
	.error {
		margin: 0;
		color: var(--color-peach-deep);
	}
	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		padding: 0;
		margin: -1px;
		overflow: hidden;
		clip: rect(0, 0, 0, 0);
		white-space: nowrap;
		border: 0;
	}
	@media (min-width: 960px) {
		.dashboard-grid {
			grid-template-columns: minmax(0, 1fr) minmax(16rem, 20rem);
			align-items: start;
		}
	}
</style>
