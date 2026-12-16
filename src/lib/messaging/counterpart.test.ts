import { describe, expect, it } from 'vitest';
import type { PublicProfile } from '$lib/types/profile';
import { providerCounterpart, seekerCounterpart } from './counterpart';

const base: PublicProfile = {
	id: 'p1',
	displayName: 'Amara T.',
	intro: '',
	area: { name: 'Rosebank', slug: 'rosebank' },
	services: [
		{ id: 's1', name: 'Swedish', description: null, durationMinutes: 60, priceCents: 70_000 },
		{ id: 's2', name: 'Deep tissue', description: null, durationMinutes: 60, priceCents: 65_000 }
	],
	tags: [],
	languages: [],
	photos: [
		{ id: 'a', url: '/media/a.webp', isPrimary: false },
		{ id: 'b', url: '/media/b.webp', isPrimary: true }
	],
	badges: { identityVerified: true, activeThisWeek: true },
	rating: { state: 'new' },
	responseTime: 'within_a_few_hours',
	onlineStatus: 'today',
	availability: { state: 'not_available', setAt: null },
	reviews: []
};

describe('providerCounterpart', () => {
	it('summarises a provider for message headers', () => {
		expect(providerCounterpart(base)).toEqual({
			name: 'Amara T.',
			profileHref: '/provider/p1',
			photoUrl: '/media/b.webp',
			statusLabel: 'Usually responds within a few hours',
			availableNow: false,
			areaName: 'Rosebank',
			priceFromCents: 65_000
		});
	});

	it('leads with availability when the provider is available', () => {
		const summary = providerCounterpart({
			...base,
			availability: { state: 'available', setAt: '2026-12-15T10:00:00.000Z' }
		});
		expect(summary.statusLabel).toBe('Available now');
		expect(summary.availableNow).toBe(true);
	});

	it('falls back to recent activity, then to nothing', () => {
		expect(providerCounterpart({ ...base, responseTime: null }).statusLabel).toBe('Active today');
		expect(
			providerCounterpart({ ...base, responseTime: null, onlineStatus: null }).statusLabel
		).toBeNull();
	});

	it('handles a profile without photos or services', () => {
		const summary = providerCounterpart({ ...base, photos: [], services: [], area: null });
		expect(summary.photoUrl).toBeNull();
		expect(summary.priceFromCents).toBeNull();
		expect(summary.areaName).toBeNull();
	});
});

describe('seekerCounterpart', () => {
	it('carries only the name', () => {
		expect(seekerCounterpart('Sam')).toMatchObject({ name: 'Sam', profileHref: null });
	});
});
