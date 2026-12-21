import { AREA_LANDING_PATH_PREFIX, PROVIDER_JOB_TITLE, SITE_NAME } from './site';

export type ProviderProfileJsonLdInput = {
	canonicalUrl: string;
	displayName: string;
	description: string;
	imageUrl: string | null;
	areaName: string | null;
	ratingAverage: number | null;
	ratingCount: number;
};

export function buildOrganizationJsonLd(origin: string) {
	return {
		'@context': 'https://schema.org',
		'@type': 'Organization',
		name: SITE_NAME,
		url: origin
	};
}

export function buildWebSiteJsonLd(origin: string) {
	const searchTemplate = new URL('/?q={search_term_string}', origin).href;
	return {
		'@context': 'https://schema.org',
		'@type': 'WebSite',
		name: SITE_NAME,
		url: origin,
		potentialAction: {
			'@type': 'SearchAction',
			target: {
				'@type': 'EntryPoint',
				urlTemplate: searchTemplate
			},
			'query-input': 'required name=search_term_string'
		}
	};
}

export function buildProviderProfilePageJsonLd(input: ProviderProfileJsonLdInput) {
	const person: Record<string, unknown> = {
		'@type': 'Person',
		name: input.displayName,
		jobTitle: PROVIDER_JOB_TITLE,
		url: input.canonicalUrl
	};
	if (input.description) person.description = input.description;
	if (input.imageUrl) person.image = input.imageUrl;
	if (input.areaName) {
		person.workLocation = {
			'@type': 'Place',
			name: input.areaName
		};
	}
	if (input.ratingCount > 0 && input.ratingAverage != null) {
		person.aggregateRating = {
			'@type': 'AggregateRating',
			ratingValue: input.ratingAverage,
			reviewCount: input.ratingCount,
			bestRating: 5,
			worstRating: 1
		};
	}

	return {
		'@context': 'https://schema.org',
		'@type': 'ProfilePage',
		url: input.canonicalUrl,
		mainEntity: person
	};
}

export function siteJsonLdGraph(origin: string) {
	return [buildOrganizationJsonLd(origin), buildWebSiteJsonLd(origin)];
}

export type AreaLandingJsonLdInput = {
	origin: string;
	areaSlug: string;
	areaName: string;
	canonicalUrl: string;
};

export function buildAreaLandingBreadcrumbJsonLd(input: AreaLandingJsonLdInput) {
	const home = input.origin.replace(/\/$/, '') + '/';
	const catalogPath = new URL(AREA_LANDING_PATH_PREFIX, input.origin).href;
	return {
		'@context': 'https://schema.org',
		'@type': 'BreadcrumbList',
		itemListElement: [
			{
				'@type': 'ListItem',
				position: 1,
				name: SITE_NAME,
				item: home
			},
			{
				'@type': 'ListItem',
				position: 2,
				name: 'Massage therapists',
				item: catalogPath
			},
			{
				'@type': 'ListItem',
				position: 3,
				name: input.areaName,
				item: input.canonicalUrl
			}
		]
	};
}

export function buildAreaLandingCollectionJsonLd(input: AreaLandingJsonLdInput) {
	return {
		'@context': 'https://schema.org',
		'@type': 'CollectionPage',
		name: `Massage therapists in ${input.areaName}`,
		description: `Independent massage therapists in ${input.areaName} on ${SITE_NAME}.`,
		url: input.canonicalUrl,
		about: {
			'@type': 'Place',
			name: input.areaName
		}
	};
}

export type AreaLandingItemListInput = {
	origin: string;
	profileIds: string[];
	canonicalUrl: string;
};

const AREA_ITEM_LIST_MAX = 20;

export function buildAreaLandingItemListJsonLd(input: AreaLandingItemListInput) {
	const items = input.profileIds.slice(0, AREA_ITEM_LIST_MAX).map((id, index) => ({
		'@type': 'ListItem',
		position: index + 1,
		url: new URL(`/provider/${id}`, input.origin).href
	}));
	if (items.length === 0) return null;
	return {
		'@context': 'https://schema.org',
		'@type': 'ItemList',
		url: input.canonicalUrl,
		numberOfItems: items.length,
		itemListElement: items
	};
}

export type FaqPageItem = {
	question: string;
	answer: string;
};

export function buildFaqPageJsonLd(canonicalUrl: string, items: FaqPageItem[]) {
	if (items.length === 0) return null;
	return {
		'@context': 'https://schema.org',
		'@type': 'FAQPage',
		mainEntity: items.map((item) => ({
			'@type': 'Question',
			name: item.question,
			acceptedAnswer: {
				'@type': 'Answer',
				text: item.answer
			}
		})),
		url: canonicalUrl
	};
}

export function buildAreaLandingJsonLdGraph(
	input: AreaLandingJsonLdInput,
	profileIds: string[] = [],
	faqs: FaqPageItem[] = []
) {
	const graph: Record<string, unknown>[] = [
		buildAreaLandingBreadcrumbJsonLd(input),
		buildAreaLandingCollectionJsonLd(input)
	];
	const itemList = buildAreaLandingItemListJsonLd({
		origin: input.origin,
		profileIds,
		canonicalUrl: input.canonicalUrl
	});
	if (itemList) graph.push(itemList);
	const faqPage = buildFaqPageJsonLd(input.canonicalUrl, faqs);
	if (faqPage) graph.push(faqPage);
	return graph;
}
