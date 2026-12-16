import { describe, expect, it } from 'vitest';
import { synonymPointsAtItself } from './maps-to';

describe('synonymPointsAtItself', () => {
	it('rejects a synonym of the same term, ignoring case', () => {
		expect(synonymPointsAtItself('Blow Job', { of: 'blow job' })).toBe(true);
	});

	it('allows a synonym of a different term', () => {
		expect(synonymPointsAtItself('rubdown', { of: 'massage' })).toBe(false);
	});
});
