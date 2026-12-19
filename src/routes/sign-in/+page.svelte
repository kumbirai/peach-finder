<script lang="ts">
	import Alert from '$lib/components/Alert.svelte';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import LegalConsentText from '$lib/components/LegalConsentText.svelte';
	import { enhanceWhileSubmitting } from '$lib/forms/submit-pending';
	import { enhance } from '$app/forms';
	import { onMount } from 'svelte';

	let {
		data,
		form
	}: {
		data: {
			returnTo: string;
			action: string | null;
			providerProfileId: string | null;
			actionContext: { displayName: string; photoUrl: string | null } | null;
			initialMode: 'sign-in' | 'sign-up';
			googleOAuth: boolean;
			appleOAuth: boolean;
			passwordUpdated: boolean;
			oauthUnavailable: boolean;
		};
		form?: { message?: string; issues?: Array<{ path: string; message: string }> };
	} = $props();

	const mode = $derived(data.initialMode);
	let email = $state('');
	let password = $state('');
	let displayName = $state('');
	let acceptedTerms = $state(false);
	let authFormReady = $state(false);
	let submitting = $state(false);

	onMount(() => {
		authFormReady = true;
	});

	let previousMode = $state<'sign-in' | 'sign-up' | null>(null);
	$effect(() => {
		if (previousMode !== null && previousMode !== mode) {
			password = '';
			acceptedTerms = false;
		}
		previousMode = mode;
	});

	const loginFailed = $derived(mode === 'sign-in' && Boolean(form?.message));

	$effect(() => {
		// Don't leave a failed password guessable/resubmittable on the next tap.
		if (loginFailed) password = '';
	});

	$effect(() => {
		if (mode !== 'sign-up' || !form?.issues?.length) return;
		const first = form.issues[0];
		if (!first?.path) return;
		const field = document.getElementById(first.path);
		field?.focus();
	});

	const actionLabel = $derived(
		data.action === 'message'
			? 'send a message'
			: data.action === 'review'
				? 'leave a review'
				: data.action === 'report'
					? 'report this profile'
					: data.action === 'block'
						? 'block this person'
						: 'continue'
	);

	function issueFor(path: string): string {
		return form?.issues?.find((issue) => issue.path === path)?.message ?? '';
	}

	const oauthQuery = $derived.by(() => {
		const parts = [`returnTo=${encodeURIComponent(data.returnTo)}`];
		if (data.action) parts.push(`action=${encodeURIComponent(data.action)}`);
		if (data.providerProfileId) {
			parts.push(`providerProfileId=${encodeURIComponent(data.providerProfileId)}`);
		}
		return parts.join('&');
	});
</script>

<svelte:head>
	<title>{mode === 'sign-up' ? 'Create account' : 'Sign in'} — Peach Finder</title>
</svelte:head>

<main class="page">
	{#if data.actionContext}
		<div class="action-context" data-testid="sign-in-action-context">
			{#if data.actionContext.photoUrl}
				<img class="action-context__photo" src={data.actionContext.photoUrl} alt="" />
			{/if}
			<p id="sign-in-action-context-label" class="action-context__name">
				{data.action === 'message' ? 'Message' : 'About'}
				{data.actionContext.displayName}
			</p>
		</div>
	{/if}
	<header
		class="intro-block"
		aria-describedby={data.actionContext ? 'sign-in-action-context-label' : undefined}
	>
		<h1 class="display">{mode === 'sign-up' ? 'Create your account' : 'Sign in'}</h1>
		{#if data.action}
			<p class="body intro">
				One step to {actionLabel} — you will return right where you left off.
			</p>
		{:else}
			<p class="body intro">
				Find and message independent massage therapists near you.
				<a class="text-link link" href="/safety">Safety information</a>
				explains what Identity verified means.
			</p>
		{/if}
	</header>

	{#if data.passwordUpdated}
		<Alert tone="success">Password updated. Sign in with your new password.</Alert>
	{/if}
	{#if data.oauthUnavailable}
		<Alert>Google or Apple sign-in is unavailable right now. Continue with email.</Alert>
	{/if}
	{#if data.googleOAuth || data.appleOAuth}
		<div class="oauth">
			{#if data.appleOAuth}
				<Button href="/api/identity/oauth/apple/start?{oauthQuery}" variant="secondary">
					Continue with Apple
				</Button>
			{/if}
			{#if data.googleOAuth}
				<Button href="/api/identity/oauth/google/start?{oauthQuery}" variant="secondary">
					Continue with Google
				</Button>
			{/if}
		</div>
		<p class="divider label" aria-hidden="true">or use email</p>
	{/if}

	{#if form?.message}
		<div class="shake"><Alert testId="auth-error">{form.message}</Alert></div>
	{/if}

	<form
		class="form"
		method="POST"
		action={`?/${mode === 'sign-up' ? 'register' : 'login'}&flow=${mode}&${oauthQuery}`}
		novalidate
		use:enhance={enhanceWhileSubmitting((value) => {
			submitting = value;
		})}
		data-form-ready={authFormReady ? 'true' : undefined}
	>
		{#if mode === 'sign-up'}
			<Input
				id="displayName"
				name="displayName"
				label="Your name"
				autocomplete="name"
				bind:value={displayName}
				error={issueFor('displayName')}
			/>
		{/if}
		<Input
			id="email"
			name="email"
			type="email"
			label="Email"
			autocomplete="email"
			bind:value={email}
			error={issueFor('email')}
		/>
		<Input
			id="password"
			name="password"
			type="password"
			label="Password"
			revealable
			description={mode === 'sign-up' ? 'Use at least 8 characters with letters and numbers.' : ''}
			bind:value={password}
			invalid={loginFailed}
			error={issueFor('password')}
			autocomplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
		/>
		{#if mode === 'sign-up'}
			<div class="terms-field">
				<label class="terms">
					<input
						type="checkbox"
						name="acceptedTerms"
						required
						bind:checked={acceptedTerms}
						aria-invalid={issueFor('acceptedTerms') ? 'true' : undefined}
						aria-describedby={issueFor('acceptedTerms') ? 'acceptedTerms-error' : undefined}
						id="acceptedTerms"
					/>
					<LegalConsentText />
				</label>
				{#if issueFor('acceptedTerms')}
					<p class="field-error label" id="acceptedTerms-error" role="alert">
						{issueFor('acceptedTerms')}
					</p>
				{/if}
			</div>
		{/if}
		<input type="hidden" name="returnTo" value={data.returnTo} />
		{#if data.action}
			<input type="hidden" name="action" value={data.action} />
		{/if}
		{#if data.providerProfileId}
			<input type="hidden" name="providerProfileId" value={data.providerProfileId} />
		{/if}
		<Button type="submit" variant="primary" loading={submitting}>
			{submitting
				? mode === 'sign-up'
					? 'Creating account…'
					: 'Signing in…'
				: mode === 'sign-up'
					? 'Create account'
					: 'Sign in'}
		</Button>
	</form>

	{#if mode === 'sign-in'}
		<p class="toggle label">
			<a class="text-link link" href={`/forgot-password?${oauthQuery}`}>Forgot password?</a>
		</p>
	{/if}

	<p class="toggle label">
		{#if mode === 'sign-up'}
			Already have an account?
			<a class="text-link link" href={`/sign-in?flow=sign-in&${oauthQuery}`}>Sign in</a>
		{:else}
			New here?
			<a class="text-link link" href={`/sign-in?flow=sign-up&${oauthQuery}`}>Create account</a>
		{/if}
	</p>
</main>

<style>
	.page {
		max-width: 26.25rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-lg);
	}
	.intro-block {
		display: grid;
		gap: var(--space-sm);
	}
	.intro {
		color: var(--color-stone);
		margin: 0;
	}
	.action-context {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
	}
	.action-context__photo {
		width: 48px;
		height: 48px;
		border-radius: 50%;
		object-fit: cover;
		background: var(--color-blush);
	}
	.action-context__name {
		margin: 0;
		font-weight: 600;
		color: var(--color-ink);
	}
	.terms-field {
		display: grid;
		gap: var(--space-xs);
	}
	.field-error {
		margin: 0;
		color: var(--color-error);
	}
	.oauth {
		display: grid;
	}
	.divider {
		text-align: center;
		color: var(--color-stone);
		margin: 0;
	}
	.form {
		display: grid;
		gap: var(--space-md);
	}
	.terms {
		display: flex;
		align-items: flex-start;
		gap: var(--space-sm);
		min-height: 44px;
		cursor: pointer;
	}
	.terms input {
		flex: none;
		width: 24px;
		height: 24px;
		margin: 0;
		accent-color: var(--color-peach-deep);
	}
	.shake {
		animation: shake 400ms var(--motion-ease-out-expo);
	}
	@media (prefers-reduced-motion: reduce) {
		.shake {
			animation: none;
		}
	}
	@keyframes shake {
		0%,
		100% {
			transform: translateX(0);
		}
		20%,
		60% {
			transform: translateX(-6px);
		}
		40%,
		80% {
			transform: translateX(6px);
		}
	}
	.toggle {
		text-align: center;
		color: var(--color-stone);
		margin: 0;
	}
	.link {
		background: none;
		border: none;
		color: var(--color-peach-deep);
		font: inherit;
		cursor: pointer;
		text-decoration: underline;
		padding: 0;
		min-height: 44px;
	}
	a.link {
		display: inline-flex;
		align-items: center;
		text-decoration: none;
	}
	a.link:hover {
		text-decoration: underline;
	}
	.link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
</style>
