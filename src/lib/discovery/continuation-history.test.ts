import { describe, expect, it } from 'vitest';
import { continuationForFingerprint, type DiscoveryContinuation } from './continuation-history';

const saved: DiscoveryContinuation = {
	fingerprint: 'near=1&area=rosebank',
	extraCards: [],
	nextCursor: 'cursor-2',
	focusId: 'profile-21'
};

describe('continuationForFingerprint', () => {
	it('returns the saved pages when the search fingerprint matches', () => {
		expect(continuationForFingerprint(saved, 'near=1&area=rosebank')).toEqual(saved);
	});

	it('ignores history from a different filter set', () => {
		expect(continuationForFingerprint(saved, 'q=deep')).toBeNull();
		expect(continuationForFingerprint(undefined, 'near=1&area=rosebank')).toBeNull();
	});
});
