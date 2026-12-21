/**
 * Area landing copy for SEO/AEO. V1: in-repo map keyed by gazetteer slug.
 * Later: replace with admin-editable fields on platform_configuration.area.
 */

export type AreaLandingFaq = {
	question: string;
	/** Plain text for JSON-LD and visible answers (no HTML). */
	answer: string;
};

export type AreaLandingContentInput = {
	slug: string;
	name: string;
};

/** Unique intro copy per seeded metro; unknown slugs use {@link buildDefaultAreaLandingIntro}. */
const INTRO_BY_SLUG: Record<string, string> = {
	johannesburg:
		'Johannesburg has hundreds of independent massage therapists across the metro. On Peach Finder you can narrow by suburb, see who is available now, and message a therapist directly to agree time and venue — there is no salon calendar in the middle.',
	sandton:
		'Sandton draws therapists who work with office-hours and evening clients around the financial district. Compare verified profiles, turn on Available now when you want someone free today, and message to book an incall session.',
	rosebank:
		'Rosebank sits between key northern suburbs, so many therapists list here for convenient incall access. Browse profiles with ratings and service tags, filter for availability, and arrange your session through private in-app messaging.',
	pretoria:
		'In Pretoria you will find independent therapists across the capital and surrounds. Peach Finder focuses on massage-only listings so you can compare techniques, trust signals, and live availability before you message someone.',
	'cape-town':
		'Cape Town therapists serve locals and visitors across the peninsula. Search by neighbourhood, check who is marked available now, read full profiles with pricing hints, and message directly — Peach Finder does not take calendar bookings.',
	'sea-point':
		'Sea Point and the Atlantic Seaboard have a dense cluster of independent massage therapists. Use filters for language, modality, and verified ID, then message the therapist you choose to confirm an incall appointment.',
	durban:
		'Durban and coastal KZN therapists list on Peach Finder for same-week and walk-in style enquiries. See availability at a glance, compare independent profiles, and message to arrange your session without going through a spa reception.'
};

export function buildDefaultAreaLandingIntro(areaName: string): string {
	return `Independent massage therapists in ${areaName}. See who is available now, open a profile, and message directly to arrange a session — no booking middleman.`;
}

export function resolveAreaLandingIntro(slug: string, name: string): string {
	const key = slug.trim().toLowerCase();
	return INTRO_BY_SLUG[key] ?? buildDefaultAreaLandingIntro(name);
}

/** Slug-specific FAQ overrides (optional extra question). */
const EXTRA_FAQ_BY_SLUG: Partial<Record<string, AreaLandingFaq[]>> = {
	johannesburg: [
		{
			question: 'Who offers massage with availability today in Johannesburg?',
			answer:
				'Use the Available now filter on this page after choosing Johannesburg or a suburb like Sandton or Rosebank. Profiles with a live availability badge are shown first so you can message someone who is free today.'
		}
	],
	'cape-town': [
		{
			question: 'How do I find a massage therapist in Cape Town right now?',
			answer:
				'Stay on this Cape Town listing or open a suburb such as Sea Point, turn on Available now if you need someone today, and message from the therapist profile. Peach Finder does not reserve time slots — you agree details in chat.'
		}
	],
	sandton: [
		{
			question: 'Massage therapist in Sandton with evening availability?',
			answer:
				'Open therapist profiles to see their stated hours and availability status. Many Sandton independents note evening sessions in their intro; message them to confirm a time that fits your schedule.'
		}
	],
	durban: [
		{
			question: 'Thai massage near me in Durban — who is highly rated?',
			answer:
				'Search for Thai or other modalities using the search bar and service tags, then sort by ratings and reviews on each profile. Message therapists you shortlist to confirm style, price, and incall location.'
		}
	]
};

function sharedAreaFaqs(name: string, siteName: string): AreaLandingFaq[] {
	return [
		{
			question: `How do I find a massage therapist near me in ${name}?`,
			answer: `This page lists independent massage therapists associated with ${name}. Turn on near-me or keep the area pinned, use filters for verified ID or available now, and message any profile you like. ${siteName} is massage-therapist-only and works in your browser — no app download required.`
		},
		{
			question: 'How does “available now” work on Peach Finder?',
			answer:
				'Therapists mark themselves available when they can take a new client soon. The badge is a live signal on their profile and in search — not a booked calendar slot. Message them to confirm timing, duration, and incall details.'
		},
		{
			question: 'How do I message a massage therapist directly without a salon receptionist?',
			answer:
				'Open a profile and use Message. Conversation stays in Peach Finder so you can agree session details privately with the independent therapist, without a spa front desk or booking app in the middle.'
		},
		{
			question: 'How do I know if a massage therapist is legitimate?',
			answer:
				'Look for verification and trust badges on the profile, read reviews when present, and check that pricing and services match what you expect. Peach Finder lists incall independent therapists only. For full safety guidance, read the Safety page on this site.'
		},
		{
			question:
				'How is Peach Finder different from a booking app like Fresha for independent therapists?',
			answer:
				'Fresha and similar apps focus on salon and spa calendar booking. Peach Finder is built for independent massage therapists: availability-now signals, rich profiles, and in-app messaging — you arrange the session directly, without Peach Finder holding a calendar.'
		}
	];
}

const SITE_NAME = 'Peach Finder';

/**
 * FAQ set for area landings (AEO). Merges slug-specific cluster questions with shared core.
 */
export function resolveAreaLandingFaqs(input: AreaLandingContentInput): AreaLandingFaq[] {
	const slug = input.slug.trim().toLowerCase();
	const extras = EXTRA_FAQ_BY_SLUG[slug] ?? [];
	const shared = sharedAreaFaqs(input.name, SITE_NAME);
	const seen = new Set<string>();
	const merged: AreaLandingFaq[] = [];

	for (const faq of [...extras, ...shared]) {
		const key = faq.question.toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		merged.push(faq);
	}

	return merged.slice(0, 6);
}
