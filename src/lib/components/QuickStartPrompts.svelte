<script lang="ts">
	import {
		SEEKER_QUICK_START_PROMPTS,
		insertQuickStartText,
		type QuickStartPrompt
	} from '$lib/messaging/quick-start-prompts';

	const VISIBLE_COUNT = 1;

	let {
		composerText = '',
		onSelect,
		prompts = SEEKER_QUICK_START_PROMPTS
	}: {
		composerText?: string;
		onSelect: (nextText: string) => void;
		prompts?: readonly QuickStartPrompt[];
	} = $props();

	let showAllPrompts = $state(false);

	const visiblePrompts = $derived(
		showAllPrompts ? prompts : prompts.slice(0, VISIBLE_COUNT)
	);
	const hiddenCount = $derived(Math.max(0, prompts.length - VISIBLE_COUNT));

	function selectPrompt(prompt: QuickStartPrompt): void {
		onSelect(insertQuickStartText(composerText, prompt.text));
	}
</script>

<div class="quick-replies-wrap">
	<div
		class="quick-replies"
		class:quick-replies--expanded={showAllPrompts}
		role="group"
		aria-label="Quick-start prompts"
	>
		{#each visiblePrompts as prompt (prompt.text)}
			<button
				type="button"
				class="quick-reply"
				onclick={() => selectPrompt(prompt)}
				onfocus={(event) => {
					if (!showAllPrompts) return;
					event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' });
				}}
			>
				{prompt.label}
			</button>
		{/each}
	</div>
	{#if hiddenCount > 0 && !showAllPrompts}
		<button
			type="button"
			class="more-prompts"
			aria-expanded="false"
			data-testid="quick-start-more-prompts"
			onclick={() => {
				showAllPrompts = true;
			}}
		>
			More prompts ({hiddenCount})
		</button>
	{:else if showAllPrompts && prompts.length > VISIBLE_COUNT}
		<button
			type="button"
			class="more-prompts"
			aria-expanded="true"
			onclick={() => {
				showAllPrompts = false;
			}}
		>
			Fewer prompts
		</button>
	{/if}
</div>

<style>
	.quick-replies-wrap {
		display: grid;
		gap: var(--space-xs);
	}
	.quick-replies {
		display: flex;
		flex-wrap: nowrap;
		gap: var(--space-sm);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x proximity;
		padding: 2px 2px var(--space-sm);
		scrollbar-width: none;
	}
	.quick-replies--expanded {
		flex-wrap: wrap;
		overflow: visible;
	}
	.quick-replies::-webkit-scrollbar {
		display: none;
	}
	.quick-reply {
		flex-shrink: 0;
		scroll-snap-align: start;
		white-space: nowrap;
		background: var(--color-blush);
		color: var(--color-pine);
		border: none;
		border-radius: var(--radius-pill);
		padding: 8px 14px;
		font-family: var(--font-label-family);
		font-size: 0.8125rem;
		font-weight: 600;
		cursor: pointer;
		min-height: 44px;
		transition: background var(--motion-duration-fast) var(--motion-ease-out-expo);
	}
	.more-prompts {
		justify-self: start;
		border: none;
		background: transparent;
		color: var(--color-peach-deep);
		font-family: var(--font-body-family);
		font-weight: 600;
		font-size: 0.875rem;
		cursor: pointer;
		min-height: 44px;
		padding: 0 var(--space-xs);
	}
	.quick-reply:focus-visible,
	.more-prompts:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	@media (prefers-reduced-motion: reduce) {
		.quick-reply {
			transition: none;
		}
	}
</style>