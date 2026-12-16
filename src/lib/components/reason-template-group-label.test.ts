import { describe, expect, it } from 'vitest';
import { REASON_TEMPLATE_GROUP_LABEL } from './reason-template-group-label';

describe('reason template group label', () => {
	it('does not contain the reason field name', () => {
		expect(REASON_TEMPLATE_GROUP_LABEL.toLowerCase()).not.toContain('reason');
	});
});
