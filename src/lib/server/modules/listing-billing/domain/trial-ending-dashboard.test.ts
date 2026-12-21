import { describe, expect, it } from 'vitest';
import { trialEndingDashboardNotification } from './trial-ending-dashboard';

const sample = {
	id: 'n1',
	title: 'Free trial ending soon',
	body: 'Add payment details.'
};

describe('trialEndingDashboardNotification', () => {
	it('hides stale reminders when billing is no longer in free trial', () => {
		const now = new Date('2026-09-10T12:00:00.000Z');
		expect(
			trialEndingDashboardNotification('grace', '2026-09-08T00:00:00.000Z', sample, now)
		).toBeNull();
	});

	it('shows the reminder only inside the three-day window', () => {
		const now = new Date('2026-09-12T12:00:00.000Z');
		expect(
			trialEndingDashboardNotification('free_listed', '2026-09-15T00:00:00.000Z', sample, now)
		).toEqual(sample);
		expect(
			trialEndingDashboardNotification('free_listed', '2026-09-01T00:00:00.000Z', sample, now)
		).toBeNull();
	});
});
