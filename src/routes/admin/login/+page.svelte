<script lang="ts">
	import { tick, untrack } from 'svelte';
	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import AdminInkStrip from '$lib/components/AdminInkStrip.svelte';
	import { enhance } from '$app/forms';
	import { focusFirstInvalid } from '$lib/admin/focus-invalid';
	import { adminDocumentTitle } from '$lib/admin/admin-document-title';
	import { adminLoginView, type AdminLoginForm } from './login-step';

	let {
		data,
		form
	}: {
		data: { returnTo: string };
		form?: AdminLoginForm;
	} = $props();

	const view = $derived(adminLoginView(form, data.returnTo));
	let pending = $state(false);
	let useBackup = $state(untrack(() => adminLoginView(form, data.returnTo).useBackup));
	let totpCode = $state('');

	$effect(() => {
		if (view.step !== 'totp') {
			useBackup = false;
			return;
		}
		if (view.useBackup) useBackup = true;
	});

	function onTotpInput(event: Event) {
		const input = event.currentTarget;
		if (!(input instanceof HTMLInputElement)) return;
		const digits = input.value.replace(/\D/g, '').slice(0, 6);
		totpCode = digits;
		if (digits.length === 6) input.form?.requestSubmit();
	}

	function track(update: () => Promise<void>) {
		pending = true;
		return async () => {
			await update();
			pending = false;
			await tick();
			focusFirstInvalid();
		};
	}
</script>

<svelte:head>
	<title>{adminDocumentTitle('Sign in')}</title>
</svelte:head>

<AdminInkStrip showSignOut={false} />

<main class="page">
	<section class="card">
		<h1 class="headline">Admin sign in</h1>
		<p class="body intro">Sign in with your password, then your authenticator code.</p>

		{#if form?.message && view.step === 'password'}
			<p class="error label" role="alert">{form.message}</p>
		{/if}

		{#if view.step === 'password'}
			<form
				class="form"
				method="POST"
				action="?/password"
				use:enhance={() => {
					return async ({ update }) => track(update)();
				}}
			>
				<input type="hidden" name="returnTo" value={view.returnTo} />
				<Input
					id="admin-email"
					label="Email"
					name="email"
					type="email"
					autocomplete="username"
					required
					error={view.fieldErrors.email ?? ''}
				/>
				<Input
					id="admin-password"
					label="Password"
					name="password"
					type="password"
					autocomplete="current-password"
					required
					error={view.fieldErrors.password ?? ''}
				/>
				<Button type="submit" variant="primary" loading={pending}>
					{pending ? 'Checking…' : 'Continue'}
				</Button>
			</form>
		{:else if view.step === 'enroll'}
			<section class="panel" aria-labelledby="enroll-heading">
				<h2 id="enroll-heading" class="headline">Set up your authenticator</h2>
				<p class="body">
					Scan the code with an authenticator app, or type the secret. Then enter the six-digit
					code. Save the backup codes — they are shown only once.
				</p>
				{#if view.qrImageUrl}
					<p class="label">Scan this setup code</p>
					<img class="setup-qr" src={view.qrImageUrl} alt="Authenticator setup QR code" />
				{/if}
				{#if view.secretBase32}
					<p class="label">Manual secret: <span class="mono">{view.secretBase32}</span></p>
				{/if}
				{#if view.backupCodes.length}
					<div class="backup">
						<p class="label">Save these backup codes — shown once:</p>
						<ul>
							{#each view.backupCodes as code (code)}
								<li class="mono">{code}</li>
							{/each}
						</ul>
					</div>
				{/if}
				{#if form?.message && !view.fieldErrors.totpCode}
					<p class="error label" role="alert">{form.message}</p>
				{/if}
				<form
					class="form"
					method="POST"
					action="?/totp"
					use:enhance={() => {
						return async ({ update }) => track(update)();
					}}
				>
					<input type="hidden" name="returnTo" value={view.returnTo} />
					<Input
						id="admin-enroll-totp"
						label="Authenticator code"
						name="totpCode"
						inputmode="numeric"
						autocomplete="one-time-code"
						maxLength={6}
						pattern={'[0-9]{6}'}
						error={view.fieldErrors.totpCode ?? ''}
					/>
					<Button type="submit" variant="primary" loading={pending}>
						{pending ? 'Checking…' : 'Enroll and sign in'}
					</Button>
				</form>
			</section>
		{:else}
			<p class="who">
				Signing in as {view.maskedEmail ?? 'your account'}
				· <a href="/admin/login">Not you?</a>
			</p>
			{#if form?.message && !view.fieldErrors.totpCode && !view.fieldErrors.backupCode}
				<p class="error label" role="alert">{form.message}</p>
			{/if}
			<form
				class="form"
				method="POST"
				action="?/totp"
				use:enhance={() => {
					return async ({ update }) => track(update)();
				}}
			>
				<input type="hidden" name="returnTo" value={view.returnTo} />
				{#if !useBackup}
					<Input
						id="admin-totp"
						label="Authenticator code"
						name="totpCode"
						inputmode="numeric"
						autocomplete="one-time-code"
						maxLength={6}
						pattern={'[0-9]{6}'}
						bind:value={totpCode}
						onInput={onTotpInput}
						error={view.fieldErrors.totpCode ?? ''}
					/>
					<button type="button" class="swap" onclick={() => (useBackup = true)}>
						Use a backup code instead
					</button>
				{:else}
					<Input
						id="admin-backup"
						label="Backup code"
						name="backupCode"
						autocomplete="off"
						error={view.fieldErrors.backupCode ?? ''}
					/>
					<button type="button" class="swap" onclick={() => (useBackup = false)}>
						Use an authenticator code instead
					</button>
				{/if}
				<Button type="submit" variant="primary" loading={pending}>
					{pending ? 'Checking…' : 'Verify and sign in'}
				</Button>
			</form>
		{/if}
	</section>
</main>

<style>
	.page {
		min-height: calc(100vh - 4rem);
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		place-items: center;
		padding: var(--space-xl) var(--space-lg);
	}

	.card {
		width: min(28rem, 100%);
		padding: var(--space-xl);
		border-radius: var(--radius-md);
		background: var(--color-paper);
		box-shadow: var(--shadow-ambient-rest);
	}

	.intro,
	.who {
		margin-top: var(--space-sm);
		color: var(--color-stone);
	}

	.who a {
		color: var(--color-peach-deep);
	}

	.form {
		display: flex;
		flex-direction: column;
		gap: var(--space-md);
		margin-top: var(--space-lg);
	}

	.panel {
		margin-top: var(--space-lg);
	}
	.setup-qr {
		display: block;
		width: 11rem;
		max-width: 100%;
		height: auto;
	}

	.headline {
		font-family: var(--font-display-family);
		font-size: var(--font-headline-size);
		margin-bottom: var(--space-sm);
	}

	.mono {
		font-family: ui-monospace, monospace;
		word-break: break-all;
	}

	.backup {
		margin: var(--space-md) 0;
		padding: var(--space-md);
		border-radius: var(--radius-md);
		background: var(--color-blush);
	}

	.backup ul {
		margin: var(--space-sm) 0 0;
		padding-left: var(--space-lg);
	}

	.swap {
		align-self: flex-start;
		min-height: 44px;
		padding: 0;
		border: none;
		background: transparent;
		color: var(--color-peach-deep);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}
	.swap:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}

	.error {
		color: var(--color-error);
		margin-top: var(--space-md);
	}
</style>
