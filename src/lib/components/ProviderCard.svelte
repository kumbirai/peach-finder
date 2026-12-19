<script lang="ts">
	import BrandMark from '$lib/components/BrandMark.svelte';
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import { formatRand } from '$lib/format-rand';
	import AvailabilityPill from '$lib/components/AvailabilityPill.svelte';
	import Badge from '$lib/components/Badge.svelte';
	import Button from '$lib/components/Button.svelte';
	import Card from '$lib/components/Card.svelte';
	import { formatDiscoveryDistanceLabel } from '$lib/format-distance';
	import { profilePhotoAccessibleName } from '$lib/components/profile-photo-link-label';
	import { displayNameInitials } from '$lib/profile-display';
	import type { SearchCard } from '$lib/types/discovery';

	let { card }: { card: SearchCard } = $props();

	let failedPhotoUrl = $state<string | null>(null);
	let loadedPhotoUrl = $state<string | null>(null);
	const photoUrl = $derived(
		card.photoUrl?.endsWith('/placeholder-photo.svg') ? null : card.photoUrl
	);

	function trackPhoto(node: HTMLImageElement, url: string) {
		function loaded() {
			loadedPhotoUrl = url;
		}
		function failed() {
			failedPhotoUrl = url;
		}

		node.addEventListener('load', loaded);
		node.addEventListener('error', failed);
		if (node.complete) {
			if (node.naturalWidth > 0) loaded();
			else failed();
		}

		return {
			destroy() {
				node.removeEventListener('load', loaded);
				node.removeEventListener('error', failed);
			}
		};
	}

	const rating = $derived('state' in card.rating ? null : card.rating);
	const ratingLine = $derived(
		rating
			? `${rating.average.toFixed(1)} · ${rating.count} review${rating.count === 1 ? '' : 's'}`
			: 'No reviews yet'
	);
	const distanceLabel = $derived(formatDiscoveryDistanceLabel(card.areaName, card.distanceKm));
	const priceMeta = $derived(
		card.priceFromCents != null ? `From ${formatRand(card.priceFromCents)}` : null
	);
	const messageLabel = $derived(`Message ${card.displayName}`);
	const initials = $derived(displayNameInitials(card.displayName));
	const profileHref = $derived(`/provider/${card.providerProfileId}`);
	const photoLinkLabel = $derived(profilePhotoAccessibleName(card.displayName, initials));
</script>

<Card fill>
	{#snippet photo()}
		<div class="photo-wrap">
			<a class="profile-link" href={profileHref} aria-label={photoLinkLabel}>
				<div class="card-photo placeholder" aria-hidden="true">
					<span class="placeholder-motif"><BrandMark variant="symbol" width={80} /></span>
					<span class="placeholder-initials">{initials}</span>
				</div>
				{#if photoUrl && failedPhotoUrl !== photoUrl}
					{@const url = photoUrl}
					{#key url}
						<img
							class="card-photo portrait"
							class:photo-failed={failedPhotoUrl === url}
							src={url}
							alt=""
							loading="lazy"
							use:trackPhoto={url}
						/>
					{/key}
				{/if}
			</a>
			<div class="photo-scrim" aria-hidden="true"></div>
			<div class="photo-identity" aria-hidden="true">
				<p class="photo-name">{card.displayName}</p>
				<p class="photo-meta">{distanceLabel}</p>
			</div>
			<div class="photo-badges">
				{#if card.availability.state === 'available'}
					<span class="photo-badge photo-badge--availability">
						<AvailabilityPill setAt={card.availability.setAt} />
					</span>
				{/if}
				{#if card.isFeatured}
					<span class="sponsored label" data-testid="featured-label" title="Paid placement in search results">
						Sponsored
					</span>
				{/if}
			</div>
		</div>
	{/snippet}
	<div class="title-row">
		<h3 class="title">
			<a class="profile-link" href={profileHref} id={`search-result-${card.providerProfileId}`}>
				{card.displayName}
			</a>
		</h3>
		{#if card.badges.identityVerified}
			<span class="title-verified" data-testid="card-verified-badge">
				<Badge kind="verified" />
			</span>
		{/if}
	</div>
	{#if card.availability.state !== 'available'}
		<div class="status-strip">
			{#if card.badges.activeThisWeek}
				<span class="card-status" data-testid="card-status">
					<Badge kind="active-week" />
				</span>
			{:else}
				<span class="card-status quiet-status" data-testid="card-status">
					<span class="text">Away right now</span>
				</span>
			{/if}
		</div>
	{/if}
	<p class="meta">
		<span class="rating-line" aria-label={ratingLine}>
			{#if rating}
				<BrandIcon name="reviews" size={15} class="stars" />
			{/if}
			{ratingLine}
		</span>
		<span aria-label={distanceLabel}>{distanceLabel}</span>
		{#if priceMeta}
			<span>{priceMeta}</span>
		{/if}
	</p>
	{#if card.introExtract}
		<p class="intro" data-testid="card-intro">{card.introExtract}</p>
	{/if}
	{#if card.languages.length}
		<div class="language-tags" data-testid="card-languages">
			{#each card.languages as language (language)}
				<span class="language-tag label">{language}</span>
			{/each}
		</div>
	{/if}
	<div class="actions">
		<Button href={card.messageHref} variant="primary" ariaLabel={messageLabel}>Message</Button>
	</div>
</Card>

<style>
	.photo-wrap {
		border-radius: var(--radius-lg) var(--radius-lg) 0 0;
		overflow: hidden;
		position: relative;
	}
	.profile-link {
		display: block;
		color: inherit;
		text-decoration: none;
	}
	.photo-wrap .profile-link:focus-visible {
		position: relative;
		z-index: 1;
		outline-offset: -4px;
	}
	.portrait {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
		opacity: 1;
	}
	.portrait.photo-failed {
		opacity: 0;
	}
	.photo-scrim {
		position: absolute;
		inset: 0;
		background: linear-gradient(
			180deg,
			color-mix(in srgb, var(--color-ink) 12%, transparent) 0%,
			transparent 35%,
			transparent 55%,
			color-mix(in srgb, var(--color-ink) 18%, transparent) 100%
		);
		pointer-events: none;
	}
	.photo-badges {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		padding: var(--space-sm);
		pointer-events: none;
	}
	.photo-badge--availability {
		align-self: flex-start;
	}
	.sponsored {
		align-self: flex-end;
		margin-top: auto;
		padding: 2px 8px;
		border-radius: var(--radius-pill);
		background: color-mix(in srgb, var(--color-ink) 72%, transparent);
		color: var(--color-paper);
		font-size: 0.6875rem;
		font-weight: 600;
		letter-spacing: 0.02em;
	}
	.title-verified {
		max-inline-size: 100%;
	}
	.status-strip {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		align-items: center;
		margin-bottom: var(--space-sm);
	}
	.card-status {
		display: inline-flex;
		align-items: center;
	}
	.quiet-status {
		min-height: 28px;
		color: var(--color-stone);
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
	}
	.title-row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-xs);
		margin-bottom: 4px;
	}
	.title {
		font-family: var(--font-body-family);
		font-size: 1.125rem;
		font-weight: 600;
		line-height: 1.3;
		margin: 0;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.title .profile-link {
		color: var(--color-ink);
	}
	.rating-line {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		font-weight: 600;
		color: var(--color-ink);
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
		color: var(--color-stone);
		margin: 0;
		font-size: 0.875rem;
	}
	.intro {
		margin: var(--space-sm) 0 0;
		color: var(--color-ink);
		font-size: 0.875rem;
		line-height: 1.45;
	}
	.rating-line :global(.stars) {
		color: var(--color-peach-deep);
	}
	.language-tags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		margin-top: var(--space-sm);
	}
	.language-tag {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--color-pine);
		background: var(--color-blush);
		border-radius: var(--radius-pill);
		padding: 3px 10px;
	}
	.actions {
		margin-top: auto;
		padding-top: var(--space-md);
		position: relative;
		z-index: 2;
	}
	.actions :global(.btn) {
		width: 100%;
	}
	.placeholder {
		position: relative;
		display: grid;
		place-items: center;
		overflow: hidden;
		background: var(--color-blush);
		color: var(--color-ink);
	}
	.placeholder-initials {
		position: relative;
		font-family: var(--font-display-family);
		font-size: 3rem;
		font-weight: var(--font-display-weight);
		line-height: 1;
		letter-spacing: 0.02em;
	}
	.placeholder-motif {
		position: absolute;
		right: 8%;
		bottom: 10%;
		width: 28%;
		max-width: 5rem;
		opacity: 0.18;
	}
	.photo-identity {
		display: none;
	}
	.photo-name {
		margin: 0;
		font-size: 1.0625rem;
		font-weight: 700;
		line-height: 1.25;
		color: var(--color-paper);
		text-shadow: 0 1px 8px color-mix(in srgb, var(--color-ink) 65%, transparent);
	}
	.photo-meta {
		margin: 2px 0 0;
		font-size: 0.8125rem;
		color: color-mix(in srgb, var(--color-paper) 92%, transparent);
	}
	@media (max-width: 767px) {
		.photo-wrap {
			--card-photo-ratio: 16 / 9;
			max-height: 10.5rem;
		}
		.photo-identity {
			display: block;
			position: absolute;
			left: var(--space-sm);
			right: var(--space-sm);
			bottom: var(--space-sm);
			z-index: 1;
			pointer-events: none;
		}
	}
</style>
