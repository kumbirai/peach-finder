import { describe, expect, it } from 'vitest';
import { lexiconTargetLabel } from './lexicon-label';

describe('lexiconTargetLabel', () => {
	it('names a service tag instead of a JSON blob', () => {
		const names = new Map([['01900000-0000-7000-8000-000000000203', 'Sports massage']]);
		expect(
			lexiconTargetLabel(
				'service_term',
				'sports massage',
				{ serviceTagId: '01900000-0000-7000-8000-000000000203' },
				names
			)
		).toBe('→ Sports massage');
	});

	it('treats a synonym of itself as a blocked term', () => {
		expect(lexiconTargetLabel('synonym', 'blow job', { of: 'blow job' })).toBe('Blocked term');
	});

	it('labels intent filters in plain words', () => {
		expect(
			lexiconTargetLabel('intent_availability', 'available', { filter: 'available_now' })
		).toBe('→ filter: Available now');
	});
});
