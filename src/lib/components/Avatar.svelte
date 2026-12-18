<script lang="ts">
	import { displayNameInitials } from '$lib/profile-display';

	/** A person's photo, or their initials on blush when there is none (M-19). Decorative. */
	let {
		name,
		photoUrl = null,
		size = 40
	}: {
		name: string;
		photoUrl?: string | null;
		size?: number;
	} = $props();

	let failedUrl = $state<string | null>(null);
	const showPhoto = $derived(Boolean(photoUrl) && failedUrl !== photoUrl);
</script>

<span class="avatar" style:--avatar-size={`${size}px`} aria-hidden="true">
	{#if showPhoto && photoUrl}
		<img src={photoUrl} alt="" loading="lazy" onerror={() => (failedUrl = photoUrl)} />
	{:else}
		<span class="initials">{displayNameInitials(name)}</span>
	{/if}
</span>

<style>
	.avatar {
		flex: none;
		display: inline-grid;
		place-items: center;
		width: var(--avatar-size);
		height: var(--avatar-size);
		overflow: hidden;
		border-radius: 50%;
		background: var(--color-blush);
		color: var(--color-ink);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.initials {
		font-family: var(--font-display-family);
		font-size: calc(var(--avatar-size) * 0.4);
		font-weight: var(--font-display-weight);
		line-height: 1;
	}
</style>
