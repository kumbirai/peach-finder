import { describe, expect, it } from 'vitest';
import {
	buildDefaultAreaLandingIntro,
	resolveAreaLandingFaqs,
	resolveAreaLandingIntro
} from './area-landing-content';

const SEED_SLUGS = [
	'johannesburg',
	'sandton',
	'rosebank',
	'pretoria',
	'cape-town',
	'sea-point',
	'durban'
] as const;

describe('area landing content', () => {
	it('gives each seed metro a unique intro paragraph', () => {
		const intros = SEED_SLUGS.map((slug) =>
			resolveAreaLandingIntro(slug, slug.replace(/-/g, ' '))
		);
		const unique = new Set(intros);
		expect(unique.size).toBe(SEED_SLUGS.length);
		expect(intros.every((p) => p.length > 80)).toBe(true);
	});

	it('falls back to default intro for unknown slugs', () => {
		expect(resolveAreaLandingIntro('new-area', 'New Area')).toBe(
			buildDefaultAreaLandingIntro('New Area')
		);
	});

	it('resolveAreaLandingFaqs includes area name and caps at six items', () => {
		const faqs = resolveAreaLandingFaqs({ slug: 'rosebank', name: 'Rosebank' });
		expect(faqs.length).toBeGreaterThan(0);
		expect(faqs.length).toBeLessThanOrEqual(6);
		expect(faqs[0]?.question.toLowerCase()).toContain('rosebank');
	});

	it('adds Johannesburg-specific availability FAQ ahead of shared set', () => {
		const faqs = resolveAreaLandingFaqs({ slug: 'johannesburg', name: 'Johannesburg' });
		expect(faqs[0]?.question).toMatch(/availability today in Johannesburg/i);
	});
});