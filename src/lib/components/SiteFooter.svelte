<script lang="ts">
	import BrandMark from './BrandMark.svelte';
	import LegalDocumentLinks from '$lib/components/LegalDocumentLinks.svelte';
	import { areaLandingPath, SUPPORT_EMAIL } from '$lib/seo/site';
	import type { FooterVariant } from '$lib/navigation';
	import { SAFETY_FOOTER_LABEL, SAFETY_PAGE_PATH } from '$lib/trust-badges';

	let {
		browseAreas = [],
		variant = 'full'
	}: {
		browseAreas?: Array<{ slug: string; name: string }>;
		variant?: FooterVariant;
	} = $props();

	const showBrowseAreas = $derived(variant === 'full' && browseAreas.length > 0);
	const showSafetyLink = $derived(variant !== 'minimal');
</script>

<footer
	class="site-footer"
	class:site-footer--compact={variant === 'compact'}
	class:site-footer--minimal={variant === 'minimal'}
	data-testid="site-footer"
	data-footer-variant={variant}
>
	{#if variant === 'full'}
		<a class="footer-brand" href="/" aria-label="Peach Finder home"><BrandMark width={146} alt="Peach Finder" /></a>
	{/if}
	{#if showBrowseAreas}
		<nav
			class="browse-areas"
			aria-label="Browse massage therapists by area"
			data-testid="footer-browse-areas"
		>
			<h2 class="browse-areas__title label">Browse by area</h2>
			<ul class="browse-areas__list">
				{#each browseAreas as area (area.slug)}
					<li>
						<a class="footer-link" href={areaLandingPath(area.slug)}>{area.name}</a>
					</li>
				{/each}
			</ul>
		</nav>
	{/if}
	<nav class="footer-nav" aria-label="Site">
		{#if showSafetyLink}
			<a class="footer-link" href={SAFETY_PAGE_PATH} data-testid="footer-safety-link">
				{SAFETY_FOOTER_LABEL}
			</a>
		{/if}
		<a class="footer-link" href="mailto:{SUPPORT_EMAIL}" data-testid="footer-support-email">
			{SUPPORT_EMAIL}
		</a>
		<LegalDocumentLinks />
	</nav>
</footer>

<style>
	.site-footer {
		margin-top: auto;
		padding: var(--space-lg) var(--space-md)
			calc(var(--space-xl) + env(safe-area-inset-bottom, 0px));
		border-top: 1px solid var(--color-divider);
		background: var(--color-cream);
		display: grid;
		gap: var(--space-lg);
	}
	.footer-brand {
		justify-self: center;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
	}
	.browse-areas {
		max-width: 56rem;
		margin: 0 auto;
		width: 100%;
	}
	.browse-areas__title {
		margin: 0 0 var(--space-sm);
		color: var(--color-stone);
		text-align: center;
	}
	.browse-areas__list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-xs) var(--space-sm);
	}
	.footer-nav {
		max-width: 56rem;
		margin: 0 auto;
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		align-items: center;
		gap: var(--space-sm);
	}
	.footer-link {
		font-family: var(--font-label-family);
		font-size: var(--font-label-size);
		font-weight: var(--font-label-weight);
		letter-spacing: var(--font-label-letter-spacing);
		color: var(--color-peach-deep);
		text-decoration: none;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		padding: 0 var(--space-sm);
	}
	.footer-link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: var(--radius-pill);
	}
	.footer-link:hover {
		text-decoration: underline;
	}
	.site-footer--compact,
	.site-footer--minimal {
		gap: var(--space-sm);
		padding-top: var(--space-md);
	}
	.site-footer--minimal {
		border-top-color: transparent;
		background: transparent;
	}
</style>
