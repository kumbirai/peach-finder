<script lang="ts">
	import BrandMark from '$lib/components/BrandMark.svelte';
	import BrandIcon from '$lib/components/BrandIcon.svelte';
	import { formatRand } from '$lib/format-rand';
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { initialProfileReviews, nextLoadedReviews } from '$lib/components/profile-review-list';
	import { detectImageError } from '$lib/actions/detect-image-error';
	import { observeVisibility } from '$lib/actions/observe-visibility';
	import AvailabilityPill from '$lib/components/AvailabilityPill.svelte';
	import Badge from '$lib/components/Badge.svelte';
	import Button from '$lib/components/Button.svelte';
	import ProfileContactBar from '$lib/components/ProfileContactBar.svelte';
	import ProfileSafetyActions from '$lib/components/ProfileSafetyActions.svelte';
	import { resolveCallHref, buildServiceMessageHref } from '$lib/contact-actions';
	import {
		displayNameInitials,
		formatOnlineStatus,
		formatPhoneContactExplanation,
		formatPhoneForDisplay,
		formatRatingLabel,
		formatResponseTime
	} from '$lib/profile-display';
	import type { PublicProfile } from '$lib/types/profile';

	let {
		profile,
		previewMode = false,
		primaryHeading = false,
		shareUrl,
		actions,
		messageDraftKey,
		showMessage = true,
		readOnly = false,
		sectionIdSuffix = '',
		reviewEligibility = null,
		viewerIsAnonymous = false
	}: {
		profile: PublicProfile;
		previewMode?: boolean;
		primaryHeading?: boolean;
		shareUrl?: string;
		actions?: { message: string; review: string; report: string; block: string };
		messageDraftKey?: string;
		showMessage?: boolean;
		readOnly?: boolean;
		/** Disambiguates section heading ids when multiple views share one profile id (e.g. preview). */
		sectionIdSuffix?: string;
		/** Signed-in seeker eligibility; null for visitors. */
		reviewEligibility?: { eligible: boolean; reason: string | null } | null;
		viewerIsAnonymous?: boolean;
	} = $props();

	/** Sections sit one level below the profile name, whichever level that is (L-05). */
	const sectionHeading = $derived(primaryHeading ? 'h2' : 'h3');
	const availableNow = $derived(profile.availability.state === 'available');

	const sectionKey = $derived(`${profile.id}${sectionIdSuffix}`);

	const seededReviews = untrack(() =>
		initialProfileReviews(profile.reviews, profile.reviewsNextCursor)
	);
	let reviewItems = $state.raw(seededReviews.items);
	let reviewCursor = $state(seededReviews.cursor);
	let reviewProfileId = $state(untrack(() => profile.id));
	let loadingMoreReviews = $state(false);
	let reviewProgress = $derived(
		'state' in profile.rating
			? null
			: `Showing ${reviewItems.length} of ${profile.rating.count} review${profile.rating.count === 1 ? '' : 's'}`
	);

	$effect(() => {
		const next = nextLoadedReviews({
			profileId: reviewProfileId,
			items: reviewItems,
			nextProfileId: profile.id,
			server: profile.reviews,
			serverCursor: profile.reviewsNextCursor ?? null
		});
		if (!next) return;
		reviewProfileId = next.profileId;
		reviewItems = next.items;
		reviewCursor = next.cursor;
	});

	async function loadMoreReviews(): Promise<void> {
		if (!reviewCursor || loadingMoreReviews || previewMode) return;
		loadingMoreReviews = true;
		try {
			const response = await fetch(
				`/api/reviews/provider/${profile.id}?cursor=${encodeURIComponent(reviewCursor)}`
			);
			const json = (await response.json()) as {
				data?: PublicProfile['reviews'];
				meta?: { nextCursor?: string | null };
			};
			if (!response.ok || !json.data?.length) return;
			reviewItems = [...reviewItems, ...json.data];
			reviewCursor = json.meta?.nextCursor ?? null;
		} finally {
			loadingMoreReviews = false;
		}
	}

	let selectedPhotoIndex = $state(0);
	let photoDialog = $state<HTMLDialogElement>();
	let galleryTrigger = $state<HTMLButtonElement>();
	let touchStartX = 0;
	function openPhoto() {
		photoDialog?.showModal();
	}
	function closePhoto() {
		photoDialog?.close();
		galleryTrigger?.focus();
	}
	function stepPhoto(direction: number) {
		selectedPhotoIndex = (selectedPhotoIndex + direction + photos.length) % photos.length;
	}
	function onPhotoKeydown(event: KeyboardEvent) {
		if (event.key === 'ArrowLeft') stepPhoto(-1);
		if (event.key === 'ArrowRight') stepPhoto(1);
	}
	const failedPhotoIds = new SvelteSet<string>();
	let galleryProfileId = $state(untrack(() => profile.id));

	$effect(() => {
		if (profile.id === galleryProfileId) return;
		galleryProfileId = profile.id;
		selectedPhotoIndex = 0;
		failedPhotoIds.clear();
	});
	let contactVisible = $state(true);
	let stickyContactEnabled = $state(false);

	$effect(() => {
		if (typeof window === 'undefined') return;
		const mq = window.matchMedia('(max-width: 767px)');
		const sync = () => {
			stickyContactEnabled = mq.matches;
		};
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});

	const photos = $derived(profile.photos);
	const selectedPhoto = $derived(photos[selectedPhotoIndex] ?? photos[0]);
	const selectedPhotoFailed = $derived(
		selectedPhoto ? failedPhotoIds.has(selectedPhoto.id) : false
	);
	const profileInitials = $derived(displayNameInitials(profile.displayName));
	const heroPhotoAlt = $derived(
		selectedPhoto?.isPrimary
			? `Portrait of ${profile.displayName}`
			: `Photo of ${profile.displayName}`
	);

	function thumbAriaLabel(index: number): string {
		const selected = index === selectedPhotoIndex ? ', selected' : '';
		return `Show photo ${index + 1} of ${photos.length} for ${profile.displayName}${selected}`;
	}

	function markPhotoFailed(photoId: string): void {
		failedPhotoIds.add(photoId);
	}

	const callHref = $derived(resolveCallHref(profile.phone, previewMode));
	const messageHref = $derived(
		previewMode ? '#' : (actions?.message ?? `/messages/compose/${profile.id}`)
	);
	const reviewHref = $derived(
		previewMode ? '#' : (actions?.review ?? `/provider/${profile.id}/review`)
	);
	const reportHref = $derived(
		previewMode ? '#' : (actions?.report ?? `/provider/${profile.id}/report`)
	);
	const blockHref = $derived(
		previewMode ? '#' : (actions?.block ?? `/provider/${profile.id}/block`)
	);

	const ratingLabel = $derived(formatRatingLabel(profile.rating));
	const onlineLabel = $derived(formatOnlineStatus(profile.onlineStatus));
	const showActivityBadge = $derived(
		profile.badges.activeThisWeek &&
			profile.onlineStatus !== 'online' &&
			profile.onlineStatus !== 'today'
	);
	const responseLabel = $derived(formatResponseTime(profile.responseTime));
	const startingPrice = $derived(
		profile.services.length > 0
			? Math.min(...profile.services.map((service) => service.priceCents))
			: null
	);
	const showOnlineInStats = $derived(onlineLabel && !showActivityBadge && !availableNow);
	const phoneAsTextOnly = $derived(Boolean(callHref) && !previewMode);
	const phoneContactCopy = $derived(
		profile.phone
			? formatPhoneContactExplanation(
					profile.displayName.split(' ')[0] ?? profile.displayName,
					profile.phoneVisibleTo ?? 'all_visitors'
				)
			: null
	);
</script>

<article
	class="profile-view"
	class:hasDesktopContact={!readOnly && !previewMode && (showMessage || Boolean(callHref))}
	data-preview={previewMode ? 'true' : undefined}
	data-testid="profile-view"
>
	<div class="gallery" role="group" aria-label="Photos">
		{#if selectedPhoto && !selectedPhotoFailed}
			<button
				type="button"
				class="hero-trigger"
				bind:this={galleryTrigger}
				onclick={openPhoto}
				aria-label="Expand photo of {profile.displayName}"
			>
				<img
					class="hero"
					src={selectedPhoto.url}
					alt={heroPhotoAlt}
					data-testid="profile-hero-photo"
					use:detectImageError={() => markPhotoFailed(selectedPhoto.id)}
				/>
			</button>
		{:else}
			<div class="hero placeholder" data-testid="profile-photo-placeholder">
				<BrandMark variant="symbol" width={54} />
				<span class="placeholder-initials" aria-hidden="true">{profileInitials}</span>
				<span class="ph-label">No photo for {profile.displayName}</span>
			</div>
		{/if}
		{#if photos.length > 1}
			<ul class="gallery-thumbs" aria-label="Photo thumbnails">
				{#each photos as photo, index (photo.id)}
					<li>
						<button
							type="button"
							class="thumb"
							class:selected={index === selectedPhotoIndex}
							aria-label={thumbAriaLabel(index)}
							aria-current={index === selectedPhotoIndex ? 'true' : undefined}
							onclick={() => {
								selectedPhotoIndex = index;
							}}
						>
							{#if failedPhotoIds.has(photo.id)}
								<div class="thumb-placeholder" aria-hidden="true"></div>
							{:else}
								<img
									src={photo.url}
									alt={photo.isPrimary
										? `Portrait of ${profile.displayName}`
										: `${profile.displayName} photo ${index + 1}`}
									use:detectImageError={() => markPhotoFailed(photo.id)}
								/>
							{/if}
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</div>
	{#if photos.length > 0}
		<dialog
			class="photo-dialog"
			bind:this={photoDialog}
			onkeydown={onPhotoKeydown}
			onclose={() => galleryTrigger?.focus()}
			aria-label="Photos of {profile.displayName}"
		>
			<div class="photo-dialog__bar">
				<span>Photo {selectedPhotoIndex + 1} of {photos.length}</span><button
					type="button"
					onclick={closePhoto}
					aria-label="Close photos"
				>
					Close
				</button>
			</div>
			{#if selectedPhoto && !selectedPhotoFailed}<img
					src={selectedPhoto.url}
					alt={heroPhotoAlt}
					ontouchstart={(event) => (touchStartX = event.changedTouches[0]?.screenX ?? 0)}
					ontouchend={(event) => {
						const distance = (event.changedTouches[0]?.screenX ?? touchStartX) - touchStartX;
						if (Math.abs(distance) > 50 && photos.length > 1) stepPhoto(distance < 0 ? 1 : -1);
					}}
				/>{/if}
			{#if photos.length > 1}<div class="photo-dialog__controls">
					<button type="button" onclick={() => stepPhoto(-1)} aria-label="Previous photo">
						Previous
					</button><button type="button" onclick={() => stepPhoto(1)} aria-label="Next photo">
						Next
					</button>
				</div>{/if}
		</dialog>
	{/if}

	<div class="profile-content">
		<header class="profile-header">
			{#if primaryHeading}
				<h1 class="display page-title" data-testid="profile-name">{profile.displayName}</h1>
			{:else}
				<h2 class="display" data-testid="profile-name">{profile.displayName}</h2>
			{/if}

			<div class="badges" data-testid="profile-trust-badges">
				{#if profile.badges.identityVerified}
					<Badge kind="verified" plain={readOnly} />
				{/if}
				{#if showActivityBadge}
					<Badge kind="active-week" plain={readOnly} />
				{/if}
			</div>

			<p class="stats" data-testid="profile-stats">
				{#if 'state' in profile.rating}
					<span data-testid="profile-rating">No reviews yet</span>
				{:else}
					<span class="stars" aria-label="Rating {ratingLabel}" data-testid="profile-rating">
						<span aria-hidden="true">★</span> <strong>{ratingLabel}</strong>
					</span>
				{/if}
				{#if availableNow}
					<AvailabilityPill expiresAt={profile.availability.expiresAt ?? null} />
				{:else}
					<span class="away" data-testid="profile-availability-away">Away right now</span>
				{/if}
				{#if showOnlineInStats}
					<span data-testid="profile-online-status"><strong>{onlineLabel}</strong></span>
				{/if}
				{#if responseLabel}
					<span data-testid="profile-response-time">{responseLabel}</span>
				{/if}
				{#if profile.area}
					<span class="profile-location">
						<BrandIcon name="location" size={17} />
						{profile.area.name}
					</span>
				{/if}
			</p>
			{#if !readOnly && (showMessage || callHref)}
				<div class="inline-contact" use:observeVisibility={(visible) => (contactVisible = visible)}>
					{@render contact(false)}
				</div>
			{/if}
		</header>

		{#if actions && !previewMode && shareUrl}
			<ProfileSafetyActions {shareUrl} shareTitle={profile.displayName} {reportHref} {blockHref} />
		{/if}

		<section class="section" aria-labelledby="about-heading-{sectionKey}">
			<svelte:element this={sectionHeading} id="about-heading-{sectionKey}" class="title">
				About
			</svelte:element>
			<p data-testid="profile-intro">{profile.intro}</p>
		</section>

		{#if profile.services.length}
			<section class="section" aria-labelledby="services-heading-{sectionKey}">
				<svelte:element this={sectionHeading} id="services-heading-{sectionKey}" class="title">
					Services
				</svelte:element>
				<ul class="services" data-testid="profile-services">
					{#each profile.services as service (service.id)}
						<li>
							{#snippet serviceDetails()}
								<span class="service-details">
									<strong>{service.name}</strong>
									{#if service.description}
										<span class="service-description">{service.description}</span>
									{/if}
								</span>
								<span class="service-price">
									{formatRand(service.priceCents)} · {service.durationMinutes} min
								</span>
							{/snippet}
							{#if !previewMode && showMessage && actions}
								<div class="service-row">
									{@render serviceDetails()}
									<a
										class="service-question text-link"
										href={buildServiceMessageHref(profile.id, service.name)}
										data-message-draft-key={messageDraftKey}
									>
										Ask about this →
									</a>
								</div>
							{:else}
								<div class="service-row">{@render serviceDetails()}</div>
							{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/if}

		{#if profile.tags.length}
			<section class="section" aria-labelledby="tags-heading-{sectionKey}">
				<svelte:element this={sectionHeading} id="tags-heading-{sectionKey}" class="title">
					Specialties
				</svelte:element>
				<div class="tags" data-testid="profile-tags">
					{#each profile.tags as tag (tag.id)}
						<span class="tag label">{tag.name}</span>
					{/each}
				</div>
			</section>
		{/if}

		{#if profile.languages.length}
			<section class="section" aria-labelledby="languages-heading-{sectionKey}">
				<svelte:element this={sectionHeading} id="languages-heading-{sectionKey}" class="title">
					Languages
				</svelte:element>
				<p data-testid="profile-languages">{profile.languages.map((l) => l.name).join(', ')}</p>
			</section>
		{/if}

		{#if profile.phone}
			<section class="section" aria-labelledby="contact-heading-{sectionKey}">
				<svelte:element this={sectionHeading} id="contact-heading-{sectionKey}" class="title">
					Contact
				</svelte:element>
				{#if phoneContactCopy}
					<p class="contact-copy" data-testid="profile-phone-contact-copy">{phoneContactCopy}</p>
				{/if}
				<p class="phone-line" data-testid="profile-phone">
					Phone:
					{#if previewMode || phoneAsTextOnly}
						<strong class="phone-number">{formatPhoneForDisplay(profile.phone)}</strong>
					{:else}
						<a class="phone-link" href={callHref ?? `tel:${profile.phone}`}>
							<strong>{formatPhoneForDisplay(profile.phone)}</strong>
						</a>
					{/if}
				</p>
			</section>
		{/if}

		{#if reviewItems.length || (actions && !previewMode) || reviewCursor}
			{@const canWriteReview = reviewEligibility?.eligible ?? viewerIsAnonymous}
			<section class="section" aria-labelledby="reviews-heading-{sectionKey}">
				<svelte:element this={sectionHeading} id="reviews-heading-{sectionKey}" class="title">
					Reviews
				</svelte:element>
				{#if reviewProgress}
					<p class="review-progress" data-testid="profile-reviews-progress">{reviewProgress}</p>
				{/if}
				{#if reviewItems.length === 0}
					<p class="muted">No reviews yet.</p>
				{/if}
				{#if actions && !previewMode}
					{#if canWriteReview}
						<div class="review-cta">
							<Button href={reviewHref} variant="secondary">Write a review</Button>
						</div>
					{:else if reviewEligibility?.reason?.includes('already')}
						<p class="muted" data-testid="profile-review-ineligible">{reviewEligibility.reason}</p>
					{:else}
						<p class="muted" data-testid="profile-review-ineligible">
							{reviewEligibility?.reason ??
								"You can review after you've been in contact for a day."}
							{#if showMessage}<a class="text-link" href={messageHref}>
									Message {profile.displayName}
								</a>{/if}
						</p>
					{/if}
				{/if}
				<ul class="reviews" data-testid="profile-reviews">
					{#each reviewItems as review (review.id)}
						<li class="review-item" data-testid="profile-review-item">
							<div class="review-meta">
								<span class="review-name" data-testid="profile-review-name">
									{review.reviewerName}
								</span>
								<span class="stars" aria-label="{review.rating} out of 5 stars">
									{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
								</span>
							</div>
							<p class="review-body">{review.body}</p>
							<p class="review-foot">
								<span class="review-date" data-testid="profile-review-date">
									{review.dateLabel}
								</span>
								{#if review.isEdited}
									<span class="review-edited" data-testid="profile-review-edited">edited</span>
								{/if}
							</p>
							{#if review.providerReply}
								<div class="review-reply" data-testid="profile-review-reply">
									<p class="review-reply-label">Provider reply</p>
									<p>{review.providerReply.body}</p>
								</div>
							{/if}
						</li>
					{/each}
				</ul>
				{#if reviewCursor && !previewMode}
					<Button
						type="button"
						variant="secondary"
						disabled={loadingMoreReviews}
						testId="profile-reviews-load-more"
						onclick={() => void loadMoreReviews()}
					>
						{loadingMoreReviews ? 'Loading…' : 'Load more reviews'}
					</Button>
				{/if}
			</section>
		{/if}
	</div>
	{#if !readOnly && !previewMode && (showMessage || callHref)}
		<aside class="desktop-contact" aria-label="Contact {profile.displayName}">
			<h2 class="title">Contact {profile.displayName}</h2>
			{#if startingPrice !== null}<p class="contact-price">From {formatRand(startingPrice)}</p>{/if}
			{#if responseLabel}<p class="muted">{responseLabel}</p>{/if}
			{@render contact(false)}
		</aside>
	{/if}
	{#if stickyContactEnabled && !readOnly && !previewMode && (showMessage || callHref)}
		{@render contact(true)}
	{/if}
</article>

{#snippet contact(floating: boolean)}
	<ProfileContactBar
		{messageHref}
		{callHref}
		displayName={profile.displayName}
		{showMessage}
		providerProfileId={profile.id}
		{previewMode}
		{floating}
		docked={!contactVisible}
		{messageDraftKey}
		{availableNow}
		photoUrl={profile.photos[0]?.url ?? null}
	/>
{/snippet}

<style>
	.desktop-contact {
		display: none;
	}
	@media (min-width: 960px) {
		.profile-view:not([data-preview]) {
			display: grid;
			grid-template-columns: minmax(0, 28rem) minmax(0, 1fr);
			gap: var(--space-lg);
			align-items: start;
		}
		.profile-view.hasDesktopContact:not([data-preview]) {
			grid-template-columns: minmax(0, clamp(19rem, 30vw, 25rem)) minmax(0, 1fr) minmax(
					15rem,
					17rem
				);
		}
		.profile-view:not([data-preview]) .gallery {
			grid-column: 1;
			grid-row: 1;
			padding: 0;
		}
		.profile-view:not([data-preview]) .gallery .hero {
			aspect-ratio: 4 / 5;
			object-position: center 25%;
		}
		.profile-view:not([data-preview]) .profile-content {
			grid-column: 2;
			grid-row: 1;
		}
		.profile-view.hasDesktopContact:not([data-preview]) .desktop-contact {
			grid-column: 3;
			grid-row: 1;
		}
		.profile-view.hasDesktopContact .inline-contact {
			display: none;
		}
		.desktop-contact {
			position: sticky;
			top: 96px;
			display: grid;
			gap: var(--space-md);
			padding: var(--space-lg);
			background: var(--color-paper);
			border-radius: var(--radius-lg);
			box-shadow: var(--shadow-ambient-rest);
		}
		.desktop-contact :global(.sticky-cta) {
			flex-direction: column;
		}
		.desktop-contact :global(.sticky-cta .btn) {
			width: 100%;
		}
		.contact-price {
			margin: 0;
			font-weight: 700;
		}
		.profile-content {
			min-width: 0;
		}
	}

	.profile-view[data-preview='true'] {
		background: var(--color-paper);
		border-radius: var(--radius-lg);
		overflow: hidden;
		box-shadow: var(--shadow-ambient-rest);
	}
	.inline-contact {
		margin-top: var(--space-md);
	}
	.gallery {
		padding: 0 var(--space-lg);
	}
	.gallery .hero {
		width: 100%;
		aspect-ratio: 16 / 10;
		object-fit: cover;
		display: block;
		background: var(--color-blush);
		border-radius: var(--radius-lg);
	}
	.hero-trigger {
		display: block;
		width: 100%;
		padding: 0;
		border: 0;
		border-radius: var(--radius-lg);
		background: transparent;
		cursor: zoom-in;
	}
	.hero-trigger:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 3px;
	}
	.photo-dialog {
		position: fixed;
		inset: 0;
		max-width: 100vw;
		max-height: 100dvh;
		width: 100vw;
		height: 100dvh;
		padding: var(--space-md);
		border: 0;
		background: var(--color-ink);
		color: var(--color-paper);
	}
	.photo-dialog::backdrop {
		background: rgb(0 0 0 / 85%);
	}
	.photo-dialog img {
		display: block;
		max-width: 100%;
		max-height: calc(100dvh - 9rem);
		margin: auto;
		object-fit: contain;
	}
	.photo-dialog__bar,
	.photo-dialog__controls {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-md);
	}
	.photo-dialog button {
		min-height: 44px;
		padding: 0 var(--space-md);
		border: 1px solid var(--color-paper);
		border-radius: var(--radius-pill);
		background: transparent;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}
	.gallery .hero.placeholder {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-sm);
		color: var(--color-stone);
	}
	.ph-label {
		font-size: 0.875rem;
	}
	.gallery-thumbs {
		display: flex;
		gap: var(--space-sm);
		margin: var(--space-sm) 0 0;
		padding: 0;
		list-style: none;
		overflow-x: auto;
	}
	.gallery-thumbs li {
		flex: 0 0 auto;
	}
	@media (max-width: 767px) {
		.profile-view {
			padding-bottom: calc(4.5rem + env(safe-area-inset-bottom, 0px));
		}
	}
	.thumb {
		width: 72px;
		height: 72px;
		padding: 0;
		border: 2px solid transparent;
		border-radius: var(--radius-sm);
		overflow: hidden;
		flex-shrink: 0;
		cursor: pointer;
		background: var(--color-blush);
	}
	.thumb:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.thumb.selected {
		border-color: var(--color-peach-deep);
	}
	.thumb img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	.thumb-placeholder {
		width: 100%;
		height: 100%;
		background: var(--color-blush);
	}
	.profile-header {
		padding: var(--space-lg);
		display: grid;
		gap: var(--space-sm);
	}
	.badges {
		position: relative;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.stats {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-md);
		color: var(--color-stone);
		font-size: 0.9375rem;
		margin: 0;
		align-items: center;
	}
	.stats strong {
		color: var(--color-ink);
	}
	.badges > :global(.badge-wrap) {
		position: static;
	}

	.profile-location,
	.stars {
		display: inline-flex;
		align-items: center;
		gap: var(--space-xs);
		color: var(--color-peach-deep);
	}
	/* Rules align with the text column rather than overhanging it (M-15). */
	.section {
		margin: 0 var(--space-lg);
		padding: var(--space-lg) 0;
		border-top: 1px solid var(--color-divider);
	}
	.muted {
		color: var(--color-stone);
	}
	.review-cta {
		margin: var(--space-sm) 0 var(--space-md);
	}
	.away {
		color: var(--color-stone);
	}
	.section .title {
		font-family: var(--font-body-family);
		font-weight: 600;
		font-size: 1rem;
		margin: 0 0 var(--space-sm);
	}
	.section p {
		max-width: 70ch;
		margin: 0;
	}
	.services,
	.reviews {
		margin: 0;
		padding-left: 0;
		list-style: none;
		display: grid;
		gap: var(--space-md);
	}
	.services li,
	.service-row {
		display: grid;
		gap: 2px;
	}
	.service-row {
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: var(--space-xs) var(--space-md);
		min-height: 44px;
		color: var(--color-ink);
	}
	.service-question {
		grid-column: 1 / -1;
		justify-self: end;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		white-space: nowrap;
	}
	.service-details {
		display: grid;
		gap: 2px;
	}
	.service-description {
		color: var(--color-stone);
		font-size: 0.875rem;
	}
	.service-price {
		color: var(--color-stone);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-sm);
	}
	.tag {
		background: var(--color-blush);
		padding: 6px 12px;
		border-radius: var(--radius-pill);
	}
	.review-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-sm);
		margin: 0 0 var(--space-xs);
	}
	.review-item {
		padding-bottom: var(--space-md);
		border-bottom: 1px solid var(--color-divider);
	}
	.review-item:last-child {
		border-bottom: none;
		padding-bottom: 0;
	}
	.review-name {
		font-weight: 600;
	}
	.review-body {
		margin: 0;
		color: var(--color-stone);
	}
	.review-foot {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		margin: var(--space-xs) 0 0;
		color: var(--color-stone);
		font-size: 0.875rem;
	}
	.review-date {
		margin: 0;
	}
	.review-edited {
		font-style: italic;
	}
	.review-reply {
		margin-top: var(--space-sm);
		padding: var(--space-sm) var(--space-md);
		background: var(--color-blush);
		border-radius: var(--radius-sm);
	}
	.review-reply-label {
		margin: 0 0 var(--space-xs);
		font-size: 0.8125rem;
		font-weight: 600;
		color: var(--color-pine);
	}
	.review-reply p:last-child {
		margin: 0;
		color: var(--color-stone);
	}
	.contact-copy {
		margin: 0 0 var(--space-sm);
		color: var(--color-stone);
	}
	.phone-line {
		margin: 0;
		color: var(--color-stone);
	}
	.phone-link {
		color: inherit;
		text-decoration: none;
	}
	.phone-link strong,
	.phone-number {
		color: var(--color-ink);
		font-variant-numeric: tabular-nums;
	}
	.phone-link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: 4px;
	}
</style>
