<script lang="ts">
	import BrandMark from './BrandMark.svelte';

	let { title, showSignOut = true }: { title?: string; showSignOut?: boolean } = $props();
</script>

<header class="strip" data-admin-ink-strip>
	<a class="mark" href="/admin">
		{#if title}
			{title}
		{:else}
			<BrandMark variant="reversed" width={130} alt="Peach Finder" />
			<span>Admin</span>
		{/if}
	</a>
	{#if showSignOut}
		<form method="POST" action="/api/identity/logout?returnTo=/admin/login">
			<button type="submit" class="sign-out">Sign out</button>
		</form>
	{/if}
</header>

<style>
	.strip {
		background: var(--color-ink);
		color: var(--color-paper);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-md);
		padding: 10px var(--space-lg);
		font-family: var(--font-label-family);
		font-size: 0.8125rem;
		font-weight: 600;
		letter-spacing: 0.02em;
	}

	.mark {
		color: var(--color-paper);
		text-decoration: none;
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		gap: var(--space-sm);
	}
	.mark:focus-visible {
		outline: 2px solid var(--color-paper);
		outline-offset: 2px;
	}

	.strip form {
		margin: 0;
	}
	.sign-out {
		min-height: 44px;
		padding: 0 var(--space-sm);
		border: none;
		background: transparent;
		color: var(--color-paper);
		font: inherit;
		text-decoration: underline;
		text-underline-offset: 0.2em;
		cursor: pointer;
	}
	.sign-out:focus-visible {
		outline: 2px solid var(--color-paper);
		outline-offset: 2px;
	}
</style>
