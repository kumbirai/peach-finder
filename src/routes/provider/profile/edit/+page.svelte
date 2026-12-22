<script lang="ts">
	import { page } from '$app/state';
	import { onMount, untrack } from 'svelte';
	import { enhance } from '$app/forms';
	import { beforeNavigate } from '$app/navigation';
	import Button from '$lib/components/Button.svelte';
	import { formatRand } from '$lib/format-rand';
	import Card from '$lib/components/Card.svelte';
	import PhoneVisibilitySetting from '$lib/components/provider/PhoneVisibilitySetting.svelte';
	import PhotoUploader from '$lib/components/onboarding/PhotoUploader.svelte';

	let {
		data,
		form
	}: {
		data: {
			profile: {
				profileId: string;
				publishState: string;
				phoneVisible: boolean;
				intro: string | null;
				identityBadgeNotice: { suppressed: boolean; message: string | null };
				photos: Array<{ id: string; photoId: string; isPrimary: boolean; cardUrl: string }>;
				areaName: string | null;
				services: Array<{
					id: string;
					name: string;
					durationMinutes: number;
					priceCents: number;
					missingSearchTag: boolean;
				}>;
			};
			languageNames: string[];
			serviceTagNames: Record<string, string>;
			introMaxLength: number;
		};
		form?: {
			saved?: boolean;
			intro?: string;
			message?: string;
			issues?: Array<{ path: string; message: string }>;
		};
	} = $props();

	const sectionSaved = $derived(page.url.searchParams.get('saved'));
	const published = $derived(data.profile.publishState === 'published');
	const introSaved = $derived(form?.saved === true && form?.intro !== undefined);

	const saveMessage = $derived(
		introSaved
			? published
				? 'Introduction saved to your live listing.'
				: 'Introduction saved.'
			: (form?.message ?? null)
	);
	let introValue = $state(untrack(() => data.profile.intro ?? ''));
	let savedIntro = $state(untrack(() => data.profile.intro ?? ''));
	let formReady = $state(false);
	const introDirty = $derived(introValue !== savedIntro);

	onMount(() => {
		formReady = true;
		const warnBeforeUnload = (event: BeforeUnloadEvent) => {
			if (!introDirty) return;
			event.preventDefault();
		};
		window.addEventListener('beforeunload', warnBeforeUnload);
		return () => window.removeEventListener('beforeunload', warnBeforeUnload);
	});

	beforeNavigate((navigation) => {
		if (introDirty && !window.confirm('Leave without saving your introduction?')) {
			navigation.cancel();
		}
	});

	$effect(() => {
		if (form?.intro !== undefined) {
			introValue = form.intro;
			if (form.saved) savedIntro = form.intro;
		}
	});
</script>

<svelte:head>
	<title>Edit profile — Peach Finder</title>
</svelte:head>

<main class="page" data-form-ready={formReady ? 'true' : undefined}>
	<a class="back-link" href="/provider/dashboard">← Back to dashboard</a>
	<h1 class="headline">Edit your profile</h1>
	<p class="body intro">
		{published
			? 'Photos and phone visibility save when changed. Save your introduction below; use the Edit links for services, languages and area.'
			: 'Update your listing before you make it visible again.'}
	</p>

	{#if data.profile.identityBadgeNotice.suppressed && data.profile.identityBadgeNotice.message}
		<Card>
			<p class="notice label" role="status">{data.profile.identityBadgeNotice.message}</p>
		</Card>
	{/if}

	<section class="section" aria-labelledby="photos-heading">
		<h2 id="photos-heading" class="title">Photos</h2>
		<Card>
			<PhotoUploader photos={data.profile.photos} />
			<p class="body hint">
				Photo changes appear on your public profile as soon as they finish processing.
			</p>
		</Card>
	</section>

	<section class="section" aria-labelledby="intro-heading">
		<h2 id="intro-heading" class="title">Introduction</h2>
		<Card>
			{#if saveMessage}
				<p class="success label" role="status">{saveMessage}</p>
			{/if}
			{#if form?.issues?.length}
				<p class="error label" role="alert">{form.issues[0]?.message}</p>
			{/if}
			<form class="form" method="POST" action="?/saveIntro" use:enhance>
				<label class="field" for="introField">
					<span class="label">Tell seekers what makes your work special</span>
					<textarea
						id="introField"
						name="intro"
						class="textarea"
						bind:value={introValue}
						maxlength={data.introMaxLength}
						rows="6"></textarea>
					<span class="counter label">{introValue.length}/{data.introMaxLength}</span>
				</label>
				<Button type="submit" variant="primary">Save introduction</Button>
			</form>
		</Card>
	</section>

	<section class="section" aria-labelledby="phone-heading">
		<h2 id="phone-heading" class="title">Phone visibility</h2>
		<Card>
			<PhoneVisibilitySetting phoneVisible={data.profile.phoneVisible} />
		</Card>
	</section>

	<section class="section" aria-labelledby="more-heading">
		<h2 id="more-heading" class="title">Services, languages and area</h2>
		<Card>
			{#if sectionSaved === 'services' || sectionSaved === 'languages' || sectionSaved === 'area'}
				<p class="success label" role="status">
					{published ? 'Changes saved to your live listing.' : 'Changes saved.'}
				</p>
			{/if}
			<dl class="detail-rows">
				<div class="detail-row">
					<dt class="detail-label">Services and prices</dt>
					<dd class="detail-value">
						<div class="detail-copy">
							{#if data.profile.services.length === 0}
								<span class="muted">No services yet</span>
							{:else}
								<ul class="detail-list">
									{#each data.profile.services as service (service.id)}
										<li>
											{service.name} · {service.durationMinutes} min · {formatRand(
												service.priceCents
											)}
											{#if service.missingSearchTag}
												<span class="tag-warning">not tagged for search</span>
											{:else if data.serviceTagNames[service.id]}
												<span class="muted">· tag: {data.serviceTagNames[service.id]}</span>
											{/if}
										</li>
									{/each}
								</ul>
							{/if}
						</div>
						<a class="text-link detail-edit" href="/provider/onboarding?step=services&edit=1">
							Edit
						</a>
					</dd>
				</div>
				<div class="detail-row">
					<dt class="detail-label">Languages</dt>
					<dd class="detail-value">
						<span class="detail-copy">
							{data.languageNames.length ? data.languageNames.join(', ') : 'None chosen'}
						</span>
						<a class="text-link detail-edit" href="/provider/onboarding?step=languages&edit=1">
							Edit languages
						</a>
					</dd>
				</div>
				<div class="detail-row">
					<dt class="detail-label">Area</dt>
					<dd class="detail-value">
						<span class="detail-copy">{data.profile.areaName ?? 'Not set'}</span>
						<a class="text-link detail-edit" href="/provider/onboarding?step=area&edit=1">
							Edit area
						</a>
					</dd>
				</div>
			</dl>
		</Card>
	</section>

	<p class="footer-actions">
		<Button href="/provider/profile/preview" variant="secondary">Preview as seeker</Button>
		<a class="text-link" href={`/provider/${data.profile.profileId}`}>Open live profile</a>
	</p>
</main>

<style>
	.detail-rows {
		display: grid;
		margin: 0;
	}
	.detail-row {
		display: grid;
		gap: var(--space-xs);
		padding: var(--space-md) 0;
		border-bottom: 1px solid var(--color-divider);
	}
	.detail-row:first-child {
		padding-top: 0;
	}
	.detail-row:last-child {
		border-bottom: 0;
		padding-bottom: 0;
	}
	.detail-label {
		font-weight: 600;
		color: var(--color-ink);
	}
	.detail-value {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-md);
		margin: 0;
		color: var(--color-ink);
	}
	@media (max-width: 40rem) {
		.detail-value {
			align-items: flex-start;
			flex-direction: column;
			gap: var(--space-xs);
		}
	}
	.detail-copy {
		min-width: 0;
	}
	.detail-edit {
		flex: none;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.detail-list {
		display: grid;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.muted {
		color: var(--color-stone);
	}
	.tag-warning {
		color: var(--color-peach-deep);
		font-size: 0.875rem;
		font-weight: 600;
	}
	.footer-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-md);
		margin: 0;
	}
	.page {
		max-width: 45rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-xl);
	}
	.intro {
		margin: 0;
		color: var(--color-stone);
	}
	.section {
		display: grid;
		gap: var(--space-md);
	}
	.form {
		display: grid;
		gap: var(--space-md);
	}
	.field {
		display: grid;
		gap: var(--space-xs);
	}
	.textarea {
		width: 100%;
		color: var(--color-ink);
		background: var(--color-paper);
		padding: var(--space-md);
		border: 1px solid var(--color-divider);
		border-radius: 14px;
		font: inherit;
		line-height: 1.5;
		resize: vertical;
		min-height: 8rem;
	}
	.textarea:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.counter {
		color: var(--color-stone);
	}
	.hint {
		margin: var(--space-md) 0 0;
		color: var(--color-stone);
	}
	.notice {
		margin: 0;
		color: var(--color-peach-deep);
	}
	.success {
		margin: 0 0 var(--space-sm);
		color: var(--color-pine);
	}
	.error {
		margin: 0 0 var(--space-sm);
		color: var(--color-peach-deep);
	}
</style>
