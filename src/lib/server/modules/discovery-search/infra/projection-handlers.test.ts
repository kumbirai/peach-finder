import { describe, expect, it } from 'vitest';
import type { Database, Transaction } from '../../../db';
import {
	mirrorAvailabilityOnProjection,
	refreshSearchDisplayName,
	refreshSearchProjection,
	refreshSearchProjectionForGalleryPhoto
} from './projection-handlers';

const AMARA_PROFILE = '01900000-0000-7000-8000-000000000101';
const AMARA_PHOTO = '01900000-0000-7000-8000-000000000301';

describe('search projection id binding', () => {
	it('does not query when the profile id is missing', async () => {
		let executed = 0;
		const tx = {
			execute: async () => {
				executed += 1;
				return [];
			}
		} as unknown as Transaction;

		await refreshSearchProjection(tx, undefined as never, new Date());
		await mirrorAvailabilityOnProjection(tx, undefined as never, 'not_available', null, new Date());
		await refreshSearchDisplayName(tx, undefined as never, new Date());

		expect(executed).toBe(0);
	});

	it('still loads publish state when the profile id is present', async () => {
		let executed = 0;
		const tx = {
			execute: async () => {
				executed += 1;
				return [];
			}
		} as unknown as Transaction;

		await refreshSearchProjection(tx, AMARA_PROFILE as never, new Date());

		expect(executed).toBe(1);
	});

	it('resolves a gallery photo before refreshing and skips a blank photo id', async () => {
		let executed = 0;
		let seen = '';
		const db = {
			transaction: async (fn: (tx: Transaction) => Promise<void>) => {
				await fn({
					execute: async (query: unknown) => {
						executed += 1;
						seen = JSON.stringify(query);
						return [];
					}
				} as unknown as Transaction);
			}
		} as unknown as Database;

		await refreshSearchProjectionForGalleryPhoto(db, '', new Date());
		expect(executed).toBe(0);

		await refreshSearchProjectionForGalleryPhoto(db, AMARA_PHOTO, new Date());
		expect(executed).toBe(1);
		expect(seen).toContain('provider_photo');
		expect(seen).toContain(AMARA_PHOTO);
		expect(seen).not.toContain('= ::uuid');
	});
});
