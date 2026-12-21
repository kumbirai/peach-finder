<script lang="ts">
	import type { AreaLandingFaq } from '$lib/seo/area-landing-content';

	let {
		areaName,
		faqs,
		safetyHref = '/safety'
	}: {
		areaName: string;
		faqs: AreaLandingFaq[];
		safetyHref?: string;
	} = $props();
</script>

{#if faqs.length > 0}
	<section class="faq" aria-labelledby="area-faq-heading">
		<h2 class="section-title" id="area-faq-heading">
			Common questions about massage in {areaName}
		</h2>
		<dl class="faq-list">
			{#each faqs as faq (faq.question)}
				<div class="faq-item">
					<dt class="faq-question">{faq.question}</dt>
					<dd class="faq-answer">
						{#if faq.answer.includes('Safety page')}
							{faq.answer.split('Safety page')[0]}
							<a href={safetyHref}>Safety page</a>
							{faq.answer.split('Safety page')[1] ?? ''}
						{:else}
							{faq.answer}
						{/if}
					</dd>
				</div>
			{/each}
		</dl>
	</section>
{/if}

<style>
	.faq {
		display: grid;
		gap: var(--space-md);
		padding-top: var(--space-lg);
		border-top: 1px solid var(--color-divider);
	}
	.section-title {
		margin: 0;
		font-family: var(--font-display-family);
		font-size: 1.25rem;
		font-weight: 600;
		color: var(--color-ink);
	}
	.faq-list {
		margin: 0;
		display: grid;
		gap: var(--space-md);
	}
	.faq-item {
		margin: 0;
		display: grid;
		gap: var(--space-xs);
	}
	.faq-question {
		margin: 0;
		font-weight: 600;
		color: var(--color-ink);
	}
	.faq-answer {
		margin: 0;
		color: var(--color-stone);
		line-height: 1.55;
		max-width: 42rem;
	}
	.faq-answer a {
		color: var(--color-pine);
	}
</style>
