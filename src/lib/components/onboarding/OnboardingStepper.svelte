<script lang="ts">
	import { tick } from 'svelte';

	import {
		ONBOARDING_STEP_LABELS as STEP_LABELS,
		type OnboardingStep
	} from '$lib/onboarding-steps';

	let {
		steps,
		currentStep,
		onSelect
	}: {
		steps: Array<{ step: OnboardingStep; complete: boolean }>;
		currentStep: OnboardingStep;
		onSelect: (step: OnboardingStep) => void;
	} = $props();
	const stepNumber = $derived(steps.findIndex((item) => item.step === currentStep) + 1);
	const currentLabel = $derived(STEP_LABELS[currentStep]);
	let stepperEl = $state<HTMLElement>();

	$effect(() => {
		void currentStep;
		void tick().then(() => {
			stepperEl?.querySelector('[aria-current="step"]')?.scrollIntoView({
				block: 'nearest',
				inline: 'nearest'
			});
		});
	});
</script>

<div class="step-navigation">
	<p class="step-count label">Step {stepNumber} of {steps.length}: {currentLabel}</p>
	<details class="step-menu">
		<summary>All steps</summary>
		<nav aria-label="Profile setup checklist">
			{@render stepButtons()}
		</nav>
	</details>
	<nav class="stepper" aria-label="Profile setup checklist" bind:this={stepperEl}>
		{@render stepButtons()}
	</nav>
</div>

{#snippet stepButtons()}
	{#each steps as item, index (item.step)}
		<button
			type="button"
			class="stepper-step"
			data-done={item.complete}
			aria-current={item.step === currentStep ? 'step' : undefined}
			onclick={() => onSelect(item.step)}
		>
			<span class="stepper-step__index" aria-hidden="true">{index + 1}</span>
			<span>{STEP_LABELS[item.step]}</span>
		</button>
	{/each}
{/snippet}

<style>
	.step-navigation {
		min-inline-size: 0;
	}
	.stepper {
		display: flex;
		flex-direction: row;
		gap: var(--space-sm);
		overflow-x: auto;
		padding: var(--space-xs);
		min-inline-size: 0;
	}
	.step-count {
		margin: 0 0 var(--space-xs);
	}
	.step-menu {
		display: block;
	}
	.stepper {
		display: none;
	}
	.step-menu summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		cursor: pointer;
	}
	.step-menu nav {
		display: grid;
		gap: var(--space-xs);
	}
	@media (min-width: 768px) {
		.step-count {
			display: none;
		}
		.step-menu {
			display: none;
		}
		.stepper {
			display: flex;
		}
		.step-navigation {
			flex-shrink: 0;
			position: sticky;
			top: 88px;
		}
		.stepper {
			flex-direction: column;
			width: 220px;
			flex-shrink: 0;
		}
	}
	.stepper-step {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		background: none;
		border: none;
		padding: 10px 12px;
		border-radius: var(--radius-md);
		cursor: pointer;
		text-align: left;
		font-family: var(--font-body-family);
		font-size: 0.9375rem;
		color: var(--color-stone);
		white-space: nowrap;
		flex-shrink: 0;
		min-height: 44px;
	}
	.stepper-step:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
	}
	.stepper-step[aria-current='step'] {
		background: var(--color-blush);
		color: var(--color-ink);
		font-weight: 600;
	}
	.stepper-step__index {
		width: 22px;
		height: 22px;
		border-radius: 50%;
		border: 1.5px solid var(--color-stone);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		font-size: 0.75rem;
		font-weight: 700;
		flex-shrink: 0;
		color: var(--color-stone);
	}
	.stepper-step[data-done='true'] .stepper-step__index {
		background: var(--color-pine);
		border-color: var(--color-pine);
		color: var(--color-paper);
	}
	.stepper-step[aria-current='step'] .stepper-step__index {
		border-color: var(--color-peach-deep);
		color: var(--color-peach-deep);
	}
</style>
