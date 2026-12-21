import { describe, expect, it } from 'vitest';
import {
	buildAreaLandingBreadcrumbJsonLd,
	buildAreaLandingItemListJsonLd,
	buildAreaLandingJsonLdGraph,
	buildFaqPageJsonLd,
	buildProviderProfilePageJsonLd,
	buildWebSiteJsonLd,
	siteJsonLdGraph
} from './json-ld';

describe('json-ld builders', () => {
	it('buildWebSiteJsonLd targets homepage natural-language search', () => {
		const schema = buildWebSiteJsonLd('https://peach.example');
		expect(schema['@type']).toBe('WebSite');
		const action = schema.potentialAction as {
			target: { urlTemplate: string };
		};
		expect(action.target.urlTemplate).toBe('https://peach.example/?q={search_term_string}');
	});

	it('siteJsonLdGraph includes Organization and WebSite', () => {
		const graph = siteJsonLdGraph('https://peach.example');
		expect(graph).toHaveLength(2);
		expect(graph.map((node) => node['@type'])).toEqual(['Organization', 'WebSite']);
	});

	it('buildProviderProfilePageJsonLd adds ratings when review count is positive', () => {
		const schema = buildProviderProfilePageJsonLd({
			canonicalUrl: 'https://peach.example/provider/abc',
			displayName: 'Lerato K.',
			description: 'Deep tissue specialist.',
			imageUrl: 'https://peach.example/photo.jpg',
			areaName: 'Sandton',
			ratingAverage: 4.8,
			ratingCount: 12
		});
		const person = schema.mainEntity as Record<string, unknown>;
		expect(person['@type']).toBe('Person');
		expect(person.jobTitle).toBe('Massage therapist');
		expect(person.aggregateRating).toEqual({
			'@type': 'AggregateRating',
			ratingValue: 4.8,
			reviewCount: 12,
			bestRating: 5,
			worstRating: 1
		});
	});

	it('buildAreaLandingBreadcrumbJsonLd lists home, catalog, and area', () => {
		const schema = buildAreaLandingBreadcrumbJsonLd({
			origin: 'https://peach.example',
			areaSlug: 'rosebank',
			areaName: 'Rosebank',
			canonicalUrl: 'https://peach.example/massage-therapists/rosebank'
		});
		const items = schema.itemListElement as Array<{ position: number; name: string }>;
		expect(items).toHaveLength(3);
		expect(items[2]?.name).toBe('Rosebank');
	});

	it('buildAreaLandingItemListJsonLd lists provider profile URLs', () => {
		const schema = buildAreaLandingItemListJsonLd({
			origin: 'https://peach.example',
			canonicalUrl: 'https://peach.example/massage-therapists/rosebank',
			profileIds: ['abc', 'def']
		});
		expect(schema?.['@type']).toBe('ItemList');
		const items = schema?.itemListElement as Array<{ url: string }>;
		expect(items[0]?.url).toBe('https://peach.example/provider/abc');
	});

	it('buildFaqPageJsonLd builds Question entities', () => {
		const schema = buildFaqPageJsonLd('https://peach.example/massage-therapists/rosebank', [
			{ question: 'Q1?', answer: 'A1.' }
		]);
		expect(schema?.['@type']).toBe('FAQPage');
		const main = schema?.mainEntity as Array<{ name: string }>;
		expect(main[0]?.name).toBe('Q1?');
	});

	it('buildAreaLandingJsonLdGraph adds ItemList and FAQPage when provided', () => {
		const graph = buildAreaLandingJsonLdGraph(
			{
				origin: 'https://peach.example',
				areaSlug: 'rosebank',
				areaName: 'Rosebank',
				canonicalUrl: 'https://peach.example/massage-therapists/rosebank'
			},
			['id-1'],
			[{ question: 'How?', answer: 'Like this.' }]
		);
		expect(graph).toHaveLength(4);
		expect(graph.map((node) => node['@type'])).toContain('FAQPage');
	});

	it('omits aggregateRating when there are no reviews', () => {
		const schema = buildProviderProfilePageJsonLd({
			canonicalUrl: 'https://peach.example/provider/abc',
			displayName: 'New Provider',
			description: '',
			imageUrl: null,
			areaName: null,
			ratingAverage: null,
			ratingCount: 0
		});
		const person = schema.mainEntity as Record<string, unknown>;
		expect(person.aggregateRating).toBeUndefined();
	});
});
