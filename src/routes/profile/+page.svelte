<script lang="ts">
	import { page } from '$app/state';
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';
	import Input from '$lib/components/Input.svelte';
	import RoleSwitch from '$lib/components/RoleSwitch.svelte';
	import BlockedPeopleList from '$lib/components/BlockedPeopleList.svelte';
	import NotificationPreferences from '$lib/components/NotificationPreferences.svelte';
	import InAppNotificationList from '$lib/components/InAppNotificationList.svelte';
	import { enhance } from '$app/forms';
	import { onMount, tick } from 'svelte';

	let {
		data,
		form
	}: {
		data: {
			account: {
				displayName: string;
				email: string | null;
				emailVerified: boolean;
				hasPassword: boolean;
			} | null;
			providerProfile: {
				identityBadgeNotice: { suppressed: boolean; message: string | null };
			} | null;
			blockedPeople: Array<{ blockedId: string; displayName: string; blockedAt: string }>;
			reviews: Array<{ id: string; providerName: string; rating: number; body: string }>;
			notificationPreferences: {
				categories: Array<{
					id: string;
					label: string;
					description: string;
					essential: boolean;
					channels: Array<{
						id: string;
						label: string;
						enabled: boolean;
						mutable: boolean;
					}>;
				}>;
			} | null;
			unreadInAppNotifications: Array<{
				id: string;
				category: string;
				title: string;
				body: string;
				deepLinkPath: string;
				actionLabel: string;
				openHref: string;
				createdAt: string;
			}>;
			deleteConfirm: boolean;
		};
		form?: {
			message?: string;
			passwordChanged?: boolean;
			displayNameUpdated?: boolean;
			displayName?: string;
			issues?: Array<{ path: string; message: string }>;
		};
	} = $props();

	const savedDisplayName = $derived(form?.displayName ?? data.account?.displayName ?? '');
	// Starts from the saved name and catches up whenever a save changes it.
	let displayNameDraft = $derived(savedDisplayName);
	const displayNameDirty = $derived(
		displayNameDraft.trim() !== '' && displayNameDraft.trim() !== savedDisplayName.trim()
	);
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let showDeleteConfirm = $derived(data.deleteConfirm);
	let deletePassword = $state('');
	let deleteError = $state<string | null>(null);
	let deleteBusy = $state(false);

	onMount(() => {
		if (!data.deleteConfirm) return;
		void tick().then(() => {
			document.getElementById('delete-heading')?.scrollIntoView({ block: 'start' });
			document.getElementById('deletePassword')?.focus();
		});
	});

	async function deleteAccount() {
		deleteError = null;
		deleteBusy = true;
		const passwordInput = document.getElementById('deletePassword') as HTMLInputElement | null;
		const password = passwordInput?.value ?? deletePassword;
		if (!password) {
			deleteError = 'Enter your password to confirm deletion.';
			deleteBusy = false;
			return;
		}
		try {
			const res = await fetch('/api/identity/account', {
				method: 'DELETE',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ password, confirm: true })
			});
			if (res.ok) {
				window.location.href = '/?accountDeleted=1';
				return;
			}
			const body = (await res.json()) as {
				error?: { message?: string };
			};
			deleteError = body.error?.message ?? 'We could not delete your account. Try again.';
		} catch {
			deleteError = 'We could not delete your account. Check your connection and try again.';
		} finally {
			deleteBusy = false;
		}
	}
</script>

<svelte:head>
	<title>Account — Peach Finder</title>
</svelte:head>

<main class="page">
	<h1 class="headline">Account</h1>
	{#if page.url.searchParams.get('access') === 'denied'}
		<p role="alert">Your account does not have access to that page.</p>
		<Button href="/" variant="secondary">Back to search</Button>
	{/if}

	{#if !data.account}
		<Card>
			<p class="body">
				Sign in to manage your account, stay signed in on this device, or sign out.
			</p>
			<div class="actions">
				<Button href="/sign-in?returnTo=/profile" variant="primary">Sign in</Button>
				<Button href="/provider/register" variant="secondary">List your practice</Button>
			</div>
		</Card>
	{:else}
		{#if page.data.capabilities?.isProvider}
			<section class="section" aria-labelledby="role-heading">
				<h2 id="role-heading" class="title">How you use Peach Finder</h2>
				<Card>
					<RoleSwitch activeRole={page.data.activeRole ?? 'seeker'} />
				</Card>
			</section>
		{/if}
		<section class="section" aria-labelledby="account-heading">
			<h2 id="account-heading" class="title">Account details</h2>
			<Card>
				{#if data.providerProfile?.identityBadgeNotice.suppressed && data.providerProfile.identityBadgeNotice.message}
					<p class="notice label" role="status">
						{data.providerProfile.identityBadgeNotice.message}
					</p>
				{/if}
				{#if form?.displayNameUpdated}
					<p class="success label" role="status">Display name updated.</p>
				{/if}
				{#if data.account.email}
					<div class="email-field">
						<span class="field-label label" id="email-label">Email</span>
						<p class="email-value" aria-labelledby="email-label">
							<span class="email-address">{data.account.email}</span>
							{#if data.account.emailVerified}
								<span class="status-pill status-pill--verified">Verified</span>
							{:else}
								<span class="status-pill">Not verified</span>
							{/if}
						</p>
					</div>
				{/if}
				<form class="form" method="POST" action="?/updateDisplayName" use:enhance>
					<Input
						id="displayName"
						name="displayName"
						label="Display name"
						bind:value={displayNameDraft}
					/>
					{#if displayNameDirty}
						<div class="form-actions">
							<Button type="submit" variant="secondary">Save name</Button>
						</div>
					{/if}
				</form>
			</Card>
		</section>

		{#if data.account.hasPassword}
			<section class="section" aria-labelledby="password-heading">
				<h2 id="password-heading" class="title">Password</h2>
				<Card>
					<p class="body hint">
						Changing your password signs out other devices but keeps this one signed in.
					</p>
					{#if form?.passwordChanged}
						<p class="success label" role="status">Password updated.</p>
					{/if}
					{#if form?.message}
						<p class="error label" role="alert">{form.message}</p>
					{/if}
					<form class="form" method="POST" action="?/changePassword" use:enhance>
						<Input
							id="currentPassword"
							name="currentPassword"
							type="password"
							label="Current password"
							bind:value={currentPassword}
							autocomplete="current-password"
						/>
						<Input
							id="newPassword"
							name="newPassword"
							type="password"
							label="New password"
							bind:value={newPassword}
							autocomplete="new-password"
						/>
						<Input
							id="confirmPassword"
							name="confirmPassword"
							type="password"
							label="Confirm new password"
							bind:value={confirmPassword}
							autocomplete="new-password"
						/>
						<div class="form-actions">
							<Button type="submit" variant="secondary">Update password</Button>
						</div>
					</form>
				</Card>
			</section>
		{/if}

		<section class="section" aria-labelledby="blocked-heading">
			<h2 id="blocked-heading" class="title">Blocked people</h2>
			<BlockedPeopleList blocks={data.blockedPeople} />
		</section>

		{#if data.notificationPreferences}
			<NotificationPreferences preferences={data.notificationPreferences} />
		{/if}

		<InAppNotificationList notifications={data.unreadInAppNotifications} />

		{#if data.reviews.length > 0}
			<section class="section" aria-labelledby="written-reviews-heading">
				<h2 id="written-reviews-heading" class="title">Reviews you wrote</h2>
				<ul class="written-reviews">
					{#each data.reviews as review (review.id)}
						<li>
							<Card>
								<p class="label">{review.providerName} · {review.rating} stars</p>
								<p class="body">{review.body}</p>
							</Card>
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		<section class="section" aria-label="Sign out">
			<form class="sign-out" method="POST" action="?/logout" use:enhance>
				<Button type="submit" variant="secondary">Sign out</Button>
			</form>
		</section>

		<section class="section danger-zone" aria-labelledby="delete-heading">
			<h2 id="delete-heading" class="title">Delete account</h2>
			<Card>
				<p class="body hint">
					Deleting your account is permanent. Your profile is removed from discovery immediately.
					Message threads stay visible to the other person as <strong>Deleted account</strong>;
					reviews you wrote stay as <strong>Former user</strong>. Personal data is irreversibly
					removed within 30 days. Billing, tax, and moderation records we must keep by law are
					retained without your name or contact details.
				</p>
				{#if !data.account.hasPassword}
					<p class="body hint">
						Set a password via reset email before deleting an account that only uses sign-in with
						Google or Apple.
					</p>
				{:else if !showDeleteConfirm}
					<Button href="/profile?deleteConfirm=1" variant="secondary">Delete my account</Button>
				{:else}
					<p class="body confirm-prompt" role="status">
						Enter your password to confirm. This signs you out everywhere.
					</p>
					{#if deleteError}
						<p class="error label" role="alert">{deleteError}</p>
					{/if}
					<div class="form">
						<Input
							id="deletePassword"
							name="deletePassword"
							type="password"
							label="Password"
							bind:value={deletePassword}
							autocomplete="current-password"
						/>
						<div class="delete-actions">
							<Button type="button" variant="primary" disabled={deleteBusy} onclick={deleteAccount}>
								{deleteBusy ? 'Deleting…' : 'Yes, delete my account'}
							</Button>
							<Button href="/profile" variant="secondary" disabled={deleteBusy}>Cancel</Button>
						</div>
					</div>
				{/if}
			</Card>
		</section>
	{/if}
</main>

<style>
	.written-reviews {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		gap: var(--space-md);
	}
	.page {
		max-width: 45rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-xl);
	}
	.section {
		display: grid;
		gap: var(--space-md);
	}
	.email-field {
		display: grid;
		gap: var(--space-xs);
		margin: 0 0 var(--space-md);
	}
	.field-label {
		color: var(--color-ink);
	}
	.email-value {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-sm);
		margin: 0;
		min-height: 48px;
		padding: 0 var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-cream);
		color: var(--color-ink);
	}
	.email-address {
		overflow-wrap: anywhere;
	}
	.status-pill {
		padding: 2px 10px;
		border-radius: var(--radius-pill);
		background: var(--color-blush);
		color: var(--color-stone);
		font-family: var(--font-label-family);
		font-size: 0.75rem;
		font-weight: 600;
	}
	.status-pill--verified {
		background: var(--color-pine);
		color: var(--color-paper);
	}
	.form-actions {
		display: flex;
		justify-content: flex-end;
	}
	.sign-out {
		margin: var(--space-md) 0 0;
	}
	.hint {
		margin: 0 0 var(--space-md);
		color: var(--color-stone);
	}
	.form {
		display: grid;
		gap: var(--space-md);
	}
	.success {
		color: var(--color-pine);
		margin: 0 0 var(--space-sm);
	}
	.notice {
		margin: 0 0 var(--space-md);
		color: var(--color-peach-deep);
	}
	.error {
		color: var(--color-peach-deep);
		margin: 0 0 var(--space-sm);
	}
	.danger-zone .title {
		color: var(--color-ink);
	}
	.confirm-prompt {
		margin: 0 0 var(--space-md);
		font-weight: 600;
	}
	.delete-actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
</style>
