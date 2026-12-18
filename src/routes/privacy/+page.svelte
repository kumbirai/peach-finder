<script lang="ts">
	import { SUPPORT_EMAIL } from '$lib/seo/site';

	let { data }: { data: { version: string } } = $props();
</script>

<svelte:head>
	<title>Privacy Policy — Peach Finder</title>
	<meta
		name="description"
		content="How Peach Finder collects, uses, and protects your personal information."
	/>
</svelte:head>

<main class="page" data-testid="privacy-policy-page">
	<header class="intro">
		<h1 class="display">Privacy Policy</h1>
		<p class="lede label">Version {data.version}</p>
		<p class="lede">
			This plain-language summary explains how Peach Finder handles your information. It is not
			legal advice — your statutory rights under POPIA still apply.
		</p>
	</header>

	<section class="section" aria-labelledby="privacy-collect-heading">
		<h2 id="privacy-collect-heading" class="title">What we collect</h2>
		<p class="body copy">
			We collect what you give us to use the service: your account email, display name, and (for
			providers) a verified mobile number and the profile details you choose to publish. We also
			store messages you send through Peach Finder and basic usage signals needed to run search and
			analytics fairly.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-location-heading">
		<h2 id="privacy-location-heading" class="title">Location</h2>
		<p class="body copy">
			Providers choose a general service area — we never collect or show a street address. When you
			use "Near me", your device location is used only to sort that search and is not stored on our
			servers.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-phone-heading">
		<h2 id="privacy-phone-heading" class="title">Phone numbers</h2>
		<p class="body copy">
			A provider's phone number is hidden unless they turn it on, and when it is off it is never
			sent to your browser at all.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-identity-heading">
		<h2 id="privacy-identity-heading" class="title">Identity documents</h2>
		<p class="body copy">
			Providers who verify their identity upload an ID photo and a selfie. These are kept separately
			from profile photos, seen only by our review team, never shown in the product, and deleted
			within 90 days of the decision. We keep the decision, its date and who made it.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-use-heading">
		<h2 id="privacy-use-heading" class="title">How we use it</h2>
		<p class="body copy">
			We use your information to operate Peach Finder: authenticate you, show provider profiles,
			deliver messages and notifications, prevent abuse, and improve the platform in aggregate. Our
			team reads a conversation only when it has been reported to us. We do not sell your personal
			information.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-sharing-heading">
		<h2 id="privacy-sharing-heading" class="title">Who we share it with</h2>
		<p class="body copy">
			Card payments are handled by our payment partner on their own secure page — card details never
			pass through Peach Finder. We use service providers to send email and to host the platform;
			they process data only on our instructions.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-retention-heading">
		<h2 id="privacy-retention-heading" class="title">How long we keep it</h2>
		<p class="body copy">
			Messages are kept while both people have an account, because they are the record of a booking;
			conversations with no activity for 24 months are deleted. Moderation and audit records are
			kept for 24 months.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-deletion-heading">
		<h2 id="privacy-deletion-heading" class="title">When you delete your account</h2>
		<p class="body copy">
			Your profile leaves search immediately. Within 30 days your personal data is deleted or
			irreversibly anonymised. Messages stay visible to the other person, shown as from a "Deleted
			account", and reviews you wrote stay as "Former user". We keep billing and tax records, and
			moderation records where a report or enforcement action exists, because the law or platform
			safety requires it — without your name or contact details.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-rights-heading">
		<h2 id="privacy-rights-heading" class="title">Your rights</h2>
		<p class="body copy">
			Under the Protection of Personal Information Act (POPIA) you may ask to see the personal
			information we hold about you, have it corrected or deleted, and object to how it is used. You
			can update your details, notification choices and blocked people, or delete your account, from
			your Account page at any time. If you are unhappy with how we handle your information, you may
			complain to the Information Regulator of South Africa.
		</p>
	</section>

	<section class="section" aria-labelledby="privacy-contact-heading">
		<h2 id="privacy-contact-heading" class="title">Contact us</h2>
		<p class="body copy">
			Questions about this policy or your personal information: email
			<a class="text-link" href="mailto:{SUPPORT_EMAIL}" data-testid="privacy-support-email"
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
