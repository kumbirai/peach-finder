<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { issueMessageFor, focusFirstFieldIssue } from '$lib/forms/field-issues';
	import { recordJourneyEvent } from '$lib/journey-metrics';

	import Button from '$lib/components/Button.svelte';
	import Input from '$lib/components/Input.svelte';
	import LegalConsentText from '$lib/components/LegalConsentText.svelte';
	import { enhanceWhileSubmitting } from '$lib/forms/submit-pending';
	import { enhance } from '$app/forms';

	type FormValues = {
		displayName: string;
		email: string;
		phone: string;
		areaId: string;
	};

	type ServiceArea = { id: string; name: string; parentName?: string };

	let {
		data,
		form
	}: {
		data: { areas: ServiceArea[] };
		form?: {
			message?: string;
			issues?: Array<{ path: string; message: string }>;
			step?: 'register' | 'verify';
			otpId?: string;
			userId?: string;
			areaId?: string;
			values?: FormValues;
		};
	} = $props();

	const step = $derived(form?.step ?? 'register');
	const values = $derived(form?.values ?? { displayName: '', email: '', phone: '', areaId: '' });
	const selectedAreaName = $derived(data.areas.find((a) => a.id === values.areaId)?.name ?? '');

	let displayName = $state('');
	let email = $state('');
	let phone = $state('');
	let areaId = $state('');
	let areaQuery = $state<string | null>(null);
	let areaInput = $state<HTMLInputElement>();
	let areasOpen = $state(false);
	let activeIndex = $state(-1);
	let password = $state('');
	let acceptedTerms = $state(false);
	let code = $state('');
	let resentOtpId = $state('');
	let resendMessage = $state('');
	let formReady = $state(false);
	let submitting = $state(false);

	const otpId = $derived(resentOtpId || form?.otpId || '');
	const selectedArea = $derived(data.areas.find((area) => area.id === areaId));
	const areaTerms = $derived(
		(areaQuery ?? '')
			.toLowerCase()
			.split(/[\s,]+/)
			.filter(Boolean)
	);
	const matchingAreas = $derived(
		data.areas.filter((area) =>
			areaTerms.every((term) => areaLabel(area).toLowerCase().includes(term))
		)
	);
	const activeArea = $derived(matchingAreas[activeIndex]);
	const activeOptionId = $derived(activeArea ? `area-option-${activeArea.id}` : undefined);
	const areaError = $derived(issueMessageFor(form?.issues, 'areaId'));

	onMount(() => {
		formReady = true;
		if (step === 'register') recordJourneyEvent({ event: 'registration_opened' });
	});

	$effect(() => {
		if (step !== 'register' || !form?.issues?.length) return;
		void tick().then(() =>
			focusFirstFieldIssue(form.issues, (id) => document.getElementById(id)?.focus())
		);
	});

	$effect(() => {
		const returned = form?.values;
		if (!returned) return;
		displayName = returned.displayName;
		email = returned.email;
		phone = returned.phone;
		areaId = returned.areaId;
		areaQuery = null;
	});

	$effect(() => {
		areaInput?.setCustomValidity(
			selectedArea || !areaQuery ? '' : 'Select a matching service area from the list.'
		);
	});

	function areaLabel(area: ServiceArea) {
		return area.parentName ? `${area.name}, ${area.parentName}` : area.name;
	}

	function closeAreas() {
		areasOpen = false;
		activeIndex = -1;
	}

	function chooseArea(area: ServiceArea) {
		areaId = area.id;
		areaQuery = null;
		closeAreas();
	}

	function handleAreaKey(event: KeyboardEvent) {
		if (event.key === 'Escape' && areasOpen) {
			event.preventDefault();
			closeAreas();
		}
		if (event.key === 'Enter' && areasOpen && activeArea) {
			event.preventDefault();
			chooseArea(activeArea);
		}
		if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

		event.preventDefault();
		areasOpen = true;
		const lastIndex = matchingAreas.length - 1;
		if (lastIndex < 0) return;
		if (event.key === 'ArrowDown') {
			activeIndex = activeIndex >= lastIndex ? 0 : activeIndex + 1;
		} else {
			activeIndex = activeIndex <= 0 ? lastIndex : activeIndex - 1;
		}
		const optionId = activeOptionId;
		if (optionId) {
			void tick().then(() =>
				document.getElementById(optionId)?.scrollIntoView({ block: 'nearest' })
			);
		}
	}

	async function resendOtp() {
		resendMessage = '';
		const userId = form?.userId;
		if (!userId) return;
		const res = await fetch('/api/identity/otp/request', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ userId, phone: values.phone })
		});
		const json = (await res.json()) as {
			data?: { otpId: string };
			error?: { message: string };
		};
		if (res.ok && json.data?.otpId) {
			resentOtpId = json.data.otpId;
			resendMessage = 'We sent a fresh code to your mobile.';
		} else {
			resendMessage = json.error?.message ?? 'Could not resend the code. Try again shortly.';
		}
	}
</script>

<svelte:head>
	<title>Register as a provider — Peach Finder</title>
</svelte:head>

<main class="page">
	<h1 class="headline">List your massage practice</h1>
	<p class="body intro">
		Create your provider account with a verified mobile number and general service area. You will
		build your profile next.
	</p>
	<ul class="benefits">
		<li>Get messages from clients looking for a therapist nearby.</li>
		<li>Start with a free listing period. See pricing before you publish, and cancel anytime.</li>
		<li>Share a general service area. Your exact address is never shown.</li>
	</ul>

	{#if form?.message}
		<p class="banner label" role="status">{form.message}</p>
	{/if}

	{#if step === 'register'}
		<form
			class="form"
			novalidate
			method="POST"
			action="?/register"
			use:enhance={enhanceWhileSubmitting((value) => {
				submitting = value;
			})}
			data-form-ready={formReady ? 'true' : undefined}
		>
			<Input
				id="displayName"
				name="displayName"
				label="Your name"
				bind:value={displayName}
				error={issueMessageFor(form?.issues, 'displayName')}
			/>
			<Input
				id="email"
				name="email"
				type="email"
				label="Email"
				bind:value={email}
				autocomplete="email"
				error={issueMessageFor(form?.issues, 'email')}
			/>
			<Input
				id="phone"
				name="phone"
				type="tel"
				label="Mobile number"
				description="We will send a 6-digit code to verify this number."
				bind:value={phone}
				autocomplete="tel"
				error={issueMessageFor(form?.issues, 'phone')}
			/>
			<div class="field">
				<label class="label" for="areaId">General service area</label>
				{#if formReady}
					<input type="hidden" name="areaId" value={selectedArea?.id ?? ''} />
					<div class="area-picker">
						<input
							id="areaId"
							class="area-control"
							class:area-control--invalid={Boolean(areaError)}
							type="text"
							role="combobox"
							autocomplete="off"
							placeholder="Search for a suburb or city"
							aria-autocomplete="list"
							aria-expanded={areasOpen && matchingAreas.length > 0}
							aria-controls={areasOpen && matchingAreas.length ? 'area-options' : undefined}
							aria-activedescendant={areasOpen ? activeOptionId : undefined}
							aria-invalid={areaError ? 'true' : undefined}
							aria-describedby={areaError ? 'areaId-error areaId-hint' : 'areaId-hint'}
							bind:this={areaInput}
							value={areaQuery ?? (selectedArea ? areaLabel(selectedArea) : '')}
							onfocus={() => (areasOpen = true)}
							onclick={() => (areasOpen = true)}
							onblur={closeAreas}
							oninput={(event) => {
								areaQuery = event.currentTarget.value;
								areaId = '';
								activeIndex = -1;
								areasOpen = true;
							}}
							onkeydown={handleAreaKey}
						/>
						{#if areasOpen && matchingAreas.length}
							<ul id="area-options" class="area-options" role="listbox" aria-label="Service areas">
								{#each matchingAreas as area, index (area.id)}
									<li role="presentation">
										<button
											id="area-option-{area.id}"
											class="area-option"
											class:area-option--active={index === activeIndex}
											type="button"
											role="option"
											tabindex="-1"
											aria-selected={index === activeIndex ||
												(activeIndex === -1 && area.id === areaId)}
											onmousedown={(event) => event.preventDefault()}
											onclick={() => chooseArea(area)}
										>
											{areaLabel(area)}
										</button>
									</li>
								{/each}
							</ul>
						{:else if areasOpen}
							<p class="area-options no-areas label" role="status">No matching service areas.</p>
						{/if}
					</div>
				{:else}
					<select
						id="areaId"
						name="areaId"
						class="area-control"
						class:area-control--invalid={Boolean(areaError)}
						aria-invalid={areaError ? 'true' : undefined}
						aria-describedby={areaError ? 'areaId-error areaId-hint' : 'areaId-hint'}
						required
					>
						<option value="">Choose an area</option>
						{#each data.areas as area (area.id)}
							<option value={area.id} selected={area.id === values.areaId}>
								{areaLabel(area)}
							</option>
						{/each}
					</select>
				{/if}
				<p id="areaId-hint" class="body field-hint">
					Only your general suburb or area is ever shown publicly. Your exact address is never
					collected or stored — share precise directions yourself in messages when you choose.
				</p>
				{#if areaError}
					<p class="field-error label" id="areaId-error" role="alert">
						{areaError}
					</p>
				{/if}
			</div>
			<Input
				id="password"
				name="password"
				type="password"
				label="Password"
				revealable
				description="Use at least 8 characters with letters and numbers."
				bind:value={password}
				autocomplete="new-password"
				error={issueMessageFor(form?.issues, 'password')}
			/>
			<label class="terms">
				<input type="checkbox" name="acceptedTerms" bind:checked={acceptedTerms} required />
				<LegalConsentText />
			</label>
			{#if form?.issues}
				<ul class="issues" role="alert">
					{#each form.issues as issue (issue.path)}
						<li class="label">{issue.message}</li>
					{/each}
				</ul>
			{/if}
			<Button type="submit" variant="primary" loading={submitting}>
				{submitting ? 'Continuing…' : 'Continue'}
			</Button>
		</form>
	{:else}
		<form
			class="form"
			method="POST"
			action="?/verify"
			use:enhance={enhanceWhileSubmitting((value) => {
				submitting = value;
			})}
		>
			<p class="body summary">
				Registering as <strong>{values.displayName}</strong>
				{#if selectedAreaName}
					in <strong>{selectedAreaName}</strong>
				{/if}
			</p>
			<p class="body verify-copy">
				Enter the 6-digit code we sent to <strong>{values.phone}</strong>. Your details stay filled
				in if you need to try again.
			</p>
			<input type="hidden" name="otpId" id="otpId" value={otpId} />
			<input type="hidden" name="userId" value={form?.userId ?? ''} />
			<input type="hidden" name="areaId" value={form?.areaId ?? values.areaId} />
			<input type="hidden" name="displayName" value={values.displayName} />
			<input type="hidden" name="email" value={values.email} />
			<input type="hidden" name="phone" value={values.phone} />
			<Input
				id="code"
				name="code"
				label="Verification code"
				inputmode="numeric"
				autocomplete="one-time-code"
				bind:value={code}
			/>
			{#if form?.issues}
				<ul class="issues" role="alert">
					{#each form.issues as issue (issue.path)}
						<li class="label">{issue.message}</li>
					{/each}
				</ul>
			{/if}
			<Button type="submit" variant="primary" loading={submitting}>
				{submitting ? 'Verifying…' : 'Verify and continue'}
			</Button>
			<Button type="button" variant="secondary" onclick={resendOtp}>Resend code</Button>
			{#if resendMessage}
				<p class="banner label" role="status">{resendMessage}</p>
			{/if}
		</form>
	{/if}

	<p class="toggle label">
		Looking to book a therapist?
		<a class="link" href="/sign-in">Sign in as a seeker</a>
	</p>
</main>

<style>
	.page {
		max-width: 28rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-lg);
	}
	.intro,
	.verify-copy,
	.summary {
		color: var(--color-stone);
		margin: 0;
	}
	.form {
		display: grid;
		gap: var(--space-md);
	}
	.field {
		display: grid;
		gap: var(--space-xs);
	}
	.area-picker {
		position: relative;
	}
	.area-control {
		box-sizing: border-box;
		width: 100%;
		min-height: 48px;
		border-radius: var(--radius-md);
		border: 1px solid var(--color-stone);
		padding: 0 var(--space-md);
		font: inherit;
		background: var(--color-paper);
		color: var(--color-ink);
	}
	.area-control:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.area-control--invalid {
		border-color: var(--color-peach-deep);
	}
	.area-options {
		position: absolute;
		z-index: 2;
		inset: calc(100% + var(--space-xs)) 0 auto;
		max-height: 15rem;
		overflow-y: auto;
		list-style: none;
		margin: 0;
		padding: var(--space-xs);
		border: 1px solid var(--color-divider);
		border-radius: 14px;
		background: var(--color-paper);
	}
	.area-option {
		width: 100%;
		min-height: 44px;
		padding: var(--space-sm) var(--space-md);
		border: 0;
		border-radius: 8px;
		font: inherit;
		text-align: left;
		color: var(--color-ink);
		background: transparent;
		cursor: pointer;
	}
	.area-option:hover,
	.area-option--active,
	.area-option[aria-selected='true'] {
		background: var(--color-blush);
	}
	.no-areas {
		padding: var(--space-md);
	}
	.field-error {
		color: var(--color-peach-deep);
		margin: 0;
	}
	.terms {
		display: flex;
		align-items: flex-start;
		gap: var(--space-sm);
		min-height: 44px;
		cursor: pointer;
	}
	.terms input {
		margin-top: 4px;
		min-width: 20px;
		min-height: 20px;
		accent-color: var(--color-peach-deep);
	}
	.issues {
		margin: 0;
		padding-left: var(--space-md);
		color: var(--color-peach-deep);
	}
	.banner {
		margin: 0;
		padding: var(--space-sm) var(--space-md);
		background: var(--color-cream);
		border-radius: 14px;
		color: var(--color-ink);
	}
	.toggle {
		text-align: center;
		color: var(--color-stone);
		margin: 0;
	}
	.field-hint {
		margin: 0;
		color: var(--color-stone);
		font-size: var(--font-label-size);
	}
	.link {
		color: var(--color-peach-deep);
	}
</style>
