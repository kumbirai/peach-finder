<script lang="ts">
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';
	import PublicProfileView from '$lib/components/PublicProfileView.svelte';
	import AvailabilityToggle from '$lib/components/provider/AvailabilityToggle.svelte';
	import type { PublicProfile } from '$lib/types/profile';

	let audience = $state<'anonymous' | 'signed-in'>('anonymous');
	const tabOrder = ['anonymous', 'signed-in'] as const;

	function selectAudience(next: (typeof tabOrder)[number]) {
		audience = next;
	}

	function onAudienceTabKeydown(event: KeyboardEvent, current: (typeof tabOrder)[number]) {
		if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
		event.preventDefault();
		const index = tabOrder.indexOf(current);
		const delta = event.key === 'ArrowRight' ? 1 : -1;
		const next = tabOrder[(index + delta + tabOrder.length) % tabOrder.length]!;
		selectAudience(next);
		(event.currentTarget as HTMLElement)
			.closest('[role="tablist"]')
			?.querySelector<HTMLElement>(`[data-audience-tab="${next}"]`)
			?.focus();
	}

	let {
		data
	}: {
		data: {
			profileId: string;
			phoneVisible: boolean;
			availability: {
				state: 'not_available' | 'available' | 'expiry_warned';
				setAt: string | null;
				expiresAt: string | null;
				expiresInSeconds: number | null;
			};
			anonymousPreview: PublicProfile;
			seekerPreview: PublicProfile;
		};
	} = $props();
</script>

<svelte:head>
	<title>Preview as seeker — Peach Finder</title>
</svelte:head>

<main class="page">
	<a class="back-link" href="/provider/dashboard">Back to dashboard</a>
	<header class="page-header">
		<h1 class="headline">Preview as seeker</h1>
		<p class="body intro">
			See exactly what each audience sees on your profile. The only difference is whether your phone
			number appears — controlled by your
			<a class="inline-link" href="/provider/profile/edit#phone-heading">
				phone visibility setting
			</a>
			({data.phoneVisible
				? 'currently shown to everyone'
				: 'hidden from visitors without an account'}).
		</p>
	</header>

	{#if data.availability}
		<aside class="provider-controls" aria-labelledby="provider-controls-heading">
			<h2 id="provider-controls-heading" class="label">Provider controls</h2>
			<p class="body provider-controls-note">
				Visitors never see this block. Manage how you appear in search from your
				<a class="inline-link" href="/provider/dashboard">dashboard</a>.
			</p>
			<AvailabilityToggle availability={data.availability} variant="compact" />
		</aside>
	{/if}

	<div class="audience-switch" role="tablist" aria-label="Preview audience">
		<button
			type="button"
			role="tab"
			id="preview-tab-anonymous"
			data-audience-tab="anonymous"
			class:selected={audience === 'anonymous'}
			aria-selected={audience === 'anonymous'}
			aria-controls="preview-panel-audience"
			tabindex={audience === 'anonymous' ? 0 : -1}
			onclick={() => selectAudience('anonymous')}
			onkeydown={(event) => onAudienceTabKeydown(event, 'anonymous')}
		>
			Visitors without an account
		</button>
		<button
			type="button"
			role="tab"
			id="preview-tab-seeker"
			data-audience-tab="signed-in"
			class:selected={audience === 'signed-in'}
			aria-selected={audience === 'signed-in'}
			aria-controls="preview-panel-audience"
			tabindex={audience === 'signed-in' ? 0 : -1}
			onclick={() => selectAudience('signed-in')}
			onkeydown={(event) => onAudienceTabKeydown(event, 'signed-in')}
		>
			Signed-in seekers
		</button>
	</div>

	<div class="preview-grid">
		<div
			class="preview-panel"
			class:preview-panel--solo={true}
			id="preview-panel-audience"
			role="tabpanel"
			aria-labelledby={audience === 'anonymous' ? 'preview-tab-anonymous' : 'preview-tab-seeker'}
		>
			<p class="audience-hint body" id="preview-audience-heading">
				{audience === 'anonymous'
					? 'What someone sees when they browse Peach Finder without signing in.'
					: 'What someone with a Peach Finder account sees on your profile.'}
			</p>
			<PublicProfileView
				profile={audience === 'anonymous' ? data.anonymousPreview : data.seekerPreview}
				previewMode
				primaryHeading={true}
				sectionIdSuffix="-preview-mobile"
			/>
		</div>

		<section class="preview-panel preview-panel--desktop-only" aria-labelledby="anonymous-heading">
			<Card>
				<div class="panel-label">
					<p id="anonymous-heading" class="audience-label label">Visitors without an account</p>
				</div>
			</Card>
			<PublicProfileView
				profile={data.anonymousPreview}
				previewMode
				sectionIdSuffix="-preview-anonymous"
			/>
		</section>

		<section class="preview-panel preview-panel--desktop-only" aria-labelledby="seeker-heading">
			<Card>
				<div class="panel-label">
					<p id="seeker-heading" class="audience-label label">Signed-in seekers</p>
				</div>
			</Card>
			<PublicProfileView
				profile={data.seekerPreview}
				previewMode
				sectionIdSuffix="-preview-seeker"
			/>
		</section>
	</div>

	<p class="actions body">
		<Button href="/provider/profile/edit" variant="secondary">Edit profile</Button>
		<a class="text-link" href={`/provider/${data.profileId}`}>Open live profile</a>
	</p>
</main>

<style>
	.page {
		max-width: 56rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md);
		display: grid;
		gap: var(--space-xl);
	}
	.page-header {
		display: grid;
		gap: var(--space-sm);
	}
	.provider-controls {
		padding: var(--space-md);
		border-radius: var(--radius-md);
		border: 1px dashed var(--color-divider);
		background: color-mix(in srgb, var(--color-blush) 55%, var(--color-paper));
		display: grid;
		gap: var(--space-sm);
	}
	.provider-controls-note {
		margin: 0;
		color: var(--color-stone);
		font-size: 0.875rem;
	}
	.intro {
		margin: 0;
		color: var(--color-stone);
	}
	.inline-link {
		color: var(--color-peach-deep);
		text-underline-offset: 2px;
	}
	.inline-link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: 4px;
	}
	.audience-switch {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
	.audience-switch button {
		border: 1px solid var(--color-divider);
		background: var(--color-paper);
		border-radius: var(--radius-pill);
		padding: 10px 16px;
		font-family: var(--font-label-family);
		font-weight: 600;
		cursor: pointer;
		min-height: 44px;
	}
	.audience-switch button.selected {
		background: var(--color-ink);
		color: var(--color-paper);
	}
	.preview-grid {
		display: grid;
		gap: var(--space-xl);
	}
	.preview-panel--desktop-only {
		display: none;
	}
	.preview-panel {
		display: grid;
		gap: var(--space-md);
	}
	.panel-label {
		display: grid;
		gap: var(--space-xs);
	}
	.audience-label {
		margin: 0;
		color: var(--color-ink);
		font-weight: 600;
	}
	.audience-hint {
		margin: 0;
		color: var(--color-stone);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		margin: 0;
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
	@media (min-width: 900px) {
		.audience-switch {
			display: none;
		}
		.preview-panel--solo {
			display: none;
		}
		.preview-panel--desktop-only {
			display: grid;
		}
		.preview-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: start;
		}
	}
	@media (max-width: 899px) {
		.preview-panel--desktop-only {
			display: none;
		}
	}
</style>
