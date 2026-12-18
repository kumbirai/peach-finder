<script lang="ts">
	import { SUPPORT_EMAIL } from '$lib/seo/site';

	let { data }: { data: { version: string } } = $props();
</script>

<svelte:head>
	<title>Terms of Service — Peach Finder</title>
	<meta name="description" content="The rules for using Peach Finder as a seeker or provider." />
</svelte:head>

<main class="page" data-testid="terms-of-service-page">
	<header class="intro">
		<h1 class="display">Terms of Service</h1>
		<p class="lede label">Version {data.version}</p>
		<p class="lede">
			These terms describe what you can expect from Peach Finder and what we expect from you. By
			creating an account you agree to this version.
		</p>
	</header>

	<section class="section" aria-labelledby="terms-service-heading">
		<h2 id="terms-service-heading" class="title">What Peach Finder is</h2>
		<p class="body copy">
			Peach Finder helps seekers discover independent massage therapists and contact them directly.
			We are a discovery and messaging platform — not a booking system, employer, or payment
			processor for the massage session itself.
		</p>
	</section>

	<section class="section" aria-labelledby="terms-conduct-heading">
		<h2 id="terms-conduct-heading" class="title">Your responsibilities</h2>
		<p class="body copy">
			You must provide accurate account information, keep your login secure, treat other people
			respectfully, and follow applicable law. Providers are responsible for the services they offer
			and for any arrangements made off-platform.
		</p>
	</section>

	<section class="section" aria-labelledby="terms-listing-heading">
		<h2 id="terms-listing-heading" class="title">Provider listings and billing</h2>
		<p class="body copy">
			A provider's listing is free for an introductory period, then billed monthly at the price
			shown on the billing page before you pay. If a payment fails there is a grace period while
			your listing stays live; if it is still unpaid afterwards your profile is hidden from search,
			with everything you built kept. Paying republishes it straight away, with no review step.
		</p>
	</section>

	<section class="section" aria-labelledby="terms-reviews-heading">
		<h2 id="terms-reviews-heading" class="title">Reviews</h2>
		<p class="body copy">
			Seekers can review a provider after they have been in contact for at least a day. Reviews must
			describe a real experience. Providers may post one public reply to each review.
		</p>
	</section>

	<section class="section" aria-labelledby="terms-moderation-heading">
		<h2 id="terms-moderation-heading" class="title">Reports and moderation</h2>
		<p class="body copy">
			Anyone can report a profile, photo, review or conversation. Our safety team reviews every
			report and may remove content, hide a profile, revoke a badge or suspend an account. When we
			act, we tell the affected person why.
		</p>
	</section>

	<section class="section" aria-labelledby="terms-disputes-heading">
		<h2 id="terms-disputes-heading" class="title">Disagreements</h2>
		<p class="body copy">
			Sessions, prices and payments for massage are agreed directly between seekers and providers,
			so disagreements about a session are between them. Moderation and billing notices always
			explain what we decided and why.
		</p>
	</section>

	<section class="section" aria-labelledby="terms-changes-heading">
		<h2 id="terms-changes-heading" class="title">Changes</h2>
		<p class="body copy">
			We may update these terms. When we do, we will publish a new version and may ask you to accept
			it before continuing to use certain features.
		</p>
	</section>

	<section class="section" aria-labelledby="terms-contact-heading">
		<h2 id="terms-contact-heading" class="title">Contact</h2>
		<p class="body copy">
			Questions about these terms: email
			<a class="text-link" href="mailto:{SUPPORT_EMAIL}" data-testid="terms-support-email"
				>{SUPPORT_EMAIL}</a
			>.
		</p>
	</section>
</main>

<style>
	.page {
		max-width: 42rem;
		margin: 0 auto;
		padding: var(--space-xl) var(--space-md) calc(6rem + env(safe-area-inset-bottom, 0px));
		display: grid;
		gap: var(--space-xl);
	}
	.intro {
		display: grid;
		gap: var(--space-sm);
	}
	.lede {
		margin: 0;
		color: var(--color-stone);
		max-width: 60ch;
	}
	.section {
		display: grid;
		gap: var(--space-md);
		padding-top: var(--space-lg);
		border-top: 1px solid var(--color-divider);
	}
	.section .title {
		font-family: var(--font-body-family);
		font-weight: 600;
		font-size: 1rem;
		margin: 0;
	}
	.copy {
		margin: 0;
		color: var(--color-stone);
		max-width: 70ch;
	}
	.text-link {
		color: var(--color-peach-deep);
	}
	.text-link:focus-visible {
		outline: 2px solid var(--color-peach-deep);
		outline-offset: 2px;
		border-radius: var(--radius-pill);
	}
</style>
